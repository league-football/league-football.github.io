const assert=require('node:assert/strict'),B=require('../league-bulk-fixtures.js');
const f=[{id:'a',seasonId:'s2',date:'2026-12-25',status:'scheduled',revision:1},{id:'b',seasonId:'s2',date:'2026-12-25',status:'played',revision:3},{id:'c',seasonId:'s1',date:'2026-12-25',status:'scheduled',revision:1}];
const o={seasonId:'s2',from:'2026-12-25',to:'2026-12-25',action:'postponed',reason:'School closed'};
assert.deepEqual(B.preview(f,o).affected,['a']);assert.equal(B.preview(f,o).skipped[0].id,'b');
assert.throws(()=>B.apply(f,o,{}),/Manager/);assert.throws(()=>B.apply(f,o,{verifiedManager:true,expectedRevisions:{a:0}}),/Revision/);
const x=B.apply(f,o,{verifiedManager:true,expectedRevisions:{a:1}});
assert.equal(x.fixtures[0].status,'postponed');assert.equal(x.fixtures[0].revision,2);assert.equal(x.fixtures[1].status,'played');assert.equal(x.fixtures[2].status,'scheduled');assert.equal(f[0].status,'scheduled');
for(const bad of [{from:'2026-02-30',to:'2026-03-02'},{from:'2026-12-25',to:'2026-13-01'},{from:'2026-12-26',to:'2026-12-25'}])assert.throws(()=>B.preview(f,{...o,...bad}),/Invalid date range/);
console.log('PASS bulk holiday preview, revision conflict, historical preservation');
