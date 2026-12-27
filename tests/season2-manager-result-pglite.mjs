import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
const manager='00000000-0000-0000-0000-000000000001',second='00000000-0000-0000-0000-000000000002',ref='00000000-0000-0000-0000-000000000003',player='00000000-0000-0000-0000-000000000004';
await db.exec(`
create role anon;
create role authenticated;
create schema auth;
create schema league_ops;create schema league_market;create table league_market.captain_accounts(user_id uuid,team text);create schema league_private;create table league_private.snapshot(state jsonb);
create schema league_player_v1;
create schema league_seasons;create table league_seasons.archives(payload jsonb);
create function auth.uid() returns uuid language sql stable as $q$ select nullif(current_setting('app.actor',true),'')::uuid $q$;
create function league_player_v1.active_uid() returns uuid language sql stable as $q$ select case when current_setting('app.stale',true)='true' then null::uuid else auth.uid() end $q$;
create function league_seasons.is_admin() returns boolean language sql stable as $q$ select auth.uid() in ('${manager}','${second}') $q$;
create table auth.users(id uuid primary key,email_confirmed_at timestamptz,deleted_at timestamptz,banned_until timestamptz);
insert into auth.users values('${manager}',now(),null,null),('${second}',now(),null,null),('${ref}',now(),null,null),('${player}',now(),null,null);
create table league_ops.referees(user_id uuid primary key,active boolean,label text);
insert into league_ops.referees values('${ref}',true,'QA referee'),('${player}',true,'QA player');
create table league_player_v1.account_restrictions(uid uuid);
create table league_player_v1.bindings(uid uuid,player_id text);
insert into league_player_v1.bindings values('${player}','p-a');
create table league_seasons.season_registry(season_id text primary key,status text,rules jsonb,start_date date default '2020-01-01',end_date date);
create table league_seasons.season_teams(season_id text,team_id text,name text,initial_points bigint default 0,primary key(season_id,team_id));
create table league_seasons.season_roster(season_id text,player_id text,team_id text);
create table league_seasons.current_pointer(singleton boolean primary key,season_id text);
insert into league_seasons.season_registry(season_id,status,rules) values('s2','active','{"approved":true,"win":3,"draw":1,"loss":0,"tieBreakers":["goalDifference","goalsFor"],"allowedWeekdays":[0,1,2,3,4,5,6],"allowedSlots":[2,3,4,5],"excludedDates":[],"cupFormat":{"legs":2,"penaltyPolicy":"allowed"}}'),('s1','archived','{}');
insert into league_seasons.current_pointer values(true,'s2');insert into league_private.snapshot values('{"league":{"weeklyFixtures":[{"id":"legacy"}]}}');insert into league_seasons.archives values('{"state":{"league":{"weeklyFixtures":[{"id":"archived-legacy"}]}}}');
insert into league_seasons.season_teams(season_id,team_id) values('s2','A'),('s2','B'),('s2','C'),('s2','D'),('s2','E');
insert into league_seasons.season_roster values('s2','p-a','A'),('s2','p-b','B');
grant usage on schema auth,league_seasons to authenticated,anon;
`);
const sql=await readFile(new URL('../migrations/20261223_season2_matchops_proposal.sql',import.meta.url),'utf8');
await db.exec(sql);
const day=(await db.query("select (now() at time zone 'Asia/Tehran')::date::text AS day")).rows[0].day;
const actor=async id=>{await db.exec('reset role');await db.query("select set_config('app.actor',$1,false)",[id]);await db.exec('set role authenticated')};
const rpc=async(op,args)=>{const r=await db.query('select public.league_match_v2_action($1,$2::jsonb) d',[op,JSON.stringify({seasonId:'s2',id:'m1',...args})]);return r.rows[0].d};
const list=async()=>{const r=await db.query("select public.league_match_v2_list('s2') d");return r.rows[0].d};

await db.exec(`create schema league_monthly;
create function league_monthly.referee_priority(sid text,uid_arg uuid) returns jsonb language sql stable as $q$
 select case when uid_arg='00000000-0000-0000-0000-000000000003'::uuid then '{"score":100,"scoreApproved":true,"priority":100}'::jsonb
 when uid_arg='00000000-0000-0000-0000-000000000004'::uuid then '{"score":35,"scoreApproved":true,"priority":35}'::jsonb
 else '{"score":null,"scoreApproved":false,"priority":50}'::jsonb end $q$;`);
