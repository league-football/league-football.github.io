/* Private normalized match roster UI. The host supplies an authorized client,
   active season, match identity and the selected role; permissions are enforced
   again by server RPC. No endpoint, credentials or automatic writes. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LeagueMatchRosterUI=api})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
const statusLabels={none:'ثبت نشده',draft:'پیش‌نویس',submitted:'در انتظار بررسی مدیر',approved:'تأییدشده','changes-requested':'نیازمند اصلاح','not-approved':'هنوز تأیید نشده است.'};
const attendanceLabels={present:'حاضر',absent:'غایب',unknown:'نامشخص'};
const positions=[['gk','دروازه‌بان'],['def','مدافع'],['mid','هافبک'],['att','مهاجم']];
function mount(host,{client,seasonId,matchId,role,teams=[],onChanged=()=>{}}={}){
 if(!host?.ownerDocument||!client?.rpc||typeof seasonId!=='string'||typeof matchId!=='string'||!['manager','captain','referee'].includes(role))throw Error('Authorized match roster context required');
 let destroyed=false,busy=false;
 const doc=host.ownerDocument,el=(p,tag,text='',attrs={})=>{const e=doc.createElement(tag);e.textContent=text;for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));p.append(e);return e;};
 const select=(p,label,opts,value)=>{const l=el(p,'label',label);const x=el(l,'select');for(const [v,t] of opts)el(x,'option',t,{value:v});x.value=value;return x;};
 const input=(p,label,attrs={})=>el(el(p,'label',label),'input','',attrs);
 const btn=(p,label,fn)=>{const x=el(p,'button',label,{type:'button'});x.onclick=()=>{if(!busy&&!destroyed)void Promise.resolve().then(fn).catch(e=>{if(!message.textContent.startsWith('درخواست'))message.textContent=e.message;});};return x;};
 const teamName=id=>teams.find(t=>t.id===id)?.name||id;
 host.replaceChildren();el(host,'h3','صلاحیت، حضور و ترکیب مسابقه');
 const message=el(host,'p','',{role:'status','aria-live':'polite'}),body=el(host,'div');
 const rpc=async(name,args)=>{const out=await client.rpc(name,args);if(out?.error)throw Error(out.error.message||'خطای سرور');if(!out?.data)throw Error('پاسخ سرور نامعتبر است.');return out.data};
 async function refresh(){if(destroyed)return;const data=await rpc('league_match_roster_v2_view',{sid:seasonId,fid:matchId,role_arg:role});if(!destroyed)render(data)}
 async function action(op,t,args={}){
  if(busy||destroyed)return;
  busy=true;host.setAttribute('aria-busy','true');
  try{
   let result;
   try{result=await rpc('league_match_roster_v2_action',{op,args:{...args,seasonId,id:matchId,teamId:t.teamId,expectedRevision:t.revision}});}
   catch(e){message.textContent='درخواست تأیید نشد: '+e.message;try{await refresh()}catch{};return;}
   message.textContent='تغییر ثبت شد.';render(result);try{await onChanged(result)}catch{message.textContent='ثبت در سرور تأیید شد؛ به‌روزرسانی سایر بخش‌ها ناموفق بود. دوباره ثبت نکنید.';}
  }finally{busy=false;host.setAttribute('aria-busy','false')}
 }
 function renderLineup(sec,t){
  el(sec,'p','وضعیت ترکیب: '+(statusLabels[t.status]||t.status));
  if(t.approvalReason&&role!=='referee')el(sec,'p',t.approvalReason);
  const ul=el(sec,'ul');for(const p of t.lineup||[])el(ul,'li',(p.name||p.id)+' — '+(p.role==='starter'?'اصلی':'ذخیره')+' / '+(positions.find(x=>x[0]===p.position)?.[1]||p.position));
  if(!(t.lineup||[]).length)el(sec,'p','ترکیبی برای این نقش در دسترس نیست.');
 }
 function managerPanel(sec,t,editable){
  renderLineup(sec,t);
  for(const p of t.roster||[]){
   const row=el(sec,'article');el(row,'strong',p.name||p.id);el(row,'p','حضور: '+(attendanceLabels[p.attendance]||'نامشخص'));
   if(!editable){el(row,'p','صلاحیت: '+(p.eligible===true?'مجاز':p.eligible===false?'غیرمجاز':'نامشخص'));continue;}
   const elig=select(row,'صلاحیت',[['','انتخاب'],['yes','مجاز'],['no','غیرمجاز']],p.eligible===true?'yes':p.eligible===false?'no':'');
   const why=input(row,'دلیل رسمی',{type:'text',minlength:5,maxlength:500});
   btn(row,'ثبت صلاحیت',()=>{if(!elig.value||why.value.trim().length<5)throw Error('صلاحیت و دلیل معتبر لازم است.');return action('eligibility',t,{playerId:p.id,eligible:elig.value==='yes',reason:why.value});});
  }
  if(editable&&t.status==='submitted'){
   const why=input(sec,'دلیل بررسی ترکیب',{type:'text',minlength:5,maxlength:500});
   for(const [op,label] of [['approve-lineup','تأیید ترکیب'],['return-lineup','بازگرداندن برای اصلاح']])btn(sec,label,()=>{if(why.value.trim().length<5)throw Error('دلیل بررسی لازم است.');return action(op,t,{reason:why.value});});
  }
 }
 function captainPanel(sec,t,editable){
  renderLineup(sec,t);if(!editable)return;
  const attendance=el(sec,'details');el(attendance,'summary','ثبت حضور بازیکنان');attendance.open=true;
  for(const p of t.roster||[]){
   const row=el(attendance,'article');el(row,'strong',p.name||p.id);
   const att=select(row,'وضعیت حضور',Object.entries(attendanceLabels),p.attendance||'unknown');
   btn(row,'ثبت حضور',()=>action('attendance',t,{playerId:p.id,status:att.value}));
  }
  const builder=el(sec,'details');el(builder,'summary','ویرایش و ارسال ترکیب');builder.open=true;
  const old=new Map((t.lineup||[]).map(x=>[x.id,x])),rows=[];
  for(const p of t.roster||[]){
   const a=old.get(p.id),allowed=p.eligible===true&&p.attendance!=='absent';
   const row=el(builder,'article');el(row,'strong',p.name||p.id);
   const check=input(row,allowed?'در ترکیب':'غیرمجاز یا غایب',{type:'checkbox'});check.checked=allowed&&!!a;check.disabled=!allowed;
   const playerRole=select(row,'نقش',[['starter','اصلی'],['bench','ذخیره']],a?.role||'starter');
   const pos=select(row,'پست',positions,a?.position||'att');
   playerRole.disabled=pos.disabled=!allowed;rows.push({p,check,playerRole,pos});
  }
  const players=()=>rows.filter(r=>r.check.checked&&!r.check.disabled).map(r=>({id:r.p.id,role:r.playerRole.value,position:r.pos.value}));
  btn(builder,'ذخیره پیش‌نویس ترکیب',()=>action('save-lineup',t,{players:players()}));
  btn(builder,'ارسال ترکیب برای مدیر',()=>action('submit-lineup',t,{players:players()}));
 }
 function render(data){
  if(destroyed)return;body.replaceChildren();
  if(data.role!==role||!Array.isArray(data.teams))throw Error('پاسخ نقش نامعتبر است.');
  if(!data.editable&&role!=='referee')el(body,'p','ترکیب و حضور پس از شروع مسابقه فقط قابل مشاهده است.');
  for(const t of data.teams){
   const sec=el(body,'section');el(sec,'h4',teamName(t.teamId));
   if(role==='manager')managerPanel(sec,t,data.editable===true);
   else if(role==='captain')captainPanel(sec,t,data.editable===true);
   else renderLineup(sec,t);
  }
 }
 btn(host,'به‌روزرسانی ترکیب',()=>refresh());
 const ready=refresh().catch(e=>{message.textContent=e.message;throw e;});
 return {ready,refresh,destroy(){destroyed=true;host.replaceChildren();}};
}
return Object.freeze({mount});
});
