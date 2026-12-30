const CONFIG={"url":"https://tzcmwolpvoygelavuxwz.supabase.co","anonKey":"sb_publishable_hMB2y-crpSpao8340NlDTQ_XrzVu_0j"};
(function portal(){
 const $=id=>document.getElementById(id);
 const root=$('root'),status=$('status');
 const api=window.supabase.createClient(CONFIG.url,CONFIG.anonKey,{auth:{detectSessionInUrl:false,flowType:'implicit'}});
 const labels={offer:'پیشنهاد پیوستن به تیم',appeal_referee:'اعتراض به داوری',appeal_result:'اعتراض به نتیجه مسابقه',renew:'درخواست تمدید قرارداد',release:'درخواست بررسی فسخ قرارداد',message:'درخواست خصوصی',pending:'در انتظار بررسی',accepted:'پذیرفته شده برای بررسی',rejected:'رد شده',interested:'علاقه‌مند',declined:'عدم تمایل',played:'برگزار شده',scheduled:'برنامه‌ریزی شده',cancelled:'لغو شده'};
 const durations={'21':'۳ هفته','28':'۴ هفته','35':'۵ هفته','42':'۶ هفته','49':'۷ هفته','56':'۸ هفته',season:'تا پایان فصل'};
 const durationLabel=d=>durations[d]||(/^\d+$/.test(String(d))?fa(d)+' روز':String(d??''));
 const fa=x=>String(x??'—').replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d]);
 const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const opt=(v,l)=>`<option value="${esc(v)}">${esc(l)}</option>`;
 const normalizeName=x=>String(x??'').normalize('NFKC').replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/[\u200c\u200d\u0640\u064b-\u065f]/g,'').trim().replace(/\s+/g,' ').toLocaleLowerCase('fa');
 const day=x=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(x||''))return '—';try{return new Intl.DateTimeFormat('fa-IR-u-ca-persian',{year:'numeric',month:'long',day:'numeric',timeZone:'Asia/Tehran'}).format(new Date(x+'T12:00:00Z'))}catch{return '—'}};
 let me=null,working=false,epoch=0,mode='player',activeUser=null,activeAlias='';
 function message(t,err=false){status.textContent=t;status.className=err?'error':'status'}
 function errorMessage(e){if(e?.code==='42501')return 'نشست ورود یا مجوز کافی نیست.';if(e?.status===429)return 'تعداد تلاش‌ها زیاد است. بعداً امتحان کنید.';const m=String(e?.message||'');if(m.includes('referee recruitment is closed'))return 'در حال حاضر ثبت درخواست داوری بسته است.';if(m.includes('invalid date range'))return 'زمان پایان فراخوان باید بعد از زمان شروع باشد.';if(m.includes('retry after 24 hours'))return 'درخواست مجدد پس از ۲۴ ساعت امکان‌پذیر است.';if(m.includes('no pending application')||m.includes('no approved application'))return 'وضعیت درخواست تغییر کرده است. تازه‌سازی کنید.';if(m.includes('invalid team'))return 'تیم مقصد معتبر نیست.';if(m.includes('invalid contract terms'))return 'مدت یا بند فسخ معتبر نیست.';if(m.includes('invalid match'))return 'مسابقه معتبر نیست.';if(m.includes('invalid contract'))return 'قرارداد فعال معتبر نیست.';if(m.includes('daily request limit'))return 'سقف درخواست روزانه تکمیل شده است.';if(m.includes('confirm preview'))return 'متن تغییر کرده است؛ پیش‌نمایش جدید بگیرید.';if(m.includes('reason required'))return 'دلیل باید حداقل پنج نویسه داشته باشد.';return 'عملیات انجام نشد. اتصال، اطلاعات ورودی یا مجوز را بررسی کنید.'}
 async function rpc(op,args={}){const r=await api.rpc('league_player_account_v1',{op,args});if(r.error)throw r.error;return r.data}
 function task(fn){return async e=>{e?.preventDefault();if(working)return;working=true;try{await fn(e)}catch(e){message(errorMessage(e),true)}finally{working=false}}}

 function loginAddress(x){const v=String(x||'').trim().toLowerCase();return /^[a-z][a-z0-9._-]{2,23}$/.test(v)?v+'@league-player.example.com':v}
 async function enrollAdmin(op,args={}){const r=await api.rpc('league_player_enroll_admin',{op,args});if(r.error)throw r.error;return r.data}
 function activationScreen(){
  epoch++;activeUser=null;me=null;root.innerHTML='<section class="card"><h2>ساخت حساب با کد دعوت</h2><p>اگر حساب قبلی (مثلاً کاپیتان یا مدیر) دارید، به ورود برگردید و با همان حساب درخواست اتصال بدهید. این فرم فقط برای دعوت ساخت حساب جدید است.</p><form id="activateNew"><label>کد یک‌بارمصرف<input name="code" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="48" minlength="48" pattern="[a-f0-9]{48}" required></label><label>رمز شخصی<input name="password" type="password" autocomplete="new-password" minlength="12" maxlength="72" required></label><label>تکرار رمز<input name="confirm" type="password" autocomplete="new-password" minlength="12" maxlength="72" required></label><label class="checkline"><input type="checkbox" name="consent" required> این کد متعلق به خودم است و می‌خواهم حساب لیگ را فعال کنم.</label><button>فعال‌سازی حساب</button></form><button type="button" class="secondary" id="backLogin">بازگشت به ورود</button><p class="muted">رمز را به شخص دیگری ندهید. حساب‌های بدون ایمیل بازیابی رمز ایمیلی ندارند؛ اگر رمز را فراموش کردید از مدیر اصلی کد بازیابی بگیرید.</p></section>';
  $('backLogin').onclick=()=>{if(!working){message('');login()}};
  $('activateNew').onsubmit=task(async e=>{
   const d=new FormData(e.target),password=String(d.get('password')),code=String(d.get('code')).trim().toLowerCase();
   if(password!==String(d.get('confirm'))||password.length<12||new TextEncoder().encode(password).length>72){message('رمز و تکرار آن باید یکسان باشند؛ حداقل ۱۲ نویسه و حداکثر ۷۲ بایت.',true);return}
   const form=e.target;const submit=form.querySelector('button');submit.disabled=true;
   try{
    const response=await fetch(CONFIG.url+'/functions/v1/player-invitation-activate',{method:'POST',headers:{'Content-Type':'application/json','apikey':CONFIG.anonKey},body:JSON.stringify({code,password,consent:d.get('consent')==='on'}),cache:'no-store',credentials:'omit'});
    const result=await response.json();
    if(!response.ok||result.ok!==true){
     form.reset();message(result.error==='invalid_or_used_code'?'کد نامعتبر، مصرف‌شده، منقضی یا مخصوص اتصال حساب قبلی است.':result.error==='activation_uncertain'?'نتیجه فعال‌سازی قطعی نیست. با نام کاربری داده‌شده امتحان کنید و در صورت نیاز با صادرکننده مجاز تماس بگیرید.':'فعال‌سازی انجام نشد. از صادرکننده مجاز کمک بگیرید.',true);return
    }
    const username=String(result.login_name||'');if(!/^p-[0-9a-f]{16}$/.test(username))throw Error('invalid username');
    form.reset();const logged=await api.auth.signInWithPassword({email:loginAddress(username),password});
    if(logged.error){login();$('login').elements.email.value=username;message('حساب ایجاد شد. نام کاربری شما: '+username+' — با رمز شخصی خود وارد شوید.');return}
    await refresh();message((me?.linked?'حساب فعال شد. ':'حساب ثبت شد و در انتظار تأیید مستقل هویت است. ')+'نام کاربری خود را نگه دارید: '+username)
   }finally{submit.disabled=false}
  });
 }
 function reviewQueueMarkup(data,players){
 const pending=players.filter(p=>p.status==='pending_verification');
 return '<section class="reviewQueue"><h3>درخواست‌های اتصال در انتظار بررسی <span class="tag">'+fa(pending.length)+'</span></h3>'+
 '<p class="muted">هر درخواست فقط یک تأیید نهایی نیاز دارد. مدیر صادرکننده دعوت یا مدیر واجد شرایط دیگر می‌تواند درخواست را نهایی کند؛ صاحب حساب نمی‌تواند درخواست خودش را تأیید کند.</p>'+
 (!data.reviewer_configured?'<div class="reviewNotice"><strong>تأیید نهایی در دسترس نیست</strong><p>هیچ مدیر واجد شرایط فعالی برای تأیید وجود ندارد. درخواست‌ها محفوظ می‌مانند.</p></div>':'')+
 (pending.length?pending.map(p=>'<article class="reviewRow"><h4>'+esc(p.name)+' — '+esc(p.team)+'</h4><p>نوع حساب: '+(p.account_kind==='existing'?'حساب قبلی':p.account_kind==='new'?'حساب جدید':'ثبت‌نام')+'</p>'+
 '<span class="tag">پرونده هنوز متصل نشده</span>'+
 (p.own_pending?'<p>درخواست خود شماست. مدیر دیگر باید مالکیت پرونده را تأیید کند. نیازی به ثبت‌نام دوباره نیست.</p>':p.can_finalize?'<p>این درخواست با یک تأیید نهایی از حساب شما تکمیل می‌شود.</p>':p.can_precheck?'<p>بررسی اولیه به‌تنهایی حساب را فعال نمی‌کند؛ یک مدیر واجد شرایط باید تأیید نهایی کند.</p>':'<p>این حساب مجاز به نهایی کردن این درخواست نیست. مدیر واجد شرایط می‌تواند آن را با یک تأیید نهایی تکمیل کند.</p>')+
 (p.manager_reviewed?'<p class="muted">بررسی اولیه قبلی ثبت شده، اما تأیید نهایی انجام نشده است.</p>':'')+
 (p.can_finalize&&!p.own_pending?'<form data-finalize="'+esc(p.id)+'"><label class="checkline"><input type="checkbox" name="consent" required> هویت واقعی بازیکن، مالکیت حساب و رضایت بازیکن را بررسی و تأیید کردم.</label><button>تأیید نهایی و اتصال پرونده</button></form>':'')+'</article>').join(''):'<p>درخواست منتظر بررسی وجود ندارد.</p>')+'</section>';
}

 async function enrollmentPanel(){
  const target=$('enrollmentPanel');if(!target)return;const stamp=epoch;
  target.textContent='در حال دریافت وضعیت حساب‌ها…';
  let data;try{data=await enrollAdmin('list')}catch(e){if(root.contains(target))target.textContent=e?.code==='42501'?'این حساب مجوز مشاهده وضعیت ثبت‌نام را ندارد.':'دریافت وضعیت ثبت‌نام ناموفق بود. دکمه تازه‌سازی را بزنید.';return}
  if(stamp!==epoch||!root.contains(target))return;
  const labels={ready:'آماده صدور دعوت',issued:'دعوت صادر شده',reserved:'در حال فعال‌سازی',pending_verification:'در انتظار تأیید هویت',linked:'فعال'};
  const players=Array.isArray(data.players)?data.players:[];
  target.innerHTML=reviewQueueMarkup(data,players)+'<h3>وضعیت ثبت‌نام بازیکنان</h3><p>تعداد پرونده‌ها: '+fa(players.length)+' · فعال: '+fa(players.filter(p=>p.status==='linked').length)+'</p>'+
   '<p class="muted">'+(data.can_issue?'کد دعوت یک‌بارمصرف و معتبر تا ۲۴ ساعت است. فقط پس از رضایت بازیکن، خصوصی به خودش تحویل دهید. دعوت مدیر به‌تنهایی دسترسی به پرونده را فعال نمی‌کند.':'این حساب مجوز بررسی و تأیید نهایی درخواست‌های واجد شرایط را دارد. صدور کد دعوت همچنان در اختیار مدیر اصلی است.')+'</p>'+
   (data.can_issue?'<form id="newIssue"><h3>۱. نام بازیکن را وارد کنید</h3><label>جستجوی نام و نام خانوادگی<input id="playerQuery" type="search" autocomplete="off" placeholder="نام بازیکن..." maxlength="100"></label><label>انتخاب پرونده دقیق<select name="player_id" id="issuePlayer" required><option value="">ابتدا بازیکن را انتخاب کنید</option></select></label><div id="selectedPlayer" class="selectedPlayer" aria-live="polite">بازیکنی انتخاب نشده است.</div><h3>۲. نوع حساب</h3><label><select name="account_kind" id="issueKind" required><option value="">نوع حساب را مشخص کنید</option><option value="new">بازیکن حساب قبلی ندارد؛ ثبت‌نام جدید</option><option value="existing">حساب قبلی دارد (مثلاً کاپیتان یا مدیر)</option></select></label><p id="issueHint" class="muted"></p><h3>۳. صدور کد</h3><label class="checkline"><input type="checkbox" name="consent" required> بازیکن خودش درخواست اتصال داده و کد فقط خصوصی به او تحویل می‌شود.</label><button id="issueButton" disabled>صدور کد دعوت بازیکن</button></form><div id="issuedCard" class="selectedPlayer" hidden><h3>کد صادر شد</h3><p id="issuedFor"></p><pre id="newCode"></pre><button type="button" class="secondary" id="copyInvite">کپی کد دعوت</button><small id="issueExpiry"></small></div>':'')+
'<div class="enrollmentList">'+players.map(p=>'<article><b>'+esc(p.name)+'</b><span class="tag">'+esc(labels[p.status]||p.status)+'</span><p>'+esc(p.team)+' · نام کاربری: <bdi dir="ltr">'+esc(p.login_name)+'</bdi></p></article>').join('')+'</div>';
  if(me?.admin&&data.can_issue){
   const recoveryBox=document.createElement('details');recoveryBox.className='account-action-item';
   const eligibleRecovery=players.filter(p=>p.status==='linked');
   recoveryBox.innerHTML='<summary>🔑 بازیابی رمز حساب فعال</summary><div class="account-action-body"><p>ویژه بازیکنان دارای حساب بدون ایمیل. حساب قبلی، پرونده و کاپیتانی حذف نمی‌شوند. فقط پس از احراز هویت و رضایت همان بازیکن کد صادر کنید.</p><form id="issueRecoveryCode"><label>بازیکن<select name="player_id" required><option value="">انتخاب بازیکن</option>'+eligibleRecovery.map(p=>opt(p.id,p.name+' — '+p.team)).join('')+'</select></label><label class="checkline"><input type="checkbox" name="consent" required> هویت و رضایت بازیکن را تأیید کردم؛ کد فقط خصوصی به خودش تحویل داده می‌شود.</label><button>صدور کد بازیابی</button></form><div id="recoveryCodeBox" hidden><p id="recoveryFor"></p><pre id="recoveryCode" dir="ltr"></pre><button id="copyRecoveryCode" class="secondary" type="button">کپی کد</button><small>کد فقط یک بار قابل استفاده است؛ خصوصی و فوری به صاحب حساب تحویل دهید.</small></div></div>';
   target.prepend(recoveryBox);
   const f=recoveryBox.querySelector('form'),out=recoveryBox.querySelector('#recoveryCodeBox'),value=recoveryBox.querySelector('#recoveryCode');
   const clear=()=>{out.hidden=true;value.textContent=''};f.addEventListener('change',clear);
   recoveryBox.querySelector('#copyRecoveryCode').onclick=task(async()=>{if(value.textContent)await navigator.clipboard.writeText(value.textContent)});
   f.onsubmit=task(async e=>{
    const d=new FormData(e.target),p=eligibleRecovery.find(x=>x.id===d.get('player_id'));if(!p||d.get('consent')!=='on')return;clear();
    const session=await api.auth.getSession(),token=session.data?.session?.access_token;if(!token)throw Error('no session');
    const r=await fetch(CONFIG.url+'/functions/v1/player-password-recovery',{method:'POST',headers:{'Content-Type':'application/json','apikey':CONFIG.anonKey,'Authorization':'Bearer '+token},body:JSON.stringify({player_id:p.id,consent:true}),cache:'no-store',credentials:'omit'}),v=await r.json().catch(()=>({}));
    if(stamp!==epoch||!root.contains(target))return;
    if(!r.ok||v.ok!==true||typeof v.code!=='string'||!/^[A-Za-z0-9_-]{40,128}$/.test(v.code)){message('کد صادر نشد. وضعیت حساب، مجوز مدیر یا محدودیت زمانی را بررسی کنید.',true);return}
    value.textContent=v.code;recoveryBox.querySelector('#recoveryFor').textContent=p.name+' — '+p.team;out.hidden=false;f.elements.consent.checked=false;message('کد بازیابی صادر شد. فقط خصوصی به خود بازیکن بدهید.');
   });
  }
  target.querySelectorAll('[data-finalize]').forEach(form=>form.onsubmit=task(async e=>{
   const d=new FormData(e.target);
   if(d.get('consent')!=='on')return;
   const result=await enrollAdmin('approve',{player_id:form.dataset.finalize,consent:true});
   if(stamp!==epoch||!root.contains(target))return;
   if(result.status!=='linked')throw Error('unexpected review status');
   message('تأیید نهایی انجام شد و پرونده متصل شد.');
   await enrollmentPanel();
  }));
  if(data.can_issue&&$('newIssue')){
   const form=$('newIssue'),query=$('playerQuery'),select=$('issuePlayer'),kind=$('issueKind'),info=$('selectedPlayer'),hint=$('issueHint'),button=$('issueButton'),consent=form.elements.consent,eligible=players.filter(p=>p.status==='ready'||p.status==='issued');
   let lastCode='';
   function clearIssued(){lastCode='';$('issuedCard').hidden=true;$('newCode').textContent='';$('issuedFor').textContent='';$('issueExpiry').textContent=''}
   function updateSelection(){const p=eligible.find(p=>p.id===select.value);info.textContent=p?'پرونده انتخاب‌شده: '+p.name+' | تیم: '+p.team+' | '+(p.status==='issued'?'دعوت قبلی صادر شده':'آماده صدور دعوت'):'بازیکنی انتخاب نشده است.';hint.textContent=kind.value==='existing'?'بازیکن با همان ایمیل یا نام کاربری و رمز قبلی وارد شود و کد ۲۴ ساعته را در «اتصال حساب فعلی» ثبت کند. نقش کاپیتان یا مدیر عوض نمی‌شود.':kind.value==='new'?'بازیکن با کد، حساب جدید و رمز خودش را می‌سازد.':'نوع حساب را انتخاب کنید.';button.disabled=!p||!kind.value||!consent.checked}
   function filterPlayers(){const prev=select.value,q=normalizeName(query.value),items=eligible.filter(p=>!q||normalizeName(p.name+' '+p.team).includes(q));select.innerHTML='<option value="">'+(items.length?'انتخاب پرونده بازیکن':'بازیکنی پیدا نشد')+'</option>'+items.map(p=>opt(p.id,p.name+' — '+p.team)).join('');if(items.some(p=>p.id===prev))select.value=prev;else if(q&&items.length===1)select.value=items[0].id;clearIssued();updateSelection()}
   query.oninput=filterPlayers;select.onchange=()=>{clearIssued();updateSelection()};kind.onchange=()=>{clearIssued();updateSelection()};consent.onchange=updateSelection;filterPlayers();
   $('copyInvite').onclick=task(async()=>{if(!lastCode)return;try{await navigator.clipboard.writeText(lastCode);message('کد کپی شد؛ فقط خصوصی به همان بازیکن بدهید.')}catch{message('کپی خودکار ممکن نیست؛ کد را انتخاب و کپی کنید.',true)}});
   form.onsubmit=task(async e=>{
   const f=e.target,d=new FormData(f),p=eligible.find(x=>x.id===String(d.get('player_id')));if(!p||!['new','existing'].includes(String(d.get('account_kind')))||d.get('consent')!=='on')return;clearIssued();const result=await enrollAdmin('issue',{player_id:p.id,account_kind:String(d.get('account_kind')),consent:true});
   if(stamp!==epoch||!root.contains(target))return;
   const box=$('newCode');lastCode=String(result.code||'');if(!/^[a-f0-9]{48}$/.test(lastCode))throw Error('invalid invitation');$('issuedFor').textContent=p.name+' — '+p.team+(result.account_kind==='existing'?' | حساب قبلی':' | حساب جدید');box.textContent=lastCode;$('issuedCard').hidden=false;$('issueExpiry').textContent='اعتبار: ۲۴ ساعت از لحظه صدور. '+(result.account_kind==='existing'?'با حساب فعلی وارد شوید.':'نام کاربری حساب جدید: '+result.login_name)+'؛ کد را خصوصی تحویل دهید. اتصال پرونده پس از تأیید مستقل هویت انجام می‌شود.';p.status='issued';consent.checked=false;updateSelection();message('کد دعوت صادر شد؛ فقط به خود بازیکن بدهید.')
  });
  }
 }

 function recoveryScreen(){
  epoch++;activeUser=null;me=null;
  root.innerHTML='<section class="card"><h2>بازیابی رمز با کد یک‌بارمصرف</h2><p>کد بازیابی را خصوصی از مدیر اصلی دریافت کنید. حساب، پرونده و نقش‌های قبلی بدون تغییر باقی می‌مانند.</p><form id="recoverPassword"><label>کد بازیابی<input name="code" dir="ltr" autocomplete="off" autocapitalize="off" spellcheck="false" minlength="40" maxlength="128" required></label><label>رمز شخصی جدید<input name="password" type="password" autocomplete="new-password" minlength="12" maxlength="72" required></label><label>تکرار رمز جدید<input name="confirm" type="password" autocomplete="new-password" minlength="12" maxlength="72" required></label><label class="checkline"><input type="checkbox" name="consent" required> این حساب و کد متعلق به خودم است.</label><button>تغییر رمز</button></form><button type="button" class="secondary" id="backFromRecovery">بازگشت به ورود</button></section>';
  $('backFromRecovery').onclick=()=>{if(!working){message('');login()}};
  $('recoverPassword').onsubmit=task(async e=>{
   const form=e.target,d=new FormData(form),code=String(d.get('code')||'').trim(),password=String(d.get('password')||'');
   if(!/^[A-Za-z0-9_-]{40,128}$/.test(code)||password!==String(d.get('confirm'))||password.length<12||new TextEncoder().encode(password).length>72||d.get('consent')!=='on'){message('کد و رمز جدید را بررسی کنید. حداقل ۱۲ نویسه و حداکثر ۷۲ بایت.',true);return}
   const recovery=window.supabase.createClient(CONFIG.url,CONFIG.anonKey,{auth:{storageKey:'tfk-recovery-temporary',persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
   form.reset();let changed=false;
   try{
    const v=await recovery.auth.verifyOtp({token_hash:code,type:'recovery'}),u=v.data?.user;
    if(v.error||!v.data?.session||!u?.id||u.app_metadata?.league_admin===true||u.app_metadata?.league_player_alias!==true||!String(u.email||'').endsWith('@league-player.example.com')){message('کد نامعتبر، مصرف‌شده یا منقضی است. از مدیر کد جدید بگیرید.',true);return}
    const result=await recovery.auth.updateUser({password});
    if(result.error||result.data?.user?.id!==u.id){message('تغییر رمز انجام نشد؛ برای تلاش مجدد از مدیر کد تازه دریافت کنید.',true);return}
    changed=true;
    const signedOut=await recovery.auth.signOut({scope:'global'});
    login();message(signedOut.error?'رمز جدید ثبت شد؛ بررسی خروج نشست‌های قبلی کامل نشد. با رمز جدید وارد شوید.':'رمز جدید ثبت شد و نشست‌های قبلی پایان یافتند. با همان نام کاربری و رمز جدید وارد شوید.');
   }finally{if(!changed)try{await recovery.auth.signOut({scope:'local'})}catch{}}
  });
 }
 function login(){epoch++;activeUser=null;me=null;mode='player';root.innerHTML=`<section class="card"><h2>ورود به حساب اختصاصی</h2><p>بازیکنان با نام کاربری و رمز خود وارد می‌شوند. حساب‌های قبلی همچنان با ایمیل کار می‌کنند.</p><form id="login"><label>نام کاربری یا ایمیل<input name="email" type="text" autocomplete="username" autocapitalize="off" spellcheck="false" maxlength="254" required></label><label>رمز عبور<input name="password" type="password" autocomplete="current-password" maxlength="128" required></label><button>ورود</button></form><button type="button" class="secondary" id="startActivation">فعال‌سازی با کد (بدون ایمیل)</button><button type="button" class="secondary" id="startRecovery">بازیابی رمز با کد</button><a href="/#admin">ورود و بازیابی رمز حساب‌های ایمیلی در سایت اصلی</a><p class="muted">اگر حساب قبلی دارید، با همان حساب وارد شوید و دعوت اتصال دریافت کنید. فقط بازیکنانی که حساب ندارند از ساخت حساب جدید استفاده کنند.</p></section>`;$('startActivation').onclick=()=>{if(!working){message('');activationScreen()}};$('startRecovery').onclick=()=>{if(!working){message('');recoveryScreen()}};$('login').onsubmit=task(async e=>{const d=new FormData(e.target);const r=await api.auth.signInWithPassword({email:loginAddress(d.get('email')),password:d.get('password')});if(r.error)throw r.error;await refresh();if(me)message('ورود موفق')})}
 async function refresh(){const stamp=++epoch;const u=await api.auth.getUser();if(stamp!==epoch)return;if(u.error||!u.data.user){if(location.hash==='#activate'){activationScreen()}else login();return}let v;try{v=await rpc('view')}catch(e){if(stamp!==epoch)return;if(e?.code!=='42501')throw e;me=null;activeUser=u.data.user.id;root.innerHTML='<section class="card"><h2>دسترسی حساب فعال نیست</h2><p>ممکن است دسترسی حساب اختصاصی متوقف شده یا نشست نیازمند ورود مجدد باشد.</p><button id="retryAccount" class="secondary">بررسی مجدد</button><button id="exitAccount">خروج</button></section>';$('retryAccount').onclick=task(refresh);$('exitAccount').onclick=task(async()=>{await api.auth.signOut({scope:'local'});login()});return}if(stamp!==epoch)return;activeUser=u.data.user.id;activeAlias=u.data.user.app_metadata?.league_player_alias===true&&String(u.data.user.email||'').endsWith('@league-player.example.com')?u.data.user.email.split('@')[0]:'';me=v;
 let roleCheck;try{roleCheck=await api.rpc('league_ops_role')}catch{}if(stamp!==epoch)return;
 me.referee=!roleCheck?.error&&roleCheck?.data?.referee===true;
 if(me.linked){try{const summary=await api.rpc('league_season2_account_view_v1',{role_arg:'player'});if(stamp!==epoch)return;if(!summary.error&&summary.data?.role==='player'){me.season2Account=summary.data;me.contracts=Array.isArray(summary.data.contracts)?summary.data.contracts:[];if(summary.data.normalized===true){me.fixtures=Array.isArray(summary.data.fixtures)?summary.data.fixtures:[];if(me.profile)me.profile={...me.profile,team:summary.data.team||'بدون تیم'};}}}catch{if(stamp!==epoch)return}}
 if(location.hash==='#referee'&&(me.linked||me.admin||me.referee))mode='referee';render()}
 function requestList(ownOnly=false){const list=(me.requests||[]).filter(r=>ownOnly?r.own:mode==='captain'?(r.own||r.kind==='offer'):true);return list.length?list.map(r=>`<article><b>${esc(labels[r.kind]||r.kind)}</b><span class="tag">${esc(labels[r.status]||r.status)}</span><pre>${esc(r.letter)}</pre>${r.captain_reply?`<p>پاسخ کاپیتان: ${esc(labels[r.captain_reply])}</p>`:''}${r.decision?`<p>نتیجه بررسی: ${esc(r.decision)}</p>`:''}${!ownOnly&&r.can_reply&&mode==='captain'?`<div class="row"><button data-reply="interested" data-id="${esc(r.id)}">علاقه‌مندم</button><button class="secondary" data-reply="declined" data-id="${esc(r.id)}">عدم تمایل</button></div>`:''}${!ownOnly&&r.can_decide&&mode==='staff'?`<form data-decision="${esc(r.id)}"><label>نتیجه<select name="status">${opt('accepted','پذیرفته برای بررسی')}${opt('rejected','رد')}</select></label><label>دلیل<textarea name="reason" minlength="5" maxlength="500" required></textarea></label><button>ثبت نتیجه</button></form>`:''}</article>`).join(''):'<p class="muted">درخواستی ثبت نشده است.</p>'}
 
 async function manageAccount(op,args={}){const r=await api.rpc('league_account_manage_v1',{op,args});if(r.error)throw r.error;return r.data}
 const playerAccountStatus={active:'فعال',suspended:'موقتاً حذف شده',removed:'حذف شده'};
 const actionButton=(action,label,primary=false,disabled=false)=>'<button type="button" class="'+(primary?'':'secondary')+'" data-account-action="'+esc(action)+'" '+(disabled?'disabled':'')+'>'+esc(label)+'</button>';
 const accountRow=(x,label,actions)=>'<details class="account-action-item" data-account-id="'+esc(x.id)+'" data-account-name="'+esc(normalizeName(x.name))+'"><summary><span><b>'+esc(x.name)+'</b><small class="account-state">'+esc(label)+'</small></span></summary><div class="account-action-body">'+actions+'</div><div class="account-action-confirm" hidden></div></details>';
 const actionLabels={approve:'قبول حساب داوری',reject:'قبول نکردن حساب داوری',revoke:'حذف حساب از داوری',suspend_referee:'حذف موقتی حساب داوری',restore_referee:'فعال‌سازی مجدد حساب داوری',remove_player:'حذف حساب بازیکن',suspend_player:'حذف موقتی حساب بازیکن',restore_player:'فعال‌سازی مجدد حساب بازیکن'};
 function bindAccountActions(target,items,execute,live,reload){
  target.querySelectorAll('[data-account-action]').forEach(btn=>btn.onclick=()=>{
   if(working||!live())return;
   const row=btn.closest('[data-account-id]'),x=items.find(v=>v.id===row.dataset.accountId),action=btn.dataset.accountAction,box=row.querySelector('.account-action-confirm');
   if(!x||!actionLabels[action])return;
   const needsReason=['reject','revoke','suspend_referee','remove_player','suspend_player'].includes(action);
   const hint=action==='remove_player'?'دسترسی حساب به بخش اختصاصی لغو می‌شود؛ پرونده و سابقه بازیکن محفوظ می‌ماند.':action.startsWith('suspend_')?'دسترسی تا فعال‌سازی مجدد توسط مدیر متوقف می‌شود.':action==='revoke'?'فقط نقش داوری حذف می‌شود؛ حساب و سوابق دیگر باقی می‌ماند.':'';
   box.hidden=false;box.innerHTML='<form><b>'+esc(actionLabels[action])+' — '+esc(x.name)+'</b>'+(x.team?'<p class="muted">تیم: '+esc(x.team)+'</p>':'')+(hint?'<p class="muted">'+esc(hint)+'</p>':'')+(action==='approve'&&x.letter?'<details><summary>نامه درخواست</summary><pre>'+esc(x.letter)+'</pre></details>':'')+(needsReason?'<label>دلیل<textarea name="reason" minlength="3" maxlength="250" required></textarea></label>':'')+'<label class="checkline"><input type="checkbox" name="confirm" required> '+(action==='approve'?'شرایط داوری را بررسی و تأیید می‌کنم.':'این عملیات را تأیید می‌کنم.')+'</label><div class="row"><button>ثبت نهایی</button><button type="button" class="secondary" data-cancel>انصراف</button></div><p role="status" class="account-action-result"></p></form>';
   const f=box.querySelector('form');
   f.querySelector('[data-cancel]').onclick=()=>{if(!working){box.hidden=true;box.replaceChildren()}};
   f.onsubmit=task(async e=>{const d=new FormData(e.target),reason=String(d.get('reason')||'').trim(),result=f.querySelector('.account-action-result');if(d.get('confirm')!=='on')return;if(needsReason&&reason.length<3){result.textContent='دلیل باید حداقل سه نویسه باشد.';return}f.querySelector('button').disabled=true;
    try{await execute(action,x.id,reason);if(!live())return;message('وضعیت حساب ثبت شد.');await reload()}catch(err){if(live())result.textContent=errorMessage(err);throw err}finally{if(f.isConnected)f.querySelector('button').disabled=false}
   });
  });
 }
 async function playerAccountPanel(query=''){
  const target=$('ordinaryPlayerPanel');if(!target||!me?.admin)return;
  const stamp=epoch,owner=activeUser,live=()=>stamp===epoch&&activeUser===owner&&root.contains(target);
  target.textContent='دریافت حساب‌های بازیکنان…';
  let data;try{data=await manageAccount('list_players')}catch(e){if(live())target.textContent='دریافت حساب‌ها ناموفق بود؛ تازه‌سازی کنید.';return}
  if(!live())return;
  const items=Array.isArray(data.items)?data.items:[];
  target.innerHTML='<label>جست‌وجوی نام بازیکن<input type="search" id="managePlayerSearch" autocomplete="off" placeholder="نام بازیکن…" maxlength="100"></label><p class="muted">فقط حساب‌های عادی متصل‌شده؛ حساب‌های دارای نقش مدیر، کاپیتان، داور یا مسئول تأیید هویت محفوظ است.</p><div id="managePlayerResults">'+items.map(x=>accountRow(x,playerAccountStatus[x.status]||'نامشخص',(x.team?'<small class="account-team">تیم '+esc(x.team)+'</small>':'')+(x.status==='active'?actionButton('remove_player',actionLabels.remove_player)+actionButton('suspend_player',actionLabels.suspend_player):x.status==='suspended'?actionButton('restore_player',actionLabels.restore_player,true)+actionButton('remove_player',actionLabels.remove_player):'<p class="muted">دسترسی این حساب حذف شده؛ پرونده بازیکن محفوظ است.</p>'))).join('')+'</div><p id="managePlayerEmpty" class="muted" hidden>بازیکنی پیدا نشد.</p>';
  const input=target.querySelector('#managePlayerSearch');input.value=query;
  const filter=()=>{const q=normalizeName(input.value);let count=0;target.querySelectorAll('[data-account-name]').forEach(row=>{row.hidden=!row.dataset.accountName.includes(q);if(!row.hidden)count++;else row.open=false});target.querySelector('#managePlayerEmpty').hidden=count!==0};
  input.oninput=filter;filter();
  bindAccountActions(target,items,(op,id,reason)=>manageAccount(op,{id,reason,confirm:true}),live,()=>playerAccountPanel(input.value));
 }
 async function refRequest(op,args={}){const r=await api.rpc('league_referee_application_v1',{op,args});if(r.error)throw r.error;return r.data}
 async function refPanel(target,manager=false){
 const stamp=epoch,owner=activeUser,generation=(target._refWindowGeneration||0)+1;target._refWindowGeneration=generation;const live=()=>stamp===epoch&&activeUser===owner&&root.contains(target)&&target._refWindowGeneration===generation;
 clearTimeout(target._refWindowTimer);clearTimeout(target._refWindowPoll);
 target.classList.add('referee-card');target.setAttribute('aria-label',manager?'مدیریت درخواست‌های داوری':'مرکز داوری بازیکن');target.textContent='دریافت وضعیت داوری…';
 let d;try{d=await (manager?manageAccount('list_referees'):refRequest('mine'))}catch(e){if(live())target.textContent='دریافت بخش داوری فعلاً ممکن نیست؛ تازه‌سازی کنید.';return}
 if(!live())return;
 const configured=typeof d.recruitment_open==='boolean'&&Number.isFinite(Date.parse(d.recruitment_opens_at))&&Number.isFinite(Date.parse(d.recruitment_closes_at))&&Number.isFinite(Date.parse(d.server_now));
 const upcoming=configured&&!d.recruitment_open&&Date.parse(d.server_now)<Date.parse(d.recruitment_opens_at);
 const windowLabel=!configured?'نامشخص':d.recruitment_open?'باز':upcoming?'هنوز شروع نشده':'بسته';
 const formatWindow=x=>configured?new Date(x).toLocaleString('fa-IR',{timeZone:'Asia/Tehran'}):'—';
 // Transition against server time, not the device's wall clock. Re-fetch on the boundary.
 const boundary=configured?(d.recruitment_open?Date.parse(d.recruitment_closes_at):upcoming?Date.parse(d.recruitment_opens_at):NaN):NaN;
 if(!manager&&Number.isFinite(boundary)){const delay=Math.max(50,boundary-Date.parse(d.server_now)+100);const refreshWindow=()=>{if(!live())return;if(working){target._refWindowTimer=setTimeout(refreshWindow,250);return}void refPanel(target)};target._refWindowTimer=setTimeout(refreshWindow,Math.min(delay,2147483647))}
 // Poll only the public window metadata; never reload the account list for a timer update.
 const windowValid=w=>typeof w?.recruitment_open==='boolean'&&[w.recruitment_opens_at,w.recruitment_closes_at,w.server_now].every(x=>Number.isFinite(Date.parse(x)));
 let previous=d;
 const nextPoll=(w)=>{if(!live())return;const current=windowValid(w)?Date.parse(w.server_now):NaN;const edge=windowValid(w)?(w.recruitment_open?Date.parse(w.recruitment_closes_at):current<Date.parse(w.recruitment_opens_at)?Date.parse(w.recruitment_opens_at):NaN):NaN;
  clearTimeout(target._refWindowPoll);target._refWindowPoll=setTimeout(pollWindow,Number.isFinite(edge)?Math.min(15000,Math.max(100,edge-current+100)):15000)};
 const pollWindow=async()=>{if(!live())return;try{const r=await api.rpc('league_referee_recruitment_status_v1');if(!live())return;if(r.error||!windowValid(r.data)){nextPoll(null);return}const w=r.data;
  const changed=['recruitment_open','recruitment_opens_at','recruitment_closes_at'].some(k=>String(previous[k])!==String(w[k]));
  if(manager){if(changed){const label=w.recruitment_open?'باز':Date.parse(w.server_now)<Date.parse(w.recruitment_opens_at)?'هنوز شروع نشده':'بسته';const fmt=x=>new Date(x).toLocaleString('fa-IR',{timeZone:'Asia/Tehran'});const p=target.querySelector('[data-ref-window-status]');if(p)p.textContent='وضعیت ثبت‌نام: '+label+' · شروع: '+fmt(w.recruitment_opens_at)+' · پایان مهلت: '+fmt(w.recruitment_closes_at)}previous=w;nextPoll(w);return}
  if(changed){if(working){nextPoll(null);return}const old=target.querySelector('#refApply'),values=old?new FormData(old):null;await refPanel(target);const fresh=target.querySelector('#refApply');if(values&&fresh){for(const k of ['name','note'])if(fresh.elements[k])fresh.elements[k].value=String(values.get(k)||'');if(fresh.elements.consent)fresh.elements.consent.checked=values.get('consent')==='on'}return}
  previous=w;nextPoll(w);
 }catch{nextPoll(null)}};
 nextPoll(previous);
 const st={none:'ثبت نشده',pending:'در انتظار بررسی مدیر',approved:'تأیید شده',rejected:'رد شده',withdrawn:'انصراف داده شده',revoked:'دسترسی داوری غیرفعال شده'};
 if(manager){
  target.innerHTML='<h3>درخواست‌های عضویت در داوران</h3><p class="muted" data-ref-window-status>وضعیت ثبت‌نام: '+windowLabel+' · شروع: '+esc(formatWindow(d.recruitment_opens_at))+' · پایان مهلت: '+esc(formatWindow(d.recruitment_closes_at))+'</p>'+((d.items||[]).map(x=>{const approved=x.status==='approved',pending=x.status==='pending',label=approved?(x.suspended?'موقتاً حذف شده':'تأیید'):pending?'تأیید نشده':st[x.status]||'تأیید نشده';let actions=x.self?'<p class="muted">مدیر دیگر باید حساب داوری شما را مدیریت کند.</p>':approved?actionButton('revoke',actionLabels.revoke)+(x.suspended?actionButton('restore_referee',actionLabels.restore_referee,true):actionButton('suspend_referee',actionLabels.suspend_referee)):pending?actionButton('approve',actionLabels.approve,true,!x.can_approve)+actionButton('reject',actionLabels.reject):'<p class="muted">درخواست در این وضعیت نیاز به بررسی ندارد.</p>';return accountRow(x,label,(x.team?'<small class="account-team">تیم '+esc(x.team)+'</small>':'')+actions)}).join('')||'<p class="muted">درخواستی ثبت نشده است.</p>');
  bindAccountActions(target,d.items||[],(op,id,reason)=>['approve','reject','revoke'].includes(op)?refRequest(op,op==='approve'?{id,consent:true}:{id,decision:reason}):manageAccount(op,{id,reason,confirm:true}),live,()=>refPanel(target,true));return;
 }
 target.innerHTML='<h3>عضویت در تیم داوران</h3>'+(!configured?'<p class="muted">وضعیت زمان‌بندی در دسترس نیست؛ تازه‌سازی کنید.</p>':d.recruitment_open?'<p class="muted">مهلت ثبت‌نام تا '+esc(formatWindow(d.recruitment_closes_at))+' به وقت تهران</p>':upcoming?'<p class="muted">فراخوان داوری هنوز آغاز نشده است. شروع: '+esc(formatWindow(d.recruitment_opens_at))+' به وقت تهران.</p>':'<p class="muted">⏳ مهلت درخواست عضویت در تیم داوری به پایان رسیده است. درخواست‌های قبلی همچنان قابل بررسی هستند.</p>')+'<span class="tag">'+esc(d.status==='approved'&&!d.registered?'موقتاً حذف شده':st[d.status]||d.status)+'</span>'+(d.letter?'<details><summary>نامه رسمی ثبت‌شده</summary><pre>'+esc(d.letter)+'</pre></details>':'')+(d.decision?'<p>نتیجه بررسی: '+esc(d.decision)+'</p>':'')+(d.referee?'<p>نقش داوری فعال است؛ نقش‌های قبلی حساب حفظ می‌شوند.</p><a class="button" href="/#operations">مسابقات و گزارش داوری</a>':d.status==='approved'?'<p>دسترسی داوری موقتاً متوقف شده است؛ مدیر می‌تواند دوباره آن را فعال کند.</p>':d.registered?'<p>نقش داوری ثبت شده؛ وضعیت را با مسئول لیگ بررسی کنید.</p>':d.status==='pending'?'<p>نتیجه بررسی همین‌جا نمایش داده می‌شود. اگر مدیر لیگ هستید، مدیر دیگر باید درخواستتان را بررسی کند.</p><button id="withdrawRef" class="secondary">انصراف از درخواست</button>':configured&&d.eligible&&d.recruitment_open&&d.status!=='approved'?'<p>داوری داوطلبانه است؛ داوری مسابقه تیم خودتان مجاز نیست. مدیران نیز از طریق همین فرم درخواست می‌دهند و مدیر دیگر آن را بررسی می‌کند.</p>'+(d.status!=='none'?'<p class="muted">درخواست مجدد پس از ۲۴ ساعت.</p>':'')+'<form id="refApply">'+((d.needs_name||(!me.linked&&me.admin))?'<label>نام و نام خانوادگی مدیر<input name="name" minlength="2" maxlength="60" required autocomplete="name"></label><p class="muted">حساب مدیر تأییدشده؛ بدون نیاز به پرونده بازیکن.</p>':'<p>نام و تیم: <b>'+esc(me.profile?.name)+' · '+esc(me.profile?.team||'—')+'</b> (از پرونده تأییدشده)</p>')+'<label>دلیل علاقه به داوری (اختیاری)<textarea name="note" maxlength="250" placeholder="بدون اطلاعات شخصی حساس"></textarea></label><label class="checkline"><input type="checkbox" name="consent" required> داوطلبانه درخواست می‌دهم و قوانین داوری بی‌طرفانه را می‌پذیرم.</label><button>ساخت پیش‌نمایش نامه رسمی</button></form><pre id="refLetter" hidden></pre><button id="refSend" hidden>تأیید و ارسال نامه</button>':!d.eligible?'<p>برای ثبت درخواست، اتصال حساب به پرونده بازیکن و عضویت در یک تیم فعال لازم است.</p>':'');
 const form=$('refApply');if(form){let draft=null,revision=0;const letter=$('refLetter'),send=$('refSend');form.addEventListener('input',()=>{revision++;draft=null;letter.hidden=true;send.hidden=true});
 form.onsubmit=task(async e=>{const v=new FormData(e.target);if(v.get('consent')!=='on')return;const note=String(v.get('note')||''),at=++revision;const name=String(v.get('name')||'');let r;try{r=await refRequest('preview',{note,name})}catch(err){if(live()&&String(err?.message||'').includes('referee recruitment is closed'))await refPanel(target);throw err}if(!live()||at!==revision)return;draft={note,name,consent:true,confirmed_letter:r.letter};letter.textContent=r.letter;letter.hidden=false;send.hidden=false;message('نامه رسمی آماده است؛ متن را بررسی و تأیید کنید.')});
 send.onclick=task(async()=>{if(!draft||!live())return;try{await refRequest('apply',draft)}catch(err){if(live()&&String(err?.message||'').includes('referee recruitment is closed'))await refPanel(target);throw err}if(!live())return;message('نامه رسمی درخواست داوری ثبت شد.');await refPanel(target)});}

 const cancel=$('withdrawRef');if(cancel)cancel.onclick=task(async()=>{await refRequest('withdraw');if(!live())return;message('انصراف ثبت شد.');await refPanel(target)});
 }

 
 async function playerAppealPanel(target){
  if(!target)return;const stamp=epoch,owner=activeUser,live=()=>stamp===epoch&&activeUser===owner&&root.contains(target);
  target.classList.add('referee-card');target.textContent='دریافت اعتراضات…';
  const call=async(op,args={})=>{const r=await api.rpc('league_referee_appeal_v1',{op,args});if(r.error)throw r.error;return r.data};
  let d;try{d=await call('mine')}catch{if(live())target.textContent='دریافت وضعیت اعتراضات فعلاً ممکن نیست.';return}if(!live())return;
  const cat={decision:'تصمیم داوری',card:'کارت و اخطار',score:'نتیجه مسابقه',other:'سایر موارد'},st={pending:'در انتظار بررسی',reviewing:'در حال بررسی',approved:'پذیرفته شده',rejected:'رد شده'};
  target.innerHTML='<h3>اعتراضات داوری و کارت‌های من</h3><p class="muted">اعتراض خصوصی است؛ مدیر نتیجه نهایی را تعیین می‌کند. داور موضوع کلی و مسابقه را می‌بیند، نه متن خصوصی شما.</p>'+((d.cards||[]).map(c=>'<article>'+esc(c.fixture_label)+' · '+fa(c.yellow)+' زرد'+(c.red?' · قرمز مستقیم':c.yellow===2?' · اخراج با دو اخطار':'')+'</article>').join('')||'<p>کارت تأییدشده‌ای ندارید.</p>')+(me.season2Account?.normalized!==true&&(d.fixtures||[]).length?'<form id="matchAppeal"><label>مسابقه<select name="fixture_id" required>'+d.fixtures.map(f=>opt(f.id,f.home+' – '+f.away+' · '+day(f.date))).join('')+'</select></label><label>موضوع<select name="category">'+Object.entries(cat).map(([k,v])=>opt(k,v)).join('')+'</select></label><label>توضیح ورزشی<textarea name="body" minlength="5" maxlength="500" required placeholder="اطلاعات شخصی حساس وارد نکنید"></textarea></label><button>ثبت اعتراض رسمی</button></form>':'<p class="muted">مسابقه برگزارشده قابل اعتراض جدید وجود ندارد.</p>')+((d.items||[]).map(q=>'<article><b>'+esc(q.fixture_label)+'</b><span class="tag">'+esc(st[q.status])+'</span><p>'+esc(cat[q.category])+' · '+esc(q.body)+'</p>'+(q.decision?'<p>تصمیم مدیر: '+esc(q.decision)+'</p>':'')+'</article>').join('')||'<p>اعتراضی ثبت نشده است.</p>');
  const form=$('matchAppeal');if(form)form.onsubmit=task(async e=>{await call('submit',Object.fromEntries(new FormData(e.target)));if(!live())return;message('اعتراض ثبت شد.');await playerAppealPanel(target)});
 }
 function addPlayerAppeals(){const a=document.createElement('section');a.className='card';a.dataset.accountGroup='appeals';$('panel').append(a);void playerAppealPanel(a)}
 function openRoleGroups(panel,role,remembered){
  if(!panel||!['player','captain','referee'].includes(role))return;
  const labels={player:[['profile','👤 پرونده و قراردادهای من'],['performance','⭐ امتیاز عملکرد و ارزش بازاری'],['season','📊 وضعیت فصل و مسابقات'],['letter','✉️ مکاتبات رسمی'],['requests','📥 درخواست‌ها و پاسخ‌های من'],['referee','🚩 داوری و عضویت'],['appeals','⚖️ اعتراضات و کارت‌های من'],['account','⚙️ تنظیمات حساب']],captain:[['team','👥 تیم و امکانات کاپیتان'],['season','📊 وضعیت فصل و مسابقات تیم'],['requests','🔄 پیشنهادها و معاملات'],['referee','🚩 داوری و عضویت'],['appeals','⚖️ اعتراضات و کارت‌های من']],referee:[['referee','🚩 عضویت و وضعیت داوری'],['season','⚽ وظایف داوری و مسابقات'],['feedback','⚖️ اعتراضات تأییدشده'],['performance','⭐ امتیاز عملکرد داوری']]};
  const items=Array.from(panel.children).flatMap(node=>node.classList.contains('grid')?Array.from(node.children):[node]);
  // Reparent existing DOM nodes; do not clone inputs, listeners or asynchronous render targets.
  const wrapper=document.createElement('section');wrapper.className='card role-fold-group';wrapper.dataset.roleGroupOwner=activeUser;wrapper.dataset.roleGroupMode=role;
  const heading=document.createElement('h2');heading.textContent={player:'پنل بازیکن',captain:'پنل کاپیتان',referee:'پنل داور'}[role];wrapper.append(heading);
  const hint=document.createElement('p');hint.className='muted';hint.textContent='بخش مورد نیاز خود را باز کنید؛ همه امکانات قبلی در دسترس هستند.';wrapper.append(hint);
  for(const [key,title] of labels[role]){const matching=items.filter(node=>node.dataset.accountGroup===key);if(!matching.length)continue;
   const fold=document.createElement('details');fold.className='admin-fold role-fold';fold.dataset.roleGroup=key;
   const summary=document.createElement('summary');summary.textContent=title;fold.append(summary);
   const body=document.createElement('div');body.className='admin-fold-body';for(const node of matching)body.append(node);fold.append(body);
   if(remembered.has(key))fold.open=true;wrapper.append(fold);
  }
  // Unknown blocks are preserved rather than silently discarded.
  for(const node of items)if(!wrapper.contains(node)){const fold=document.createElement('details');fold.className='admin-fold role-fold';fold.dataset.roleGroup='other';const summary=document.createElement('summary');summary.textContent='سایر امکانات';fold.append(summary);const body=document.createElement('div');body.className='admin-fold-body';body.append(node);fold.append(body);wrapper.append(fold)}
  panel.replaceChildren(wrapper);
 }


 function mountRolePerformance(){
 const role=mode,panel=$('panel'),stamp=epoch,owner=activeUser;
 if(!panel||!window.LeagueRolePerformance||!['player','referee'].includes(role))return;
 const add=(key,fn,rpcName,args)=>{const section=document.createElement('section');section.className='card';section.dataset.accountGroup=key;section.innerHTML=fn(null);panel.append(section);
 void(async()=>{try{const r=await api.rpc(rpcName,args);if(stamp===epoch&&activeUser===owner&&mode===role&&root.contains(section))section.innerHTML=fn(r.error?null:r.data)}catch{}})()};
 if(role==='referee')add('feedback',window.LeagueRolePerformance.feedback,'league_referee_feedback_v1',{});
 add('performance',d=>window.LeagueRolePerformance.performance(d,role),'league_performance_self_v1',{role_arg:role});
 }
 function mountSeason2RoleSummary(){
 const role=mode,panel=$('panel'),stamp=epoch,owner=activeUser;
 if(!panel||!window.LeagueSeason2Account||!['player','captain','referee','admin'].includes(role))return;
 const section=document.createElement('section');section.className='card season2-account-summary';section.dataset.accountGroup='season';
 section.setAttribute('aria-label','نمای خصوصی فصل');section.textContent='دریافت وضعیت فصل…';panel.prepend(section);
 const live=()=>stamp===epoch&&owner===activeUser&&mode===role&&root.contains(section);
 const show=data=>{if(!live())return;section.innerHTML=window.LeagueSeason2Account.render(data,role);if(window.LeagueNormalizedAccount&&data?.normalized===true){section.insertAdjacentHTML('beforeend',window.LeagueNormalizedAccount.render(data,role));window.LeagueNormalizedAccount.bind(section,{api,task,live,refresh,message});}
 section.querySelectorAll('[data-season2-alert]').forEach(button=>button.onclick=task(async()=>{
  if(!live())return;const r=await api.rpc('league_season2_contract_alert_read_v1',{role_arg:role,alert_key_arg:button.dataset.season2Alert});
  if(r.error)throw r.error;if(live())await refresh();
 }));
 section.querySelectorAll('[data-season2-policy]').forEach(form=>form.onsubmit=task(async e=>{
  if(!live()||mode!=='admin')return;const v=new FormData(e.target),raw=String(v.get('days')??'');
  if(v.get('confirm')!=='on'||(raw&&!/^\d+$/.test(raw)))return;
  const r=await api.rpc('league_season2_contract_policy_v1',{season_id_arg:form.dataset.season2Policy,expected_revision:Number(form.dataset.expectedRevision),warning_days_arg:raw===''?null:Number(raw)});
  if(r.error){if(['40001','PT409'].includes(r.error.code)){await refresh();message('تنظیم فصل تغییر کرده است؛ بازه جدید را بررسی کنید.',true);return}throw r.error}
  if(live()){await refresh();message('تنظیم هشدار فصل ثبت شد.')}
 }));
 section.querySelectorAll('[data-season2-appeal]').forEach(form=>{
 window.LeagueRolePerformance?.bindIncidentChoice(form,api,'legacy',form.dataset.season2Appeal,live);
 form.onsubmit=task(async e=>{
  if(!live()||mode!=='admin')return;
  const v=new FormData(e.target),fault=v.get('fault')==='on',args={appeal_id:form.dataset.season2Appeal,expected_updated_at:form.dataset.expectedUpdated,decision_arg:v.get('decision'),reason_arg:v.get('reason')};
  if(fault&&args.decision_arg!=='approved'){message('خطای داوری فقط همراه با پذیرش اعتراض قابل تأیید است.',true);return}
  const incidentKey=String(v.get('faultIncident')||'').trim().toLowerCase();if(fault&&!/^[a-z0-9_-]{1,60}$/.test(incidentKey)){message('شناسه ثابت اتفاق را وارد یا انتخاب کنید.',true);return}
  const r=await api.rpc(fault?'league_referee_fault_review_v1':'league_season2_appeal_decision_v1',fault?{source_arg:'legacy',payload:{...args,faultConfirmed:true,incidentKey}}:args);
  if(r.error){if(['40001','PT409'].includes(r.error.code)){await refresh();message('وضعیت اعتراض تغییر کرده است؛ تصمیم جدید را بررسی کنید.',true);return}throw r.error}
  if(!live())return;await refresh();message('تصمیم اعتراض ثبت شد؛ هیچ نتیجه مسابقه تغییر نکرد.');
 });});
 };
 if(role==='player'){show(me.season2Account);return}
 void (async()=>{try{const r=await api.rpc('league_season2_account_view_v1',{role_arg:role});show(r.error?null:r.data)}catch{show(null)}})();
 }
 function render(){if(!me)return;const previous=root.querySelector('.role-fold-group');const remembered=new Set(previous?.dataset.roleGroupOwner===activeUser&&previous?.dataset.roleGroupMode===mode?Array.from(previous.querySelectorAll('details.role-fold[open]'),el=>el.dataset.roleGroup):[]);const p=me.profile,roles=[...(me.linked?['player']:[]),...((me.linked||me.admin||me.referee)?['referee']:[]),...(me.captain_team?['captain']:[]),...(me.admin?['admin']:[]),...(me.school_staff?['staff']:[])];if(!roles.includes(mode)&&!(mode==='activate'&&!me.linked))mode=me.linked?'player':me.admin?'admin':me.school_staff?'staff':me.captain_team?'captain':me.referee?'referee':'activate';
 root.innerHTML=`<section class="card"><div class="row"><img class="avatar" src="/league-icon-blue-hq.webp" alt=""><div><h2>${esc(p?.name||'حساب لیگ')}</h2>${me.admin?'<span class="tag">مدیر</span>':''}${me.captain_team?'<span class="tag">کاپیتان '+esc(me.captain_team)+'</span>':''}${me.linked?'<span class="tag">بازیکن</span>':''}<p>${p?'تیم '+esc(p.team):me.pending_verification?'درخواست اتصال ثبت شد؛ در انتظار تأیید هویت':me.admin||me.captain_team||me.school_staff?'حساب فعلی فعال است؛ اتصال پرونده بازیکن اختیاری و جداگانه است.':'حساب وارد شده؛ برای اتصال پرونده کد دعوت لازم است.'}</p></div></div><div class="row">${roles.map(x=>`<button class="${mode===x?'':'secondary'}" data-role="${x}">${({player:'پنل بازیکن',referee:'مرکز داوری',captain:'پنل کاپیتان',admin:'پنل مدیر',staff:'مسئول تأیید هویت'})[x]}</button>`).join('')}${!me.linked?'<button class="secondary" data-role="activate">اتصال حساب فعلی به پرونده</button>':''}<button id="refresh" class="secondary">تازه‌سازی</button><button id="logout" class="secondary">خروج</button></div></section><div id="panel"></div>`;
 const assistantOwner=activeUser,assistantStamp=epoch,assistantLink=document.createElement('a');assistantLink.className='button';assistantLink.href='/assistant/';assistantLink.textContent='🤖 دستیار لیگ';assistantLink.hidden=true;assistantLink.style.display='none';$('refresh').before(assistantLink);
 void (async()=>{try{const r=await api.rpc('league_assistant_identity_v1');if(!r.error&&r.data?.label&&epoch===assistantStamp&&activeUser===assistantOwner&&root.contains(assistantLink)){assistantLink.hidden=false;assistantLink.style.display='inline-flex'}}catch{}})();
 root.querySelectorAll('[data-role]').forEach(b=>b.onclick=()=>{mode=b.dataset.role;message('');render()});
 $('refresh').onclick=task(refresh);$('logout').onclick=task(async()=>{epoch++;await api.auth.signOut({scope:'local'});login();message('از حساب خارج شدید.')});
 if(!me.linked&&me.pending_verification&&(mode==='activate'||mode==='player')){$('panel').innerHTML='<section class="card"><h2>درخواست اتصال ثبت شد</h2><p>حساب فعلی فعال است، اما پرونده هنوز متصل نیست. درخواست شما در صف بررسی مستقل هویت قرار دارد. نقش‌های قبلی شما همچنان فعال‌اند. دوباره کد وارد نکنید.</p><button id="refreshPending" class="secondary">بررسی دوباره وضعیت اتصال</button>'+(me.admin?'<button id="goReviewQueue">مشاهده صف بررسی در پنل مدیر</button>':'')+'</section>';$('refreshPending').onclick=task(refresh);if($('goReviewQueue'))$('goReviewQueue').onclick=()=>{mode='admin';render()};return}
 if(mode==='activate'||(!me.linked&&mode==='player')){
 $('panel').innerHTML=`<section class="card"><h2>اتصال حساب فعلی به پرونده بازیکن</h2><p>اگر قبلاً با حساب کاپیتان، مدیر یا حساب دیگری وارد شده‌اید، همان حساب را نگه دارید. از مدیر لیگ بخواهید نام دقیق بازیکن را انتخاب کند و دعوت «حساب قبلی» بدهد.</p><form id="existingInvite"><label>کد دعوت ۲۴ ساعته<input name="code" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="48" minlength="48" pattern="[a-f0-9]{48}" required></label><label class="checkline"><input type="checkbox" name="consent" required> این کد مربوط به پرونده خودم است و می‌خواهم آن را به حساب فعلی‌ام متصل کنم.</label><button>ثبت درخواست اتصال</button></form><small>پس از بررسی مستقل هویت، پرونده به همین حساب متصل می‌شود. هیچ نقش یا رمز قبلی تغییر نمی‌کند.</small><details><summary>کد اتصال قدیمی ۱۵ دقیقه‌ای</summary><form id="redeem"><label>کد اتصال حساب تأییدشده<input name="code" autocomplete="off" spellcheck="false" maxlength="48" minlength="48" pattern="[a-f0-9]{48}" required></label><button>اتصال پرونده با کد قدیمی</button></form></details></section>`;
 $('existingInvite').onsubmit=task(async e=>{const d=new FormData(e.target);const r=await rpc('enroll_existing',{code:String(d.get('code')).trim().toLowerCase(),consent:d.get('consent')==='on'});if(r.status==='pending_verification'||r.status==='already_linked'){await refresh();message(r.status==='already_linked'?'پرونده قبلاً متصل شده است.':'درخواست اتصال همین حساب ثبت شد. در انتظار تأیید مستقل هویت.')}else message(r.status==='rate_limited'?'تعداد تلاش‌ها زیاد است. بعداً امتحان کنید.':r.status==='consent_required'?'رضایت خود را تأیید کنید.':'کد معتبر نیست، منقضی شده یا مخصوص ساخت حساب جدید است.',true)});
 $('redeem').onsubmit=task(async e=>{const r=await rpc('redeem',{code:String(new FormData(e.target).get('code')).trim().toLowerCase()});if(r.status==='linked'||r.status==='already_linked'){mode='player';await refresh();message('پرونده متصل شد.')}else message(r.status==='rate_limited'?'تعداد تلاش‌ها زیاد است. بعداً امتحان کنید.':'کد معتبر نیست یا منقضی شده است.',true)});return}
 if(mode==='referee'){$('panel').innerHTML='<section class="card" data-account-group="referee" id="refereeCenter"><h2>مرکز رسمی داوران</h2></section>';void refPanel($('refereeCenter'));mountSeason2RoleSummary();mountRolePerformance();if(!previous&&location.hash==='#referee')remembered.add('referee');openRoleGroups($('panel'),mode,remembered);return}
 if(mode==='admin'){
 $('panel').innerHTML='<section class="card"><h2>مدیریت حساب‌های اختصاصی</h2><p class="muted">هر بخش جداگانه باز می‌شود؛ دسترسی‌ها و عملیات قبلی حفظ شده‌اند.</p><details class="admin-fold"><summary>🚩 پنل داوری و فراخوان عضویت</summary><div class="admin-fold-body"><details class="admin-fold"><summary>📣 مدیریت فراخوان‌ها</summary><div id="calls"></div></details><div id="accountRefereePanel"></div></div></details><details class="admin-fold"><summary>👥 بررسی حساب‌ها و صدور کد اتصال</summary><div class="admin-fold-body"><button type="button" id="loadEnrollment" class="secondary">تازه‌سازی صف بررسی و صدور کد</button><div id="enrollmentPanel"></div></div></details><details class="admin-fold" id="ordinaryPlayerFold"><summary>👤 مدیریت حساب‌های عادی بازیکنان</summary><div class="admin-fold-body"><button type="button" id="loadOrdinaryPlayers" class="secondary">تازه‌سازی حساب‌ها</button><div id="ordinaryPlayerPanel"></div></div></details><details class="admin-fold"><summary>⚙️ سایر امکانات مدیریت لیگ</summary><div class="admin-fold-body"><a class="button" href="/#admin">ورود به پنل اصلی مدیریت</a></div></details></section>';
 $('loadEnrollment').onclick=task(enrollmentPanel);void enrollmentPanel();
 $('loadOrdinaryPlayers').onclick=task(()=>playerAccountPanel());$('ordinaryPlayerFold').ontoggle=()=>{if($('ordinaryPlayerFold')?.open&&!$('ordinaryPlayerPanel').hasChildNodes())void playerAccountPanel()};
 try{window.LeagueCalls.mount($("calls"),api,()=>{if($("accountRefereePanel")&&me?.admin)void refPanel($("accountRefereePanel"),true)})}catch{$("calls").textContent="مدیریت فراخوان‌ها بارگذاری نشد؛ سایر بخش‌ها در دسترس هستند."}
 void refPanel($('accountRefereePanel'),true);mountSeason2RoleSummary();return;
}
 if(mode==='staff'){
 $('panel').innerHTML=`<div class="grid"><section class="card"><h2>صدور کد اتصال</h2><p>فقط پس از احراز هویت حضوری، رضایت بازیکن و تأیید نشانی حساب توسط مسئول مجاز لیگ.</p><form id="issue"><label>شناسه حساب تأییدشده (UUID)<input name="uid" required maxlength="36" autocomplete="off"></label><label>شناسه پرونده بازیکن<input name="player_id" required maxlength="128" autocomplete="off"></label><button>صدور کد یک‌بارمصرف</button></form><pre id="code" hidden></pre></section><section class="card"><h2>صندوق بررسی</h2>${requestList()}</section></div><section class="card"><h2>دعوت حساب بدون ایمیل</h2><button type="button" id="loadEnrollment" class="secondary">نمایش ثبت‌نام و صدور دعوت</button><div id="enrollmentPanel"></div></section>`;$('loadEnrollment').onclick=task(enrollmentPanel);
 $('issue').onsubmit=task(async e=>{const data=Object.fromEntries(new FormData(e.target));const r=await rpc('issue',data);$('code').hidden=false;$('code').textContent=r.code+'\nاعتبار: ۱۵ دقیقه';e.target.reset();message('کد صادر شد؛ فقط به صاحب حساب بدهید.')});bindDecisions();return;
 }
 if(mode==='captain'){$('panel').innerHTML=`<section class="card" data-account-group="team"><h2>تیم ${esc(me.captain_team)}</h2><p>فقط پیشنهادهای خطاب به تیم شما یا درخواست‌های خودتان نمایش داده می‌شوند. پاسخ شما قرارداد یا انتقال ایجاد نمی‌کند.</p><div class="row"><a class="button" href="/#admin">ورود به حساب کاپیتان در پنل مدیریت</a><a class="button secondary" href="/#market">مرکز معاملات رسمی</a></div><p class="muted">همان حساب و نشست ورود برای هر دو بخش استفاده می‌شود؛ نقش کاپیتانی مستقل از اتصال پرونده بازیکن است.</p></section><section class="card" data-account-group="requests"><h2>پیشنهادها</h2>${requestList()}</section>`;root.querySelectorAll('[data-reply]').forEach(b=>b.onclick=task(async()=>{await rpc('reply',{id:b.dataset.id,reply:b.dataset.reply});await refresh();message('پاسخ ثبت شد.')}));if(me.linked){const ref=document.createElement('section');ref.className='card';ref.dataset.accountGroup='referee';$('panel').prepend(ref);void refPanel(ref)}mountSeason2RoleSummary();openRoleGroups($('panel'),mode,remembered);return}
 $('panel').innerHTML=`<div class="grid"><section class="card" data-account-group="profile"><h2>پرونده من</h2><span class="tag">گل ثبت‌شده: ${esc(fa(p.goals))}</span><span class="tag">جام: ${esc(fa(p.cups))}</span>${(Array.isArray(p.specialHonors)&&p.specialHonors.length)?`<h3>🏆 جام‌های رسمی</h3>${p.specialHonors.filter(h=>['cup-final','supercup'].includes(h.kind)).map(h=>`<article data-special-honor="${esc(h.id)}"><b>${h.kind==='cup-final'?'قهرمانی جام حذفی':'قهرمانی سوپرکاپ'}</b><p>تیم ${esc(h.teamName)}</p></article>`).join('')}`:''}<h3>قراردادهای من</h3>${(me.contracts||[]).map(c=>`<article>${esc(c.team)} · ${esc(durationLabel(c.duration))}<p>بند فسخ: ${esc(fa(c.release_clause))} میلیون · ${esc(window.LeagueSeason2Account?.getLabel(c.effective_status)||'نامشخص')}<br>تاریخ ثبت: ${esc(day(c.start_date))}</p></article>`).join('')||'<p class="muted">قراردادی ثبت نشده است.</p>'}<details><summary>مسابقات تیم من</summary>${(me.fixtures||[]).map(f=>`<article>${esc(f.home)} — ${esc(f.away)}<p>${esc(day(f.date))} · ${esc(labels[f.status]||f.status)}</p></article>`).join('')||'<p>مسابقه‌ای ثبت نشده است.</p>'}</details></section><section class="card" data-account-group="letter"><h2>مکاتبه رسمی</h2><p>اطلاعات لازم را انتخاب کنید؛ متن رسمی بر اساس پرونده خودتان در سرور ساخته می‌شود.</p><form id="letter"><label>نوع درخواست<select id="kind" name="kind">${['offer','appeal_referee','appeal_result','renew','release','message'].filter(k=>me.season2Account?.normalized!==true||!['appeal_referee','appeal_result'].includes(k)).map(k=>opt(k,labels[k])).join('')}</select></label><div id="fields"></div><label>توضیح تکمیلی (اختیاری)<textarea name="note" maxlength="500" placeholder="اطلاعات شخصی حساس وارد نکنید"></textarea></label><button>ساخت پیش‌نمایش رسمی</button></form><pre id="letterText" hidden></pre><button id="submit" hidden>تأیید و ثبت نامه</button><small>ثبت نامه به‌معنی تأیید انتقال، نتیجه مسابقه یا فسخ نیست.</small></section></div><section class="card" data-account-group="requests"><h2>درخواست‌ها و پاسخ‌های من</h2>${requestList(true)}</section>`;
 if(me.linked){const ref=document.createElement('section');ref.className='card';ref.dataset.accountGroup='referee';$('panel').prepend(ref);void refPanel(ref);addPlayerAppeals();}
 if(activeAlias){
 const box=document.createElement('section');box.className='card';box.dataset.accountGroup='account';box.innerHTML='<h2>تغییر نام کاربری</h2><p>نام فعلی: <b dir="ltr">'+esc(activeAlias)+'</b></p><p class="muted">۳ تا ۲۴ نویسه انگلیسی؛ حروف، اعداد، نقطه، خط تیره و زیرخط. نام کاربری باید یکتا باشد. رمز و پرونده شما تغییر نمی‌کنند.</p><form id="usernameChange"><label>نام کاربری جدید<input name="username" type="text" dir="ltr" autocomplete="off" autocapitalize="off" spellcheck="false" minlength="3" maxlength="24" required></label><label>رمز عبور فعلی<input name="password" type="password" autocomplete="current-password" maxlength="72" required></label><button>ثبت نام کاربری جدید</button></form>';
 $('panel').prepend(box);
 $('usernameChange').onsubmit=task(async e=>{
 const form=e.target,d=new FormData(form),username=String(d.get('username')).trim().toLowerCase(),password=String(d.get('password'));
 form.elements.password.value='';
 if(!/^[a-z][a-z0-9._-]{2,23}$/.test(username)||/[._-]{2}|[._-]$/.test(username)){message('نام کاربری معتبر نیست.',true);return}
 const btn=form.querySelector('button');btn.disabled=true;
 try{
 const session=await api.auth.getSession(),token=session.data?.session?.access_token;if(!token){message('دوباره وارد حساب شوید.',true);return}
 const response=await fetch(CONFIG.url+'/functions/v1/player-username-change',{method:'POST',headers:{'Content-Type':'application/json','apikey':CONFIG.anonKey,'Authorization':'Bearer '+token},body:JSON.stringify({username,password}),cache:'no-store',credentials:'omit'});
 const result=await response.json();
 if(!response.ok||result.ok!==true){message(({taken:'این نام کاربری قبلاً انتخاب شده است.',wrong_password:'رمز عبور فعلی صحیح نیست.',invalid_input:'نام کاربری مجاز نیست.',not_linked:'حساب بازیکن هنوز تأیید نشده است.'})[result.error]||'نتیجه تغییر نام مشخص نیست. وضعیت حساب را تازه‌سازی کنید؛ عملیات را بی‌درنگ تکرار نکنید.',true);return}
 const logged=await api.auth.signInWithPassword({email:loginAddress(username),password});
 if(logged.error){await api.auth.signOut({scope:'local'});login();$('login').elements.email.value=username;message('نام کاربری جدید: '+username+' — با رمز قبلی وارد شوید.');return}
 await refresh();message('نام کاربری با موفقیت تغییر کرد: '+username);
 }finally{btn.disabled=false}
 });
 }
 const kind=$('kind'),form=$('letter');let draft=null,rev=0;
 const invalidate=()=>{rev++;draft=null;$('letterText').hidden=true;$('submit').hidden=true};
 function fill(){invalidate();const k=kind.value,dur=`<label>مدت قرارداد<select name="duration">${Object.entries(durations).map(([v,l])=>opt(v,l)).join('')}</select><small>هر هفته شامل ۵ روز عادی لیگ است؛ تعطیلی رسمی شمارش نمی‌شود.</small></label><label>بند فسخ (میلیون، عدد صحیح)<input name="clause" type="number" step="1" min="1" max="20" value="3" placeholder="اختیاری"></label>`,reason='<label>دلیل درخواست<textarea name="reason" minlength="5" maxlength="500" required></textarea></label>',con=`<label>قرارداد فعال<select name="contract" required><option value="">انتخاب کنید</option>${(me.contracts||[]).filter(c=>window.LeagueSeason2Account?.requestable(c)).map(c=>opt(c.id,c.team+' · '+(durationLabel(c.duration)))).join('')}</select></label>`,fix=`<label>مسابقه برگزارشده<select name="fixture" required><option value="">انتخاب کنید</option>${(me.fixtures||[]).filter(f=>f.status==='played').map(f=>opt(f.id,f.home+' — '+f.away+' · '+day(f.date))).join('')}</select></label>`;
 $('fields').innerHTML=k==='offer'?`<label>تیم مقصد<select name="target" required>${(me.teams||[]).filter(t=>t!==p.team).map(t=>opt(t,t)).join('')}</select></label>`+dur:k==='renew'?con+dur+reason:k==='release'?con+reason:k==='appeal_referee'||k==='appeal_result'?fix+reason:reason}
 kind.onchange=fill;form.addEventListener('input',invalidate);fill();
 form.onsubmit=task(async e=>{const d=Object.fromEntries(new FormData(e.target)),k=d.kind;delete d.kind;const at=++rev;const r=await rpc('preview',{kind:k,fields:d});if(at!==rev)return;draft={kind:k,fields:d,confirmed_letter:r.letter,request_key:crypto.randomUUID()};$('letterText').textContent=r.letter;$('letterText').hidden=false;$('submit').hidden=false;message('متن رسمی آماده است؛ قبل از ثبت بررسی کنید.')});
 $('submit').onclick=task(async()=>{if(!draft)return;const d=draft;await rpc('submit',d);draft=null;await refresh();message('نامه ثبت شد؛ وضعیت از همین صفحه قابل پیگیری است.')});
 mountSeason2RoleSummary();mountRolePerformance();openRoleGroups($('panel'),mode,remembered);
 }
 function bindDecisions(){root.querySelectorAll('[data-decision]').forEach(f=>f.onsubmit=task(async e=>{await rpc('decide',{id:f.dataset.decision,...Object.fromEntries(new FormData(e.target))});await refresh();message('نتیجه بررسی ثبت شد.')}))}
 api.auth.onAuthStateChange((event,s)=>{if(event==='SIGNED_OUT'){login();return}if(event==='SIGNED_IN'&&activeUser&&s?.user?.id!==activeUser){epoch++;activeUser=null;me=null;root.textContent='در حال بررسی حساب جدید…';setTimeout(()=>refresh().catch(e=>{root.textContent='ارتباط با بخش حساب برقرار نشد.';message(errorMessage(e),true)}),0)}});
 refresh().catch(e=>{root.textContent='ارتباط با بخش حساب برقرار نشد.';message(errorMessage(e),true)});
})();

