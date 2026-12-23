const assert=require('node:assert/strict');
const Draft=require('../league-season-draft.js'),Ref=require('../league-referee-assignments.js'),Bulk=require('../league-bulk-fixtures.js'),Match=require('../league-match-lifecycle.js'),Views=require('../league-season-views.js'),Stats=require('../league-player-stats.js'),Team=require('../league-team-profile.js'),Awards=require('../league-weekly-awards.js');
for(const n of [5,6]){
 const teams=Array.from({length:n},(_,i)=>({id:'t'+i,name:'Team '+i,seasonId:'s2',playerIds:['p'+i],captainId:'p'+i}));
 const season={id:'s2',title:'Synthetic season',status:'draft',teams,initialPoints:0,initialBudget:10};
 const ready=Draft.transition(season,'ready');
 assert.throws(()=>Draft.transition(ready,'active'),/gate/);
 const active=Draft.transition(ready,'active',{managerApproved:true,testsPassed:true,backupVerified:true});
 assert.equal(active.teams.length,n);
 const fixtures=[{id:'m1',seasonId:'s2',competition:'league',date:'2026-12-25',slot:1,home:'t0',away:'t1',status:'scheduled',revision:0,homeScore:2,awayScore:1},
 {id:'m2',seasonId:'s2',date:'2026-12-25',slot:2,home:'t2',away:'t3',status:'scheduled',revision:0}];
 const refs=[{id:'r1',seasonId:'s2',approved:true,active:true,teamIds:[]},{id:'r2',seasonId:'s2',approved:true,active:true,teamIds:['t0']}];
 const assignment=Ref.suggest(fixtures,refs);assert.equal(assignment.length,2);
 const changed=Bulk.apply(fixtures,{seasonId:'s2',from:'2026-12-25',to:'2026-12-25',action:'postponed',reason:'School closed'},{verifiedManager:true,expectedRevisions:{m1:0,m2:0}});
 assert.equal(changed.affected.length,2);assert.equal(fixtures[0].status,'scheduled');
 let m=Match.change(fixtures[0],'in_progress',{assignedReferee:true,expectedRevision:0});
 m=Match.change(m,'pending_review',{assignedReferee:true,expectedRevision:1});
 m=Match.change(m,'approved',{verifiedManager:true,expectedRevision:2});
 const table=Views.standings([m],'s2',teams.map(t=>t.id));assert.equal(table.find(t=>t.teamId==='t0').points,3);
 const stat=Stats.aggregate([{...m,appearances:['p0','p1'],events:[{type:'goal',playerId:'p0'}]}],'s2',['p0']);
 assert.equal(stat[0].goals,1);
 const profile=Team.project(teams[0],'s2',[m],table,[{seasonId:'s2',teamId:'t0',playerId:'p0',public:true}]);
 assert.equal(profile.played,1);
 const award={seasonId:'s2',week:1,status:'draft',revision:0,lineup:[{playerId:'p0',position:'FW'}],bestPlayerId:'p0'};
 assert.equal(Awards.publicView(award),null);
 assert.equal(Awards.publicView(Awards.approve(award,['p0'],{verifiedManager:true,expectedRevision:0})).bestPlayerId,'p0');
}
console.log('PASS synthetic 5/6-team multi-module lifecycle without production data');
