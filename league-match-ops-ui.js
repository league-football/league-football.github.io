/* Season 2 operations UI. No default endpoint, credentials or automatic mutations.
   Public list and private operation RPC are supplied by the caller for the active
   season only. Client roles merely shape controls; server decides authority. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LeagueMatchOpsUI=api})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
function mountCup(host,{client,seasonId,teams=[],manager=false,onChanged=()=>{}}={}){
 const doc=host.ownerDocument,el=(tag,txt='',p=host)=>{const a=doc.createElement(tag);a.textContent=txt;p.append(a);return a},name=id=>teams.find(t=>t.id===id)?.name||id||'—';let selected=null,preview=null,busy=false;
 host.replaceChildren();el('h3','جام حذفی فصل');const msg=el('p');msg.setAttribute('role','status');const body=el('section');
 const rpc=async(n,args)=>{const r=await client.rpc(n,args);if(r?.error)throw Error(r.error.message);return r?.data};
 const btn=(p,label,fn)=>{const b=el('button',label,p);b.type='button';b.onclick=async()=>{if(busy)return;busy=true;try{await fn()}catch(e){msg.textContent=e.message||'عملیات ناموفق بود'}finally{busy=false}};return b};
 const action=(op,args)=>rpc('league_cup_v2_action',{op,args:{seasonId,bracketId:'cup',...args}});
 function draw(rows){body.replaceChildren();selected=rows?.[0]||null;if(!selected){el('p','جام حذفی رسمی ثبت نشده است.',body);return}const b=selected;if(b.champion)el('h4','🏆 قهرمان رسمی جام: '+name(b.champion),body);for(const t of b.ties||[]){const item=el('article','',body);el('strong','مرحله '+t.round+' | '+name(t.home)+' — '+(t.away?name(t.away):'استراحت قرعه'),item);el('p',t.winner?'صعود: '+name(t.winner):'در انتظار نتیجه رسمی',item);if(manager&&t.away&&!t.winner)el('code',t.tieId,item)}if(manager&&b.status==='active')btn(body,'تأیید صعود و مرحله بعد',async()=>{if(!doc.defaultView.confirm('صعود رسمی فقط بر اساس تمام نتایج تأییدشده این مرحله ثبت می‌شود. ادامه؟'))return;await rpc('league_cup_v2_action',{op:'advance',args:{seasonId,bracketId:b.bracketId,expectedRound:b.currentRound,expectedRevision:b.revision}});await refresh();await onChanged()})}
 async function refresh(){draw(await rpc('league_cup_v2_list',{sid:seasonId}));}
 if(manager){const label=el('label','بذر قرعه رسمی');const seed=el('input','',label);seed.maxLength=120;const policy=el('label','');const cb=el('input','',policy);cb.type='checkbox';policy.append(doc.createTextNode(' استراحت بر اساس ترتیب قرعه تأیید شده است'));const pr=el('p');btn(host,'پیش‌نمایش قرعه جام',async()=>{if(!seed.value.trim()||!cb.checked)throw Error('بذر و سیاست استراحت لازم است');preview=await action('preview',{seed:seed.value.trim(),byePolicy:'seeded-first'});pr.textContent='ترتیب: '+preview.order.map(name).join('، ')+' | استراحت: '+preview.byes+' | تعداد رفت/برگشت: '+preview.legs});btn(host,'ثبت رسمی قرعه جام',async()=>{if(!preview)throw Error('ابتدا پیش‌نمایش قرعه را بررسی کنید');if(!doc.defaultView.confirm('همین ترتیب و استراحت‌ها را ثبت کنیم؟ این عملیات مسابقه ایجاد نمی‌کند.'))return;await action('create',{seed:preview.seed,byePolicy:preview.byePolicy,expectedOrder:preview.order,expectedBracketSize:preview.bracketSize,expectedByes:preview.byes,expectedLegs:preview.legs,expectedPenaltyPolicy:preview.penaltyPolicy});preview=null;pr.textContent='';await refresh();await onChanged()})}
 btn(host,'تازه‌سازی جام',refresh);const ready=refresh().catch(e=>{msg.textContent=e.message||'جام در دسترس نیست'});return {ready,refresh};
}
const statusLabels={scheduled:'برنامه‌ریزی‌شده',in_progress:'در جریان',pending_review:'در انتظار بررسی',approved:'رسمی',postponed:'تعویق',cancelled:'لغو'};
function mount(host,{client,seasonId,roles={},teams=[],players=[],onChanged=()=>{}}={}){
 if(!host?.ownerDocument||!client?.rpc||typeof seasonId!=='string'||!seasonId.trim())throw Error('Active season and client required');
 const d=host.ownerDocument,manager=roles.manager===true||roles.admin===true,referee=roles.referee===true;
 let matches=[],busy=false,removed=false,selection=null,epoch=0;
 const el=(parent,tag,text='',attrs={})=>{const e=d.createElement(tag);e.textContent=text;for(const [k,v] of Object.entries(attrs)){if(v!==undefined&&v!==null)e.setAttribute(k,String(v));}parent.appendChild(e);return e;};
 const name=id=>teams.find(t=>t.id===id)?.name||id;
 host.replaceChildren();el(host,'h2','عملیات مسابقات فصل');
 const message=el(host,'p','',{role:'status','aria-live':'polite'}),body=el(host,'section',''),detail=el(host,'section','');
 const button=(p,label,fn)=>{const e=el(p,'button',label,{type:'button'});e.onclick=fn;return e};
 const field=(p,label,type,attrs={})=>{const l=el(p,'label',label);return el(l,'input','',{type,...attrs})};
 const textarea=(p,label)=>el(el(p,'label',label),'textarea','',{maxlength:1500});
 const select=(p,label,items)=>{const e=el(el(p,'label',label),'select');for(const [v,t] of items)el(e,'option',t,{value:v});return e};
 const reasonField=p=>field(p,'دلیل رسمی','text',{maxlength:500,minlength:5});
 async function rpc(n,args){const out=await client.rpc(n,args);if(out?.error)throw Error(out.error.message||'خطای سرور');if(!out||out.data===undefined)throw Error('پاسخ سرور نامعتبر است');return out.data}
 async function action(op,args={},mutation=true){
  if(removed)return;
  if(busy)throw Error('در حال ثبت درخواست دیگر');
  busy=true;host.setAttribute('aria-busy','true');
  try{
   let data;
   try{data=await rpc(args.matchStats?'league_match_stats_v2_action':'league_match_v2_action',{op,args:{...args,seasonId}});}
   catch(e){message.textContent='درخواست تأیید نشد: '+e.message;await refresh(selection).catch(()=>{});throw e;}
   if(mutation){message.textContent='تغییر ثبت شد.';try{await refresh(selection);await onChanged(data);}catch(e){message.textContent='ثبت در سرور تأیید شد، اما به‌روزرسانی صفحه ناموفق بود. دوباره ثبت نکنید.';}}
   return data;
  }
  finally{busy=false;host.setAttribute('aria-busy','false')}
 }
 const run=(p,label,fn)=>button(p,label,async()=>{if(busy)return;try{await fn()}catch(e){if(!message.textContent.startsWith('درخواست تأیید نشد'))message.textContent=e.message;}});
 function values(items){return items.map(o=>[String(o.id),String(o.name||o.id)])}
 function createForm(p){
  const sec=el(p,'details');el(sec,'summary','ایجاد مسابقه');
  const h=select(sec,'تیم میزبان',values(teams)),a=select(sec,'تیم میهمان',values(teams));
  const day=field(sec,'تاریخ میلادی','date'),slot=select(sec,'زنگ',[2,3,4,5].map(x=>[x,x]));
  const comp=select(sec,'رقابت',[['league','لیگ'],['cup','جام حذفی']]);
  const tie=field(sec,'شناسه رویارویی حذفی','text',{maxlength:120}),leg=select(sec,'بازی رفت/برگشت',[[1,'رفت یا تک بازی'],[2,'برگشت']]);
  const cupFields=()=>{tie.disabled=leg.disabled=comp.value!=='cup'};comp.onchange=cupFields;cupFields();
  run(sec,'ایجاد مسابقه',async()=>{if(!day.value||h.value===a.value)throw Error('دو تیم متفاوت و تاریخ لازم است.');
   const id=(d.defaultView?.crypto||globalThis.crypto).randomUUID();
   await action('create',{id,home:h.value,away:a.value,date:day.value,slot:Number(slot.value),competition:comp.value,...(comp.value==='cup'?{cupTieId:tie.value,cupLeg:Number(leg.value)}:{})});
  });
 }
 function drawForm(p){
  const S=globalThis.LeagueSchedule;if(!S)return;
  const sec=el(p,'details');el(sec,'summary','قرعه‌کشی لیگ');
  const from=field(sec,'از تاریخ','date'),to=field(sec,'تا تاریخ','date'),seed=field(sec,'شناسه قرعه','text',{maxlength:120});
  const result=el(sec,'div');let plan=null;
  const applyBtn=run(sec,'تأیید و ثبت قرعه',async()=>{if(!plan)throw Error('پیش‌نمایش قرعه لازم است.');const p=plan;await action('bulk-create',p);plan=null;applyBtn.disabled=true;});
  applyBtn.disabled=true;for(const f of [from,to,seed])f.onchange=()=>{plan=null;applyBtn.disabled=true;result.replaceChildren();};
  run(sec,'پیش‌نمایش قرعه',async()=>{
   plan=null;applyBtn.disabled=true;result.replaceChildren();
   if(!S.validDate(from.value)||!S.validDate(to.value)||from.value>to.value||!seed.value.trim())throw Error('بازه و شناسه قرعه معتبر لازم است.');
   const policy=await rpc('league_match_v2_schedule_policy',{sid:seasonId});
   if(policy?.approved!==true||!Array.isArray(policy.allowedSlots)||!Array.isArray(policy.allowedWeekdays)||!Array.isArray(policy.excludedDates))throw Error('سیاست زمان‌بندی تصویب نشده است.');
   const days=[];let cursor=new Date(from.value+'T12:00:00Z');while(cursor.toISOString().slice(0,10)<=to.value){if(days.length>=32)throw Error('بازه حداکثر ۳۲ روز');days.push(cursor.toISOString().slice(0,10));cursor.setUTCDate(cursor.getUTCDate()+1)}
   const slots=days.flatMap(date=>policy.allowedSlots.map(slot=>({date,slot})));
   const current=await rpc('league_match_v2_list',{sid:seasonId});
   const proposal=S.plan({teams:teams.map(t=>t.id),slots,seed:seed.value.trim(),existing:current.map(m=>({...m,type:m.competition==='league'?'لیگ':'حذفی'})),excludedDates:policy.excludedDates,allowedSlots:policy.allowedSlots,allowedWeekdays:policy.allowedWeekdays,maxMeetings:policy.maxMeetings??null});
   const cryptoAPI=d.defaultView?.crypto||globalThis.crypto;
   const candidate={requestId:cryptoAPI.randomUUID(),seed:proposal.seed,expected:current.map(m=>({id:m.id,revision:m.revision})).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0),fixtures:proposal.matches.map(f=>({id:cryptoAPI.randomUUID(),home:f.home,away:f.away,date:f.date,slot:f.slot,competition:'league'}))};
   const preview=candidate.fixtures.length?await action('draw-referee-preview',candidate,false):{assignments:[],planToken:null};
   const assignments=preview?.assignments;
   if(!Array.isArray(assignments)||(candidate.fixtures.length&&typeof preview?.planToken!=='string')||assignments.length!==candidate.fixtures.length||candidate.fixtures.some(f=>!assignments.some(x=>x.id===f.id)))throw Error('پیش‌نمایش داوری نامعتبر است؛ قرعه ثبت نشد.');
   plan={...candidate,refereePlanToken:preview.planToken};
   result.replaceChildren();const ul=el(result,'ul');
   for(const f of plan.fixtures){const r=assignments.find(x=>x.id===f.id);el(ul,'li',f.date+' / زنگ '+f.slot+': '+name(f.home)+' — '+name(f.away)+' | داور: '+(r?.refereeUid?(r.refereeLabel||'داور تعیین‌شده'):'تعیین نشده'));}
   const unassigned=assignments.filter(x=>!x.refereeUid).length;
   if(unassigned)el(result,'p',unassigned+' مسابقه داور واجد شرایط ندارد؛ بدون داور ثبت می‌شود و مدیر می‌تواند بعداً تعیین کند.');
   if(proposal.unfilled.length)el(result,'p',proposal.unfilled.length+' زنگ با محدودیت‌های فعلی تکمیل نشد؛ در صورت نیاز بازه مجاز دیگری انتخاب کنید.');
   applyBtn.disabled=!plan.fixtures.length;
  });
 }
 function bulkForm(p){
  const sec=el(p,'details');el(sec,'summary','مدیریت گروهی تعطیلی');
  const from=field(sec,'از تاریخ','date'),to=field(sec,'تا تاریخ','date'),reason=reasonField(sec),status=select(sec,'عملیات',[['postponed','تعویق'],['cancelled','لغو']]);
  const output=el(sec,'p',''),payload=()=>({from:from.value,to:to.value,reason:reason.value,status:status.value});let preview=null;
  const applyBtn=run(sec,'تأیید گروهی',async()=>{if(!preview)throw Error('پیش‌نمایش لازم است');const {criteria,affected}=preview;await action('bulk-apply',{...criteria,expected:affected});preview=null;applyBtn.disabled=true;});
  applyBtn.disabled=true;for(const f of [from,to,reason,status])f.onchange=()=>{preview=null;applyBtn.disabled=true;output.textContent='شرایط تغییر کرد؛ دوباره پیش‌نمایش بگیرید.';};
  run(sec,'پیش‌نمایش',async()=>{const criteria=payload(),r=await action('bulk-preview',criteria,false);preview={criteria,affected:r.affected};output.textContent=String(r.affected.length)+' مسابقه: '+r.affected.map(x=>x.id).join('، ');applyBtn.disabled=false;});
 }
 function renderList(){
  body.replaceChildren();if(manager){createForm(body);drawForm(body);bulkForm(body)}
  el(body,'h3','مسابقات');
  if(!matches.length)el(body,'p','مسابقه‌ای در این فصل ثبت نشده است.');
  const ul=el(body,'ul');
  for(const m of matches){const li=el(ul,'li');button(li,name(m.home)+' — '+name(m.away)+' | '+(statusLabels[m.status]||m.status),()=>{selection=m.id;void show(m.id)});}
 }
 function groupCards(rows=[]){const m=new Map();for(const c of rows){const o=m.get(c.playerId)||{playerId:c.playerId,yellow:0,red:false};if(c.type==='yellow')o.yellow++;else if(c.type==='red')o.red=true;m.set(c.playerId,o)}return [...m.values()]}
 function reportForm(p,m,op,existing={}){
  const sec=el(p,'details');el(sec,'summary',op==='correct'?'اصلاح رسمی نتیجه':'ثبت گزارش داوری');sec.open=true;
  const hs=field(sec,'گل میزبان','number',{min:0,max:99,step:1,value:existing.home_score??m.homeScore??m.liveHomeScore??0});
  const as=field(sec,'گل میهمان','number',{min:0,max:99,step:1,value:existing.away_score??m.awayScore??m.liveAwayScore??0});
  const goals=el(sec,'div'),cards=el(sec,'div');let goalFields=[],cardFields=[];
  const plausible=(team)=>values(players.filter(p=>p.teamId===m[team]||p.team===m[team]));
  const addGoal=(g,team)=>{const row=el(goals,'div');const own=field(row,'گل به خودی','checkbox');own.checked=g?.ownGoal===true;
   const opts=()=>[['','گل‌زن نامشخص'],...plausible(own.checked?(team==='home'?'away':'home'):team)];const pl=select(row,'گل‌زن '+name(m[team]),opts());
   if(g?.scorerId&&![...pl.options].some(o=>o.value===g.scorerId))el(pl,'option','شناسه ثبت‌شده',{value:g.scorerId});
   pl.value=g?.scorerId||'';own.onchange=()=>{pl.replaceChildren();for(const [v,t] of opts())el(pl,'option',t,{value:v});};
   goalFields.push({team,own,pl});
  };
  const nscore=v=>v.value!==''&&Number.isSafeInteger(Number(v.value))&&Number(v.value)>=0&&Number(v.value)<=99?Number(v.value):null;
  const rebuild=()=>{const previous=goalFields.length?goalFields.map(f=>({team:f.team,ownGoal:f.own.checked,scorerId:f.pl.value||null})):existing.goals||[];goals.replaceChildren();goalFields=[];for(const [team,n] of [['home',nscore(hs)],['away',nscore(as)]]){if(n===null)continue;for(let i=0;i<n;i++)addGoal(previous.filter(g=>g.team===team)[i],team)}};
  rebuild();hs.onchange=as.onchange=rebuild;
  const addCard=(old)=>{const row=el(cards,'div');const p=select(row,'بازیکن کارت',[['','انتخاب'],...plausible('home'),...plausible('away')]);if(old?.playerId&&![...p.options].some(o=>o.value===old.playerId))el(p,'option','شناسه ثبت‌شده',{value:old.playerId});
   p.value=old?.playerId||'';const t=select(row,'نوع کارت',[['yellow','زرد'],['red','قرمز']]);t.value=old?.type||'yellow';const item={p,t};cardFields.push(item);button(row,'حذف کارت',()=>{row.remove();cardFields=cardFields.filter(x=>x!==item);});
  };
  for(const card of existing.cards||[])addCard(card);if(!(op==='correct'&&globalThis.LeagueMatchExtraStats))button(sec,'افزودن کارت',()=>addCard());
  const notes=textarea(sec,'یادداشت خصوصی');notes.value=existing.notes||'';
  let statsEditor=null;
  if(op==='correct'&&globalThis.LeagueMatchExtraStats){cards.hidden=true;const choices=['home','away'].flatMap(side=>players.filter(x=>x.teamId===m[side]||x.team===m[side]).map(x=>({...x,side,teamId:m[side]})));statsEditor=globalThis.LeagueMatchExtraStats.mount(sec,{slot:m.slot,players:choices,getGoals:()=>goalFields.map(f=>({team:f.team,ownGoal:f.own.checked,scorerId:f.pl.value||null})),existing:existing.matchStats||{cards:groupCards(existing.cards)},originalGoals:existing.goals||[]});goals.addEventListener('change',()=>statsEditor.refresh());hs.addEventListener('change',()=>statsEditor.refresh());as.addEventListener('change',()=>statsEditor.refresh());}
  const why=op==='correct'?reasonField(sec):null;
  let hp,ap;if(m.competition==='cup'){hp=field(sec,'پنالتی میزبان (در صورت نیاز)','number',{min:0,max:99});ap=field(sec,'پنالتی میهمان (در صورت نیاز)','number',{min:0,max:99});hp.value=existing.home_penalties??'';ap.value=existing.away_penalties??'';}
  const submit=async(operation)=>{
   const homeScore=nscore(hs),awayScore=nscore(as);if(homeScore===null||awayScore===null||goalFields.length!==homeScore+awayScore)throw Error('گل‌ها را مطابق نتیجه ثبت کنید.');
   const rows=goalFields.map(f=>({team:f.team,ownGoal:f.own.checked,scorerId:f.pl.value||null}));
   if(cardFields.some(x=>!x.p.value))throw Error('بازیکن کارت را انتخاب کنید.');
   await action(operation,{id:m.id,expectedRevision:m.revision,homeScore,awayScore,goals:rows,cards:cardFields.map(x=>({playerId:x.p.value,type:x.t.value})),notes:notes.value,...(statsEditor?{matchStats:statsEditor.read()}:{}),...(why?{reason:why.value}:{}),...(hp&&ap&&(hp.value!==''||ap.value!=='')?{homePenalties:hp.value===''?null:Number(hp.value),awayPenalties:ap.value===''?null:Number(ap.value)}:{})});
  };run(sec,op==='correct'?'ثبت اصلاح رسمی':'ارسال برای مدیر',()=>submit(op));if(op==='submit')run(sec,'ذخیره پیش‌نویس',()=>submit('save-draft'));
 }
 async function show(id){
  const token=++epoch;
  detail.replaceChildren();const m=matches.find(x=>x.id===id);if(!m)return;
  el(detail,'h3',name(m.home)+' — '+name(m.away));el(detail,'p',(statusLabels[m.status]||m.status)+' | نسخه '+m.revision);
  if(m.official===true)el(detail,'p','نتیجه رسمی: '+m.homeScore+' – '+m.awayScore);
  if(m.status==='in_progress'&&m.liveHomeScore!=null)el(detail,'p','نتیجه موقت: '+m.liveHomeScore+' – '+m.liveAwayScore);
  if(m.serverUpdatedAt)el(detail,'small','آخرین به‌روزرسانی سرور: '+m.serverUpdatedAt);
  let privateData=null;
  if(manager||referee){try{privateData=await rpc('league_match_v2_action',{op:'private-report',args:{seasonId,id}})}catch(e){if(manager)message.textContent='دسترسی گزارش: '+e.message;}}
  if(removed||token!==epoch)return;
  const allowed=manager||!!privateData;
  if(manager&&m.status==='scheduled'){
   try{let r;try{r=await rpc('league_referee_assignment_scores_v1',{sid:seasonId,fid:id})}catch{r=await rpc('league_match_v2_action',{op:'referee-suggestions',args:{seasonId,id}})}if(token!==epoch)return;
    const candidates=r.referees||[];const helper=globalThis.LeagueMonthlyPerformance?.recommendReferee;
    let ranked=candidates, recommendation=null;
    if(helper&&r.fixture&&candidates.length){try{recommendation=helper({fixture:r.fixture,candidates:candidates.map(c=>({...c,eligible:true,available:true,teamIds:[]})),assignments:[],policy:globalThis.LeagueMonthlyPerformance.REFEREE_ASSIGNMENT_POLICY});const ordered=recommendation.rows||[];if(ordered.length)ranked=ordered.map(x=>candidates.find(c=>c.id===(x.id||x.refereeId))).filter(Boolean);if(ranked.length!==candidates.length)ranked=candidates;}catch{ranked=candidates;}}
    const sel=select(detail,'داور پیشنهادی',ranked.map(x=>[x.id,x.label+' ('+x.assignmentCount+' مسابقه'+(x.scoreApproved?' · امتیاز '+x.score:' · امتیاز تأییدشده ندارد')+')'])),why=reasonField(detail);
    if(r.assignedRefereeId&&ranked.some(x=>x.id===r.assignedRefereeId))sel.value=r.assignedRefereeId;else if(!r.assignedRefereeId&&recommendation?.recommended&&ranked.some(x=>x.id===recommendation.recommended))sel.value=recommendation.recommended;
    el(detail,'p','پیشنهاد بر اساس صلاحیت و تعارض زمانی، تعداد مسابقات و امتیاز تأییدشده است. هیچ داوری خودکار تغییر نمی‌کند.');
    if(!r.referees.length)el(detail,'p','داور واجد شرایط یافت نشد.');else run(detail,'تخصیص داور',()=>{if(recommendation?.recommended&&sel.value!==recommendation.recommended&&why.value.trim().length<5)throw Error('برای انتخاب داور متفاوت، دلیل رسمی وارد کنید.');return action('assign',{id,expectedRevision:m.revision,refereeUid:sel.value,reason:why.value});});
   }catch(e){message.textContent='پیشنهاد داور: '+e.message;}
  }
  if(allowed&&m.status==='scheduled')run(detail,'شروع مسابقه',()=>action('start',{id,expectedRevision:m.revision}));
  if(allowed&&m.status==='in_progress'){
   const sec=el(detail,'fieldset');el(sec,'legend','نتیجه موقت');const h=field(sec,'میزبان','number',{min:0,max:99,value:m.liveHomeScore??0}),a=field(sec,'میهمان','number',{min:0,max:99,value:m.liveAwayScore??0});
   run(sec,'ثبت نتیجه موقت',()=>{if(h.value===''||a.value==='')throw Error('نتیجه کامل لازم است.');return action('live-score',{id,expectedRevision:m.revision,homeScore:Number(h.value),awayScore:Number(a.value)});});
   if(referee&&privateData)reportForm(detail,m,'submit',privateData.report||{});
  }
  if(manager&&m.status==='pending_review'&&privateData?.report){
   const report=privateData.report;el(detail,'h4','گزارش خصوصی داور');el(detail,'p',report.home_score+' – '+report.away_score);el(detail,'p',report.notes||'');
   for(const g of report.goals||[])el(detail,'p','گل '+name(m[g.team])+': '+(players.find(p=>p.id===g.scorerId)?.name||g.scorerId||'نامشخص')+(g.ownGoal?' (گل به خودی)':''));
   for(const c of report.cards||[])el(detail,'p','کارت '+(c.type==='yellow'?'زرد':'قرمز')+': '+(players.find(p=>p.id===c.playerId)?.name||c.playerId));
   const why=reasonField(detail);let reviewStats=null;
   if(globalThis.LeagueMatchExtraStats){reviewStats=globalThis.LeagueMatchExtraStats.mount(detail,{slot:m.slot,getGoals:()=>report.goals||[],originalGoals:report.goals||[],existing:{cards:groupCards(report.cards)},players:['home','away'].flatMap(side=>players.filter(x=>x.teamId===m[side]||x.team===m[side]).map(x=>({...x,side,teamId:m[side]})))});}
   for(const [decision,label] of [['approved','تأیید رسمی'],['rejected','رد'],['changes-requested','برگشت برای اصلاح']])run(detail,label,()=>action('review',{id,expectedRevision:m.revision,decision,reason:why.value,...(decision==='approved'&&reviewStats?{matchStats:reviewStats.read()}: {})}));
  }
  if(manager&&m.status==='approved'&&privateData?.report){try{privateData.report.matchStats=await rpc('league_match_stats_v2_private',{sid:seasonId,fid:id})}catch{}if(token!==epoch)return;reportForm(detail,m,'correct',privateData.report);}
  if(manager&&['scheduled','in_progress','postponed'].includes(m.status)){
   const sec=el(detail,'fieldset');el(sec,'legend','مدیریت برنامه');const why=reasonField(sec);
   if(m.status!=='postponed')run(sec,'تعویق',()=>action('postpone',{id,expectedRevision:m.revision,reason:why.value}));
   if(m.status!=='in_progress')run(sec,'لغو',()=>action('cancel',{id,expectedRevision:m.revision,reason:why.value}));
   if(m.status==='postponed'){const day=field(sec,'تاریخ جدید','date'),slot=select(sec,'زنگ جدید',[2,3,4,5].map(x=>[x,x]));run(sec,'زمان‌بندی مجدد',()=>action('reschedule',{id,expectedRevision:m.revision,date:day.value,slot:Number(slot.value),reason:why.value}));}
  }
 }
 async function refresh(id=selection){if(removed)return;const data=await rpc('league_match_v2_list',{sid:seasonId});if(!Array.isArray(data))throw Error('فهرست مسابقات نامعتبر');matches=data;renderList();if(id)await show(id)}
 button(host,'به‌روزرسانی',()=>refresh().catch(e=>{message.textContent=e.message;}));
 const cupHost=el(host,'section','');const cup=mountCup(cupHost,{client,seasonId,teams,manager,onChanged});
 const ready=refresh().catch(e=>{message.textContent=e.message;throw e;});
 return {ready,refresh,destroy(){removed=true;epoch++;host.replaceChildren();}};
}
return Object.freeze({mount,mountCup});
});
