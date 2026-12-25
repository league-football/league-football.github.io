/* One set of server-backed pins for all news sources. No copied article data is stored. */
window.LeagueNewsPins=(()=>{
 const staticNews=Object.freeze([{"news_id":"static:season-start-1405","title":"📢 اطلاعیه آغاز فصل جدید لیگ فوتبال","date":"۱۴۰۵/۱۰/۰۱","category":"اطلاعیه رسمی","text":"با توجه به احتمال بسیار زیاد حضوری‌شدن کلاس‌های مدرسه از روز شنبه هفته آینده، در صورت اعلام رسمی بازگشایی مدارس، فصل جدید لیگ فوتبال از روز یکشنبه آغاز خواهد شد.\n\n🏆 فصل جدید با حضور ۵ یا ۶ تیم جدید برگزار خواهد شد.\n\n📋 اطلاعات تکمیلی درباره تیم‌بندی، قوانین و برنامه مسابقات از طریق سایت رسمی لیگ اعلام خواهد شد.\n\n🌐 https://league-football.github.io/\n\nمدیریت لیگ فوتبال"},{"news_id":"static:season-end-1405","title":"پایان رسمی فصل لیگ فوتبال","date":"۱۴۰۵/۰۹/۲۶","category":"اطلاعیه رسمی","text":"با توجه به تمدید غیرحضوری شدن مدرسه تا پایان آذرماه و موافقت بیش از ۷۰ درصد شرکت‌کنندگان در نظرسنجی، مدیران و مسئولان لیگ فوتبال تصمیم گرفتند فصل فعلی را با نتایج و امتیازات کنونی به پایان برسانند.\nتیم ۸/۲ با ۸۶ امتیاز قهرمان فصل شد. تیم ۸/۱ با ۶۷ و تیم ۸/۳ با ۴۴ امتیاز در رتبه‌های دوم و سوم قرار گرفتند.\nپس از حضوری شدن دائمی مدرسه، فصل جدید با حضور ۵ یا ۶ تیم آغاز خواهد شد.\nمدیریت لیگ فوتبال"}].map(Object.freeze));
 const publicConfig={"url":"https://tzcmwolpvoygelavuxwz.supabase.co","anonKey":"sb_publishable_hMB2y-crpSpao8340NlDTQ_XrzVu_0j"};
 const keyPattern=/^(static:[a-z0-9-]{1,80}|news:[a-f0-9-]{36}|legacy:[a-f0-9]{32}|call:[a-f0-9]{32})$/;
 let api=null,admin=false,items=[],stamp=null,pending=null,boundary=null,writing=new Set(),available=false,pinRevision=null;
 const canonical=n=>JSON.stringify([String(n?.date??''),String(n?.title??''),String(n?.category??''),String(n?.text??'')]);
 function digest(s){let a=14695981039346656037n,b=7809847782465536322n;for(let i=0;i<s.length;i++){const c=BigInt(s.charCodeAt(i));a=BigInt.asUintN(64,(a^c)*1099511628211n);b=BigInt.asUintN(64,(b^(c+257n))*14029467366897019727n)}return a.toString(16).padStart(16,'0')+b.toString(16).padStart(16,'0')}
 function keyFor(n,index=-1,all=[]){
  if(typeof n?.news_id==='string'&&keyPattern.test(n.news_id))return n.news_id;
  const raw=canonical(n),ordinal=index>=0?all.slice(0,index).filter(x=>canonical(x)===raw).length:0;
  return 'legacy:'+digest(raw+'|'+ordinal);
 }
 function newKey(){return 'news:'+crypto.randomUUID()}
 function serverNow(){return stamp?stamp.server+Math.max(0,performance.now()-stamp.received):NaN}
 function status(){return window.LeagueRefereeNews?.status?.()||{status:'unknown'}}
 function articleEligible(article){
  if(!article||!navigator.onLine)return false;
  if(article.dataset.recruitment==='true'){
   const w=status();if(w.status!=='open')return false;
   if(article.dataset.callStart&&Date.parse(article.dataset.callStart)!==w.start)return false;
  }
  if(article.dataset.callEnd){const end=Date.parse(article.dataset.callEnd),received=Number(article.dataset.callReceived),server=Date.parse(article.dataset.callServer);
   if(![end,received,server].every(Number.isFinite)||server+Math.max(0,performance.now()-received)>=end)return false;}
  return true;
 }
 function activePin(pin,article){
  if(!articleEligible(article))return false;
  const now=serverNow(),end=Date.parse(pin.expires_at);
  if(pin.expires_at&&(!Number.isFinite(end)||!Number.isFinite(now)||now>=end))return false;
  if(pin.referee_opens_at){const w=status();if(w.status!=='open'||Date.parse(pin.referee_opens_at)!==w.start)return false}
  return true;
 }
 function compact(value){const text=String(value??'').replace(/\s+/g,' ').trim();return text.length>145?text.slice(0,142)+'…':text}
 function info(article){return {title:article.dataset.newsTitle||article.querySelector('h3,h4')?.textContent?.trim()||'خبر لیگ',date:article.dataset.newsDate||article.querySelector('.tag')?.textContent?.trim()||'',summary:compact(article.querySelector('.news-text,.call-card p')?.textContent||article.querySelector('p')?.textContent||'')}}
 function catalog(stateNews=[],calls=[]){
  const map=new Map(staticNews.map(n=>[n.news_id,{title:n.title,date:n.date,summary:compact(n.text)}]));
  map.set('static:referee-recruitment',{title:'عضویت در تیم داوران لیگ',date:'۱۸ آذر ۱۴۰۵',summary:'فراخوان رسمی ثبت‌نام در تیم داوری لیگ'});
  if(Array.isArray(stateNews))stateNews.forEach((n,i,all)=>{if(!n||typeof n.title!=='string'||staticNews.some(s=>s.title===n.title))return;const title=n.title==='تعویق مسابقات لیگ فوتبال تا اطلاع ثانوی'?'تعطیلی مسابقات لیگ فوتبال از ۲۱ تا ۲۳ آذر':n.title;map.set(keyFor(n,i,all),{title,date:String(n.date||''),summary:compact(n.text)})});
  if(Array.isArray(calls))calls.forEach(r=>{if(keyPattern.test(r?.news_key||'')&&r.news_key.startsWith('call:')){let date='';try{date=new Intl.DateTimeFormat('fa-IR-u-ca-gregory',{timeZone:'Asia/Tehran',dateStyle:'medium',timeStyle:'short'}).format(new Date(r.created))}catch{}map.set(r.news_key,{title:String(r.title||'فراخوان لیگ'),date,summary:compact(r.body)})}});
  return map
 }
 // One chronological key for Jalali numeric, Persian named-date and Gregorian ISO news dates.
 function dateKey(v){
  const s=String(v??'').replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c))).replace(/[\u200e\u200f\u061c]/g,'').trim();
  const months=['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند'];
  let y,a,b;const numeric=s.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})(?:$|T|[\s،,])/);
  if(numeric){[y,a,b]=numeric.slice(1).map(Number);if(y>=1900){try{const d=new Date(y+'-'+String(a).padStart(2,'0')+'-'+String(b).padStart(2,'0')+'T12:00:00Z');if(Number.isNaN(d.getTime())||d.getUTCFullYear()!==y||d.getUTCMonth()+1!==a||d.getUTCDate()!==b)return 0;const parts=new Intl.DateTimeFormat('en-US-u-ca-persian',{year:'numeric',month:'numeric',day:'numeric',timeZone:'Asia/Tehran'}).formatToParts(d);[y,a,b]=['year','month','day'].map(k=>Number(parts.find(x=>x.type===k).value))}catch{return 0}}}
  else{const yr=s.match(/^(\d{4})\s+([^\s،,]+)\s+(\d{1,2})(?:$|[\s،,])/),day=s.match(/^(\d{1,2})\s+([^\s،,]+)\s+(\d{4})(?:$|[\s،,])/);if(yr){y=Number(yr[1]);a=months.indexOf(yr[2])+1;b=Number(yr[3])}else if(day){y=Number(day[3]);a=months.indexOf(day[2])+1;b=Number(day[1])}else return 0}
  return y>=1200&&y<1600&&a>=1&&a<=12&&b>=1&&b<=(a<=6?31:30)?y*10000+a*100+b:0;
 }
 function newsRows(raw=[]){
 const titles=new Set(staticNews.map(n=>n.title)),seen=new Set();
 const normalized=(Array.isArray(raw)?raw:[]).filter(n=>n&&typeof n.title==='string'&&n.title.trim()).map((n,i,a)=>({...n,news_id:keyFor(n,i,a)})).filter(n=>!titles.has(n.title)).reverse();

 return [...staticNews,...normalized].filter(n=>{if(seen.has(n.news_id))return false;seen.add(n.news_id);return true}).sort((a,b)=>dateKey(b.date)-dateKey(a.date));
 }
 function articles(){return Array.from(document.querySelectorAll('#newsList [data-news-key],#callsNews [data-news-key]')).filter(a=>keyPattern.test(a.dataset.newsKey||''))}
 function go(key){if(location.hash!=='#news')location.hash='news';const scroll=()=>articles().find(a=>a.dataset.newsKey===key)?.scrollIntoView({block:'start',behavior:'smooth'});requestAnimationFrame(()=>requestAnimationFrame(scroll))}
 function pinList(host,visible,publicOnly=false){
  if(!host)return;host.hidden=!visible.length;const body=host.querySelector('[data-pinned-items]');if(!body)return;
  body.replaceChildren(...visible.map(({article,key,details})=>{const x=document.createElement(publicOnly?'a':'button');if(publicOnly)x.href='/?pinned_news='+encodeURIComponent(key)+'#news';else{x.type='button';x.addEventListener('click',()=>go(key))}x.className='league-pinned-link';x.dataset.pinnedKey=key;
   const icon=document.createElement('span');icon.className='league-pinned-icon';icon.textContent='📌';icon.setAttribute('aria-hidden','true');
   const label=document.createElement('span');label.className='league-pinned-label';const d=details||info(article);const t=document.createElement('strong');t.textContent=d.title;label.append(t);
   x.append(icon,label);return x}))
 }
 let deepLinkDone=false;
 function deepLink(){if(deepLinkDone||location.hash!=='#news')return;const key=new URLSearchParams(location.search).get('pinned_news');if(key&&keyPattern.test(key)&&articles().some(a=>a.dataset.newsKey===key)){deepLinkDone=true;go(key)}}
 function notify(text){const e=document.getElementById('leaguePinMessage');if(e)e.textContent=text}
 function menu(article,pinned){
  let m=article.querySelector(':scope > .league-news-actions');
  if(!admin||!api){m?.remove();return;}
  if(!m){
   m=document.createElement('details');m.className='league-news-actions';
   const sum=document.createElement('summary');sum.textContent='گزینه‌های خبر';const button=document.createElement('button');button.type='button';button.className='league-pin-toggle';
   button.addEventListener('click',()=>void toggle(article.dataset.newsKey));
   m.append(sum,button);article.append(m);
  }
  const b=m.querySelector('button'),key=article.dataset.newsKey;
  b.textContent=pinned?'برداشتن پین':'پین کردن خبر';
  if(!pinned&&!articleEligible(article))b.textContent='پین در زمان فعال فراخوان';
  b.disabled=writing.has(key)||!available||pinRevision===null||(!pinned&&!articleEligible(article));
  b.setAttribute('aria-pressed',String(pinned));
 }
 function render(){
  const nodes=articles(),byKey=new Map(nodes.map(a=>[a.dataset.newsKey,a])),visible=items.filter(pin=>activePin(pin,byKey.get(pin.news_key))).map(pin=>({key:pin.news_key,article:byKey.get(pin.news_key),pin}));
  const keys=new Set(visible.map(x=>x.key));nodes.forEach(a=>menu(a,keys.has(a.dataset.newsKey)));
  pinList(document.getElementById('leaguePinnedNews'),visible);deepLink();
  clearTimeout(boundary);
  const now=serverNow();let delays=visible.map(x=>x.pin.expires_at?Date.parse(x.pin.expires_at)-now:Infinity);
  for(const a of nodes)if(a.dataset.callEnd){const at=Date.parse(a.dataset.callEnd),base=Date.parse(a.dataset.callServer),received=Number(a.dataset.callReceived);if([at,base,received].every(Number.isFinite)){const d=at-base-(performance.now()-received);if(d>0)delays.push(d)}}
  const wait=Math.min(...delays.filter(x=>x>0&&Number.isFinite(x)));
  if(Number.isFinite(wait))boundary=setTimeout(()=>{render();void refresh();},Math.min(2147483647,Math.max(50,Math.ceil(wait))));
 }
 async function refresh(force=false){
  if(!api||!navigator.onLine){available=false;render();return false}
  if(pending){if(!force)return pending;await pending}
  const received=performance.now();
  const run=(async()=>{
   try{const r=await api.rpc('league_news_pins_feed_v1');if(r.error||!Array.isArray(r.data?.items)||!Number.isFinite(Date.parse(r.data.server_now)))throw Error('pin feed unavailable');
    items=r.data.items.filter(p=>keyPattern.test(p.news_key||''));pinRevision=Number.isSafeInteger(r.data.revision)&&r.data.revision>=0?r.data.revision:null;stamp={server:Date.parse(r.data.server_now),received};available=true;render();return true;
   }catch{available=false;items=[];stamp=null;pinRevision=null;render();return false}
  })();pending=run;try{return await run}finally{if(pending===run)pending=null}
 }
 async function toggle(key){
  const article=articles().find(x=>x.dataset.newsKey===key);if(!admin||!api||!available||pinRevision===null||!article||writing.has(key))return;
  const desired=!items.some(x=>x.news_key===key&&activePin(x,article));
  if(desired&&!articleEligible(article))return;
  writing.add(key);render();
  try{const r=await api.rpc('league_news_pin_set_v2',{key_arg:key,pinned_arg:desired,expected_revision_arg:pinRevision});if(r.error)throw r.error;
   const verified=await refresh(true),present=items.some(x=>x.news_key===key&&activePin(x,article));
   notify(verified&&desired===present?(desired?'خبر پین شد.':'پین خبر برداشته شد.'):'نتیجهٔ پین تأیید نشد؛ وضعیت را تازه‌سازی کنید.');
  }catch(e){await refresh(true);notify(e?.code==='PT409'?'پین خبر توسط مدیر دیگر تغییر کرده است؛ وضعیت تازه را بررسی کنید.':'تغییر پین انجام نشد؛ مجوز و زمان فراخوان را بررسی کنید.')}finally{writing.delete(key);render()}
 }
 function sync(canEdit){admin=canEdit===true;render()}
 function mount(client){
  if(api)return;api=client;
  void refresh();setInterval(()=>{if(!document.hidden){render();void refresh()}},15000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){render();void refresh()}});
  window.addEventListener('focus',()=>{render();void refresh()});window.addEventListener('online',()=>void refresh());window.addEventListener('offline',()=>{available=false;render()});
 }
 const controlSelector='a,button,input,textarea,select,summary,details,label,[role=button]';
 let held=null,suppressUntil=0;
 function actionMenu(e){if(!admin||!e.target?.closest||e.target.closest(controlSelector))return null;return e.target.closest('[data-news-key]')?.querySelector(':scope > .league-news-actions')||null}
 function cancelHold(){if(held)clearTimeout(held.timer);held=null}
 document.addEventListener('pointerdown',e=>{cancelHold();if(!['touch','pen'].includes(e.pointerType))return;const menu=actionMenu(e);if(!menu)return;const current={menu,x:e.clientX,y:e.clientY,id:e.pointerId};current.timer=setTimeout(()=>{if(held!==current||!admin||!menu.isConnected)return;menu.open=true;suppressUntil=performance.now()+1100;held=null},550);held=current},{passive:true});
 document.addEventListener('pointermove',e=>{if(held&&held.id===e.pointerId&&Math.hypot(e.clientX-held.x,e.clientY-held.y)>10)cancelHold()},{passive:true});
 for(const event of ['pointerup','pointercancel','scroll'])document.addEventListener(event,cancelHold,{passive:true,capture:true});
 document.addEventListener('contextmenu',e=>{const m=actionMenu(e);if(m){e.preventDefault();cancelHold();m.open=true;suppressUntil=performance.now()+1100}});
 document.addEventListener('click',e=>{const m=actionMenu(e);if(m&&performance.now()>=suppressUntil&&!(window.getSelection()?.toString()))m.open=!m.open});
 function mountPublic(){
  const host=document.querySelector('[data-public-pin-host]');if(!host)return;
  let inFlight=null,expiryTimer=null;
  async function rpc(name){const r=await fetch(publicConfig.url+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:publicConfig.anonKey,'Content-Type':'application/json'},body:'{}',cache:'no-store',credentials:'omit'});if(!r.ok)throw Error('public feed unavailable');return r.json()}
  function hide(){clearTimeout(expiryTimer);pinList(host,[],true)}
  function refresh(){if(!navigator.onLine){hide();return Promise.resolve(false)}if(inFlight)return inFlight;
   const started=performance.now();
   const run=(async()=>{try{
    const feed=await rpc('league_news_pins_feed_v1');const server=Date.parse(feed?.server_now);
    if(!Array.isArray(feed?.items)||!Number.isFinite(server))throw Error('invalid feed');
    const pins=feed.items.filter(p=>keyPattern.test(p.news_key||''));
    if(!pins.length){hide();return true}
    const [league,calls]=await Promise.all([pins.some(p=>/^(news|legacy):/.test(p.news_key))?rpc('get_league'):null,pins.some(p=>p.news_key.startsWith('call:'))?rpc('league_calls_feed'):[]]);
    const map=catalog(league?.state?.news||[],calls),now=server+Math.max(0,performance.now()-started);
    const visible=pins.filter(p=>map.has(p.news_key)&&(!p.expires_at||Date.parse(p.expires_at)>now)).map(p=>({key:p.news_key,details:map.get(p.news_key),pin:p}));
    if(!navigator.onLine){hide();return false}pinList(host,visible,true);clearTimeout(expiryTimer);
    const next=Math.min(...visible.map(x=>x.pin.expires_at?Date.parse(x.pin.expires_at)-now:Infinity));if(Number.isFinite(next)&&next>0)expiryTimer=setTimeout(()=>{hide();void refresh()},Math.max(50,Math.min(2147483647,Math.ceil(next))));
    return true
   }catch{hide();return false}})();inFlight=run;run.finally(()=>{if(inFlight===run)inFlight=null});return run
  }
  void refresh();setInterval(()=>{if(!document.hidden)void refresh()},15000);
  window.addEventListener('focus',()=>void refresh());window.addEventListener('online',()=>void refresh());window.addEventListener('offline',hide);document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refresh()});
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mountPublic,{once:true});else mountPublic();
 window.addEventListener('league-referee-window',render);
 window.addEventListener('league-call-news-rendered',render);
 return {keyFor,newKey,mount,sync,render,staticNews,catalog,newsRows,dateKey};
})();
