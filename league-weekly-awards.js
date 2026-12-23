/* No invented awards; draft and approval are distinct. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LeagueWeeklyAwards=api})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
function validate(a,roster){
 if(!a||!a.seasonId||!Number.isSafeInteger(a.week)||a.week<1)throw Error('Invalid season or week');
 if(!Array.isArray(roster)||!Array.isArray(a.lineup)||!a.lineup.length)throw Error('Invalid roster or empty lineup');
 const ids=new Set();
 for(const p of a.lineup){if(!p||!p.playerId||!p.position||ids.has(p.playerId)||!roster.includes(p.playerId))throw Error('Invalid or duplicate player');ids.add(p.playerId)}
 if(a.bestPlayerId&&!ids.has(a.bestPlayerId))throw Error('Best player not in lineup');
 return true;
}
function approve(a,roster,{verifiedManager=false,expectedRevision}={}){
 if(!verifiedManager)throw Error('Manager authorization required');
 validate(a,roster);
 if(a.status!=='draft'||a.revision!==expectedRevision)throw Error('Revision conflict or invalid status');
 return {...a,lineup:a.lineup.map(p=>({playerId:p.playerId,position:p.position})),status:'approved',revision:a.revision+1};
}
function publicView(a){if(!a||a.status!=='approved'||!Array.isArray(a.lineup))return null;return {seasonId:a.seasonId,week:a.week,lineup:a.lineup.map(p=>({playerId:p.playerId,position:p.position})),bestPlayerId:a.bestPlayerId||null}}
return Object.freeze({validate,approve,publicView});
});