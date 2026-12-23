/* Official-only per-season player aggregates. Missing event coverage remains unknown. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LeaguePlayerStats=api})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
function aggregate(fixtures,seasonId,playerIds){
 const ids=new Set(Array.isArray(playerIds)?playerIds:[]),out=new Map([...ids].map(id=>[id,{playerId:id,appearances:0,goals:0,assists:0,yellow:0,red:0,completeEvents:true}]));
 const latest=new Map();
 for(const m of Array.isArray(fixtures)?fixtures:[]){
  if(!m||m.seasonId!==seasonId||(m.status!=='played'&&m.status!=='approved')||m.official!==true||!m.id)continue;
  const old=latest.get(m.id);if(!old||(m.revision||0)>(old.revision||0))latest.set(m.id,m);
 }
 for(const m of latest.values()){
  const complete=Array.isArray(m.events)&&Array.isArray(m.appearances);
  for(const id of Array.isArray(m.appearances)?new Set(m.appearances):[]){
   if(out.has(id))out.get(id).appearances++;
  }
  for(const s of out.values())if(!complete)s.completeEvents=false;
  for(const e of Array.isArray(m.events)?m.events:[]){
   if(!e||!out.has(e.playerId)||e.ownGoal===true)continue;
   const s=out.get(e.playerId);
   if(e.type==='goal')s.goals++;
   if(e.type==='assist')s.assists++;
   if(e.type==='yellow')s.yellow++;
   if(e.type==='red')s.red++;
  }
 }
 return [...out.values()].map(s=>({...s,goals:s.completeEvents?s.goals:null,assists:s.completeEvents?s.assists:null,yellow:s.completeEvents?s.yellow:null,red:s.completeEvents?s.red:null}));
}
return Object.freeze({aggregate});
});