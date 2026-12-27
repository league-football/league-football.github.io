-- Team-specific extension requested by the league manager: all other teams keep their original deadline.
create table if not exists league_contracts.initial_setup_team_exception_v1(
 season_id text not null, team_id text not null, cutoff_at timestamptz not null, processed_at timestamptz,
 listed_count int, protected_count int, unsigned_count int, primary key(season_id,team_id)
);
alter table league_contracts.initial_setup_team_exception_v1 enable row level security;
revoke all on league_contracts.initial_setup_team_exception_v1 from public,anon,authenticated;
-- The same player can be evaluated independently for a different team after an authorized transfer.
alter table league_contracts.initial_setup_outcome_v1 drop constraint initial_setup_outcome_v1_pkey;
alter table league_contracts.initial_setup_outcome_v1 add primary key(season_id,player_id,team);
insert into league_contracts.initial_setup_team_exception_v1(season_id,team_id,cutoff_at)
select season_id,team_id,case team_id when '8-1' then '2026-12-28 04:30:00+00'::timestamptz else '2026-12-28 20:30:00+00'::timestamptz end from league_seasons.season_teams
where season_id='1405-2' and ((team_id='8-4' and name='۸/۴') or (team_id='8-1' and name='۸/۱'))
on conflict(season_id,team_id) do nothing;
create or replace function league_contracts.apply_setup_cutover_v1() returns boolean
language plpgsql security definer set search_path=pg_catalog as $$
declare s jsonb; sid text; w league_contracts.initial_setup_window_v1%rowtype;
 x record; p jsonb; tier numeric; actor_uid uuid; outcome text; cut_day date;
 phase record; n_listed int; n_protected int; n_unsigned int;
begin
 -- Serialize with the existing market, contract, and season mutation entry points.
 select state into s from league_private.snapshot where id=1 for update;
 select ptr.season_id into sid from league_seasons.current_pointer ptr join league_seasons.season_registry sr using(season_id)
 where ptr.singleton and sr.status='active' for update of ptr;
 if sid is null then return false;end if;
 select * into w from league_contracts.initial_setup_window_v1 where season_id=sid for update;
 if not found or clock_timestamp()<w.cutoff_at then return false;end if;
 if w.processed_at is not null and not exists(select 1 from league_contracts.initial_setup_team_exception_v1 e where e.season_id=sid and e.processed_at is null and clock_timestamp()>=e.cutoff_at) then return true;end if;
 if s#>>'{league,meta,seasonId}' is distinct from sid then raise exception 'Initial contract cutoff: inconsistent current season';end if;
 perform pg_advisory_xact_lock(hashtextextended('monthly:'||sid,0));
 select a.primary_user into actor_uid from league_contracts.approval_settings a join auth.users u on u.id=a.primary_user
 where a.singleton and coalesce(u.raw_app_meta_data->>'league_admin','false')='true' and league_seasons.captain_verified_uid_v3(u.id);
 if actor_uid is null then raise exception 'Initial contract cutoff: authorized manager unavailable';end if;
 -- Process each due deadline once, each in its own phase under the same transaction lock.
 for phase in select null::text as team_id,w.cutoff_at as cutoff_at where w.processed_at is null
 union all select e.team_id,e.cutoff_at from league_contracts.initial_setup_team_exception_v1 e where e.season_id=sid and e.processed_at is null and e.cutoff_at<=clock_timestamp()
 order by cutoff_at,team_id nulls first loop
 n_listed:=0;n_protected:=0;n_unsigned:=0;
 cut_day:=(phase.cutoff_at at time zone 'Asia/Tehran')::date;
 for x in select r.player_id,t.name as seller,t.captain_id,t.team_id
 from league_seasons.season_roster r join league_seasons.season_teams t on t.season_id=r.season_id and t.team_id=r.team_id
 where r.season_id=sid and ((phase.team_id is not null and r.team_id=phase.team_id)
 or (phase.team_id is null and not exists(select 1 from league_contracts.initial_setup_team_exception_v1 e where e.season_id=sid and e.team_id=r.team_id)))
 order by r.player_id loop
  tier:=null;
  if exists(select 1 from league_contracts.contracts c where c.season_id=sid and c.player_id=x.player_id and c.team=x.seller and c.status='signed' and c.created_at<phase.cutoff_at and (c.end_date is null or c.end_date>cut_day)) then
   outcome:='signed';
  else
   n_unsigned:=n_unsigned+1;
   p:=league_seasons.market_dynamic_player_v2(s,x.player_id);
   if p is null or p->>'team' is distinct from x.seller or x.player_id=x.captain_id or not league_market.eligible(s,p) then
    outcome:='protected';n_protected:=n_protected+1;
   elsif not coalesce(p->>'price'~'^[1-6]$',false) then
    outcome:='invalid_price';n_protected:=n_protected+1;
   else
    tier:=(p->>'price')::numeric;
    if exists(select 1 from league_market.listings l where l.player_id=x.player_id) then
      outcome:='already_listed';
    else
      -- This is a listing only. No transfer, budget change, captain replacement, or contract is invented.
      insert into league_market.listings(player_id,seller,price,actor) values(x.player_id,x.seller,tier,actor_uid);
      outcome:='listed';n_listed:=n_listed+1;
    end if;
   end if;
  end if;
  insert into league_contracts.initial_setup_outcome_v1 values(sid,x.player_id,x.seller,outcome,tier);
 end loop;
 -- Only outstanding initial offers of players processed in this phase are closed.
 update league_contracts.offers o set status='cancelled',decided_on=cut_day
 where o.season_id=sid and o.status='pending' and exists(
 select 1 from league_contracts.initial_setup_outcome_v1 a join league_seasons.season_teams t on t.season_id=a.season_id and t.name=a.team
 where a.season_id=sid and a.player_id=o.player_id and a.team=o.team and a.outcome<>'signed' and
 ((phase.team_id is not null and t.team_id=phase.team_id) or (phase.team_id is null and not exists(select 1 from league_contracts.initial_setup_team_exception_v1 e where e.season_id=sid and e.team_id=t.team_id))));
 if phase.team_id is null then
  update league_contracts.initial_setup_window_v1 set processed_at=clock_timestamp(),listed_count=n_listed,protected_count=n_protected,unsigned_count=n_unsigned where season_id=sid;
 else
  update league_contracts.initial_setup_team_exception_v1 set processed_at=clock_timestamp(),listed_count=n_listed,protected_count=n_protected,unsigned_count=n_unsigned where season_id=sid and team_id=phase.team_id;
 end if;
 end loop;
 return true;
