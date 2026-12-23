/* Deterministic answers only from an authorized season projection; no fabricated data or private records. */
(function(root,factory){const c=typeof module==='object'&&module.exports;const api=factory(c?require('./league-season-stats-center.js'):root.LeagueSeasonStatsCenter);if(c)module.exports=api;else root.LeagueSeasonAssistant=api})(typeof globalThis==='object'?globalThis:this,function(C){
'use strict';
const n=s=>String(s||'').replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/[آأإ]/g,'ا').replace(/[۰-۹]/g,c=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(c)).replace(/[٠-٩]/g,c=>'٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/\u200c/g,' ').trim().toLowerCase();
const link=[['آمار و فصل‌ها','/statistics/']];const unavailable=['داده رسمی و مجاز این فصل در دسترس نیست؛ نتیجه حدسی نمی‌دهم.',link];
function isSeasonQuestion(q){return /فصل|جدول|امتیاز|قهرمان|بازی بعدی|مسابقه بعدی|نتیجه|برنامه|پاس گل|گل زن|گلزن|فرم اخیر|ترکیب منتخب|قرارداد|قانون|تیم پنجم|تیم ششم|تیم های فعلی/.test(n(q))}
function answer(question,data,{archive=false,ownContract=null,viewerId=null,nowDate=null}={}){
 const q=n(question);if(/رمز|پسورد|تلفن|موبایل|ایمیل|توکن|کلید|خصوصی|کد ملی|نشانی خانه|گزارش خصوصی/.test(q))return ['اطلاعات خصوصی در پاسخ دستیار قابل ارائه نیست.',[]];
 if(!isSeasonQuestion(q))return null;
 if(/قرارداد/.test(q)){
  if(!/(?:قرارداد من|قراردادم|قرارداد خودم)/.test(q))return ['فقط وضعیت قرارداد خودت، در صورت مجوز حساب، قابل نمایش است.',[]];
  const own=C.contractStatus(ownContract,viewerId,viewerId);return [own?'وضعیت قرارداد خودت: '+C.label(own.status)+'؛ پایان: '+C.label(own.endDate):'وضعیت قرارداد شخصی در این نشست قابل تأیید نیست. به پنل حساب مراجعه کن.',[['حساب کاربری','/account/']]];
 }
 if(!data)return unavailable;
 let v;try{v=C.analyse(data,/حذفی|جام/.test(q)?'cup':/جدول|لیگ/.test(q)?'league':'all')}catch{return unavailable;}
 const scope='فصل '+data.season.title+(data.season.current?' (جاری)':' (آرشیوی/غیرجاری)');
 if((archive||/قبلی|گذشته|تاریخی|ارشیو/.test(q))&&data.season.current)return ['ابتدا فصل آرشیوی موردنظر را انتخاب کن؛ اطلاعات فصل جاری را به‌عنوان تاریخچه اعلام نمی‌کنم.',link];
 if(/قهرمان/.test(q)){
  const winners=data.honors.filter(h=>['league_champion','cup_champion','champion'].includes(h.type)).filter(h=>!/حذفی|جام/.test(q)||h.type==='cup_champion').map(h=>data.teams.find(t=>t.id===h.teamId)?.name).filter(Boolean);
  return [scope+': '+(winners.length?'قهرمان رسمی ثبت شده: '+[...new Set(winners)].join('، '):'قهرمان رسمی ثبت نشده است.'),link];
 }
 if(/فصل فعلی|فصل جاری|فصل چند|فصل چیست|فصل چیه/.test(q))return [data.season.current?scope+'؛ وضعیت: '+C.label(data.season.status):'فصل نمایش‌داده شده جاری نیست. برای فصل جاری از فهرست رسمی انتخاب کن.',link];
 if(/بازی بعدی|مسابقه بعدی|برنامه/.test(q)){
  const ms=v.matches.filter(m=>m.status==='scheduled'&&m.date&&(!nowDate||m.date>=nowDate)).sort((a,b)=>a.date.localeCompare(b.date)||(a.slot||0)-(b.slot||0));
  const chosen=ms.slice(0,/بعدی/.test(q)?1:8);return [scope+'\n'+(chosen.length?chosen.map(m=>`${m.date} | ${data.teams.find(t=>t.id===m.home)?.name} ـ ${data.teams.find(t=>t.id===m.away)?.name}`).join('\n'):'بازی آینده ثبت‌شده‌ای در داده مجاز دیده نمی‌شود.'),link];
 }
 if(/قانون/.test(q))return [scope+'\n'+(data.rules.length?data.rules.join('\n'):'قوانین مصوب این فصل در داده دریافت‌شده ثبت نشده‌اند.'),link];
 if(/قهرمان|جدول|امتیاز/.test(q)){const sorted=v.teams.slice().sort((a,b)=>(b.points??-1)-(a.points??-1));return [scope+'\n'+sorted.map(t=>t.name+' — '+C.label(t.points)+' امتیاز').join('\n'),link];}
 if(/پاس گل|گل زن|گلزن/.test(q)){const k=/پاس گل/.test(q)?'assists':'goals';if(!v.players.length||v.players.some(p=>p[k]===null))return [scope+': آمار کامل و قابل‌تأیید در دسترس نیست؛ رتبه حدسی نمی‌دهم.',link];return [scope+'\n'+v.players.slice().sort((a,b)=>b[k]-a[k]).map(p=>p.name+' — '+C.label(p[k])).join('\n'),link];}
 if(/تیم پنجم|تیم ششم|تیم های فعلی/.test(q)){return [scope+'\n'+data.teams.map(t=>t.name).join('، '),link];}
 if(/نتیجه|فرم اخیر/.test(q)){const matches=v.matches.filter(m=>m.official&&['played','approved'].includes(m.status)&&m.homeScore!==null&&m.awayScore!==null).sort((a,b)=>String(b.date).localeCompare(String(a.date))||(b.slot||0)-(a.slot||0));return [scope+'\n'+(matches.length?matches.slice(0,5).map(m=>`${m.date}: ${data.teams.find(t=>t.id===m.home)?.name} ${C.label(m.homeScore)} ـ ${C.label(m.awayScore)} ${data.teams.find(t=>t.id===m.away)?.name}`).join('\n'):'نتیجه رسمی ثبت‌شده‌ای در داده مجاز دیده نمی‌شود.'),link];}
 if(/ترکیب منتخب/.test(q))return [scope+'\n'+(v.awards.length?v.awards.map(a=>'هفته '+C.label(a.week)+': '+a.lineup.map(p=>data.players.find(x=>x.id===p.playerId)?.name).filter(Boolean).join('، ')).join('\n'):'در انتظار اعلام رسمی.'),link];
 return null;
}
return Object.freeze({isSeasonQuestion,answer});
});
