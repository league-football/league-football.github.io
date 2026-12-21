-- Staged: account moderation without deleting identities, bindings, profiles, contracts or reports.
begin;
create table if not exists league_player_v1.account_restrictions (
  uid uuid primary key references auth.users(id) on delete cascade,
  status text not null check (status in ('suspended','removed')),
  reason text not null check (char_length(reason) between 3 and 250),
  changed_by uuid not null,
  changed_at timestamptz not null default now()
);
alter table league_player_v1.account_restrictions enable row level security;
revoke all on league_player_v1.account_restrictions from public, anon, authenticated;
create table if not exists league_player_v1.account_management_log (
  id bigint generated always as identity primary key,
  target_uid uuid not null,
  actor_uid uuid not null,
  operation text not null,
  reason text,
  created_at timestamptz not null default now()
);
alter table league_player_v1.account_management_log enable row level security;
revoke all on league_player_v1.account_management_log from public, anon, authenticated;

-- Keep every original auth/session check. Block private league RPCs even for a previously issued JWT.
create or replace function league_player_v1.active_uid()
returns uuid language sql stable security definer set search_path=pg_catalog as $$
 select u.id from auth.users u join auth.sessions s on s.user_id=u.id
 where u.id=auth.uid() and u.email_confirmed_at is not null and u.deleted_at is null
 and (u.banned_until is null or u.banned_until<=now())
 and s.id::text=auth.jwt()->>'session_id' and (s.not_after is null or s.not_after>now())
 and not exists(select 1 from league_player_v1.account_restrictions b where b.uid=u.id)
$$;
revoke all on function league_player_v1.active_uid() from public, anon, authenticated;

-- Scope the player controls to ordinary accounts. Privileged roles must never be disabled here.
create or replace function league_player_v1.ordinary_account(target uuid)
returns boolean language sql stable security definer set search_path=pg_catalog as $$
 select exists(select 1 from auth.users u where u.id=target and u.deleted_at is null
 and coalesce(u.raw_app_meta_data->>'league_admin','false')<>'true'
 and not exists(select 1 from league_market.captain_accounts c where c.user_id=u.id)
 and not exists(select 1 from league_player_v1.school_authorizers a where a.uid=u.id)
 and not exists(select 1 from league_ops.referee_applications a where a.user_id=u.id and a.status='approved')
 and not exists(select 1 from league_ops.referees r where r.user_id=u.id and r.active))
$$;
revoke all on function league_player_v1.ordinary_account(uuid) from public, anon, authenticated;

-- Serialize a referee grant with player moderation, so a blocked account cannot be promoted by a stale approval.
create or replace function league_ops.guard_restricted_referee()
returns trigger language plpgsql security definer set search_path=pg_catalog as $$
begin
 if new.active then
   perform 1 from league_player_v1.bindings b where b.uid=new.user_id for update;
   if exists(select 1 from league_player_v1.account_restrictions r where r.uid=new.user_id) then
     raise exception 'player account is restricted' using errcode='42501';
   end if;
 end if;
 return new;
end
$$;
revoke all on function league_ops.guard_restricted_referee() from public,anon,authenticated;
drop trigger if exists guard_restricted_referee on league_ops.referees;
create trigger guard_restricted_referee before insert or update of active on league_ops.referees
for each row execute function league_ops.guard_restricted_referee();

