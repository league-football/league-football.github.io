const assert=require('node:assert/strict'),S=require('../league-season-draft.js');
const make=(n=6)=>({id:'season-2',title:'New season',status:'draft',initialPoints:0,initialBudget:10,teams:Array.from({length:n},(_,i)=>({id:'t'+i,playerIds:['p'+i],captainId:'p'+i}))});
let checks=0;const ok=f=>{checks++;f()};
for(const n of [3,5,6,8,16]){
 const draft=make(n);ok(()=>assert.equal(S.validate(draft),true));
 const ready=S.transition(draft,'ready');ok(()=>assert.equal(ready.status,'ready'));
 for(const gate of [{},{managerApproved:true},{managerApproved:true,testsPassed:true}])ok(()=>assert.throws(()=>S.transition(ready,'active',gate),/gate/));
 const active=S.transition(ready,'active',{managerApproved:true,testsPassed:true,backupVerified:true});ok(()=>assert.equal(active.status,'active'));
 ok(()=>assert.throws(()=>S.transition(active,'draft'),/transition/));
 ok(()=>assert.throws(()=>S.transition(active,'archived',{managerApproved:true}),/transition/));
 ok(()=>assert.throws(()=>S.transition(active,'paused'),/gate/));
 const paused=S.transition(active,'paused',{managerApproved:true});ok(()=>assert.equal(paused.status,'paused'));
 ok(()=>assert.throws(()=>S.transition(paused,'closed'),/gate/));
 const closed=S.transition(paused,'closed',{managerApproved:true});ok(()=>assert.equal(closed.status,'closed'));
 ok(()=>assert.throws(()=>S.transition(closed,'archived',{managerApproved:true}),/gate/));
 const archived=S.transition(closed,'archived',{managerApproved:true,backupVerified:true});ok(()=>assert.equal(archived.status,'archived'));
 ok(()=>assert.equal(draft.status,'draft'));
 ok(()=>assert.notEqual(ready.teams[0],draft.teams[0]));
}
for(const mutate of [
 x=>x.teams.push({...x.teams[0]}),
 x=>x.teams[1].playerIds=['p0'],
 x=>x.teams[0].captainId='other',
 x=>x.teams[0].playerIds=[null],
 x=>x.initialBudget=-1,
 x=>x.initialPoints=1.5,
 x=>x.title='',
 x=>x.id='bad/id',
 x=>x.status='unknown',
 x=>x.teams=[],
]){const x=make();mutate(x);ok(()=>assert.throws(()=>S.validate(x)))}
for(let n=2;n<=20;n++){const x=make(n);ok(()=>assert.equal(S.validate(x),true))}
const malformed=make();malformed.teams[0].captainId=123;assert.throws(()=>S.validate(malformed),/Invalid captain/);checks++;
console.log('PASS isolated season draft lifecycle, role gates, roster uniqueness, and variable team counts:',checks,'assertions');