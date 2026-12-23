/* Pure optimistic-concurrency helper. Production requires atomic DB compare-and-swap. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LeagueRevisionGuard=api})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
function update(current,patch,{expectedRevision,requestId,actorVerified=false}={}){
 if(!current||!Number.isSafeInteger(current.revision)||current.revision<0)throw Error('Invalid current record');
 if(!actorVerified)throw Error('Verified manager required');
 if(typeof requestId!=='string'||!requestId.trim())throw Error('Idempotency key required');
 const applied=Array.isArray(current.appliedRequestIds)?current.appliedRequestIds:[];
 if(applied.includes(requestId))return {record:{...current},duplicate:true};
 if(current.revision!==expectedRevision)throw Error('Revision conflict');
 if(!patch||typeof patch!=='object'||Array.isArray(patch))throw Error('Invalid patch');
 const blocked=['id','revision','appliedRequestIds','createdAt','seasonId'];
 for(const key of Object.keys(patch))if(blocked.includes(key)||key==='__proto__'||key==='constructor'||key==='prototype')throw Error('Protected field');
 return {record:{...current,...patch,revision:current.revision+1,appliedRequestIds:[...applied,requestId]},duplicate:false};
}
return Object.freeze({update});
});