/* Season-scoped private appeals. This pure module does not grant API permissions. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LeagueAppeals=api})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
const valid=x=>typeof x==='string'&&x.trim().length>0;
function submit(input,{viewerId,match,existing=[]}={}){
 if(!valid(viewerId)||!input||input.ownerId!==viewerId||!valid(input.id)||!valid(input.seasonId)||!valid(input.matchId)||!valid(input.text)||!['result','referee','card'].includes(input.type))throw Error('Invalid appeal or owner');
 if(!match||match.id!==input.matchId||match.seasonId!==input.seasonId)throw Error('Wrong match or season');
 if(existing.some(a=>a.id===input.id))throw Error('Duplicate appeal');
 if(input.text.trim().length>2000)throw Error('Appeal too long');
 return {id:input.id,ownerId:viewerId,seasonId:input.seasonId,matchId:input.matchId,type:input.type,text:input.text,status:'pending',revision:0,decision:null};
}
function decide(appeal,next,{verifiedManager=false,expectedRevision,reason}={}){
 if(!verifiedManager)throw Error('Manager required');
 if(!appeal||appeal.status!=='pending'||appeal.revision!==expectedRevision)throw Error('Appeal revision conflict');
 if(!['accepted','rejected','changes_requested'].includes(next)||!valid(reason))throw Error('Decision reason required');
 return {...appeal,status:next,revision:appeal.revision+1,decision:{status:next,reason}};
}
function view(appeal,{viewerId,verifiedManager=false}={}){
 if(!appeal)return null;
 if(verifiedManager||viewerId===appeal.ownerId)return {...appeal,decision:appeal.decision?{...appeal.decision}:null};
 return null;
}
return Object.freeze({submit,decide,view});
});