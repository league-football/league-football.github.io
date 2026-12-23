/* Isolated season lifecycle validator. No storage, network or production side effects. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LeagueSeasonDraft=api})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
const allowed=Object.freeze({draft:['ready'],ready:['draft','active'],active:['paused','closed'],paused:['active','closed'],closed:['archived'],archived:[]});
function ensure(v,message){if(!v)throw Error(message)}
function validate(input){
 ensure(input&&typeof input==='object'&&!Array.isArray(input),'Season required');
 ensure(/^[a-zA-Z0-9_-]{1,40}$/.test(input.id||''),'Invalid season id');
 ensure(typeof input.title==='string'&&input.title.trim().length>=2&&input.title.trim().length<=80,'Invalid season title');
 ensure(['draft','ready','active','paused','closed','archived'].includes(input.status),'Invalid status');
 ensure(Array.isArray(input.teams)&&input.teams.length>=2&&input.teams.length<=64,'Invalid team count');
 const ids=new Set(),captains=new Set(),members=new Set();
 for(const team of input.teams){
  ensure(team&&typeof team.id==='string'&&team.id.trim(),'Invalid team id');
  ensure(typeof team.captainId==='string'||team.captainId===null||team.captainId===undefined,'Invalid captain');
  ensure(!ids.has(team.id),'Duplicate team');ids.add(team.id);
  if(team.name!==undefined)ensure(typeof team.name==='string'&&team.name.trim().length>0&&team.name.trim().length<=80,'Invalid team name');
  ensure(Array.isArray(team.playerIds),'Invalid roster');
  for(const player of team.playerIds){ensure(typeof player==='string'&&player.trim(),'Invalid player');ensure(!members.has(player),'Player assigned twice');members.add(player)}
  if(team.captainId!==null&&team.captainId!==undefined){ensure(team.playerIds.includes(team.captainId),'Captain not on roster');ensure(!captains.has(team.captainId),'Captain assigned twice');captains.add(team.captainId)}
 }
 ensure(Number.isSafeInteger(input.initialPoints)&&input.initialPoints>=0,'Invalid starting points');
 ensure(Number.isSafeInteger(input.initialBudget)&&input.initialBudget>=0,'Invalid starting budget');
 return true;
}
function transition(season,next,{managerApproved=false,testsPassed=false,backupVerified=false}={}){
 validate(season);ensure(allowed[season.status].includes(next),'Invalid season transition');
 if(next==='ready')ensure(season.teams.every(t=>t.playerIds.length>0&&t.captainId),'Missing roster or captain');
 if(next==='active')ensure(managerApproved&&testsPassed&&backupVerified,'Activation gate not met');
 if(next==='paused')ensure(managerApproved,'Pause gate not met');
 if(next==='closed')ensure(managerApproved,'Closure gate not met');
 if(next==='archived')ensure(managerApproved&&backupVerified,'Archive gate not met');
 return {...season,status:next,teams:season.teams.map(t=>({...t,playerIds:[...t.playerIds]}))};
}
return Object.freeze({validate,transition});
});