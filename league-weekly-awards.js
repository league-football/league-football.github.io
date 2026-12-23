/* No invented awards; draft and approval are distinct. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LeagueWeeklyAwards=api})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
function validate(a,roster){
 if(!a||!a.seasonId||!Number.isSafeInteger(a.week)||a.week<1)throw Error('Invalid season or week');
 if(!Array.isArray(a.lineup)||!a.lineup.length)throw Error('Empty lineup');
 const ids=new Set();
 for(const p of a.lineup){if(!p||!p.playerId||!p.position||ids.has(p.playerId)||!roster.includes(p.playerId))throw Error('Invalid or duplicate player');ids.add(p.playerId)}
 if(a.bestPlayerId&&!ids.has(a.bestPlayerId))throw Error('Best player not in lineup');
 return true;
}
function approve(a,roster,{verifiedManager=false,expectedRevision}={}){
 if(!verifiedManager)throw Error('Manager authorization required');
 validate(a,roster);
 if(a.status!=='draft'||a.revision!==expectedRevision)throw Error('Revision conflict or invalid status');
 return {...a,status:'approved',revision:a.revision+1};
}
function publicView(a){return a&&a.status==='approved'?{seasonId:a.seasonId,week:a.week,lineup:a.lineup.map(p=>({playerId:p.playerId,position:p.position})),bestPlayerId:a.bestPlayerId||null}:null}
return Object.freeze({validate,approve,publicView});
});