create or replace function public.league_account_manage_v1(op text, args jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare
 who uuid:=league_player_v1.active_uid();
 a record; target uuid; app league_ops.referee_applications%rowtype;
 snap jsonb; current_state text; next_state text; note text; data jsonb;
begin
 if who is null then raise exception 'authentication required' using errcode='42501'; end if;
 select * into a from league_ops.role_info();
 if a.uid is distinct from who or not coalesce(a.admin,false) then raise exception 'manager required' using errcode='42501'; end if;
 if args is null or jsonb_typeof(args)<>'object' or pg_column_size(args)>4096 then raise exception 'invalid request' using errcode='22023'; end if;
 if op='list_referees' then
   data:=public.league_referee_application_v1('list','{}');
   return data||jsonb_build_object('items',coalesce((select jsonb_agg(x||jsonb_build_object(
     'can_approve', (coalesce((x->>'can_approve')::boolean,false) and not exists(select 1 from league_player_v1.account_restrictions z where z.uid=(x->>'id')::uuid)),
     'suspended', (x->>'status'='approved' and exists(select 1 from league_ops.referees r where r.user_id=(x->>'id')::uuid and not r.active)))
     order by ord) from jsonb_array_elements(data->'items') with ordinality as i(x,ord)),'[]'::jsonb));
 elsif op='list_players' then
   select state into snap from league_private.snapshot where id=1;
   return jsonb_build_object('items',coalesce((select jsonb_agg(jsonb_build_object(
     'id',b.uid,'name',coalesce(p->>'name',snap->'profiles'->b.player_id->>'name','بازیکن'),
     'team',p->>'team','status',coalesce(r.status,'active')) order by p->>'name')
     from league_player_v1.bindings b
     join lateral (select x p from jsonb_array_elements(snap#>'{league,players}') x where x->>'id'=b.player_id limit 1) pl on true
     left join league_player_v1.account_restrictions r on r.uid=b.uid
     where league_player_v1.ordinary_account(b.uid)),'[]'::jsonb));
 end if;
 if op is null or op not in ('suspend_referee','restore_referee','suspend_player','remove_player','restore_player') then
   raise exception 'unsupported operation' using errcode='22023';
 end if;
 if args->'confirm' is distinct from 'true'::jsonb then raise exception 'manager confirmation required' using errcode='42501'; end if;
 target:=(args->>'id')::uuid;
 if target is null or target=who then raise exception 'self action forbidden' using errcode='42501'; end if;
 note:=btrim(coalesce(args->>'reason',''));
 if op in ('suspend_referee','suspend_player','remove_player') and char_length(note) not between 3 and 250 then raise exception 'decision required' using errcode='22023'; end if;

 if op in ('suspend_referee','restore_referee') then
   select * into app from league_ops.referee_applications q where q.user_id=target for update;
   if not found or app.status<>'approved' then raise exception 'no approved application'; end if;
   if op='suspend_referee' then
     update league_ops.referees set active=false where user_id=target and active;
     if not found then raise exception 'state changed'; end if;
     next_state:='suspended';
   else
     select state into snap from league_private.snapshot where id=1;
     if not exists(select 1 from auth.users u where u.id=target and u.email_confirmed_at is not null and u.deleted_at is null
       and (u.banned_until is null or u.banned_until<=now())
       and not exists(select 1 from league_player_v1.account_restrictions z where z.uid=u.id)
       and ((app.player_id is null and u.raw_app_meta_data->>'league_admin'='true' and not exists(select 1 from league_player_v1.bindings b where b.uid=target))
        or (app.player_id is not null and exists(select 1 from league_player_v1.bindings b where b.uid=target and b.player_id=app.player_id)
         and (u.raw_app_meta_data->>'league_admin'='true' or league_ops.player_team(snap,app.player_id) is not null)))) then
       raise exception 'verified account required' using errcode='42501';
     end if;
     update league_ops.referees set active=true where user_id=target and not active;
     if not found then raise exception 'state changed'; end if;
     next_state:='approved';
   end if;
 else
   -- Lock the linked account before checking state; no deletion of the binding or any other league records.
   perform 1 from league_player_v1.bindings b where b.uid=target for update;
   if not found or not league_player_v1.ordinary_account(target) then raise exception 'ordinary player account required' using errcode='42501'; end if;
   select status into current_state from league_player_v1.account_restrictions where uid=target;
   current_state:=coalesce(current_state,'active');
   if op='restore_player' then
     if current_state<>'suspended' then raise exception 'state changed'; end if;
     delete from league_player_v1.account_restrictions where uid=target;
     next_state:='active';
   else
     if current_state='removed' or (op='suspend_player' and current_state<>'active') then raise exception 'state changed'; end if;
     next_state:=case when op='remove_player' then 'removed' else 'suspended' end;
     insert into league_player_v1.account_restrictions(uid,status,reason,changed_by)
     values(target,next_state,note,who) on conflict(uid) do update set status=excluded.status,reason=excluded.reason,changed_by=excluded.changed_by,changed_at=now();
   end if;
 end if;
 insert into league_player_v1.account_management_log(target_uid,actor_uid,operation,reason) values(target,who,op,nullif(note,''));
 return jsonb_build_object('status',next_state);
end
$$;
revoke all on function public.league_account_manage_v1(text,jsonb) from public, anon, authenticated;
grant execute on function public.league_account_manage_v1(text,jsonb) to authenticated;
commit;
