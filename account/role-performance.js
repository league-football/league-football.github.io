/* Read-only private role metrics. No client-side score or price invention. */
(function(root,factory){const v=factory();if(typeof module==='object'&&module.exports)module.exports=v;else root.LeagueRolePerformance=v})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';const E=x=>String(x??'—').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),arr=x=>Array.isArray(x)?x:[],num=x=>typeof x==='number'&&Number.isFinite(x)?x:null;
const status={approved:'تأیید شده',played:'برگزار شده',scheduled:'برنامه‌ریزی شده',in_progress:'در حال برگزاری',pending_review:'در انتظار بررسی',cancelled:'لغو شده',postponed:'به تعویق افتاده'};
const categories={result:'نتیجه',score:'نتیجه',card:'کارت و اخطار',referee:'عملکرد داوری',decision:'تصمیم داوری',other:'سایر موارد'};
function feedback(data){
 if(data?.role!=='referee')return '<h3>اعتراضات تأییدشده</h3><p class="muted">اطلاعات خصوصی داوری در دسترس نیست یا عضویت فعال نیست.</p>';
 const fixtures=new Map(arr(data.fixtures).map(f=>[f.fixtureId,f])),rows=arr(data.findings).filter(q=>q.managerUpheld===true&&q.status==='approved'&&fixtures.has(q.fixtureId)),ids=new Set();
 const incidentIds=new Set();
 const unique=rows.filter(q=>{if(typeof q.appealId!=='string'||ids.has(q.appealId))return false;ids.add(q.appealId);return true});
 return '<h3>مسابقات محول‌شده</h3>'+(Array.from(fixtures.values()).map(f=>'<article><b>'+E(f.home)+' — '+E(f.away)+'</b><p>'+E(f.date)+' · '+E(status[f.status]||'وضعیت نامشخص')+'</p></article>').join('')||'<p>مسابقه‌ای به شما محول نشده است.</p>')+
 '<h3>اعتراضات تأییدشده توسط مدیر</h3><p class="muted">منظور از کسر امتیاز، امتیاز عملکرد شخصی داور است؛ نه امتیاز مسابقه یا تیم. فقط خطای صریحاً تأییدشده در سیاست مصوب لحاظ می‌شود.</p>'+
 (unique.map(q=>{const f=fixtures.get(q.fixtureId),known=q.faultConfirmed===true&&typeof q.findingId==='string'&&q.findingId.length>0,duplicate=known&&incidentIds.has(q.findingId);if(known)incidentIds.add(q.findingId);return '<article><b>'+E(f.home)+' — '+E(f.away)+'</b><p>'+E(categories[q.category]||'موضوع ورزشی')+' · تأیید مدیر</p><p>'+ (q.faultConfirmed===true?(duplicate?'این اعتراض به همان اتفاق تأییدشده مربوط است؛ کسر امتیاز دوباره ندارد.':'خطای داوری توسط مدیر تأیید شد؛ در صورت تصویب سیاست، در امتیاز عملکرد لحاظ می‌شود.'):'پذیرش اعتراض بدون تأیید صریح خطای داور؛ کسر امتیاز ثبت نشده است.')+'</p></article>'}).join('')||'<p>اعتراض تأییدشده‌ای برای مسابقات شما ثبت نشده است.</p>');
}
const reasonLabels={insufficient_data:'داده کافی نیست',policy_pending:'سیاست امتیازدهی هنوز تصویب نشده',insufficient_coverage:'پوشش داده کافی نیست',unavailable:'اطلاعات در دسترس نیست'};
const componentLabels={goals:'گل',assists:'پاس گل',minutes:'دقایق بازی',attendance:'حضور',discipline:'انضباط',performance:'عملکرد',accuracy:'دقت داوری',acceptedAppeals:'اعتراض تأییدشده',deductions:'کسر امتیاز',completed:'مسابقات انجام‌شده',reports:'گزارش‌ها',refereeFaults:'خطای تأییدشده',base:'امتیاز پایه'};
function performance(data,role){
 const title=role==='player'?'امتیاز عملکرد و ارزش بازاری من':'امتیاز عملکرد داوری';
 if(data?.role!==role)return '<h3>'+title+'</h3><p class="muted">اطلاعات معتبر عملکرد هنوز در دسترس نیست؛ مقدار تخمینی نمایش داده نمی‌شود.</p>';
 const score=num(data.score),tier=x=>Number.isInteger(x)&&x>=1&&x<=6?x:null,value=tier(data.marketValueMillion),retained=data.valueBasis==='retained'?tier(data.currentMarketValueMillion):null;
 if(data.eligible!==true||score===null||score<0||score>100||data.policyApproved!==true)return '<h3>'+title+'</h3><p class="muted">'+E(reasonLabels[data.reason]||'داده کافی یا سیاست مصوب در دسترس نیست')+'؛ امتیاز رسمی نمایش داده نمی‌شود.</p>'+(role==='player'?'<p>ارزش بازاری فعلی (مجازی): '+(retained===null?'برآورد موجود نیست':E(retained)+' میلیون تومان (ارزش قبلی بدون تغییر)')+'</p>':'');
 const components=data.components;
 const priority=typeof data.assignmentPriorityLabel==='string'?data.assignmentPriorityLabel:(Number.isInteger(data.assignmentPriority)&&data.assignmentPriority>=0&&data.assignmentPriority<=100?data.assignmentPriority+' از ۱۰۰':null);
 const cap=Number.isInteger(data.recommendedMatchCap)&&data.recommendedMatchCap>=0?data.recommendedMatchCap:null;
 const entries=Array.isArray(components)?components.map(c=>[c.label||c.key,c.value??c.score]):components&&typeof components==='object'?Object.entries(components):[];
 return '<h3>'+title+'</h3>'+(data.policyActive!==true?'<p class="muted">محاسبه طبق سیاست مصوب؛ اجرای آزمایشی، بدون تغییر ارزش رسمی یا تخصیص مسابقات.</p>':'')+'<p>امتیاز عملکرد: <strong>'+E(score)+'</strong> از ۱۰۰</p>'+(role==='player'?'<p>ارزش بازاری فعلی (مجازی): '+(value===null?'داده کافی نیست':E(value)+' میلیون تومان')+'</p>':'')+(role==='referee'?'<p class="muted">امتیاز عملکرد کمتر، اولویت کمتر برای تخصیص‌های آینده دارد؛ مسابقات فعلی خودکار تغییر نمی‌کنند.</p>'+(priority?'<p>اولویت پیشنهادی: '+E(priority)+'</p>':'')+(cap!==null?'<p>سقف پیشنهادی بازی: '+E(cap)+'</p>':''):'')+(data.month?'<p class="muted">دوره: '+E(data.month)+'</p>':'')+'<details><summary>جزئیات امتیاز</summary>'+ (entries.map(([key,v])=>'<p>'+E(componentLabels[key]||key)+': '+E(num(v)===null?'—':v)+'</p>').join('')||'<p>جزئیات در دسترس نیست.</p>')+'</details>';
}
function bindIncidentChoice(form,api,source,appealId,live){
 const checkbox=form.elements.fault,input=form.elements.faultIncident;if(!checkbox||!input)return;
 const list=document.createElement('datalist');list.id='fault-incident-'+source+'-'+appealId;input.setAttribute('list',list.id);form.append(list);
 checkbox.addEventListener('change',async()=>{if(!checkbox.checked||!live())return;try{
 const r=await api.rpc('league_referee_fault_incidents_v1',{source_arg:source,appeal_id_arg:appealId});
 if(!live()||r.error||!Array.isArray(r.data))return;list.replaceChildren();
 for(const row of r.data)if(typeof row.incidentKey==='string'&&/^[a-z0-9_-]{1,60}$/.test(row.incidentKey)){const opt=document.createElement('option');opt.value=row.incidentKey;list.append(opt)}
 }catch{}});
}
return Object.freeze({feedback,performance,bindIncidentChoice});
});
