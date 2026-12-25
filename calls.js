window.LeagueCalls=(()=>{
 function replace(el,...nodes){el.textContent="";el.append(...nodes)}
 const sign='مدیریت لیگ فوتبال'
 const date=x=>new Intl.DateTimeFormat('fa-IR-u-ca-gregory',{timeZone:'Asia/Tehran',dateStyle:'medium',timeStyle:'short'}).format(new Date(x))
 const posterRecords=new WeakMap()
 const resolvedTheme=()=>document.documentElement.dataset.theme==='light'?'light':'dark'
 const palettes={
  dark:{start:'#1374ef',end:'#051639',pitch:'#93caff50',main:'#ffffff',accent:'#ffda79'},
  light:{start:'#d9eaff',end:'#f8fbff',pitch:'#557fa858',main:'#173757',accent:'#805a13'}
 }
 function paintPoster(c,r,theme=resolvedTheme()){
 const tone=palettes[theme],g=c.getContext('2d'),bg=g.createLinearGradient(0,0,1080,760)
 bg.addColorStop(0,tone.start);bg.addColorStop(1,tone.end);g.fillStyle=bg;g.fillRect(0,0,1080,760)
 c.dataset.posterTheme=theme
 g.save();g.translate(40,430);g.rotate(-.32);g.strokeStyle=tone.pitch;g.lineWidth=6
 g.strokeRect(-330,-430,660,860);g.strokeRect(-180,-430,360,138);g.beginPath();g.arc(0,0,115,0,7);g.moveTo(-330,0);g.lineTo(330,0);g.stroke();g.restore()
 g.direction='rtl';g.textAlign='right'
 function line(t,y,size,color=tone.main){g.fillStyle=color;g.font='bold '+size+'px Arial';g.fillText(t,1008,y,940)}
 line('THE FINAL KICK | آخرین ضربه     /     فراخوان رسمی',98,36,tone.accent)
 let lines=[''];for(let w of r.title.split(/\s+/)){g.font='bold 76px Arial';if(g.measureText(lines[lines.length-1]+w).width>910&&lines[lines.length-1])lines.push('');lines[lines.length-1]+=w+' '}
 lines.forEach((s,i)=>line(s,212+i*83,76))
 line('شروع    '+date(r.starts),470,44);line('پایان    '+date(r.ends),548,44)
 g.fillStyle=tone.accent;g.fillRect(72,612,936,4);line(sign,700,40);g.textAlign='left';g.direction='ltr';g.fillText('TFK  /  1405',72,700)
 return c
 }
 function poster(r){const c=document.createElement('canvas');c.width=1080;c.height=760;c.className='call-poster';c.setAttribute('aria-label',r.title);posterRecords.set(c,r);return paintPoster(c,r)}
 function redrawPosters(){for(const c of document.querySelectorAll('canvas.call-poster')){const r=posterRecords.get(c);if(!r||c.dataset.posterTheme===resolvedTheme())continue;paintPoster(c,r);const a=c.parentElement?.querySelector('a[download]');if(a)a.href=c.toDataURL()}}
 new MutationObserver(redrawPosters).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']})
 function card(r){
 const a=document.createElement('article'),p=document.createElement('p'),link=document.createElement('a'),c=poster(r)
 a.className='call-card'
 p.textContent=r.body+' — '+sign;link.href=c.toDataURL();link.download='league.png';link.textContent='دریافت پوستر PNG';link.addEventListener('click',()=>{if(c.dataset.posterTheme!==resolvedTheme())paintPoster(c,r);link.href=c.toDataURL()});a.append(c,p,link);return a
 }
 async function news(el,api){
 if(!el)return;
 let rows=[],signature='',received=0,timer,pending=null;
 function update(){
  clearTimeout(timer);let next=Infinity;
  for(let i=0;i<rows.length;i++){
   const r=rows[i],a=el.children[i];if(!a)continue;
   const server=Date.parse(r.server_now),start=Date.parse(r.starts),end=Date.parse(r.ends),now=server+Math.max(0,performance.now()-received);
   const usable=Number.isFinite(now)&&navigator.onLine,stage=!usable?'unknown':now>=end?'ended':now<start?'scheduled':'active';
   a.dataset.callServer=usable?r.server_now:'';a.dataset.callReceived=String(received);
   const w=window.LeagueRefereeNews?.status?.();
   const linkedClosed=r.sync&&stage==='active'&&(w?.status!=='open'||w.start!==start);
   const badge=a.querySelector('.call-news-status');
   if(badge)badge.textContent=linkedClosed?'ثبت‌نام داوری بسته است':({unknown:'وضعیت زمان‌بندی نامشخص',ended:'پایان‌یافته',scheduled:'در انتظار شروع',active:'فعال'}[stage]);
   if(usable){if(start>now)next=Math.min(next,start-now);if(end>now)next=Math.min(next,end-now)}
  }
  window.dispatchEvent(new Event('league-call-news-rendered'));
  if(Number.isFinite(next))timer=setTimeout(()=>{update();void reload()},Math.min(2147483647,Math.max(50,Math.ceil(next))));
 }
 async function reload(){
  if(pending)return pending;
  const started=performance.now();const run=(async()=>{
   try{const {data,error}=await api.rpc('league_calls_feed');if(error||!Array.isArray(data))throw error||Error('invalid calls');
    const sig=JSON.stringify(data.map(({news_key,title,body,starts,ends,sync,created})=>[news_key,title,body,starts,ends,sync,created]));
    rows=data;received=started;
    if(sig!==signature){signature=sig;replace(el,...data.map(r=>{const a=card(r),h=document.createElement('h3'),badge=document.createElement('span');h.textContent=r.title;badge.className='call-news-status';a.prepend(h,badge);a.dataset.newsKey=r.news_key||'';a.dataset.newsTitle=r.title;a.dataset.newsDate=r.created?date(r.created):'';a.dataset.callStart=r.starts;a.dataset.callEnd=r.ends;a.dataset.recruitment=String(!!r.sync);return a}))}
   }catch{rows=rows.map(r=>({...r,server_now:null}));}
   update();
  })();pending=run;try{await run}finally{if(pending===run)pending=null}
 }
 await reload();
 const poll=setInterval(()=>{if(!el.isConnected){clearInterval(poll);clearTimeout(timer);return}if(!document.hidden){update();void reload()}},15000);
 window.addEventListener('focus',()=>{update();void reload()});
 window.addEventListener('online',()=>void reload());window.addEventListener('offline',update);
 window.addEventListener('league-referee-window',update);
 }
 function mount(el,api,after){
 el.innerHTML=`
 <div class="callbox"><form><strong>فراخوان جدید</strong>
 <label>عنوان<input name="title" required maxlength="45" value="عضویت در تیم داوری"></label>
 <small>تاریخ میلادی · ساعت تهران</small>
 ${['شروع','پایان'].map((s,i)=>`<fieldset><label>${s}<input required type="date" name="d${i}" value="2026-12-2${i?5:0}"></label><label>ساعت<input required type="time" name="t${i}"></label></fieldset>`).join('')}
 <label>توضیحات<textarea name="body" required maxlength="1400" rows="4">بازیکنان دارای حساب تأییدشده می‌توانند درخواست عضویت در تیم داوری را ثبت کنند. درخواست‌ها توسط مدیران بررسی می‌شوند و عضویت فقط پس از تأیید نهایی معتبر است.</textarea></label>
 <label><input type="checkbox" name="sync"> هم‌زمان بازهٔ ثبت‌نام داوری را تغییر بده (اختیاری؛ پیش‌فرض خاموش)</label>
 <button>بررسی پیش از ثبت</button><output role="status"></output></form>
 <div><div class="proof">برای ساخت پوستر، هر دو ساعت را وارد کن.</div><button hidden type="button">ثبت فراخوان و انتشار خبر</button></div></div><h3>فراخوان‌های ثبت‌شده</h3><div class="history"></div>`
 const f=el.querySelector('form'),proof=el.querySelector('.proof'),save=proof.nextElementSibling,msg=f.querySelector('output'),history=el.querySelector('.history')
 let draft,rows=[]
 function draw(){if(!rows.length){history.textContent="هنوز فراخوانی ثبت نشده است.";return}replace(history,...rows.map(r=>{let d=document.createElement('details'),s=document.createElement('summary');s.textContent=r.title+' · '+({scheduled:'آینده',ended:'پایان‌یافته',active:'فعال'}[r.status]||'وضعیت سرور نامشخص');d.append(s,card(r));return d}))}
 async function reload(){try{const res=await api.rpc('league_calls_feed');if(res.error)throw res.error;rows=res.data;draw()}catch{history.textContent='دریافت فهرست ناموفق بود.'}}
 reload();let timer=setInterval(()=>{if(!el.isConnected)return clearInterval(timer);if(!history.querySelector('[open]'))void reload()},30000)
 f.oninput=()=>{draft=null;save.hidden=true;msg.textContent='';replace(proof,)}
 f.onsubmit=e=>{e.preventDefault();const v=Object.fromEntries(new FormData(f)),time=i=>new Date(v['d'+i]+'T'+v['t'+i]+':00+03:30').toISOString()
 const r={title:v.title.trim(),body:v.body.trim(),starts:time(0),ends:time(1),sync:!!v.sync}
 if(!r.title||!r.body||r.starts>=r.ends){msg.textContent='عنوان و توضیحات لازم است و پایان باید بعد از شروع باشد.';return}
 draft=r;replace(proof,card(r),r.sync?'زمان‌بندی داوری نیز جایگزین می‌شود.':'فقط انتشار خبر');save.hidden=false;msg.textContent='پیش‌نمایش آماده است.';proof.scrollIntoView({block:'nearest'})}
 save.onclick=async()=>{if(!draft||save.disabled)return;save.disabled=true;f.inert=true
 try{const res=await api.rpc('league_calls_publish',{item:draft});if(res.error)throw res.error
 f.elements.sync.checked=false;f.oninput();msg.textContent='فراخوان در اخبار ثبت شد.';await reload();after?.()
 }catch(e){msg.textContent=e.code==='23505'?'این فراخوان قبلاً ثبت شده.':'ثبت تأیید نشد. فهرست را بررسی و دوباره تلاش کن.';await reload()}finally{save.disabled=false;f.inert=false}}
 }
 return {mount,news}
})()

