/* Deterministic isolated match-report workflow. Server must enforce actor authorization separately. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LeagueReportWorkflow=api})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
const allowed={draft:['submitted'],submitted:['approved','rejected','changes-requested'], 'changes-requested':['submitted'],approved:[],rejected:[]};
function ensure(v,msg){if(!v)throw Error(msg)}
function validate(report,match){
 ensure(report&&match&&report.matchId===match.id,'Invalid match reference');
 ensure(Number.isSafeInteger(report.homeScore)&&report.homeScore>=0&&Number.isSafeInteger(report.awayScore)&&report.awayScore>=0,'Invalid score');
 ensure(Array.isArray(report.goals)&&Array.isArray(report.cards),'Invalid events');
 const sides={home:new Set(match.homePlayerIds||[]),away:new Set(match.awayPlayerIds||[])};
 const participants=new Set([...sides.home,...sides.away]);
 let home=0,away=0;
 for(const g of report.goals){
  ensure(g&&['home','away'].includes(g.team),'Invalid goal team');
  const expectedSide=g.ownGoal===true?(g.team==='home'?'away':'home'):g.team;
  ensure(g.scorerId==null||sides[expectedSide].has(g.scorerId),'Invalid scorer');
  if(g.team==='home')home++;else away++;
 }
 ensure((report.goals.length===0&&report.homeScore+report.awayScore===0)||home===report.homeScore&&away===report.awayScore,'Goal total mismatch; supply unknown goals explicitly');
 for(const card of report.cards)ensure(card&&participants.has(card.playerId)&&['yellow','red'].includes(card.type),'Invalid card');
 return true;
}
function advance(report,next,{actorRole,assignedRefereeId,actorId,managerVerified=false,reason}={}){
 ensure(report&&allowed[report.status]?.includes(next),'Invalid transition');
 if(next==='submitted')ensure(actorRole==='referee'&&actorId===assignedRefereeId,'Referee authorization required');
 else ensure(actorRole==='manager'&&managerVerified===true,'Verified manager required');
 if(['rejected','changes-requested'].includes(next))ensure(typeof reason==='string'&&reason.trim().length>0,'Reason required');
 return {...report,status:next,revision:(report.revision||0)+1,decisionReason:reason||null};
}
function applyApproved(match,report,expectedRevision){
 ensure(report.status==='approved','Unapproved report');
 ensure(match.id===report.matchId&&(!report.seasonId||report.seasonId===match.seasonId),'Invalid match');
 ensure(match.status==='pending_review'||match.status==='in_progress'||match.status==='scheduled'||(match.appliedReportId===report.id&&match.appliedReportRevision===report.revision),'Invalid match status');
 if(match.appliedReportId===report.id&&match.appliedReportRevision===report.revision)return {...match};
 ensure(match.revision===expectedRevision,'Revision conflict');
 validate(report,match);
 return {...match,status:'played',official:true,homeScore:report.homeScore,awayScore:report.awayScore,appliedReportId:report.id,appliedReportRevision:report.revision,revision:match.revision+1};
}
return Object.freeze({validate,advance,applyApproved});
});