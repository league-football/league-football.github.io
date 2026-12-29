/* V47: server-authorized voluntary sporting contracts. */
let c47=null,c47epoch=0,c47busy=false,c47msg='',c47team='all';
const c47status={active:'فعال',ending:'رو به پایان',expired:'منقضی‌شده',season_end:'پایان فصل',terminated:'فسخ توافقی',transferred:'پایان به‌دلیل انتقال',replaced:'تمدید شده'};
const c47dur=d=>d==='season'?'تا پایان فصل':['21','28','35','42','49','56'].includes(String(d))?toFaDigits(Number(d)/7)+' هفته':toFaDigits(d)+' روز';
const c47date=d=>d?displayStoredDate(d):'تا پایان رسمی فصل';
const c47route=()=>location.hash.slice(1).split('/')[0];
// The server supplies inclusive validity dates separately from the signature.
function c47DateRange(x){
 if(x.duration==='season')return {startLabel:'شروع اعتبار',start:c47date(x.start),endLabel:'پایان فصل / قرارداد',end:c47date(x.closed_on||x.end)};
 const start=x.calendar_rule===true?(x.count_start?c47date(x.count_start):'بدون روز قابل‌شمارش'):c47date(x.start);
 const hasInclusive=Object.hasOwn(x,'valid_through');
 const end=hasInclusive?(x.valid_through?c47date(x.valid_through):'بدون روز اعتبار'):c47date(x.closed_on||x.end);
 return {startLabel:x.calendar_rule===true?'شروع شمارش':'شروع اعتبار',start,endLabel:hasInclusive?'آخرین روز اعتبار':'تاریخ انقضا',end};
}
function c47DateNote(x){
 if(!x||!x.start)return '';
 return '<p class="muted">تاریخ تأیید قرارداد: '+esc(c47date(x.start))+(x.closed_on?' · تاریخ خاتمه: '+esc(c47date(x.closed_on)):'')+'</p>';
}
function c47DisplayStatus(x){
 if(!x)return 'ثبت نشده';
 if(['active','ending'].includes(x.status)&&x.duration!=='season'&&x.calendar_rule===true&&x.count_start>c47.today)return 'در انتظار شروع شمارش';
 if(x.status==='ending'&&x.duration!=='season'&&Number(x.duration)===x.remaining_days)return 'فعال';
 return c47status[x.status]||x.status;
}
function c47RefreshDay(){
 if(!c47busy&&c47&&['contracts','profile','contract'].includes(c47route())&&!document.hidden&&c47.today!==todayISO())void c47Load();
}
function c47Reset(){c47epoch++;c47=null;c47msg=''}
function c47Compact(p){
 const history=c47.history.filter(x=>x.player===p.id),c=history.find(x=>x.season===c47.season&&['active','ending'].includes(x.status)),o=c47.offers.find(x=>x.player===p.id),last=c||history[0];
 const label=c?c47DisplayStatus(c):o?'در انتظار تأیید':last?c47DisplayStatus(last):'ثبت نشده';
 const summary=c?'قرارداد با '+c.team+' · '+(c.duration==='season'?'تا پایان فصل':c.end?'تا '+c47DateRange(c).end:c47dur(c.duration)):o?'پیشنهاد قرارداد · '+c47dur(o.duration):'قرارداد فعال ثبت نشده';
 return '<div class="market-player-wrap ln-contract-wrap"><button type="button" class="player-card ln-contract-open" data-c47-profile="'+esc(p.id)+'"><div class="player-top"><div class="avatar" aria-hidden="true">'+esc(String(p.name||'').charAt(0))+'</div><div><h4>'+esc(p.name)+'</h4><div class="muted">تیم '+esc(p.team)+'</div></div></div><div class="price">'+esc(summary)+'</div><div class="meta">'+esc(label)+' · مشاهده قرارداد ←</div></button>'+marketClauseControl(p)+'</div>';
}
function c47PendingLinks(items){
 if(!items.length)return '';
 const links=items.map(o=>{const p=league.players.find(p=>p.id===o.player);return p?'<button type="button" class="soft-btn" data-c47-profile="'+esc(p.id)+'">'+esc(p.name)+' · '+esc(o.kind==='clause'?'تغییر بند فسخ':c47dur(o.duration))+' ←</button>':''}).join('');
 return links?'<div class="card glass c47-pending"><h3>پیشنهادهای در انتظار</h3><p class="muted">برای بررسی پیشنهاد، پرونده بازیکن را باز کنید؛ تأیید فقط توسط مدیر اول انجام می‌شود.</p><div class="c47-pending-links">'+links+'</div></div>':'';
}

