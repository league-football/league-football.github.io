const assert=require('node:assert/strict'),P=require('../league-team-profile.js');
const t={id:'a',name:'A',seasonId:'s2',captainId:'p1',privateNotes:'secret'};
const m=[{id:'m1',seasonId:'s2',status:'approved',official:true,home:'a',away:'b'},{id:'m2',seasonId:'s2',status:'scheduled',home:'a',away:'c',date:'2026-12-25',slot:1},{id:'old',seasonId:'s1',status:'scheduled',home:'a',away:'b'}];
const p=P.project(t,'s2',m,[{teamId:'b'},{teamId:'a'}],[{seasonId:'s2',teamId:'a',playerId:'p1',public:true},{seasonId:'s2',teamId:'a',playerId:'p2',public:false}]);
assert.equal(p.rank,2);assert.equal(p.played,1);assert.equal(p.upcoming.length,1);assert.deepEqual(p.playerIds,['p1']);assert.equal(JSON.stringify(p).includes('secret'),false);assert.equal(P.project(t,'s1',m,[]),null);
console.log('PASS public season team projection and private field exclusion');
