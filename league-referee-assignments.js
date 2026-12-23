/* Season-scoped, deterministic referee suggestions. Pure staging module. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LeagueRefereeAssignments=api})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
const list=x=>Array.isArray(x)?x:[];
const key=m=>[m.date,Number(m.slot)].join('|');
const activeMatch=m=>m&& !['cancelled','postponed'].includes(m.status);
function eligible(ref,match,fixtures){
 if(!ref||!match||!ref.id||ref.approved!==true||ref.active!==true||ref.suspended===true)return false;
 if(ref.seasonId!==match.seasonId||!match.date||match.slot===undefined||!match.home||!match.away||match.home===match.away)return false;
 if(list(ref.teamIds).some(t=>t===match.home||t===match.away))return false;
 if(list(ref.unavailable).includes(key(match)))return false;
 return !list(fixtures).some(m=>activeMatch(m)&&m.id!==match.id&&m.seasonId===match.seasonId&&key(m)===key(match)&&
 (m.refereeId===ref.id||list(ref.teamIds).some(t=>t===m.home||t===m.away)));
}
function suggest(matches,referees,existing=[]){
 const assigned=list(existing).map(m=>({...m})),result=[],load=new Map();
 for(const m of assigned)if(activeMatch(m)&&m.refereeId)load.set(m.refereeId,(load.get(m.refereeId)||0)+1);
 const ordered=list(matches).slice().sort((a,b)=>String(a.date).localeCompare(String(b.date))||String(a.slot).localeCompare(String(b.slot))||String(a.id).localeCompare(String(b.id)));
 for(const match of ordered){
  if(['played','approved','cancelled','postponed','pending_review'].includes(match.status)){result.push({matchId:match.id,refereeId:null,reason:'inactive-match'});continue}
  const calendar=[...assigned,...ordered.filter(m=>m.id!==match.id&&!assigned.some(a=>a.id===m.id))];
  const candidates=list(referees).filter(r=>eligible(r,match,calendar)).sort((a,b)=>(load.get(a.id)||0)-(load.get(b.id)||0)||String(a.id).localeCompare(String(b.id)));
  const selected=candidates[0];if(!selected){result.push({matchId:match.id,refereeId:null,reason:'no-eligible-referee'});continue}
  assigned.push({...match,refereeId:selected.id});load.set(selected.id,(load.get(selected.id)||0)+1);
  result.push({matchId:match.id,refereeId:selected.id,reason:null});
 }
 return result;
}
return Object.freeze({eligible,suggest});
});