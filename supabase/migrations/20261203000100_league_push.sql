-- V46: opt-in, anonymous device subscriptions for generic official notices.
-- No student accounts, player data, contact information or notice content are copied.
create schema if not exists league_push;
revoke all on schema league_push from public, anon, authenticated;
grant usage on schema league_push to service_role;
create table if not exists league_push.devices (
 token_hash text primary key check(token_hash ~ '^[0-9a-f]{64}$'),
 endpoint text not null unique check(length(endpoint) between 20 and 2048),
 preference text not null check(preference in ('all','favorite')),
 favorite text not null default '' check(length(favorite)<=32),
 last_notice bigint not null default 0,
 created_at timestamptz not null default now(),
 renewed_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '90 days',
 next_attempt timestamptz not null default now(),
 lease_id uuid, lease_until timestamptz,
 last_test timestamptz
);
create table if not exists league_push.keys (
 singleton boolean primary key default true check(singleton),
 public_key text not null, private_vault_id uuid not null
);
create table if not exists league_push.rate_limits (
 bucket text primary key, window_start timestamptz not null, count int not null check(count>=0)
);
alter table league_push.devices enable row level security;
alter table league_push.keys enable row level security;
alter table league_push.rate_limits enable row level security;
revoke all on all tables in schema league_push from public,anon,authenticated,service_role;

-- A fixed-window global cap prevents unbounded anonymous opt-in/test abuse.
create or replace function league_push.allow_rate(bucket_arg text, max_count int, window_arg interval)
returns boolean language plpgsql security invoker set search_path=pg_catalog as $$
declare n int;
begin
 insert into league_push.rate_limits(bucket,window_start,count) values(bucket_arg,now(),1)
 on conflict(bucket) do update set
 window_start=case when league_push.rate_limits.window_start<=now()-window_arg then now() else league_push.rate_limits.window_start end,
 count=case when league_push.rate_limits.window_start<=now()-window_arg then 1 else least(league_push.rate_limits.count+1,max_count+1) end
 returning count into n;
 return n<=max_count;
end $$;
revoke all on function league_push.allow_rate(text,int,interval) from public,anon,authenticated,service_role;

