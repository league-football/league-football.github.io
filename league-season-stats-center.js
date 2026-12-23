/* Shared season-aware view model for statistics and the assistant. Input must be an authorized server projection. */
(function(root,factory){const c=typeof module==='object'&&module.exports;const api=factory(c?require('./league-season-views.js'):root.LeagueSeasonViews,c?require('./league-player-stats.js'):root.LeaguePlayerStats,c?require('./league-team-profile.js'):root.LeagueTeamProfile,c?require('./league-weekly-awards.js'):root.LeagueWeeklyAwards);if(c)module.exports=api;else root.LeagueSeasonStatsCenter=api})(typeof globalThis==='object'?globalThis:this,function(V,P,T,A){
'use strict';
const arr=v=>Array.isArray(v)?v:[],id=v=>typeof v==='string'&&v.length>0&&v.length<=120,metric=v=>Number.isSafeInteger(v)&&v>=0?v:null,text=v=>typeof v==='string'?v.slice(0,120):null;
const budgetMetric=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=999999999.99&&Math.abs(v*100-Math.round(v*100))<0.0001?v:null;
const label=v=>v==null?'ثبت نشده':String(v).replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d]);
function criteria(season,competition){if(!season||!id(season.id))throw Error('Season unavailable');if(!['all','league','cup'].includes(competition))throw Error('Invalid competition');}
function snapshot(raw){
 if(!raw?.season||!id(raw.season.id)||raw.available!==true)throw Error('داده رسمی فصل در دسترس نیست');
 const season={id:raw.season.id,title:text(raw.season.title)||raw.season.id,status:text(raw.season.status),current:raw.season.current===true};
 const teams=arr(raw.teams).filter(t=>t&&id(t.id)&&t.seasonId===season.id).map(t=>({id:t.id,seasonId:season.id,name:text(t.name)||t.id,budget:budgetMetric(t.budget),budgetBasis:['current','final'].includes(t.budgetBasis)?t.budgetBasis:'unknown',initialPoints:metric(t.initialPoints),captainId:id(t.captainId)?t.captainId:null,initialBudget:metric(t.initialBudget)}));
 const teamIds=new Set(teams.map(t=>t.id));
 // A supplied official table must be complete, stable-ID scoped and well shaped.
 // Do not fall back to a differently calculated table when an explicit server
 // table was unavailable. Legacy synthetic callers without this field may use
 // the old calculation with the approved canonical tie keys.
 const officialProvided=Object.hasOwn(raw,'officialStandings');
 const table=arr(raw.officialStandings).filter(r=>r&&teamIds.has(r.teamId)&&Number.isSafeInteger(r.points)&&Number.isSafeInteger(r.rank)&&r.rank>=1&&r.rank<=teams.length).map(r=>({teamId:r.teamId,points:r.points,rank:r.rank}));
 const officialStandings=table.length===teams.length&&new Set(table.map(r=>r.teamId)).size===teams.length?table:[];
 const players=arr(raw.players).filter(p=>p&&p.public===true&&p.seasonId===season.id&&id(p.id)&&teamIds.has(p.teamId)&&text(p.name)).map(p=>({id:p.id,name:text(p.name),teamId:p.teamId,currentMember:p.currentMember!==false,seasonId:season.id,position:text(p.position)||null}));
 const playerIds=new Set(players.map(p=>p.id));
 const fixtures=V.fixtures(arr(raw.fixtures),season.id).filter(m=>teamIds.has(m.home)&&teamIds.has(m.away)&&m.home!==m.away).map(m=>({id:m.id,seasonId:season.id,revision:metric(m.revision)||0,competition:text(m.competition),date:text(m.date),slot:metric(m.slot),kickoffTime:text(m.kickoffTime),home:m.home,away:m.away,status:text(m.status),official:m.official===true,homeScore:metric(m.homeScore),awayScore:metric(m.awayScore),eventCoverage:m.eventCoverage===true,goalCoverage:m.goalCoverage===true,assistCoverage:m.assistCoverage===true,cardCoverage:m.cardCoverage===true,appearanceCoverage:m.appearanceCoverage===true,
   events:Array.isArray(m.events)?m.events.filter(e=>e&&playerIds.has(e.playerId)&&['goal','assist','yellow','red'].includes(e.type)&&(raw.cardsVisible===true||!['yellow','red'].includes(e.type))).map(e=>({id:id(e.id)?e.id:null,playerId:e.playerId,type:e.type,ownGoal:e.ownGoal===true,official:e.official!==false})):null,
   appearances:Array.isArray(m.appearances)?m.appearances.filter(a=>a&&playerIds.has(typeof a==='string'?a:a.playerId)).map(a=>typeof a==='string'?a:{playerId:a.playerId,teamId:teamIds.has(a.teamId)?a.teamId:null}):null}));
 const awards=arr(raw.awards).filter(a=>a?.seasonId===season.id&&a.status==='approved').map(a=>{const v=A.publicView(a);return v?{...v,lineup:v.lineup.filter(p=>playerIds.has(p.playerId)),bestPlayerId:playerIds.has(v.bestPlayerId)?v.bestPlayerId:null}:null}).filter(Boolean);
 const honors=V.honors(arr(raw.honors),season.id).filter(h=>teamIds.has(h.teamId)&&(!h.playerId||playerIds.has(h.playerId))).map(h=>({...h,approved:true}));
 let rules=Array.isArray(raw.rules)?raw.rules.filter(r=>typeof r==='string').map(r=>r.slice(0,500)):[];
 const pointsRule=raw.pointsRule&&['win','draw','loss'].every(k=>metric(raw.pointsRule[k])!==null)?{win:raw.pointsRule.win,draw:raw.pointsRule.draw,loss:raw.pointsRule.loss}:null;
 const cardVisible=raw.cardsVisible===true,completeFixtureHistory=raw.completeFixtureHistory===true;
 return {season,teams,officialProvided,officialStandings,players,fixtures,awards,honors,rules,pointsRule,tieBreakers:arr(raw.tieBreakers),cardVisible,completeFixtureHistory,awardPositions:arr(raw.awardPositions).filter(v=>typeof v==='string'),asOf:typeof raw.asOf==='string'?raw.asOf:null};
}
function analyse(data,competition='all'){
 criteria(data.season,competition);const seasonId=data.season.id,filter=competition==='all'?undefined:competition;
 const matches=V.fixtures(data.fixtures,seasonId,filter),official=matches.filter(V.official);
 // No invisible partial-history zeros: distinguish verified no matches from unknown coverage.
 const roster=data.players.filter(p=>p.currentMember!==false).map(p=>({seasonId,teamId:p.teamId,playerId:p.id,public:true}));
 const players=P.aggregate(official,seasonId,data.players.map(p=>p.id),{competition:filter,allowCards:data.cardVisible}).map(s=>({...s,...(!data.completeFixtureHistory?{appearances:null,wins:null,goals:null,assists:null,yellow:null,red:null}:{}),name:data.players.find(p=>p.id===s.playerId)?.name,teamId:data.players.find(p=>p.id===s.playerId)?.teamId,currentMember:data.players.find(p=>p.id===s.playerId)?.currentMember!==false}));
 const earned=data.pointsRule&&data.completeFixtureHistory?V.standings(data.fixtures,seasonId,data.teams.map(t=>t.id),data.pointsRule):[];
 const keys={goalDifference:r=>r.goalsFor-r.goalsAgainst,goalsDifference:r=>r.goalsFor-r.goalsAgainst,goalsFor:r=>r.goalsFor,wins:r=>r.won},validTie=data.tieBreakers.length>0&&data.tieBreakers.every(k=>Object.hasOwn(keys,k))&&data.teams.every(t=>t.initialPoints!==null);const tie=(a,b)=>{if(b.points!==a.points)return b.points-a.points;for(const k of data.tieBreakers){const delta=keys[k](b)-keys[k](a);if(delta)return delta}return 0};
 const fullTable=data.completeFixtureHistory&&data.officialProvided?data.officialStandings:!data.officialProvided&&validTie&&earned.length?earned.map(r=>({...r,points:r.points+data.teams.find(t=>t.id===r.teamId).initialPoints})).sort(tie):[];
 // Respect the exact server dense rank, including approved point adjustments.
 // The older local fallback only exists for raw fixtures predating this field.
 if(!data.officialProvided)fullTable.forEach((r,i)=>r.rank=i?(tie(fullTable[i-1],r)===0?fullTable[i-1].rank:fullTable[i-1].rank+1):1);
 const teamRows=data.teams.map(t=>{const played=official.filter(m=>m.home===t.id||m.away===t.id),own=played.map(m=>({gf:m.home===t.id?m.homeScore:m.awayScore,ga:m.home===t.id?m.awayScore:m.homeScore}));const n=()=>data.completeFixtureHistory;const pure={played:n()?played.length:null,won:n()?own.filter(m=>m.gf>m.ga).length:null,drawn:n()?own.filter(m=>m.gf===m.ga).length:null,lost:n()?own.filter(m=>m.gf<m.ga).length:null,goalsFor:n()?own.reduce((a,m)=>a+m.gf,0):null,goalsAgainst:n()?own.reduce((a,m)=>a+m.ga,0):null};return {id:t.id,name:t.name,...pure,points:competition==='league'&&n()&&data.pointsRule?earned.find(x=>x.teamId===t.id)?.points??null:null,form:V.recent(matches,seasonId,t.id,filter),profile:T.project(t,seasonId,matches,fullTable,roster,data.honors)}});
 return {season:data.season,competition,matches,players,teams:teamRows,awards:data.awards,completeFixtureHistory:data.completeFixtureHistory,officialCount:official.length};
}
function compare(project,type,ids){if(!Array.isArray(ids)||new Set(ids).size<2||new Set(ids).size!==ids.length)throw Error('حداقل دو گزینه متفاوت انتخاب کنید');const key=type==='team'?'id':type==='player'?'playerId':null;if(!key)throw Error('نوع مقایسه نامعتبر');const rows=type==='team'?project.teams:project.players;return ids.map(i=>{const row=rows.find(x=>x[key]===i);if(!row)throw Error('گزینه در فصل انتخابی یا دسترسی فعلی وجود ندارد');return row});}
function contractStatus(own,viewerId,targetId){if(!id(viewerId)||targetId!==viewerId||own?.ownerId!==viewerId||own.authorized!==true)return null;return {status:text(own.status),endDate:text(own.endDate),teamName:text(own.teamName)};}
return Object.freeze({snapshot,analyse,compare,label,contractStatus});
});
