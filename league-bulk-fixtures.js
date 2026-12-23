/* Preview and atomic in-memory group postponement; no production writes. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LeagueBulkFixtures=api})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
function ensure(ok,message){if(!ok)throw Error(message)}
function validDate(v){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const d=new Date(v+'T12:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v}
function preview(fixtures,{seasonId,from,to,action,reason}={}){
 ensure(typeof seasonId==='string'&&seasonId,'Season required');
 ensure(validDate(from)&&validDate(to)&&from<=to,'Invalid date range');
 ensure(['postponed','cancelled'].includes(action),'Invalid action');
 ensure(typeof reason==='string'&&reason.trim().length>=5,'Official reason required');
 const selected=(Array.isArray(fixtures)?fixtures:[]).filter(m=>m&&m.seasonId===seasonId&&m.date>=from&&m.date<=to);
 return {affected:selected.filter(m=>m.status==='scheduled'||m.status==='in_progress').map(m=>m.id),
 skipped:selected.filter(m=>m.status!=='scheduled'&&m.status!=='in_progress').map(m=>({id:m.id,status:m.status}))};
}
function apply(fixtures,options,{verifiedManager=false,expectedRevisions={}}={}){
 ensure(verifiedManager,'Manager authorization required');
 const p=preview(fixtures,options),ids=new Set(p.affected);
 for(const m of fixtures)if(ids.has(m.id))ensure(Number.isSafeInteger(m.revision)&&expectedRevisions[m.id]===m.revision,'Revision conflict');
 const changed=fixtures.map(m=>ids.has(m.id)?{...m,status:options.action,revision:m.revision+1,changeReason:options.reason,previousStatus:m.status}:({...m}));
 return {fixtures:changed,affected:p.affected,skipped:p.skipped};
}
return Object.freeze({preview,apply});
});