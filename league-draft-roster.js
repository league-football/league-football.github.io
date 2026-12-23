/* Pure draft roster editor: no production storage or account mutation. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LeagueDraftRoster=api})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
const Seasons=typeof require==='function'?require('./league-season-draft.js'):globalThis.LeagueSeasonDraft;
function edit(season,{type,playerId,teamId,expectedRevision,verifiedManager=false}={}){
 if(!verifiedManager)throw Error('Verified manager required');
 Seasons.validate(season);
 if(season.status!=='draft')throw Error('Only draft rosters are editable');
 if(!Number.isSafeInteger(season.revision)||season.revision!==expectedRevision)throw Error('Revision conflict');
 const teams=season.teams.map(t=>({...t,playerIds:[...t.playerIds]})),dest=teams.find(t=>t.id===teamId);
 if(!['assign','captain','unassign'].includes(type))throw Error('Unknown roster operation');
 if(type!=='unassign'&&!dest)throw Error('Unknown team');
 if(typeof playerId!=='string'||!playerId.trim())throw Error('Invalid player');
 if(type==='unassign'&&!teams.some(t=>t.playerIds.includes(playerId)))throw Error('Player not assigned');
 if(type==='assign'&&dest.playerIds.includes(playerId))throw Error('Player already on team');
 if(type==='assign'){
  for(const t of teams){t.playerIds=t.playerIds.filter(p=>p!==playerId);if(t.captainId===playerId)t.captainId=null}
  dest.playerIds.push(playerId);
 }else if(type==='captain'){
  if(!dest.playerIds.includes(playerId))throw Error('Captain must be on team');
  dest.captainId=playerId;
 }else if(type==='unassign'){
  for(const t of teams){t.playerIds=t.playerIds.filter(p=>p!==playerId);if(t.captainId===playerId)t.captainId=null}
 }else throw Error('Unknown roster operation');
 const updated={...season,teams,revision:season.revision+1};
 Seasons.validate(updated);
 return updated;
}
return Object.freeze({edit});
});