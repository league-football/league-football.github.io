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

 /* Publication dates are historical facts. Resolve relative wording only from a reliable dated record. */
 const months=['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند'];
 const persianFmt=new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn',{timeZone:'UTC',year:'numeric',month:'2-digit',day:'2-digit'});
 function validISO(s){if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const d=new Date(s+'T12:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===s}
 function fromJalali(y,m,d){
  if(y<1300||y>1600||m<1||m>12||d<1||d>31)return '';
  const key=y*10000+m*100+d;let lo=Math.floor(Date.UTC(y+621,0,1)/86400000),hi=Math.floor(Date.UTC(y+623,0,1)/86400000)-1;
  while(lo<=hi){const mid=Math.floor((lo+hi)/2),v=new Date(mid*86400000+43200000),a=Object.fromEntries(persianFmt.formatToParts(v).filter(p=>['year','month','day'].includes(p.type)).map(p=>[p.type,+p.value])),n=a.year*10000+a.month*100+a.day;if(n===key)return v.toISOString().slice(0,10);if(n<key)lo=mid+1;else hi=mid-1}return '';
 }
 function publicationDay(value){
  const t=String(value??'').trim().replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)));
  if(validISO(t)&&+t.slice(0,4)>=1900)return t;
  const stamp=parseInstant(t);if(Number.isFinite(stamp))return isoDay(stamp);
  const a=t.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);if(a&&+a[1]<1900)return fromJalali(+a[1],+a[2],+a[3]);
  const b=t.match(/(?:^|\s)(\d{1,2})\s+([^\s]+)\s+(\d{4})(?:\s|$)/);if(b&&months.includes(b[2]))return fromJalali(+b[3],months.indexOf(b[2])+1,+b[1]);return '';
 }
 function relativeWording(text){return /(?:^|[^\p{L}\p{N}\u200c])(?:امروز|امشب|فردا|دیروز|پس‌فردا|پریروز)(?=$|[^\p{L}\p{N}\u200c])/u.test(String(text??''))}
 function contextNote(text,value){if(!relativeWording(text))return '';const day=publicationDay(value);return day?'عبارت‌های زمانی متن نسبت به تاریخ انتشار ('+formatDate(Date.parse(day+'T12:00:00+03:30'))+') هستند.':'تاریخ مرجع عبارت‌های زمانی متن مشخص نیست؛ برای مهلت دقیق به اطلاعیه رسمی مراجعه کنید.'}
 function publicationLabel(value){const day=publicationDay(value),n=verifiedNow();if(!day||!Number.isFinite(n))return '';const label=dayLabel(Date.parse(day+'T12:00:00+03:30'),n);return ['امروز','دیروز','فردا'].includes(label)?label:''}

 function update(){
  if(!root.document)return;
  for(const el of document.querySelectorAll('[data-league-clock]')){const v=el.dataset.leagueClock;const label=v==='status'?statusText():v==='site-date'?'📅 '+formatDate()+(status()==='unverified'?' · زمان تأیید نشده':''):v==='date'?formatDate():v==='time'?formatTime():formatDate()+' · '+formatTime();if(el.textContent!==label)el.textContent=label;el.title=statusText()}
  for(const el of document.querySelectorAll('[data-league-publication]')){const label=publicationLabel(el.dataset.leaguePublication);if(el.textContent!==label)el.textContent=label;el.hidden=!label}
  for(const el of document.querySelectorAll('[data-league-deadline]')){const end=parseInstant(el.dataset.leagueDeadline),start=parseInstant(el.dataset.leagueStart),p=phase(verifiedNow(),start,end);const label=el.dataset['phase'+p[0].toUpperCase()+p.slice(1)]||({unknown:'زمان آنلاین تأیید نشده است',upcoming:'هنوز آغاز نشده',active:'در بازه اعلام‌شده',ended:'مهلت اعلام‌شده گذشته است'})[p];if(el.textContent!==label)el.textContent=label;el.dataset.leagueTimePhase=p}
 }
 function emit(){update();if(root.dispatchEvent&&typeof Event==='function')root.dispatchEvent(new Event('leagueclocktick'))}
 async function sync(){
  if(flight)return flight;
  flight=(async()=>{try{
   let accepted=null;
   for(const path of ['/manifest.webmanifest','/index.html','/']){
    try{
     const begin=tick(),url=new URL(path,root.location.origin);url.searchParams.set('_league_clock',Math.random().toString().slice(2));
     const res=await fetch(url,{method:'HEAD',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(2500)});
     const stamp=Date.parse(res.headers.get('date')||''),age=Number(res.headers.get('age')||0),elapsed=tick()-begin;
     // HTTP Age is the estimated age of the response in seconds; reject any response older than five seconds because intermediaries may rewrite Date.
     if(!res.ok||!Number.isFinite(stamp)||!Number.isFinite(age)||age<0||age>5||elapsed<0||elapsed>2500)continue;
     accepted={utc:stamp+age*1000+elapsed/2,tick:tick()};break;
    }catch{}
   }
   if(!accepted)throw Error('clock unavailable');sample=accepted;connected=true;
  }catch{connected=false}finally{emit()}return status()})();
  try{return await flight}finally{flight=null}
 }
 function start(){if(started)return;started=true;void sync();setInterval(emit,1000);setInterval(()=>{if(!document.hidden)void sync()},refreshEvery);root.addEventListener('online',sync);root.addEventListener('offline',()=>{connected=false;emit()});document.addEventListener('visibilitychange',()=>{if(!document.hidden){emit();void sync()}})}
 root.LeagueClock=Object.freeze({zone,verifiedNow,now,date,isoDay,shiftDay,dayLabel,formatDate,formatTime,status,statusText,parseInstant,phase,publicationDay,publicationLabel,contextNote,sync,start,update});
 if(root.document){if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start()}
})(globalThis);
