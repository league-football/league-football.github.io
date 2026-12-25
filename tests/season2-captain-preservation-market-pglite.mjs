import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
import {PGlite} from '@electric-sql/pglite';
const db=new PGlite();
const ids=Object.fromEntries(['mgr','mgr2','capA','capB','p3','p5','outsider'].map((k,i)=>[k,'00000000-0000-0000-0000-00000000000'+(i+1)]));
const {mgr,mgr2,capA,capB,p3,p5,outsider}=ids;
const load=async path=>db.exec(await readFile(new URL('../'+path,import.meta.url),'utf8'));
await db.exec(`
create role anon;create role authenticated;create role service_role;
create schema auth;create schema league_ops;create schema league_player_v1;create schema league_market;create schema league_private;create schema league_seasons;
grant usage on schema auth,league_market,league_seasons to anon,authenticated;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('app.actor',true),'')::uuid$$;
create function league_player_v1.active_uid() returns uuid language sql stable as $$select case when current_setting('app.stale',true)='true' then null::uuid else auth.uid() end$$;
create function league_seasons.is_admin() returns boolean language sql stable as $$select auth.uid() in ('${mgr}','${mgr2}')$$;
create table auth.users(id uuid primary key,email_confirmed_at timestamptz,deleted_at timestamptz,banned_until timestamptz,raw_app_meta_data jsonb);
insert into auth.users select x,now(),null,null,case when x in ('${mgr}','${mgr2}') then '{"league_admin":true}'::jsonb else '{}'::jsonb end from unnest(array['${mgr}','${mgr2}','${capA}','${capB}','${p3}','${p5}','${outsider}']::uuid[]) x;
create table league_player_v1.bindings(uid uuid primary key,player_id text unique);
insert into league_player_v1.bindings values('${capA}','a1'),('${capB}','b1'),('${p3}','a3'),('${p5}','b2');
create table league_player_v1.account_restrictions(uid uuid primary key);
create table league_ops.referees(user_id uuid primary key,active boolean);
create table league_market.captain_accounts(team text primary key,user_id uuid unique);
insert into league_market.captain_accounts values('A','${capA}'),('B','${capB}');
create table league_market.listings(player_id text primary key,seller text,price numeric,created_at timestamptz default now(),actor uuid);
create table league_market.requests(id uuid primary key default gen_random_uuid(),player_id text,player_name text,buyer text,seller text,price numeric,status text,created_at timestamptz default now(),updated_at timestamptz default now(),buyer_actor uuid,seller_actor uuid,admin_actor uuid);
create table league_market.events(id bigint generated always as identity primary key,request_id uuid,actor uuid,actor_role text,actor_team text,event text,player_id text,buyer text,seller text,price numeric,created_at timestamptz default now());
create table league_market.seen(user_id uuid primary key,last_id bigint);
create table league_private.snapshot(id int primary key,state jsonb,revision bigint,updated_at timestamptz default now());
create table league_private.audit(id bigint generated always as identity primary key,actor uuid,revision bigint,previous_state jsonb);
insert into league_private.snapshot values(1,'{"league":{"meta":{"seasonId":"old"},"teams":[],"players":[],"weeklyFixtures":[]},"profiles":{}}',1,now());
create table league_seasons.archives(season_id text primary key,title text,archived_at timestamptz default now(),payload jsonb,source_revision bigint,actor uuid);
insert into league_seasons.archives(season_id,title) values('old','Archived test');
create table league_seasons.drafts(season_id text primary key);create table league_seasons.draft_config(season_id text primary key);
-- Reconstructed existing market helpers from read-only definitions; no actual rows.
create function league_market.num(v text) returns numeric language plpgsql immutable set search_path=pg_catalog as $$declare a text;begin a:=translate(trim(coalesce(v,'')),'۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩٫','01234567890123456789.');if a!~'^[0-9]{1,9}([.][0-9]{1,2})?( میلیون تومان)?$' then return null;end if;return split_part(a,' ',1)::numeric;end$$;
create function league_market.budget(s jsonb,team_name text) returns numeric language sql immutable set search_path=pg_catalog as $$select league_market.num(t->>'budget') from jsonb_array_elements(s#>'{league,teams}') t where t->>'name'=team_name limit 1$$;
create function league_market.player(s jsonb,pid text) returns jsonb language sql immutable set search_path=pg_catalog as $$select case when p is null then null else p||coalesce(s->'profiles'->pid,'{}'::jsonb)||jsonb_build_object('id',pid,'base_team',p->>'team','base_name',p->>'name') end from (select x p from jsonb_array_elements(s#>'{league,players}') x where x->>'id'=pid limit 1) q$$;
create function league_market.eligible(s jsonb,p jsonb) returns boolean language sql immutable set search_path=pg_catalog as $$select coalesce(p is not null and p->>'team'=p->>'base_team' and league_market.num(p->>'price') is not null and exists(select 1 from jsonb_array_elements(s#>'{league,teams}') t where t->>'name'=p->>'team') and not exists(select 1 from jsonb_array_elements(s#>'{league,teams}') t where t->>'name'=p->>'team' and t->>'captain' in (p->>'name',p->>'base_name')) and coalesce(p->>'contract','') not like '%قرض%' and not exists(select 1 from jsonb_array_elements(coalesce(s#>'{league,loans}','[]'::jsonb)) l where l->>'player' in (p->>'name',p->>'base_name') and coalesce(l->>'state','') !~ '(پایان|تمام|بازگشت|لغو|منقضی|خاتمه)'),false)$$;
`);
await load('supabase/migrations/20261203000500_league_contracts.sql');
await db.exec(`alter table league_contracts.contracts add column release_clause numeric;create function league_contracts.is_primary(adm boolean) returns boolean language sql stable as $$select adm and auth.uid()='${mgr}'$$;`);
await load('supabase/migrations/20261203001100_activate_release_clause.sql');
await load('supabase/migrations/20261203001000_captain_sale.sql');
for(const p of ['20261223_season2_core_proposal.sql','20261223_season2_captain_adapter_proposal.sql','20261223_season2_matchops_proposal.sql','20261223_season2_zmatch_roster_proposal.sql','20261223_season2_statistics_proposal.sql','20261223_season2_zzzmarket_sync_proposal.sql','20261223_season2_zzzzmarket_session_guard_proposal.sql'])await load('migrations/'+p);
await db.exec('create schema league_experience;create schema league_season2_accounts');await load('migrations/20261225_captain_preservation_proposal.sql');await load('migrations/20261225_minimum_team_roster_proposal.sql');
const actor=async id=>{await db.exec('reset role');await db.query("select set_config('app.actor',$1,false),set_config('app.stale','false',false)",[id]);await db.exec('set role authenticated');};
const root=()=>db.exec('reset role');
const q=async(sql,params=[]) => (await db.query(sql,params)).rows;
const rpc=async(op,pid=null,rid=null,confirm=false) => (await q('select public.league_market_action($1,$2,$3,$4) value',[op,pid,rid,confirm]))[0].value;
await actor(capA);await db.query("select set_config('app.stale','true',false)");assert.equal((await rpc('read')).captain_team,'A');await root();await db.query("select set_config('app.actor',$1,false),set_config('app.stale','false',false)",[mgr]);
// Before normalized activation the old-season snapshot remains untouched by the adapter.
await db.exec("update league_private.snapshot set state=state||'{\"news\":\"legacy still works\"}',revision=2 where id=1");
await db.exec(`insert into league_seasons.season_registry(season_id,title,status,start_date,rules,actor) values('s2','New season','active',current_date-2,'{"approved":true,"win":3,"draw":1,"loss":0,"tieBreakers":["goalDifference"],"completeFixtureHistory":true}','${mgr}');
insert into league_seasons.season_teams(season_id,team_id,name,captain_id,initial_budget,initial_points) values('s2','ta','A','a1',10,0),('s2','tb','B','b1',10,0);
insert into league_seasons.season_roster values('s2','a1','ta'),('s2','a2','ta'),('s2','a3','ta'),('s2','b1','tb'),('s2','b2','tb'),('s2','b3','tb'),('s2','a4','ta'),('s2','b4','tb');
insert into league_seasons.season_initial_ledger(season_id,team_id,kind,amount,actor) values('s2','ta','budget',10,'${mgr}'),('s2','tb','budget',10,'${mgr}');
insert into league_seasons.season_captain_role_v3 values('s2','ta','a1','${capA}','legacy'),('s2','tb','b1','${capB}','linked');
-- Cap A uses a verified preserved legacy captain account with no player binding.
delete from league_player_v1.bindings where uid='${capA}';
insert into league_seasons.current_pointer values(true,'s2');`);
const state={publishPlayers:true,profiles:{},league:{meta:{seasonId:'s2',seasonStatus:'active',championTarget:100},weeklyFixtures:[],teams:[{id:'ta',name:'A',captain:'Cap A',budget:'۱۰ میلیون تومان',points:0},{id:'tb',name:'B',captain:'Cap B',budget:'10 میلیون تومان',points:0}],players:[{id:'a1',name:'Cap A',team:'A',price:'2'},{id:'a2',name:'Player A2',team:'A',price:'3'},{id:'a3',name:'Successor A',team:'A',price:'3'},{id:'b1',name:'Cap B',team:'B',price:'2'},{id:'b2',name:'Successor B',team:'B',price:'3'},{id:'b3',name:'Unverified B',team:'B',price:'3'},{id:'a4',name:'Player A4',team:'A',price:'2'},{id:'b4',name:'Player B4',team:'B',price:'2'},{id:'a5',name:'Available A5',team:'',price:'2'}],loans:[],captains:[],statuses:[]}};
await db.query('update league_private.snapshot set state=$1::jsonb,revision=3 where id=1',[JSON.stringify(state)]);
assert.equal((await q("select count(*) n from league_contracts.seasons where season_id='s2'"))[0].n,1);
assert.deepEqual((await q('select amount::text val from league_seasons.season_current_budget_v2 order by team_id')).map(x=>x.val),['10.00','10.00']);
await db.exec(`insert into league_contracts.contracts(season_id,player_id,team,duration,start_date,end_date) values('s2','a2','A','30',current_date-1,current_date+29);
insert into league_seasons.match_v2(season_id,fixture_id,home_team_id,away_team_id,match_date,slot,competition,status,home_score,away_score,home_roster,away_roster,updated_by) values('s2','played','ta','tb',current_date-1,2,'league','approved',1,0,'["a2"]','["b1"]','${mgr}'),('s2','next','ta','tb',current_date+1,2,'league','scheduled',null,null,'[]','[]','${mgr}');
insert into league_seasons.release_certificates values('s2',0,3,repeat('a',40),'synthetic restore evidence','synthetic full suite','synthetic role adapters','{}',now());
insert into league_seasons.match_report_v2(season_id,fixture_id,report_revision,referee_uid,home_score,away_score,goals,cards,notes,status) values('s2','played',1,'${mgr}',1,0,'[{"team":"home","scorerId":"a2"}]','[]','','approved');
insert into league_seasons.match_team_state_v2(season_id,fixture_id,team_id,revision,lineup_status,lineup_players,approved_by,approval_reason,updated_by) values('s2','next','ta',1,'approved','[{"id":"a2"}]','${mgr}','Verified initial','${mgr}');`);
// Existing market RPC is the exact repository migration, not a mock snapshot update.
await actor(capA);await db.query("select set_config('app.stale','true',false)");await assert.rejects(rpc('list','a2'),/Verified active account/);await assert.rejects(q('select public.league_market_view()'),/Verified active account/);await assert.rejects(q('select league_market.act_market_legacy_v1($1,$2,$3,$4)',['list','a2',null,false]),/permission denied/);await actor(capA);await rpc('list','a2');await actor(capB);await db.query("select set_config('app.stale','true',false)");await assert.rejects(rpc('inquire','a2'),/Verified active account/);await actor(capB);await rpc('inquire','a2');await root();const rid=(await q("select id from league_market.requests where player_id='a2'"))[0].id;
await actor(capA);await db.query("select set_config('app.stale','true',false)");await assert.rejects(rpc('accept',null,rid),/Verified active account/);await actor(capA);await rpc('accept',null,rid);await root();
// A real market approval cannot reduce a team below the approved roster floor.
await db.exec(`update league_seasons.season_registry set rules=jsonb_set(rules,'{minRoster}','4') where season_id='s2'`);
const beforeMin=(await q('select state,revision from league_private.snapshot where id=1'))[0];
const beforeRequest=(await q('select * from league_market.requests where id=$1',[rid]))[0];
await actor(mgr2);await assert.rejects(rpc('approve',null,rid,true),/حداقل تعداد بازیکنان تیم/);await root();
assert.deepEqual((await q('select state,revision from league_private.snapshot where id=1'))[0],beforeMin);
assert.deepEqual((await q('select * from league_market.requests where id=$1',[rid]))[0],beforeRequest);
assert.equal((await q("select count(*) n from league_seasons.season_roster where team_id='ta'"))[0].n,4);
// Add the existing unassigned player legitimately via manager mutation.
await db.query("select set_config('app.actor',$1,false)",[mgr]);
await db.exec(`update league_private.snapshot set state=jsonb_set(state,'{league,players,8,team}','"A"'),revision=revision+1 where id=1`);
assert.equal((await q("select count(*) n from league_seasons.season_roster where team_id='ta'"))[0].n,5);
// Same real transfer succeeds at four, without a cap on the receiving team.
await actor(mgr2);await rpc('approve',null,rid,true);await root();
assert.equal((await q("select count(*) n from league_seasons.season_roster where team_id='ta'"))[0].n,4);
assert.equal((await q("select count(*) n from league_seasons.season_roster where team_id='tb'"))[0].n,5);
assert.equal((await q("select team_id from league_seasons.season_roster where player_id='a2'"))[0].team_id,'tb');
assert.deepEqual((await q('select amount::text val from league_seasons.season_current_budget_v2 order by team_id')).map(x=>x.val),['13.00','7.00']);
assert.equal((await q("select status from league_contracts.contracts where player_id='a2'"))[0].status,'transferred');
assert.deepEqual((await q("select home_roster from league_seasons.match_v2 where fixture_id='played'"))[0].home_roster,['a2']);
assert.equal((await q("select lineup_status from league_seasons.match_team_state_v2 where fixture_id='next'"))[0].lineup_status,'changes-requested');
assert.equal((await q("select count(*) n from league_seasons.season_market_history_v2 where kind='budget' and old_value is not null"))[0].n,2);
assert.equal((await q("select sum(amount)::text total from league_seasons.season_initial_ledger where kind='budget'"))[0].total,'20');
// Existing real captain-sale RPC includes nested act_market(list), which needs the outgoing grant until commit.
await actor(capA);await q('select public.league_captain_sale($1,$2,true)',['a1','a3']);await root();
assert.equal((await q("select captain_id from league_seasons.season_teams where team_id='ta'"))[0].captain_id,'a3');
assert.equal((await q("select user_id from league_market.captain_accounts where team='A'"))[0].user_id,p3);
assert.equal((await q("select count(*) n from league_market.listings where player_id='a1'"))[0].n,1);
await actor(capA);await assert.rejects(rpc('list','a1'),/حساب مجاز نیست/);await actor(p3);assert.equal((await rpc('read')).captain_team,'A');await root();
const checkpoint=async()=>({snapshot:(await q('select state,revision from league_private.snapshot where id=1'))[0],history:(await q('select count(*) n from league_seasons.season_market_history_v2'))[0].n,requests:(await q('select count(*) n from league_market.requests'))[0].n,audit:(await q('select count(*) n from league_private.audit'))[0].n,listings:(await q('select count(*) n from league_market.listings'))[0].n});
const prior=await checkpoint();await actor(capB);await assert.rejects(q('select public.league_captain_sale($1,$2,true)',['b1','b3']),/verified linked account/);await root();assert.deepEqual(await checkpoint(),prior);
// Failed stale/malformed snapshot cannot change previous membership, budget, roles or audit.
await db.query("select set_config('app.actor',$1,false),set_config('app.stale','true',false)",[mgr]);await assert.rejects(db.exec("update league_private.snapshot set state=jsonb_set(state,'{league,teams,0,budget}','\"99\"'),revision=revision+1 where id=1"),/Verified active account/);assert.deepEqual(await checkpoint(),prior);
await db.query("select set_config('app.stale','false',false)");await assert.rejects(db.exec("update league_private.snapshot set state=jsonb_set(state,'{league,players,5,team}','\"Unknown\"'),revision=revision+1 where id=1"),/outside normalized season/);assert.deepEqual(await checkpoint(),prior);
// Former player remains in individual statistics but not the current team roster.
await db.exec(`update league_private.snapshot set state=jsonb_set(jsonb_set(state,'{league,players,1,team}','""'),'{profiles,a2,team}','""'),revision=revision+1 where id=1`);
assert.equal((await q("select count(*) n from league_seasons.season_roster where player_id='a2'"))[0].n,0);
await db.exec(`insert into league_seasons.match_points_adjustment_v2(season_id,team_id,request_id,delta,reason,actor) values('s2','tb',gen_random_uuid(),5,'Synthetic official adjustment','${mgr}')`);
let stats=(await q("select public.league_stats_read('s2') data"))[0].data;
assert.equal(stats.players.find(x=>x.id==='a2').currentMember,false);assert.equal(stats.players.find(x=>x.id==='a2').teamId,'tb');
assert.equal(stats.fixtures.find(x=>x.id==='played').events[0].playerId,'a2');
assert.equal(stats.teams.find(x=>x.id==='ta').budget,13);assert.equal(stats.teams.find(x=>x.id==='ta').initialBudget,10);assert.equal(stats.teams.find(x=>x.id==='ta').budgetBasis,'current');
const center=require('../league-season-stats-center.js'), projected=center.analyse(center.snapshot(stats));
assert.equal(projected.players.find(x=>x.playerId==='a2').goals,1);assert.equal(projected.players.find(x=>x.playerId==='a2').currentMember,false);assert.ok(!projected.teams.find(x=>x.id==='tb').profile.playerIds.includes('a2'));
assert.equal(projected.teams.find(x=>x.id==='ta').profile.budget,13);assert.equal(projected.teams.find(x=>x.id==='tb').profile.rank,1);assert.equal(projected.teams.find(x=>x.id==='ta').profile.rank,2);
// Archive/closed season keeps its final budget and stable stats without using initial as current.
await db.exec("update league_seasons.season_registry set status='closed' where season_id='s2'; update league_private.snapshot set state=jsonb_set(state,'{league,meta,seasonStatus}','\"closed\"'),revision=revision+1 where id=1;");
stats=(await q("select public.league_stats_read('s2') data"))[0].data;assert.equal(stats.teams.find(x=>x.id==='ta').budgetBasis,'final');assert.equal(stats.teams.find(x=>x.id==='ta').budget,13);assert.equal(stats.players.find(x=>x.id==='a2').currentMember,false);
await assert.rejects(db.exec('delete from league_seasons.season_market_history_v2'),/immutable/);
await actor(outsider);await assert.rejects(q('select * from league_seasons.season_current_budget_v2'),/permission denied/);await assert.rejects(q('select * from league_seasons.season_market_history_v2'),/permission denied/);
await db.close();console.log('PASS actual repository legacy market/verified captain sale + real contract trigger, normalized roster/budget/history, historical freeze, rollback and privacy in disposable PGlite');
