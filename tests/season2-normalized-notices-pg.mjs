import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const manager='00000000-0000-0000-0000-000000000001',manager2='00000000-0000-0000-0000-000000000002',ref='00000000-0000-0000-0000-000000000003',otherRef='00000000-0000-0000-0000-000000000004',capA='00000000-0000-0000-0000-000000000005',capB='00000000-0000-0000-0000-000000000006',player='00000000-0000-0000-0000-000000000007';
const db=new PGlite();
await db.exec(`
create role anon;create role authenticated;create role service_role;
create schema extensions;
-- The pinned PGlite 0.3.14 fixture does not ship pgcrypto; PostgreSQL's native
-- SHA-256 is equivalent for the dispatcher token hash (UTF-8 text).
create function extensions.digest(v text,alg text) returns bytea language sql immutable as $$select case when alg='sha256' then sha256(convert_to(v,'UTF8')) end$$;
create schema auth;create schema league_ops;create schema league_player_v1;create schema league_market;create schema league_private;create schema league_seasons;
create function auth.uid() returns uuid language sql stable as $q$ select nullif(current_setting('app.actor',true),'')::uuid $q$;
create function league_player_v1.active_uid() returns uuid language sql stable as $q$ select case when current_setting('app.stale',true)='true' then null::uuid else auth.uid() end $q$;
create function league_seasons.is_admin() returns boolean language sql stable as $q$ select auth.uid() in ('${manager}','${manager2}') $q$;
create table auth.users(id uuid primary key,email_confirmed_at timestamptz,deleted_at timestamptz,banned_until timestamptz);
insert into auth.users values('${manager}',now(),null,null),('${manager2}',now(),null,null),('${ref}',now(),null,null),('${otherRef}',now(),null,null),('${capA}',now(),null,null),('${capB}',now(),null,null),('${player}',now(),null,null);
create table league_ops.referees(user_id uuid primary key,active boolean,label text);
insert into league_ops.referees values('${ref}',true,'QA ref'),('${otherRef}',true,'Other QA ref');
create table league_market.captain_accounts(user_id uuid,team text);
insert into league_market.captain_accounts values('${capA}','Team A'),('${capB}','Team B');
create table league_player_v1.bindings(uid uuid,player_id text);
insert into league_player_v1.bindings values('${capA}','a1'),('${capB}','b1'),('${player}','a3');
create table league_player_v1.account_restrictions(uid uuid);
create table league_private.snapshot(id integer,state jsonb);
insert into league_private.snapshot values(1,'{"league":{"players":[{"id":"a1","name":"Synthetic A1"},{"id":"a2","name":"Synthetic A2"},{"id":"a3","name":"Synthetic A3"},{"id":"b1","name":"Synthetic B1"},{"id":"b2","name":"Synthetic B2"}]},"profiles":{"a1":{"name":"Captain A","phone":"PRIVATE PHONE"}}}');
create table league_seasons.archives(payload jsonb,season_id text,archived_at timestamptz);
create table league_seasons.season_registry(season_id text primary key,status text,rules jsonb,start_date date default '2020-01-01',end_date date);
create table league_seasons.season_teams(season_id text,team_id text,name text,captain_id text,initial_points bigint default 0,primary key(season_id,team_id));
create table league_seasons.season_roster(season_id text,player_id text,team_id text);
create table league_seasons.current_pointer(singleton boolean primary key,season_id text);
insert into league_seasons.season_registry(season_id,status,rules) values('s2','active','{"approved":true,"allowedWeekdays":[0,1,2,3,4,5,6],"allowedSlots":[2,3,4,5],"excludedDates":[],"requireApprovedLineups":true,"cupFormat":{"legs":1,"penaltyPolicy":"allowed","byePolicy":"seeded-first"},"win":3,"draw":1,"loss":0,"tieBreakers":["goalDifference"]}');
insert into league_seasons.current_pointer values(true,'s2');
insert into league_seasons.season_teams values('s2','A','Team A','a1',0),('s2','B','Team B','b1',0),('s2','C','Team C','c1',0);
insert into league_seasons.season_roster values('s2','a1','A'),('s2','a2','A'),('s2','a3','A'),('s2','b1','B'),('s2','b2','B'),('s2','c1','C');
update league_private.snapshot set state=jsonb_set(jsonb_set(state,'{league,meta}','{"seasonId":"s2","seasonStatus":"active"}'::jsonb),'{league,teams}','[{"name":"Team A"},{"name":"Team B"},{"name":"Team C"}]'::jsonb);
create schema league_review;create table league_review.requests(id uuid,actor uuid,status text,updated_at timestamptz);
create table league_ops.referee_appeals(id uuid,owner uuid,player_id text,status text,updated_at timestamptz);
create function league_ops.arr(v jsonb) returns jsonb language sql immutable as $$select coalesce(v,'[]'::jsonb)$$;
create function league_ops.player_team(s jsonb,pid text) returns text language sql immutable as $$select case when pid in ('a1','a2','a3') then 'Team A' when pid in ('b1','b2') then 'Team B' else 'Team C' end$$;
create schema league_contracts;create table league_contracts.seasons(season_id text,planned_end date,closed_at date);
create table league_contracts.contracts(id uuid,season_id text,player_id text,team text,duration text,status text,start_date date,end_date date,release_clause numeric,created_at timestamptz);
create schema league_insights;create table league_insights.notices(id bigint generated always as identity primary key,revision bigint not null,kind text not null check(kind in ('result','schedule','cancelled','transfer','notice','rules','draw','champion')),item_key text not null,home text,away text,created_at timestamptz not null default now(),unique(revision,kind,item_key));
alter table league_insights.notices enable row level security;revoke all on league_insights.notices from public,anon,authenticated;
insert into league_insights.notices(revision,kind,item_key,home,away) values(7,'notice','legacy',null,null);
create function public.league_season_core_view(id_arg text) returns jsonb language sql stable security definer as $$select jsonb_build_object('id',r.season_id,'status',r.status,'current',true) from league_seasons.current_pointer p join league_seasons.season_registry r using(season_id) where p.singleton$$;
grant usage on schema auth,league_seasons,league_insights to authenticated,anon;

`);
// Actual source public feed projection, experience and normalized operation migrations, on a fake DB only.
const read=f=>readFile(new URL('../'+f,import.meta.url),'utf8');
const insight=await read('migrations/002-insights.sql');
await db.exec(insight.slice(insight.indexOf('create or replace function league_insights.view_notices()'),insight.indexOf('create or replace function league_insights.value_history')));
await db.exec(insight.slice(insight.indexOf('create or replace function public.league_notices()'),insight.indexOf('create or replace function public.league_value_history')));
await db.exec('revoke all on function league_insights.view_notices() from public,anon,authenticated;grant execute on function league_insights.view_notices() to anon,authenticated;');
for(const path of ['20261223_season2_matchops_proposal.sql','20261223_season2_zmatch_roster_proposal.sql','20261223_season2_zcup_bracket_proposal.sql'])await db.exec(await read('migrations/'+path));
const account=await read('migrations/007-season2-account-proposal.sql');await db.exec(account.slice(account.indexOf('create schema if not exists league_season2_accounts'),account.indexOf('-- Surgical compatibility migration')));
await db.exec(await read('migrations/006-season2-experience-notices-proposal.sql'));
await db.exec(await read('migrations/20261223_season2_notice_account_bridge_proposal.sql'));
await db.exec(await read('migrations/20261224_season2_normalized_notice_proposal.sql'));
// Actual existing device dispatcher, loaded without Vault key generation.
// Every endpoint/token here is synthetic; this SQL test never makes a network request.
const push=await read('supabase/migrations/20261203000100_league_push.sql');
await db.exec(push.slice(0,push.lastIndexOf('do $$')));
await db.exec(await read('supabase/migrations/20261203000300_league_push_claim_fix.sql'));

