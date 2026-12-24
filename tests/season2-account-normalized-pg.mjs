// Synthetic fixture only; exercises actual account, core, match and normalized proposals.
import {PGlite} from '@electric-sql/pglite';import fs from 'node:fs';import assert from 'node:assert/strict';
const read=f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8').replace(/^\\set .*$/mg,'');
const db=new PGlite();await db.waitReady;
const uid=i=>'00000000-0000-0000-0000-00000000000'+i,session=i=>'10000000-0000-0000-0000-00000000000'+i;
const query=(q,args=[])=>db.query(q,args),result=async(q,args=[])=>Object.values((await query(q,args)).rows[0])[0];
const actor=async(i,admin=false)=>{await db.exec('reset role');await query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:i?uid(i):null,session_id:i?session(i):null,app_metadata:{league_admin:admin}})]);await db.exec(i?'set role authenticated':'set role anon')};
const summary=role=>result('select public.league_season2_account_view_v1($1)',[role]);
const appeal=(op,args)=>result('select public.league_season2_match_appeal_v2($1,$2)',[op,{seasonId:'s2',...args}]);
try{
 await db.exec(read('tests/referee-fixture.sql'));
 await db.exec(read('docs/player-accounts-v1-gated.sql').replace('create schema league_player_v1;','').replace(/^create table league_player_v1.bindings\(.*$/m,'').replace('create function league_player_v1.active_uid()','create or replace function league_player_v1.active_uid()'));
 await db.exec(`
 create schema league_contracts;create table league_contracts.seasons(season_id text primary key,planned_end date,closed_at date);
 create table league_contracts.contracts(id uuid primary key default gen_random_uuid(),season_id text, player_id text,team text,duration text,status text,release_clause int,start_date date,end_date date);
 create table league_contracts.offers(id uuid primary key default gen_random_uuid(),season_id text,player_id text,team text,status text);
 create schema league_seasons;create table league_seasons.archives(season_id text primary key,title text,archived_at timestamptz not null default now(),payload jsonb default '{}',source_revision bigint default 0,actor uuid);
 create table league_seasons.drafts(season_id text primary key);create table league_seasons.draft_config(season_id text primary key);
 create table league_market.requests(status text);create table league_player_v1.pending_signup(uid uuid,player_id text);
 alter table league_private.snapshot add column updated_at timestamptz default now();
 create function league_seasons.is_admin() returns boolean language sql stable security definer set search_path=pg_catalog as \$\$ select exists(select 1 from auth.users u where u.id=auth.uid() and u.raw_app_meta_data->>'league_admin'='true') and auth.jwt()->'app_metadata'->>'league_admin'='true' \$\$;
 update league_private.snapshot set state=jsonb_set(jsonb_set(state,'{league,teams}','[{"name":"A","budget":10},{"name":"B"},{"name":"C"},{"name":"D"},{"name":"E"},{"name":"F"}]'),'{league,meta}','{"seasonId":"legacy","seasonStatus":"active"}');
 update auth.users set raw_app_meta_data='{"league_admin":true}' where id='${uid(5)}';
 `);
 for(const f of ['migrations/003-private-operations.sql','docs/referee-applications-preview.sql','migrations/20261219_referee_recruitment_deadline.sql','migrations/20261221_account_management.sql','migrations/007-season2-account-proposal.sql','migrations/20261223_season2_core_proposal.sql','migrations/20261223_season2_matchops_proposal.sql','migrations/20261223_season2_zzaccount_normalized_proposal.sql','migrations/20261224_season2_referee_feedback_proposal.sql'])await db.exec(read(f));
 await db.exec(`
 insert into league_ops.referee_applications(user_id,player_id,applicant_name,status) values('${uid(4)}','p4','Synthetic Referee','approved');
 insert into league_ops.referees(user_id,label,active) values('${uid(4)}','Synthetic Referee',true);
 insert into league_ops.referee_appeals(owner,player_id,fixture_id,team,fixture_label,category,body) values('${uid(2)}','p2','legacy-preserved','B','Legacy fixture','card','Private legacy appeal');
 `);
 await actor(2);let p=await summary('player');assert.equal(p.normalized,undefined);assert.equal(p.appeals.length,1);
 await db.exec(`reset role;
 insert into league_seasons.season_registry(season_id,title,status,start_date,rules,actor) values('s2','Normalized','active',current_date-15,'{}','${uid(1)}');
 insert into league_seasons.season_teams(season_id,team_id,name,captain_id,initial_budget,initial_points) values('s2','tt-a','A','p3',10,0),('s2','tt-b','B','p2',20,0),('s2','tt-c','C','p4',30,0),('s2','tt-d','D',null,40,0),('s2','tt-e','E',null,50,0),('s2','tt-f','F',null,60,0);
 insert into league_seasons.season_roster values('s2','p3','tt-a'),('s2','p2','tt-b'),('s2','p4','tt-c'),('s2','p6','tt-b');
 insert into league_player_v1.bindings values('${uid(6)}','p6');
 update league_private.snapshot set state=jsonb_set(state,'{league,meta}','{"seasonId":"s2","seasonStatus":"active"}');
 insert into league_seasons.current_pointer values(true,'s2');
 insert into league_seasons.match_v2(season_id,fixture_id,home_team_id,away_team_id,match_date,slot,competition,status,home_score,away_score,referee_uid,home_roster,away_roster,revision,updated_by) values
 ('s2','m1','tt-a','tt-b',current_date-3,2,'league','approved',1,0,'${uid(4)}','["p3"]','["p2","p6"]',5,'${uid(1)}'),
 ('s2','m2','tt-a','tt-b',current_date-2,2,'league','approved',0,1,'${uid(4)}','["p3"]','[]',2,'${uid(1)}'),
 ('s2','m3','tt-a','tt-b',current_date+1,2,'league','scheduled',null,null,'${uid(4)}','[]','[]',1,'${uid(1)}'),
 ('s2','hidden','tt-d','tt-e',current_date+2,2,'league','scheduled',null,null,null,'[]','[]',0,'${uid(1)}');
 `);
 // Optional production adapter projection: current budget is distinct from initial,
 // official points are computed from approved matches; existing fallback remains labeled.
 await actor(3);let cap=await summary('captain');assert.equal(cap.team_summary.budget,10);assert.equal(cap.team_summary.budget_basis,'initial');
 await db.exec(`reset role; create table league_seasons.season_current_budget_v2(season_id text,team_id text,amount numeric);insert into league_seasons.season_current_budget_v2 values('s2','tt-a',7.50);update league_seasons.season_registry set rules='{"approved":true,"win":3,"draw":1,"loss":0,"tieBreakers":["goalDifference"]}' where season_id='s2';`);
 await actor(3);cap=await summary('captain');assert.equal(Number(cap.team_summary.budget),7.5);assert.equal(cap.team_summary.initial_budget,10);assert.equal(cap.team_summary.budget_basis,'current');assert.equal(cap.team_summary.points,3);assert.equal(cap.team_summary.points_basis,'official');
 await actor(null);await assert.rejects(summary('player'),/permission denied/);
 await actor(2);p=await summary('player');assert.equal(p.normalized,true);assert.equal(p.team_id,'tt-b');assert.equal(p.team,'B');assert.equal(p.appeals.length,1);assert.deepEqual(p.normalized_appeal_choices.map(x=>x.id),['m1']);assert.equal(p.fixtures.some(x=>x.id==='hidden'),false);assert.equal(p.fixtures.find(x=>x.id==='m1').home_score,1);
 let args={fixtureId:'m1',expectedMatchRevision:5,requestKey:'20000000-0000-0000-0000-000000000001',category:'result',body:'Sensitive normalized appeal'};
 await assert.rejects(appeal('submit',{...args,fixtureId:'m2',expectedMatchRevision:2}),/own completed match/);
 await assert.rejects(appeal('submit',{...args,fixtureId:'m3',expectedMatchRevision:1}),/own completed match/);
 await assert.rejects(appeal('submit',{...args,expectedMatchRevision:4}),/match revision conflict/);
 const first=await appeal('submit',args);assert.equal(first.revision,0);assert.deepEqual(await appeal('submit',args),first);
 await assert.rejects(appeal('submit',{...args,requestKey:'20000000-0000-0000-0000-000000000002'}),/appeal already submitted/);
 p=await summary('player');assert.equal(p.normalized_appeals.length,1);assert.equal(p.normalized_appeals[0].body,args.body);assert.equal(p.normalized_appeal_choices.length,0);
 await actor(3);assert.equal((await summary('player')).normalized_appeals.length,0);
 await assert.rejects(appeal('reply',{appealId:first.appeal_id,expectedRevision:0,expectedMatchRevision:5,reason:'Unauthorized reply'}),/assigned referee required/);
 await actor(4);let r=await summary('referee');assert.deepEqual(r.fixtures.map(x=>x.id),['m1','m2','m3']);assert.equal(r.normalized_appeals[0].body,null);assert.equal(r.normalized_appeals[0].history.length,0);assert.ok(!JSON.stringify(r).includes(args.body));assert.equal(r.normalized_appeals[0].can_reply,true);
 let review=await appeal('reply',{appealId:first.appeal_id,expectedRevision:0,expectedMatchRevision:5,reason:'Neutral referee reply'});assert.equal(review.revision,1);
 await actor(1,true);let a=await summary('admin');assert.equal(a.normalized_appeals[0].body,args.body);assert.equal(a.counts.normalized_appeals,1);
 const revise={appealId:first.appeal_id,expectedRevision:1,expectedMatchRevision:5,decision:'changes_requested',reason:'Check the official record'};
 assert.equal((await appeal('decide',revise)).revision,2);
 await actor(5,true);await assert.rejects(appeal('decide',{...revise,decision:'approved'}),/revision conflict/);
 await assert.rejects(appeal('decide',{...revise,expectedRevision:2,expectedMatchRevision:4,decision:'approved'}),/revision conflict/);
 const fault=(args)=>result('select public.league_referee_fault_review_v1($1,$2)',['normalized',{seasonId:'s2',...args,faultConfirmed:true,incidentKey:'minute23-card'}]);
 const firstFinding=await fault({...revise,expectedRevision:2,decision:'approved'});assert.equal(firstFinding.revision,3);assert.ok(firstFinding.findingId);
 await assert.rejects(fault({...revise,expectedRevision:2,decision:'approved'}),/conflict/);
 await actor(3);const repeated=await appeal('submit',{...args,requestKey:'20000000-0000-0000-0000-000000000033'});
 await actor(1,true);const choices=await result('select public.league_referee_fault_incidents_v1($1,$2)',['normalized',repeated.appeal_id]);assert.equal(choices.length,1);assert.equal(choices[0].incidentKey,'minute23-card');
 const repeatedFinding=await fault({appealId:repeated.appeal_id,expectedRevision:0,expectedMatchRevision:5,decision:'approved',reason:'Same incident from another player'});assert.equal(repeatedFinding.findingId,firstFinding.findingId);
 await actor(6);const distinctIncident=await appeal('submit',{...args,requestKey:'20000000-0000-0000-0000-000000000055'});
 await actor(1,true);const distinctFinding=await result('select public.league_referee_fault_review_v1($1,$2)',['normalized',{seasonId:'s2',appealId:distinctIncident.appeal_id,expectedRevision:0,expectedMatchRevision:5,decision:'approved',reason:'Distinct incident',faultConfirmed:true,incidentKey:'minute40-card'}]);assert.notEqual(distinctFinding.findingId,firstFinding.findingId);

 await actor(3);const ordinary=await appeal('submit',{...args,fixtureId:'m2',expectedMatchRevision:2,requestKey:'20000000-0000-0000-0000-000000000044'});
 await actor(1,true);await appeal('decide',{appealId:ordinary.appeal_id,expectedRevision:0,expectedMatchRevision:2,decision:'approved',reason:'Result correction without referee fault'});
 await actor(4);const feedback=await result('select public.league_referee_feedback_v1()');assert.equal(feedback.fixtures.length,3);assert.equal(feedback.findings.length,4);
 assert.equal(feedback.findings.filter(q=>q.faultConfirmed).length,3);assert.equal(feedback.findings.filter(q=>q.findingId!==null).length,3);assert.equal(new Set(feedback.findings.filter(q=>q.faultConfirmed).map(q=>q.findingId)).size,2);
 assert.ok(!JSON.stringify(feedback).includes('Sensitive normalized appeal'));assert.ok(!JSON.stringify(feedback).includes('Result correction without referee fault'));assert.ok(!JSON.stringify(feedback).includes(uid(2)));
 await actor(3);await assert.rejects(result('select public.league_referee_feedback_v1()'),/active referee required/);
 await actor(1,true);await assert.rejects(result('select public.league_referee_feedback_v1()'),/active referee required/);
 await actor(2);p=await summary('player');assert.equal(p.normalized_appeals[0].status,'approved');assert.equal(p.normalized_appeals[0].history.length,4);assert.equal(p.fixtures.find(x=>x.id==='m1').home_score,1);
 await assert.rejects(query('select * from league_seasons.match_appeal_v2'),/permission denied/);
 await db.exec(`reset role; update league_seasons.season_roster set team_id='tt-c' where season_id='s2' and player_id='p2';`);
 await actor(2);p=await summary('player');assert.equal(p.team_id,'tt-c');assert.equal(p.normalized_appeals.length,1);assert.ok(p.fixtures.some(x=>x.id==='m1'));
 await db.exec("reset role; update league_seasons.season_registry set status='closed' where season_id='s2';");
 await actor(2);assert.equal((await summary('player')).normalized_appeals.length,1);await assert.rejects(appeal('submit',args),/appeal window not active/);
 await db.exec('reset role');assert.equal(await result("select league_seasons.normalized_appeals_open('s2')"),false);
 assert.equal(await result("select count(*)::int from league_ops.referee_appeals"),1);
 console.log('PASS normalized account stable roster, role/fixture scope, frozen match participation, idempotency, privacy, manager CAS, historical preservation and no official score mutation');
}finally{await db.close()}

