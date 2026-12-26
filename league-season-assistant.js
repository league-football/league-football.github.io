/* Deterministic answers only from an authorized season projection; no fabricated data or private records. */
(function(root,factory){const c=typeof module==='object'&&module.exports;const api=factory(c?require('./league-season-stats-center.js'):root.LeagueSeasonStatsCenter);if(c)module.exports=api;else root.LeagueSeasonAssistant=api})(typeof globalThis==='object'?globalThis:this,function(C){
'use strict';
const n=s=>String(s||'').replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/[آأإ]/g,'ا').replace(/[۰-۹]/g,c=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(c)).replace(/[٠-٩]/g,c=>'٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/\u200c/g,' ').trim().toLowerCase();
const link=[['آمار و فصل‌ها','/statistics/']];const unavailable=['داده رسمی و مجاز این فصل در دسترس نیست؛ نتیجه حدسی نمی‌دهم.',link];
const recorded=m=>m.official&&['played','approved'].includes(m.status)&&m.homeScore!==null&&m.awayScore!==null;
const scopeLabel=data=>data.season.title+(data.season.current?' (جاری)':' (آرشیوی/غیرجاری)');
function isSeasonQuestion(q){return /فصل|جدول|امتیاز|قهرمان|بازی بعدی|مسابقه بعدی|نتیجه|نتایج|برنامه|پاس گل|پاسور|اسیست|گل زن|گلزن|بیشترین گل|اقای گل|بودجه|پول تیم|فرم اخیر|ترکیب منتخب|قرارداد|قانون|تیم پنجم|تیم ششم|تیم های فعلی/.test(n(q))}
function selectedWeek(rows,nowDate){if(typeof nowDate!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(nowDate))return rows;const day=new Date(nowDate+'T12:00:00Z');if(!Number.isFinite(day.getTime()))return rows;day.setUTCDate(day.getUTCDate()-(day.getUTCDay()+1)%7);const start=day.toISOString().slice(0,10);day.setUTCDate(day.getUTCDate()+7);const end=day.toISOString().slice(0,10);return rows.filter(m=>m.date>=start&&m.date<end);}
function counts(rows,players,type){const out=new Map(players.map(p=>[p.id,0]));for(const m of rows){const seen=new Set();for(const e of m.events||[]){if(e.type!==type||e.ownGoal||e.official===false||!out.has(e.playerId))continue;if(e.id){if(seen.has(e.id))continue;seen.add(e.id);}out.set(e.playerId,out.get(e.playerId)+1);}}return out;}
function rankRecorded(rows,players,type){const c=counts(rows,players,type);return players.map(p=>({name:p.name,score:c.get(p.id)||0})).filter(p=>p.score>0).sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name,'fa'));}
function mergeCurrent(legacy,source,market){
 if(!source?.season?.current)return legacy;
 const matches=source.fixtures.filter(recorded),goals=counts(matches,source.players,'goal'),assists=counts(matches,source.players,'assist'),goalKnown=matches.length>0&&matches.every(m=>m.goalCoverage===true&&Array.isArray(m.events)),assistKnown=matches.length>0&&matches.every(m=>m.assistCoverage===true&&Array.isArray(m.events));
 const byTeam=new Map(source.teams.map(t=>[t.id,t.name])),standings=new Map(source.officialStandings.map(t=>[t.teamId,t.points])),oldTeams=new Map(legacy.teams.map(t=>[t.name,t])),oldPlayers=new Map(legacy.players.map(p=>[p.id,p]));
 const isMarketCurrent=market?.performance_value_active===true&&market.performance_value_season===source.season.id&&market.performance_values&&typeof market.performance_values==='object';
 return {...legacy,seasonId:source.season.id,
  teams:source.teams.map(t=>({...oldTeams.get(t.name),name:t.name,points:standings.get(t.id)??null,budget:t.budgetBasis==='current'?t.budget:null,captain:source.players.find(p=>p.id===t.captainId)?.name??null})),
  players:source.players.filter(p=>p.currentMember!==false&&oldPlayers.has(p.id)).map(p=>{const tier=isMarketCurrent?market.performance_values[p.id]?.tier:null;return {...oldPlayers.get(p.id),id:p.id,name:p.name,team:byTeam.get(p.teamId),position:p.position||oldPlayers.get(p.id)?.position||null,price:Number.isSafeInteger(tier)&&tier>=1&&tier<=6?tier:null,goals:goalKnown?goals.get(p.id)||0:null,assists:assistKnown?assists.get(p.id)||0:null}}),
  fixtures:source.fixtures.map(m=>({date:m.date,slot:m.slot,type:m.competition==='league'?'لیگ':m.competition==='cup'?'جام حذفی':'',home:byTeam.get(m.home),away:byTeam.get(m.away),status:recorded(m)?'played':m.status,homeScore:recorded(m)?m.homeScore:null,awayScore:recorded(m)?m.awayScore:null,scorers:recorded(m)?(m.events||[]).filter(e=>e.type==='goal'&&!e.ownGoal&&e.official!==false).map(e=>({playerId:e.playerId})):[]}))};
}
function answer(question,data,{archive=false,ownContract=null,viewerId=null,nowDate=null,period='auto'}={}){
 const q=n(question);if(/رمز|پسورد|تلفن|موبایل|ایمیل|توکن|کلید|خصوصی|کد ملی|نشانی خانه|گزارش خصوصی/.test(q))return ['اطلاعات خصوصی در پاسخ دستیار قابل ارائه نیست.',[]];
 if(!isSeasonQuestion(q))return null;
 if(/قرارداد/.test(q)){
  if(!/(?:قرارداد من|قراردادم|قرارداد خودم)/.test(q))return ['فقط وضعیت قرارداد خودت، در صورت مجوز حساب، قابل نمایش است.',[]];
  const own=C.contractStatus(ownContract,viewerId,viewerId);return [own?'وضعیت قرارداد خودت: '+C.label(own.status)+'؛ پایان: '+C.label(own.endDate):'وضعیت قرارداد شخصی در این نشست قابل تأیید نیست. به پنل حساب مراجعه کن.',[['حساب کاربری','/account/']]];
 }
 if(!data)return unavailable;
 let v;try{v=C.analyse(data,/حذفی|جام/.test(q)?'cup':/جدول|لیگ/.test(q)?'league':'all')}catch{return unavailable;}
 const scope=scopeLabel(data);
 if((archive||/قبلی|گذشته|تاریخی|ارشیو/.test(q))&&data.season.current)return ['ابتدا فصل آرشیوی موردنظر را انتخاب کن؛ اطلاعات فصل جاری را به‌عنوان تاریخچه اعلام نمی‌کنم.',link];
 const wk=period==='week'||/این هفته|هفته جاری/.test(q),all=period==='all'||/کل تاریخ|تمام دوران|همه زمان|همه فصل/.test(q);
 const suffix=all?'\nآمار جامع تمام فصل‌ها تأیید نشده؛ فقط داده‌های همین فصل نمایش داده شده‌اند.':'';
 if(/بودجه|پول تیم/.test(q)){
  const rows=data.teams.filter(t=>!data.teams.some(x=>q.includes(n(x.name)))||q.includes(n(t.name)));
  return [scope+'؛ بودجه رسمی تیم‌ها\n'+rows.map(t=>t.name+' — '+(t.budgetBasis==='current'||t.budgetBasis==='final'?C.label(t.budget):'ثبت نشده')+' میلیون مجازی').join('\n')+suffix,[['بودجه تیم‌ها','/#table/budgets']]];
 }
 if(/قهرمان/.test(q)){
  if(/چند امتیاز|حد نصاب|امتیاز.*برای قهرمان/.test(q))return null;
  const winners=data.honors.filter(h=>['league_champion','cup_champion','champion'].includes(h.type)).filter(h=>!/حذفی|جام/.test(q)||h.type==='cup_champion').map(h=>data.teams.find(t=>t.id===h.teamId)?.name).filter(Boolean);
  return [scope+': '+(winners.length?'قهرمان رسمی ثبت شده: '+[...new Set(winners)].join('، '):'قهرمان رسمی ثبت نشده است.')+suffix,link];
 }
 if(/فصل فعلی|فصل جاری|فصل چند|فصل چیست|فصل چیه/.test(q))return [data.season.current?scope+'؛ وضعیت: '+({active:'فعال',paused:'تعلیق',closed:'پایان‌یافته',archived:'بایگانی‌شده'}[data.season.status]||C.label(data.season.status)):'فصل نمایش‌داده شده جاری نیست. برای فصل جاری از فهرست رسمی انتخاب کن.',link];
 if(/بازی بعدی|مسابقه بعدی|برنامه/.test(q)){
  let ms=v.matches.filter(m=>m.status==='scheduled'&&m.date&&(!nowDate||m.date>=nowDate)).sort((a,b)=>a.date.localeCompare(b.date)||(a.slot||0)-(b.slot||0));if(wk)ms=selectedWeek(ms,nowDate);
  const chosen=ms.slice(0,/بعدی/.test(q)?1:8);return [scope+'\n'+(chosen.length?chosen.map(m=>`${C.label(m.date)} | ${data.teams.find(t=>t.id===m.home)?.name} ـ ${data.teams.find(t=>t.id===m.away)?.name}`).join('\n'):'بازی آینده ثبت‌شده‌ای در داده مجاز دیده نمی‌شود.')+suffix,link];
 }
 if(/قانون/.test(q))return [scope+'\n'+(data.rules.length?data.rules.join('\n'):'قوانین مصوب این فصل در داده دریافت‌شده ثبت نشده‌اند.'),link];
 if(/پاس گل|پاسور|اسیست|گل زن|گلزن|اقای گل|بیشترین گل/.test(q)){
  const type=/پاس گل|پاسور|اسیست/.test(q)?'assist':'goal',word=type==='assist'?'پاس گل':'گل',matches=(wk?selectedWeek(v.matches,nowDate):v.matches).filter(recorded);
  if(!data.players.length)return [scope+': آمار کامل و قابل‌تأیید در دسترس نیست؛ رتبه حدسی نمی‌دهم.',link];
  const rows=rankRecorded(matches,data.players,type),complete=matches.length>0&&matches.every(m=>m[type==='assist'?'assistCoverage':'goalCoverage']===true&&Array.isArray(m.events));
  if(!rows.length&&!complete)return [scope+': آمار کامل و قابل‌تأیید در دسترس نیست؛ رتبه حدسی نمی‌دهم.',link];
  const heading=scope+'؛ بیشترین '+word+' ثبت‌شده'+(wk?' این هفته':'');
  const caution=!complete?'\nپوشش تمام '+word+'ها تأیید نشده؛ رتبه قطعی نیست.':!data.completeFixtureHistory?'\nشمارش از مسابقات رسمی موجود است؛ پوشش کل تاریخ فصل جداگانه تأیید نشده.':'';
  return [heading+'\n'+(rows.length?rows.slice(0,10).map(p=>p.name+' — '+C.label(p.score)+' '+word).join('\n'):'در مسابقات رسمی بررسی‌شده '+word+' ثبت نشده است.')+caution+suffix,link];
 }
 if(/قهرمان|جدول|امتیاز/.test(q)){
  if(data.officialProvided){if(!data.officialStandings.length)return unavailable;const sorted=data.officialStandings.slice().sort((a,b)=>a.rank-b.rank||b.points-a.points);return [scope+'؛ جدول رسمی لیگ\n'+sorted.map(t=>C.label(t.rank)+'. '+data.teams.find(x=>x.id===t.teamId)?.name+' — '+C.label(t.points)+' امتیاز').join('\n')+suffix,[['جدول لیگ','/#table']]];}
  const sorted=v.teams.slice().sort((a,b)=>(b.points??-1)-(a.points??-1));return [scope+'\n'+sorted.map(t=>t.name+' — '+C.label(t.points)+' امتیاز').join('\n')+suffix,link];
 }
 if(/تیم پنجم|تیم ششم|تیم های فعلی/.test(q)){return [scope+'\n'+data.teams.map(t=>t.name).join('، '),link];}
 if(/نتیجه|نتایج|فرم اخیر/.test(q)){let matches=v.matches.filter(recorded);if(wk)matches=selectedWeek(matches,nowDate);matches.sort((a,b)=>String(b.date).localeCompare(String(a.date))||(b.slot||0)-(a.slot||0));return [scope+(wk?'؛ نتایج رسمی این هفته':'')+'\n'+(matches.length?matches.slice(0,wk?20:5).map(m=>`${C.label(m.date)}: ${data.teams.find(t=>t.id===m.home)?.name} ${C.label(m.homeScore)} ـ ${C.label(m.awayScore)} ${data.teams.find(t=>t.id===m.away)?.name}`).join('\n'):'نتیجه رسمی ثبت‌شده‌ای در داده مجاز این بازه دیده نمی‌شود.')+suffix,[['نتایج رسمی','/#matches/results']]];}
 if(/ترکیب منتخب/.test(q))return [scope+'\n'+(v.awards.length?v.awards.map(a=>'هفته '+C.label(a.week)+': '+a.lineup.map(p=>data.players.find(x=>x.id===p.playerId)?.name).filter(Boolean).join('، ')).join('\n'):'در انتظار اعلام رسمی.'),link];
 return null;
}
return Object.freeze({isSeasonQuestion,answer,mergeCurrent});
});
