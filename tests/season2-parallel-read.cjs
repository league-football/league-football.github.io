const assert=require('node:assert/strict');
const now=require('../league-season-bridge.js');
async function serialReference(client,legacy){const c=await client.rpc('league_season_core_view',{id_arg:null});const [m,s]=await Promise.all([client.rpc('league_match_v2_list',{sid:c.data.id}),client.rpc('league_match_v2_standings',{sid:c.data.id})]);const st=await client.rpc('league_stats_read',{season_arg:c.data.id});return {mode:'normalized',projection:now.convert(c.data,m.data,s.data,legacy,st.data)};}
const sid='1405-2';
const legacy={meta:{seasonId:sid,seasonStatus:'active'},teams:[{id:'a',name:'A'},{id:'b',name:'B'}]};
const core={id:sid,current:true,revision:1,status:'active',teams:[{id:'a',name:'A'},{id:'b',name:'B'}]};
const fixture={id:'match',seasonId:sid,home:'a',away:'b',competition:'league',status:'approved',official:true,homeScore:1,awayScore:0,revision:2,publicDetails:{goals:[{team:'home'}]}};
const rows=[{teamId:'a',points:3,rank:1,goalsFor:1,goalsAgainst:0},{teamId:'b',points:0,rank:2,goalsFor:0,goalsAgainst:1}];
const stats={available:true,players:[{id:'p',name:'Player'}],fixtures:[{id:'match',revision:2,official:true,events:[{id:'match:goal:1',type:'goal',playerId:'p'}]}]};
function api(over={},latency=0){const calls=[];return {calls,rpc:async(name,args)=>{calls.push({name,args,start:Date.now()});if(latency)await new Promise(r=>setTimeout(r,latency));let v=over[name];if(typeof v==='function')return v(calls.filter(x=>x.name===name).length);return v||{data:({league_season_core_view:core,league_match_v2_list:[fixture],league_match_v2_standings:rows,league_stats_read:stats})[name]};}}}
(async()=>{
 let a=api({},100),start=Date.now(),baseline=await serialReference(a,legacy),serial=Date.now()-start;
 let b=api({},100);start=Date.now();const fast=await now.read(b,legacy),parallel=Date.now()-start;
 assert.deepEqual(fast,baseline);assert.equal(fast.projection.matches[0].scorers[0].name,'Player');assert.equal(b.calls.length,4);assert.ok(Math.max(...b.calls.map(x=>x.start))-Math.min(...b.calls.map(x=>x.start))<50);assert.ok(parallel<serial*0.75);
 assert.deepEqual(await now.read(api({league_season_core_view:{data:{...core,id:'other'}}}),legacy),{mode:'unavailable'});
 const invalid=api({league_match_v2_list:{error:{message:'unavailable'}}});assert.deepEqual(await now.read(invalid,legacy),{mode:'unavailable',core});
 const failed=await now.read(api({league_stats_read:()=>{throw Error('offline')}}),legacy);assert.equal(failed.mode,'normalized');assert.deepEqual(failed.projection.matches[0].scorers,[]);
 let changed=api({league_stats_read:n=>({data:n===1?{...stats,fixtures:[{...stats.fixtures[0],revision:1}]}:stats})});assert.deepEqual(await now.read(changed,legacy),baseline);assert.equal(changed.calls.filter(x=>x.name==='league_stats_read').length,2);
 let inactive=api();await now.read(inactive,{...legacy,meta:{seasonId:'1405',seasonStatus:'archived'}});assert.equal(inactive.calls.length,1);
 console.log('PASS exact projection, goals, failed stats, mismatched season, unavailable matches, revision retry and legacy guard; simulated serial '+serial+'ms -> parallel '+parallel+'ms');
})().catch(e=>{console.error(e);process.exit(1)});
