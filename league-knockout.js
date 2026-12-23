/* Read-only draft competition bracket; no result is inferred or declared official. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LeagueKnockout=api})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
function firstRound(teamIds){
 if(!Array.isArray(teamIds)||teamIds.length<2||new Set(teamIds).size!==teamIds.length||teamIds.some(x=>typeof x!=='string'||!x.trim()))throw Error('Invalid teams');
 const size=2**Math.ceil(Math.log2(teamIds.length)),byes=size-teamIds.length,entries=[];
 for(let i=0;i<byes;i++)entries.push({teamId:teamIds[i],bye:true});
 for(let i=byes;i<teamIds.length;i+=2)entries.push({home:teamIds[i],away:teamIds[i+1],status:'pending'});
 return {bracketSize:size,byes,entries};
}
function winner(match){
 if(!match||!['played','approved'].includes(match.status)||match.official!==true||!match.home||!match.away||match.home===match.away)return null;
 const h=match.homeScore,a=match.awayScore;
 if(!Number.isSafeInteger(h)||!Number.isSafeInteger(a)||h<0||a<0)return null;
 if(h>a)return match.home;if(a>h)return match.away;
 if(match.penalties&&Number.isSafeInteger(match.penalties.home)&&Number.isSafeInteger(match.penalties.away)&&match.penalties.home!==match.penalties.away&&match.penalties.home>=0&&match.penalties.away>=0)return match.penalties.home>match.penalties.away?match.home:match.away;
 return null;
}
return Object.freeze({firstRound,winner});
});