const actor=async(id,role='authenticated')=>{await db.exec('reset role');await db.query("select set_config('app.actor',$1,false)",[id]);await db.exec('set role '+role)};
const rpc=async(name,op,args)=>(await db.query('select public.'+name+'($1,$2::jsonb) d',[op,JSON.stringify(args)])).rows[0].d;
const match=(op,args={})=>rpc('league_match_v2_action',op,{seasonId:'s2',id:'m1',...args});
const roster=(op,args={})=>rpc('league_match_roster_v2_action',op,{seasonId:'s2',id:'m1',...args});
const cup=(op,args={})=>rpc('league_cup_v2_action',op,{seasonId:'s2',bracketId:'cup',...args});
const feed=(op='view',args={})=>rpc('league_experience_notice_v1',op,args);
const publicFeed=async()=>(await db.query('select public.league_notices() d')).rows[0].d;
const kinds=async()=> (await feed()).items.map(x=>x.kind).sort();
const publicKinds=async()=> (await publicFeed()).map(x=>x.kind).sort();
const day=(await db.query("select (now() at time zone 'Asia/Tehran')::date::text AS day")).rows[0].day;
const tomorrow=(await db.query("select ((now() at time zone 'Asia/Tehran')::date+1)::text AS day")).rows[0].day;
const pl=id=>({id,role:'starter',position:'att'});
const pushRpc=(op,args={})=>rpc('league_push_internal',op,args);
const fakeDevices=[['all','all',''],['a','favorite','Team A'],['b','favorite','Team B'],['c','favorite','Team C'],['optout','all','']];
const devToken=id=>String(fakeDevices.findIndex(x=>x[0]===id)+1).repeat(64);
const devEndpoint=id=>'https://fcm.googleapis.com/fcm/send/qa-only-'+id;
const dispatcher=async()=>actor('','service_role');
const finishPush=(d,outcome)=>pushRpc('finish',{id:d.id,lease:d.lease,target:d.target,outcome});

