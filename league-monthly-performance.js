/* Isolated analytical draft. Never changes official points, budgets, contracts, player price, or awards. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LeagueMonthlyPerformance=api})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
const DRAFT=Object.freeze({version:'monthly-v1-draft',status:'draft',calendar:'persian',zone:'Asia/Tehran',minPlayerGames:2,minTeamGames:2,minRefereeGames:2,minMinutes:0,activationStart:null,valuationCapMillion:6,valuationGames:3,valuationRaise:80,valuationLower:40,maxTierStep:1,disciplineYellow:4,disciplineRed:12,disciplineCap:20,roles:Object.freeze({forward:{goals:.45,assists:.30,bestPlayer:.25},midfielder:{goals:.30,assists:.45,bestPlayer:.25},defender:{goals:.10,assists:.15,bestDefender:.50,bestPlayer:.25},goalkeeper:{bestGoalkeeper:.75,bestPlayer:.25}}),targets:Object.freeze({goals:1,assists:1,bestPlayer:1,bestDefender:1,bestGoalkeeper:1}),refereePenalty:10,teamWeights:Object.freeze({result:.75,goalBalance:.25}),matchWeights:Object.freeze({goals:.6,closeness:.4})});
const arr=x=>Array.isArray(x)?x:[],valid=x=>Number.isSafeInteger(x)&&x>=0,id=x=>typeof x==='string'&&x.length>0&&x.length<=180,cap=(x,lo=0,hi=100)=>Math.max(lo,Math.min(hi,x)),round=x=>Math.round(x*100)/100;
function isoDate(v){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return null;const t=new Date(v+'T12:00:00Z');return Number.isFinite(t.getTime())&&t.toISOString().slice(0,10)===v?t:null}
function monthKey(date,calendar='persian'){const d=isoDate(date);if(!d)return null;const p=new Intl.DateTimeFormat('en-US-u-nu-latn',{timeZone:'Asia/Tehran',calendar,year:'numeric',month:'2-digit'}).formatToParts(d);return [p.find(x=>x.type==='year').value,p.find(x=>x.type==='month').value.padStart(2,'0')].join('-')}
function latest(rows,key){const map=new Map(),conflicts=new Set();for(const r of arr(rows)){if(!r||!id(r[key])||!valid(r.revision))continue;const prev=map.get(r[key]);if(!prev||r.revision>prev.revision){map.set(r[key],r);conflicts.delete(r[key])}else if(r.revision===prev.revision&&JSON.stringify(r)!==JSON.stringify(prev))conflicts.add(r[key]);}return [...map.values()].filter(r=>!conflicts.has(r[key]))}
function validate(policy){if(!policy||policy.status!=='draft'||!id(policy.version)||!['persian','gregory'].includes(policy.calendar)||policy.zone!=='Asia/Tehran'||!valid(policy.minPlayerGames)||policy.minPlayerGames<2||!valid(policy.minRefereeGames)||policy.minRefereeGames<2||!valid(policy.minTeamGames)||policy.minTeamGames<2||!valid(policy.minMinutes)||policy.valuationCapMillion!==6||policy.maxTierStep!==1||policy.valuationGames!==3||!Number.isFinite(policy.valuationRaise)||!Number.isFinite(policy.valuationLower)||policy.valuationRaise<=policy.valuationLower||policy.valuationRaise>100||policy.valuationLower<0||!Number.isFinite(policy.disciplineYellow)||policy.disciplineYellow<0||!Number.isFinite(policy.disciplineRed)||policy.disciplineRed<0||!Number.isFinite(policy.disciplineCap)||policy.disciplineCap<0||policy.disciplineCap>30||!Number.isFinite(policy.refereePenalty)||policy.refereePenalty<0||policy.refereePenalty>100)throw Error('invalid draft policy');const groups=[policy.teamWeights,policy.matchWeights,...Object.values(policy.roles||{})];if(!['forward','midfielder','defender','goalkeeper'].every(x=>policy.roles?.[x])||groups.some(g=>!g||Object.values(g).some(w=>!Number.isFinite(w)||w<0)||Math.abs(Object.values(g).reduce((a,b)=>a+b,0)-1)>1e-8))throw Error('invalid weights');for(const g of Object.values(policy.roles))for(const k of Object.keys(g))if(!Number.isFinite(policy.targets?.[k])||policy.targets[k]<=0)throw Error('invalid metric target');return policy}
function compare(a,b){return b.score-a.score||(a.id<b.id?-1:a.id>b.id?1:0)}
function rankings(rows){const sorted=rows.filter(x=>x.eligible&&Number.isFinite(x.score)).sort(compare);return sorted.map((x,i)=>({...x,rank:i&&sorted[i-1].score===x.score?sorted.slice(0,i).findIndex(y=>y.score===x.score)+1:i+1}))}
function valuation(score,previous,reviewGames,policy){const prior=previous?.tier??null;
 if(prior===null)return {marketValueMillion:null,valuationStatus:'approved-baseline-required',valuationReview:null};
 if(score===null||reviewGames.length<policy.valuationGames)return {marketValueMillion:prior,valuationStatus:'preserved-insufficient-new-evidence',valuationReview:null};
 const g=reviewGames.slice(0,policy.valuationGames),average=round(g.reduce((a,x)=>a+x.score,0)/g.length);
 const tier=cap(prior+(average>=policy.valuationRaise?1:average<policy.valuationLower?-1:0),1,6);
 return {marketValueMillion:tier,valuationStatus:tier===prior?'provisional-stable':'provisional-bounded-change',valuationReview:{average,baselineTier:prior,consumedFixtureIds:g.map(x=>x.fixtureId)}};
}
function analyze({season,month,fixtures,findings,previousValues=[]},policy=DRAFT){
 validate(policy);if(!season||season.status!=='active'||season.current!==true||!id(season.id))return {status:'unavailable',reason:'season-not-active',policyVersion:policy.version,month};
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)||!isoDate(policy.activationStart))return {status:'unavailable',reason:'policy-start-date-required',policyVersion:policy.version,month};
 const current=latest(arr(fixtures).filter(m=>m?.seasonId===season.id),'fixtureId');
 // A latest cancelled/draft revision suppresses any previously approved record.
 const official=current.filter(m=>m.official===true&&m.status==='approved'&&isoDate(m.date)&&m.date>=policy.activationStart&&monthKey(m.date,policy.calendar)===month&&id(m.homeTeamId)&&id(m.awayTeamId)&&m.homeTeamId!==m.awayTeamId&&valid(m.homeScore)&&valid(m.awayScore));
 const revisions=official.map(m=>({fixtureId:m.fixtureId,revision:m.revision})).sort((a,b)=>a.fixtureId.localeCompare(b.fixtureId));
 const playerMap=new Map(),teamMap=new Map(),refMap=new Map(),matchRows=[],incompleteTeams=new Set();
 const safeFinding=latest(arr(findings).filter(f=>f?.seasonId===season.id),'findingId').filter(f=>f.managerUpheld===true&&f.faultConfirmed===true&&f.status==='approved'&&id(f.fixtureId)&&id(f.refereeId));
 for(const m of official){
  for(const [teamId,gf,ga] of [[m.homeTeamId,m.homeScore,m.awayScore],[m.awayTeamId,m.awayScore,m.homeScore]]){const t=teamMap.get(teamId)||{id:teamId,games:0,result:0,goalBalance:0};t.games++;t.result+=(gf>ga?1:gf===ga?.5:0);t.goalBalance+=cap((gf-ga+3)/6,0,1);teamMap.set(teamId,t)}
  const goalScore=cap((m.homeScore+m.awayScore)/6,0,1),close=1-cap(Math.abs(m.homeScore-m.awayScore)/4,0,1);matchRows.push({id:m.fixtureId,eligible:true,score:round(100*(policy.matchWeights.goals*goalScore+policy.matchWeights.closeness*close)),components:{totalGoals:m.homeScore+m.awayScore,margin:Math.abs(m.homeScore-m.awayScore)}});
  if(id(m.refereeId)&&m.assignmentVerified===true){const r=refMap.get(m.refereeId)||{id:m.refereeId,games:0,coverage:true,findings:0};r.games++;r.coverage=r.coverage&&m.findingCoverage===true;
   // At most one verified upheld incident per assigned match. Multiple appeals cannot multiply penalties.
   r.findings+=new Set(safeFinding.filter(f=>f.fixtureId===m.fixtureId&&f.refereeId===m.refereeId).map(f=>id(f.incidentId)?f.incidentId:'unidentified-incident:'+m.fixtureId)).size;refMap.set(r.id,r);}
  if(m.participantCoverage!==true){incompleteTeams.add(m.homeTeamId);incompleteTeams.add(m.awayTeamId)}
  const verified=arr(m.participants).filter(p=>p?.verifiedAppearance===true&&id(p.playerId)&&[m.homeTeamId,m.awayTeamId].includes(p.teamId)&&Object.hasOwn(policy.roles,p.role));
  const distinct=new Set();for(const p of verified){if(distinct.has(p.playerId))continue;distinct.add(p.playerId);const r=playerMap.get(p.playerId)||{id:p.playerId,games:0,roles:new Set(),teams:new Set(),minutes:0,missingMinutes:false,totals:{},unknown:new Set(),reviewGames:[],yellow:0,red:0,disciplineUnknown:false};r.games++;r.roles.add(p.role);r.teams.add(p.teamId);if(valid(p.minutes)&&p.minutes>0)r.minutes+=p.minutes;else r.missingMinutes=true;
   // Card inputs are explicit canonical totals: ordinary yellows exclude any second-yellow dismissal pair;
   // red counts each dismissal once, including a second-yellow red. No inference from absence.
   if(p.discipline?.coverage===true&&valid(p.discipline.ordinaryYellows)&&valid(p.discipline.dismissals)){r.yellow+=p.discipline.ordinaryYellows;r.red+=p.discipline.dismissals}else r.disciplineUnknown=true;
   const roleWeights=policy.roles[p.role];for(const k of Object.keys(roleWeights)){const val=p.metrics?.[k];if(p.coverage?.[k]===true&&valid(val))r.totals[k]=(r.totals[k]||0)+val;else r.unknown.add(k)}
   if(Object.keys(roleWeights).every(k=>p.coverage?.[k]===true&&valid(p.metrics?.[k]))&&p.discipline?.coverage===true&&valid(p.discipline.ordinaryYellows)&&valid(p.discipline.dismissals)){
     const q=100*Object.keys(roleWeights).reduce((a,k)=>a+roleWeights[k]*cap(p.metrics[k]/policy.targets[k],0,1),0)-Math.min(policy.disciplineCap,p.discipline.ordinaryYellows*policy.disciplineYellow+p.discipline.dismissals*policy.disciplineRed);
     r.reviewGames.push({fixtureId:m.fixtureId,date:m.date,score:round(cap(q))})}playerMap.set(p.playerId,r)}
 }
 const players=[...playerMap.values()].map(p=>{
 const role=p.roles.size===1?[...p.roles][0]:null,weights=role?policy.roles[role]:null,minutes=p.missingMinutes?null:p.minutes;
 const missing=weights?Object.keys(weights).filter(k=>p.unknown.has(k)):[],reason=!role?'role-not-consistent':p.games<policy.minPlayerGames?'insufficient-games':policy.minMinutes>0&&(minutes===null||minutes<policy.minMinutes)?'insufficient-minutes':[...p.teams].some(t=>incompleteTeams.has(t))?'incomplete-participation':missing.length?'incomplete-metrics':p.disciplineUnknown?'incomplete-discipline':null;
 const components=weights?Object.keys(weights).map(k=>({key:k,weight:weights[k],total:missing.includes(k)?null:p.totals[k]??null,perGame:missing.includes(k)?null:round((p.totals[k]||0)/p.games),normalized:missing.includes(k)?null:round(cap((p.totals[k]||0)/p.games/policy.targets[k],0,1))})):[],penalty=p.disciplineUnknown?null:round(Math.min(policy.disciplineCap,(p.yellow*policy.disciplineYellow+p.red*policy.disciplineRed)/p.games)),score=reason?null:round(cap(100*components.reduce((s,c)=>s+c.weight*c.normalized,0)-penalty));
 const old=arr(previousValues).filter(x=>x?.seasonId===season.id&&x.playerId===p.id&&x.approved===true&&x.month<=month&&valid(x.tier)&&x.tier>=1&&x.tier<=6).sort((a,b)=>b.month.localeCompare(a.month))[0],used=new Set(arr(old?.consumedFixtureIds)),newGames=p.reviewGames.filter(g=>!used.has(g.fixtureId)).sort((a,b)=>a.date.localeCompare(b.date)||a.fixtureId.localeCompare(b.fixtureId)),price=valuation(score,old,newGames,policy);
 return {id:p.id,playerId:p.id,role,games:p.games,minutes,normalization:'verified-games',eligible:!reason,reason,score,components,discipline:{ordinaryYellows:p.disciplineUnknown?null:p.yellow,dismissals:p.disciplineUnknown?null:p.red,penalty},...price,policyVersion:policy.version,month,seasonId:season.id};
 });
 const teams=[...teamMap.values()].map(t=>({...t,eligible:t.games>=policy.minTeamGames,score:t.games<policy.minTeamGames?null:round(100*(policy.teamWeights.result*t.result/t.games+policy.teamWeights.goalBalance*t.goalBalance/t.games))}));
 const referees=[...refMap.values()].map(r=>({id:r.id,games:r.games,eligible:r.games>=policy.minRefereeGames&&r.coverage,score:r.games<policy.minRefereeGames||!r.coverage?null:round(cap(100-policy.refereePenalty*r.findings)),reason:!r.coverage?'incomplete-findings':r.games<policy.minRefereeGames?'insufficient-games':null}));
 // Referee public aggregate never includes private finding details or raw appeal text.
 return {status:'draft',seasonId:season.id,month,policyVersion:policy.version,sourceRevisions:revisions,players:rankings(players),playerDetails:players,teams:rankings(teams),referees:rankings(referees),matches:rankings(matchRows),excludedCount:current.length-official.length};
}
function selfView(result,playerId){if(!result||result.status!=='draft'||!id(playerId))return null;const p=arr(result.playerDetails).find(x=>x.playerId===playerId);if(!p)return null;return {role:p.role,score:p.score,components:p.components,marketValueMillion:p.marketValueMillion,eligible:p.eligible,reason:p.reason,games:p.games,minutes:p.minutes,discipline:p.discipline,valuationStatus:p.valuationStatus,policyVersion:p.policyVersion,month:p.month,seasonId:p.seasonId,policyApproved:false}}
function recommendReferee({fixture,candidates,assignments=[]}){
 if(!fixture||fixture.assignedRefereeId||!id(fixture.id)||!isoDate(fixture.day)||!valid(fixture.slot)||!id(fixture.homeTeamId)||!id(fixture.awayTeamId)||fixture.homeTeamId===fixture.awayTeamId)return {recommended:null,reason:'invalid-or-already-assigned',rows:[]};
 const seen=new Set(),rows=[];
 for(const c of arr(candidates)){
  if(!id(c?.id)||seen.has(c.id)||c.eligible!==true||c.available!==true||!Array.isArray(c.teamIds)||c.teamIds.some(t=>[fixture.homeTeamId,fixture.awayTeamId].includes(t))||!valid(c.assignmentCount)||arr(assignments).some(a=>a.refereeId===c.id&&a.day===fixture.day&&a.slot===fixture.slot))continue;
  seen.add(c.id);const approved=c.scoreApproved===true&&typeof c.score==='number'&&Number.isFinite(c.score)&&c.score>=0&&c.score<=100,weight=approved?cap(c.score/100,.35,1):.5;
  rows.push({id:c.id,assignmentCount:c.assignmentCount,grade:approved?c.score:null,priority:round(weight*100),load:round((c.assignmentCount+1)/weight),development:c.assignmentCount===0});
 }
 rows.sort((a,b)=>Number(b.development)-Number(a.development)||a.load-b.load||a.id.localeCompare(b.id));
 return {recommended:rows[0]?.id||null,reason:rows.length?'weighted-relative-load-development':'no-eligible-referee',rows};
}
function overrideReferee(recommendation,candidateId,{verifiedManager=false,reason}={}){if(!verifiedManager||typeof reason!=='string'||reason.trim().length<5||!recommendation.rows.some(r=>r.id===candidateId))throw Error('manager reason and eligible candidate required');return {recommended:candidateId,reason:reason.trim(),override:true}}
return Object.freeze({DRAFT,monthKey,analyze,validate,selfView,recommendReferee,overrideReferee});
});
