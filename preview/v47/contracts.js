/* V47 isolated prototype; only synthetic player records. No network or production storage. */
(function(root){
'use strict';
const DAY=86400000, choices={current:[3,7,14,'season'],next:[30,60,90,'season']};
const clone=x=>JSON.parse(JSON.stringify(x));
function dateOK(s){return typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s}
function add(s,n){if(!dateOK(s)||!Number.isInteger(n))throw Error('تاریخ نامعتبر');return new Date(Date.parse(s+'T00:00:00Z')+n*DAY).toISOString().slice(0,10)}
function days(a,b){if(!dateOK(a)||!dateOK(b))throw Error('تاریخ نامعتبر');return Math.round((Date.parse(b)-Date.parse(a))/DAY)}
function fail(msg){throw Error(msg)}
function seed(){return {revision:0,seq:0,today:'2026-12-03',season:'current',closedAt:null,plannedEnd:null,target:100,teams:[{id:'8/2',points:86},{id:'8/1',points:null},{id:'8/3',points:null}],players:[{id:'p1',name:'بازیکن نمونه ۱',team:'8/2'},{id:'p2',name:'بازیکن نمونه ۲',team:'8/2'},{id:'p3',name:'بازیکن نمونه ۳',team:'8/1'},{id:'p4',name:'بازیکن نمونه ۴',team:'8/3'}],contracts:[],offers:[],history:[]}}
function effectiveEnd(c,s){const bounds=[c.end,...(c.season===s.season?[s.closedAt,s.plannedEnd]:[])].filter(Boolean).sort();return bounds[0]||null}
function status(c,s){if(!c)return 'unregistered';if(c.state==='terminated'||c.state==='replaced')return c.state;if(c.season!==s.season)return 'expired';const end=effectiveEnd(c,s);if(end&&s.today>=end)return 'expired';if(s.today<c.start)return 'scheduled';return end&&days(s.today,end)<=3?'ending':'active'}
function active(c,s){return ['active','ending','scheduled'].includes(status(c,s))}
function current(s,id){return s.contracts.find(c=>c.player===id&&active(c,s))||null}
function latest(s,id){return s.contracts.filter(c=>c.player===id).at(-1)||null}
function expiry(s,duration,start=s.today){if(!choices[s.season]?.includes(duration))fail('مدت برای این فصل مجاز نیست.');if(!dateOK(start))fail('تاریخ شروع نامعتبر');if(s.closedAt||s.plannedEnd&&s.plannedEnd<=start)fail('فصل پایان یافته است.');const end=duration==='season'?null:add(start,duration);return [end,s.plannedEnd].filter(Boolean).sort()[0]||null}
function actorOK(a){return a&&['admin','captain','viewer','referee'].includes(a.role)}
function scope(a,p){return a.role==='admin'||a.role==='captain'&&a.team===p.team}
function checkSeason(s){if(s.closedAt||s.plannedEnd&&s.today>=s.plannedEnd)fail('فصل بسته است.')}
function event(s,type,p,extra={}){s.history.push({id:++s.seq,type,player:p||null,date:s.today,season:s.season,...extra})}
function close(s){if(s.closedAt)return; s.closedAt=s.today;s.contracts.filter(c=>c.season===s.season&&c.state==='signed').forEach(c=>{c.end=effectiveEnd(c,s)});s.offers.forEach(o=>{if(o.season===s.season&&o.status==='pending'){o.status='cancelled';event(s,'cancelled',o.player,{offer:o.id})}});event(s,'season_end',null)}
function run(original,a,cmd){if(!actorOK(a)||!cmd||typeof cmd!=='object')fail('درخواست نامعتبر');if(cmd.rev!==original.revision)fail('نسخه اطلاعات تغییر کرده؛ دوباره بررسی کنید.');const s=clone(original),type=cmd.type;const p=s.players.find(x=>x.id===cmd.player);const offer=s.offers.find(x=>x.id===cmd.offer);const admin=()=>{if(a.role!=='admin')fail('فقط مدیر مجاز است.')};const player=()=>{if(!p)fail('بازیکن پیدا نشد.');return p};const pending=()=>{if(!offer||offer.status!=='pending'||offer.season!==s.season)fail('درخواست معتبر نیست.');return offer};
 switch(type){
 case 'offer': {checkSeason(s);player();if(!scope(a,p))fail('دسترسی به تیم دیگر ممنوع است.');if(s.offers.some(o=>o.player===p.id&&o.season===s.season&&o.status==='pending'))fail('درخواست در انتظار وجود دارد.');const existing=current(s,p.id);if(existing&&existing.team!==p.team)fail('ابتدا وضعیت انتقال بررسی شود.');expiry(s,cmd.duration);const o={id:++s.seq,player:p.id,team:p.team,season:s.season,duration:cmd.duration,kind:existing?'renew':'new',base:existing?.id||null,created:s.today,status:'pending'};s.offers.push(o);event(s,'offer',p.id,{offer:o.id});break}
 case 'approve': {admin();checkSeason(s);const o=pending(),p2=s.players.find(x=>x.id===o.player);if(!p2||p2.team!==o.team)fail('عضویت بازیکن تغییر کرده است.');if(cmd.consent!==true||cmd.captainConsent!==true)fail('رضایت بازیکن و کاپیتان لازم است.');const c=current(s,o.player);if((c?.id||null)!==o.base)fail('قرارداد قبلی تغییر کرده است.');const priorEnd=c?effectiveEnd(c,s):null;if(c&&priorEnd===null)fail('قرارداد تا پایان فصل نیاز به تمدید ندارد.');const end=expiry(s,o.duration,priorEnd||s.today);if(c&&priorEnd&&end&&end<=priorEnd)fail('تمدید باید تاریخ پایان را افزایش دهد.');if(c)c.state='replaced';const item={id:++s.seq,player:o.player,team:o.team,season:s.season,duration:o.duration,start:s.today,end,state:'signed'};s.contracts.push(item);o.status='approved';event(s,o.kind==='renew'?'renewed':'signed',o.player,{contract:item.id});break}
 case 'reject':case 'cancel': {const o=pending();if(type==='reject')admin();else if(a.role!=='admin'&&!(a.role==='captain'&&a.team===o.team))fail('دسترسی ممنوع.');o.status=type==='reject'?'rejected':'cancelled';event(s,o.status,o.player,{offer:o.id});break}
 case 'terminate': {admin();player();const c=current(s,p.id);if(!c)fail('قرارداد فعالی وجود ندارد.');if(cmd.consent!==true)fail('رضایت بازیکن ثبت نشده است.');c.state='terminated';c.terminatedAt=s.today;s.offers.filter(o=>o.player===p.id&&o.status==='pending').forEach(o=>o.status='cancelled');event(s,'terminated',p.id,{contract:c.id});break}
 case 'advance': {admin();if(!Number.isInteger(cmd.days)||cmd.days<1||cmd.days>30)fail('بازه نامعتبر');s.today=add(s.today,cmd.days);if(s.plannedEnd&&s.today>=s.plannedEnd&&!s.closedAt){s.today=s.plannedEnd;close(s);s.today=add(original.today,cmd.days)}break}
 case 'plan': {admin();checkSeason(s);if(cmd.end!==null&&(!dateOK(cmd.end)||cmd.end<=s.today))fail('تاریخ پایان باید بعد از امروز باشد.');s.plannedEnd=cmd.end;event(s,'plan',null);break}
 case 'points': {admin();checkSeason(s);const t=s.teams.find(x=>x.id===cmd.team);if(!t||!Number.isSafeInteger(cmd.points)||cmd.points<0||cmd.points>10000)fail('امتیاز نامعتبر');t.points=cmd.points;event(s,'simulated_points',null);if(s.teams.some(x=>x.points!==null&&x.points>=s.target))close(s);break}
 case 'close':admin();checkSeason(s);close(s);break;
 case 'next':admin();if(!s.closedAt||s.season!=='current')fail('ابتدا فصل فعلی باید تمام شود.');s.season='next';s.closedAt=null;s.plannedEnd=null;s.teams=['8/1','8/2','8/3','نمونه ۴','نمونه ۵','نمونه ۶'].map(id=>({id,points:null}));event(s,'season_next',null);break;
 default: fail('عملیات نامعتبر');
 }
 s.revision++;return s
}
function view(s,a){const manage=a.role==='admin',captain=a.role==='captain';return {players:s.players.map(p=>({id:p.id,name:p.name,team:p.team,contract:latest(s,p.id),active:current(s,p.id),status:status(latest(s,p.id),s)})),offers:s.offers.filter(o=>manage||captain&&a.team===o.team),history:s.history.filter(e=>manage||['signed','renewed','terminated','season_end','season_next'].includes(e.type))}}
function reminders(s){return s.contracts.filter(c=>active(c,s)).map(c=>({id:c.id,player:c.player,days:effectiveEnd(c,s)?days(s.today,effectiveEnd(c,s)):null})).filter(c=>c.days===3||c.days===1)}
const api={choices,seed,run,view,status,current,latest,expiry,effectiveEnd,reminders,days,add,dateOK};if(typeof module==='object'&&module.exports)module.exports=api;else root.Contracts47=api;
})(typeof globalThis==='object'?globalThis:this);
