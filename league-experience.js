/* Season-aware dashboard and private account notices. No browser storage or outbound delivery. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else{root.LeagueExperience=api;api.listen();if(typeof document==='object')document.dispatchEvent(new Event('league-experience-ready'));}})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
const labels=Object.freeze({active:'در حال برگزاری',paused:'تعطیل / تعلیق رسمی',closed:'پایان‌یافته',archived:'بایگانی‌شده',draft:'پیش‌نویس',ready:'آماده‌سازی فصل',none:'بدون فصل فعال',unknown:'وضعیت رسمی قابل تأیید نیست'});
const text=(v)=>typeof v==='string'?v:'';
const finiteTime=v=>typeof v==='string'&&Number.isFinite(Date.parse(v));
const leagueId=l=>text(l?.meta?.seasonId);
function official(value,online=true){
 if(!online||!value||!Object.hasOwn(labels,value.status)||value.status==='unknown'||!finiteTime(value.server_now))return {status:'unknown',label:labels.unknown,available:false};
 const id=text(value.id), title=text(value.title);
 if(!id&&value.status!=='none')return {status:'unknown',label:labels.unknown,available:false};
 return {id,title,status:value.status,label:labels[value.status],current:value.current===true,available:true,serverNow:value.server_now,updatedAt:finiteTime(value.updated_at)?value.updated_at:null,revision:value.revision,noticeKey:text(value.notice_key)};
}
function tehranDay(value){try{const p=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tehran',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(value));return ['year','month','day'].map(k=>p.find(x=>x.type===k).value).join('-')}catch{return ''}}
function tehranDate(value){if(!finiteTime(value))return '';try{return new Intl.DateTimeFormat('fa-IR',{calendar:'persian',timeZone:'Asia/Tehran',dateStyle:'medium',timeStyle:'short'}).format(new Date(value))}catch{return ''}}
function activeData(status,league){return status.available&&status.status==='active'&&status.current&&status.id===leagueId(league)}
function fixtureTime(row,day){if(!/^\d{4}-\d{2}-\d{2}$/.test(row.date)||row.date<day)return null;const clock=text(row.kickoffTime);const t=/^([01]\d|2[0-3]):[0-5]\d$/.test(clock)?Date.parse(row.date+'T'+clock+':00+03:30'):null;return Number.isFinite(t)?t:null}
function nextFixture(status,league){
 if(!activeData(status,league))return null;
 const day=tehranDay(status.serverNow),now=Date.parse(status.serverNow),teams=new Set((league.teams||[]).map(t=>t.name));
 if(!day)return null;
 const valid=(league.weeklyFixtures||[]).filter(r=>r?.status==='scheduled'&&(!r.seasonId||r.seasonId===status.id)&&/^\d{4}-\d{2}-\d{2}$/.test(r.date)&&r.date>=day&&teams.has(r.home)&&teams.has(r.away)&&r.home!==r.away).filter(r=>fixtureTime(r,day)===null||fixtureTime(r,day)>=now);
 valid.sort((a,b)=>a.date.localeCompare(b.date)||(fixtureTime(a,day)??Infinity)-(fixtureTime(b,day)??Infinity)||String(a.slot||'').localeCompare(String(b.slot||''),undefined,{numeric:true}));
 return valid[0]||null;
}
function standings(status,league){if(!activeData(status,league))return [];return(league.teams||[]).filter(t=>typeof t.name==='string'&&t.name&&String(t.points??'').match(/^\d+$/)&&Number.isSafeInteger(Number(t.points))).map(t=>({name:t.name,points:Number(t.points)})).sort((a,b)=>b.points-a.points||a.name.localeCompare(b.name,'fa'))}
function newsLink(key){return /^(static:[a-z0-9-]{1,80}|news:[a-f0-9-]{36}|legacy:[a-f0-9]{32}|call:[a-f0-9]{32})$/.test(key)?'/?pinned_news='+encodeURIComponent(key)+'#news':'#news'}
const privateKinds={review:{title:'پاسخ درخواست شما ثبت شد',href:'#review'},appeal:{title:'نتیجه رسیدگی به اعتراض شما آماده است',href:'/account/'},contract:{title:'مهلت قرارداد شما نزدیک است',href:'/account/'},manager_review:{title:'درخواست تازه نیازمند بررسی مدیر است',href:'#review'},manager_appeal:{title:'اعتراض تازه نیازمند بررسی مدیر است',href:'#operations'},referee_assignment:{title:'وظیفه داوری شما تغییر کرد',href:'/account/#referee'},referee_report:{title:'وضعیت بررسی گزارش داوری تغییر کرد',href:'/account/#referee'},manager_match_review:{title:'گزارش مسابقه برای بررسی مدیر ارسال شد',href:'#operations'},manager_lineup_review:{title:'ترکیب تیم برای بررسی مدیر ارسال شد',href:'#operations'},captain_lineup_review:{title:'وضعیت بررسی ترکیب تیم شما تغییر کرد',href:'#operations'}};
function parsePrivateFeed(raw){
 if(!raw||typeof raw!=='object'||!raw.settings||!Array.isArray(raw.items))throw Error('invalid feed');
 const settings={enabled:raw.settings.enabled===true,contractDays:[0,1,3,7].includes(raw.settings.contractDays)?raw.settings.contractDays:0,review:raw.settings.review===true,publicMode:['all','favorite','off'].includes(raw.settings.publicMode)?raw.settings.publicMode:'all',favorite:text(raw.settings.favorite),publicReadIds:Array.isArray(raw.settings.publicReadIds)?[...new Set(raw.settings.publicReadIds.map(Number).filter(x=>Number.isSafeInteger(x)&&x>0))]:[]};
 const seen=new Set(),items=[];
 if(settings.enabled)for(const e of raw.items){if(!e||!Object.hasOwn(privateKinds,e.kind)||!/^([a-z]+:)[a-zA-Z0-9:._-]{1,170}$/.test(e.id)||seen.has(e.id)||!finiteTime(e.createdAt))continue;if(e.kind==='contract'&&!settings.contractDays)continue;if(['review','appeal','manager_review','manager_appeal','referee_report','manager_match_review','manager_lineup_review','captain_lineup_review'].includes(e.kind)&&!settings.review)continue;seen.add(e.id);items.push({id:e.id,kind:e.kind,createdAt:e.createdAt,read:e.read===true,...privateKinds[e.kind]})}
 return {settings,items:items.sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt))};
}
function requestGate(fetcher,clock=()=>globalThis.performance?.now?.()??Date.now(),ttl=20000){
 let running=null,latest=null,completed=-Infinity,generation=0;
 return {invalidate(){generation++;latest=null;running=null;completed=-Infinity},async get(force=false){if(running)return running;if(!force&&latest&&clock()-completed<ttl)return latest;const epoch=generation;let call;call=Promise.resolve().then(fetcher).then(value=>{if(epoch!==generation)throw Error('stale request');latest=value;completed=clock();return value}).catch(e=>{if(epoch===generation){latest=null;completed=-Infinity}throw e}).finally(()=>{if(running===call)running=null});running=call;return call}};
}
/* Browser integration: existing state renderers/routes remain intact and are not sources of official status. */
let ctx={},status=official(null,false),privateFeed=null,privateError='',privateBusy=false,epoch=0,lastKey='',statusGate=null,personalGate=null,attached=false,raf=0,privateStamp='',publicStamp='';
const d=()=>typeof document==='object'?document:null;
function el(tag,cls,content){const x=d().createElement(tag);if(cls)x.className=cls;if(content!==undefined)x.textContent=content;return x}
function link(title,url){const a=el('a','experience-link',title);a.href=url;return a}
function card(title){const x=el('section','experience-card');x.append(el('h3','',title));return x}
function dedupeNewsDOM(doc){const seen=new Set();for(const n of doc.querySelectorAll('#newsList [data-news-key],#callsNews [data-news-key]')){const key=n.dataset.newsKey;if(!key)continue;const duplicate=seen.has(key);seen.add(key);if(duplicate&&!n.hidden){n.hidden=true;n.dataset.experienceDuplicate='yes'}else if(!duplicate&&n.dataset.experienceDuplicate==='yes'){n.hidden=false;delete n.dataset.experienceDuplicate}}}
function newsFromDOM(){const doc=d();if(!doc)return null;dedupeNewsDOM(doc);const pin=doc.querySelector('#leaguePinnedNews:not([hidden]) [data-pinned-key]');if(pin)return{key:pin.dataset.pinnedKey,title:pin.querySelector('strong')?.textContent||'خبر مهم لیگ',pinned:true};const nodes=[...doc.querySelectorAll('#newsList [data-news-key],#callsNews [data-news-key]')];const parseDay=n=>{const s=String(n?.dataset?.newsDate||'').replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)));const m=s.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})/);if(!m)return 0;let [y,mo,da]=m.slice(1).map(Number);if(y>=1900){try{const parts=new Intl.DateTimeFormat('en-US-u-ca-persian',{year:'numeric',month:'numeric',day:'numeric',timeZone:'Asia/Tehran'}).formatToParts(new Date(y+'-'+String(mo).padStart(2,'0')+'-'+String(da).padStart(2,'0')+'T12:00Z'));[y,mo,da]=['year','month','day'].map(k=>Number(parts.find(p=>p.type===k).value))}catch{return 0}}return y*10000+mo*100+da};const a=nodes.filter(n=>!n.hidden&&n.dataset.recruitment!=='true'&&n.dataset.newsTitle).sort((a,b)=>parseDay(b)-parseDay(a))[0];return a?{key:a.dataset.newsKey,title:a.dataset.newsTitle,pinned:false}:null;}
function mount(){const doc=d();if(!doc)return;const notices=doc.querySelector('#noticesPage');if(notices&&!doc.querySelector('#experience-private-notices')){const x=el('section','card glass experience-private');x.id='experience-private-notices';x.hidden=true;notices.prepend(x)}}
/* Keep the original dashboard arrangement and shortcuts. Only authoritative labels and schedule content change. */
function dashboardActive(){return activeData(status,ctx.league)}
function renderDashboard(){const doc=d();if(!doc)return;mount();const dash=doc.querySelector('#dashboardPage');if(!dash||!ctx.league)return;dedupeNewsDOM(doc);
 const st=status,active=dashboardActive(),wasActive=dash.dataset.experienceCurrent==='true';
 dash.dataset.experienceStatus=st.status;dash.dataset.experienceCurrent=String(active);
 const set=(selector,text)=>{const a=doc.querySelector(selector);if(a&&a.textContent!==text)a.textContent=text};
 const historic=st.available&&['closed','archived'].includes(st.status)&&st.id===leagueId(ctx.league);
 const basis=historic?'فصل پایان‌یافته':'آخرین داده ثبت‌شده؛ جاری بودن تأیید نشده';
 const officialLabel=st.available?(active?st.title+' · '+st.label:(st.title?st.title+' · ':'')+st.label):labels.unknown;
 const badge=doc.querySelector('#heroBadges [data-hero-stat="3"]');if(badge){badge.textContent=officialLabel;badge.title=st.updatedAt?'آخرین ثبت رسمی: '+tehranDate(st.updatedAt):''}
 set('#dashboardHeroMain > p',active?'جدول رسمی، نتایج مسابقات، رقابت قهرمانی و آخرین اخبار لیگ؛ همه در یک مرکز.':basis+' · آمار و نتایج قبلی محفوظ است؛ برنامه جاری بدون تأیید رسمی نمایش داده نمی‌شود.');
 for(const [i,full,compact,hfull,hcompact] of [[0,'تیم‌های فعال','تیم‌ها','تیم‌های ثبت‌شده','تیم‌های ثبت‌شده'],[1,'بازیکنان فعال','بازیکنان','بازیکنان ثبت‌شده','بازیکنان ثبت‌شده'],[2,'بالاترین امتیاز فعلی','امتیاز برتر','بالاترین امتیاز ثبت‌شده','امتیاز ثبت‌شده'],[3,'مجموع بودجه تیم‌ها','کل بودجه','بودجه ثبت‌شده تیم‌ها','بودجه ثبت‌شده']]){
   set('#statsGrid [data-mobile-stat="'+i+'"] .ln-stat-full',active?full:hfull);set('#statsGrid [data-mobile-stat="'+i+'"] .ln-stat-compact',active?compact:hcompact);
 }
 set('#dashboardDesktopMetrics .badge:nth-child(1) > span',active?'🏁 بالاترین امتیاز فعلی':'🏁 بالاترین امتیاز ثبت‌شده');
 set('#dashboardDesktopMetrics .badge:nth-child(2) > span',active?'💸 مجموع بودجه تیم‌ها':'💸 بودجه ثبت‌شده تیم‌ها');
 set('#dashboardRaceCard .section-title p',active?'وضعیت فعلی لیگ':'نتیجه و امتیاز ثبت‌شده · '+basis);
 set('#dashboardBudgetCard .section-title p',active?'بودجه مجازی ثبت‌شده · نسبت به بیشترین بودجه':'بودجه مجازی ثبت‌شده · '+basis);
 set('#dashboardWeeklyCard .section-title p',active?'آخرین مسابقات ثبت‌شده':'نتایج ثبت‌شده · برنامه جاری تأیید نشده');
 set('#dashboardSeasonCard .section-title p',active?'فقط داده‌های قطعی نمایش داده می‌شوند':basis);
 set('#dashboardStats .dashboard-stat-block:first-of-type h4',active?'🏆 صدرنشین لیگ':'🏆 صدرنشین فصل ثبت‌شده');
 const blocks=doc.querySelectorAll('#dashboardStats .dashboard-stat-block h4');if(blocks[0])blocks[0].textContent=active?'🏆 صدرنشین لیگ':'🏆 صدرنشین فصل ثبت‌شده';
 const stats=doc.querySelectorAll('#dashboardStats .dashboard-stat-box small');if(stats[1])stats[1].textContent=active?'مسابقات برنامه‌ریزی‌شده':'برنامه‌های ثبت‌شده (غیرجاری)';
 set('#dashboardHighlights > div:first-child h3',active?'منتخبان هفته':'منتخبان ثبت‌شده');
 set('#dashboardHighlights > div:last-child h3',active?'روند پیشرفت تیم‌ها':'روند ثبت‌شده تیم‌ها');
 const captains=doc.querySelector('#captainsList')?.closest('.card')?.querySelector('.section-title p');if(captains)captains.textContent=active?'مرجع ارتباطی تیم‌ها':'کاپیتان‌های ثبت‌شده · '+basis;
 const list=doc.querySelector('#nextMatches');if(list&&typeof window.fixtureCards==='function'){
   if(!active){const terminal=(ctx.league.weeklyFixtures||[]).filter(m=>m&&(!m.seasonId||m.seasonId===leagueId(ctx.league))&&['played','approved','cancelled'].includes(m.status)).slice(-8).reverse();const html=window.fixtureCards(terminal,'برنامه جاری تأیید نشده است؛ نتایج قبلی در آرشیو محفوظ است.');if(list.innerHTML!==html)list.innerHTML=html;list.dataset.experienceHistorical='yes'}
   else if(list.dataset.experienceHistorical==='yes'&&typeof window.upcomingFixtures==='function'){list.innerHTML=window.fixtureCards(window.upcomingFixtures().filter(m=>!m.seasonId||m.seasonId===leagueId(ctx.league)).slice(0,8),'هنوز مسابقه آینده ثبت نشده است.');delete list.dataset.experienceHistorical}
 }
 // Preserve the original hidden/visible layout of the kickoff card, but do not leave a stale countdown.
 const kickoff=doc.querySelector('#nextKickoffPanel');if(kickoff){if(!active){const counter=kickoff.querySelector('#nextKickoffCounter');if(counter){kickoff.replaceChildren(el('div','section-title','مسابقه بعدی'),el('p','muted','برنامه مسابقه بعدی در انتظار تأیید رسمی است.'))}}else if(!wasActive&&typeof window.renderKickoff==='function')window.renderKickoff()}
 if(active!==wasActive&&typeof window.renderFavoriteTeam==='function')window.renderFavoriteTeam();
}
function rpc(name,args){if(!ctx.client||!navigator.onLine)return Promise.reject(Error('offline'));return Promise.resolve(ctx.client.rpc(name,args||{})).then(r=>{if(r?.error)throw r.error;return r?.data})}
function syncPublic(){const p=privateFeed?.settings,k=JSON.stringify([ctx.uid,p?.publicMode,p?.favorite,p?.publicReadIds]);if(k!==publicStamp){publicStamp=k;ctx.onNotices?.()}}
function renderPrivate(){syncPublic();const doc=d();if(!doc)return;mount();const host=doc.querySelector('#experience-private-notices');if(!host)return;host.hidden=!ctx.uid;if(!ctx.uid){host.replaceChildren();privateStamp='';return}const stamp=JSON.stringify([ctx.uid,privateFeed,privateError,privateBusy]);if(stamp===privateStamp&&host.childElementCount)return;privateStamp=stamp;
 const title=el('h3','','اعلان‌های اختصاصی حساب');host.replaceChildren(title);host.append(el('p','experience-private-note','تنظیمات و خوانده‌شدن این اعلان‌ها با حساب شما در دستگاه‌های مختلف هماهنگ می‌شود؛ هیچ پیام خصوصی به دستگاه ارسال نمی‌شود.'));
 if(privateError)host.append(el('p','experience-error',privateError));if(!privateFeed){const b=el('button','soft-btn','تلاش دوباره');b.type='button';b.disabled=privateBusy;b.onclick=()=>void refreshPrivate(true);host.append(b);return}
 const form=el('form','experience-settings'),toggle=el('label'),on=el('input');on.type='checkbox';on.checked=privateFeed.settings.enabled;toggle.append(on,el('span','','اعلان اختصاصی فعال باشد'));
 const reviewLabel=el('label'),review=el('input');review.type='checkbox';review.checked=privateFeed.settings.review;reviewLabel.append(review,el('span','','پاسخ درخواست و اعتراض'));
 const days=el('label'),select=el('select');days.append(el('span','','مهلت هشدار قرارداد'));for(const n of [0,1,3,7]){const opt=el('option','',n===0?'خاموش':n.toLocaleString('fa-IR')+' روز پیش از پایان');opt.value=String(n);select.append(opt)}select.value=String(privateFeed.settings.contractDays);days.append(select);
 const save=el('button','soft-btn','ذخیره تنظیمات حساب');save.type='submit';save.disabled=privateBusy;form.append(toggle,reviewLabel,days,save);form.onsubmit=e=>{e.preventDefault();void mutatePrivate('settings',{enabled:on.checked,review:review.checked,contractDays:Number(select.value)})};host.append(form);
 const list=el('ul','experience-notice-list');privateFeed.items.forEach(n=>{const row=el('li','experience-notice-row');row.append(link(n.title,n.href),el('small','',tehranDate(n.createdAt)));const b=el('button','soft-btn',n.read?'خوانده شد':'علامت خوانده‌شده');b.type='button';b.disabled=n.read||privateBusy;b.onclick=()=>void mutatePrivate('ack',{id:n.id});row.append(b);list.append(row)});host.append(list);if(!privateFeed.items.length)host.append(el('p','','اعلان اختصاصی جدیدی ثبت نشده است.'));
}
async function refreshPrivate(force=false){if(!ctx.uid||!personalGate||privateBusy)return;const e=epoch;privateBusy=true;privateError='';renderPrivate();try{const raw=await personalGate.get(force);if(e===epoch)privateFeed=parsePrivateFeed(raw)}catch{if(e===epoch){privateFeed=null;privateError='دریافت اعلان اختصاصی ممکن نیست؛ هیچ داده خصوصی آفلاین نمایش داده نمی‌شود.'}}finally{if(e===epoch){privateBusy=false;renderPrivate()}}}
async function mutatePrivate(op,args){if(!ctx.uid||privateBusy)return false;const e=epoch;personalGate?.invalidate();privateBusy=true;privateError='';renderPrivate();try{const result=await rpc('league_experience_notice_v1',{op,args});if(e===epoch){privateFeed=parsePrivateFeed(result);personalGate?.invalidate();return true}return false}catch{if(e===epoch){privateFeed=null;privateError='تغییر تأیید نشد؛ وضعیت حساب را تازه‌سازی کنید.'}return false}finally{if(e===epoch){privateBusy=false;renderPrivate()}}}
function schedule(){if(!d()||raf)return;raf=requestAnimationFrame(()=>{raf=0;renderDashboard();renderPrivate()})}
async function refresh(force=false){if(!statusGate||!ctx.client||!navigator.onLine){status=official(null,false);schedule();return}const e=epoch;try{const raw=await statusGate.get(force);if(e===epoch)status=official(raw,navigator.onLine)}catch{if(e===epoch)status=official(null,false)}finally{schedule()}if(ctx.uid)await refreshPrivate(force)}
function update(next={}){if(!d())return;const changed=ctx.client!==next.client||ctx.uid!==next.uid,revisionChanged=ctx.revision!==next.revision;ctx=next;
 if(changed){epoch++;status=official(null,false);privateFeed=null;privateError='';privateBusy=false;statusGate?.invalidate();personalGate?.invalidate();statusGate=requestGate(()=>rpc('league_season_core_view',{id_arg:null}));personalGate=requestGate(()=>rpc('league_experience_notice_v1',{op:'view',args:{}}));}
 if(revisionChanged&&!changed){statusGate?.invalidate();status=official(null,false)}if(next.core&&finiteTime(next.core.server_now)&&(changed||revisionChanged||!status.available)){status=official(next.core,navigator.onLine);schedule();if(ctx.uid)void refreshPrivate(changed||revisionChanged);return}schedule(); if(changed||revisionChanged)void refresh(true);else if(!status.available)void refresh(false);
}
function listen(){if(!d()||attached)return;attached=true;const boot=()=>{mount();const obs=new MutationObserver(schedule);for(const id of ['leaguePinnedNews','newsList','callsNews']){const n=d().getElementById(id);if(n)obs.observe(n,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden']})}};if(d().readyState==='loading')d().addEventListener('DOMContentLoaded',boot,{once:true});else boot();window.addEventListener('offline',()=>{epoch++;status=official(null,false);privateFeed=null;privateBusy=false;privateError='ارتباط برقرار نیست.';statusGate?.invalidate();personalGate?.invalidate();schedule()});const poll=()=>{if(!d().hidden)void refresh(true)};window.addEventListener('online',poll);window.addEventListener('hashchange',()=>{schedule();if(location.hash==='#notices')void refreshPrivate(false)});window.addEventListener('focus',poll);d().addEventListener('visibilitychange',poll);setInterval(()=>{if(!d().hidden&&['','#dashboard','#table','#matches','#seasons','#news','#notices'].includes(location.hash))void refresh(false)},30000);}
return Object.freeze({official,activeData,dashboardActive,nextFixture,standings,newsLink,parsePrivateFeed,requestGate,tehranDay,update,listen,refresh,hasAccount:()=>!!ctx.uid,publicSettings:()=>ctx.uid?privateFeed?.settings||null:null,setPublic:args=>mutatePrivate('public_settings',args),ackPublic:()=>mutatePrivate('ack_public',{})});
});
