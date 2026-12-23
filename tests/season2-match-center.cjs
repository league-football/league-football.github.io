const assert=require('node:assert/strict');
const C=require('../league-match-center.js'), R=require('../league-referee-assignments.js'), W=require('../league-report-workflow.js'), K=require('../league-knockout.js');
const base={id:'M/1',seasonId:'فصل دو',home:'A',away:'B',status:'scheduled',revision:1,homeScore:0,awayScore:0,privateReport:{body:'SECRET'},appeal:{private:'SECRET'}};
assert.deepEqual(C.route(C.href(base.seasonId,base.id)),{seasonId:base.seasonId,id:base.id});
assert.equal(C.route('#match/%ZZ/q'),null);
for(const status of ['scheduled','cancelled','postponed','pending_review']) {
 const d=C.detail([{...base,status}],base.seasonId,base.id);assert.equal(d.score,null);assert.equal(JSON.stringify(d).includes('SECRET'),false);
}
assert.equal(C.detail([{...base,status:'in_progress',liveHomeScore:1,liveAwayScore:2}],base.seasonId,base.id).score.kind,'live');
const final={...base,status:'played',official:true,homeScore:2,awayScore:1,revision:2,publicDetails:{approved:true,goals:[{team:'home',scorerLabel:'علی',private:'SECRET'}],lineups:[{team:'away',players:['Test'],private:'SECRET'}],summary:'official summary',private:'SECRET'}};
const d=C.detail([base,final],base.seasonId,base.id);assert.equal(d.score.kind,'official');assert.equal(d.officialGoals[0].scorerLabel,'علی');assert.equal(JSON.stringify(d).includes('SECRET'),false);assert.equal(C.detail([base], 'other',base.id),null);
assert.throws(()=>C.detail([base,{...base,status:'cancelled'}],base.seasonId,base.id),/تعارض/);
const ref={id:'r',seasonId:'s',active:true,approved:true,teamIds:['C']}, m={id:'m',seasonId:'s',date:'2026-12-27',slot:2,home:'A',away:'B',status:'scheduled'}, own={...m,id:'own',home:'C',away:'D'};
assert.equal(R.eligible(ref,m,[own]),false);assert.equal(R.eligible(ref,m,[{...own,status:'cancelled'}]),true);assert.equal(R.suggest([m,own],[ref])[0].reason,'no-eligible-referee');
let match={id:'1',homePlayerIds:['h'],awayPlayerIds:['a']}, rep={matchId:'1',homeScore:1,awayScore:0,goals:[{team:'home',scorerId:'a'}],cards:[]};
assert.throws(()=>W.validate(rep,match),/scorer/);assert.equal(W.validate({...rep,goals:[{team:'home',scorerId:'a',ownGoal:true}]},match),true);
assert.throws(()=>W.validate({...rep,goals:[]},match),/mismatch/);assert.equal(W.validate({...rep,goals:[{team:'home',scorerId:null}]},match),true);
const tie={home:'A',away:'B',legs:2,penaltyPolicy:'allowed'}, l1={id:'1',home:'A',away:'B',status:'played',official:true,homeScore:2,awayScore:1},l2={id:'2',home:'B',away:'A',status:'played',official:true,homeScore:1,awayScore:0,penalties:{home:3,away:4}};
assert.equal(K.resolveTie(tie,[l1,l2]),'A');assert.equal(K.resolveTie({...tie,penaltyPolicy:'not-allowed'},[l1,l2]),null);assert.equal(K.resolveTie(tie,[l1,{...l2,status:'cancelled'}]),null);
assert.equal(K.resolveTie(tie,[l1,{...l2,homeScore:3}]),'B');
console.log('PASS match detail privacy, live/official, independent referee conflicts, scoring validation, two-leg cup');
