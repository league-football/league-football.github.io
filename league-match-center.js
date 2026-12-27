/* Season-scoped public match detail, independent of production. Server must enforce
   authorization; this view intentionally does not carry private reports or appeals. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LeagueMatchCenter=api})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
const list=x=>Array.isArray(x)?x:[];
const validScore=x=>Number.isSafeInteger(x)&&x>=0;
const allowed=new Set(['scheduled','in_progress','pending_review','approved','played','postponed','cancelled']);
const official=m=>['played','approved'].includes(m.status)&&m.official===true&&validScore(m.homeScore)&&validScore(m.awayScore);
function detail(fixtures,seasonId,id){
  if(typeof seasonId!=='string'||!seasonId.trim()||typeof id!=='string'||!id.trim())throw Error('شناسه فصل و مسابقه لازم است.');
  const rows=list(fixtures).filter(m=>m&&m.seasonId===seasonId&&m.id===id);
  if(!rows.length)return null;
  let m=rows[0];for(const row of rows.slice(1)){if((row.revision??0)>(m.revision??0))m=row;else if((row.revision??0)===(m.revision??0)&&JSON.stringify(row)!==JSON.stringify(m))throw Error('تعارض نسخه مسابقه');}
  if(!allowed.has(m.status))throw Error('وضعیت مسابقه نامعتبر است.');
  const isOfficial=official(m);
  const isLive=m.status==='in_progress'&&validScore(m.liveHomeScore)&&validScore(m.liveAwayScore);
  const isPending=m.status==='pending_review';
  // Upstream server must provide only explicitly shareable fields. Never render notes,
  // user IDs, cards, private reports or appeals by copying arbitrary input objects.
  const pregame=['scheduled','in_progress'].includes(m.status);
  const known=pregame&&Object.prototype.hasOwnProperty.call(m,'refereeLabel');
  const publicLabel=known&&typeof m.refereeLabel==='string'?m.refereeLabel.trim():null;
  // Match lineup prediction is derived by the public server from complete
  // official actual participation, not private lineups or inferred starters.
  const source=m.status==='scheduled'&&m.publicPregamePrediction?.generated===true&&m.publicPregamePrediction?.publishPlayers===true&&m.publicPregamePrediction?.source==='official-complete-participation'&&m.publicPregamePrediction?.basisMatches===3?m.publicPregamePrediction:{};
  const pregameLineups=list(source.teams).filter(t=>t&&['home','away'].includes(t.team)).map(t=>({team:t.team,expectedCount:Number.isSafeInteger(t.expectedCount)&&t.expectedCount>0&&t.expectedCount<=30?t.expectedCount:null,players:list(t.players).filter(p=>p&&typeof p.name==='string'&&p.name.trim()&&['gk','def','mid','att'].includes(p.position)).map(p=>({name:p.name.trim(),position:p.position}))}));
  const share=m.publicDetails&&m.publicDetails.approved===true&&isOfficial?m.publicDetails:{};
  const namedGoals=list(share.goals).filter(g=>g&&['home','away'].includes(g.team)).map(g=>({team:g.team,scorerLabel:typeof g.scorerLabel==='string'?g.scorerLabel:null,ownGoal:g.ownGoal===true,minute:Number.isSafeInteger(g.minute)&&g.minute>=0?g.minute:null}));
  return {id:m.id,seasonId:m.seasonId,home:String(m.home||''),away:String(m.away||''),date:m.date??null,slot:m.slot??null,competition:m.competition??null,status:m.status,revision:m.revision??0,
   score:isOfficial?{kind:'official',home:m.homeScore,away:m.awayScore}:isLive?{kind:'live',home:m.liveHomeScore,away:m.liveAwayScore}:null,awaitingReview:isPending,
   pregameLineups,officialGoals:namedGoals,publicLineups:list(share.lineups).filter(x=>x&&['home','away'].includes(x.team)).map(x=>({team:x.team,players:list(x.players).filter(p=>typeof p==='string')})),
   refereeAssignmentKnown:known,refereeLabel:pregame?publicLabel||null:typeof share.refereeLabel==='string'?share.refereeLabel:null,officialSummary:typeof share.summary==='string'?share.summary:null,
   updatedAt:typeof m.serverUpdatedAt==='string'?m.serverUpdatedAt:null};
}
function href(seasonId,id){return '#match/'+encodeURIComponent(seasonId)+'/'+encodeURIComponent(id)}
function route(hash){const match=/^#match\/([^/]+)\/([^/]+)$/.exec(String(hash||''));if(!match)return null;try{const seasonId=decodeURIComponent(match[1]),id=decodeURIComponent(match[2]);return seasonId&&id?{seasonId,id}:null}catch{return null}}
const faDigits=value=>String(value).replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d]);
const dateFormatter=new Intl.DateTimeFormat('fa-IR',{calendar:'persian',numberingSystem:'arabext',timeZone:'Asia/Tehran',weekday:'long',year:'numeric',month:'long',day:'numeric'});
const timeFormatter=new Intl.DateTimeFormat('fa-IR',{numberingSystem:'arabext',timeZone:'Asia/Tehran',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function localDay(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;
 const date=new Date(value+'T12:00:00Z');return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value?dateFormatter.format(date):null;
}
function localStamp(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/i.test(value))return null;
 if(!localDay(value.slice(0,10)))return null;const date=new Date(value);
 return Number.isFinite(date.getTime())?{dateTime:date.toISOString(),label:dateFormatter.format(date)+'، ساعت '+timeFormatter.format(date)+' (به وقت تهران)'}:null;
}
const competitionLabel=value=>new Map([['league','لیگ'],['cup','جام حذفی'],['لیگ','لیگ'],['جام حذفی','جام حذفی']]).get(value)??(value?'نوع مسابقه نامشخص':null);
const labels={scheduled:'برنامه‌ریزی‌شده',in_progress:'در جریان',pending_review:'در انتظار تأیید مدیر',played:'نتیجه رسمی',approved:'نتیجه رسمی',postponed:'تعویق',cancelled:'لغو'};
function render(container,data){
 if(!container||!container.ownerDocument)throw Error('Invalid container');const doc=container.ownerDocument;
 container.replaceChildren();const create=(tag,value,parent=container)=>{const e=doc.createElement(tag);e.textContent=value;parent.appendChild(e);return e;};
 if(!data){create('p','مسابقه یافت نشد.');return;}
 create('h2',data.home+' — '+data.away);create('p',labels[data.status]||'وضعیت نامشخص');
 const meta=create('p',[localDay(data.date),data.slot!=null?'زنگ '+faDigits(data.slot):null,competitionLabel(data.competition)].filter(Boolean).join(' · '));meta.className='match-detail-meta';meta.dir='rtl';
 if(data.score)create('strong',(data.score.kind==='official'?'نتیجه رسمی: ':'نتیجه موقت: ')+data.score.home+' – '+data.score.away);
 else if(data.awaitingReview)create('p','نتیجه هنوز رسمی نشده است.');
 if(['scheduled','in_progress'].includes(data.status)){const block=create('div','');block.className='rule-item';create('h3','داور مسابقه',block);create('p',data.refereeLabel||(data.refereeAssignmentKnown?'تعیین نشده':'اطلاعات داور در دسترس نیست'),block);}
 else if(data.refereeLabel)create('p','داور: '+data.refereeLabel);
 if(data.status==='scheduled'){
  const block=create('div','');block.className='rule-item';create('h3','ترکیب احتمالی',block);
  create('small','بر اساس حضور ثبت‌شده در حداقل دو بازی از سه بازی رسمی اخیر و پست‌های پرتکرار؛ ترکیب قطعی نیست.',block).className='match-detail-secondary';
  const formations=create('div','',block);formations.className='pregame-formation-grid';
  if(formations.style){formations.style.display='grid';formations.style.gap='12px';formations.style.gridTemplateColumns='repeat(auto-fit,minmax(min(100%,300px),1fr))';}
  const groups=[['att','خط حمله'],['mid','خط میانی'],['def','خط دفاع'],['gk','دروازه‌بان']];
  for(const [team,name] of [['home',data.home],['away',data.away]]){
   const side=create('div','',formations);side.className='pregame-formation-side';if(side.style)side.style.minWidth='0';
   create('h4',name,side);
   const predicted=list(data.pregameLineups).find(t=>t.team===team),players=predicted?.players||[];
   if(predicted?.expectedCount&&players.length<predicted.expectedCount)create('small',faDigits(players.length)+' از '+faDigits(predicted.expectedCount)+' نفر با سابقه کافی؛ ترکیب ناقص است.',side).className='match-detail-secondary';
   const pitch=create('div','',side);pitch.className='pro-pitch pregame-formation-pitch';
   if(!players.length){const empty=create('div','',pitch);empty.className='pro-pitch-line';create('p','هنوز اعلام نشده',empty);continue;}
   for(const [key,label] of groups){
    const line=create('div','',pitch);line.className='pro-pitch-line';create('small',label,line);const row=create('div','',line);
    for(const p of players.filter(x=>x.position===key)){
     const tile=create('div','',row);tile.className='pro-pitch-player';if(tile.style)tile.style.cursor='default';
     const shirt=create('span','–',tile);shirt.className='pro-shirt';if(shirt.style)shirt.style.setProperty('--team-accent',team==='home'?'#78b9e8':'#f5cb70');
     create('span',p.name,tile);
    }
   }
  }
 }
 if(data.score?.kind==='official'){
  const stats=data.matchStats||{},unknown='ثبت نشده';
  // The detailed public report contains the actual scorer labels and assists.
  // The summary projection can intentionally omit player labels; do not render
  // it as a second, misleading list when the detailed report is available.
  const basic=list(data.officialGoals),rich=list(stats.goals).filter(g=>g&&['home','away'].includes(g.team));
  const aligned=rich.length===basic.length&&rich.every((g,i)=>g.team===basic[i].team);
  const useRich=rich.length>0&&(aligned||!basic.length||rich.length>=basic.length);
  const rows=useRich?rich.map((g,i)=>({...g,scorerLabel:g.scorerLabel||(aligned?basic[i].scorerLabel:null),ownGoal:aligned&&basic[i].ownGoal===true})):basic;
  if(rows.length){
   create('h3',useRich?'گل‌زن و پاس گل':'گل‌ها');const ul=create('ul','');
   for(const g of rows)create('li',(g.team==='home'?data.home:data.away)+': '+(g.scorerLabel||'گل‌زن نامشخص')+(g.ownGoal?' (گل به خودی)':g.goalType==='penalty'?' (پنالتی)':g.goalType==='free-kick'?' (کاشته)':'')+(useRich?' | پاس گل: '+(g.assistStatus==='none'?'بدون پاس گل':g.assistLabel||unknown):''),ul);
  }
  if(!useRich)create('p','پاس گل: '+unknown);
  create('h3','کارت‌ها');if(Array.isArray(stats.cards)){if(!stats.cards.length)create('p','بدون کارت ثبت شد.');for(const c of stats.cards)create('p',(c.playerLabel||unknown)+' · '+(c.yellow===2?'دو اخطار و اخراج':c.yellow===1?'یک کارت زرد':'')+(c.red?' · قرمز مستقیم':''));}else create('p','ثبت نشده یا برای این نقش در دسترس نیست.');
  create('h3','منتخب‌های مسابقه');for(const [key,label] of [['bestDefenderLabel','بهترین مدافع'],['bestGoalkeeperLabel','بهترین دروازه‌بان'],['bestPlayerLabel','بهترین بازیکن مسابقه']])create('p',label+': '+(stats[key]||unknown));
 }
 if(data.publicLineups.length){create('h3','ترکیب‌های منتشرشده');for(const t of data.publicLineups)create('p',(t.team==='home'?data.home:data.away)+': '+t.players.join('، '));}
 if(data.officialSummary)create('p',data.officialSummary);const stamp=localStamp(data.updatedAt);if(stamp){const note=create('small','آخرین به‌روزرسانی سرور: ');note.className='match-detail-secondary';note.dir='rtl';const time=create('time',stamp.label,note);time.dateTime=stamp.dateTime;time.dir='rtl';}
}
const bound=new WeakSet();
function bindDashboard(container){
 if(!container||bound.has(container))return;bound.add(container);let down=null,moved=false;
 const cardFor=target=>target&&typeof target.closest==='function'?target.closest('[data-match-href]'):null;
 const interactive=target=>target&&typeof target.closest==='function'&&target.closest('a,button,input,select,textarea,[contenteditable=true]');
 const open=card=>{const dest=card&&card.getAttribute('data-match-href');if(dest&&route(dest))container.ownerDocument.defaultView.location.hash=dest;};
 container.addEventListener('pointerdown',e=>{down=cardFor(e.target)?{x:e.clientX,y:e.clientY}:null;moved=false;});
 container.addEventListener('pointermove',e=>{if(down&&Math.hypot(e.clientX-down.x,e.clientY-down.y)>12)moved=true;});
 container.addEventListener('pointercancel',()=>{moved=true;down=null;});
 container.addEventListener('pointerup',e=>{if(down&&Math.hypot(e.clientX-down.x,e.clientY-down.y)>12)moved=true;down=null;});
 container.addEventListener('click',e=>{if(moved||e.defaultPrevented||interactive(e.target)||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;open(cardFor(e.target));});
 container.addEventListener('keydown',e=>{const card=cardFor(e.target);if(!e.defaultPrevented&&card===e.target&&(e.key==='Enter'||e.key===' ')){e.preventDefault();open(card);}});
}
return Object.freeze({detail,href,route,render,bindDashboard});
});
