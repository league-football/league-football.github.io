/* Official-only per-season player aggregates. Missing event coverage remains unknown. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LeaguePlayerStats=api})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
const arr=v=>Array.isArray(v)?v:[];
const score=v=>Number.isSafeInteger(v)&&v>=0;
function aggregate(fixtures,seasonId,playerIds,{competition,allowCards=true}={}){
 const ids=new Set(arr(playerIds)),out=new Map([...ids].map(id=>[id,{playerId:id,appearances:0,wins:0,goals:0,assists:0,yellow:0,red:0,completeEvents:true,completeGoals:true,completeAssists:true,completeCards:true,completeAppearances:true,completeWins:true}]));
 const latest=new Map();
 // Select the latest revision *before* testing the official status, so a cancellation or withdrawn approval supersedes an old result.
 for(const m of arr(fixtures)){
  if(!m||m.seasonId!==seasonId||!m.id)continue;
  const old=latest.get(m.id);if(!old||(m.revision||0)>(old.revision||0))latest.set(m.id,m);
 }
 for(const m of latest.values()){
  if((competition&&m.competition!==competition)||(m.status!=='played'&&m.status!=='approved')||m.official!==true)continue;
  const knownAppearances=Array.isArray(m.appearances)&&m.appearanceCoverage!==false,knownEvents=Array.isArray(m.events)&&m.eventCoverage!==false;
  const appearances=new Map(arr(m.appearances).map(a=>typeof a==='string'?[a,null]:[a?.playerId,a?.teamId]));
  for(const s of out.values()){
   if(!knownAppearances){s.completeAppearances=false;s.completeWins=false;}
   if(!knownEvents)s.completeEvents=false;
   if(!(m.goalCoverage===true||knownEvents&&m.goalCoverage!==false))s.completeGoals=false;
   if(!(m.assistCoverage===true||knownEvents&&m.assistCoverage!==false))s.completeAssists=false;
   if(!(m.cardCoverage===true||knownEvents&&m.cardCoverage!==false))s.completeCards=false;
   if(!appearances.has(s.playerId))continue;
   s.appearances++;
   const team=appearances.get(s.playerId);
   if(!score(m.homeScore)||!score(m.awayScore)||![m.home,m.away].includes(team)||!team){s.completeWins=false;continue;}
   if(team===m.home&&m.homeScore>m.awayScore||team===m.away&&m.awayScore>m.homeScore)s.wins++;
  }
  const eventIds=new Set();
  for(const e of arr(m.events)){
   if(!e||!out.has(e.playerId)||e.official===false)continue;
   if(e.id){if(eventIds.has(e.id))continue;eventIds.add(e.id)}
   const s=out.get(e.playerId);
   if(e.type==='goal'&&e.ownGoal!==true)s.goals++;
   if(e.type==='assist'&&e.ownGoal!==true)s.assists++;
   if(e.type==='yellow')s.yellow++;
   if(e.type==='red')s.red++;
  }
 }
 return [...out.values()].map(s=>({...s,appearances:s.completeAppearances?s.appearances:null,wins:s.completeWins?s.wins:null,goals:s.completeGoals?s.goals:null,assists:s.completeAssists?s.assists:null,yellow:allowCards&&s.completeCards?s.yellow:null,red:allowCards&&s.completeCards?s.red:null}));
}
return Object.freeze({aggregate});
});
