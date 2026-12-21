/* One set of server-backed pins for all news sources. No copied article data is stored. */
window.LeagueNewsPins=(()=>{
 const keyPattern=/^(static:[a-z0-9-]{1,80}|news:[a-f0-9-]{36}|legacy:[a-f0-9]{32}|call:[a-f0-9]{32})$/;
 let api=null,admin=false,items=[],stamp=null,pending=null,boundary=null,writing=new Set(),available=false;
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
 function info(article){return {title:article.dataset.newsTitle||article.querySelector('h3,h4')?.textContent?.trim()||'خبر لیگ',date:article.dataset.newsDate||article.querySelector('.tag')?.textContent?.trim()||''}}
 function articles(){return Array.from(document.querySelectorAll('#newsList [data-news-key],#callsNews [data-news-key]')).filter(a=>keyPattern.test(a.dataset.newsKey||''))}
 function go(key){if(location.hash!=='#news')location.hash='news';const scroll=()=>articles().find(a=>a.dataset.newsKey===key)?.scrollIntoView({block:'start',behavior:'smooth'});requestAnimationFrame(()=>requestAnimationFrame(scroll))}
 function pinList(host,visible){
  if(!host)return;host.hidden=!visible.length;const body=host.querySelector('[data-pinned-items]');if(!body)return;
  body.replaceChildren(...visible.map(({article,key})=>{const x=document.createElement('button');x.type='button';x.className='league-pinned-link';x.dataset.pinnedKey=key;const icon=document.createElement('span');icon.textContent='📌';icon.setAttribute('aria-hidden','true');const label=document.createElement('span');label.className='league-pinned-label';const details=info(article);const t=document.createElement('strong');t.textContent=details.title;const d=document.createElement('small');d.textContent=details.date;label.append(t);if(details.date)label.append(d);x.append(icon,label);x.addEventListener('click',()=>go(key));return x}))
 }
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
  b.disabled=writing.has(key)||!available||(!pinned&&!articleEligible(article));
  b.setAttribute('aria-pressed',String(pinned));
 }
 function render(){
  const nodes=articles(),byKey=new Map(nodes.map(a=>[a.dataset.newsKey,a])),visible=items.filter(pin=>activePin(pin,byKey.get(pin.news_key))).map(pin=>({key:pin.news_key,article:byKey.get(pin.news_key),pin}));
  const keys=new Set(visible.map(x=>x.key));nodes.forEach(a=>menu(a,keys.has(a.dataset.newsKey)));
  pinList(document.getElementById('leaguePinnedNews'),visible);pinList(document.getElementById('dashboardPinnedNews'),visible);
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
    items=r.data.items.filter(p=>keyPattern.test(p.news_key||''));stamp={server:Date.parse(r.data.server_now),received};available=true;render();return true;
   }catch{available=false;items=[];stamp=null;render();return false}
  })();pending=run;try{return await run}finally{if(pending===run)pending=null}
 }
 async function toggle(key){
  const article=articles().find(x=>x.dataset.newsKey===key);if(!admin||!api||!available||!article||writing.has(key))return;
  const desired=!items.some(x=>x.news_key===key&&activePin(x,article));
  if(desired&&!articleEligible(article))return;
  writing.add(key);render();
  try{const r=await api.rpc('league_news_pin_set_v1',{key_arg:key,pinned_arg:desired});if(r.error)throw r.error;
   const verified=await refresh(true),present=items.some(x=>x.news_key===key&&activePin(x,article));
   notify(verified&&desired===present?(desired?'خبر پین شد.':'پین خبر برداشته شد.'):'نتیجهٔ پین تأیید نشد؛ وضعیت را تازه‌سازی کنید.');
  }catch{notify('تغییر پین انجام نشد؛ مجوز و زمان فراخوان را بررسی کنید.');await refresh(true)}finally{writing.delete(key);render()}
 }
 function sync(canEdit){admin=canEdit===true;render()}
 function mount(client){
  if(api)return;api=client;
  void refresh();setInterval(()=>{if(!document.hidden){render();void refresh()}},15000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){render();void refresh()}});
  window.addEventListener('focus',()=>{render();void refresh()});window.addEventListener('online',()=>void refresh());window.addEventListener('offline',()=>{available=false;render()});
 }
 document.addEventListener('click',e=>{if(!admin||e.target.closest('a,button,input,textarea,select,summary,details,label,[role=button]'))return;const a=e.target.closest('[data-news-key]');const m=a?.querySelector(':scope > .league-news-actions');if(m&&!(window.getSelection()?.toString()))m.open=!m.open});
 window.addEventListener('league-referee-window',render);
 window.addEventListener('league-call-news-rendered',render);
 return {keyFor,newKey,mount,sync,render};
})();
