/* Normalized season read adapter. Never mutate the legacy snapshot or infer official results. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LeagueSeasonBridge=api})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';const arr=v=>Array.isArray(v)?v:[];
const score=v=>Number.isSafeInteger(v)&&v>=0;
function goalFields(r){return score(r?.goalsFor)&&score(r?.goalsAgainst)?{goalsFor:r.goalsFor,goalsAgainst:r.goalsAgainst,goalDifference:r.goalsFor-r.goalsAgainst,goalDifferenceScope:'official'}:{goalsFor:null,goalsAgainst:null,goalDifference:null,goalDifferenceScope:'unknown'};}
function legacyGoals(snapshot){
 const seasonId=String(snapshot?.meta?.seasonId||'1405'),active=snapshot?.meta?.seasonStatus==='active',teams=arr(snapshot?.teams),rows=arr(snapshot?.weeklyFixtures),counts=new Map(teams.map(t=>[t.name,{gf:0,ga:0,n:0}])),seen=new Set();
 if(active)for(const m of rows){if(!m||m.status!=='played'||m.official===false||(m.competition?m.competition!=='league':m.type!=='لیگ')||(m.seasonId!=null&&String(m.seasonId)!==seasonId)||!score(m.homeScore)||!score(m.awayScore)||m.home===m.away||!counts.has(m.home)||!counts.has(m.away)||!m.id||seen.has(m.id))continue;seen.add(m.id);const h=counts.get(m.home),a=counts.get(m.away);h.gf+=m.homeScore;h.ga+=m.awayScore;h.n++;a.gf+=m.awayScore;a.ga+=m.homeScore;a.n++;}
 return teams.map(t=>{const c=counts.get(t.name),known=active&&c&&c.n>0;return {...t,goalsFor:known?c.gf:null,goalsAgainst:known?c.ga:null,goalDifference:known?c.gf-c.ga:null,goalDifferenceScope:known?'recorded':'unknown'};});
}

const trophyLabel=kind=>kind==='cup-final'?'قهرمانی جام حذفی':kind==='supercup'?'قهرمانی سوپرکاپ':'';
function trophyRows(core){const seen=new Set();return arr(core?.specialHonors).filter(h=>h&&typeof h.id==='string'&&trophyLabel(h.kind)&&typeof h.teamId==='string'&&typeof h.teamName==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(h.date)&&!seen.has(h.id)&&seen.add(h.id));}
function titleCount(raw,count){const v=String(raw??'').trim().replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)));if(!/^\d+$/.test(v)||!Number.isSafeInteger(Number(v)))return count||raw;return Number(v)+count;}
function withHonors(subject,core,isTeam){const honors=trophyRows(core).filter(h=>isTeam?h.teamId===subject.id:arr(h.playerIds).includes(subject.id));return {...subject,legacyCups:subject.cups,specialHonors:honors,cups:titleCount(subject.cups,honors.length)};}
function convert(core,fixtures,standings,legacy,stats=null){
 if(!core||core.current!==true||!Number.isSafeInteger(core.revision)||!Array.isArray(core.teams)||!Array.isArray(fixtures)||!Array.isArray(standings)||String(legacy?.meta?.seasonId||'1405')!==core.id)return null;
 const ids=new Map(core.teams.map(t=>[t.id,t.name])),byId=new Map(standings.map(t=>[t.teamId,t]));if(ids.size!==core.teams.length||byId.size!==ids.size||[...ids.keys()].some(id=>!byId.has(id)))return null;
 const teams=core.teams.map(t=>{const old=arr(legacy.teams).find(x=>x.id===t.id||x.name===t.name)||{},r=byId.get(t.id);if(!Number.isSafeInteger(r.points)||!Number.isSafeInteger(r.rank))throw Error('Standings unavailable');return withHonors({...old,id:t.id,name:t.name,points:r.points,rank:r.rank,...goalFields(r),seasonId:core.id},core,true)});
 const statRows=new Map(arr(stats?.fixtures).map(f=>[f.id,f]));const statPlayers=new Map(arr(stats?.players).map(p=>[p.id,p.name]));
 const verifiedScorers=m=>{if(m.status!=='approved'||m.official!==true)return [];const rec=statRows.get(m.id);if(!rec||rec.revision!==m.revision||rec.official!==true)return [];const prefix=m.id+':goal:';return arr(rec.events).flatMap(e=>{if(e.type!=='goal'||e.ownGoal===true||typeof e.id!=='string'||!e.id.startsWith(prefix)||!statPlayers.has(e.playerId))return [];const i=Number(e.id.slice(prefix.length))-1;const g=m.publicDetails?.goals?.[i];return Number.isSafeInteger(i)&&i>=0&&['home','away'].includes(g?.team)&&g.ownGoal!==true?[{playerId:e.playerId,name:statPlayers.get(e.playerId),side:g.team}]:[]});};
 const matches=fixtures.filter(m=>m.seasonId===core.id&&ids.has(m.home)&&ids.has(m.away)).map(m=>({id:m.id,seasonId:m.seasonId,home:ids.get(m.home),away:ids.get(m.away),homeTeamId:m.home,awayTeamId:m.away,date:m.date,slot:String(m.slot),type:m.competition==='league'?'لیگ':'جام حذفی',competition:m.competition,status:m.official===true&&m.status==='approved'?'played':m.status,official:m.official===true,homeScore:m.official===true?m.homeScore:null,awayScore:m.official===true?m.awayScore:null,liveHomeScore:m.status==='in_progress'?m.liveHomeScore:null,liveAwayScore:m.status==='in_progress'?m.liveAwayScore:null,revision:m.revision,homePenalties:m.penalties?.home,awayPenalties:m.penalties?.away,cupTie:m.cupTieId,cupLeg:m.cupLeg,scorers:verifiedScorers(m)}));
 return {id:core.id,title:core.title,status:core.status,teams,matches,core,standings};
}
function changesOfficial(before,after){const a=before?.league,b=after?.league;if(!a||!b)return true;const points=x=>arr(x.teams).map(t=>[String(t.id||t.name),Number(t.points)]).sort((a,b)=>a[0].localeCompare(b[0]));return JSON.stringify(arr(a.weeklyFixtures))!==JSON.stringify(arr(b.weeklyFixtures))||JSON.stringify(points(a))!==JSON.stringify(points(b))}
async function read(client,legacy){
 if(!client||!legacy)return {mode:'legacy'};
 const sid=String(legacy.meta?.seasonId||'1405');
 // For an already active normalized season, all four read-only RPCs have the
 // same known season ID. Run them together; never project until the live
 // current-season core validates that ID. A changed pointer fails closed.
 const parallel=legacy.meta?.seasonStatus==='active'&&sid!=='1405';
 const statsRead=id=>Promise.resolve().then(()=>client.rpc('league_stats_read',{season_arg:id})).catch(()=>null);
 const matchReads=id=>Promise.all([client.rpc('league_match_v2_list',{sid:id}),client.rpc('league_match_v2_standings',{sid:id})]);
 try{
  const cRead=client.rpc('league_season_core_view',{id_arg:null});
  const pending=parallel?matchReads(sid):null;
  if(pending)pending.catch(()=>{});
  const pendingStats=parallel?statsRead(sid):null;
  const c=await cRead;
  if(c.error||!c.data)return {mode:sid==='1405'?'legacy':'unavailable'};
  if(c.data.revision==null)return {mode:'legacy',core:c.data};
  if(sid!==c.data.id)return {mode:'unavailable'};
  const [m,s]=await (pending||matchReads(c.data.id));
  if(m.error||s.error)return {mode:'unavailable',core:c.data};
  let stats=null;
  if(Array.isArray(m.data)&&m.data.some(v=>v.status==='approved')){
   let st=await (pendingStats||statsRead(c.data.id));
   if(!st?.error&&st?.data?.available===true){
    // If a real match was approved while the parallel reads were running,
    // retry the stats once; convert still requires exact event revisions.
    const revisions=new Map(arr(st.data.fixtures).map(f=>[f.id,f.revision]));
    if(parallel&&m.data.some(v=>v.status==='approved'&&revisions.has(v.id)&&revisions.get(v.id)!==v.revision))st=await statsRead(c.data.id);
    if(!st?.error&&st?.data?.available===true)stats=st.data;
   }
  }
  const projection=convert(c.data,m.data,s.data,legacy,stats);
  return projection?{mode:'normalized',projection}:{mode:'unavailable',core:c.data};
 }catch{return {mode:'unavailable'}}
}
return Object.freeze({convert,changesOfficial,read,legacyGoals,withHonors,trophyRows,trophyLabel,titleCount});
});
