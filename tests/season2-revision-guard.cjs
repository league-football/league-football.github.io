const assert=require('node:assert/strict'),G=require('../league-revision-guard.js');let n=0;const base={id:'fixture-1',seasonId:'s1',revision:4,status:'scheduled'};
const params={expectedRevision:4,requestId:'manager-1-change-1',actorVerified:true};
const first=G.update(base,{status:'played'},params);assert.equal(first.record.revision,5);n++;
assert.equal(base.status,'scheduled');n++;
assert.equal(G.update(first.record,{status:'cancelled'},params).duplicate,true);n++;
assert.equal(G.update(first.record,{status:'cancelled'},params).record.status,'played');n++;
for(const opts of [{...params,actorVerified:false},{...params,expectedRevision:3,requestId:'new'},{...params,requestId:''}]){assert.throws(()=>G.update(base,{status:'played'},opts));n++}
for(const patch of [{id:'forged'},{seasonId:'s2'},{revision:0},{appliedRequestIds:[]},{__proto__:null,constructor:'x'}]){assert.throws(()=>G.update(base,patch,params));n++}
assert.equal(G.update(first.record,{status:'cancelled'},{...params,expectedRevision:5,requestId:'manager-2-change-1'}).record.revision,6);n++;
console.log('PASS isolated manager concurrency guard',n,'assertions');