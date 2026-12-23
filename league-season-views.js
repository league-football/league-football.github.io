/* Pure season-aware sporting projections. Never reads private account data. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LeagueSeasonViews=api})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
const arr=v=>Array.isArray(v)?v:[];
const validScore=v=>Number.isSafeInteger(v)&&v>=0;
const official=m=>m&&(m.status==='played'||m.status==='approved')&&m.official===true&&validScore(m.homeScore)&&validScore(m.awayScore);
const scoped=(rows,seasonId)=>arr(rows).filter(x=>x&&x.seasonId===seasonId);
function fixtures(rows,seasonId,competition){
 const byId=new Map();
 for(const x of scoped(rows,seasonId)){
  if(x.id===undefined||x.id===null)continue;
  const prev=byId.get(x.id),revision=Number.isSafeInteger(x.revision)?x.revision:0,old=Number.isSafeInteger(prev?.revision)?prev.revision:0;
  if(!prev||revision>old)byId.set(x.id,x);
 }
 return [...byId.values()].filter(x=>!competition||x.competition===competition);
}
function standings(rows,seasonId,teamIds,rule={win:3,draw:1,loss:0}){
 const ids=[...new Set(arr(teamIds))], table=new Map(ids.map(id=>[id,{teamId:id,played:0,won:0,drawn:0,lost:0,goalsFor:0,goalsAgainst:0,points:0}]));
 for(const m of fixtures(rows,seasonId,'league').filter(official)){
  if(m.home===m.away||!table.has(m.home)||!table.has(m.away))continue;
  const h=table.get(m.home),a=table.get(m.away);h.played++;a.played++;h.goalsFor+=m.homeScore;h.goalsAgainst+=m.awayScore;a.goalsFor+=m.awayScore;a.goalsAgainst+=m.homeScore;
  if(m.homeScore>m.awayScore){h.won++;a.lost++;h.points+=rule.win;a.points+=rule.loss}
  else if(m.homeScore<m.awayScore){a.won++;h.lost++;a.points+=rule.win;h.points+=rule.loss}
  else{h.drawn++;a.drawn++;h.points+=rule.draw;a.points+=rule.draw}
 }
 return [...table.values()].sort((a,b)=>b.points-a.points||(b.goalsFor-b.goalsAgainst)-(a.goalsFor-a.goalsAgainst)||b.goalsFor-a.goalsFor||String(a.teamId).localeCompare(String(b.teamId)));
}
function recent(rows,seasonId,teamId,competition,limit=5){
 return fixtures(rows,seasonId,competition).filter(m=>official(m)&&(m.home===teamId||m.away===teamId)).sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))||String(b.kickoffTime||'').localeCompare(String(a.kickoffTime||''))||(Number(b.slot)||0)-(Number(a.slot)||0)||String(b.id).localeCompare(String(a.id))).slice(0,Math.max(0,Math.min(5,limit))).map(m=>{const gf=m.home===teamId?m.homeScore:m.awayScore,ga=m.home===teamId?m.awayScore:m.homeScore;return {fixtureId:m.id,result:gf>ga?'W':gf<ga?'L':'D',goalsFor:gf,goalsAgainst:ga,date:m.date}});
}
function honors(rows,seasonId){return scoped(rows,seasonId).filter(x=>x.approved===true).map(x=>({seasonId:x.seasonId,type:x.type,teamId:x.teamId,playerId:x.playerId||null}));}
function publicTeam(team){if(!team)return null;return {id:team.id,name:team.name,seasonId:team.seasonId,crestUrl:team.publicCrestUrl||null};}
function compare(rows,seasonId,teamIds){return standings(rows,seasonId,teamIds).map(x=>({...x,goalDifference:x.goalsFor-x.goalsAgainst}));}
return Object.freeze({fixtures,standings,recent,honors,publicTeam,compare,official});
});