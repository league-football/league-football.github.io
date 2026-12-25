import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
const read=f=>readFile(new URL('../'+f,import.meta.url),'utf8');
const uid=i=>'00000000-0000-0000-0001-'+String(i).padStart(12,'0');
const mgr='00000000-0000-0000-0000-000000000001';
for(const n of [5,6]){
 const db=new PGlite();await db.waitReady;
 try {
  await db.exec(await read('tests/season2-core-pg-fixture.sql'));
  await db.exec(`alter table league_seasons.archives add column payload jsonb default '{}',add column source_revision bigint default 0,add column actor uuid;
   create schema league_ops;create table league_ops.referees(user_id uuid,active boolean,label text);
   create schema league_experience;create schema league_season2_accounts;
   create table league_player_v1.account_restrictions(uid uuid primary key);
   create table league_player_v1.bindings(uid uuid primary key,player_id text unique);
   create table league_market.captain_accounts(user_id uuid unique,team text primary key);
   alter table auth.users add column email_confirmed_at timestamptz,add column deleted_at timestamptz,add column banned_until timestamptz;
   update auth.users set email_confirmed_at=now();
   insert into auth.users(id,admin,email_confirmed_at) select ('00000000-0000-0000-0001-'||lpad(i::text,12,'0'))::uuid,false,now() from generate_series(1,20)i;
   update auth.users set banned_until=now()+interval '1 day' where id='${uid(6)}';
   insert into league_player_v1.bindings values ('${uid(11)}','p1'),('${uid(2)}','p2'),('${uid(12)}','p10');
   insert into league_market.captain_accounts values ('${uid(1)}','T1'),('${uid(2)}','T2'),('${uid(3)}','T3'),('${uid(5)}','T5'),('${uid(6)}','T6');
   grant usage on schema auth to anon,authenticated;
   create or replace function league_player_v1.active_uid() returns uuid language sql stable security definer set search_path=pg_catalog as $$
    select u.id from auth.users u where u.id=auth.uid() and current_setting('app.session',true)='active' and u.deleted_at is null and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now()) and not exists(select 1 from league_player_v1.account_restrictions b where b.uid=u.id)
   $$;
   create function league_season2_accounts.legacy_account_view(role_arg text) returns jsonb language sql stable security definer set search_path=pg_catalog as $$
     select jsonb_build_object('role',role_arg,'team',c.team,'contracts',jsonb_build_array('synthetic official contract'),'counts',jsonb_build_object('offers',1)) from league_market.captain_accounts c where c.user_id=league_player_v1.active_uid()
   $$;`);
  for(const f of ['20261223_season2_core_proposal.sql','20261223_season2_matchops_proposal.sql','20261223_season2_statistics_proposal.sql','20261223_season2_normalized_archive_proposal.sql','20261223_season2_captain_adapter_proposal.sql','20261223_season2_zmatch_roster_proposal.sql','20261223_season2_zzzmarket_sync_proposal.sql','20261225_captain_preservation_proposal.sql'])await db.exec(await read('migrations/'+f));
  const q=async(sql,params=[]) => (await db.query(sql,params)).rows;
  const root=()=>db.exec('reset role');
  const actor=async(id,admin=false,session='active')=>{await root();await q("select set_config('app.uid',$1,false),set_config('app.admin',$2,false),set_config('app.session',$3,false)",[id,admin?'true':'false',session]);await db.exec('set role authenticated')};
  const sid='s'+n, teams=Array.from({length:n},(_,i)=>({id:'t'+(i+1),name:'T'+(i+1),playerIds:i===0?['p1','p10']:['p'+(i+1)],captainId:'p'+(i+1),initialBudget:20,initialPoints:0}));
  const old=(await q('select state from league_private.snapshot where id=1'))[0].state;
  // T3 deliberately differs only in the known alef orthography; T5 ambiguous
  // captain label, T6 banned grant, T4 entirely new team (no prior captain).
  old.league.teams=[{name:'T1',captain:'P1'},{name:'T2',captain:'P2'},{name:'T3',captain:'ارمین پورلطف'},{name:'T5',captain:'P5'},...(n===6?[{name:'T6',captain:'P6'}]:[])];
  old.league.players=old.league.players.map((p,i)=>({...p,name:i===2?'آرمین پورلطف':i===11?'P5':'P'+(i+1),team:i<n?'T'+(i+1):i===9?'T1':i===11?'T5':''}));
  old.profiles.p3={name:'آرمین پورلطف',team:'T3'};
  await q('update league_private.snapshot set state=$1::jsonb where id=1',[JSON.stringify(old)]);
  await q("update league_seasons.archives set payload=jsonb_build_object('state',$1::jsonb) where season_id='old'",[JSON.stringify(old)]);
  const archived=(await q("select payload from league_seasons.archives where season_id='old'"))[0].payload;
  const day=(await q("select (now() at time zone 'Asia/Tehran')::date::text AS day"))[0].day;
  const rules={approved:true,budgetCarryover:'none',contractCarryover:'reviewed',contractPolicy:{approved:true,approvalMode:'any-manager',durations:['14','season'],oneStepTeamIds:[]},suspensionCarryover:'reviewed',competitionFormat:'single round',tieBreakers:['goalDifference'],minRoster:1,championTarget:100,win:3,draw:1,loss:0,allowedWeekdays:[0,1,2,3,4,5,6],allowedSlots:[2,3,4,5],excludedDates:[],cupFormat:{legs:1,penaltyPolicy:'allowed'},awardWeekBasis:'season_start',awardPositions:['FW','GK'],requireApprovedLineups:false};
  const season=async(op,args={})=>(await q('select public.league_season_core_action($1,$2::jsonb) d',[op,JSON.stringify({id:sid,requestKey:randomUUID(),...args})]))[0].d;
  const view=async()=> (await q("select public.league_season2_account_view_v1('captain') d"))[0].d;
  await actor(mgr,true);await season('create',{title:'Synthetic '+n,startDate:day,rules,teams});await season('ready',{expectedRevision:0});
  await root();
  const next={...old,league:{...old.league,meta:{seasonId:sid,seasonStatus:'active'},teams:teams.map(t=>({id:t.id,name:t.name,captainId:t.captainId,budget:20,initialBudget:20,points:0})),players:old.league.players.map(p=>({...p,team:teams.find(t=>t.playerIds.includes(p.id))?.name||''})),weeklyFixtures:[]}};
  await q('insert into league_seasons.release_certificates values($1,1,7,$2,$3,$4,$5,$6::jsonb,now())',[sid,'a'.repeat(40),'synthetic restore fixture','synthetic integration suite','synthetic role adapter',JSON.stringify(next)]);
  await actor(mgr,true);assert.equal((await season('activate',{expectedRevision:1,expectedSnapshotRevision:7,confirm:true})).status,'active');
  await root();
  const grants=await q('select team_id,uid,source from league_seasons.season_captain_role_v3 order by team_id');
  assert.deepEqual(grants.slice(0,5),[{team_id:'t1',uid:uid(1),source:'legacy'},{team_id:'t2',uid:uid(2),source:'linked'},{team_id:'t3',uid:uid(3),source:'legacy'},{team_id:'t4',uid:null,source:'pending'},{team_id:'t5',uid:null,source:'pending'}]);
  if(n===6)assert.deepEqual(grants[5],{team_id:'t6',uid:null,source:'pending'});
  assert.equal((await q('select count(*)::int n from league_player_v1.bindings'))[0].n,3);
  assert.equal((await q('select count(*)::int n from league_seasons.captain_binding_history'))[0].n,5);
  assert.deepEqual((await q("select payload from league_seasons.archives where season_id='old'"))[0].payload,archived);
  // Real normalized account read: legacy grant unbound, distinct linked player's
  // account denied, stale and banned sessions denied, new captain still pending.
  for(const i of [1,2,3]){await actor(uid(i));const data=await view();assert.equal(data.team,'T'+i);assert.equal(data.contracts[0],'synthetic official contract');}
  for(const i of [11,4,5,6]){await actor(uid(i));await assert.rejects(view(),/current stable captain required|active authenticated session required/);}
  await actor(uid(1),false,'stale');await assert.rejects(view(),/active authenticated session required/);
  await actor(uid(4));await assert.rejects(q("insert into league_player_v1.bindings values($1,'p4')",[uid(4)]),/permission denied/);
  await root();
  await assert.rejects(q("insert into league_player_v1.bindings values($1,'p9')",[uid(1)]),/Conflicting captain and player identity/);
  // Only the pre-existing private enrollment binding insert can auto-grant.
  await q("insert into league_player_v1.bindings values($1,'p4')",[uid(4)]);
  await actor(uid(4));assert.equal((await view()).team,'T4');
  await root();
  // Manager-authorized normalized sporting handover to verified linked same-team
  // player retains old login account and switches only current captain grant.
  await q("select set_config('app.uid',$1,false),set_config('app.admin','true',false),set_config('app.session','active',false)",[mgr]);
  await q("update league_private.snapshot set state=jsonb_set(state,'{league,teams,0,captainId}','\"p10\"'),revision=revision+1 where id=1");
  await actor(uid(12));assert.equal((await view()).team,'T1');
  await actor(uid(1));await assert.rejects(view(),/current stable captain required/);
  await root();assert.equal((await q('select count(*)::int n from auth.users where id=$1',[uid(1)]))[0].n,1);
  assert.equal((await q('select count(*)::int n from league_player_v1.bindings'))[0].n,4);
  console.log('PASS captain preservation, legacy account access, pending enrollment, stale/banned/ambiguous rejection, manager handover, immutable archive',n,'teams');
 } finally {await db.close();}
}
