import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
const late=process.env.CONTRACT_LATE==='1';
const closures=process.env.CONTRACT_CLOSURES==='1';
const weeks=late||closures||process.env.CONTRACT_WEEKS==='1';
const newDurations=['21','28','35','42','49','56','season'];
const approvedDurations=weeks?newDurations:['14','season'];
const term=weeks?'21':'14';
for(const teamCount of [5,6]){const db=new PGlite();try{
const ids=Object.fromEntries(['mgr','mgr2','capA','capB','p3','p5','outsider'].map((k,i)=>[k,'00000000-0000-0000-0000-00000000000'+(i+1)]));
const {mgr,mgr2,capA,capB,p3,p5,outsider}=ids;
const load=async path=>db.exec(await readFile(new URL('../'+path,import.meta.url),'utf8'));
await db.exec(`
create role anon;create role authenticated;create role service_role;
create schema auth;create schema league_ops;create schema league_player_v1;create schema league_market;create schema league_private;create schema league_seasons;
grant usage on schema auth,league_market,league_seasons,league_ops to anon,authenticated;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('app.actor',true),'')::uuid$$;
create function league_player_v1.active_uid() returns uuid language sql stable as $$select case when current_setting('app.stale',true)='true' then null::uuid else auth.uid() end$$;
create function league_seasons.is_admin() returns boolean language sql stable as $$select auth.uid() in ('${mgr}','${mgr2}')$$;
create table auth.users(id uuid primary key,email_confirmed_at timestamptz,deleted_at timestamptz,banned_until timestamptz,raw_app_meta_data jsonb,created_at timestamptz default now());
insert into auth.users(id,email_confirmed_at,deleted_at,banned_until,raw_app_meta_data) select x,now(),null,null,case when x in ('${mgr}','${mgr2}') then '{"league_admin":true}'::jsonb else '{}'::jsonb end from unnest(array['${mgr}','${mgr2}','${capA}','${capB}','${p3}','${p5}','${outsider}']::uuid[]) x;
create table league_player_v1.bindings(uid uuid primary key,player_id text unique);
insert into league_player_v1.bindings values('${capA}','a1'),('${capB}','b1'),('${p3}','a3'),('${p5}','b2');
create table league_player_v1.account_restrictions(uid uuid primary key);
create table league_ops.referees(user_id uuid primary key,active boolean);

create table league_market.captain_accounts(team text primary key,user_id uuid unique);
insert into league_market.captain_accounts values('۸/۲','${mgr}'),('Old B','${capB}');
create function league_ops.role_info() returns table(uid uuid,admin boolean,captain_team text,referee boolean) language sql stable security definer set search_path=pg_catalog as $$select auth.uid(),coalesce((select u.raw_app_meta_data->>'league_admin'='true' from auth.users u where u.id=auth.uid()),false),(select team from league_market.captain_accounts where user_id=auth.uid()),false$$;
create table league_market.listings(player_id text primary key,seller text,price numeric,created_at timestamptz default now(),actor uuid);
create table league_market.requests(id uuid primary key default gen_random_uuid(),player_id text,player_name text,buyer text,seller text,price numeric,status text,created_at timestamptz default now(),updated_at timestamptz default now(),buyer_actor uuid,seller_actor uuid,admin_actor uuid);
create table league_market.events(id bigint generated always as identity primary key,request_id uuid,actor uuid,actor_role text,actor_team text,event text,player_id text,buyer text,seller text,price numeric,created_at timestamptz default now());
create table league_market.seen(user_id uuid primary key,last_id bigint);
create table league_private.snapshot(id int primary key,state jsonb,revision bigint,updated_at timestamptz default now());
create table league_private.audit(id bigint generated always as identity primary key,actor uuid,revision bigint,previous_state jsonb);
insert into league_private.snapshot values(1,'{"publishPlayers":true,"league":{"meta":{"seasonId":"1405","championTarget":100},"teams":[{"id":"oldA","name":"۸/۲","captain":"Old captain","budget":10,"points":0},{"id":"oldB","name":"Old B","captain":"Old B captain","budget":10,"points":0}],"players":[{"id":"legacy1","name":"Synthetic old player","team":"۸/۲","price":2},{"id":"legacy2","name":"Synthetic old player 2","team":"۸/۲","price":2}],"weeklyFixtures":[]},"profiles":{}}',1,now());
create table league_seasons.archives(season_id text primary key,title text,archived_at timestamptz default now(),payload jsonb,source_revision bigint,actor uuid);

create table league_seasons.drafts(season_id text primary key);create table league_seasons.draft_config(season_id text primary key);
-- Reconstructed existing market helpers from read-only definitions; no actual rows.
create function league_market.num(v text) returns numeric language plpgsql immutable set search_path=pg_catalog as $$declare a text;begin a:=translate(trim(coalesce(v,'')),'۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩٫','01234567890123456789.');if a!~'^[0-9]{1,9}([.][0-9]{1,2})?( میلیون تومان)?$' then return null;end if;return split_part(a,' ',1)::numeric;end$$;
create function league_market.budget(s jsonb,team_name text) returns numeric language sql immutable set search_path=pg_catalog as $$select league_market.num(t->>'budget') from jsonb_array_elements(s#>'{league,teams}') t where t->>'name'=team_name limit 1$$;
create function league_market.player(s jsonb,pid text) returns jsonb language sql immutable set search_path=pg_catalog as $$select case when p is null then null else p||coalesce(s->'profiles'->pid,'{}'::jsonb)||jsonb_build_object('id',pid,'base_team',p->>'team','base_name',p->>'name') end from (select x p from jsonb_array_elements(s#>'{league,players}') x where x->>'id'=pid limit 1) q$$;
create function league_market.eligible(s jsonb,p jsonb) returns boolean language sql immutable set search_path=pg_catalog as $$select coalesce(p is not null and p->>'team'=p->>'base_team' and league_market.num(p->>'price') is not null and exists(select 1 from jsonb_array_elements(s#>'{league,teams}') t where t->>'name'=p->>'team') and not exists(select 1 from jsonb_array_elements(s#>'{league,teams}') t where t->>'name'=p->>'team' and t->>'captain' in (p->>'name',p->>'base_name')) and coalesce(p->>'contract','') not like '%قرض%' and not exists(select 1 from jsonb_array_elements(coalesce(s#>'{league,loans}','[]'::jsonb)) l where l->>'player' in (p->>'name',p->>'base_name') and coalesce(l->>'state','') !~ '(پایان|تمام|بازگشت|لغو|منقضی|خاتمه)'),false)$$;
`);
for(const f of ['20261203000500_league_contracts.sql','20261203000600_primary_contract_approval.sql','20261203000700_contract_release_clause.sql','20261203000800_release_clause_scope_fix.sql','20261203000900_integer_release_clause.sql','20261203001100_activate_release_clause.sql','20261203001000_captain_sale.sql'])await load('supabase/migrations/'+f);
for(const p of ['20261223_season2_core_proposal.sql','20261223_season2_captain_adapter_proposal.sql','20261223_season2_matchops_proposal.sql','20261223_season2_zmatch_roster_proposal.sql','20261223_season2_zzzmarket_sync_proposal.sql','20261223_season2_zzzzmarket_session_guard_proposal.sql','20261224_season2_contract_policy_guard_proposal.sql'])await load('migrations/'+p);
const root=()=>db.exec('reset role');const q=async(sql,params=[]) => (await db.query(sql,params)).rows;
const actor=async(id,stale=false)=>{await root();await db.query("select set_config('app.actor',$1,false),set_config('app.stale',$2,false)",[id||'',stale?'true':'false']);await db.exec(id?'set role authenticated':'set role anon');};
const contract=async(op,args={})=>(await q('select public.league_contracts_action($1,$2) d',[op,args]))[0].d;
const view=async()=> (await q('select public.league_contracts_view() d'))[0].d;
const archive=async id=>(await q('select public.league_season_private($1) d',[id]))[0].d;
const consent={player_consent:true,captain_consent:true};
// Actual repository legacy primary manager and hardcoded 8/2 one-step exception.
await actor(mgr);assert.equal((await view()).one_step,true);assert.equal((await view()).can_approve,true);await contract('sign_once',{player:'legacy1',duration:'7',...consent});
await actor(mgr2);assert.equal((await view()).can_approve,false);await assert.rejects(contract('sign_once',{player:'legacy2',duration:'7',...consent}),/فقط مدیر اول/);
await actor(mgr,true);await assert.rejects(contract('offer',{player:'legacy2',duration:'7'}),/Verified active account/);await assert.rejects(view(),/Verified active account/);
await root();await db.exec("insert into league_seasons.archives(season_id,title,payload) values('1405','Historical fixture','{\"private\":\"SYNTHETIC PRIVATE ARCHIVE\"}')");
await actor(mgr);assert.equal((await archive('1405')).private,'SYNTHETIC PRIVATE ARCHIVE');await actor(mgr,true);await assert.rejects(archive('1405'),/Verified active manager/);await actor(outsider);await assert.rejects(archive('1405'),/Verified active manager/);await root();
if(weeks){
 const historyBefore=await q("select * from league_contracts.contracts order by id");
 await load('migrations/20261225_contract_weeks_clause20_proposal.sql');
 assert.deepEqual(await q("select * from league_contracts.contracts order by id"),historyBefore);
 const amount=async x=>(await q("select league_contracts.clause_amount($1::jsonb)::int n",[JSON.stringify({release_clause:x})]))[0].n;
 for(const n of [1,12,13,20])assert.equal(await amount(n),n);
 for(const n of [0,21,5.5,-1])await assert.rejects(amount(n),/۱ تا ۲۰/);
 assert.equal(await amount(null),null);
 assert.match((await q("select league_player_v1.letter_for('offer','Synthetic','A',$1::jsonb) letter",[JSON.stringify({target:'B',duration:'21',clause:''})]))[0].letter,/بدون بند فسخ/);
 for(const [i,d] of newDurations.entries()){
  const result=(await q("select league_player_v1.letter_for('offer','Synthetic','A',$1::jsonb) letter",[JSON.stringify({target:'B',duration:d,clause:20})]))[0].letter;
  assert.ok(result.includes(d==='season'?'تا پایان فصل':String(i+3).replace(/\d/g,n=>'۰۱۲۳۴۵۶۷۸۹'[n])+' هفته'));
 }
 for(const fields of [{target:'B',duration:'14',clause:1},{target:'B',duration:'21',clause:0},{target:'B',duration:'21',clause:21}]){
  await assert.rejects(q("select league_player_v1.letter_for('offer','Synthetic','A',$1::jsonb)",[JSON.stringify(fields)]),/invalid contract terms/);
 }
}
if(closures){
 // Reproduce installed calendar helper/table missing from original historical fixture.
 await db.exec(`create function league_contracts.is_counted_day(d date) returns boolean language sql immutable strict as $$select extract(isodow from d) not in (4,5) and d not in (date '2026-12-05',date '2026-12-06')$$;
 create table league_contracts.calendar_adjustments(contract_id uuid,effective_on date,old_end date,new_end date,applied_at timestamptz default now());`);
 await load('migrations/20261225_dynamic_contract_closure_proposal.sql');
 assert.deepEqual((await q("select league_contracts.term_count_days(d) n from unnest(array['21','28','35','42','49','56','14']) d" )).map(x=>x.n),[15,20,25,30,35,40,14]);
}
const teams=Array.from({length:teamCount},(_,i)=>({id:'team'+(i+1),name:i===0?'۸/۲':i===1?'B':'Team '+(i+1),captainId:'c'+(i+1),captainUid:i===0?mgr:i===1?mgr2:i===2?capA:i===3?capB:i===4?p3:p5,playerId:'m'+(i+1),initialBudget:10}));
const players=teams.flatMap((t,i)=>[{id:t.captainId,name:'Captain '+(i+1),team:t.name,price:2},{id:t.playerId,name:'Player '+(i+1),team:t.name,price:2}]);
// Artificial activation state only. The dedicated 5/6 fixture tests certificate gate.
await db.query("select set_config('app.actor',$1,false),set_config('app.stale','false',false)",[mgr]);
await db.exec("delete from league_market.captain_accounts;delete from league_player_v1.bindings");
for(const t of teams){await db.query('insert into league_market.captain_accounts values($1,$2)',[t.name,t.captainUid]);await db.query('insert into league_player_v1.bindings values($1,$2)',[t.captainUid,t.captainId]);}
await db.query("insert into league_seasons.season_registry(season_id,title,status,start_date,rules,actor) values('s2','Synthetic next','active',current_date-2,'{}',$1)",[mgr]);
for(const t of teams){await db.query("insert into league_seasons.season_teams(season_id,team_id,name,captain_id,initial_budget,initial_points) values('s2',$1,$2,$3,10,0)",[t.id,t.name,t.captainId]);await db.query("insert into league_seasons.season_roster values('s2',$1,$3),('s2',$2,$3)",[t.captainId,t.playerId,t.id]);await db.query("insert into league_seasons.season_initial_ledger(season_id,team_id,kind,amount,actor) values('s2',$1,'budget',10,$2)",[t.id,mgr]);}
await db.exec("insert into league_seasons.current_pointer values(true,'s2')");
const state={publishPlayers:true,profiles:{},league:{meta:{seasonId:'s2',seasonStatus:'active',championTarget:100},weeklyFixtures:[],teams:teams.map((t,i)=>({id:t.id,name:t.name,captain:'Captain '+(i+1),budget:10,points:0})),players}};
await db.query('update league_private.snapshot set state=$1::jsonb,revision=revision+1 where id=1',[JSON.stringify(state)]);
// No implicitly approved policy, even though legacy primary manager and old name match.
await actor(mgr);let v=await view();assert.equal(v.policy_required,true);assert.equal(v.one_step,false);assert.equal(v.can_approve,false);assert.deepEqual(v.durations,[]);await assert.rejects(contract('sign_once',{player:'m1',duration:'7',...consent}),/approved normalized contract policy/);
await root();assert.equal((await q("select count(*) n from league_contracts.contracts where season_id='s2'"))[0].n,0);
const invalid={approved:true,approvalMode:'any-manager',durations:approvedDurations,oneStepTeamIds:['unknown']};await db.query("update league_seasons.season_registry set rules=jsonb_build_object('contractPolicy',$1::jsonb) where season_id='s2'",[JSON.stringify(invalid)]);assert.equal((await q("select league_seasons.contract_policy_v2('s2') policy"))[0].policy,null);
const policy={...invalid,oneStepTeamIds:['team2']};await db.query("update league_seasons.season_registry set rules=jsonb_build_object('contractPolicy',$1::jsonb) where season_id='s2'",[JSON.stringify(policy)]);
await actor(mgr);v=await view();assert.equal(v.can_approve,true);assert.equal(v.one_step,false);assert.deepEqual(v.durations,approvedDurations);await assert.rejects(contract('sign_once',{player:'m1',duration:term,...consent}),/One-step contract not approved/);
await actor(mgr2);v=await view();assert.equal(v.can_approve,true);assert.equal(v.one_step,true);assert.deepEqual(v.durations,approvedDurations);await assert.rejects(contract('sign_once',{player:'m1',duration:term,...consent}),/One-step contract not approved/);await assert.rejects(contract('sign_once',{player:'m2',duration:term,player_consent:true}),/Two recorded consents/);await contract('sign_once',{player:'m2',duration:term,...consent});
// Both managers have equal ordinary review; non-manager captain only owns team.
await actor(capA);await assert.rejects(contract('offer',{player:'m4',duration:term}),/same team required/);await assert.rejects(contract('offer',{player:'m3',duration:'3'}),/مدت قرارداد مجاز نیست/);if(weeks){
 for(const d of newDurations){
  const each=await contract('offer',{player:'m3',duration:d,release_clause:20});
  await contract('cancel',{offer:each.id});
 }
 for(const amt of [0,21,5.5])await assert.rejects(contract('offer',{player:'m3',duration:term,release_clause:amt}),/۱ تا ۲۰/);
}
const offer=await contract('offer',{player:'m3',duration:term,release_clause:weeks?20:2});
await actor(capB);assert.equal((await view()).offers.some(x=>x.id===offer.id),false);await assert.rejects(contract('approve',{offer:offer.id,...consent}),/Verified manager required/);
await actor(mgr);
if(weeks)await assert.rejects(contract('approve',{offer:offer.id,player_consent:false,captain_consent:true}));
await contract('approve',{offer:offer.id,...consent});
if(weeks){await root();assert.ok((await q("select league_market.release_contract(state,'m3') id from league_private.snapshot where id=1"))[0].id);await actor(mgr);}
if(closures){
 await root();
 const legacyBefore=await q("select * from league_contracts.contracts where season_id='1405' order by id");
 const before=async()=>(await q("select end_date::text ending,start_date::text start from league_contracts.contracts where season_id='s2' and player_id='m3' and status='signed'"))[0];
 await db.exec("insert into league_contracts.contracts(season_id,player_id,team,duration,start_date,end_date,status,closed_on) values('s2','m5','Team 5','season',current_date-1,null,'signed',null),('s2','m4','Team 4','21',current_date-5,current_date+25,'terminated',current_date-1)");
 const protectedRows=await q("select * from league_contracts.contracts where season_id='s2' and (duration='season' or status='terminated') order by id");
 const baseline=await before(), closureDay=(await q("select (league_contracts.counted_end('s2',league_contracts.day_now(),1)-1)::text d"))[0].d;
 const weekendDay=(await q("select d::date::text d from generate_series(league_contracts.day_now()::timestamp,league_contracts.day_now()::timestamp+interval '7 days',interval '1 day') d where extract(isodow from d)=4 limit 1"))[0].d;
 const item=(n,dates,extra={})=>({news_id:'news:00000000-0000-4000-8000-'+String(n).padStart(12,'0'),title:'Synthetic closure',text:'Synthetic',category:'تعطیلی رسمی',closure:{seasonId:'s2',dates,reason:'Synthetic official closure'},...extra});
 const publish=async v=>db.query("update league_private.snapshot set state=jsonb_set(state,'{news}',coalesce(state->'news','[]'::jsonb)||$1::jsonb),revision=revision+1 where id=1",[JSON.stringify([v])]);
 await actor(outsider);await root();await assert.rejects(publish(item(100,[closureDay])),/Verified active manager/);
 await actor(mgr);await root();
 await assert.rejects(publish(item(101,[closureDay],{closure:{seasonId:'s2',dates:[],reason:'Synthetic'}})),/تاریخ دقیق/);
 await assert.rejects(publish(item(102,[closureDay],{closure:{seasonId:'wrong',dates:[closureDay],reason:'Synthetic'}})),/فصل فعال/);
 // News lacking metadata does not change calendar merely because title refers to cancellation.
 await publish({news_id:'news:00000000-0000-4000-8000-000000000103',title:'تعطیلی',text:'Synthetic free text',category:'اطلاعیه'});
 assert.equal((await q('select count(*)::int n from league_contracts.closure_calendar_v1'))[0].n,0);
 await publish(item(104,[closureDay]));
 const after=await before();assert.ok(after.ending>baseline.ending);
 assert.equal((await q("select count(*)::int n from league_contracts.closure_contract_adjustments_v1 where contract_id in (select id from league_contracts.contracts where player_id='m3')"))[0].n,1);
 await publish(item(105,[closureDay]));assert.deepEqual(await before(),after);
 await publish(item(106,[weekendDay]));assert.deepEqual(await before(),after);
 assert.equal((await q('select count(*)::int n from league_contracts.closure_calendar_v1'))[0].n,2);
 assert.equal((await q('select count(*)::int n from league_contracts.closure_announcements_v1'))[0].n,3);
 assert.deepEqual(await q("select * from league_contracts.contracts where season_id='1405' order by id"),legacyBefore);
 assert.deepEqual(await q("select * from league_contracts.contracts where season_id='s2' and (duration='season' or status='terminated') order by id"),protectedRows);
 await assert.rejects(db.query("update league_private.snapshot set state=jsonb_set(state,'{news}',(select jsonb_agg(case when x->>'news_id'='news:00000000-0000-4000-8000-000000000104' then x-'closure' else x end) from jsonb_array_elements(state->'news') x)),revision=revision+1 where id=1"),/قابل تغییر نیستند/);
 await actor(mgr);const active=(await view()).history.find(x=>x.player==='m3'&&x.status==='active');assert.equal(active.end,after.ending);
 console.log('PASS official closure news, atomic date metadata, authorization, duplicate/weekend dates, protected historical contracts and active end date',teamCount);
}

await actor(capB);const offer2=await contract('offer',{player:'m4',duration:term});await actor(mgr2);await contract('approve',{offer:offer2.id,...consent});
if(closures){await root();const row=(await q("select league_contracts.counted_days_remaining(season_id,start_date,end_date) n from league_contracts.contracts where season_id='s2' and player_id='m4' and status='signed'"))[0];assert.equal(row.n,15);await actor(mgr2);}

await actor(capA);const clause=await contract('offer_clause',{player:'m3',release_clause:3});await actor(mgr2);await contract('approve',{offer:clause.id,...consent});
await root();assert.equal((await q("select release_clause::int n from league_contracts.contracts where season_id='s2' and player_id='m3' and status='signed'"))[0].n,3);
assert.equal((await q("select count(*) n from league_contracts.contracts where season_id='1405' and player_id='legacy1'"))[0].n,1);
await actor(mgr,true);await assert.rejects(contract('offer',{player:'m1',duration:term}),/Verified active account/);await assert.rejects(view(),/Verified active account/);await assert.rejects(q('select league_contracts.act_legacy_v1($1,$2)',['offer',{player:'m1',duration:term}]),/permission denied/);await assert.rejects(archive('1405'),/Verified active manager/);
await actor(outsider);await assert.rejects(contract('offer',{player:'m1',duration:term}),/Verified manager or stable team captain/);await actor(null);v=await view();assert.equal(v.one_step,false);assert.equal(v.can_approve,false);assert.deepEqual(v.offers,[]);
if(late){
 await actor(mgr);const oldA=await contract('offer',{player:'m1',duration:term});await actor(p3);const oldE=await contract('offer',{player:'m5',duration:term});await actor(mgr);await root();
 await db.exec(`create schema if not exists cron;create function cron.schedule(a text,b text,c text) returns bigint language sql as $$select 1::bigint$$;
 create or replace function league_seasons.captain_verified_uid_v3(who uuid) returns bool language sql as $$select true$$;
 create or replace function league_seasons.market_dynamic_player_v2(s jsonb,pid text) returns jsonb language sql as $$select league_market.player(s,pid)$$;`);
 await load('migrations/20261227_initial_contract_cutover.sql');
 await load('migrations/20261227_team_contract_extension.sql');
 await load('migrations/20261228_contract_approval_unlist.sql');
 await db.exec("insert into league_contracts.initial_setup_window_v1(season_id,cutoff_at) values('s2',clock_timestamp()-interval '1 minute');insert into league_contracts.initial_setup_team_exception_v1(season_id,team_id,cutoff_at) values('s2','team5',clock_timestamp()+interval '1 hour');");
 // First operation is attempted approval of pending initial offer while cron is not processed.
 await actor(mgr2);const oldResult=await contract('approve',{offer:oldA.id,...consent});assert.equal(oldResult.ok,false);await root();
 assert.equal((await q('select status from league_contracts.offers where id=$1',[oldA.id]))[0].status,'cancelled');
 assert.equal((await q('select status from league_contracts.offers where id=$1',[oldE.id]))[0].status,'pending');
 assert.equal((await q("select count(*)::int n from league_contracts.contracts where player_id='m1' and season_id='s2'"))[0].n,0);
 await db.exec("update league_contracts.initial_setup_team_exception_v1 set cutoff_at=clock_timestamp()-interval '1 second' where season_id='s2' and team_id='team5'");
 await actor(mgr2);const extResult=await contract('approve',{offer:oldE.id,...consent});assert.equal(extResult.ok,false);await root();
 assert.equal((await q('select status from league_contracts.offers where id=$1',[oldE.id]))[0].status,'cancelled');
 assert.equal((await q("select count(*)::int n from league_contracts.contracts where player_id='m5' and season_id='s2'"))[0].n,0);
 const listed=async p=>(await q("select count(*)::int n from league_market.listings where player_id=$1",[p]))[0].n;
 const req=async(p,id,state='seller_pending')=>db.query("insert into league_market.requests(id,player_id,player_name,buyer,seller,price,status,buyer_actor,kind) values($1,$2,'synthetic','B',(select name from league_seasons.season_roster r join league_seasons.season_teams t using(season_id,team_id) where r.season_id='s2' and player_id=$2),2,$3,$4,'normal')",[id,p,state,mgr2]);
 const snapBefore=(await q("select state,revision from league_private.snapshot where id=1"))[0];
 for(const [p,cap,seq] of [['m1',mgr,1],['m5',p3,2]]){
  assert.equal(await listed(p),1);
  const rid='00000000-0000-4000-8000-00000000000'+seq;
  await req(p,rid);
  await actor(capA);await assert.rejects(contract('offer',{player:p,duration:term}),/same team required/);
  await actor(cap);const first=await contract('offer',{player:p,duration:term});
  await root();assert.equal(await listed(p),1);
  await actor(mgr2);await contract('reject',{offer:first.id});
  await root();assert.equal(await listed(p),1);
  await actor(cap);const offer=await contract('offer',{player:p,duration:term});
  if(cap!==mgr)await assert.rejects(contract('approve',{offer:offer.id,...consent}),/Verified manager required/);
  await actor(mgr2);await assert.rejects(contract('approve',{offer:offer.id,player_consent:false,captain_consent:true}),/رضایت/);
  await root();assert.equal(await listed(p),1);assert.equal((await q('select status from league_market.requests where id=$1',[rid]))[0].status,'seller_pending');
  if(seq===1){
   await root();await db.exec("create function league_market.synthetic_approval_failure() returns trigger language plpgsql as $$begin if new.event='contract_approved_unlisted' then raise exception 'synthetic rollback';end if;return new;end$$;create trigger synthetic_approval_failure before insert on league_market.events for each row execute function league_market.synthetic_approval_failure()");
   await actor(mgr2);await assert.rejects(contract('approve',{offer:offer.id,...consent}),/synthetic rollback/);await root();
   assert.equal(await listed(p),1);assert.equal((await q('select status from league_contracts.offers where id=$1',[offer.id]))[0].status,'pending');
   assert.equal((await q('select status from league_market.requests where id=$1',[rid]))[0].status,'seller_pending');
   assert.equal((await q("select count(*)::int n from league_contracts.contracts where player_id=$1 and season_id='s2'",[p]))[0].n,0);
   await db.exec("drop trigger synthetic_approval_failure on league_market.events;drop function league_market.synthetic_approval_failure()");
  }
  await actor(mgr2);await contract('approve',{offer:offer.id,...consent});await root();
  assert.equal(await listed(p),0);assert.equal((await q('select status from league_market.requests where id=$1',[rid]))[0].status,'cancelled');
  assert.equal((await q("select count(*)::int n from league_market.events where event='contract_approved_unlisted' and player_id=$1 and actor=$2",[p,mgr2]))[0].n,1);
 }
 // Renewal of a signed player on a deliberate listing removes it only on successful new signed approval.
 await db.query("insert into league_market.listings(player_id,seller,price,actor) values('m3','Team 3',2,$1) on conflict do nothing",[mgr]);
 await actor(capA);const renewal=await contract('offer',{player:'m3',duration:term});await root();assert.equal(await listed('m3'),1);
 await actor(mgr2);await contract('approve',{offer:renewal.id,...consent});await root();assert.equal(await listed('m3'),0);
 assert.deepEqual((await q("select state,revision from league_private.snapshot where id=1"))[0],snapBefore);
 console.log('PASS ordinary and extended post-deadline contracts, renewal, owner-only offers, dual consent, final-only atomic unlisting and no budget/roster change',teamCount);
}
console.log('PASS actual legacy 1405 exception, normalized stable team/manager policy, one-step consent, equal manager review, durations, release clauses, stale/guest protection and historical archive',teamCount,'teams');
}finally{await db.close()}}
