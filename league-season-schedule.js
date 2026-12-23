/* M01: deterministic, constrained scheduling. No I/O or production writes. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LeagueSchedule=api})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
const CAP=3;
function validDate(v){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const d=new Date(v+'T12:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v}
const present=m=>m&&m.status!=='cancelled'&&m.status!=='postponed';
const pairKey=(a,b)=>JSON.stringify([a,b].sort());
const cellKey=(date,slot)=>JSON.stringify([date,Number(slot)]);
const countKey=(date,team)=>JSON.stringify([date,team]);
const inc=(m,k)=>m.set(k,(m.get(k)||0)+1);
function seeded(seed){let n=2166136261;for(const c of String(seed)){n=Math.imul(n^c.charCodeAt(0),16777619)>>>0}return ()=>{n=(n+0x6D2B79F5)>>>0;let t=n;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296}}
function checkTeams(teams){if(!Array.isArray(teams)||teams.length<2||teams.length>64||teams.some(t=>typeof t!=='string'||!t.trim())||new Set(teams).size!==teams.length)throw Error('فهرست تیم‌ها معتبر نیست.')}
function checkSlot(x){if(!x||!validDate(x.date)||!Number.isInteger(Number(x.slot))||Number(x.slot)<2||Number(x.slot)>5)throw Error('تاریخ یا زنگ نامعتبر است.')}
function inspect(teams,existing){checkTeams(teams);if(!Array.isArray(existing))throw Error('برنامه موجود نامعتبر است.');const daily=new Map(),totals=new Map(),pairs=new Map(),cells=new Set(),last=new Map();
 for(const m of existing){checkSlot(m);cells.add(cellKey(m.date,m.slot));if(!present(m))continue;for(const t of [m.home,m.away]){if(!teams.includes(t))continue;inc(daily,countKey(m.date,t));inc(totals,t);const k=countKey(m.date,t);last.set(k,Math.max(last.get(k)||0,Number(m.slot)))}if(teams.includes(m.home)&&teams.includes(m.away)&&m.home!==m.away&&m.type==='لیگ')inc(pairs,pairKey(m.home,m.away))}
 return {daily,totals,pairs,cells,last}
}
function validateAddition({teams,existing=[],match,excludedDates=[],allowedSlots=null,allowedWeekdays=null}){
 checkTeams(teams);checkSlot(match);
 if(!teams.includes(match.home)||!teams.includes(match.away)||match.home===match.away)throw Error('تیم‌های مسابقه معتبر نیستند.');
 const other=existing.filter(m=>!match.id||m.id!==match.id),s=inspect(teams,other);
 if(s.cells.has(cellKey(match.date,match.slot)))throw Error('این زنگ در آن تاریخ از قبل مسابقه دارد.');
 if(!present(match))return true;
 if(excludedDates.includes(match.date))throw Error('این روز تعطیل است.');
 if(allowedSlots&&!allowedSlots.includes(Number(match.slot)))throw Error('زنگ مجاز نیست.');
 if(allowedWeekdays&&!allowedWeekdays.includes(new Date(match.date+'T12:00:00Z').getUTCDay()))throw Error('روز مجاز نیست.');
 if([match.home,match.away].some(t=>(s.daily.get(countKey(match.date,t))||0)>=CAP))throw Error('سقف سه بازی هر تیم در روز رعایت نشده است.');
 return true
}
function plan({teams,slots,existing=[],excludedDates=[],allowedSlots=null,allowedWeekdays=null,seed,maxMeetings=null}){
 checkTeams(teams);if(seed===undefined||seed===null||String(seed)==='')throw Error('شناسه قرعه لازم است.');if(!Array.isArray(slots))throw Error('زنگ‌ها معتبر نیستند.');if(maxMeetings!==null&&(!Number.isInteger(maxMeetings)||maxMeetings<1||maxMeetings>20))throw Error('تعداد رویارویی نامعتبر است.');
 const rng=seeded(seed),s=inspect(teams,existing),options=[],seen=new Set(),matches=[],unfilled=[];
 for(let i=0;i<teams.length;i++)for(let j=i+1;j<teams.length;j++)options.push([teams[i],teams[j]]);
 for(const slot of slots.slice().sort((a,b)=>a.date.localeCompare(b.date)||Number(a.slot)-Number(b.slot))){
  checkSlot(slot);const date=slot.date,k=cellKey(date,slot.slot);
  if(seen.has(k))throw Error('زنگ تکراری است.');seen.add(k);
  if(excludedDates.includes(date)||s.cells.has(k)){unfilled.push({date,slot:Number(slot.slot),reason:excludedDates.includes(date)?'holiday':'occupied'});continue}
  if(allowedSlots&&!allowedSlots.includes(Number(slot.slot))){unfilled.push({date,slot:Number(slot.slot),reason:'disallowed-slot'});continue}
  if(allowedWeekdays&&!allowedWeekdays.includes(new Date(date+'T12:00:00Z').getUTCDay())){unfilled.push({date,slot:Number(slot.slot),reason:'disallowed-weekday'});continue}
  const avail=[];
  for(const [a,b] of options){const ka=countKey(date,a),kb=countKey(date,b),pa=s.pairs.get(pairKey(a,b))||0,da=s.daily.get(ka)||0,db=s.daily.get(kb)||0;
   if(da>=CAP||db>=CAP||(maxMeetings!==null&&pa>=maxMeetings))continue;
   const ta=s.totals.get(a)||0,tb=s.totals.get(b)||0,back=(s.last.get(ka)===Number(slot.slot)-1?1:0)+(s.last.get(kb)===Number(slot.slot)-1?1:0);
   avail.push({a,b,score:[pa,Math.max(ta,tb),ta+tb,Math.max(da,db),da+db,back,rng()]})
  }
  if(!avail.length){unfilled.push({date,slot:Number(slot.slot),reason:'constraints'});continue}
  avail.sort((x,y)=>{for(let i=0;i<x.score.length;i++){const d=x.score[i]-y.score[i];if(d)return d}return 0});
  let {a,b}=avail[0];if(rng()<.5)[a,b]=[b,a];
  const m={date,slot:Number(slot.slot),home:a,away:b,type:'لیگ',status:'scheduled',homeScore:null,awayScore:null};matches.push(m);s.cells.add(k);inc(s.pairs,pairKey(a,b));for(const t of [a,b]){inc(s.daily,countKey(date,t));inc(s.totals,t);s.last.set(countKey(date,t),Number(slot.slot))}
 }
 return {seed:String(seed),matches,unfilled};
}
return Object.freeze({CAP,plan,validateAddition,validDate});
});