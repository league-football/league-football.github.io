const assert=require('node:assert/strict'),S=require('../league-match-extra-stats.js');
for(const n of [5,6]){
 const players=[{id:'p1',side:'home'},{id:'p2',side:'home'},{id:'p3',side:'away'},...Array.from({length:n-3},(_,i)=>({id:'other'+i,side:'away'}))];
 const goals=[{side:'home',playerId:'p1'},{side:'home',playerId:'p1'},{side:'away',playerId:'p3'}];
 const x=S.validate({assists:[{goalIndex:0,playerId:'p2'},{goalIndex:1,playerId:null}],bestDefenderId:'p3',bestGoalkeeperId:'p2',bestPlayerId:'p1'},goals,players);
 assert.equal(x.assists.length,2);assert.equal(x.assists[1].playerId,null);
 for(const a of [{goalIndex:0,playerId:'p1'},{goalIndex:0,playerId:'p3'},{goalIndex:5,playerId:'p2'}])assert.throws(()=>S.validate({assists:[a]},goals,players));
 assert.throws(()=>S.validate({assists:[{goalIndex:0,playerId:'p2'},{goalIndex:0,playerId:null}]},goals,players));
 assert.throws(()=>S.validate({assists:[],bestPlayerId:'unknown'},goals,players));assert.notEqual(S.goals(goals)[0].key,S.goals(goals)[1].key);
}
console.log('PASS 5/6 team assist goal links, unknown/no assist, awards and rejection');
