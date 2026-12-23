const assert=require('node:assert/strict'),A=require('../league-weekly-awards.js');
const a={seasonId:'s2',week:1,status:'draft',revision:0,lineup:[{playerId:'p1',position:'GK'},{playerId:'p2',position:'FW'}],bestPlayerId:'p2'};
assert.equal(A.publicView(a),null);assert.throws(()=>A.approve(a,['p1','p2']),/Manager/);
assert.throws(()=>A.approve(a,['p1','p2'],{verifiedManager:true,expectedRevision:2}),/Revision/);
const x=A.approve(a,['p1','p2'],{verifiedManager:true,expectedRevision:0});assert.equal(x.status,'approved');assert.equal(A.publicView(x).bestPlayerId,'p2');
assert.throws(()=>A.validate({...a,lineup:[a.lineup[0],a.lineup[0]]},['p1','p2']),/duplicate/);
console.log('PASS weekly award draft, permission, duplicate, public approval');
