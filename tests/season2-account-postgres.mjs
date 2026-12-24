// Disposable PGlite integration fixture, synthetic identities only.
import {PGlite} from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const read=f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8').replace(/^\\set .*$/mg,'');
const db=new PGlite();await db.waitReady;
const uid=i=>'00000000-0000-0000-0000-00000000000'+i,session=i=>'10000000-0000-0000-0000-00000000000'+i;
const query=async(q,args=[])=>db.query(q,args);
const as=async(i,admin=false)=>{
 await db.exec('reset role');
 await query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:i?uid(i):null,session_id:i?session(i):null,app_metadata:{league_admin:admin}})]);
 await db.exec(i?'set role authenticated':'set role anon');
};
const result=async(q,args=[])=>Object.values((await query(q,args)).rows[0])[0];
const summary=role=>result('select public.league_season2_account_view_v1($1)',[role]);
const denied=async(fn,match=/permission denied|active authenticated|linked player|required|verified manager|invalid contract/)=>assert.rejects(fn,match);
try{
 await db.exec(read('tests/referee-fixture.sql'));
 await db.exec(read('docs/player-accounts-v1-gated.sql').replace('create schema league_player_v1;','').replace(/^create table league_player_v1.bindings\(.*$/m,'').replace('create function league_player_v1.active_uid()','create or replace function league_player_v1.active_uid()'));
 await db.exec(`
 create schema league_contracts;
 create table league_contracts.seasons(season_id text primary key,planned_end date,closed_at date);
 create table league_contracts.contracts(id uuid primary key default gen_random_uuid(),season_id text, player_id text,team text,duration text,status text,release_clause int,start_date date,end_date date);
 create table league_contracts.offers(id uuid primary key default gen_random_uuid(),season_id text,player_id text,team text,status text);
 create schema league_seasons;
 create table league_seasons.archives(season_id text primary key,archived_at timestamptz not null default now());
 create table league_player_v1.pending_signup(uid uuid,player_id text);
 update league_private.snapshot set state=jsonb_set(jsonb_set(state,'{league,teams}','[{"name":"A","budget":10,"points":1},{"name":"B","budget":20,"points":2},{"name":"C","budget":30,"points":3},{"name":"D"},{"name":"E"},{"name":"F"}]'),'{league,meta}','{"seasonId":"s2"}');
 update auth.users set raw_app_meta_data='{"league_admin":true}' where id='00000000-0000-0000-0000-000000000005';
 insert into league_market.captain_accounts values('00000000-0000-0000-0000-000000000006','B');
 `);
 for(const f of ['migrations/003-private-operations.sql','docs/referee-applications-preview.sql','migrations/20261219_referee_recruitment_deadline.sql','migrations/20261221_account_management.sql'])await db.exec(read(f));
 await db.exec(`
 insert into league_ops.referee_applications(user_id,player_id,applicant_name,status) values('00000000-0000-0000-0000-000000000004','p4','Synthetic Referee','approved');
 insert into league_ops.referees(user_id,label,active) values('00000000-0000-0000-0000-000000000004','Synthetic Referee',true);
 insert into league_ops.assignments(fixture_id,referee,assigned_by) values('own','00000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000001');
 insert into league_contracts.seasons values('s1',null,(now() at time zone 'Asia/Tehran')::date-10),('s2',null,null);
 insert into league_contracts.contracts values
 ('10000000-0000-0000-0000-000000000001','s2','p2','B','7','signed',3,(now() at time zone 'Asia/Tehran')::date-5,(now() at time zone 'Asia/Tehran')::date+2),
 ('10000000-0000-0000-0000-000000000002','s2','p2','B','7','signed',3,(now() at time zone 'Asia/Tehran')::date-7,(now() at time zone 'Asia/Tehran')::date),
 ('10000000-0000-0000-0000-000000000003','s1','p2','B','season','signed',3,(now() at time zone 'Asia/Tehran')::date-50,null),
 ('10000000-0000-0000-0000-000000000004','s2','p3','A','season','signed',3,(now() at time zone 'Asia/Tehran')::date-2,null),
 ('10000000-0000-0000-0000-000000000005','s2','p4','C','7','signed',3,(now() at time zone 'Asia/Tehran')::date-2,null);
 insert into league_contracts.offers(season_id,player_id,team,status) values('s2','p2','B','pending'),('s2','p3','A','pending');
 `);
 await db.exec(read('migrations/007-season2-account-proposal.sql'));
 await db.exec(read('migrations/20261224_season2_referee_feedback_proposal.sql'));
 await as(null);await denied(()=>summary('player'));
 await as(2);
 let p=await summary('player');
 assert.equal(p.team,'B');assert.equal(p.contracts.length,3);
 const status=id=>p.contracts.find(c=>c.id.endsWith(id)).effective_status;
 assert.equal(status('001'),'active');assert.equal(status('002'),'expired');assert.equal(status('003'),'season-ended');
 assert.equal(p.contracts.some(c=>c.alert_key!==null),false);
 assert.equal(p.contracts.find(c=>c.id.endsWith('002')).can_request,false);
 assert.equal(p.contracts.find(c=>c.id.endsWith('001')).can_request,true);
 await denied(()=>summary('admin'));await denied(()=>summary('captain'));
 const preview=contract=>result("select public.league_player_account_v1('preview',$1)",[{kind:'release',fields:{contract,reason:'Synthetic reason only'}}]);
 assert.match((await preview('10000000-0000-0000-0000-000000000001')).letter,/فسخ/);
 await denied(()=>preview('10000000-0000-0000-0000-000000000002'));
 await denied(()=>preview('10000000-0000-0000-0000-000000000004'));
 const setPolicy=(rev,days)=>result('select public.league_season2_contract_policy_v1($1,$2,$3)',['s2',rev,days]);
 const readAlert=(role,key)=>result('select public.league_season2_contract_alert_read_v1($1,$2)',[role,key]);
 await as(2);await denied(()=>setPolicy(0,3));
 await as(1,true);assert.equal((await summary('admin')).contract_policy.revision,0);assert.equal((await setPolicy(0,3)).revision,1);
 await as(5,true);await denied(()=>setPolicy(0,5),/policy revision conflict/);
 await as(2);p=await summary('player');const key=p.contracts.find(c=>c.id.endsWith('001')).alert_key;assert.ok(key);
 assert.equal((await summary('player')).contracts.find(c=>c.id.endsWith('001')).alert_key,key);
 assert.equal((await readAlert('player',key)).ok,true);assert.equal((await readAlert('player',key)).ok,true);
 assert.equal((await summary('player')).contracts.find(c=>c.id.endsWith('001')).alert_read,true);
 await as(3);await denied(()=>readAlert('captain',key),/authorized recipient required/);
 await as(6);assert.equal((await summary('captain')).contracts.find(c=>c.id.endsWith('001')).alert_read,false);
 assert.equal((await readAlert('captain',key)).ok,true);
 assert.equal((await summary('captain')).contracts.find(c=>c.id.endsWith('001')).alert_read,true);
 await as(5,true);assert.equal((await setPolicy(1,3)).revision,2);
 await as(3);const ca=await summary('captain');assert.equal(ca.team,'A');assert.equal(ca.contracts.length,1);assert.equal(ca.contracts[0].player_id,'p3');assert.equal(ca.counts.offers,1);assert.equal(ca.team_summary.budget,10);
 await as(6);const cb=await summary('captain');assert.equal(cb.team,'B');assert.equal(cb.contracts.length,2);assert.ok(cb.contracts.every(c=>c.team==='B'));
 await as(4);const ref=await summary('referee');assert.equal(ref.referee_active,true);assert.equal(ref.fixtures.length,1);assert.equal(ref.fixtures[0].id,'own');assert.equal(ref.contracts.length,0);
 await as(3);const ref3=await summary('referee');assert.equal(ref3.referee_active,false);assert.equal(ref3.fixtures.length,0);
 await as(1,true);const a1=await summary('admin');await as(5,true);assert.deepEqual((await summary('admin')).counts,a1.counts);
 await as(5,false);await denied(()=>summary('admin'));
 await db.exec("reset role; update league_ops.referees set active=false where user_id='"+uid(4)+"';");
 await as(4);assert.equal((await summary('referee')).fixtures.length,0);
 await db.exec("reset role; update league_private.snapshot set state=jsonb_set(state,'{league,weeklyFixtures,0,status}','\"played\"');");
 await as(2);
 let appeal=await result("select public.league_referee_appeal_v1('submit',$1)",[{fixture_id:'own',category:'card',body:'Synthetic private text'}]);
 assert.equal(appeal.items.length,1);const id=appeal.items[0].id;
 p=await summary('player');assert.equal(p.appeals.length,1);assert.equal(p.appeals[0].history.length,1);
 appeal=await result("select public.league_referee_appeal_v1('submit',$1)",[{fixture_id:'own',category:'card',body:'Duplicate synthetic text'}]);assert.equal(appeal.items.length,1);
 await as(3);assert.equal((await summary('player')).appeals.length,0);
 const decide=(at,status,reason)=>result('select public.league_season2_appeal_decision_v1($1,$2,$3,$4)',[id,at,status,reason]);
 await as(1,true);let row=(await summary('admin')).appeals[0];assert.equal(row.body,'Synthetic private text');
 const firstStamp=row.updated_at;
 await as(3);await denied(()=>decide(firstStamp,'rejected','Forged decision'));
 await as(1,true);assert.equal((await decide(firstStamp,'changes_requested','Synthetic correction request')).ok,true);
 await as(5,true);await denied(()=>decide(firstStamp,'rejected','Stale decision'),/appeal revision conflict/);
 row=(await summary('admin')).appeals[0];assert.equal(row.status,'reviewing');assert.equal(row.decision,'Synthetic correction request');
 const fault=()=>result('select public.league_referee_fault_review_v1($1,$2)',['legacy',{appeal_id:id,expected_updated_at:row.updated_at,decision_arg:'approved',reason_arg:'Synthetic decision',faultConfirmed:true,incidentKey:'minute23-card'}]);
 const firstFinding=await fault();assert.equal(firstFinding.faultConfirmed,true);assert.ok(firstFinding.findingId);
 await denied(fault,/appeal revision conflict/);
 await db.exec("reset role; update league_ops.referees set active=true where user_id='"+uid(4)+"';");
 await as(3);const secondAppeal=await result("select public.league_referee_appeal_v1('submit',$1)",[{fixture_id:'own',category:'card',body:'Same incident from another player'}]);
 const secondId=secondAppeal.items[0].id;
 await as(1,true);const choices=await result('select public.league_referee_fault_incidents_v1($1,$2)',['legacy',secondId]);assert.equal(choices.length,1);assert.equal(choices[0].findingId,firstFinding.findingId);
 const adminRow=(await summary('admin')).appeals.find(a=>a.id===secondId);
 const secondFault=await result('select public.league_referee_fault_review_v1($1,$2)',['legacy',{appeal_id:secondId,expected_updated_at:adminRow.updated_at,decision_arg:'approved',reason_arg:'Second approved',faultConfirmed:true,incidentKey:'MINUTE23-CARD'}]);assert.equal(secondFault.findingId,firstFinding.findingId);
 await as(4);const feedback=await result('select public.league_referee_feedback_v1()');assert.equal(feedback.fixtures.length,1);assert.equal(feedback.findings.length,2);assert.ok(feedback.findings.every(x=>x.faultConfirmed===true));assert.equal(new Set(feedback.findings.map(x=>x.findingId)).size,1);assert.ok(!JSON.stringify(feedback).includes('Synthetic private text'));assert.ok(!JSON.stringify(feedback).includes('Synthetic decision'));
 await as(2);await denied(()=>result('select public.league_referee_feedback_v1()'),/active referee required/);
 await as(1,true);await denied(()=>decide(row.updated_at,'rejected','Duplicate decision'),/appeal revision conflict/);
 await as(2);p=await summary('player');assert.equal(p.appeals[0].status,'approved');assert.equal(p.appeals[0].history.length,3);
 await denied(()=>query('select * from league_season2_accounts.appeal_events'));
 await db.exec('reset role');
 assert.equal(await result("select has_function_privilege('anon','public.league_season2_account_view_v1(text)','execute')"),false);
 assert.equal(await result("select has_table_privilege('authenticated','league_season2_accounts.season_policy','update')"),false);
 console.log('PASS account role scopes, effective contract expiry, request permission, explicit CAS policy, viewer-scoped cross-device alert receipts, manager/referee roles, private appeal decision history');
}finally{await db.close()}

