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
function advanceRound(entries,results=[]){
 if(!Array.isArray(entries)||!Array.isArray(results)||entries.length<1)throw Error('Invalid bracket');
 const qualified=[],seen=new Set(),used=new Set();
 for(const entry of entries){
  if(!entry||typeof entry!=='object')throw Error('Invalid bracket entry');
  if(entry.bye===true){
   if(typeof entry.teamId!=='string'||!entry.teamId.trim()||seen.has(entry.teamId))throw Error('Invalid bye');
   seen.add(entry.teamId);qualified.push(entry.teamId);continue;
  }
  if(typeof entry.home!=='string'||typeof entry.away!=='string'||!entry.home.trim()||!entry.away.trim()||entry.home===entry.away||seen.has(entry.home)||seen.has(entry.away))throw Error('Invalid match pairing');
  seen.add(entry.home);seen.add(entry.away);
  const candidates=results.filter(m=>m&&m.home===entry.home&&m.away===entry.away);
  if(candidates.length!==1||!candidates[0].id||used.has(candidates[0].id))return {ready:false,qualified:[],nextEntries:[],champion:null};
  used.add(candidates[0].id);
  const team=winner(candidates[0]);
  if(!team)return {ready:false,qualified:[],nextEntries:[],champion:null};
  qualified.push(team);
 }
 if(qualified.length===1)return {ready:true,qualified,champion:qualified[0],nextEntries:[]};
 if(qualified.length%2!==0)throw Error('Invalid advancing teams');
 const nextEntries=[];
 for(let i=0;i<qualified.length;i+=2)nextEntries.push({home:qualified[i],away:qualified[i+1],status:'pending'});
 return {ready:true,qualified,champion:null,nextEntries};
}
// Aggregate score follows the home/away side in each leg, not the original
// match label. The policy must be explicit; no away-goal rule is invented.
function resolveTie({home,away,legs=2,penaltyPolicy}={},matches=[]){
 if(typeof home!=='string'||typeof away!=='string'||home===away||![1,2].includes(legs)||!['allowed','not-allowed'].includes(penaltyPolicy))throw Error('Approved tie policy required');
 if(!Array.isArray(matches)||matches.length!==legs)return null;
 if(new Set(matches.map(m=>m?.id)).size!==legs||matches.some(m=>!m?.id||!['played','approved'].includes(m.status)||m.official!==true||!Number.isSafeInteger(m.homeScore)||m.homeScore<0||!Number.isSafeInteger(m.awayScore)||m.awayScore<0))return null;
 let h=0,a=0;
 for(let i=0;i<legs;i++){const m=matches[i];const expectedHome=i===0?home:away,expectedAway=i===0?away:home;
  if(m.home!==expectedHome||m.away!==expectedAway)return null;
  h+=m.home===home?m.homeScore:m.awayScore;a+=m.home===away?m.homeScore:m.awayScore;
 }
 if(h!==a)return h>a?home:away;
 if(penaltyPolicy!=='allowed')return null;
 const last=matches[legs-1],p=last.penalties;
 if(!p||!Number.isSafeInteger(p.home)||p.home<0||!Number.isSafeInteger(p.away)||p.away<0||p.home===p.away)return null;
 return p.home>p.away?last.home:last.away;
}
return Object.freeze({firstRound,winner,advanceRound,resolveTie});
});