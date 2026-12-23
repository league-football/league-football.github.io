const assert=require('node:assert/strict'),S=require('../league-season-schedule.js');
let cases=0;
function check(v){cases++;assert.ok(v)}
const teams=n=>Array.from({length:n},(_,i)=>'team-'+(i+1)),slots=(days=5)=>Array.from({length:days},(_,i)=>[2,3,4,5].map(slot=>({date:'2027-01-0'+(i+2),slot}))).flat();
function verify(t,p,existing=[],excluded=[]){const all=existing.slice();for(const m of p.matches){check(S.validateAddition({teams:t,existing:all,match:m,excludedDates:excluded}));all.push(m)}check(p.matches.every(m=>m.home!==m.away));check(new Set(p.matches.map(m=>m.date+'/'+m.slot)).size===p.matches.length);return all}
for(const n of [5,6])for(let seed=0;seed<1000;seed++){
 const t=teams(n),s=slots(5),a=S.plan({teams:t,slots:s,seed,maxMeetings:1}),b=S.plan({teams:t,slots:s,seed,maxMeetings:1});verify(t,a);check(JSON.stringify(a)===JSON.stringify(b));check(a.matches.length===n*(n-1)/2);check(new Set(a.matches.map(m=>JSON.stringify([m.home,m.away].sort()))).size===a.matches.length);
 const one=S.plan({teams:t,slots:slots(1),seed});verify(t,one);check(one.matches.length<=4);
}
for(const n of [3,4,7])for(let seed=0;seed<100;seed++){const t=teams(n);verify(t,S.plan({teams:t,slots:slots(5),seed}));}
for(let seed=0;seed<100;seed++){
 const t=teams(6),date='2027-01-02',existing=[2,3,4].map((slot,i)=>({id:'m'+i,date,slot,home:t[0],away:t[i+1],type:'لیگ',status:'scheduled'}));
 const plan=S.plan({teams:t,existing,slots:slots(2),excludedDates:['2027-01-03'],seed});verify(t,plan,existing,['2027-01-03']);check(plan.matches.every(m=>m.home!==t[0]&&m.away!==t[0]));check(plan.unfilled.filter(x=>x.reason==='holiday').length===4);
 assert.throws(()=>S.validateAddition({teams:t,existing,match:{date,slot:5,home:t[0],away:t[4],status:'scheduled'}}),/سه بازی/);
 assert.throws(()=>S.validateAddition({teams:t,existing,match:{date,slot:4,home:t[3],away:t[4],status:'scheduled'}}),/از قبل/);
 assert.throws(()=>S.validateAddition({teams:t,existing,match:{date:'2027-01-03',slot:5,home:t[0],away:t[4],status:'scheduled'},excludedDates:['2027-01-03']}),/تعطیل/);
 check(S.validateAddition({teams:t,existing,match:{...existing[0]}}));
}
assert.throws(()=>S.plan({teams:['x','x'],slots:[],seed:1}));assert.throws(()=>S.plan({teams:teams(5),slots:[{date:'2027-02-30',slot:2}],seed:1}));assert.throws(()=>S.plan({teams:teams(5),slots:[...slots(1),slots(1)[0]],seed:1}));
for(const slot of [1,6,0,20]){assert.throws(()=>S.validateAddition({teams:teams(5),match:{date:'2027-01-02',slot,home:'team-1',away:'team-2',status:'scheduled'}}),/زنگ نامعتبر/);assert.throws(()=>S.plan({teams:teams(5),slots:[{date:'2027-01-02',slot}],seed:1}),/زنگ نامعتبر/)}
// M01: planning must honor the same permitted weekdays and periods as manual validation.
{
 const t=teams(5), all=slots(3), permittedDay=new Date(all[0].date+'T12:00:00Z').getUTCDay();
 const result=S.plan({teams:t,slots:all,seed:'allowed-constraints',allowedSlots:[2,4],allowedWeekdays:[permittedDay]});
 check(result.matches.every(m=>[2,4].includes(m.slot)&&new Date(m.date+'T12:00:00Z').getUTCDay()===permittedDay));
 check(result.unfilled.some(x=>x.reason==='disallowed-slot'));
 check(result.unfilled.some(x=>x.reason==='disallowed-weekday'));
 for(const m of result.matches)check(S.validateAddition({teams:t,existing:result.matches.filter(x=>x!==m),match:m,allowedSlots:[2,4],allowedWeekdays:[permittedDay]}));
}
console.log('PASS M01 1000 seeds each for 5 and 6 teams; 300 alternate team-count scenarios; 100 existing-game/holiday scenarios; '+cases+' assertions');