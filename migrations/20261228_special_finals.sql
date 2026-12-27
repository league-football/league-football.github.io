-- Additive special finals; no live data changes on applying migration.
begin;
create table if not exists league_seasons.special_final_v1(
 season_id text not null references league_seasons.season_registry(season_id),
 kind text not null check(kind in ('cup-final','supercup')),
 match_date date not null check(match_date=date '2026-12-28'),
 slot integer not null check(slot in (3,4)),
 home_team_id text,away_team_id text not null,
 source_fixture text not null,
 status text not null default 'scheduled' check(status in ('scheduled','approved')),
 home_score integer check(home_score between 0 and 99),away_score integer check(away_score between 0 and 99),
 home_penalties integer check(home_penalties between 0 and 99),away_penalties integer check(away_penalties between 0 and 99),
 winner_team_id text,
 revision bigint not null default 0,
 updated_by uuid not null,updated_at timestamptz not null default now(),
 primary key(season_id,kind),unique(season_id,match_date,slot),
 foreign key(season_id,home_team_id) references league_seasons.season_teams(season_id,team_id),
 foreign key(season_id,away_team_id) references league_seasons.season_teams(season_id,team_id),
 foreign key(season_id,winner_team_id) references league_seasons.season_teams(season_id,team_id),
 check((kind='cup-final' and slot=3 and home_team_id='8-3' and away_team_id='8-1' and source_fixture='week-1405-09-14-4') or (kind='supercup' and slot=4 and home_team_id is null and away_team_id='8-2' and source_fixture='week-1405-09-14-4')),
 check((status='scheduled' and home_score is null and away_score is null and home_penalties is null and away_penalties is null and winner_team_id is null) or (status='approved' and home_score is not null and away_score is not null and winner_team_id is not null and ((home_score<>away_score and home_penalties is null and away_penalties is null) or (home_score=away_score and home_penalties is not null and away_penalties is not null and home_penalties<>away_penalties))))
);
-- Preserve reserved slots against subsequent ordinary draws/reschedules.
create or replace function league_seasons.special_final_slot_guard_v1()
returns trigger language plpgsql security definer set search_path=pg_catalog as $$
begin
 if new.status not in ('cancelled','postponed') and exists(select 1 from league_seasons.special_final_v1 x where x.season_id=new.season_id and x.match_date=new.match_date and x.slot=new.slot) then raise exception 'Special final reserves this slot' using errcode='22023';end if;
 return new;
end $$;
revoke all on function league_seasons.special_final_slot_guard_v1() from public,anon,authenticated;
drop trigger if exists special_final_slot_guard_v1 on league_seasons.match_v2;
create trigger special_final_slot_guard_v1 before insert or update of season_id,match_date,slot,status on league_seasons.match_v2 for each row execute function league_seasons.special_final_slot_guard_v1();
alter table league_seasons.special_final_v1 enable row level security;
revoke all on league_seasons.special_final_v1 from public,anon,authenticated;
create or replace function public.league_special_finals_v1_read()
returns jsonb language sql stable security definer set search_path=pg_catalog as $$
 select jsonb_build_object('ready',exists(select 1 from league_seasons.current_pointer p join league_seasons.season_registry r using(season_id) where p.singleton and p.season_id='1405-2' and r.status='active' and not exists(select 1 from league_seasons.special_final_v1 x where x.season_id=p.season_id)),
 'matches',coalesce((select jsonb_agg(jsonb_build_object('kind',m.kind,'date',m.match_date,'slot',m.slot,'home',h.name,'away',a.name,'status',m.status,
 'homeScore',m.home_score,'awayScore',m.away_score,'homePenalties',m.home_penalties,'awayPenalties',m.away_penalties,'winner',w.name,'revision',m.revision) order by m.slot)
 from league_seasons.special_final_v1 m
 left join league_seasons.special_final_v1 f on f.season_id=m.season_id and f.kind='cup-final' and f.status='approved'
 left join league_seasons.season_teams h on h.season_id=m.season_id and h.team_id=case when m.kind='cup-final' then m.home_team_id else f.winner_team_id end
 join league_seasons.season_teams a on a.season_id=m.season_id and a.team_id=m.away_team_id
 left join league_seasons.season_teams w on w.season_id=m.season_id and w.team_id=m.winner_team_id
 where m.season_id='1405-2'),'[]'::jsonb));
