-- Optional direct set-piece classification on existing goal-linked assist records. No rows or permissions changed.
CREATE OR REPLACE FUNCTION league_seasons.validate_match_stats_v3(stats jsonb, goals jsonb, home_ids jsonb, away_ids jsonb, home_team text, away_team text)
 RETURNS void
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'pg_catalog'
AS $function$
declare a jsonb;g jsonb;k text;pid text;i integer;seen integer[]:='{}';side_ text;participants jsonb;coverage jsonb;ids jsonb:='[]';
begin
 if stats is null then return;end if;
 if jsonb_typeof(stats) is distinct from 'object' or pg_column_size(stats)>24000 or jsonb_typeof(stats->'assists') is distinct from 'array' or jsonb_array_length(stats->'assists')>198 or exists(select 1 from jsonb_object_keys(stats) x where x not in ('assists','bestDefenderId','bestGoalkeeperId','bestPlayerId','cards','participants','completeness')) then raise exception 'Invalid match stats' using errcode='22023';end if;
 for a in select value from jsonb_array_elements(stats->'assists') loop
  if jsonb_typeof(a) is distinct from 'object' or coalesce(a->>'goalIndex','')!~'^(0|[1-9][0-9]{0,2})$' or not(a?'playerId') or exists(select 1 from jsonb_object_keys(a) x where x not in ('goalIndex','playerId','goalType')) then raise exception 'Invalid assist' using errcode='22023';end if;
  i:=(a->>'goalIndex')::integer;g:=goals->i;if g is null or i=any(seen) then raise exception 'Unknown or duplicate goal' using errcode='22023';end if;seen:=array_append(seen,i);
  if a?'goalType' and (jsonb_typeof(a->'goalType') is distinct from 'string' or coalesce(a->>'goalType','') not in ('penalty','free-kick') or a->'playerId' is distinct from 'null'::jsonb or g->'ownGoal'='true'::jsonb or coalesce(g->>'scorerId',g->>'playerId') is null) then raise exception 'Invalid direct set-piece goal' using errcode='22023';end if;
  if a->'playerId'='null'::jsonb then continue;end if;
  pid:=a->>'playerId';side_:=coalesce(g->>'team',g->>'side');
  if jsonb_typeof(a->'playerId') is distinct from 'string' or g->'ownGoal'='true'::jsonb or coalesce(g->>'scorerId',g->>'playerId') is null or pid=coalesce(g->>'scorerId',g->>'playerId') or not(case when side_='home' then home_ids when side_='away' then away_ids else '[]'::jsonb end @>jsonb_build_array(pid)) then raise exception 'Ineligible assist provider' using errcode='22023';end if;
 end loop;
 if stats?'cards' then
  if jsonb_typeof(stats->'cards') is distinct from 'array' or jsonb_array_length(stats->'cards')>128 then raise exception 'Invalid cards' using errcode='22023';end if;
  if (select count(distinct value->>'playerId') from jsonb_array_elements(stats->'cards'))<>jsonb_array_length(stats->'cards') then raise exception 'Duplicate card player' using errcode='22023';end if;
  for a in select value from jsonb_array_elements(stats->'cards') loop
   if jsonb_typeof(a) is distinct from 'object' or not((home_ids||away_ids)@>jsonb_build_array(a->>'playerId')) or coalesce(a->>'yellow','') not in ('0','1','2') or jsonb_typeof(a->'red') is distinct from 'boolean' or (a->>'yellow'='2' and a->'red'='true') or (a->>'yellow'='0' and a->'red'='false') or exists(select 1 from jsonb_object_keys(a) x where x not in ('playerId','yellow','red')) then raise exception 'Invalid card player or dismissal' using errcode='22023';end if;
  end loop;
 end if;
 foreach k in array array['bestDefenderId','bestGoalkeeperId','bestPlayerId'] loop
  if stats?k and stats->k<>'null'::jsonb and (jsonb_typeof(stats->k) is distinct from 'string' or not((home_ids||away_ids)@>jsonb_build_array(stats->>k))) then raise exception 'Ineligible match award player' using errcode='22023';end if;
 end loop;
 participants:=stats->'participants';coverage:=stats->'completeness';
 if participants is not null then
  if jsonb_typeof(participants) is distinct from 'array' or jsonb_array_length(participants)>128 then raise exception 'Invalid actual participants' using errcode='22023';end if;
  for a in select value from jsonb_array_elements(participants) loop
   pid:=a->>'playerId';side_:=a->>'teamId';
   if jsonb_typeof(a) is distinct from 'object' or pid is null or ids @>jsonb_build_array(pid) or coalesce(a->>'role','') not in ('forward','midfielder','defender','goalkeeper') or not(case when side_=home_team then home_ids when side_=away_team then away_ids else '[]'::jsonb end @>jsonb_build_array(pid)) or (a?'minutes' and (coalesce(a->>'minutes','')!~'^[1-9][0-9]{0,2}$' or (a->>'minutes')::int>180)) or exists(select 1 from jsonb_object_keys(a) x where x not in ('playerId','teamId','role','minutes')) then raise exception 'Ineligible actual participant' using errcode='22023';end if;
   ids:=ids||jsonb_build_array(pid);
  end loop;
 end if;
 if coverage is not null then
  if jsonb_typeof(coverage) is distinct from 'object' or exists(select 1 from unnest(array['participants','goals','assists','cards','awards']) ck(name) where jsonb_typeof(coverage->ck.name) is distinct from 'boolean') then raise exception 'Invalid completeness flags' using errcode='22023';end if;
  if coverage->'participants'='true' then
   if not exists(select 1 from jsonb_array_elements(participants) x where x->>'teamId'=home_team) or not exists(select 1 from jsonb_array_elements(participants) x where x->>'teamId'=away_team) then raise exception 'Both actual teams required' using errcode='22023';end if;
   if exists(select 1 from (select coalesce(x->>'scorerId',x->>'playerId') pid from jsonb_array_elements(goals) x union all select x->>'playerId' from jsonb_array_elements(stats->'assists') x union all select x->>'playerId' from jsonb_array_elements(coalesce(stats->'cards','[]')) x union all select stats->>x from unnest(array['bestDefenderId','bestGoalkeeperId','bestPlayerId']) x) e where e.pid is not null and not(ids@>jsonb_build_array(e.pid))) then raise exception 'Event player not in confirmed participants' using errcode='22023';end if;
  end if;
  if coverage->'participants'='true' and ((stats->>'bestDefenderId' is not null and not exists(select 1 from jsonb_array_elements(participants) x where x->>'playerId'=stats->>'bestDefenderId' and x->>'role'='defender')) or (stats->>'bestGoalkeeperId' is not null and not exists(select 1 from jsonb_array_elements(participants) x where x->>'playerId'=stats->>'bestGoalkeeperId' and x->>'role'='goalkeeper'))) then raise exception 'Award does not match verified playing role' using errcode='22023';end if;
  if coverage->'goals'='true' and exists(select 1 from jsonb_array_elements(goals) x where coalesce(x->>'scorerId',x->>'playerId') is null) then raise exception 'Goal scorer coverage incomplete' using errcode='22023';end if;
  if coverage->'assists'='true' and (coverage->'goals'<>'true' or jsonb_array_length(stats->'assists')<>jsonb_array_length(goals)) then raise exception 'Assist coverage incomplete' using errcode='22023';end if;
  if coverage->'cards'='true' and not(stats?'cards') then raise exception 'Card coverage incomplete' using errcode='22023';end if;
  if coverage->'awards'='true' and not(stats?'bestDefenderId' and stats?'bestGoalkeeperId' and stats?'bestPlayerId') then raise exception 'Awards coverage incomplete' using errcode='22023';end if;
 end if;