-- Only the server-side service role can invoke this dispatcher. Private VAPID
-- signing material is encrypted in Vault, never returned to a browser.
create or replace function league_push.internal(action text,payload jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare h text; ep text; pref text; fav text; top_id bigint; d league_push.devices%rowtype;
 k league_push.keys%rowtype; vid uuid; secret text; lease uuid; outcome text; allowed boolean;
begin
 if action='keys' then
   perform pg_advisory_xact_lock(76149301);
   select * into k from league_push.keys where singleton;
   if not found then
     if coalesce(payload->>'public','') !~ '^[A-Za-z0-9_-]{87}$' or length(coalesce(payload->>'private','')) not between 100 and 300 then
       return jsonb_build_object('missing',true);
     end if;
     select vault.create_secret(payload->>'private','league_push_vapid_v46','Web Push signing key') into vid;
     insert into league_push.keys(singleton,public_key,private_vault_id) values(true,payload->>'public',vid) returning * into k;
   end if;
   select decrypted_secret into secret from vault.decrypted_secrets where id=k.private_vault_id;
   return jsonb_build_object('public',k.public_key,'private',secret);
 end if;
 if action='authorize_dispatch' then
   select decrypted_secret into secret from vault.decrypted_secrets where name='league_push_dispatch_v46';
   return jsonb_build_object('allowed',secret is not null and length(coalesce(payload->>'secret',''))=64 and secret=payload->>'secret');
 end if;
 if action in ('subscribe','unsubscribe','test') then
   if coalesce(payload->>'token','') !~ '^[0-9a-f]{64}$' then return jsonb_build_object('ok',false,'code','token'); end if;
   h=encode(extensions.digest(payload->>'token','sha256'),'hex');
   if action='unsubscribe' then
     delete from league_push.devices where token_hash=h;
     return jsonb_build_object('ok',true);
   end if;
   if action='test' then
     select * into d from league_push.devices where token_hash=h and expires_at>now() for update;
     if not found then return jsonb_build_object('ok',false,'code','missing'); end if;
     if d.last_test>now()-interval '2 minutes' then return jsonb_build_object('ok',false,'code','rate'); end if;
     if not league_push.allow_rate('tests',40,interval '10 minutes') then return jsonb_build_object('ok',false,'code','rate'); end if;
     update league_push.devices set last_test=now() where token_hash=h;
     return jsonb_build_object('ok',true,'endpoint',d.endpoint);
   end if;
   ep=payload->>'endpoint'; pref=payload->>'preference'; fav=coalesce(payload->>'favorite','');
   if ep is null or length(ep)>2048 or ep !~ '^https://(fcm[.]googleapis[.]com|updates[.]push[.]services[.]mozilla[.]com|web[.]push[.]apple[.]com|[a-z0-9-]+[.]push[.]apple[.]com)/[^[:space:]#]+$'
      or pref is null or pref not in ('all','favorite') or length(fav)>32 then
     return jsonb_build_object('ok',false,'code','invalid');
   end if;
   if pref='all' then fav=''; end if;
   perform pg_advisory_xact_lock(76149302);
   if not league_push.allow_rate('subscriptions',100,interval '1 hour') then return jsonb_build_object('ok',false,'code','rate'); end if;
   delete from league_push.devices where expires_at<=now();
   if exists(select 1 from league_push.devices where endpoint=ep and token_hash<>h) then return jsonb_build_object('ok',false,'code','conflict'); end if;
   select * into d from league_push.devices where token_hash=h for update;
   if not found and (select count(*) from league_push.devices)>=250 then return jsonb_build_object('ok',false,'code','capacity'); end if;
   select coalesce(max(id),0) into top_id from league_insights.notices;
   insert into league_push.devices(token_hash,endpoint,preference,favorite,last_notice) values(h,ep,pref,fav,top_id)
   on conflict(token_hash) do update set endpoint=excluded.endpoint,preference=excluded.preference,favorite=excluded.favorite,
     last_notice=case when league_push.devices.endpoint<>excluded.endpoint then excluded.last_notice else league_push.devices.last_notice end,
     renewed_at=now(),expires_at=now()+interval '90 days',next_attempt=now(),lease_id=null,lease_until=null;
   return jsonb_build_object('ok',true);
 end if;
 if action='claim' then
   select coalesce(max(id),0) into top_id from league_insights.notices;
   -- Advance non-matching notices; only the eight official categories are eligible.
   update league_push.devices x set last_notice=top_id
   where x.last_notice<top_id and x.expires_at>now() and coalesce(x.lease_until,'-infinity')<now()
     and not exists(select 1 from league_insights.notices n where n.id>x.last_notice and n.id<=top_id
       and n.kind in ('result','schedule','cancelled','transfer','notice','rules','draw','champion')
       and (x.preference='all' or x.favorite='' or (coalesce(n.home,'')='' and coalesce(n.away,'')='') or n.home=x.favorite or n.away=x.favorite));
   return (with selected as (
     select token_hash from league_push.devices where expires_at>now() and last_notice<top_id
       and next_attempt<=now() and coalesce(lease_until,'-infinity')<now()
       order by next_attempt,token_hash limit 20 for update skip locked
   ), leased as (
     update league_push.devices x set lease_id=gen_random_uuid(),lease_until=now()+interval '4 minutes'
     from selected s where x.token_hash=s.token_hash returning x.token_hash,x.endpoint,x.lease_id
   ) select coalesce(jsonb_agg(jsonb_build_object('id',token_hash,'endpoint',endpoint,'lease',lease_id,'target',top_id)),'[]'::jsonb) from leased);
 end if;
 if action='finish' then
   h=payload->>'id'; lease=(payload->>'lease')::uuid; outcome=payload->>'outcome'; top_id=(payload->>'target')::bigint;
   if outcome='gone' then
     delete from league_push.devices where token_hash=h and lease_id=lease;
   elsif outcome in ('sent','retry','invalid') then
     update league_push.devices set last_notice=case when outcome='sent' then greatest(last_notice,top_id) else last_notice end,
       next_attempt=now()+case outcome when 'sent' then interval '0 seconds' when 'retry' then interval '10 minutes' else interval '1 hour' end,
       lease_id=null,lease_until=null where token_hash=h and lease_id=lease;
   end if;
   return jsonb_build_object('ok',true);
 end if;
 return jsonb_build_object('ok',false,'code','unknown');
end $$;
revoke all on function league_push.internal(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function league_push.internal(text,jsonb) to service_role;
create or replace function public.league_push_internal(action text,payload jsonb)
returns jsonb language sql security invoker set search_path=pg_catalog as $$
select league_push.internal(action,payload)
$$;
revoke all on function public.league_push_internal(text,jsonb) from public,anon,authenticated;
grant execute on function public.league_push_internal(text,jsonb) to service_role;
do $$
begin
 if not exists(select 1 from vault.secrets where name='league_push_dispatch_v46') then
   perform vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),'league_push_dispatch_v46','Private cron authentication');
 end if;
end $$;
notify pgrst,'reload schema';