$$;
revoke all on function public.league_special_finals_v1_read() from public,anon,authenticated;
grant execute on function public.league_special_finals_v1_read() to anon,authenticated;
create or replace function public.league_special_finals_v1_action(op text,args jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare who uuid:=auth.uid(); m league_seasons.special_final_v1%rowtype; a league_seasons.match_v2%rowtype; b league_seasons.match_v2%rowtype;
 home_id text; hs integer; aws integer; hp integer; ap integer; win text;
begin
 if who is null or not coalesce(league_seasons.core_manager(),false) then raise exception 'Manager required' using errcode='42501';end if;
 if jsonb_typeof(args) is distinct from 'object' or pg_column_size(args)>4096 then raise exception 'Invalid payload' using errcode='22023';end if;
 perform 1 from league_seasons.current_pointer p where p.singleton and p.season_id='1405-2' for update;
 if not found or not exists(select 1 from league_seasons.season_registry r where r.season_id='1405-2' and r.status='active') then raise exception 'Not active season' using errcode='22023';end if;
 if op='setup' then
  if (select count(*) from league_seasons.special_final_v1 where season_id='1405-2')=2 then return public.league_special_finals_v1_read();end if;
  if exists(select 1 from league_seasons.special_final_v1 where season_id='1405-2') then raise exception 'Incomplete special schedule';end if;
  if not exists(select 1 from league_seasons.archives ar cross join lateral jsonb_array_elements(coalesce(ar.payload#>'{state,league,weeklyFixtures}','[]')) j where ar.season_id='1405' and j->>'id'='week-1405-09-14-4' and j->>'home'='۸/۳' and j->>'away'='۸/۱' and j->>'type'='جام حذفی' and j->>'stage'='final' and j->>'status'='cancelled') then raise exception 'Archive final not verified';end if;
  select * into a from league_seasons.match_v2 where season_id='1405-2' and fixture_id='81ff460d-cbb7-4925-b7b0-67af43782eb3' and match_date=date '2026-12-28' and slot=3 and competition='league' and status='scheduled' and home_team_id='8-4' and away_team_id='8-3' for update;
  if not found then raise exception 'Slot 3 differs from approved plan';end if;
  select * into b from league_seasons.match_v2 where season_id='1405-2' and fixture_id='ab782eec-2502-4b36-9845-22bba28f9bdc' and match_date=date '2026-12-28' and slot=4 and competition='league' and status='scheduled' and home_team_id='8-3' and away_team_id='8-2' for update;
  if not found then raise exception 'Slot 4 differs from approved plan';end if;
  perform public.league_match_v2_action('cancel',jsonb_build_object('seasonId','1405-2','id',a.fixture_id,'expectedRevision',a.revision,'reason','جایگزینی با فینال جام حذفی فصل قبل'));
  perform public.league_match_v2_action('cancel',jsonb_build_object('seasonId','1405-2','id',b.fixture_id,'expectedRevision',b.revision,'reason','جایگزینی با سوپرجام فصل قبل'));
  if exists(select 1 from league_seasons.match_v2 where season_id='1405-2' and match_date=date '2026-12-28' and slot in(3,4) and status not in('cancelled','postponed')) then raise exception 'Unable to reserve both slots';end if;
  insert into league_seasons.special_final_v1(season_id,kind,match_date,slot,home_team_id,away_team_id,source_fixture,updated_by) values
   ('1405-2','cup-final','2026-12-28',3,'8-3','8-1','week-1405-09-14-4',who),
   ('1405-2','supercup','2026-12-28',4,null,'8-2','week-1405-09-14-4',who);
 elsif op='result' then
  select * into m from league_seasons.special_final_v1 where season_id='1405-2' and kind=args->>'kind' for update;
  if not found or m.status<>'scheduled' or (args->>'expectedRevision')::bigint is distinct from m.revision then raise exception 'Match already decided or revision conflict' using errcode='PT409';end if;
  if (now() at time zone 'Asia/Tehran')::date<m.match_date then raise exception 'Match date not reached';end if;
  home_id:=m.home_team_id;
  if m.kind='supercup' then select winner_team_id into home_id from league_seasons.special_final_v1 where season_id=m.season_id and kind='cup-final' and status='approved';end if;
  if home_id is null then raise exception 'Final winner not determined';end if;
  if jsonb_typeof(args->'homeScore') is distinct from 'number' or jsonb_typeof(args->'awayScore') is distinct from 'number' or args->>'homeScore' !~ '^[0-9]{1,2}$' or args->>'awayScore' !~ '^[0-9]{1,2}$' then raise exception 'Invalid score';end if;
  hs:=(args->>'homeScore')::integer; aws:=(args->>'awayScore')::integer;
  if hs=aws then
   if jsonb_typeof(args->'homePenalties') is distinct from 'number' or jsonb_typeof(args->'awayPenalties') is distinct from 'number' or args->>'homePenalties' !~ '^[0-9]{1,2}$' or args->>'awayPenalties' !~ '^[0-9]{1,2}$' then raise exception 'Distinct penalty scores required';end if;
   hp:=(args->>'homePenalties')::integer; ap:=(args->>'awayPenalties')::integer;
   if hp=ap then raise exception 'Distinct penalty scores required';end if;
  elsif args->>'homePenalties' is not null or args->>'awayPenalties' is not null then raise exception 'Penalty scores only for tied results';end if;
  win:=case when hs>aws or (hs=aws and hp>ap) then home_id else m.away_team_id end;
  update league_seasons.special_final_v1 set status='approved',home_score=hs,away_score=aws,home_penalties=hp,away_penalties=ap,winner_team_id=win,revision=revision+1,updated_by=who,updated_at=now() where season_id=m.season_id and kind=m.kind;
 else raise exception 'Invalid operation' using errcode='22023';end if;
 return public.league_special_finals_v1_read();
end $$;
revoke all on function public.league_special_finals_v1_action(text,jsonb) from public,anon,authenticated;
grant execute on function public.league_special_finals_v1_action(text,jsonb) to authenticated;
commit;
