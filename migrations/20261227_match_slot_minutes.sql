-- New recorded participation minutes must fit the manager-approved slot duration.
-- Existing historical values remain unchanged; report rows are never rewritten by this migration.
create or replace function league_seasons.match_slot_minutes_v1()
returns trigger language plpgsql set search_path to 'pg_catalog' as $$
declare duration integer; item jsonb; prior jsonb; v integer;
begin
 if new.match_stats is null then return new; end if;
 if tg_op='UPDATE' and new.match_stats is not distinct from old.match_stats then return new; end if;
 select case m.slot when 2 then 15 when 3 then 15 when 4 then 25 when 5 then 15 end
 into duration from league_seasons.match_v2 m where m.season_id=new.season_id and m.fixture_id=new.fixture_id;
 if tg_op='UPDATE' then prior:=old.match_stats; end if;
 if prior is null then
  select r.match_stats into prior from league_seasons.match_report_v2 r
   where r.season_id=new.season_id and r.fixture_id=new.fixture_id and r.report_revision<new.report_revision
   and r.status='approved' and r.match_stats is not null order by r.report_revision desc limit 1;
 end if;
 for item in select value from jsonb_array_elements(coalesce(new.match_stats->'participants','[]'::jsonb)) loop
  if not(item?'minutes') then continue; end if;
  if jsonb_typeof(item->'minutes') is distinct from 'number' or coalesce(item->>'minutes','') !~ '^[1-9][0-9]{0,2}$' then
   raise exception 'Invalid playing minutes' using errcode='22023';end if;
  v:=(item->>'minutes')::integer;
  if (duration is null or v>duration) and not exists(
   select 1 from jsonb_array_elements(coalesce(prior->'participants','[]'::jsonb)) p
    where p->>'playerId'=item->>'playerId' and p->>'teamId'=item->>'teamId' and p->'minutes'=item->'minutes'
  ) then raise exception 'Playing minutes exceed official slot duration' using errcode='22023';end if;
 end loop;
 return new;
end $$;
revoke all on function league_seasons.match_slot_minutes_v1() from public,anon,authenticated;
drop trigger if exists match_slot_minutes_v1 on league_seasons.match_report_v2;
create trigger match_slot_minutes_v1 before insert or update of match_stats on league_seasons.match_report_v2
for each row execute function league_seasons.match_slot_minutes_v1();
