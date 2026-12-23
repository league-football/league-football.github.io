const assert=require('node:assert/strict'),G=require('../league-release-gate.js');assert.equal(G.ids.length,41);assert.equal(new Set(G.ids).size,41);
const empty=G.evaluate({});assert.equal(empty.allowed,false);assert.equal(empty.complete,0);assert.equal(empty.pending.length,41);
const requirements=Object.fromEntries(G.ids.map(id=>[id,{implementation:'complete',test:'passed',evidence:'CI:'+id}]));
const all={requirements,isolatedRoleTests:true,twoManagerConcurrency:true,securityReview:true,backupRestored:true,mobilePreview:true,desktopPreview:true,managerLiveReview:true,productionRollbackPlan:true};
assert.equal(G.evaluate(all).allowed,true);
for(const id of G.ids){const report={...all,requirements:{...requirements,[id]:{...requirements[id],test:'not-run'}}};assert.equal(G.evaluate(report).allowed,false,id)}
for(const k of ['isolatedRoleTests','twoManagerConcurrency','securityReview','backupRestored','mobilePreview','desktopPreview','managerLiveReview','productionRollbackPlan'])assert.equal(G.evaluate({...all,[k]:false}).allowed,false,k);
console.log('PASS fail-closed release gate: 41 requirements and 8 critical controls');