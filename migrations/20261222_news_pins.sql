-- Generic news pins; only the existing verified league admins may modify them.
-- No player records, past news, or existing recruitment settings are altered.
begin;
create or replace function public.league_calls_feed()
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(
    (to_jsonb(c) || jsonb_build_object(
      'news_key','call:'||md5(jsonb_build_array(c.title,extract(epoch from c.starts),extract(epoch from c.ends))::text),
      'server_now',now(),
      'status',case when now()<c.starts then 'scheduled' when now()>=c.ends then 'ended' else 'active' end
    )) order by c.created desc),'[]'::jsonb)
 from public.league_calls c
$$;

create table public.league_news_pins (
 news_key text primary key check (news_key ~ '^(static:[a-z0-9-]{1,80}|news:[a-f0-9-]{36}|legacy:[a-f0-9]{32}|call:[a-f0-9]{32})$'),
 pinned_at timestamptz not null default now(),
 expires_at timestamptz,
 referee_opens_at timestamptz
);
alter table public.league_news_pins enable row level security;
revoke all on public.league_news_pins from public, anon, authenticated;
grant select on public.league_news_pins to anon, authenticated;
grant insert (news_key), delete on public.league_news_pins to authenticated;

create function public.league_news_pin_admin_v1()
returns boolean language plpgsql stable security invoker set search_path='' as $$
begin
 if auth.uid() is null then return false; end if;
 return coalesce(public.league_player_account_v1('view','{}'::jsonb)->'admin' = 'true'::jsonb,false);
exception when insufficient_privilege then return false;
end $$;
revoke all on function public.league_news_pin_admin_v1() from public, anon, authenticated;
grant execute on function public.league_news_pin_admin_v1() to authenticated;

create function public.league_news_pin_active_v1(expiry_arg timestamptz, referee_opens_arg timestamptz)
returns boolean language sql stable security invoker set search_path='' as $$
 select (expiry_arg is null or now()<expiry_arg) and
 case when referee_opens_arg is null then true else coalesce(
  (s->'recruitment_open'='true'::jsonb) and (s->>'recruitment_opens_at')::timestamptz=referee_opens_arg,false) end
 from (select public.league_referee_recruitment_status_v1() as s) z
$$;
revoke all on function public.league_news_pin_active_v1(timestamptz,timestamptz) from public, anon, authenticated;
grant execute on function public.league_news_pin_active_v1(timestamptz,timestamptz) to anon, authenticated;

create policy news_pins_public_read on public.league_news_pins for select to anon, authenticated
 using (public.league_news_pin_active_v1(expires_at,referee_opens_at));
create policy news_pins_admin_read on public.league_news_pins for select to authenticated
 using ((select public.league_news_pin_admin_v1()));
create policy news_pins_admin_insert on public.league_news_pins for insert to authenticated
 with check ((select public.league_news_pin_admin_v1()));
create policy news_pins_admin_delete on public.league_news_pins for delete to authenticated
 using ((select public.league_news_pin_admin_v1()));

create function public.league_news_pin_guard_v1()
returns trigger language plpgsql security invoker set search_path='' as $$
declare call_row jsonb; window_row jsonb;
begin
 if not public.league_news_pin_admin_v1() then raise exception 'admin required' using errcode='42501';end if;
 new.pinned_at:=now();new.expires_at:=null;new.referee_opens_at:=null;
 if new.news_key like 'call:%' then
  select x into call_row from jsonb_array_elements(public.league_calls_feed()) x where x->>'news_key'=new.news_key;
  if call_row is null or call_row->>'status'='ended' then raise exception 'call unavailable or expired' using errcode='22023';end if;
  new.expires_at:=(call_row->>'ends')::timestamptz;
 end if;
 if new.news_key='static:referee-recruitment' or coalesce(call_row->'sync'='true'::jsonb,false) then
  window_row:=public.league_referee_recruitment_status_v1();
  if window_row->'recruitment_open' is distinct from 'true'::jsonb
    or (call_row is not null and (call_row->>'starts')::timestamptz is distinct from (window_row->>'recruitment_opens_at')::timestamptz)
  then raise exception 'referee recruitment is closed or changed' using errcode='22023';end if;
  new.referee_opens_at:=(window_row->>'recruitment_opens_at')::timestamptz;
 end if;
 return new;
end $$;
revoke all on function public.league_news_pin_guard_v1() from public, anon, authenticated;
grant execute on function public.league_news_pin_guard_v1() to authenticated;
create trigger league_news_pin_guard before insert on public.league_news_pins for each row execute function public.league_news_pin_guard_v1();

create function public.league_news_pins_feed_v1()
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('server_now',now(),'items',coalesce(
   jsonb_agg(to_jsonb(p) order by p.pinned_at desc,p.news_key),'[]'::jsonb))
 from public.league_news_pins p
 where public.league_news_pin_active_v1(p.expires_at,p.referee_opens_at)
$$;
revoke all on function public.league_news_pins_feed_v1() from public, anon, authenticated;
grant execute on function public.league_news_pins_feed_v1() to anon, authenticated;

create function public.league_news_pin_set_v1(key_arg text, pinned_arg boolean)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if not public.league_news_pin_admin_v1() then raise exception 'admin required' using errcode='42501'; end if;
 if pinned_arg is null or key_arg is null or key_arg !~ '^(static:[a-z0-9-]{1,80}|news:[a-f0-9-]{36}|legacy:[a-f0-9]{32}|call:[a-f0-9]{32})$' then raise exception 'invalid pin' using errcode='22023';end if;
 delete from public.league_news_pins where news_key=key_arg;
 if pinned_arg then insert into public.league_news_pins(news_key) values(key_arg) on conflict(news_key) do nothing;end if;
 return pinned_arg;
end $$;
revoke all on function public.league_news_pin_set_v1(text,boolean) from public, anon, authenticated;
grant execute on function public.league_news_pin_set_v1(text,boolean) to authenticated;
commit;
