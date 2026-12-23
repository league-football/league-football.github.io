const assert=require('node:assert/strict'),S=require('../league-player-stats.js');
const match={id:'m1',seasonId:'s2',status:'played',official:true,revision:1,appearances:['p1','p2'],events:[{type:'goal',playerId:'p1'},{type:'assist',playerId:'p2'},{type:'goal',playerId:'p2',ownGoal:true}]};
const out=S.aggregate([match,{...match,revision:0,events:[{type:'goal',playerId:'p2'}]},{...match,seasonId:'s1',id:'m2'}],'s2',['p1','p2']);
assert.equal(out[0].goals,1);assert.equal(out[1].goals,0);assert.equal(out[1].assists,1);assert.equal(out[0].appearances,1);
const incomplete=S.aggregate([{...match,id:'m3',events:undefined}],'s2',['p1']);assert.equal(incomplete[0].goals,null);
console.log('PASS official-only player stats, revision replacement, missing-event disclosure');