end $$;
revoke all on function league_contracts.apply_setup_cutover_v1() from public,anon,authenticated;

create or replace function league_contracts.guard_initial_setup_v1() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
declare cutoff timestamptz; sid text; team_cutoff timestamptz;
begin
 select ptr.season_id,w.cutoff_at into sid,cutoff from league_seasons.current_pointer ptr join league_contracts.initial_setup_window_v1 w using(season_id) join league_seasons.season_registry sr using(season_id) where ptr.singleton and sr.status='active';
 if cutoff is null then return new;end if;
 if tg_table_schema='league_market' then
  if clock_timestamp()<cutoff then
   if tg_op='INSERT' then raise exception 'نقل‌وانتقالات از ساعت ۰۰:۰۰ پس از پایان مهلت قراردادها آغاز می‌شود.' using errcode='22023';end if;
   if tg_table_name='requests' then
    if new.status in ('seller_pending','admin_pending','approved','completed') and old.status is distinct from new.status then raise exception 'مهلت نقل‌وانتقالات هنوز آغاز نشده است.' using errcode='22023';end if;
   end if;
  end if;
  return new;
 end if;
 if new.season_id is distinct from sid then return new;end if;
 select e.cutoff_at into team_cutoff from league_contracts.initial_setup_team_exception_v1 e
 join league_seasons.season_teams t on t.season_id=e.season_id and t.team_id=e.team_id
 where e.season_id=sid and t.name=new.team;
 if clock_timestamp()<coalesce(team_cutoff,cutoff) then return new;end if;
 if tg_table_name='offers' and tg_op='UPDATE' and new.status<>'approved' then return new;end if;
 -- An initial offer/contract cannot be signed after its deadline. Renewal of an already
 -- signed player or a new agreement after transfer to another team remains possible.
 if not league_contracts.apply_setup_cutover_v1() then raise exception 'وضعیت مهلت قراردادها در حال بررسی است.' using errcode='PT409';end if;
 if exists(select 1 from league_contracts.initial_setup_outcome_v1 a where a.season_id=sid and a.player_id=new.player_id and a.team=new.team and a.outcome<>'signed') then
  raise exception 'مهلت تنظیم قرارداد اولیه پایان یافته است.' using errcode='22023';
 end if;
 return new;
end $$;
revoke all on function league_contracts.guard_initial_setup_v1() from public,anon,authenticated;

-- Only public phase metadata is returned, never internal accounts or cutoff roster records.
create or replace function league_contracts.setup_status_v1() returns jsonb
language sql stable security definer set search_path=pg_catalog as $$
 select jsonb_build_object('cutoff_at',w.cutoff_at,'market_open',statement_timestamp()>=w.cutoff_at,'processed',w.processed_at is not null,
 'team_extensions',coalesce((select jsonb_agg(jsonb_build_object('team',t.name,'cutoff_at',e.cutoff_at,'open',statement_timestamp()<e.cutoff_at,'processed',e.processed_at is not null)) from league_contracts.initial_setup_team_exception_v1 e join league_seasons.season_teams t on t.season_id=e.season_id and t.team_id=e.team_id where e.season_id=w.season_id),'[]'::jsonb))
 from league_contracts.initial_setup_window_v1 w join league_seasons.current_pointer ptr using(season_id)
 join league_seasons.season_registry sr using(season_id) where ptr.singleton and sr.status='active'
$$;
revoke all on function league_contracts.setup_status_v1() from public,anon,authenticated;
grant execute on function league_contracts.setup_status_v1() to anon,authenticated;
-- Two independent team deadlines; nightly global schedule remains untouched.
select cron.schedule('tfk-season2-team8-1-contract-cutover','30-59 4 28 12 *','select league_contracts.apply_setup_cutover_v1();');
select cron.schedule('tfk-season2-team8-4-contract-cutover','30-59 20 28 12 *','select league_contracts.apply_setup_cutover_v1();');
