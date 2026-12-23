-- Additive archive adapter, after normalized core and match migrations. Proposal only.
create function league_seasons.normalized_archive(sid text,snapshot jsonb,rev bigint,manager uuid) returns void
language plpgsql security definer set search_path=pg_catalog as $$
declare x jsonb;team_rows jsonb;fixture_rows jsonb;market jsonb:='{}';t text;k text;items jsonb;title_arg text;
begin
 if manager is distinct from auth.uid() or not league_seasons.core_manager() then raise exception 'Manager required' using errcode='42501';end if;
 if snapshot#>>'{league,meta,seasonId}' is distinct from sid or league_seasons.core_has_open_matches(sid) or not exists(select 1 from league_seasons.season_registry where season_id=sid and status='closed') then raise exception 'Closed season required';end if;
 select title into title_arg from league_seasons.season_registry where season_id=sid;
 select coalesce(jsonb_agg(jsonb_build_object('id',t.team_id,'name',t.name,'points',(r->>'points')::bigint,'rank',(r->>'rank')::bigint,'initialBudget',t.initial_budget,'initialPoints',t.initial_points)||coalesce((select o - 'points' - 'rank' - 'id' - 'name' from jsonb_array_elements(snapshot#>'{league,teams}') o where o->>'id'=t.team_id or o->>'name'=t.name limit 1),'{}') order by (r->>'rank')::int,t.team_id),'[]') into team_rows from league_seasons.season_teams t cross join lateral jsonb_array_elements(public.league_match_v2_standings(sid)) r where t.season_id=sid and r->>'teamId'=t.team_id;
 select coalesce(jsonb_agg(jsonb_build_object('id',m.fixture_id,'seasonId',sid,'date',m.match_date,'slot',m.slot,'home',h.name,'away',a.name,'type',case m.competition when 'league' then 'لیگ' else 'جام حذفی' end,'status',case m.status when 'approved' then 'played' else m.status end,'homeScore',m.home_score,'awayScore',m.away_score,'homePenalties',m.home_penalties,'awayPenalties',m.away_penalties,'cupLeg',m.cup_leg,'cupTie',m.cup_tie_id,'official',m.status='approved') order by m.match_date,m.slot),'[]') into fixture_rows from league_seasons.match_v2 m join league_seasons.season_teams h on h.season_id=sid and h.team_id=m.home_team_id join league_seasons.season_teams a on a.season_id=sid and a.team_id=m.away_team_id where m.season_id=sid;
 x:=jsonb_set(jsonb_set(snapshot,'{league,teams}',team_rows),'{league,weeklyFixtures}',fixture_rows);
 foreach t in array array['requests','events','listings'] loop
  if to_regclass('league_market.'||t) is not null then execute format('select coalesce(jsonb_agg(to_jsonb(r)),''[]''::jsonb) from league_market.%I r',t) into items;market:=market||jsonb_build_object(t,items);end if;
 end loop;
 -- Only one immutable official archive for this season. Existing historical tables and records are retained.
 insert into league_seasons.archives(season_id,title,source_revision,actor,payload) values(sid,title_arg,rev,manager,jsonb_build_object('state',x,'revision',rev,'market',market,'normalizedSeason',sid));
end $$;
revoke all on function league_seasons.normalized_archive(text,jsonb,bigint,uuid) from public,anon,authenticated;
