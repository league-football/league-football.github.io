/* Release is fail-closed. A green subset of CI jobs never authorizes publishing. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LeagueReleaseGate=api})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
const ids=[...Array.from({length:7},(_,i)=>'S'+String(i+1).padStart(2,'0')),...Array.from({length:8},(_,i)=>'M'+String(i+1).padStart(2,'0')),...Array.from({length:8},(_,i)=>'A'+String(i+1).padStart(2,'0')),...Array.from({length:6},(_,i)=>'T'+String(i+1).padStart(2,'0')),...Array.from({length:6},(_,i)=>'U'+String(i+1).padStart(2,'0')),...Array.from({length:6},(_,i)=>'P'+String(i+1).padStart(2,'0'))];
function evaluate(report){
 const entries=report&&typeof report==='object'&&report.requirements&&typeof report.requirements==='object'?report.requirements:{};
 const pending=ids.filter(id=>{const x=entries[id];return !x||x.implementation!=='complete'||x.test!=='passed'||!x.evidence});
 const missing=[];
 for(const key of ['isolatedRoleTests','twoManagerConcurrency','securityReview','backupRestored','mobilePreview','desktopPreview','managerLiveReview','productionRollbackPlan'])if(report?.[key]!==true)missing.push(key);
 return Object.freeze({allowed:pending.length===0&&missing.length===0,pending,missing,complete:ids.length-pending.length,total:ids.length});
}
return Object.freeze({ids,evaluate});
});