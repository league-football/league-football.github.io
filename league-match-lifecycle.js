/* Explicit sporting state machine; server must verify role and revision independently. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LeagueMatchLifecycle=api})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
const allowed={scheduled:['in_progress','postponed','cancelled'],in_progress:['pending_review','postponed'],pending_review:['approved','in_progress'],approved:[],postponed:['scheduled','cancelled'],cancelled:[]};
function change(match,next,{verifiedManager=false,assignedReferee=false,expectedRevision,reason}={}){
 if(!match||!Object.hasOwn(allowed,match.status)||!allowed[match.status].includes(next))throw Error('Invalid match transition');
 if(!Number.isSafeInteger(match.revision)||match.revision!==expectedRevision)throw Error('Revision conflict');
 if(!verifiedManager&&!(assignedReferee&&((match.status==='scheduled'&&next==='in_progress')||(match.status==='in_progress'&&next==='pending_review'))))throw Error('Unauthorized transition');
 if(['postponed','cancelled'].includes(next)&&(!verifiedManager||typeof reason!=='string'||reason.trim().length<5))throw Error('Official reason required');
 if(next==='approved'&&(!verifiedManager||!Number.isSafeInteger(match.homeScore)||!Number.isSafeInteger(match.awayScore)||match.homeScore<0||match.awayScore<0))throw Error('Approved result required');
 return {...match,status:next,official:next==='approved',revision:match.revision+1,changeReason:reason||null,...(['postponed','cancelled'].includes(next)?{homeScore:null,awayScore:null}: {})};
}
return Object.freeze({change});
});