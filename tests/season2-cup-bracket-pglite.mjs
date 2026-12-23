import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const manager='00000000-0000-0000-0000-000000000001',second='00000000-0000-0000-0000-000000000002',ref='00000000-0000-0000-0000-000000000003',player='00000000-0000-0000-0000-000000000004';
const db=new PGlite();
await db.exec(`
create role anon;create role authenticated;
create schema auth;create schema league_ops;create schema league_player_v1;create schema league_market;create schema league_private;create schema league_seasons;
create function auth.uid() returns uuid language sql stable as $q$ select nullif(current_setting('app.actor',true),'')::uuid $q$;
create function league_player_v1.active_uid() returns uuid language sql stable as $q$ select case when current_setting('app.stale',true)='true' then null::uuid else auth.uid() end $q$;
create function league_seasons.is_admin() returns boolean language sql stable as $q$ select auth.uid() in ('${manager}','${second}') $q$;
create table auth.users(id uuid primary key,email_confirmed_at timestamptz,deleted_at timestamptz,banned_until timestamptz);
insert into auth.users values('${manager}',now(),null,null),('${second}',now(),null,null),('${ref}',now(),null,null),('${player}',now(),null,null);
create table league_ops.referees(user_id uuid primary key,active boolean,label text);
insert into league_ops.referees values('${ref}',true,'QA ref');
create table league_market.captain_accounts(user_id uuid,team text);
create table league_player_v1.bindings(uid uuid,player_id text);
create table league_player_v1.account_restrictions(uid uuid);
create table league_private.snapshot(state jsonb);create table league_seasons.archives(payload jsonb);
create table league_seasons.season_registry(season_id text primary key,status text,rules jsonb,start_date date default '2020-01-01',end_date date);
create table league_seasons.season_teams(season_id text,team_id text,name text,initial_points bigint default 0,primary key(season_id,team_id));
create table league_seasons.season_roster(season_id text,player_id text,team_id text);
create table league_seasons.current_pointer(singleton boolean primary key,season_id text);
grant usage on schema auth,league_seasons to authenticated,anon;
`);
for(const path of ['20261223_season2_matchops_proposal.sql','20261223_season2_zcup_bracket_proposal.sql'])await db.exec(await readFile(new URL('../migrations/'+path,import.meta.url),'utf8'));
const actor=async id=>{await db.exec('reset role');await db.query("select set_config('app.actor',$1,false)",[id]);await db.exec('set role authenticated')};
const rpc=async(name,op,args)=>{const r=await db.query('select public.'+name+'($1,$2::jsonb) d',[op,JSON.stringify(args)]);return r.rows[0].d};
const getBracket=async(sid,bid)=>(await db.query('select public.league_cup_v2_view($1,$2) d',[sid,bid])).rows[0].d;
const getMatches=async(sid)=>(await db.query('select public.league_match_v2_list($1) d',[sid])).rows[0].d;
const currentDate=(await db.query("select (now() at time zone 'Asia/Tehran')::date::text AS day")).rows[0].day;
const addDays=n=>{const day=new Date(currentDate+'T12:00:00Z');day.setUTCDate(day.getUTCDate()+n);return day.toISOString().slice(0,10)};
const seen=[];
for(const [count,legs] of [[5,1],[6,2]]){
 const sid='s'+count,bid='cup'+count;await db.exec('reset role');await db.query("update league_seasons.season_registry set status='closed' where status='active'");
 await db.query("insert into league_seasons.season_registry(season_id,status,rules) values($1,'active',$2::jsonb)",[sid,JSON.stringify({approved:true,allowedWeekdays:[0,1,2,3,4,5,6],allowedSlots:[2,3,4,5],excludedDates:[],win:3,draw:1,loss:0,tieBreakers:['goalDifference'],cupFormat:{legs,penaltyPolicy:'allowed',byePolicy:'seeded-first'}})]);
 await db.query("insert into league_seasons.current_pointer values(true,$1) on conflict(singleton) do update set season_id=excluded.season_id",[sid]);
 for(let i=1;i<=count;i++){const id='T'+i;await db.query('insert into league_seasons.season_teams(season_id,team_id,name) values($1,$2,$2)',[sid,id]);await db.query('insert into league_seasons.season_roster values($1,$2,$3)',[sid,'p'+id,id]);}
 const cup=(op,args={})=>rpc('league_cup_v2_action',op,{seasonId:sid,bracketId:bid,...args});
 const match=(op,args={})=>rpc('league_match_v2_action',op,{seasonId:sid,...args});
 await actor(player);await assert.rejects(cup('preview',{seed:'QA seed',byePolicy:'seeded-first'}),/Verified active manager/);
 await actor(manager);await db.query("select set_config('app.stale','true',false)");await assert.rejects(cup('preview',{seed:'QA seed',byePolicy:'seeded-first'}),/Verified active manager/);await db.query("select set_config('app.stale','false',false)");
 await assert.rejects(cup('preview',{seed:'QA seed'}),/Explicit seed/);
 const p=await cup('preview',{seed:'QA seed',byePolicy:'seeded-first'});assert.deepEqual(p,await cup('preview',{seed:'QA seed',byePolicy:'seeded-first'}));
 assert.equal(p.byes,8-count);assert.equal(p.order.length,count);assert.equal(new Set(p.order).size,count);assert.equal(p.legs,legs);
 const confirm={seed:p.seed,byePolicy:p.byePolicy,expectedOrder:p.order,expectedBracketSize:p.bracketSize,expectedByes:p.byes,expectedLegs:p.legs,expectedPenaltyPolicy:p.penaltyPolicy};
 await assert.rejects(cup('create',{...confirm,expectedOrder:p.order.slice().reverse()}),/Draw preview stale/);
 let bracket=await cup('create',confirm);assert.equal(bracket.currentRound,1);assert.equal(bracket.ties.filter(t=>t.source==='bye').length,8-count);assert.equal((await getMatches(sid)).length,0,'no automatic fixtures');
 await assert.rejects(cup('advance',{expectedRound:1,expectedRevision:0}),/no complete official/);
 assert.equal((await getBracket(sid,bid)).revision,0);
 const first=bracket.ties.find(t=>t.away!==null);
 await assert.rejects(match('create',{id:sid+'unbound',home:first.home,away:first.away,date:currentDate,slot:2,competition:'cup',cupTieId:'fake',cupLeg:1}),/Persisted playable cup tie/);
 await assert.rejects(match('create',{id:sid+'wrong',home:first.away,away:first.home,date:currentDate,slot:2,competition:'cup',cupTieId:first.tieId,cupLeg:1}),/Cup fixture teams/);
 let fixtureIndex=0,firstAdvancedFixture=null;
 while(bracket.status==='active'){
  const round=bracket.currentRound,revision=bracket.revision,roundTies=bracket.ties.filter(t=>t.round===round&&t.away!==null);
  const oldFixtureCount=(await getMatches(sid)).length;
  for(let ti=0;ti<roundTies.length;ti++){
   const tie=roundTies[ti];
   for(let leg=1;leg<=legs;leg++){
    const gameNum=fixtureIndex++,id=sid+'fixture'+gameNum,dayOffset=Math.floor(gameNum/4);
    const home=leg===1?tie.home:tie.away,away=leg===1?tie.away:tie.home;
    await actor(manager);await match('create',{id,home,away,date:addDays(dayOffset),slot:2+gameNum%4,competition:'cup',cupTieId:tie.tieId,cupLeg:leg});
    await match('assign',{id,expectedRevision:0,refereeUid:ref});
    // Real start verifies Tehran current day. For future scheduled fixtures, the
    // isolated test harness simulates reaching kickoff with a synthetic owner
    // write to the run's disposable database; all scoring and approval use RPC.
    // No application code bypasses the production clock or role controls.
    if(dayOffset===0){await actor(ref);await match('start',{id,expectedRevision:1});}
    else {await db.exec('reset role');await db.query("update league_seasons.match_v2 set status='in_progress',revision=2,home_roster=$3::jsonb,away_roster=$4::jsonb where season_id=$1 and fixture_id=$2",[sid,id,JSON.stringify(['p'+home]),JSON.stringify(['p'+away])]);await actor(ref);}
    let homeScore=1,awayScore=0;if(legs===2&&leg===2){homeScore=1;awayScore=0;}
    const penalties=legs===2&&leg===2?{homePenalties:3,awayPenalties:4}:{};
    const sub=await match('submit',{id,expectedRevision:2,homeScore,awayScore,goals:[{team:'home',scorerId:'p'+home}],cards:[],...penalties});assert.equal(sub.status,'pending_review');
    if(ti===0&&leg===1){await actor(manager);await assert.rejects(cup('advance',{expectedRound:round,expectedRevision:revision}),/no complete official/);assert.equal((await getBracket(sid,bid)).revision,revision);}
    await actor(second);const approved=await match('review',{id,expectedRevision:3,decision:'approved',reason:'Synthetic official review'});assert.equal(approved.official,true);
    if(!firstAdvancedFixture)firstAdvancedFixture=id;
   }
  }
  await actor(second);
  bracket=await cup('advance',{expectedRound:round,expectedRevision:revision});
  assert.equal(bracket.revision,revision+1);assert.equal((await getMatches(sid)).length,oldFixtureCount+roundTies.length*legs,'next round is unscheduled');
  assert.ok(bracket.ties.filter(t=>t.round===round).every(t=>t.winner!==null));
  const decided=bracket.ties.find(t=>t.round===round&&t.away!==null);
  assert.equal(decided.winner,decided.home);assert.equal(decided.evidence.matches.length,legs);
  if(bracket.status==='active'){
   await assert.rejects(cup('advance',{expectedRound:round,expectedRevision:revision}),/Bracket revision conflict/);
   await actor(manager);
   const frozen=(await getMatches(sid)).find(m=>m.id===firstAdvancedFixture);assert.ok(frozen);
   await assert.rejects(match('correct',{id:frozen.id,expectedRevision:frozen.revision,homeScore:0,awayScore:1,goals:[{team:'away',scorerId:null}],cards:[],reason:'Late correction'}),/immutable|joint reviewed correction/);
   assert.equal((await getMatches(sid)).find(m=>m.id===frozen.id).homeScore,frozen.homeScore);
  }
 }
 assert.ok(bracket.champion&&p.order.includes(bracket.champion));assert.equal(bracket.ties.filter(t=>t.round===bracket.currentRound).length,1);assert.equal(bracket.champion,bracket.ties.find(t=>t.round===bracket.currentRound).winner);
 assert.equal(fixtureIndex,(count-1)*legs);
 await assert.rejects(cup('advance',{expectedRound:bracket.currentRound,expectedRevision:bracket.revision}),/Active cup bracket required/);
 await db.exec('reset role');assert.equal(Number((await db.query('select count(*) n from league_seasons.cup_bracket_history_v2 where season_id=$1',[sid])).rows[0].n),bracket.revision+1);
 await assert.rejects(db.query("delete from league_seasons.cup_bracket_history_v2 where season_id=$1",[sid]),/immutable/);
 await db.exec('set role anon');assert.equal((await getBracket(sid,bid)).champion,bracket.champion);
 await assert.rejects(db.query('select * from league_seasons.cup_bracket_history_v2'),/permission denied/);
 seen.push({teams:count,legs,fixtures:fixtureIndex,champion:bracket.champion,rounds:bracket.currentRound});
}
await db.close();
console.log('PASS persisted cup bracket end-to-end progression with synthetic future-kickoff seam',JSON.stringify(seen));
