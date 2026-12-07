-- PREVIEW ONLY. Apply to an isolated database and test before production.
begin;
create table if not exists league_ops.referee_applications(
 user_id uuid primary key references auth.users(id) on delete cascade,
 player_id text not null unique,
 note text not null default '' check(char_length(note)<=250),
 status text not null default 'pending' check(status in ('pending','approved','rejected','withdrawn')),
 decision text check(char_length(decision)<=250),
 reviewed_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
alter table league_ops.referee_applications enable row level security;
revoke all on league_ops.referee_applications from public,anon,authenticated;
create or replace function league_ops.referee_application(op text,args jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,league_ops as $$
declare who uuid:=league_player_v1.active_uid(); a record; pid text; snap jsonb; my_team text;
 target uuid; app league_ops.referee_applications%rowtype; input_note text; nm text; registered boolean;
begin
 if who is null then raise exception 'authentication required' using errcode='42501';end if;
 select * into a from league_ops.role_info();
 if a.uid is distinct from who then raise exception 'authentication required' using errcode='42501';end if;
 if args is null or jsonb_typeof(args)<>'object' or pg_column_size(args)>4096 then raise exception 'invalid request';end if;
 select b.player_id into pid from league_player_v1.bindings b where b.uid=who;
 select state into snap from league_private.snapshot where id=1;
 my_team:=league_ops.player_team(snap,pid);
 select exists(select 1 from league_ops.referees r where r.user_id=who) into registered;
 if op='mine' then
  if pid is null then raise exception 'verified player required' using errcode='42501';end if;
  select * into app from league_ops.referee_applications q where q.user_id=who;
  return jsonb_build_object('status',coalesce(app.status,'none'),'decision',app.decision,'referee',a.referee,'registered',registered,'eligible',my_team is not null and not a.admin,'captain',a.captain_team is not null);
 elsif op='apply' then
  if pid is null or my_team is null or a.admin or registered then raise exception 'eligible player required' using errcode='42501';end if;
  if args->'consent' is distinct from 'true'::jsonb then raise exception 'consent required';end if;
  input_note:=btrim(coalesce(args->>'note',''));
  if char_length(input_note)>250 then raise exception 'invalid note';end if;
  insert into league_ops.referee_applications(user_id,player_id,note) values(who,pid,input_note) on conflict(user_id) do nothing;
  select * into app from league_ops.referee_applications q where q.user_id=who for update;
  if app.player_id is distinct from pid then raise exception 'binding changed' using errcode='42501';end if;
  if app.status in ('withdrawn','rejected') then
   if app.updated_at>now()-interval '24 hours' then raise exception 'retry after 24 hours';end if;
   update league_ops.referee_applications q set status='pending',note=input_note,decision=null,reviewed_by=null,updated_at=now() where q.user_id=who;
  elsif app.status<>'pending' then raise exception 'already approved';end if;
  return jsonb_build_object('status','pending');
 elsif op='withdraw' then
  update league_ops.referee_applications q set status='withdrawn',updated_at=now() where q.user_id=who and q.player_id=pid and q.status='pending';
  if not found then raise exception 'no pending application';end if;
  return jsonb_build_object('status','withdrawn');
 elsif op='list' then
  if not coalesce(a.admin,false) then raise exception 'manager required' using errcode='42501';end if;
  return jsonb_build_object('items',coalesce((select jsonb_agg(jsonb_build_object(
   'id',q.user_id,'name',coalesce(snap->'profiles'->q.player_id->>'name',p->>'name','بازیکن'),
   'team',league_ops.player_team(snap,q.player_id),'status',q.status,'note',q.note,'decision',q.decision,
   'can_approve',q.status='pending' and q.user_id<>who and league_ops.player_team(snap,q.player_id) is not null
    and exists(select 1 from league_player_v1.bindings b join auth.users u on u.id=b.uid where b.uid=q.user_id and b.player_id=q.player_id and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now()) and coalesce(u.raw_app_meta_data->>'league_admin','false')<>'true')
    and not exists(select 1 from league_market.captain_accounts c where c.user_id=q.user_id))
   order by q.updated_at desc) from league_ops.referee_applications q
   left join lateral (select x from jsonb_array_elements(league_ops.arr(snap#>'{league,players}')) x where x->>'id'=q.player_id limit 1) player(p) on true
   where q.status<>'withdrawn'),'[]'::jsonb));
 elsif op in ('approve','reject') then
  if not coalesce(a.admin,false) then raise exception 'manager required' using errcode='42501';end if;
  target:=(args->>'id')::uuid;
  if target=who then raise exception 'self approval forbidden' using errcode='42501';end if;
  select * into app from league_ops.referee_applications q where q.user_id=target for update;
  if not found or app.status<>'pending' then raise exception 'no pending application';end if;
  if op='reject' then
   input_note:=btrim(coalesce(args->>'decision',''));
   if char_length(input_note) not between 3 and 250 then raise exception 'decision required';end if;
   update league_ops.referee_applications q set status='rejected',decision=input_note,reviewed_by=who,updated_at=now() where q.user_id=target;
   return jsonb_build_object('status','rejected');
  end if;
  if args->'consent' is distinct from 'true'::jsonb then raise exception 'manager confirmation required';end if;
  if not exists(select 1 from league_player_v1.bindings b join auth.users u on u.id=b.uid where b.uid=target and b.player_id=app.player_id and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now()) and coalesce(u.raw_app_meta_data->>'league_admin','false')<>'true') then raise exception 'verified player required';end if;
  -- Existing role model excludes captains. Applications can remain pending until dual-role support is tested.
  if exists(select 1 from league_market.captain_accounts c where c.user_id=target) then raise exception 'captain dual role not yet enabled';end if;
  if league_ops.player_team(snap,app.player_id) is null then raise exception 'active team required';end if;
  select coalesce(snap->'profiles'->app.player_id->>'name',x->>'name') into nm from jsonb_array_elements(league_ops.arr(snap#>'{league,players}')) x where x->>'id'=app.player_id limit 1;
  if char_length(coalesce(nm,'')) not between 2 and 60 then raise exception 'invalid name';end if;
  update league_ops.referee_applications q set status='approved',decision=null,reviewed_by=who,updated_at=now() where q.user_id=target;
  insert into league_ops.referees(user_id,label) values(target,nm) on conflict(user_id) do nothing;
  return jsonb_build_object('status','approved');
 end if;
 raise exception 'unsupported operation';
end $$;
revoke all on function league_ops.referee_application(text,jsonb) from public,anon,authenticated;
grant execute on function league_ops.referee_application(text,jsonb) to authenticated;
create or replace function public.league_referee_application_v1(op text,args jsonb) returns jsonb language sql security invoker set search_path=pg_catalog as $$ select league_ops.referee_application(op,args) $$;
revoke all on function public.league_referee_application_v1(text,jsonb) from public,anon,authenticated;
grant execute on function public.league_referee_application_v1(text,jsonb) to authenticated;

create or replace function league_ops.require_referee_application() returns trigger language plpgsql security definer set search_path=pg_catalog,league_ops as $$
begin
 if exists(select 1 from league_player_v1.bindings b where b.uid=new.user_id)
 and not exists(select 1 from league_ops.referees r where r.user_id=new.user_id)
 and not exists(select 1 from league_ops.referee_applications q join league_player_v1.bindings b on b.uid=q.user_id and b.player_id=q.player_id where q.user_id=new.user_id and q.status='approved') then
  raise exception 'player referee application must be approved' using errcode='42501';end if;
 return new;
end $$;
revoke all on function league_ops.require_referee_application() from public,anon,authenticated;
drop trigger if exists require_referee_application on league_ops.referees;
create trigger require_referee_application before insert on league_ops.referees for each row execute function league_ops.require_referee_application();
create or replace function league_ops.guard_referee_team_conflict() returns trigger language plpgsql security definer set search_path=pg_catalog,league_ops as $$
declare pid text; snap jsonb; m jsonb; t text;
begin
 select b.player_id into pid from league_player_v1.bindings b where b.uid=new.referee;
 if pid is null then return new;end if;
 select state into snap from league_private.snapshot where id=1;
 t:=league_ops.player_team(snap,pid);
 select value into m from jsonb_array_elements(league_ops.arr(snap#>'{league,weeklyFixtures}')) where value->>'id'=new.fixture_id limit 1;
 if t is null or m is null or t in (m->>'home',m->>'away') then raise exception 'own team conflict' using errcode='42501';end if;
 return new;
end $$;
revoke all on function league_ops.guard_referee_team_conflict() from public,anon,authenticated;
drop trigger if exists guard_referee_team_conflict on league_ops.assignments;
create trigger guard_referee_team_conflict before insert or update of referee,fixture_id on league_ops.assignments for each row execute function league_ops.guard_referee_team_conflict();
drop trigger if exists guard_referee_team_conflict on league_ops.reports;
create trigger guard_referee_team_conflict before insert or update of referee,fixture_id,home_score,away_score,body on league_ops.reports for each row execute function league_ops.guard_referee_team_conflict();
commit;
