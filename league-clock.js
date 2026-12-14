/* Shared league time service. The HTTP Date from the same origin is the online reference.
   No authentication, personal information, database writes, or changes to native Date. */
(function(root){
 'use strict';
 const zone='Asia/Tehran', freshFor=300000, refreshEvery=60000;
 let sample=null, connected=false, flight=null, started=false;
 const dayFmt=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'});
 const dayText=new Intl.DateTimeFormat('fa-IR-u-ca-persian',{timeZone:zone,weekday:'long',year:'numeric',month:'long',day:'numeric'});
 const clockText=new Intl.DateTimeFormat('fa-IR',{timeZone:zone,hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
 const localNow=()=>Date.now(), tick=()=>performance.now();
 function verifiedNow(){if(!sample)return NaN;const elapsed=tick()-sample.tick;return elapsed>=0&&elapsed<freshFor?sample.utc+elapsed:NaN}
 function now(){const t=verifiedNow();return Number.isFinite(t)?t:localNow()}
 function date(){return new Date(now())}
 function isoDay(value=now()){const a=Object.fromEntries(dayFmt.formatToParts(value).filter(p=>['year','month','day'].includes(p.type)).map(p=>[p.type,p.value]));return a.year+'-'+a.month+'-'+a.day}
 function shiftDay(day,n){const d=new Date(day+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)}
 function dayLabel(target,reference=now()){const a=isoDay(target),b=isoDay(reference);return a===b?'امروز':a===shiftDay(b,1)?'فردا':a===shiftDay(b,-1)?'دیروز':dayText.format(target)}
 function formatDate(value=now()){return dayText.format(value)}
 function formatTime(value=now()){return clockText.format(value)}
 function status(){return !Number.isFinite(verifiedNow())?'unverified':connected?'online':'cached'}
 function statusText(){return ({online:'همگام با سرور',cached:'آخرین همگام‌سازی سرور',unverified:'زمان دستگاه؛ تأیید آنلاین نشده'})[status()]}
 function parseInstant(value){return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)?Date.parse(value):NaN}
 function phase(value,start,end){if(!Number.isFinite(value)||!Number.isFinite(end))return 'unknown';if(Number.isFinite(start)&&value<start)return 'upcoming';return value<end?'active':'ended'}
 function update(){
  if(!root.document)return;
  for(const el of document.querySelectorAll('[data-league-clock]')){const v=el.dataset.leagueClock;const label=v==='status'?statusText():v==='date'?formatDate():v==='time'?formatTime():formatDate()+' · '+formatTime();if(el.textContent!==label)el.textContent=label;el.title=statusText()}
  for(const el of document.querySelectorAll('[data-league-deadline]')){const end=parseInstant(el.dataset.leagueDeadline),start=parseInstant(el.dataset.leagueStart),p=phase(verifiedNow(),start,end);const label=el.dataset['phase'+p[0].toUpperCase()+p.slice(1)]||({unknown:'زمان آنلاین تأیید نشده است',upcoming:'هنوز آغاز نشده',active:'در بازه اعلام‌شده',ended:'مهلت اعلام‌شده گذشته است'})[p];if(el.textContent!==label)el.textContent=label;el.dataset.leagueTimePhase=p}
 }
 function emit(){update();if(root.dispatchEvent&&typeof Event==='function')root.dispatchEvent(new Event('leagueclocktick'))}
 async function sync(){
  if(flight)return flight;
  flight=(async()=>{try{
   const begin=tick(),url=new URL('/index.html',root.location.origin);url.searchParams.set('_league_clock',Math.random().toString(36).slice(2));
   const res=await fetch(url,{method:'HEAD',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(8000)});
   const stamp=Date.parse(res.headers.get('date')||''),age=Number(res.headers.get('age')||0),elapsed=tick()-begin;
   if(!res.ok||!Number.isFinite(stamp)||!Number.isFinite(age)||age<0||age>5||elapsed<0||elapsed>8000)throw Error('clock unavailable');
   sample={utc:stamp+age*1000+elapsed/2,tick:tick()};connected=true;
  }catch{connected=false}finally{emit()}return status()})();
  try{return await flight}finally{flight=null}
 }
 function start(){if(started)return;started=true;void sync();setInterval(emit,1000);setInterval(()=>{if(!document.hidden)void sync()},refreshEvery);root.addEventListener('online',sync);root.addEventListener('offline',()=>{connected=false;emit()});document.addEventListener('visibilitychange',()=>{if(!document.hidden){emit();void sync()}})}
 root.LeagueClock=Object.freeze({zone,verifiedNow,now,date,isoDay,shiftDay,dayLabel,formatDate,formatTime,status,statusText,parseInstant,phase,sync,start,update});
 if(root.document){if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start()}
})(globalThis);
