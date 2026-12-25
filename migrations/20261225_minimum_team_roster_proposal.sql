-- Enforce the approved minimum at every effective roster mutation, not just
-- season readiness. No maximum or artificial cap on the number of players.
begin;
create or replace function league_seasons.enforce_current_minimum_roster_v2() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
declare sid text; minimum_count int; season_status text; deficient_team text;
begin
 select p.season_id,r.status,case when r.rules->>'minRoster' ~ '^[1-9][0-9]?$' then (r.rules->>'minRoster')::int end
 into sid,season_status,minimum_count
 from league_seasons.current_pointer p join league_seasons.season_registry r using(season_id) where p.singleton;
 if not found or season_status not in ('active','paused') or minimum_count is null then return new; end if;
 -- Only activation or actual effective membership changes trigger this guard.
 -- News, match results, budget-only edits and unrelated profile changes are not affected.
 if old.state#>>'{league,meta,seasonId}' is not distinct from sid and
    league_seasons.market_snapshot_roster_v2(sid,old.state) is not distinct from league_seasons.market_snapshot_roster_v2(sid,new.state)
 then return new; end if;
 -- The existing BEFORE snapshot trigger has already synchronized the normalized
 -- season roster. Any failure rolls back the entire snapshot and market action.
 select t.name into deficient_team from league_seasons.season_teams t
 where t.season_id=sid and (select count(*) from league_seasons.season_roster r where r.season_id=sid and r.team_id=t.team_id)<minimum_count
 order by t.team_id limit 1;
 if found then raise exception 'حداقل تعداد بازیکنان تیم % برابر % نفر است.',deficient_team,minimum_count using errcode='23514'; end if;
 return new;
end $$;
revoke all on function league_seasons.enforce_current_minimum_roster_v2() from public,anon,authenticated;
create trigger league_season_enforce_minimum_roster_v2 after update of state on league_private.snapshot for each row when (new.id=1) execute function league_seasons.enforce_current_minimum_roster_v2();
commit;