await db.exec(await readFile(new URL('../migrations/20261226_weekly_draw_referee.sql',import.meta.url),'utf8'));
await db.exec("alter table league_seasons.match_report_v2 add column match_stats jsonb; create schema league_season2_accounts; create table league_season2_accounts.referee_fault_findings(incident_id uuid,revision bigint,appeal_id uuid,season_id text,fixture_id text,source text,referee_uid uuid); create table league_seasons.match_appeal_v2(id uuid,season_id text,fixture_id text,status text,revision bigint);");
await db.exec(`CREATE OR REPLACE FUNCTION league_seasons.validate_match_stats_v3(stats jsonb, goals jsonb, home_ids jsonb, away_ids jsonb, home_team text, away_team text)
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
  if jsonb_typeof(a) is distinct from 'object' or coalesce(a->>'goalIndex','')!~'^(0|[1-9][0-9]{0,2})$' or not(a?'playerId') or exists(select 1 from jsonb_object_keys(a) x where x not in ('goalIndex','playerId')) then raise exception 'Invalid assist' using errcode='22023';end if;
  i:=(a->>'goalIndex')::integer;g:=goals->i;if g is null or i=any(seen) then raise exception 'Unknown or duplicate goal' using errcode='22023';end if;seen:=array_append(seen,i);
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
;`);
await db.exec(await readFile(new URL('../migrations/20261226_manager_direct_result.sql',import.meta.url),'utf8'));
await db.exec(await readFile(new URL('../migrations/20261227_match_slot_minutes.sql',import.meta.url),'utf8'));
await db.exec("create schema league_experience;\ncreate table league_experience.normalized_match_events(event_key text not null,season_id text not null,fixture_id text not null,audience text not null,recipient_uid uuid,team_id text,kind text not null,created_at timestamptz not null default now(),CHECK ((audience = ANY (ARRAY['manager'::text, 'referee'::text, 'captain'::text]))),CHECK ((((audience = 'manager'::text) AND (recipient_uid IS NULL) AND (((kind = 'manager_match_review'::text) AND (team_id IS NULL)) OR ((kind = 'manager_lineup_review'::text) AND (team_id IS NOT NULL)))) OR ((audience = 'referee'::text) AND (recipient_uid IS NOT NULL) AND (team_id IS NULL) AND (kind = ANY (ARRAY['referee_assignment'::text, 'referee_report'::text]))) OR ((audience = 'captain'::text) AND (recipient_uid IS NOT NULL) AND (team_id IS NOT NULL) AND (kind = 'captain_lineup_review'::text)))),CHECK ((event_key ~ '^[a-z]+:[0-9a-f]{32}$'::text)),CHECK ((kind = ANY (ARRAY['referee_assignment'::text, 'referee_report'::text, 'manager_match_review'::text, 'manager_lineup_review'::text, 'captain_lineup_review'::text]))),PRIMARY KEY (event_key),FOREIGN KEY (season_id, fixture_id) REFERENCES league_seasons.match_v2(season_id, fixture_id));\nCREATE OR REPLACE FUNCTION league_experience.add_match_event(sid text, fid text, rev bigint, aud text, recipient uuid, tid text, k text, stamp timestamp with time zone)\n RETURNS void\n LANGUAGE sql\n SET search_path TO 'pg_catalog'\nAS $function$\n insert into league_experience.normalized_match_events(event_key,season_id,fixture_id,audience,recipient_uid,team_id,kind,created_at)\n values('matchnotice:'||md5(jsonb_build_array(sid,fid,rev,aud,recipient,tid,k)::text),sid,fid,aud,recipient,tid,k,stamp)\n on conflict(event_key) do nothing\n$function$\n;\nCREATE OR REPLACE FUNCTION league_experience.capture_normalized_report()\n RETURNS trigger\n LANGUAGE plpgsql\n SECURITY DEFINER\n SET search_path TO 'pg_catalog'\nAS $function$\nbegin\n if not exists(select 1 from league_seasons.current_pointer p join league_seasons.season_registry r using(season_id) where p.singleton and p.season_id=new.season_id and r.status='active') then return new;end if;\n if tg_op='INSERT' then\n  -- Draft reports never generate alerts. A new approved row is an official correction.\n  if new.status='submitted' then perform league_experience.add_match_event(new.season_id,new.fixture_id,new.report_revision,'manager',null,null,'manager_match_review',new.updated_at);\n  elsif new.status='approved' then perform league_experience.add_match_event(new.season_id,new.fixture_id,new.report_revision,'referee',new.referee_uid,null,'referee_report',new.updated_at);end if;\n elsif old.status='submitted' and new.status in ('approved','rejected','changes-requested') then\n  perform league_experience.add_match_event(new.season_id,new.fixture_id,new.report_revision,'referee',new.referee_uid,null,'referee_report',new.updated_at);\n end if;\n return new;\nend $function$\n;\ncreate trigger league_capture_normalized_report after insert or update of status on league_seasons.match_report_v2 for each row execute function league_experience.capture_normalized_report();");
await db.exec("insert into league_seasons.season_roster values('s2','p-a2','A'),('s2','p-b2','B')");
const direct=async args=>(await db.query("select public.league_match_stats_v2_action('manager-result',$1::jsonb) d",[JSON.stringify({seasonId:'s2',...args})])).rows[0].d;
await actor(manager);
await rpc('create',{id:'direct',home:'A',away:'B',date:day,slot:2,competition:'league'});
const resultArgs={id:'direct',expectedRevision:0,homeScore:2,awayScore:1,goals:[{team:'home',scorerId:'p-a',ownGoal:false},{team:'home',scorerId:null,ownGoal:false},{team:'away',scorerId:'p-b',ownGoal:false}],cards:[],matchStats:{assists:[{goalIndex:0,playerId:'p-a2'}],cards:[{playerId:'p-b2',yellow:1,red:false}],bestDefenderId:'p-a2',bestGoalkeeperId:'p-b2',bestPlayerId:'p-a',participants:[{playerId:'p-a',teamId:'A',role:'forward'},{playerId:'p-a2',teamId:'A',role:'defender'},{playerId:'p-b',teamId:'B',role:'forward'},{playerId:'p-b2',teamId:'B',role:'goalkeeper'}],completeness:{participants:true,goals:false,assists:false,cards:true,awards:true}},reason:'Manager entered official result'};
await actor(player);await assert.rejects(direct(resultArgs),/Verified manager required/);await assert.rejects(rpc('manager-result',resultArgs),/Manager required/);
await actor(manager);
await assert.rejects(direct(resultArgs), /normalized_match_events.*check constraint/);
assert.equal((await list()).find(m=>m.id==='direct').status,'scheduled','original notification failure rolls back result');
await db.exec('reset role');
await db.exec(await readFile(new URL('../migrations/20261226_manager_result_notice_recipient.sql',import.meta.url),'utf8'));
await actor(manager);
await actor(manager);await assert.rejects(direct({...resultArgs,matchStats:{...resultArgs.matchStats,assists:[{goalIndex:0,playerId:'p-b'}]}}),/Ineligible assist/);
assert.equal((await list()).find(m=>m.id==='direct').status,'scheduled','stats rejection rolls back match status');
await assert.rejects(direct({...resultArgs,matchStats:{...resultArgs.matchStats,participants:resultArgs.matchStats.participants.map((p,i)=>i===0?{...p,minutes:16}:p)}}),/exceed official slot/);
assert.equal((await list()).find(m=>m.id==='direct').status,'scheduled','invalid minutes rolls back match');
resultArgs.matchStats.participants[0].minutes=15;
const rr=await direct(resultArgs);assert.equal(rr.status,'approved');assert.equal(rr.homeScore,2);assert.equal(rr.awayScore,1);
const prior=(await rpc('private-report',{id:'direct'}));assert.deepEqual(prior.homeRoster,['p-a','p-a2']);assert.deepEqual(prior.awayRoster,['p-b','p-b2']);assert.equal(prior.report.goals.length,3);
await db.exec('reset role');let row=(await db.query("select m.referee_uid,r.referee_uid as report_ref,r.reviewed_by,r.match_stats,r.cards,r.status from league_seasons.match_v2 m join league_seasons.match_report_v2 r using(season_id,fixture_id) where m.fixture_id='direct'")).rows[0];assert.equal(row.referee_uid,null);assert.equal(row.report_ref,null);assert.equal(row.reviewed_by,manager);assert.equal(row.match_stats.bestPlayerId,'p-a');assert.equal(row.cards.length,1);const metrics=(await db.query("select item from league_monthly.official_fixture_input('s2') where fixture_id='direct'")).rows[0].item;assert.equal(metrics.assignmentVerified,false);assert.equal(metrics.participantCoverage,true);assert.equal(metrics.participants.length,4);assert.equal(metrics.participants.find(x=>x.playerId==='p-a').metrics.goals,1);
await actor(manager);await assert.rejects(direct(resultArgs),/Revision conflict/);await assert.rejects(direct({...resultArgs,expectedRevision:1,reason:''}),/Correction reason required/);
await actor(second);const edit=await direct({...resultArgs,expectedRevision:1,homeScore:1,goals:resultArgs.goals.filter(x=>x.scorerId),matchStats:{assists:[{goalIndex:0,playerId:'p-a2'}]},reason:'Manager verified corrected result'});assert.equal(edit.homeScore,1);
await actor(manager);await rpc('create',{id:'with-ref',home:'A',away:'B',date:day,slot:3,competition:'league'});await rpc('assign',{id:'with-ref',expectedRevision:0,refereeUid:ref});
await direct({...resultArgs,id:'with-ref',expectedRevision:1});
await db.exec('reset role');row=(await db.query("select m.referee_uid,r.referee_uid as report_ref,r.reviewed_by from league_seasons.match_v2 m join league_seasons.match_report_v2 r using(season_id,fixture_id) where m.fixture_id='with-ref'")).rows[0];assert.equal(row.referee_uid,ref);assert.equal(row.report_ref,ref);assert.equal(row.reviewed_by,manager);
const notices=(await db.query("select fixture_id,recipient_uid,kind from league_experience.normalized_match_events order by fixture_id")).rows;assert.deepEqual(notices,[{fixture_id:'with-ref',recipient_uid:ref,kind:'referee_report'}]);
// The production-compatible patch preserves old reports and adds two explicit direct goal types.
await db.exec(await readFile(new URL('../migrations/20261226_set_piece_goal_type.sql',import.meta.url),'utf8'));
await db.exec(`alter table league_private.snapshot add column id integer default 1; update league_private.snapshot set state=state||'{"publishPlayers":true,"profiles":{"p-a":{"name":"A scorer"},"p-b":{"name":"B scorer"}}}'::jsonb;`);
const types=[{goalIndex:0,playerId:null,goalType:'penalty'},{goalIndex:1,playerId:null,goalType:'free-kick'}];
const corrected={...resultArgs,expectedRevision:2,homeScore:1,goals:resultArgs.goals.filter(x=>x.scorerId),matchStats:{...resultArgs.matchStats,assists:types,completeness:{participants:true,goals:true,assists:true,cards:true,awards:true}},reason:'Classify two direct set-piece goals'};
await actor(player);await assert.rejects(direct(corrected),/Verified manager required/);
await actor(manager);
for(const invalid of [{goalIndex:0,playerId:'p-a2',goalType:'penalty'},{goalIndex:0,playerId:null,goalType:'random'},{goalIndex:0,playerId:null,goalType:null}])await assert.rejects(direct({...corrected,matchStats:{...corrected.matchStats,assists:[invalid,types[1]]}}),/Invalid direct set-piece goal/);
assert.equal((await list()).find(m=>m.id==='direct').revision,2,'rejected method cannot alter the official report');
const res=await direct(corrected);assert.equal(res.status,'approved');assert.equal(res.homeScore,1);assert.equal(res.awayScore,1);
await db.exec('reset role');const saved=(await db.query("select match_stats from league_seasons.match_report_v2 where fixture_id='direct' and status='approved' order by report_revision desc limit 1")).rows[0].match_stats;assert.deepEqual(saved.assists,types);
const projected=(await db.query("select public.league_match_stats_public('s2','direct') result")).rows[0].result;assert.deepEqual(projected.goals.map(x=>[x.scorerLabel,x.assistStatus,x.assistLabel,x.goalType]),[['A scorer','none',null,'penalty'],['B scorer','none',null,'free-kick']]);
const projMetrics=(await db.query("select item from league_monthly.official_fixture_input('s2') where fixture_id='direct'")).rows[0].item;assert.ok(projMetrics.participants.every(x=>x.metrics.assists===0));assert.equal(projMetrics.participants.find(x=>x.playerId==='p-a').metrics.goals,1);
// A player can play multiple positions during a school match. Reproduce the old rejection before applying the patch.
const flexible={...corrected,expectedRevision:3,matchStats:{...corrected.matchStats,bestDefenderId:'p-a',bestGoalkeeperId:'p-a2'},reason:'Confirm awards for secondary roles'};
await actor(manager);await assert.rejects(direct(flexible),/Award does not match verified playing role/);
await db.exec('reset role');
await db.exec(await readFile(new URL('../migrations/20261226_flexible_match_awards.sql',import.meta.url),'utf8'));
await actor(player);await assert.rejects(direct(flexible),/Verified manager required/);
await actor(manager);
await assert.rejects(direct({...flexible,matchStats:{...flexible.matchStats,bestGoalkeeperId:'p-unknown'}}),/Ineligible match award player/);
await assert.rejects(direct({...flexible,matchStats:{...flexible.matchStats,participants:flexible.matchStats.participants.filter(x=>x.playerId!=='p-a2')}}),/Event player not in confirmed participants/);
const flex=await direct(flexible);assert.equal(flex.status,'approved');
await db.exec('reset role');
const flexSaved=(await db.query("select match_stats from league_seasons.match_report_v2 where fixture_id='direct' and status='approved' order by report_revision desc limit 1")).rows[0].match_stats;
assert.deepEqual(flexSaved,flexible.matchStats,'all coverage flags, awards, roles, assists and cards are retained');
console.log('PASS cross-position awards, complete coverage, manager and participant safeguards');
await db.close();console.log('PASS manager quick result: manager permission, real scorer and stats validation, unassigned official match, no fabricated referee, revision and correction, atomic rollback, existing assignment preserved');