end $function$
;
CREATE OR REPLACE FUNCTION public.league_match_stats_public(sid text, fid text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
declare s jsonb;live_s jsonb;f jsonb;gs jsonb;stats jsonb;out jsonb:='{}';rows jsonb:='[]';g jsonb;a jsonb;i integer:=0;pid text;label text;award text;scorer text;assist_status text;
begin
 select state into live_s from league_private.snapshot where id=1;
 if live_s->'publishPlayers' is distinct from 'true'::jsonb and not (league_player_v1.active_uid() is not null and league_seasons.is_admin()) then return null;end if;
 if exists(select 1 from league_seasons.match_v2 m where m.season_id=sid and m.fixture_id=fid and m.status='approved') then
  select r.goals,r.match_stats into gs,stats from league_seasons.match_report_v2 r where r.season_id=sid and r.fixture_id=fid and r.status='approved' order by r.report_revision desc limit 1;
  if exists(select 1 from league_seasons.season_registry where season_id=sid and status in ('closed','archived')) then select payload->'state' into s from league_seasons.archives where season_id=sid;else s:=live_s;end if;
  if s is null or (s->'publishPlayers' is distinct from 'true'::jsonb and not (league_player_v1.active_uid() is not null and league_seasons.is_admin())) then return null;end if;
 else
  if sid=coalesce(live_s#>>'{league,meta,seasonId}','1405') then s:=live_s;else select payload->'state' into s from league_seasons.archives where season_id=sid;end if;
  if s->'publishPlayers' is distinct from 'true'::jsonb and not (league_player_v1.active_uid() is not null and league_seasons.is_admin()) then return null;end if;
  select value into f from jsonb_array_elements(coalesce(s#>'{league,weeklyFixtures}','[]')) where value->>'id'=fid and value->>'status'='played' limit 1;
  gs:=f->'scorers';stats:=f->'matchStats';
 end if;
 if gs is null then return null;end if;
 for g in select value from jsonb_array_elements(gs) loop
  pid:=coalesce(g->>'scorerId',g->>'playerId');scorer:=coalesce(s->'profiles'->pid->>'name',(select p->>'name' from jsonb_array_elements(coalesce(s#>'{league,players}','[]')) p where p->>'id'=pid limit 1),g->>'name');
  select value into a from jsonb_array_elements(coalesce(stats->'assists','[]')) where value->>'goalIndex'=i::text limit 1;
  pid:=a->>'playerId';assist_status:=case when a is null then 'unknown' when a->'playerId'='null'::jsonb then 'none' else 'recorded' end;
  label:=coalesce(s->'profiles'->pid->>'name',(select p->>'name' from jsonb_array_elements(coalesce(s#>'{league,players}','[]')) p where p->>'id'=pid limit 1));
  rows:=rows||jsonb_build_array(jsonb_build_object('team',coalesce(g->>'team',g->>'side'),'scorerLabel',scorer,'assistStatus',assist_status,'assistLabel',label)||case when a->>'goalType' in ('penalty','free-kick') and a->'playerId'='null'::jsonb then jsonb_build_object('goalType',a->>'goalType') else '{}'::jsonb end);i:=i+1;
 end loop;
 foreach award in array array['bestDefender','bestGoalkeeper','bestPlayer'] loop
  pid:=stats->>(award||'Id');label:=coalesce(s->'profiles'->pid->>'name',(select p->>'name' from jsonb_array_elements(coalesce(s#>'{league,players}','[]')) p where p->>'id'=pid limit 1));
  out:=out||jsonb_build_object(award||'Label',label);
 end loop;
 if league_player_v1.active_uid() is not null and league_seasons.is_admin() and stats?'cards' then
  out:=out||jsonb_build_object('cards',coalesce((select jsonb_agg(jsonb_build_object('playerLabel',coalesce(s->'profiles'->(c->>'playerId')->>'name',(select p->>'name' from jsonb_array_elements(coalesce(s#>'{league,players}','[]')) p where p->>'id'=c->>'playerId' limit 1)),'yellow',c->'yellow','red',c->'red')) from jsonb_array_elements(stats->'cards') c),'[]'));
 end if;
 return out||jsonb_build_object('goals',rows);
end $function$
;