try {
 await actor('', 'anon');assert.deepEqual(await publicKinds(),['notice']);await assert.rejects(feed(),/permission denied/);await assert.rejects(pushRpc('claim'),/permission denied/);
 await dispatcher();for(const [id,preference,favorite] of fakeDevices){assert.equal((await pushRpc('subscribe',{token:devToken(id),endpoint:devEndpoint(id),preference,favorite})).ok,true);}
 assert.equal((await pushRpc('unsubscribe',{token:devToken('optout')})).ok,true);assert.deepEqual(await pushRpc('claim'),[]);

 await actor(player);await assert.rejects(match('create',{home:'A',away:'B',date:day,slot:2,competition:'league'}),/Manager required/);
 await actor(manager);await match('create',{home:'A',away:'B',date:day,slot:2,competition:'league'});
 assert.deepEqual(await publicKinds(),['notice','schedule']);
 await dispatcher();let claimed=await pushRpc('claim');assert.deepEqual(claimed.map(d=>d.endpoint).sort(),['a','all','b'].map(devEndpoint).sort());assert.ok(claimed.every(d=>Object.keys(d).sort().join(',')==='endpoint,id,lease,target'));assert.deepEqual(await pushRpc('claim'),[]); // lease prevents a simultaneous duplicate
 for(const d of claimed)assert.equal((await finishPush(d,'sent')).ok,true);assert.deepEqual(await pushRpc('claim'),[]);
 await actor(manager);await match('assign',{expectedRevision:0,refereeUid:ref});
 await dispatcher();assert.deepEqual(await pushRpc('claim'),[]); // a private assignment never becomes a public push

 await actor(manager2);await assert.rejects(match('assign',{expectedRevision:0,refereeUid:otherRef}),/Revision conflict/);await match('assign',{expectedRevision:1,refereeUid:ref}); // same assignee does not emit a duplicate
 assert.deepEqual(await publicKinds(),['notice','schedule']);assert.deepEqual(await kinds(),[]);
 await actor(ref);let f=await feed();assert.deepEqual(f.items.map(x=>x.kind),['referee_assignment']);const refNotice=f.items[0].id;assert.deepEqual(Object.keys(f.items[0]).sort(),['createdAt','id','kind','read']);await feed('ack',{id:refNotice});assert.ok((await feed()).items[0].read);
 await actor(otherRef);assert.deepEqual(await kinds(),[]);await assert.rejects(feed('ack',{id:refNotice}),/event not available/);
 await actor(player);assert.deepEqual(await kinds(),[]);await assert.rejects(db.query('select * from league_experience.normalized_match_events'),/permission denied/);await assert.rejects(db.query('select league_experience.normalized_match_notice_items($1,true)',[ref]),/permission denied/);
 // Schedule changes to the previously assigned referee and the public feed, each once.
 await actor(manager);await match('create',{id:'m2',home:'A',away:'C',date:day,slot:3,competition:'league'});await match('assign',{id:'m2',expectedRevision:0,refereeUid:otherRef});await match('postpone',{id:'m2',expectedRevision:1,reason:'PRIVATE postpone reason'});
 await match('reschedule',{id:'m2',expectedRevision:2,date:tomorrow,slot:3,reason:'PRIVATE change reason'});await match('assign',{id:'m2',expectedRevision:3,refereeUid:ref});await match('cancel',{id:'m2',expectedRevision:4,reason:'PRIVATE cancel reason'});
 assert.deepEqual(await publicKinds(),['cancelled','notice','schedule','schedule','schedule','schedule']);
 await dispatcher();claimed=await pushRpc('claim');assert.deepEqual(claimed.map(d=>d.endpoint).sort(),['a','all','c'].map(devEndpoint).sort());
 const retryDevice=claimed.find(d=>d.endpoint===devEndpoint('c'));for(const d of claimed)await finishPush(d,d===retryDevice?'retry':'sent');
 assert.deepEqual(await pushRpc('claim'),[]);await db.exec('reset role');await db.query("update league_push.devices set next_attempt=now() where endpoint=$1",[devEndpoint('c')]);await dispatcher();claimed=await pushRpc('claim');assert.deepEqual(claimed.map(d=>d.endpoint),[devEndpoint('c')]);await finishPush(claimed[0],'sent');assert.deepEqual(await pushRpc('claim'),[]);

 await actor(otherRef);assert.equal((await kinds()).filter(k=>k==='referee_assignment').length,3);await actor(ref);assert.equal((await kinds()).filter(k=>k==='referee_assignment').length,3);
 // Roster changes remain private; the two managers see one submission each per team.
 await actor(manager);await roster('eligibility',{teamId:'A',playerId:'a1',eligible:true,expectedRevision:0,reason:'eligibility verified'});await roster('eligibility',{teamId:'B',playerId:'b1',eligible:true,expectedRevision:0,reason:'eligibility verified'});
 await actor(capA);await roster('submit-lineup',{teamId:'A',expectedRevision:1,players:[pl('a1')]});assert.deepEqual(await kinds(),[]);
 await actor(capB);assert.deepEqual(await kinds(),[]);await roster('submit-lineup',{teamId:'B',expectedRevision:1,players:[pl('b1')]});
 await actor(manager);assert.deepEqual(await kinds(),['manager_lineup_review','manager_lineup_review']);await roster('return-lineup',{teamId:'A',expectedRevision:2,reason:'PRIVATE request changes'});
 await actor(manager2);assert.deepEqual(await kinds(),['manager_lineup_review','manager_lineup_review']);await roster('approve-lineup',{teamId:'B',expectedRevision:2,reason:'PRIVATE approval B'});
 await actor(capA);assert.deepEqual(await kinds(),['captain_lineup_review']);await roster('submit-lineup',{teamId:'A',expectedRevision:3,players:[pl('a1')]});
 await actor(manager2);await roster('approve-lineup',{teamId:'A',expectedRevision:4,reason:'PRIVATE approval A'});assert.equal((await kinds()).filter(k=>k==='manager_lineup_review').length,3);
 await actor(capB);f=await feed();assert.deepEqual(f.items.map(x=>x.kind),['captain_lineup_review']);const bNotice=f.items[0].id;
 await actor(capA);assert.equal((await kinds()).filter(k=>k==='captain_lineup_review').length,2);await assert.rejects(feed('ack',{id:bNotice}),/event not available/);
 await actor(player);assert.deepEqual(await kinds(),[]);
 // Live scores and draft/proposed reports are not official notices. Only approved reports create public result.
 await actor(ref);await match('start',{expectedRevision:2});await match('live-score',{expectedRevision:3,homeScore:1,awayScore:0});
 await match('save-draft',{expectedRevision:4,homeScore:1,awayScore:0,goals:[{team:'home',scorerId:'a1'}],cards:[],notes:'PRIVATE draft'});
 assert.equal((await publicKinds()).filter(x=>x==='result').length,0);
 await match('submit',{expectedRevision:5,homeScore:1,awayScore:0,goals:[{team:'home',scorerId:'a1'}],cards:[],notes:'PRIVATE proposed score'});
 assert.equal((await publicKinds()).filter(x=>x==='result').length,0);
 await actor(manager);assert.equal((await kinds()).filter(k=>k==='manager_match_review').length,1);await match('review',{expectedRevision:6,decision:'changes-requested',reason:'PRIVATE revise report'});
 assert.equal((await publicKinds()).filter(x=>x==='result').length,0);
 await actor(ref);assert.equal((await kinds()).filter(k=>k==='referee_report').length,1);await match('submit',{expectedRevision:7,homeScore:1,awayScore:0,goals:[{team:'home',scorerId:'a1'}],cards:[]});
 await actor(manager2);assert.equal((await kinds()).filter(k=>k==='manager_match_review').length,2);await match('review',{expectedRevision:8,decision:'approved',reason:'PRIVATE official approval'});
 await actor(manager);await assert.rejects(match('review',{expectedRevision:8,decision:'approved',reason:'stale second review'}),/Revision conflict/);assert.equal((await publicKinds()).filter(x=>x==='result').length,1);
 await match('correct',{expectedRevision:9,homeScore:0,awayScore:1,goals:[{team:'away',scorerId:'b1'}],cards:[],notes:'PRIVATE corrected score',reason:'PRIVATE correction'});assert.equal((await publicKinds()).filter(x=>x==='result').length,2);
 // Cup draw is not a schedule until an official fixture is actually created.
 const before=(await publicFeed()).length,pr=await cup('preview',{seed:'QA cup',byePolicy:'seeded-first'});const bracket=await cup('create',{seed:pr.seed,byePolicy:pr.byePolicy,expectedOrder:pr.order,expectedBracketSize:pr.bracketSize,expectedByes:pr.byes,expectedLegs:pr.legs,expectedPenaltyPolicy:pr.penaltyPolicy});assert.equal((await publicFeed()).length,before);
 const tie=bracket.ties.find(t=>t.away!==null);await match('create',{id:'cup-fixture',home:tie.home,away:tie.away,cupTieId:tie.tieId,cupLeg:1,date:tomorrow,slot:4,competition:'cup'});assert.equal((await publicFeed()).length,before+1);
 // Explicit preferences, matched audience, read receipts across fresh calls and no private fields.
 await actor(ref);f=await feed();assert.equal(f.items.filter(x=>x.kind==='referee_report').length,3);assert.ok(f.items.some(x=>x.id===refNotice&&x.read));assert.equal(JSON.stringify(f).includes('PRIVATE'),false);
 await feed('settings',{enabled:true,review:false,contractDays:0});assert.ok((await kinds()).every(k=>k==='referee_assignment'));await feed('settings',{enabled:false,review:true,contractDays:0});assert.deepEqual(await kinds(),[]);
 await actor(player);await feed('public_settings',{mode:'favorite',favorite:'Team B'});await feed('ack_public');const receipts=(await feed()).settings.publicReadIds;assert.ok(receipts.length>0);const pub=await publicFeed();assert.deepEqual(receipts.slice().sort((a,b)=>a-b),pub.filter(x=>(!x.home&&!x.away)||[x.home,x.away].includes('Team B')).map(x=>x.id).sort((a,b)=>a-b));
 assert.ok(pub.every(x=>Object.keys(x).sort().join(',')==='away,created_at,home,id,kind'));assert.equal(JSON.stringify(pub).includes('PRIVATE'),false);
 await actor('', 'anon');assert.equal(JSON.stringify(await publicFeed()).includes(ref),false);await assert.rejects(feed(),/permission denied/);
 await db.exec('reset role');await db.query('update league_ops.referees set active=false where user_id=$1',[ref]);await db.query('delete from league_market.captain_accounts where user_id=$1',[capA]);
 await actor(ref);await feed('settings',{enabled:true,review:true,contractDays:0});assert.deepEqual(await kinds(),[]);await actor(capA);assert.deepEqual(await kinds(),[]);
 console.log('PASS normalized public schedule/postpone/reschedule/cancel/approved correction/cup fixture; private referee and distinct captains/managers, CAS/ack/settings/privacy and revoked roles; real opt-in/favorite push claims, unsubscribe, lease dedupe, retry and private-event exclusion. No outbound delivery.');
} finally {await db.close()}