const c52Label=a=>a==null?'بدون بند فسخ':toFaDigits(String(a))+' میلیون تومان مجازی';
function c52Amount(value){const raw=englishDigits(value).trim();if(!raw)return null;if(!/^([1-9]|1[0-9]|20)$/.test(raw))throw Error('بند فسخ فقط یکی از اعداد صحیح ۱ تا ۲۰ میلیون است.');return raw}
function c52Input(value){return '<label>بند فسخ (میلیون تومان مجازی)<select name="release_clause"><option value="" '+(value==null?'selected':'')+'>بدون بند فسخ</option>'+Array.from({length:20},(_,i)=>i+1).map(n=>'<option value="'+n+'" '+(value!=null&&Number(value)===n?'selected':'')+'>'+toFaDigits(n)+' میلیون</option>').join('')+'</select><small class="muted">فقط مبلغ صحیح از ۱ تا ۲۰ میلیون</small></label>'}
function c52Consent(){return '<label><input type="checkbox" name="player" required> رضایت داوطلبانه بازیکن تأیید شده است.</label><label><input type="checkbox" name="captain" required> موافقت کاپیتان ثبت شده است.</label>'}
function c47SetupNotice(){
 const live=typeof marketAvailable!=='undefined'&&marketAvailable&&typeof marketData!=='undefined'&&c47?.season===league?.meta?.seasonId?marketData.initial_setup:null;
 const w=live||c47?.initial_setup;if(!w||typeof w.market_open!=='boolean')return '';
 function deadline(raw){
  const d=new Date(raw);if(!raw||!Number.isFinite(d.getTime()))return null;
  const time=new Intl.DateTimeFormat('fa-IR',{timeZone:'Asia/Tehran',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const parts=time.formatToParts(d),midnight=parts.find(p=>p.type==='hour')?.value==='۰۰'&&parts.find(p=>p.type==='minute')?.value==='۰۰';
  const display=midnight?new Date(d.getTime()-60000):d;
  return new Intl.DateTimeFormat('fa-IR',{timeZone:'Asia/Tehran',weekday:'long',day:'numeric',month:'long'}).format(display).replace('،','')+'، ساعت '+time.format(display);
 }
 const extensions=Array.isArray(w.team_extensions)?w.team_extensions.filter(e=>e&&e.open===true&&(c47.admin===true||c47.captain===e.team)):[];
 const general=deadline(w.cutoff_at);
 const base='<p class="notice">'+(w.market_open?(extensions.length?'مهلت عمومی تنظیم قرارداد اولیه پایان یافت. قراردادهای معتبر قبلی به قوت خود باقی‌اند.':'مهلت تنظیم قرارداد اولیه پایان یافت. قراردادهای معتبر قبلی به قوت خود باقی‌اند؛ تمدید و قرارداد پس از انتقال تابع قوانین لیگ است.'):(general?'مهلت تنظیم قرارداد اولیه تا '+esc(general)+' است.':'مهلت تنظیم قرارداد اولیه در دسترس نیست.'))+'</p>';
 return base+extensions.flatMap(e=>{const end=deadline(e.cutoff_at);return end?['<p class="notice" data-contract-team-extension="'+esc(e.team)+'">مهلت تنظیم قرارداد تیم '+esc(e.team)+' تا '+esc(end)+' تمدید شده است.</p>']:[]}).join('');
}
function c47OneStep(p){return c47?.one_step===true&&c47?.can_approve===true&&typeof c47.captain==='string'&&p.team===c47.captain;}
function c47Card(p,profile=false){
 const h=c47.history.filter(x=>x.player===p.id),c=h.find(x=>x.season===c47.season&&['active','ending'].includes(x.status)),last=c||h[0],o=c47.offers.find(x=>x.player===p.id),allowed=!c47.closed&&(c47.admin||c47.captain===p.team);
 const direct=c47OneStep(p), dates=last?c47DateRange(last):null;
 const days=c&&c.duration!=='season'&&Number.isInteger(c.remaining_days)&&c.remaining_days>=0?c.remaining_days:null;
 return '<article class="card glass c47-card"><div class="section-title"><div><h3>'+esc(profile?'قرارداد ورزشی بازیکن':p.name)+'</h3><p>تیم '+esc(p.team)+'</p></div><span class="tag">'+esc(c47DisplayStatus(last))+'</span></div>'+
 (last?'<div class="profile-stats c47-stats"><div class="profile-stat"><span class="muted">مدت</span><b>'+esc(c47dur(last.duration))+'</b></div><div class="profile-stat"><span class="muted">'+esc(dates.startLabel)+'</span><b>'+esc(dates.start)+'</b></div><div class="profile-stat"><span class="muted">'+esc(dates.endLabel)+'</span><b>'+esc(dates.end)+'</b></div>'+(days===null?'':'<div class="profile-stat"><span class="muted">باقی‌مانده</span><b>'+toFaDigits(days)+' روز قابل‌شمارش</b></div>')+'<div class="profile-stat"><span class="muted">بند فسخ</span><b>'+esc(c52Label(last.release_clause))+'</b></div></div>':'<p class="muted">قرارداد تأییدشده‌ای ثبت نشده است؛ عضویت تیم تغییر نمی‌کند.</p>')+
 c47DateNote(last)+'<p class="muted">هر هفته قرارداد شامل ۵ روز عادی لیگ است. پنجشنبه‌ها، جمعه‌ها و تعطیلی‌های رسمی ثبت‌شده در تقویم لیگ در شمارش قرارداد محاسبه نمی‌شوند. شروع شمارش اولین روز قابل‌شمارش و پایان نمایشی آخرین روز اعتبار است. قرارداد از زمان تأیید معتبر است؛ هنگام تمدید، مانده قرارداد قبلی به مدت جدید اضافه می‌شود. قراردادهای فصلی تابع پایان رسمی فصل هستند.</p>'+
 (o?'<p>پیشنهاد در انتظار مدیر اول: '+esc(o.kind==='clause'?'تغییر بند فسخ':c47dur(o.duration))+' · '+esc(c52Label(o.release_clause))+'</p>':'')+
 (allowed&&!o&&(!c||c.duration!=='season')&&typeof marketListing==='function'&&marketListing(p)?'<p class="muted" data-contract-sale-note>بازیکن در لیست فروش است؛ پیشنهاد قرارداد یا تمدید ممکن است. فقط پس از رضایت بازیکن و کاپیتان و تأیید نهایی مدیر، بازیکن خودکار از لیست خارج می‌شود.</p>':'')+
 (allowed&&!o&&(!c||c.duration!=='season')?'<form class="c47-offer" data-player="'+esc(p.id)+'"><label>مدت <select name="duration">'+c47.durations.map(d=>'<option value="'+esc(d)+'" '+(d===c47.durations[0]?'selected':'')+'>'+esc(c47dur(d))+'</option>').join('')+'</select></label>'+c52Input(c?.release_clause)+(direct?c52Consent():'')+'<button class="primary-action" type="submit" '+(c47busy?'disabled':'')+'>'+(direct?(c?'تمدید و تأیید قرارداد':'ثبت و تأیید قرارداد'):(c?'پیشنهاد تمدید':'پیشنهاد قرارداد'))+'</button></form>':'')+
 (allowed&&c&&!o?'<details><summary>افزودن یا تغییر بند فسخ</summary><form class="c47-offer" data-player="'+esc(p.id)+'" data-clause="1">'+c52Input(c.release_clause)+(direct?c52Consent():'')+'<button class="primary-action" type="submit" '+(c47busy?'disabled':'')+'>'+(direct?'ثبت و تأیید بند فسخ':'پیشنهاد تغییر بند فسخ')+'</button></form></details>':'')+
 (c47.admin&&c?'<button class="soft-btn" data-c47-terminate="'+esc(p.id)+'">فسخ با رضایت بازیکن</button>':'')+
 (h.length?'<details><summary>تاریخچه قراردادها</summary>'+h.map(x=>'<p class="muted">'+esc(x.team)+' · '+esc(c47dur(x.duration))+' · '+esc(c52Label(x.release_clause))+' · '+esc(c47DateRange(x).start)+' تا '+esc(c47DateRange(x).end)+' · '+esc(c47DisplayStatus(x))+' · تأیید: '+esc(c47date(x.start))+'</p>').join('')+'</details>':'')+'</article>';
}
function c47Offers(items){return items.length?'<div class="card glass"><h3>پیشنهادهای در انتظار</h3>'+items.map(o=>{const p=league.players.find(p=>p.id===o.player);if(!p)return '';return '<div class="rule-item"><h4>'+esc(p.name)+' · '+esc(o.team)+'</h4><p>'+esc(o.kind==='clause'?'تغییر بند فسخ':c47dur(o.duration))+(o.kind==='clause'?'':o.base?' · تمدید':' · قرارداد جدید')+' · '+esc(c52Label(o.release_clause))+'</p>'+
 (c47.can_approve===true?'<form class="c47-approve" data-offer="'+esc(o.id)+'"><label><input type="checkbox" name="player" required> رضایت داوطلبانه بازیکن تأیید شده است.</label><label><input type="checkbox" name="captain" required> موافقت کاپیتان ثبت شده است.</label><button class="primary-action" type="submit">تأیید نهایی</button></form><button class="soft-btn" data-c47-reject="'+esc(o.id)+'">رد</button>':'')+'<button class="soft-btn" data-c47-cancel="'+esc(o.id)+'">لغو پیشنهاد</button></div>'}).join('')+'</div>':''}
function c47PlanDate(value,today){
 const raw=String(value??'').trim();if(!raw)return null;
 const iso=jalaliToISO(raw);if(!validDay(iso))throw Error('تاریخ شمسی معتبر وارد کنید؛ مانند ۱۴۰۵/۰۹/۲۰.');
 if(iso<=today)throw Error('تاریخ پایان باید بعد از امروز باشد.');
 return iso;
}
function c47Bind(root){
 marketBind(root);
 root.querySelectorAll('[data-c47-profile]').forEach(b=>b.onclick=()=>navigate('contract/'+encodeURIComponent(b.dataset.c47Profile)));
 root.querySelectorAll('.c47-offer[data-player]').forEach(f=>{const input=f.elements.release_clause;input.oninput=()=>input.setCustomValidity('');f.onsubmit=e=>{e.preventDefault();let amount;try{amount=c52Amount(input.value);input.setCustomValidity('')}catch(err){input.setCustomValidity(err.message);input.reportValidity();return}const p=league.players.find(x=>x.id===f.dataset.player);if(!p)return;const clause=f.dataset.clause==='1',payload={player:p.id,release_clause:amount};if(!clause)payload.duration=f.elements.duration.value;if(c47OneStep(p)){if(!f.elements.player?.checked||!f.elements.captain?.checked)return;void c47Action(clause?'sign_clause_once':'sign_once',{...payload,player_consent:true,captain_consent:true})}else void c47Action(clause?'offer_clause':'offer',payload)}});
 root.querySelectorAll('.c47-approve').forEach(f=>f.onsubmit=e=>{e.preventDefault();void c47Action('approve',{offer:f.dataset.offer,player_consent:f.elements.player.checked,captain_consent:f.elements.captain.checked})});
 for(const type of ['reject','cancel'])root.querySelectorAll('[data-c47-'+type+']').forEach(b=>b.onclick=()=>void c47Action(type,{offer:b.getAttribute('data-c47-'+type)}));
 root.querySelectorAll('[data-c47-terminate]').forEach(b=>b.onclick=()=>{if(confirm('درخواست یا رضایت داوطلبانه بازیکن برای فسخ ثبت شده است؟ عضویت تیم تغییر نمی‌کند.'))void c47Action('terminate',{player:b.dataset.c47Terminate,player_consent:true})});
 const form=root.querySelector('#c47Plan');if(form){const input=form.elements.end;const status=root.querySelector('#c47PlanStatus');input.oninput=()=>{input.setCustomValidity('');if(status)status.textContent=''};form.onsubmit=e=>{e.preventDefault();try{const end=c47PlanDate(input.value,c47.today);input.setCustomValidity('');void c47Action('plan',{end})}catch(err){input.setCustomValidity(err.message);if(status)status.textContent=err.message;input.reportValidity()}}};
 const close=root.querySelector('#c47Close');if(close)close.onclick=()=>{if(confirm('بستن قراردادهای فصل غیرقابل بازگشت است؛ جدول و بودجه تغییر نمی‌کند. ادامه می‌دهید؟'))void c47Action('close',{})};
 const refresh=root.querySelector('#c47Refresh');if(refresh)refresh.onclick=()=>void c47Load();
 const team=root.querySelector('#c47Team');if(team)team.onchange=()=>{c47team=team.value;c47Render()};
 if(c47busy)root.querySelectorAll('button,input,select').forEach(x=>x.disabled=true);
}
function c47Render(){
 const route=c47route(),root=route==='contracts'?$('#contractsHost'):route==='profile'?$('#c47Profile'):route==='contract'?$('#contractDetailHost'):null;if(!root)return;
 const msg=c47msg?'<p role="status">'+esc(c47msg)+'</p>':'';
 if(!c47){root.innerHTML=msg+'<p class="muted">'+(preview?'قراردادهای واقعی در پیش‌نمایش غیرفعال هستند.':'در حال دریافت قراردادها…')+'</p><button id="c47Refresh" class="soft-btn">تازه‌سازی</button>';c47Bind(root);return}
 if(route==='profile'||route==='contract'){const p=league.players.find(x=>x.id===root.dataset.player);if(!p){root.innerHTML='<p class="muted">بازیکن پیدا نشد.</p>';return}root.innerHTML=msg+c47SetupNotice()+c47Card(p,route==='profile')+(route==='contract'?marketClauseControl(p):'')+c47Offers(c47.offers.filter(o=>o.player===p.id));c47Bind(root);return}
 const freeView=location.hash==='#contracts/free';const activeIds=new Set(c47.history.filter(x=>x.season===c47.season&&['active','ending'].includes(x.status)).map(x=>x.player));const list=league.players.filter(p=>(c47team==='all'||p.team===c47team)&&(!freeView||!activeIds.has(p.id)));
 root.innerHTML='<div class="card glass"><div class="section-title"><div><h3>'+(freeView?'بررسی وضعیت بازیکنان آزاد':'مرکز قراردادهای لیگ')+'</h3><p>فصل '+esc(c47.season)+' · '+esc(c47.admin?'مدیر':c47.captain?'کاپیتان تیم '+c47.captain:'مشاهده عمومی')+'</p></div><button id="c47Refresh" class="soft-btn">تازه‌سازی</button></div><p class="muted">قراردادها ورزشی و داوطلبانه‌اند؛ بدون جریمه یا پرداخت واقعی. عضویت و حق خروج از لیگ محفوظ است.</p><p class="muted">هر هفته قرارداد شامل ۵ روز عادی لیگ است. پنجشنبه‌ها، جمعه‌ها و هر روز تعطیلی رسمی ثبت‌شده در تقویم لیگ جزو مدت قراردادهای روزشمار نیستند. مدت باقی‌مانده و تاریخ پایان روی سرور به صورت خودکار محاسبه می‌شوند؛ قراردادهای تا پایان فصل مطابق پایان رسمی فصل هستند.</p><span class="tag">'+(c47.closed?'فصل بسته شده':'فصل فعال')+'</span> <span class="tag">'+esc(c47.durations.map(c47dur).join('، '))+'</span>'+msg+c47SetupNotice()+(freeView?'<div class="notice">فهرست رسمی بازیکنان آزاد در داده فعلی تعریف نشده است. موارد زیر فقط بازیکنان منتشرشده بدون قرارداد فعال ثبت‌شده در فصل هستند؛ این وضعیت به معنی آزاد بودن، امکان انتقال یا تغییر عضویت تیم نیست. <a class="soft-btn" href="#contracts">همه قراردادها</a></div>':'')+
 (c47.admin&&!c47.closed?'<form id="c47Plan" class="c47-offer"><label>پایان برنامه‌ریزی‌شده (شمسی) <input name="end" type="text" inputmode="numeric" dir="ltr" autocomplete="off" maxlength="10" placeholder="۱۴۰۵/۰۹/۲۰" value="'+esc(jalaliInput(c47.planned_end)||'')+'"><small class="muted">سال/ماه/روز؛ خالی = بدون تاریخ مشخص</small><span id="c47PlanStatus" role="status"></span></label><button class="soft-btn" type="submit">ثبت تاریخ</button></form><button id="c47Close" class="soft-btn">بستن رسمی قراردادهای فصل</button>':'')+
 '<label>تیم <select id="c47Team"><option value="all">همه تیم‌ها</option>'+league.teams.map(t=>'<option value="'+esc(t.name)+'" '+(c47team===t.name?'selected':'')+'>'+esc(t.name)+'</option>').join('')+'</select></label></div>'+c47PendingLinks(c47.offers)+'<div class="card glass"><div class="players-grid" style="margin-top:16px">'+(list.length?list.map(c47Compact).join(''):'<p>بازیکنی برای نمایش وجود ندارد.</p>')+'</div></div>';c47Bind(root);
}
async function c47Load(){
 if(!['contracts','profile','contract'].includes(c47route())||!state)return;const epoch=++c47epoch,uid=session?.user?.id||null;
 c47=null;c47Render();if(preview||!client)return;
 try{const {data,error}=await client.rpc('league_contracts_view');if(error||!data||!Array.isArray(data.history)||!Array.isArray(data.offers)||!Array.isArray(data.durations))throw Error('دریافت ناموفق');if(epoch!==c47epoch||uid!==(session?.user?.id||null))return;c47=data;c47msg='';}
 catch{if(epoch!==c47epoch)return;c47msg='ارتباط با بخش قراردادها برقرار نیست؛ دوباره تلاش کنید.'}if(epoch===c47epoch)c47Render();
}
async function c47Action(action,payload){
 if(c47busy||preview||!client||passwordSetup||!session)return;c47busy=true;c47msg='';c47Render();
 let msg='';try{connectionGuard('league');const {data,error}=await client.rpc('league_contracts_action',{action,payload});if(error||!data?.ok)throw Error(error?.message||data?.message||'ثبت ناموفق');if(['approve','sign_once'].includes(action)&&typeof refreshMarket==='function')await refreshMarket();msg=action==='sign_clause_once'?'بند فسخ ثبت و تأیید شد.':action==='sign_once'?'قرارداد ثبت و تأیید شد.':['offer','offer_clause'].includes(action)?'پیشنهاد ثبت شد؛ در انتظار تأیید مدیر اول.':'عملیات ثبت شد.'}
 catch(e){msg=connectionProblem(e)?'ارتباط قطع شد؛ نتیجه را با تازه‌سازی بررسی کنید. عملیات خودکار تکرار نمی‌شود.':String(e.message||'عملیات ناموفق').slice(0,220);}
 finally{c47busy=false;await c47Load();c47msg=msg;c47Render()}
}
function c47Profile(p){const host=$('#profileContent');if(!host)return;const node=document.createElement('div');node.id='c47Profile';node.dataset.player=p.id;host.append(node);void c47Load();}

function c47OpenDetail(id){const host=$('#contractDetailHost');let pid;try{pid=decodeURIComponent(id||'')}catch{pid=''}const p=league.players.find(x=>x.id===pid);if(!p){host.dataset.player='';host.innerHTML='<p class="muted">بازیکن پیدا نشد.</p>';return}host.dataset.player=p.id;void c47Load();}

// Refresh the server-calculated dates on a Tehran day change or return to the tab.
if(typeof document!=='undefined'){document.addEventListener('visibilitychange',c47RefreshDay);setInterval(c47RefreshDay,60000);}
