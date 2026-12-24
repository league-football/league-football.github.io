/* Normalized season account bridge: all state and permissions come from private RPC results. */
(function(root,factory){const v=factory();if(typeof module==='object'&&module.exports)module.exports=v;else root.LeagueNormalizedAccount=v})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const arr=x=>Array.isArray(x)?x:[];
const labels={result:'نتیجه',card:'کارت و اخطار',referee:'عملکرد داوری',pending:'در انتظار بررسی',reviewing:'در حال بررسی',approved:'پذیرفته شده',rejected:'رد شده',scheduled:'برنامه‌ریزی شده',in_progress:'در حال برگزاری',pending_review:'گزارش در انتظار تأیید',postponed:'به تعویق افتاده',cancelled:'لغو شده'};
const label=x=>labels[x]||'وضعیت نامشخص';
function render(data,role){
 if(data?.normalized!==true||data.role!==role)return '';
 let html='';
 if(role==='player'||role==='captain'||role==='referee'){
  html+='<details><summary>مسابقات فصل رسمی</summary>'+ (arr(data.fixtures).map(f=>'<article><b>'+esc(f.home)+' — '+esc(f.away)+'</b><p>'+esc(f.date)+' · '+esc(label(f.status))+(f.status==='approved'?' · نتیجه رسمی '+esc(f.home_score)+' — '+esc(f.away_score):'')+'</p></article>').join('')||'<p>مسابقه‌ای برای این نقش وجود ندارد.</p>')+'</details>';
 }
 if(role==='captain'){const t=data.team_summary;if(t?.budget_basis==='initial')html+='<p class="muted">بودجه نمایش‌داده‌شده اولیه است؛ مانده رسمی را از گردش کار اصلی بررسی کنید.</p>';else if(t?.budget_basis==='current'||t?.budget_basis==='final')html+='<p class="muted">بودجه آغازین: '+esc(t.initial_budget)+' · بودجه '+(t.budget_basis==='final'?'نهایی':'جاری')+': '+esc(t.budget)+'</p>';if(t?.points_basis==='initial')html+='<p class="muted">امتیاز نمایش‌داده‌شده آغازین است؛ جدول رسمی را بررسی کنید.</p>'; }
 if(role==='player'){
  const choices=arr(data.normalized_appeal_choices);
  html+='<details><summary>اعتراض مسابقات رسمی فصل</summary><p class="muted">فقط بازیکن حاضر در فهرست ثبت‌شده مسابقه تأییدشده می‌تواند اعتراض خصوصی ثبت کند. اعتراض نتیجه یا کارت را خودکار تغییر نمی‌دهد.</p>'+(choices.length?'<form data-normalized-appeal-op="submit" data-season="'+esc(data.season_id)+'"><label>مسابقه<select name="fixture" required>'+choices.map(f=>'<option value="'+esc(f.id)+'" data-match-revision="'+esc(f.revision)+'">'+esc(f.home)+' — '+esc(f.away)+' · '+esc(f.date)+'</option>').join('')+'</select></label><label>نوع اعتراض<select name="category"><option value="result">نتیجه</option><option value="card">کارت و اخطار</option><option value="referee">عملکرد داوری</option></select></label><label>توضیح خصوصی<textarea name="body" minlength="5" maxlength="500" required></textarea></label><button>ثبت اعتراض رسمی</button></form>':'<p>مسابقه تأییدشده قابل اعتراض جدید وجود ندارد.</p>')+'</details>';
 }
 if(['player','referee','admin'].includes(role)){
  html+='<details><summary>'+ (role==='admin'?'مدیریت اعتراض‌های فصل رسمی':role==='referee'?'پاسخ به موضوع اعتراض مسابقات محول‌شده':'سوابق اعتراض‌های فصل رسمی')+'</summary>';
  html+=(arr(data.normalized_appeals).map(a=>{
   let x='<article><b>'+esc(a.label)+' · '+esc(a.season_id)+'</b><p>'+esc(label(a.category))+' · '+esc(label(a.status))+'</p>';
   if(role!=='referee')x+='<p>'+esc(a.body)+'</p>'+(a.decision?'<p>تصمیم مدیر: '+esc(a.decision)+'</p>':'');
   if(a.referee_response)x+='<p>پاسخ داور: '+esc(a.referee_response)+'</p>';
   if(role!=='referee')x+=arr(a.history).map(e=>'<p class="muted">'+esc(label(e.status))+(e.note?' · '+esc(e.note):'')+'</p>').join('');
   if(a.filed_match_revision!==a.current_match_revision)x+='<p class="muted">نتیجه رسمی بعد از ثبت اعتراض به‌روزرسانی شده؛ نسخه فعلی را بررسی کنید.</p>';
   if((role==='admin'&&a.can_decide===true)||(role==='referee'&&a.can_reply===true)){
    x+='<form data-normalized-appeal-op="'+(role==='admin'?'decide':'reply')+'" data-season="'+esc(a.season_id)+'" data-appeal="'+esc(a.id)+'" data-revision="'+esc(a.revision)+'" data-match-revision="'+esc(a.current_match_revision)+'">'+(role==='admin'?'<label>تصمیم<select name="decision"><option value="approved">پذیرش</option><option value="rejected">رد</option><option value="changes_requested">نیازمند اصلاح</option></select></label>':'')+(role==='admin'?'<label class="checkline"><input type="checkbox" name="fault"> در صورت پذیرش، خطای داور محول‌شده را نیز صریحاً تأیید می‌کنم.</label><label>شناسه ثابت اتفاق (فقط برای تأیید خطا)<input name="faultIncident" maxlength="60" placeholder="minute23-card" autocomplete="off"></label><p class="muted">برای اعتراض‌های مربوط به همان اتفاق، همان شناسه قبلی را انتخاب یا وارد کنید؛ فقط یک بار در امتیاز حساب می‌شود.</p>':'')+'<label>توضیح رسمی<textarea name="reason" minlength="5" maxlength="500" required></textarea></label><button>'+ (role==='admin'?'ثبت تصمیم':'ثبت پاسخ داور')+'</button></form>';
   }
   return x+'</article>';
  }).join('')||'<p>اعتراضی در این بخش ثبت نشده است.</p>')+'</details>';
 }
 return html;
}
function bind(section,{api,task,live,refresh,message}){
 if(!section)return;
 section.querySelectorAll('form[data-normalized-appeal-op]').forEach(form=>{
  let key=null;
  if(form.dataset.normalizedAppealOp==='decide')window.LeagueRolePerformance?.bindIncidentChoice(form,api,'normalized',form.dataset.appeal,live);
  form.addEventListener('input',()=>{key=null});
  form.onsubmit=task(async event=>{
   if(!live())return;const op=form.dataset.normalizedAppealOp,v=new FormData(event.target);
   let args={seasonId:form.dataset.season};
   if(op==='submit'){
    key ||= crypto.randomUUID();const option=form.elements.fixture.selectedOptions[0];
    args={...args,requestKey:key,fixtureId:v.get('fixture'),expectedMatchRevision:Number(option.dataset.matchRevision),category:v.get('category'),body:v.get('body')};
   }else args={...args,appealId:form.dataset.appeal,expectedRevision:Number(form.dataset.revision),expectedMatchRevision:Number(form.dataset.matchRevision),reason:v.get('reason'),...(op==='decide'?{decision:v.get('decision')}:{})};
   const fault=op==='decide'&&v.get('fault')==='on';
   if(fault&&args.decision!=='approved'){message('خطای داوری فقط همراه با پذیرش اعتراض قابل تأیید است.',true);return}
   const incidentKey=String(v.get('faultIncident')||'').trim().toLowerCase();if(fault&&!/^[a-z0-9_-]{1,60}$/.test(incidentKey)){message('شناسه ثابت اتفاق را وارد یا انتخاب کنید.',true);return}
   const r=await api.rpc(fault?'league_referee_fault_review_v1':'league_season2_match_appeal_v2',fault?{source_arg:'normalized',payload:{...args,faultConfirmed:true,incidentKey}}:{op,args});
   if(r.error){if(['40001','PT409'].includes(r.error.code)){await refresh();message('نسخه اعتراض یا مسابقه تغییر کرده است؛ دوباره بررسی کنید.',true);return}throw r.error}
   if(!r.data?.ok)throw Error('appeal response not confirmed');
   if(live()){await refresh();message('اعتراض یا پاسخ رسمی ثبت شد؛ هیچ نتیجه مسابقه تغییر نکرد.');}
  });
 });
}
return Object.freeze({render,bind});
});

