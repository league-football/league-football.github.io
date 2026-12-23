/* Public team-season projection. Explicit allowlist; never includes contracts or private account data. */
(function(root,factory){const api=factory(typeof module==='object'&&module.exports?require('./league-season-views.js'):root.LeagueSeasonViews);if(typeof module==='object'&&module.exports)module.exports=api;else root.LeagueTeamProfile=api})(typeof globalThis==='object'?globalThis:this,function(Views){
'use strict';
const arr=v=>Array.isArray(v)?v:[];
function project(team,seasonId,matches,standings,roster=[],honors=[]){
 if(!team||team.seasonId!==seasonId)return null;
 const games=Views.fixtures(matches,seasonId),belongs=m=>m.home===team.id||m.away===team.id;
 const played=games.filter(m=>(m.status==='played'||m.status==='approved')&&m.official===true&&belongs(m));
 const details=m=>({id:m.id,date:m.date,slot:m.slot,home:m.home,away:m.away,competition:m.competition});
 const upcoming=games.filter(m=>m.status==='scheduled'&&belongs(m)).sort((a,b)=>String(a.date||'').localeCompare(String(b.date||''))||(a.slot||0)-(b.slot||0)).map(details);
 const rank=arr(standings).findIndex(t=>t.teamId===team.id),members=arr(roster).filter(p=>p.seasonId===seasonId&&p.teamId===team.id&&p.public===true).map(p=>p.playerId);
 return {id:team.id,seasonId,name:team.name,crestUrl:team.publicCrestUrl||null,captainId:members.includes(team.captainId)?team.captainId:null,
 playerIds:members,rank:rank<0?null:arr(standings)[rank].rank??rank+1,played:played.length,budget:typeof team.budget==='number'&&Number.isFinite(team.budget)&&team.budget>=0&&team.budget<=999999999.99?team.budget:null,budgetBasis:['current','final'].includes(team.budgetBasis)?team.budgetBasis:'unknown',initialBudget:Number.isSafeInteger(team.initialBudget)&&team.initialBudget>=0?team.initialBudget:null,upcoming,
 results:played.filter(Views.official).map(m=>({...details(m),homeScore:m.homeScore,awayScore:m.awayScore})),recent:Views.recent(games,seasonId,team.id),honors:Views.honors(honors,seasonId).filter(x=>x.teamId===team.id)};
}
return Object.freeze({project});
});
