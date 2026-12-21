window.LeagueCalls=(()=>{
 function replace(el,...nodes){el.textContent="";el.append(...nodes)}
 const sign='مدیریت لیگ فوتبال'
 const date=x=>new Intl.DateTimeFormat('fa-IR-u-ca-gregory',{timeZone:'Asia/Tehran',dateStyle:'medium',timeStyle:'short'}).format(new Date(x))
 function poster(r){
 const c=document.createElement('canvas');c.width=1080;c.height=760;c.style='width:100%;height:auto;border-radius:20px';c.setAttribute('aria-label',r.title)
 const g=c.getContext('2d'),bg=g.createLinearGradient(0,0,1080,760)
 bg.addColorStop(0,'#1374ef');bg.addColorStop(1,'#051639');g.fillStyle=bg;g.fillRect(0,0,1080,760)
 g.save();g.translate(40,430);g.rotate(-.32);g.strokeStyle='#93caff50';g.lineWidth=6
 g.strokeRect(-330,-430,660,860);g.strokeRect(-180,-430,360,138);g.beginPath();g.arc(0,0,115,0,7);g.moveTo(-330,0);g.lineTo(330,0);g.stroke();g.restore()
 g.direction='rtl';g.textAlign='right'
 function line(t,y,size,color='#fff'){g.fillStyle=color;g.font='bold '+size+'px Arial';g.fillText(t,1008,y,940)}
 line('لیگ فوتبال مدرسه     /     فراخوان رسمی',98,36,'#ffda79')
 let lines=[''];for(let w of r.title.split(/\s+/)){g.font='bold 76px Arial';if(g.measureText(lines[lines.length-1]+w).width>910&&lines[lines.length-1])lines.push('');lines[lines.length-1]+=w+' '}
 lines.forEach((s,i)=>line(s,212+i*83,76))
 line('شروع    '+date(r.starts),470,44);line('پایان    '+date(r.ends),548,44)
 g.fillStyle='#ffda79';g.fillRect(72,612,936,4);line(sign,700,40);g.textAlign='left';g.direction='ltr';g.fillText('LEAGUE  /  1405',72,700)
 return c
 }
 function card(r){
 const a=document.createElement('article'),p=document.createElement('p'),link=document.createElement('a'),c=poster(r)
 a.style='max-width:620px;margin:16px auto;overflow-wrap:anywhere;line-height:2'
 p.textContent=r.body+' — '+sign;link.href=c.toDataURL();link.download='league.png';link.textContent='دریافت پوستر PNG';link.style.color='inherit';a.append(c,p,link);return a
 }
 async function news(el,api){
 const {data,error}=await api.rpc('league_calls_feed')
 if(error)throw error
 replace(el,...data.map(card))
 }
 function mount(el,api,after){
 el.innerHTML=`<style>.callbox{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,330px),1fr));gap:22px;padding:14px 0}.callbox>*{min-width:0}.callbox label{display:block;margin:8px 0}.callbox input,.callbox textarea{width:100%;min-width:0;background:#0a1930;color:white;border:1px solid #385379;padding:10px;border-radius:10px;font:inherit}.callbox input[type=date],.callbox input[type=time]{direction:ltr;color-scheme:dark}.callbox fieldset{border:0;padding:0;display:grid;grid-template-columns:3fr 2fr;gap:6px;min-width:0}.callbox button{background:#1665db;color:white;margin:6px 0}.callbox button[hidden]{display:none}.callbox output{display:block;color:#ffda79}</style>
 <div class="callbox"><form><strong>فراخوان جدید</strong>
 <label>عنوان<input name="title" required maxlength="45" value="عضویت در تیم داوری"></label>
 <small>تاریخ میلادی · ساعت تهران</small>
 ${['شروع','پایان'].map((s,i)=>`<fieldset><label>${s}<input required type="date" name="d${i}" value="2026-12-2${i?5:0}"></label><label>ساعت<input required type="time" name="t${i}"></label></fieldset>`).join('')}
 <label>توضیحات<textarea name="body" required maxlength="1400" rows="4">بازیکنان دارای حساب تأییدشده می‌توانند درخواست عضویت در تیم داوری را ثبت کنند. درخواست‌ها توسط مدیران بررسی می‌شوند و عضویت در تیم داوری فقط پس از تأیید نهایی معتبر خواهد بود.</textarea></label>
 <label><input style="width:auto" type="checkbox" name="sync"> هم‌زمان بازهٔ ثبت‌نام داوری را تغییر بده (اختیاری؛ پیش‌فرض خاموش)</label>
 <button>بررسی پیش از ثبت</button><output role="status"></output></form>
 <div><div class="proof">برای ساخت پوستر، هر دو ساعت را وارد کن.</div><button hidden type="button">ثبت فراخوان و انتشار خبر</button></div></div><h3>فراخوان‌های ثبت‌شده</h3><div class="history"></div>`
 const f=el.querySelector('form'),proof=el.querySelector('.proof'),save=proof.nextElementSibling,msg=f.querySelector('output'),history=el.querySelector('.history')
 let draft,rows=[]
 function draw(){replace(history,...rows.map(r=>{let d=document.createElement('details'),s=document.createElement('summary');s.textContent=r.title+' · '+(Date.now()<Date.parse(r.starts)?'آینده':Date.now()>=Date.parse(r.ends)?'پایان‌یافته':'فعال');d.append(s,card(r));return d}))}
 async function reload(){try{const res=await api.rpc('league_calls_feed');if(res.error)throw res.error;rows=res.data;draw()}catch{history.textContent='دریافت فهرست ناموفق بود.'}}
 reload();let timer=setInterval(()=>{if(!el.isConnected)return clearInterval(timer);if(!history.querySelector('[open]'))draw()},30000)
 f.oninput=()=>{draft=null;save.hidden=true;msg.textContent='';replace(proof,)}
 f.onsubmit=e=>{e.preventDefault();const v=Object.fromEntries(new FormData(f)),time=i=>new Date(v['d'+i]+'T'+v['t'+i]+':00+03:30').toISOString()
 const r={title:v.title.trim(),body:v.body.trim(),starts:time(0),ends:time(1),sync:!!v.sync}
 if(!r.title||!r.body||r.starts>=r.ends){msg.textContent='عنوان و توضیحات لازم است و پایان باید بعد از شروع باشد.';return}
 draft=r;replace(proof,card(r),r.sync?'زمان‌بندی داوری نیز جایگزین می‌شود.':'فقط انتشار خبر');save.hidden=false;msg.textContent='پیش‌نمایش آماده است.';proof.scrollIntoView({block:'nearest'})}
 save.onclick=async()=>{if(!draft||save.disabled)return;save.disabled=true;f.inert=true
 try{const res=await api.rpc('league_calls_publish',{item:draft});if(res.error)throw res.error
 f.oninput();msg.textContent='فراخوان در اخبار ثبت شد.';await reload();after?.()
 }catch(e){msg.textContent=e.code==='23505'?'این فراخوان قبلاً ثبت شده.':'ثبت تأیید نشد. فهرست را بررسی و دوباره تلاش کن.';await reload()}finally{save.disabled=false;f.inert=false}}
 }
 return {mount,news}
})()
