/* Private season-aware account views. The backend verifies every scope; this module never authorizes or mutates. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LeagueSeason2Account=api})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
const esc=x=>String(x??'—').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const arr=x=>Array.isArray(x)?x:[];
const labels={active:'فعال',expiring:'رو به پایان','active-until-season-end':'فعال تا پایان فصل',expired:'منقضی','season-ended':'فصل پایان یافته',terminated:'فسخ شده',replaced:'جایگزین شده',transferred:'انتقال یافته','not-started':'هنوز آغاز نشده',inactive:'غیرفعال',unknown:'نامشخص',scheduled:'برنامه‌ریزی شده',played:'برگزار شده',cancelled:'لغو شده',pending:'در انتظار بررسی',reviewing:'در حال بررسی',approved:'تأیید / پذیرفته شده',rejected:'رد شده'};
const getLabel=x=>labels[x]||'نامشخص';
const date=x=>{if(typeof x!=='string'||!/^\d{4}-\d{2}-\d{2}/.test(x))return 'ثبت نشده';try{return new Intl.DateTimeFormat('fa-IR-u-ca-persian',{year:'numeric',month:'long',day:'numeric',timeZone:'Asia/Tehran'}).format(new Date(x.length===10?x+'T12:00:00Z':x))}catch{return 'نامعتبر'}};
const fa=x=>String(x??'—').replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d]);
const requestable=c=>Boolean(c&&c.can_request===true&&['active','expiring','active-until-season-end'].includes(c.effective_status));
function alerts(contracts){
 const seen=new Set(),out=[];
 for(const c of arr(contracts))if(c.effective_status==='expiring'&&c.alert_read!==true&&typeof c.alert_key==='string'&&c.alert_key.length&&Number.isInteger(c.days_remaining)&&c.days_remaining>=0&&!seen.has(c.alert_key)){
  seen.add(c.alert_key);out.push(c);
 }
 return out;
}
function fixtures(list,all=false,serverDay=''){
 const values=arr(list).filter(f=>all||f.status==='scheduled'&&typeof f.date==='string'&&(!serverDay||f.date>=serverDay)).slice(0,all?50:1);
 return values.length?values.map(f=>'<article><b>'+esc(f.home)+' — '+esc(f.away)+'</b><p>'+esc(date(f.date))+' · '+esc(getLabel(f.status))+'</p></article>').join(''):'<p class="muted">مسابقه‌ای در این بخش ثبت نشده است.</p>';
}
function contractCards(rows){
 return arr(rows).map(c=>'<article><b>'+esc(c.team)+' · '+esc(c.season_id)+'</b><p>'+(c.player_name?'بازیکن '+esc(c.player_name)+' · ':'')+esc(getLabel(c.effective_status))+' · پایان: '+esc(date(c.end_date))+(c.days_remaining>=0&&c.effective_status==='expiring'?' · '+esc(fa(c.days_remaining))+' روز باقی مانده':'')+'</p></article>').join('')||'<p class="muted">قراردادی در این بخش ثبت نشده است.</p>';
}
function counts(data,keys){return Object.entries(keys).map(([k,v])=>'<span class="tag">'+esc(v)+': '+esc(fa(Number.isInteger(data?.[k])?data[k]:'—'))+'</span>').join('');}
function render(data,expectedRole){
 if(!data||data.role!==expectedRole||!['player','captain','referee','admin'].includes(expectedRole))return '<h3>وضعیت فصل</h3><p class="muted">دریافت وضعیت تأییدشده فعلاً ممکن نیست؛ تازه‌سازی کنید.</p>';
 let out='<h3>نمای فصل '+esc(data.season_id)+'</h3><p class="muted">به‌روزرسانی سرور: '+esc(date(data.server_day))+(data.season_closed?' · پایان فصل ثبت شده':'')+'</p>';
 if(expectedRole==='player'||expectedRole==='captain'){
  out+='<p>تیم فعلی: <strong>'+esc(data.team||'بدون تیم / نیازمند تعیین')+'</strong></p>';
  if(expectedRole==='captain')out+='<p>بودجه مجازی: '+esc(fa(data.team_summary?.budget))+' · امتیاز: '+esc(fa(data.team_summary?.points))+'</p>'+counts(data.counts,{offers:'پیشنهاد معوق'})+'<div class="row"><a class="button secondary" href="/#operations">حضور، ترکیب و مسابقات مجاز</a><a class="button secondary" href="/#contracts">مرکز قراردادهای رسمی</a></div>';
  if(!data.season_closed){out+='<h4>بازی بعدی</h4>'+fixtures(data.fixtures,false,data.server_day);}
  const due=alerts(data.contracts);
  if(due.length)out+='<h4>هشدار قرارداد</h4>'+due.map(c=>'<article class="notice"><b>'+esc(c.player_name||c.team)+'</b> · '+esc(fa(c.days_remaining))+' روز تا پایان قرارداد <button type="button" class="secondary" data-season2-alert="'+esc(c.alert_key)+'">خواندم</button></article>').join('');
  const active=arr(data.contracts).filter(requestable),archive=arr(data.contracts).filter(c=>!requestable(c));
  out+='<details><summary>قراردادهای فعال</summary>'+contractCards(active)+'</details><details><summary>تاریخچه و وضعیت‌های دیگر</summary>'+contractCards(archive)+'</details>';
 }
 if(expectedRole==='player'){
  out+='<details><summary>سوابق تصمیم اعتراضات</summary>'+ (arr(data.appeals).map(a=>'<article><b>'+esc(a.label)+'</b><p>'+esc(getLabel(a.status))+' · ثبت: '+esc(date(a.created_at))+'</p>'+(a.decision?'<p>'+esc(a.decision)+'</p>':'')+(arr(a.history).map(h=>'<p class="muted">'+esc(date(h.at))+' · '+esc(getLabel(h.status))+(h.decision?' · '+esc(h.decision):'')+'</p>').join(''))+'</article>').join('')||'<p>اعتراضی ثبت نشده است.</p>')+'</details>';
 }
 if(expectedRole==='referee'){
  out+='<h4>وظایف داوری</h4>'+(!data.referee_active?'<p>عضویت داوری فعال نیست؛ درخواست‌های عضویت در بخش جداگانه نمایش داده می‌شوند.</p>':fixtures(data.fixtures,true)+'<h4>گزارش‌های خودم</h4>'+(arr(data.reports).map(r=>'<article>'+esc(arr(data.fixtures).find(f=>f.id===r.fixture_id)?.home)+' — '+esc(arr(data.fixtures).find(f=>f.id===r.fixture_id)?.away)+'<p>'+esc(getLabel(r.status))+' · '+esc(date(r.updated_at))+'</p>'+(r.decision?'<p>'+esc(r.decision)+'</p>':'')+'</article>').join('')||'<p>گزارشی ثبت نشده است.</p>')+'<a class="button secondary" href="/#operations">ورود به گزارش رسمی؛ فقط تخصیص‌های مجاز</a>');
 }
 if(expectedRole==='admin')out+='<h4>صف‌های بررسی</h4>'+counts(data.counts,{referee_applications:'درخواست داوری',player_requests:'مکاتبات بازیکنان',reports:'گزارش مسابقه',contracts:'قرارداد',appeals:'اعتراض'})+'<div class="row"><a class="button secondary" href="/#operations">بررسی گزارش‌ها و اعتراضات</a><a class="button secondary" href="/#contracts">بررسی قراردادها</a><a class="button secondary" href="/#news">اخبار رسمی</a></div>';
 if(expectedRole==='admin'&&data.contract_policy&&!data.season_closed)out+='<details><summary>تنظیم هشدار پایان قرارداد</summary><p class="muted">بازه بر حسب روز تقویمی است. هشدار داخل سامانه است؛ اعلان دستگاه بدون رضایت فعال نمی‌شود. خالی یعنی غیرفعال.</p><form data-season2-policy="'+esc(data.season_id)+'" data-expected-revision="'+esc(data.contract_policy.revision)+'"><label>بازه هشدار مصوب<input name="days" type="number" step="1" min="0" max="365" value="'+esc(data.contract_policy.warning_days??'')+'"></label><label class="checkline"><input type="checkbox" name="confirm" required> این بازه برای فصل جاری تأیید شده است.</label><button>ثبت تنظیم هشدار</button></form></details>';
 if(expectedRole==='admin'&&arr(data.appeals).length)out+='<details><summary>بررسی خصوصی اعتراضات</summary><p class="muted">تصمیم روی اعتراض به معنای تغییر خودکار نتیجه رسمی یا محرومیت نیست.</p>'+arr(data.appeals).map(a=>'<article><b>'+esc(a.label)+'</b><p>'+esc(getLabel(a.status))+' · '+esc(date(a.created_at))+'</p><p>'+esc(a.body)+'</p>'+(a.decision?'<p>'+esc(a.decision)+'</p>':'')+(a.can_decide===true?'<form data-season2-appeal="'+esc(a.id)+'" data-expected-updated="'+esc(a.updated_at)+'"><label>تصمیم<select name="decision" required><option value="approved">پذیرش اعتراض</option><option value="rejected">رد اعتراض</option><option value="changes_requested">نیازمند اصلاح / بررسی تکمیلی</option></select></label><label>دلیل<textarea name="reason" minlength="5" maxlength="500" required></textarea></label><label class="checkline"><input type="checkbox" name="fault"> در صورت پذیرش، خطای داور محول‌شده را نیز صریحاً تأیید می‌کنم (برای امتیاز عملکرد شخصی).</label><label>شناسه ثابت اتفاق (فقط برای تأیید خطا)<input name="faultIncident" maxlength="60" placeholder="minute23-card" autocomplete="off"></label><p class="muted">برای اعتراض‌های مربوط به همان اتفاق، همان شناسه قبلی را انتخاب یا وارد کنید؛ فقط یک بار در امتیاز حساب می‌شود.</p><button>ثبت تصمیم رسمی اعتراض</button></form>':'<p class="muted">بررسی این مورد باید توسط مدیر مستقل انجام شود.</p>')+'</article>').join('')+'</details>';

 return out;
}
return Object.freeze({render,requestable,alerts,getLabel});
});
