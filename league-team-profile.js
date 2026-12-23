/* Public season team projection, excluding accounts and private contracts. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LeagueTeamProfile=api})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
function project(team,seasonId,matches,standings,roster=[]){
 if(!team||team.seasonId!==seasonId)return null;
 const played=(Array.isArray(matches)?matches:[]).filter(m=>m.seasonId===seasonId&&(m.status==='played'||m.status==='approved')&&m.official===true&&(m.home===team.id||m.away===team.id));
 const upcoming=(Array.isArray(matches)?matches:[]).filter(m=>m.seasonId===seasonId&&m.status==='scheduled'&&(m.home===team.id||m.away===team.id)).map(m=>({id:m.id,date:m.date,slot:m.slot,home:m.home,away:m.away}));
 const rank=(Array.isArray(standings)?standings:[]).findIndex(t=>t.teamId===team.id);
 return {id:team.id,seasonId,name:team.name,crestUrl:team.publicCrestUrl||null,captainId:team.captainId||null,
 playerIds:(Array.isArray(roster)?roster:[]).filter(p=>p.seasonId===seasonId&&p.teamId===team.id&&p.public===true).map(p=>p.playerId),
 rank:rank<0?null:rank+1,played:played.length,upcoming};
}
return Object.freeze({project});
});