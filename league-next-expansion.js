/* Phase 1: derived statistics and read-only competition views. No writes to league state. */
let expansionTab='h2h',h2hA='',h2hB='',h2hType='all',compareA='',compareB='',recordsType='all';
const exTypes=['لیگ','جام حذفی'];
/* V59: dated, selected poster results. Read-only; no mutation of fixtures or standings. */
const exArchiveMatches=[{"id":"archive-2026-11-11-2","date":"2026-11-11","slot":2,"home":"۸/۳","away":"۸/۱","homeScore":0,"awayScore":2,"type":"لیگ","status":"played","scorers":[],"historical":true,"archiveLabel":"لیگ"},{"id":"archive-2026-11-11-3","date":"2026-11-11","slot":3,"home":"۸/۳","away":"۸/۲","homeScore":2,"awayScore":1,"type":"لیگ","status":"played","scorers":[],"historical":true,"archiveLabel":"لیگ"},{"id":"archive-2026-11-11-4","date":"2026-11-11","slot":4,"home":"۸/۱","away":"۸/۲","homeScore":0,"awayScore":1,"type":"لیگ","status":"played","scorers":[],"historical":true,"archiveLabel":"لیگ"},{"id":"archive-2026-11-11-5","date":"2026-11-11","slot":5,"home":"۸/۳","away":"۸/۲","homeScore":0,"awayScore":2,"type":"لیگ","status":"played","scorers":[],"historical":true,"archiveLabel":"لیگ"},{"id":"archive-2026-11-14-2","date":"2026-11-14","slot":2,"home":"۸/۲","away":"۸/۳","homeScore":2,"awayScore":2,"type":"لیگ","status":"played","scorers":[],"historical":true,"archiveLabel":"لیگ"},{"id":"archive-2026-11-14-4","date":"2026-11-14","slot":4,"home":"۸/۱","away":"۸/۴","homeScore":4,"awayScore":1,"type":"لیگ","status":"played","scorers":[],"historical":true,"archiveLabel":"لیگ"},{"id":"archive-2026-11-15-2","date":"2026-11-15","slot":2,"home":"۸/۱","away":"۸/۲","homeScore":0,"awayScore":1,"type":"لیگ","status":"played","scorers":[],"historical":true,"archiveLabel":"لیگ"},{"id":"archive-2026-11-15-3","date":"2026-11-15","slot":3,"home":"۸/۱","away":"۸/۳","homeScore":0,"awayScore":1,"type":"لیگ","status":"played","scorers":[],"historical":true,"archiveLabel":"لیگ"},{"id":"archive-2026-11-15-4","date":"2026-11-15","slot":4,"home":"۸/۴","away":"۸/۲","homeScore":0,"awayScore":1,"type":"لیگ","status":"played","scorers":[],"historical":true,"archiveLabel":"لیگ"},{"id":"archive-2026-11-15-5","date":"2026-11-15","slot":5,"home":"۸/۲","away":"۸/۳","homeScore":1,"awayScore":0,"type":"لیگ","status":"played","scorers":[],"historical":true,"archiveLabel":"لیگ"},{"id":"archive-2026-11-17-2","date":"2026-11-17","slot":2,"home":"۸/۲","away":"۸/۱","homeScore":1,"awayScore":0,"type":"لیگ","status":"played","scorers":[],"historical":true,"archiveLabel":"لیگ"},{"id":"archive-2026-11-17-3","date":"2026-11-17","slot":3,"home":"۸/۱","away":"۸/۳","homeScore":0,"awayScore":1,"type":"لیگ","status":"played","scorers":[],"historical":true,"archiveLabel":"لیگ"},{"id":"archive-2026-11-17-4","date":"2026-11-17","slot":4,"home":"۸/۲","away":"۸/۳","homeScore":2,"awayScore":1,"type":"لیگ","status":"played","scorers":[],"historical":true,"archiveLabel":"لیگ"},{"id":"archive-2026-11-17-5","date":"2026-11-17","slot":5,"home":"۸/۱","away":"۸/۳","homeScore":0,"awayScore":0,"type":"لیگ","status":"played","scorers":[],"historical":true,"archiveLabel":"لیگ"},{"id":"archive-2026-11-23-2","date":"2026-11-23","slot":2,"home":"۸/۲","away":"۸/۱","homeScore":1,"awayScore":1,"type":"لیگ","status":"played","scorers":[],"historical":true,"archiveLabel":"لیگ"},{"id":"archive-2026-11-23-4","date":"2026-11-23","slot":4,"home":"۸/۱","away":"۸/۲","homeScore":0,"awayScore":1,"type":"لیگ","status":"played","scorers":[],"historical":true,"archiveLabel":"لیگ"},{"id":"archive-2026-11-28-4","date":"2026-11-28","slot":4,"home":"۸/۳","away":"۸/۱","homeScore":0,"awayScore":0,"type":"لیگ","status":"played","scorers":[],"historical":true,"archiveLabel":"لیگ"},{"id":"archive-2026-11-29-2","date":"2026-11-29","slot":2,"home":"۸/۱","away":"۸/۲","homeScore":0,"awayScore":0,"type":"جام حذفی","status":"played","scorers":[],"historical":true,"archiveLabel":"جام حذفی · رفت"},{"id":"archive-2026-11-29-3","date":"2026-11-29","slot":3,"home":"۸/۳","away":"۸/۲","homeScore":1,"awayScore":1,"type":"لیگ","status":"played","scorers":[],"historical":true,"archiveLabel":"لیگ"},{"id":"archive-2026-11-29-4","date":"2026-11-29","slot":4,"home":"۸/۲","away":"۸/۱","homeScore":2,"awayScore":2,"type":"جام حذفی","status":"played","scorers":[],"historical":true,"archiveLabel":"جام حذفی · برگشت"},{"id":"archive-2026-11-30-3","date":"2026-11-30","slot":3,"home":"۸/۲","away":"۸/۳","homeScore":2,"awayScore":1,"type":"لیگ","status":"played","scorers":[],"historical":true,"archiveLabel":"لیگ"},{"id":"archive-2026-11-30-4","date":"2026-11-30","slot":4,"home":"۸/۳","away":"۸/۱","homeScore":0,"awayScore":1,"type":"لیگ","status":"played","scorers":[],"historical":true,"archiveLabel":"لیگ"},{"id":"archive-2026-11-30-5","date":"2026-11-30","slot":5,"home":"۸/۲","away":"۸/۱","homeScore":0,"awayScore":1,"type":"لیگ","status":"played","scorers":[],"historical":true,"archiveLabel":"لیگ"}];
const exArchivePoints=[["پیش از ۲۰ آبان","۳۰","۱۳","۲۳","—","برنامه، سه تیم"],["۲۰ آبان","۳۳","۲۵","۲۰","۰","اولین نسخه چهار تیمی دارای نتیجه"],["۲۳ آبان","۳۷","۲۶","۱۷","۳","گزارش روز"],["۲۴ آبان","۳۹","۳۵","۲۰","۱","برنامه دارای نتایج"],["پیش از ۲۶ آبان","۳۱","۳۲","۳۲","—","برنامه، سه تیم"],["۲۶ آبان","۳۸","۳۸","۳۶","—","اولین نسخه دارای نتیجه"],["شنبه بی‌تاریخ","۴۰","۴۸","۳۳","—","تاریخ دقیق معلوم نیست"],["پیش از ۲ آذر","۴۱","۵۴","۳۷","—","برنامه ۲ و ۳ آذر"],["۲ آذر","۴۴","۶۱","۳۷","—","گزارش روز"],["برنامه ۴ آذر","۵۱","۶۴","۳۸","—","اولین نسخه برنامه؛ نه نتیجه روز"],["پیش از ۷ آذر","۵۲","۶۹","۴۲","—","برنامه ۷ و ۸ آذر"],["۷ آذر","۵۳","۶۹","۴۳","—","گزارش روز"],["۸ آذر","۵۳","۷۰","۴۴","—","گزارش روز"],["۹ آذر","۵۹","۷۳","۴۴","—","گزارش روز"]];
let exStatsScope='combined';
/* V60: reconcile dated site reports; undated records never inflate match totals. */
const exConfirmedRecordOnly=[
 {id:'confirmed-82-81',home:'۸/۲',away:'۸/۱',homeScore:4,awayScore:1,type:'لیگ',status:'played',recordOnly:true,source:'گزارش قدیمی سایت و تأیید مدیر؛ تاریخ دقیق نامشخص'},
 {id:'confirmed-81-82',home:'۸/۱',away:'۸/۲',homeScore:3,awayScore:0,type:'لیگ',status:'played',recordOnly:true,source:'تأیید مدیر؛ تاریخ دقیق نامشخص'}
];
function exSiteReportRows(reports){
 const dated=new Map(),undated=[],slots={'دوم':2,'سوم':3,'چهارم':4,'پنجم':5};
 const digits=x=>String(x??'').replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)));
 const team=x=>'۸/'+ '۰۱۲۳۴۵۶۷۸۹'[Number(x.split('/')[1])];
 for(const report of Array.isArray(reports)?reports:[]){
  const header=digits(report?.date);
  const d=!/^پیش از/.test(header)&&header.match(/(?:^|\s)(\d{1,2})\s+(آبان|آذر)(?:\s+(\d{4}))?(?:\s|$)/);
  const date=d?jalaliToISO((d[3]||'1405')+'/'+(d[2]==='آبان'?8:9)+'/'+d[1]):'';
  if(!Array.isArray(report.results))continue;
  for(const raw of report.results){
   const line=digits(raw).trim();
   if(/پنالتی|حذفی|لغو|برگزار نشد/.test(line))continue;
   const m=line.match(/^زنگ\s+(دوم|سوم|چهارم|پنجم)\s*\((8\/[1-4])\s*(?:و|در برابر|مقابل|vs|[-–])\s*(8\/[1-4])\)\s*[:：]\s*(\d{1,2})\s*[-–—]\s*(\d{1,2})\s*(?:مساوی)?$/);
   const n=line.match(/^زنگ\s+(دوم|سوم|چهارم|پنجم)\s*:\s*(8\/[1-4])\s*(?:و|در برابر|مقابل|vs)\s*(8\/[1-4])\s*[-–—]\s*(\d{1,2})\s*[-–—]\s*(\d{1,2})\s*(?:مساوی|به سود\s*(8\/[1-4]))?$/);
   let row=null;
   if(m&&m[2]!==m[3])row={slot:slots[m[1]],home:team(m[2]),away:team(m[3]),homeScore:+m[4],awayScore:+m[5]};
   if(n&&n[2]!==n[3]&&(!n[6]||(+n[4]>+n[5]?n[2]:+n[5]>+n[4]?n[3]:'')===n[6]))row={slot:slots[n[1]],home:team(n[2]),away:team(n[3]),homeScore:+n[4],awayScore:+n[5]};
   if(date==='2026-11-23'&&line==='زنگ سوم: 8/2 با یک گل مقابل 8/3 پیروز شد')row={slot:3,home:'۸/۲',away:'۸/۳',homeScore:1,awayScore:0};
   if(date==='2026-11-23'&&line==='زنگ چهارم: 8/2 با یک گل مقابل 8/1 پیروز شد')row={slot:4,home:'۸/۲',away:'۸/۱',homeScore:1,awayScore:0};
   if(!row)continue;
   const base={...row,type:'لیگ',status:'played',scorers:[],historical:true,archiveLabel:'گزارش ثبت‌شده سایت',source:'تاریخچه نتایج سایت'};
   if(date){const key=date+'|'+row.slot;dated.set(key,{...base,id:'site-report-'+date+'-'+row.slot,date});}
   else undated.push({...base,id:'undated-'+undated.length,recordOnly:true,source:'گزارش تاریخی سایت؛ تاریخ دقیق نامشخص'});
  }
 }
 return {dated:[...dated.values()],undated};
}
function exStatsData(live,scope='combined',reports=league?.resultsHistory){
 const siteReports=exSiteReportRows(reports),key=m=>m.date+'|'+Number(m.slot);
 const map=new Map(siteReports.dated.map(m=>[key(m),m]));
 for(const m of live){if(m.status==='played'||m.status==='cancelled'||!map.has(key(m)))map.set(key(m),m);}
 const site=[...map.values()],occupied=new Set(site.filter(m=>m.status==='played'||m.status==='cancelled').map(key));
 const added=exArchiveMatches.filter(m=>!occupied.has(key(m)));
 const merged=new Map(site.map(m=>[key(m),m]));for(const m of added)merged.set(key(m),m);
 const rows=scope==='archive'?exArchiveMatches:scope==='live'?site:[...merged.values()];
 const recordOnly=scope==='archive'?exConfirmedRecordOnly:[...exConfirmedRecordOnly,...siteReports.undated];
 return {rows,recordOnly,added:added.length,overlap:exArchiveMatches.length-added.length,siteReports:siteReports.dated.length};
}
function exRecordCandidates(matches,extra,type='all'){
 if(type==='جام حذفی')return matches;
 const signature=m=>[m.home,m.away].sort().map(t=>t+':'+(m.home===t?Number(m.homeScore):Number(m.awayScore))).join('|');
 const known=new Set(matches.map(signature)),result=matches.slice();
 for(const m of extra){if(!known.has(signature(m))){known.add(signature(m));result.push(m);}}
 return result;
}
function exRecordLabel(m){return m.recordOnly?m.source:[m.source|| (m.historical?'آرشیو پوستر':'نتیجه ثبت‌شده سایت'),m.date?faDate(m.date):''].filter(Boolean).join(' · ')}
function exBiggestLabel(r,team){if(!r)return 'در سوابق موجود ثبت نشده';const m=r.match,opp=m.home===team?m.away:m.home;return '<bdi dir="ltr">'+esc(team)+' '+exN(m.home===team?m.homeScore:m.awayScore)+' – '+exN(m.home===team?m.awayScore:m.homeScore)+' '+esc(opp)+'</bdi><small class="muted" style="display:block">'+esc(exRecordLabel(m))+'</small>';}
function exStatsNames(rows){return [...new Set([...league.teams.map(t=>t.name),...rows.flatMap(m=>[m.home,m.away])])].sort((a,b)=>a.localeCompare(b,'fa'))}
function exStatsScopeUI(){
 const d=exStatsData(fixtures(),exStatsScope);
 return '<div class="stats-selects"><label>منبع آمار<select id="exStatsScope">'+exOptions([['combined','سایت + آرشیو تاریخی'],['live','فقط نتایج سایت'],['archive','فقط آرشیو تاریخی']],exStatsScope)+'</select></label></div><p class="muted">'+(exStatsScope==='combined'?'تاریخچه سایت: '+exN(d.siteReports)+' نتیجه تاریخ‌دار · آرشیو: '+exN(d.added)+' نتیجه تکمیلی · '+exN(d.overlap)+' زنگ مشترک.':exStatsScope==='archive'?'نتایج تاریخ‌دار پوسترها و رکوردهای تأییدشده مدیر.':'فقط نتایج رسمی سایت.')+' رکوردهای بدون تاریخ فقط در بزرگ‌ترین برد و پرگل‌ترین مسابقه نمایش داده می‌شوند؛ در تعداد بازی، مجموع گل و امتیاز شمرده نمی‌شوند. پوشش کامل فصل در دسترس نیست.</p>';
}
function exStatsMatchCards(rows){
 return rows.map(m=>m.historical?'<article class="match-item"><div class="muted">'+esc(m.source||'آرشیو پوستر')+' · '+esc(faDate(m.date))+' · زنگ '+exN(m.slot)+' · '+esc(m.archiveLabel)+'</div><h4>'+exScore(m)+'</h4></article>':fixtureCards([m],'')).join('');
}
function exArchiveStatsView(){
 return '<p class="muted">امتیازات تاریخی، جدا از جدول زنده؛ نخستین نسخه گزارش مبناست. امتیازات قدیمی ممکن است به‌دلیل معاملات با امتیاز تغییر کرده باشند.</p><div class="league-compact-wrap"><table class="league-compact"><thead><tr><th>مقطع</th><th>۸/۱</th><th>۸/۲</th><th>۸/۳</th><th>۸/۴</th></tr></thead><tbody>'+exArchivePoints.map(r=>'<tr>'+r.slice(0,5).map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div><p class="muted">جام حذفی: ۸ آذر رفت ۰–۰ و برگشت ۲–۲؛ ۹ آذر صعود ۸/۱ در پنالتی برابر ۸/۲. نتیجه فینال مشخص نیست.</p><a class="soft-btn" href="/archive-1405/">جزئیات کامل آرشیو</a>';
}

function exOfficial(rows,type='all'){
 return rows.filter(m=>validPlayed(m)&&m.home!==m.away&&exTypes.includes(m.type)&&(type==='all'||m.type===type)).slice().sort((a,b)=>a.date.localeCompare(b.date)||Number(a.slot)-Number(b.slot));
}
function exTeamResult(m,team){if(m.home!==team&&m.away!==team)return null;const home=m.home===team,gf=Number(home?m.homeScore:m.awayScore),ga=Number(home?m.awayScore:m.homeScore);return {gf,ga,result:gf>ga?'W':gf===ga?'D':'L',match:m}}
function exH2H(rows,a,b,type='all',extra=[]){
 const matches=exOfficial(rows,type).filter(m=>(m.home===a&&m.away===b)||(m.home===b&&m.away===a));
 const results=matches.map(m=>exTeamResult(m,a));
 const totals={played:matches.length,wins:0,draws:0,losses:0,gf:0,ga:0,matches:matches.slice().reverse(),biggestA:null,biggestB:null};
 for(const r of results){totals.gf+=r.gf;totals.ga+=r.ga;totals[r.result==='W'?'wins':r.result==='D'?'draws':'losses']++;}
 for(const m of exRecordCandidates(matches,extra,type).filter(m=>(m.home===a&&m.away===b)||(m.home===b&&m.away===a))){const r=exTeamResult(m,a);if(r.gf>r.ga&&(!totals.biggestA||r.gf-r.ga>totals.biggestA.gf-totals.biggestA.ga||(r.gf-r.ga===totals.biggestA.gf-totals.biggestA.ga&&r.gf>totals.biggestA.gf)))totals.biggestA=r;if(r.ga>r.gf&&(!totals.biggestB||r.ga-r.gf>totals.biggestB.ga-totals.biggestB.gf||(r.ga-r.gf===totals.biggestB.ga-totals.biggestB.gf&&r.ga>totals.biggestB.ga)))totals.biggestB=r;}
 return totals;
}
function exRecords(rows,names,type='all',extra=[]){
 const matches=exOfficial(rows,type),teams=names.map(name=>({name,played:0,gf:0,ga:0,w:0,d:0,l:0,gd:0,clean:0,winRun:0,unbeatenRun:0}));
 for(const t of teams){let streak=0,unbeaten=0;for(const m of matches){const r=exTeamResult(m,t.name);if(!r)continue;t.played++;t.gf+=r.gf;t.ga+=r.ga;t[r.result.toLowerCase()]++;if(!r.ga)t.clean++;streak=r.result==='W'?streak+1:0;unbeaten=r.result==='L'?0:unbeaten+1;t.winRun=Math.max(t.winRun,streak);t.unbeatenRun=Math.max(t.unbeatenRun,unbeaten)}t.gd=t.gf-t.ga}
 const active=teams.filter(t=>t.played),best=(k,min=false)=>{if(!active.length)return [];const v=(min?Math.min:Math.max)(...active.map(t=>t[k]));return active.filter(t=>t[k]===v)};
 const candidates=exRecordCandidates(matches,extra,type);const maxMatches=(fn,allowZero=true)=>{if(!candidates.length)return [];const v=Math.max(...candidates.map(fn));return !allowZero&&v<=0?[]:candidates.filter(m=>fn(m)===v)};
 let scoring=[];for(const m of matches){const counts=new Map();for(const e of scorerEntries(m)){if(!e.playerId||['unknown','own','own-goal','__unknown','__own'].includes(e.playerId)||!names.includes(m[e.side]))continue;const p=league.players.find(p=>p.id===e.playerId);if(!p)continue;const k=e.playerId;counts.set(k,(counts.get(k)||0)+1)}for(const [id,n] of counts)scoring.push({id,n,m})}
 const maxGoals=scoring.length?Math.max(...scoring.map(s=>s.n)):null;
 return {matches,teams,attack:best('gf'),defense:best('ga',true),clean:best('clean'),winRun:best('winRun'),unbeaten:best('unbeatenRun'),played:best('played'),gd:best('gd'),biggest:maxMatches(m=>Math.abs(Number(m.homeScore)-Number(m.awayScore)),false),highest:maxMatches(m=>Number(m.homeScore)+Number(m.awayScore)),scoring:scoring.filter(s=>s.n===maxGoals)};
}
const exN=v=>toFaDigits(v);
const exTypeOptions=v=>[['all','لیگ و جام حذفی'],['لیگ','لیگ'],['جام حذفی','جام حذفی']].map(([k,label])=>'<option value="'+esc(k)+'" '+(k===v?'selected':'')+'>'+label+'</option>').join('');
const exOptions=(items,value)=>items.map(([id,label])=>'<option value="'+esc(id)+'" '+(id===value?'selected':'')+'>'+esc(label)+'</option>').join('');
function exPickPair(items,a,b){const ids=items.map(x=>x[0]);a=ids.includes(a)?a:ids[0]||'';b=ids.includes(b)&&b!==a?b:ids.find(x=>x!==a)||'';return [a,b]}
function exScore(m){return '<bdi dir="ltr">'+esc(m.home)+' '+exN(m.homeScore)+' – '+exN(m.awayScore)+' '+esc(m.away)+'</bdi>'}
function exH2HView(){
 const d=exStatsData(fixtures(),exStatsScope),data=d.rows;const items=exStatsNames(data).map(t=>[t,'تیم '+t]);[h2hA,h2hB]=exPickPair(items,h2hA,h2hB);
 if(items.length<2)return '<p class="muted">حداقل دو تیم برای مقایسه لازم است.</p>';
 const s=exH2H(data,h2hA,h2hB,h2hType,d.recordOnly),big=(r,t)=>exBiggestLabel(r,t);
 const stat=(l,a,b)=>'<tr><td>'+exN(a)+'</td><th>'+l+'</th><td>'+exN(b)+'</td></tr>';
 return exStatsScopeUI()+'<div class="stats-selects"><label>تیم اول<select id="h2hA">'+exOptions(items,h2hA)+'</select></label><label>تیم دوم<select id="h2hB">'+exOptions(items,h2hB)+'</select></label><label>نوع مسابقه<select id="h2hType">'+exTypeOptions(h2hType)+'</select></label></div><div class="stats-versus"><div>'+teamCrest(h2hA)+'<b>'+esc(h2hA)+'</b></div><div><strong>'+exN(s.played)+'</strong><small>بازی ثبت‌شده</small></div><div>'+teamCrest(h2hB)+'<b>'+esc(h2hB)+'</b></div></div>'+(s.played||s.biggestA||s.biggestB?'<table class="league-compact stats-compare"><thead><tr><th>تیم '+esc(h2hA)+'</th><th>آمار</th><th>تیم '+esc(h2hB)+'</th></tr></thead><tbody>'+stat('برد',s.wins,s.losses)+stat('مساوی',s.draws,s.draws)+stat('باخت',s.losses,s.wins)+stat('گل زده',s.gf,s.ga)+stat('گل خورده',s.ga,s.gf)+'</tbody></table><div class="cards-2"><div class="rule-item"><h4>بزرگ‌ترین برد '+esc(h2hA)+'</h4><p>'+big(s.biggestA,h2hA)+'</p></div><div class="rule-item"><h4>بزرگ‌ترین برد '+esc(h2hB)+'</h4><p>'+big(s.biggestB,h2hB)+'</p></div></div><h4>آخرین نتایج رودررو</h4><div class="list">'+exStatsMatchCards(s.matches.slice(0,10))+'</div>':'<div class="empty">نتیجه رسمی ساختاریافته‌ای برای این مقایسه ثبت نشده است.</div>');
}

function exCupRound(m){return m.stage==='final'?'final':['semi','semi-return'].includes(m.stage)?'semi':''}
function exCupKey(m){const r=exCupRound(m);return r&&[1,2].includes(Number(m.cupLegs))&&[1,2].includes(Number(m.cupLeg))?JSON.stringify([r,...[m.home,m.away].sort(),m.cupTie||'']):''}
function exCupMeta(v,m,rows){
 if(m.type!=='جام حذفی'||!exCupRound(m))return {};
 const legs=String(v.cupLegs||''),leg=String(v.cupLeg||''),tie=String(v.cupTie||'').trim();
 if(!legs&&!leg&&!tie&&!v.cupPenaltyFinal)return {};
 if(!['1','2'].includes(legs)||!['1','2'].includes(leg)||Number(leg)>Number(legs)||!/^[-A-Za-z0-9۰-۹]{0,24}$/.test(tie))throw Error('تعداد بازی‌ها، شماره بازی یا شناسه رویارویی معتبر نیست.');
 if(m.stage==='semi-return'&&(legs!=='2'||leg!=='2'))throw Error('برای نیمه‌نهایی برگشت، شماره بازی دوم را انتخاب کنید.');
 if(v.cupPenaltyFinal&&(!validPlayed(m)||Number(leg)!==Number(legs)||m.homePenalties==null||m.awayPenalties==null||m.homePenalties===m.awayPenalties))throw Error('پنالتی قطعی باید در بازی پایانی و با نتیجه غیرمساوی ثبت شود.');
 const out={cupLegs:Number(legs),cupLeg:Number(leg),cupTie:tie,cupPenaltyFinal:v.cupPenaltyFinal==='on'};
 const candidate={...m,...out},key=exCupKey(candidate);
 const same=rows.filter(x=>x.id!==m.id&&x.type==='جام حذفی'&&exCupKey(x)===key);
 if(same.some(x=>Number(x.cupLegs)!==out.cupLegs||Number(x.cupLeg)===out.cupLeg))throw Error('شماره بازی تکراری یا تعداد بازی‌های رویارویی ناسازگار است.');
 return out;
}
function exCupTies(rows){
 const groups=new Map(),unassigned=[];
 for(const m of rows.filter(x=>x.type==='جام حذفی')){const key=exCupKey(m);if(!key){unassigned.push(m);continue}if(!groups.has(key))groups.set(key,[]);groups.get(key).push(m)}
 const ties=[];
 for(const [key,items] of groups){
  const ms=items.slice().sort((a,b)=>a.cupLeg-b.cupLeg),first=ms[0],expected=Number(first.cupLegs),teams=[first.home,first.away],result={key,round:exCupRound(first),teams,expected,matches:ms,aggregate:[0,0],played:0,winner:null,loser:null,penaltyPending:false,valid:true};
  if(![1,2].includes(expected)||ms.some(m=>Number(m.cupLegs)!==expected||Number(m.cupLeg)<1||Number(m.cupLeg)>expected||!teams.includes(m.home)||!teams.includes(m.away)||m.home===m.away)||new Set(ms.map(m=>Number(m.cupLeg))).size!==ms.length){result.valid=false;ties.push(result);continue}
  for(const m of ms.filter(validPlayed)){const r=exTeamResult(m,teams[0]);result.played++;result.aggregate[0]+=r.gf;result.aggregate[1]+=r.ga}
  if(result.played===expected&&ms.length===expected){
   const [a,b]=result.aggregate,last=ms[ms.length-1];
   if(a!==b){result.winner=teams[a>b?0:1]}
   else{
    const hp=last.homePenalties,ap=last.awayPenalties,validPenalties=hp!=null&&ap!=null&&/^\d{1,2}$/.test(String(hp))&&/^\d{1,2}$/.test(String(ap));
    if(last.cupPenaltyFinal===true&&validPenalties&&Number(hp)!==Number(ap))result.winner=Number(hp)>Number(ap)?last.home:last.away;
    else result.penaltyPending=true;
   }
   if(result.winner)result.loser=teams.find(t=>t!==result.winner);
  }
  ties.push(result);
 }
 return {ties,unassigned};
}
function exCupView(){
 const cup=exCupTies(fixtures()),rounds=[['semi','نیمه‌نهایی'],['final','فینال']],finals=cup.ties.filter(t=>t.round==='final'),unassignedFinals=cup.unassigned.filter(m=>exCupRound(m)==='final');
 const champion=finals.length===1&&!unassignedFinals.length&&finals[0].winner?finals[0].winner:null;
 const tieCard=t=>'<div class="stats-tie"><div class="stats-versus"><div>'+teamCrest(t.teams[0])+'<b>'+esc(t.teams[0])+'</b></div><div><strong dir="ltr">'+(t.played?exN(t.aggregate[0])+' – '+exN(t.aggregate[1]):'—')+'</strong><small>مجموع '+exN(t.played)+' از '+exN(t.expected)+' بازی</small></div><div>'+teamCrest(t.teams[1])+'<b>'+esc(t.teams[1])+'</b></div></div>'+(t.valid?fixtureCards(t.matches,''):'<p class="notice">ساختار رویارویی نیازمند اصلاح مدیر است.</p>')+(t.winner?'<p class="stats-winner">✓ '+esc(t.winner)+(t.round==='final'?' · برنده فینال':' · صعودکننده')+'</p><p class="muted">'+esc(t.loser)+' · حذف‌شده</p>':t.penaltyPending?'<p class="muted">نتیجه نهایی پنالتی در انتظار ثبت رسمی است.</p>':'<p class="muted">رویارویی هنوز کامل نشده است.</p>')+'</div>';
 return (champion?'<div class="stats-honor-heading"><span>🏆</span><div><h3>قهرمان جام حذفی</h3><p>تیم '+esc(champion)+'</p></div></div>':'')+'<p class="muted">مجموع نتایج از بازی‌های دارای شماره و ساختار رسمی محاسبه می‌شود.</p><div class="stats-bracket stats-bracket-two">'+rounds.map(([id,label])=>'<div class="stats-bracket-stage"><h4>'+label+'</h4>'+cup.ties.filter(t=>t.round===id).map(tieCard).join('')+fixtureCards(cup.unassigned.filter(m=>exCupRound(m)===id),'در انتظار ثبت رسمی')+'</div>').join('')+'</div>'+(cup.unassigned.some(m=>!exCupRound(m))?'<h4>مسابقات جام بدون مرحله مشخص</h4>'+fixtureCards(cup.unassigned.filter(m=>!exCupRound(m)),''):'');
}
function exRecordsView(){
 const d=exStatsData(fixtures(),exStatsScope),data=d.rows;const r=exRecords(data,exStatsNames(data),recordsType,d.recordOnly);
 const tile=(title,rows,key)=>'<div class="stats-record"><small>'+title+'</small>'+(rows.length?'<strong>'+exN(rows[0][key])+'</strong><b>'+rows.map(t=>'تیم '+esc(t.name)).join('، ')+'</b>':'<p class="muted">ثبت نشده</p>')+'</div>';
 const matchTile=(title,ms,fn)=>'<div class="stats-record"><small>'+title+'</small>'+(ms.length?'<strong>'+exN(fn(ms[0]))+'</strong>'+ms.map(m=>'<b>'+exScore(m)+'</b><small>'+esc(exRecordLabel(m))+'</small>').join(''):'<p class="muted">ثبت نشده</p>')+'</div>';
 return exStatsScopeUI()+'<div class="stats-selects"><label>نوع مسابقه<select id="recordsType">'+exTypeOptions(recordsType)+'</select></label></div><p class="muted">'+exN(r.matches.length)+' مسابقه در منبع انتخاب‌شده. تعداد بازی تیم‌ها ممکن است متفاوت باشد؛ آمار فقط برای همین مجموعه است. برد و مساوی بر اساس نتیجه بازی، نه پنالتی، محاسبه می‌شوند.</p>'+(r.matches.length||r.biggest.length?'<div class="stats-record-grid">'+tile('بهترین خط حمله',r.attack,'gf')+tile('کمترین گل خورده',r.defense,'ga')+tile('بیشترین کلین‌شیت تیمی',r.clean,'clean')+tile('طولانی‌ترین روند پیروزی ثبت‌شده',r.winRun,'winRun')+tile('طولانی‌ترین روند بدون شکست ثبت‌شده',r.unbeaten,'unbeatenRun')+tile('بیشترین تعداد بازی',r.played,'played')+tile('بهترین تفاضل گل',r.gd,'gd')+matchTile('بزرگ‌ترین پیروزی',r.biggest,m=>Math.abs(m.homeScore-m.awayScore))+matchTile('پرگل‌ترین مسابقه',r.highest,m=>Number(m.homeScore)+Number(m.awayScore))+(r.scoring.length?'<div class="stats-record"><small>بیشترین گل یک بازیکن در یک مسابقه (گل‌زن‌های ثبت‌شده)</small><strong>'+exN(r.scoring[0].n)+'</strong>'+r.scoring.map(x=>'<b>'+esc(league.players.find(p=>p.id===x.id)?.name)+' · '+exScore(x.m)+'</b>').join('')+'</div>':'')+'</div><h4>آمار تیم‌ها</h4><table class="league-compact"><thead><tr><th>تیم</th><th>بازی</th><th>برد</th><th>مساوی</th><th>باخت</th><th>زده</th><th>خورده</th><th>تفاضل</th></tr></thead><tbody>'+r.teams.map(t=>'<tr><td>'+esc(t.name)+'</td>'+['played','w','d','l','gf','ga','gd'].map(k=>'<td>'+exN(t[k])+'</td>').join('')+'</tr>').join('')+'</tbody></table>':'<div class="empty">نتیجه رسمی ثبت نشده است.</div>');
}
function exPrice(p){const v=englishDigits(String(p.price??'')).trim();return /^\d+(?:\.\d+)?$/.test(v)&&Number.isFinite(Number(v))?Number(v):null}
function exPlayerView(){
 const items=league.players.map(p=>[p.id,p.name+' · '+p.team]);[compareA,compareB]=exPickPair(items,compareA,compareB);if(items.length<2)return '<div class="empty">اطلاعات دو بازیکن برای مقایسه در دسترس نیست.</div>';
 const a=league.players.find(p=>p.id===compareA),b=league.players.find(p=>p.id===compareB),row=(label,x,y)=>'<tr><td>'+display(x)+'</td><th>'+label+'</th><td>'+display(y)+'</td></tr>';
 return '<div class="stats-selects"><label>بازیکن اول<select id="compareA">'+exOptions(items,compareA)+'</select></label><label>بازیکن دوم<select id="compareB">'+exOptions(items,compareB)+'</select></label></div><table class="league-compact stats-compare"><thead><tr><th>'+esc(a.name)+'</th><th>آمار ورزشی</th><th>'+esc(b.name)+'</th></tr></thead><tbody>'+row('تیم',a.team,b.team)+row('پست',a.position,b.position)+row('مجموع گل‌های ثبت‌شده',exKnown(a.goals)||recordedGoals(a.id)>0?exN(a.goalTotal):'',exKnown(b.goals)||recordedGoals(b.id)>0?exN(b.goalTotal):'')+officialCompareRows(a,b,row)+row('جام‌ها',a.cups==null||a.cups===''?'':exN(a.cups),b.cups==null||b.cups===''?'':exN(b.cups))+row('ارزش مجازی (میلیون)',exPrice(a)===null?'':exN(exPrice(a)),exPrice(b)===null?'':exN(exPrice(b)))+'</tbody></table><p class="muted">پاس گل و تعداد بازی فقط در صورت ثبت رسمی نمایش داده می‌شوند.</p>';
}
function exMarketValueView(){
 const priced=league.players.map(p=>({p,value:exPrice(p)})).filter(x=>x.value!==null).sort((a,b)=>b.value-a.value);
 return '<p class="muted">ارزش مجازی ثبت‌شده توسط مدیر؛ هیچ فرمول خودکاری اعمال نمی‌شود. قیمت فعلی با مبلغ انتقال یکسان فرض نشده است.</p><div class="stats-record-grid">'+league.teams.map(t=>{const ps=league.players.filter(p=>p.team===t.name),known=priced.filter(x=>x.p.team===t.name);return '<div class="stats-record"><small>ارزش ثبت‌شده تیم '+esc(t.name)+'</small>'+(known.length?'<strong>'+exN(known.reduce((n,x)=>n+x.value,0))+'</strong><b>میلیون تومان مجازی</b><small>'+exN(known.length)+' از '+exN(ps.length)+' بازیکن دارای ارزش ثبت‌شده</small>':'<p class="muted">ثبت نشده</p>')+'</div>'}).join('')+'</div>'+(priced.length?'<table class="league-compact"><thead><tr><th>بازیکن</th><th>تیم</th><th>ارزش (میلیون)</th></tr></thead><tbody>'+priced.map(x=>'<tr><td>'+esc(x.p.name)+'</td><td>'+esc(x.p.team)+'</td><td>'+exN(x.value)+'</td></tr>').join('')+'</tbody></table>':'<div class="empty">ارزشی ثبت نشده است.</div>')+officialTransferTable();
}
function renderExpansionStats(){
 const tabs=$('#statsTabs'),root=$('#statsContent');if(!tabs||!root||!league)return;const items=[['h2h','رودررو'],['cup','جام حذفی'],['records','رکوردها'],['archive','روند تاریخی'],['players','مقایسه بازیکنان'],['values','ارزش مجازی'],['honors','تالار افتخارات'],['reports','گزارش و اشتراک‌گذاری'],['official','سوابق رسمی']];
 tabs.innerHTML=items.map(([k,label])=>'<button type="button" class="soft-btn '+(expansionTab===k?'selected':'')+'" data-stats-tab="'+k+'">'+label+'</button>').join('');
 tabs.querySelectorAll('[data-stats-tab]').forEach(b=>b.onclick=()=>{if(window.LeagueNext)navigate('analytics/'+b.dataset.statsTab);else{expansionTab=b.dataset.statsTab;renderExpansionStats()}});
 root.innerHTML=({h2h:exH2HView,cup:exCupView,records:exRecordsView,archive:exArchiveStatsView,players:exPlayerView,values:exMarketValueView,honors:exHonorsView,reports:exReportsView,official:exOfficialSportView}[expansionTab]||exH2HView)();
 if(expansionTab==='reports')bindExReports();if(expansionTab==='official')bindOfficialSport();if(['official','honors','players','values','records'].includes(expansionTab)&&!officialSport&&!officialLoading)loadOfficialSport();
 for(const [id,set] of [['exStatsScope',v=>exStatsScope=v],['h2hA',v=>h2hA=v],['h2hB',v=>h2hB=v],['h2hType',v=>h2hType=v],['recordsType',v=>recordsType=v],['compareA',v=>compareA=v],['compareB',v=>compareB=v]]){const el=document.getElementById(id);if(el)el.onchange=()=>{set(el.value);renderExpansionStats()}}
}
function exICSEscape(v){return String(v??'').replace(/\\/g,'\\\\').replace(/\r\n|\r|\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,')}
function exICSFold(line){let result='',part='',bytes=0;const enc=new TextEncoder();for(const c of line){const n=enc.encode(c).length;if(bytes+n>75){result+=part+'\r\n';part=' ';bytes=1}part+=c;bytes+=n}return result+part}
function exCalendar(rows,stamp=new Date()){
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//The Final Kick//Calendar//FA','CALSCALE:GREGORIAN','METHOD:PUBLISH','X-WR-CALNAME:'+exICSEscape('مسابقات The Final Kick | آخرین ضربه')];
 for(const m of rows.filter(m=>m.status==='scheduled'&&validDay(m.date))){
  const date=m.date.replace(/-/g,''),time=String(m.kickoffTime||''),timed=/^([01]\d|2[0-3]):[0-5]\d$/.test(time),summary=m.home+' مقابل '+m.away+' · زنگ '+exN(m.slot);
  lines.push('BEGIN:VEVENT','UID:'+exICSEscape(String(m.id||m.date+'-'+m.slot))+'@league-football.github.io','DTSTAMP:'+stamp.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z'));
  if(timed){const utc=new Date(m.date+'T'+time+':00+03:30');lines.push('DTSTART:'+utc.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z'))}
  else lines.push('DTSTART;VALUE=DATE:'+date,'DTEND;VALUE=DATE:'+addDaysISO(m.date,1).replace(/-/g,''));
  lines.push('SUMMARY:'+exICSEscape(summary),'DESCRIPTION:'+exICSEscape(m.type+' · '+faDate(m.date)+' · زنگ '+exN(m.slot)+(timed?' · زمان ثبت‌شده به وقت ایران':' · ساعت دقیق اعلام نشده؛ رویداد تمام‌روز است.')),'URL:https://league-football.github.io/#matches','END:VEVENT');
 }
 lines.push('END:VCALENDAR');return lines.map(exICSFold).join('\r\n')+'\r\n';
}
function exportLeagueCalendar(){const start=activeFixtureWeek(),end=addDaysISO(start,7),rows=fixtures().filter(m=>m.date>=start&&m.date<end&&m.status==='scheduled');if(!rows.length){alert('برای این هفته مسابقه آینده ثبت نشده است.');return}const url=URL.createObjectURL(new Blob([exCalendar(rows)],{type:'text/calendar;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='league-week.ics';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)}

/* Phase 2 read-only public sporting history and local user preference. */
function exKnown(v){return v!==undefined&&v!==null&&String(v).trim()!==''&&String(v).trim()!=='—'}
function exCareerView(p){
 const entries=[['تیم فعلی',p.team],['اولین تیم',p.firstTeam],['تیم‌های قبلی',p.previous],['تاریخ ورود به لیگ',p.joined],['تاریخ آخرین انتقال',p.lastTransfer],['سابقه کاپیتانی',p.captainHistory],['گران‌ترین انتقال ثبت‌شده (میلیون مجازی)',p.biggestTransfer],['تعداد جام‌های ثبت‌شده',p.cups]].filter(x=>exKnown(x[1]));
 const loans=(league.loans||[]).filter(l=>l.player===p.name);
 const goals=exKnown(p.goals)||recordedGoals(p.id)>0?exN(p.goalTotal):'در انتظار ثبت';
 return '<div class="card glass"><div class="section-title"><div><h3>تاریخچه ورزشی</h3><p>فقط اطلاعات ثبت‌شده در پرونده رسمی</p></div></div><dl class="stats-career">'+entries.map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(exN(v))+'</dd></div>').join('')+'<div><dt>گل‌های ثبت‌شده</dt><dd>'+esc(goals)+'</dd></div></dl>'+(loans.length?'<h4>سوابق قرضی ثبت‌شده</h4>'+loans.map(l=>'<div class="rule-item"><p>مالک: '+display(l.owner)+' · میزبان: '+display(l.host)+'</p><p>'+display(l.term)+' · '+display(l.state)+'</p></div>').join(''):'')+'<p class="muted">تاریخ کامل پیوستن و جدایی از هر تیم، تعداد بازی‌ها و عملکرد فصل‌های جداگانه هنوز به‌صورت ساختاریافته ثبت نشده است.</p></div>';
}
function exHonorsView(){
 const teams=league.teams.filter(t=>exKnown(t.cups)&&/^\d+$/.test(englishDigits(String(t.cups))));
 return '<div class="stats-honor-heading"><span aria-hidden="true">🏆</span><div><h3>تالار افتخارات لیگ</h3><p>جام‌های ثبت‌شده تیم‌ها</p></div></div><div class="stats-record-grid">'+(teams.length?teams.map(t=>'<div class="stats-record stats-honor">'+teamCrest(t.name)+'<b>تیم '+esc(t.name)+'</b><strong>'+exN(t.cups)+'</strong><small>جام ثبت‌شده</small></div>').join(''):'<p class="muted">در انتظار ثبت جام‌ها</p>')+'</div>'+specialTrophyCards(window.LeagueSeasonBridge.trophyRows(seasonBridge.projection?.core))+'<p class="muted">صدرنشینی یا برتری آماری به‌تنهایی به معنای کسب جام نیست.</p>'+officialRecordCards();
}
const favoriteKey='league-favorite-team-v1';
function exFavoriteRead(){try{const saved=window.LeagueExperience?.publicSettings();const v=saved?saved.favorite:window.LeagueExperience?.hasAccount()?'':localStorage.getItem(favoriteKey)||'';return league.teams.some(t=>t.name===v)?v:''}catch{return ''}}
function exFavoriteWrite(v){if(v&&!league.teams.some(t=>t.name===v))return false;if(window.LeagueExperience?.hasAccount()){void window.LeagueExperience.setPublic({favorite:v}).then(ok=>{if(ok){lp46PrefsChanged();renderFavoriteTeam();renderNotices()}else{const s=$('#favoriteStatus');if(s)s.textContent='ذخیره انتخاب در حساب تأیید نشد.'}});return true}try{if(v)localStorage.setItem(favoriteKey,v);else localStorage.removeItem(favoriteKey);lp46PrefsChanged();return true}catch{return false}}
function exFavoriteMatch(m,t){return m.home===t||m.away===t}
function exFavoriteNews(n,t){if(n.team===t||Array.isArray(n.teams)&&n.teams.includes(t))return true;const v=englishDigits(t);const body=englishDigits([n.title,n.text,n.category].filter(Boolean).join(' '));const escaped=v.replace(/[.*+?^\x24{}()|[\]\\]/g,'\\$&');return new RegExp('(^|[^0-9/])'+escaped+'($|[^0-9/])').test(body)}
function renderFavoriteTeam(){
 const root=$('#favoriteTeamPanel');if(!root||!league)return;const t=exFavoriteRead();
 const options=[['','بدون تیم منتخب'],...league.teams.map(x=>[x.name,'تیم '+x.name])];
 const upcoming=t?fixtures().filter(m=>m.status==='scheduled'&&m.date>=todayISO()&&exFavoriteMatch(m,t)).slice(0,3):[],recent=t?exOfficial(fixtures()).filter(m=>exFavoriteMatch(m,t)).reverse().slice(0,3):[],news=t?(state.news||[]).filter(n=>exFavoriteNews(n,t)).slice().reverse().slice(0,3):[],notes=t?(league.quickNotes||[]).filter(n=>typeof n==='string'?exFavoriteNews({text:n},t):exFavoriteNews({title:n.title,text:n.text},t)).slice(0,3):[];
 root.innerHTML='<div class="section-title"><div><h3>تیم محبوب من'+(t?'<span class="lm-v7-favorite-heart" aria-hidden="true">♥</span>':'')+'</h3><p>اولویت شخصی؛ ترتیب رسمی لیگ تغییر نمی‌کند.</p></div></div><div class="stats-selects"><label>انتخاب تیم<select id="favoriteTeamSelect">'+exOptions(options,t)+'</select></label></div><p id="favoriteStatus" class="muted" role="status"></p>'+(t?'<h4>مسابقات آینده</h4>'+fixtureCards(upcoming,'برنامه آینده‌ای ثبت نشده است.',false,true)+'<h4>آخرین نتایج</h4>'+fixtureCards(recent,'نتیجه ثبت‌شده‌ای در دسترس نیست.',false,true)+'<h4>اخبار و اطلاعیه‌های مرتبط</h4>'+(news.map(n=>'<div class="rule-item"><h4>'+esc(n.title)+'</h4><p>'+esc(n.text)+'</p></div>').join('')+notes.map(n=>'<div class="rule-item"><p>'+esc(typeof n==='string'?n:[n.title,n.text].filter(Boolean).join(' · '))+'</p></div>').join('')||'<p class="muted">خبر مرتبطی ثبت نشده است.</p>'):'<p class="muted">تیم محبوب خود را انتخاب کنید تا بازی‌ها و اخبار مرتبط در اینجا دیده شوند.</p>');
 const el=$('#favoriteTeamSelect');el.onchange=()=>{if(exFavoriteWrite(el.value))renderFavoriteTeam();else $('#favoriteStatus').textContent='مرورگر اجازه ذخیره انتخاب را نداد.'}
}

/* Private review page; all authorization and state transitions are enforced by the RPC. */
const reviewCategories={result:'نتیجه اشتباه مسابقه',scorer:'اشتباه در ثبت گل‌زن',suspension:'محرومیت',transfer:'نقل‌وانتقالات',referee:'مشکلات داوری',information:'اشتباه در اطلاعات لیگ',other:'سایر موارد'};
const reviewStatuses={registered:'ثبت‌شده',reviewing:'در حال بررسی',approved:'تأییدشده',rejected:'ردشده'};
let reviewData=null,reviewOwner=null,reviewEpoch=0,reviewLoading=false,reviewWorking=false,reviewDraft=null;
function reviewSessionId(){return !passwordSetup&&session?.user?.id&&(admin||marketCaptain())?session.user.id:null}
function reviewOnPage(){return location.hash.slice(1).split('/')[0]==='review'}
function clearReviewCache(){reviewEpoch++;reviewData=null;reviewOwner=null;reviewLoading=false;reviewWorking=false;reviewDraft=null;const root=$('#reviewContent'),status=$('#reviewStatus');if(root){root.innerHTML='';root.classList.remove('season2-ops')}if(status)status.textContent=''}
function reviewAllowedData(d){return d&&typeof d.admin==='boolean'&&Array.isArray(d.requests)&&(d.admin||typeof d.captain_team==='string')}
function reviewCard(r,canDecide){
 const final=['approved','rejected'].includes(r.status),date=marketDate(r.created_at),category=reviewCategories[r.category]||'درخواست بررسی';
 return '<article class="market-request"><div class="market-request-head"><strong>'+esc(category)+'</strong><span class="market-tag">'+esc(reviewStatuses[r.status]||'در انتظار بررسی')+'</span></div><p class="muted">تیم '+esc(r.team)+' · '+esc(date)+'</p><p class="news-text">'+esc(r.body)+'</p>'+(r.decision?'<div class="rule-item"><h4>پاسخ رسمی مدیریت</h4><p class="news-text">'+esc(r.decision)+'</p></div>':'')+(canDecide&&!r.own&&!final?'<form class="review-decision" data-review-id="'+esc(r.id)+'"><label>وضعیت<select name="status"><option value="reviewing" '+(r.status==='reviewing'?'disabled':'')+'>در حال بررسی</option><option value="approved" '+(r.status==='reviewing'?'selected':'')+'>تأیید</option><option value="rejected">رد</option></select></label><label>دلیل تصمیم نهایی<textarea name="body" maxlength="1500" rows="3" placeholder="دلیل رسمی تصمیم؛ برای تأیید یا رد الزامی است"></textarea></label><button class="primary-action" type="submit">ثبت تصمیم</button></form>':'')+'</article>';
}
function renderReview(){
 const root=$('#reviewContent'),status=$('#reviewStatus');if(!root||!reviewOnPage())return;
 const uid=reviewSessionId();if(!uid){root.innerHTML='<div class="notice">برای ثبت یا بررسی درخواست، با حساب مجاز وارد شوید.</div><button type="button" class="soft-btn" id="reviewLogin">ورود به حساب</button>';$('#reviewLogin').onclick=()=>navigate('admin');return}
 if(reviewOwner!==uid||!reviewData){root.innerHTML='<p class="muted">'+(reviewLoading?'در حال بررسی دسترسی و دریافت درخواست‌ها…':'اطلاعات خصوصی در دسترس نیست؛ دوباره تلاش کنید.')+'</p>';return}
 const d=reviewData,form=d.captain_team?'<form id="reviewSubmitForm" class="review-decision"><h4>ثبت درخواست جدید</h4><label>موضوع<select name="category">'+Object.entries(reviewCategories).map(([k,v])=>'<option value="'+k+'">'+esc(v)+'</option>').join('')+'</select></label><label>شرح موضوع<textarea name="body" rows="4" minlength="5" maxlength="1500" required placeholder="فقط موضوع ورزشی و اطلاعات لازم برای بررسی"></textarea></label><p class="muted">شماره تماس، اطلاعات شخصی یا اطلاعات حساس دیگران را در متن وارد نکنید. ثبت اعتراض به‌تنهایی نتیجه مسابقه را تغییر نمی‌دهد.</p><button class="primary-action" type="submit">ارسال درخواست رسمی</button></form>':'';
 root.innerHTML=form+'<h4>'+(d.admin?'درخواست‌های ثبت‌شده':'درخواست‌های من')+'</h4><div class="market-list-grid">'+(d.requests.length?d.requests.map(r=>reviewCard(r,d.admin)).join(''):'<p class="muted">درخواستی ثبت نشده است.</p>')+'</div>';
 if(d.captain_team){const f=$('#reviewSubmitForm');if(reviewDraft&&reviewDraft.owner===uid){f.elements.category.value=reviewDraft.category;f.elements.body.value=reviewDraft.body}f.onsubmit=async e=>{e.preventDefault();const category=f.elements.category.value,body=f.elements.body.value.trim();if(!Object.hasOwn(reviewCategories,category)||body.length<5||body.length>1500){status.textContent='موضوع یا متن درخواست معتبر نیست.';return}const key=reviewDraft&&reviewDraft.owner===uid&&reviewDraft.category===category&&reviewDraft.body===body?reviewDraft.key:crypto.randomUUID();reviewDraft={owner:uid,category,body,key};await reviewAct({action:'submit',key_arg:key,category_arg:category,body_arg:body},f);}}
 root.querySelectorAll('[data-review-id]').forEach(f=>f.onsubmit=async e=>{e.preventDefault();const statusArg=f.elements.status.value,body=f.elements.body.value.trim();if(!Object.hasOwn(reviewStatuses,statusArg)||statusArg==='registered'||(statusArg!=='reviewing'&&(body.length<5||body.length>1500))){status.textContent='دلیل تصمیم نهایی را وارد کنید.';return}await reviewAct({action:'decide',id_arg:f.dataset.reviewId,status_arg:statusArg,body_arg:body},f)});
}
async function refreshReview(force=false){
 const uid=reviewSessionId();if(!uid||!reviewOnPage()||reviewLoading||reviewWorking)return false;
 if(!force&&reviewOwner===uid&&reviewData){renderReview();return true}
 const epoch=++reviewEpoch;reviewLoading=true;reviewData=null;reviewOwner=uid;renderReview();const status=$('#reviewStatus');
 try{if(connectionOffline())throw Error('اینترنت قطع است.');const {data,error}=await client.rpc('league_review_view');if(error||!reviewAllowedData(data))throw Error('دریافت درخواست‌های خصوصی ممکن نشد.');if(epoch!==reviewEpoch||reviewSessionId()!==uid||!reviewOnPage())return false;reviewData=data;status.textContent='';return true}
 catch(e){if(epoch===reviewEpoch&&reviewOnPage()){reviewData=null;status.textContent=e.message||'دریافت اطلاعات انجام نشد.'}return false}
 finally{if(epoch===reviewEpoch){reviewLoading=false;renderReview()}}
}
function openReviewPage(){
 const uid=reviewSessionId();if(reviewOwner&&reviewOwner!==uid)clearReviewCache();const b=$('#reviewRefresh');if(b)b.onclick=()=>refreshReview(true);renderReview();if(uid&&!reviewLoading&&(!reviewData||reviewOwner!==uid))refreshReview();
}
async function reviewAct(args,form){
 if(reviewWorking||reviewLoading||busy||!reviewOnPage())return false;
 const uid=reviewSessionId();if(!uid||reviewOwner!==uid||!reviewData)return false;
 const epoch=reviewEpoch,status=$('#reviewStatus'),button=form?.querySelector('button[type="submit"]');reviewWorking=true;busy=true;if(button)button.disabled=true;
 try{const data=await connectionWrite('league','league_review_action',args);if(!reviewAllowedData(data))throw Error('پاسخ سرویس معتبر نیست. ابتدا اطلاعات را تازه کنید.');if(epoch!==reviewEpoch||reviewSessionId()!==uid||!reviewOnPage())return false;reviewData=data;if(args.action==='submit')reviewDraft=null;renderReview();status.textContent='درخواست یا تصمیم در سامانه ثبت شد.';return true}
 catch(e){if(epoch===reviewEpoch&&reviewOnPage())status.textContent=e.message||'عملیات انجام نشد.';return false}
 finally{busy=false;if(epoch===reviewEpoch)reviewWorking=false;if(button)button.disabled=false;renderConnection()}
}

/* Device-local appearance preference, install prompt, no cached private data. */
const themeKey='league-theme-v1';
let deferredInstall=null,themeChoice='system';
function exTheme(value,systemDark){return value==='light'?'light':value==='system'?(systemDark?'dark':'light'):'dark'}
function exThemeRead(){return window.LeagueTheme?.read()||'system'}
function applyLeagueTheme(v){themeChoice=['dark','light','system'].includes(v)?v:'system';window.LeagueTheme?.set(themeChoice);const s=$('#themePreference');if(s)s.value=themeChoice}
function renderAppSettings(){const select=$('#themePreference'),install=$('#installLeagueApp'),status=$('#appInstallStatus');if(!select||!install||!status)return;select.value=themeChoice;select.onchange=()=>applyLeagueTheme(select.value);const motion=$('#motionPreference');if(motion){motion.value=window.LeagueMotion?.getEnabled()?'on':'off';motion.onchange=()=>window.LeagueMotion?.setEnabled(motion.value==='on')}
 const standalone=(typeof matchMedia==='function'&&matchMedia('(display-mode: standalone)').matches)||navigator.standalone===true;
 install.disabled=standalone;install.textContent=standalone?'برنامه در حالت نصب‌شده اجرا می‌شود':'نصب برنامه لیگ';
 install.onclick=async()=>{if(!deferredInstall){status.textContent='از گزینه نصب یا افزودن به صفحه اصلی در منوی مرورگر استفاده کنید.';return}try{const p=deferredInstall;deferredInstall=null;await p.prompt();const r=await p.userChoice;status.textContent=r.outcome==='accepted'?'درخواست نصب پذیرفته شد.':'نصب لغو شد.'}catch{status.textContent='نصب از این مرورگر در دسترس نیست.'}};
}
function attachAppTools(){applyLeagueTheme(exThemeRead());const shortcut=$('#appSettingsShortcut');if(shortcut)shortcut.onclick=()=>navigate('settings');window.addEventListener('storage',e=>{if(e.key===themeKey||e.key===null){themeChoice=exThemeRead();const s=$('#themePreference');if(s)s.value=themeChoice}});window.addEventListener('pageshow',()=>{themeChoice=exThemeRead();const s=$('#themePreference');if(s)s.value=themeChoice});
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredInstall=e});window.addEventListener('appinstalled',()=>{deferredInstall=null;if(location.hash==='#settings')renderAppSettings()});
 if(!preview&&location.origin==='https://league-football.github.io'&&'serviceWorker' in navigator){navigator.serviceWorker.register('./league-sw.js',{updateViaCache:'none'}).then(reg=>{reg.update().catch(()=>{});document.addEventListener('visibilitychange',()=>{if(!document.hidden)reg.update().catch(()=>{})})}).catch(()=>{})}
}
/* Reports intentionally use a narrow sporting data projection, not full state. */
const exReportTypes={daily:'گزارش روزانه مسابقات',table:'جدول رسمی لیگ',transfers:'نقل‌وانتقالات ثبت‌شده',schedule:'برنامه مسابقات هفته',cup:'نتایج جام حذفی',scorers:'جدول آقای گلی',season:'گزارش وضعیت فصل',honors:'افتخارات ثبت‌شده',records:'رکوردهای ثبت‌شده',weekly:'منتخبان هفته',match:'نتیجه یک مسابقه'};
let exReportKind='table',exReportDate='',exReportMatch='';
function exSportText(v){return String(v??'').replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,'[اطلاعات حذف شد]').replace(/https?:\/\/\S+|(?:\+?۹۸|\+?98|۰|0)?[۹9][۰-۹0-9]{9}/g,'[اطلاعات حذف شد]').slice(0,500)}
function exReportData(kind,date,matchId){
 const teams=league.teams,rows=fixtures(),published=state.publishPlayers===true,score=m=>validPlayed(m)?exN(m.homeScore)+' – '+exN(m.awayScore):m.status==='cancelled'?'لغوشده':'برنامه‌ریزی‌شده',matches=ms=>ms.map(m=>[faDate(m.date)+' · زنگ '+exN(m.slot),m.home+' – '+m.away,score(m),m.type+(stageLabel(m)?' · '+stageLabel(m):'')+(m.homePenalties!=null&&m.awayPenalties!=null?' · پنالتی '+exN(m.homePenalties)+' – '+exN(m.awayPenalties):'')]);
 let cols=[],data=[],note='بر اساس اطلاعات رسمی ثبت‌شده در سایت لیگ.';
 if(kind==='daily'||kind==='schedule'||kind==='cup'||kind==='match'){
  cols=['تاریخ و زنگ','تیم‌ها','نتیجه','مسابقات'];const start=activeFixtureWeek(),end=addDaysISO(start,7);
  const filtered=kind==='daily'?rows.filter(m=>m.date===date&&validPlayed(m)):kind==='schedule'?rows.filter(m=>m.date>=start&&m.date<end&&m.status==='scheduled'):kind==='cup'?rows.filter(m=>m.type==='جام حذفی'):rows.filter(m=>m.id===matchId);
  data=matches(filtered);if(kind==='schedule')note+=' ساعت دقیق، فقط در تقویم و در صورت ثبت رسمی درج می‌شود.';
 }else if(kind==='table'||kind==='season'){cols=['رتبه','تیم','امتیاز','جام'];data=teams.map(t=>[exN(t.rank),t.name,exN(t.points),exKnown(t.cups)?exN(t.cups):'ثبت نشده']);if(kind==='season')note='گزارش وضعیت فعلی فصل؛ گزارش پایان فصل پس از بسته‌شدن رسمی فصل تهیه می‌شود.'}
 else if(kind==='scorers'){cols=['رتبه','بازیکن','تیم','گل'];data=published?rankGoalPlayers(league.players).map(p=>[exN(p.goalRank),p.name,p.team,exN(p.goalTotal)]):[]}
 else if(kind==='transfers'){cols=['عنوان','گزارش ثبت‌شده'];data=published?(league.latestTransfers||[]).map(x=>[exSportText(x.title),exSportText(x.text)]):[];note='گزارش متنی ثبت‌شده؛ مبالغ ساختاریافته‌ای که ثبت نشده‌اند محاسبه نمی‌شوند.'}
 else if(kind==='honors'){cols=['تیم','تعداد جام ثبت‌شده'];data=teams.filter(t=>exKnown(t.cups)).map(t=>[t.name,exN(t.cups)])}
 else if(kind==='records'){const d=exStatsData(rows,exStatsScope),r=exRecords(d.rows,exStatsNames(d.rows),recordsType,d.recordOnly);cols=['رکورد','مقدار','تیم'];data=[['خط حمله',r.attack,'gf'],['کمترین گل خورده',r.defense,'ga'],['کلین‌شیت',r.clean,'clean'],['تفاضل گل',r.gd,'gd'],['روند برد',r.winRun,'winRun']].filter(x=>x[1].length).map(([l,x,k])=>[l,exN(x[0][k]),x.map(t=>t.name).join('، ')]);if(r.biggest.length)data.push(['بزرگ‌ترین پیروزی',exN(Math.abs(r.biggest[0].homeScore-r.biggest[0].awayScore)),r.biggest.map(m=>m.home+' '+exN(m.homeScore)+' – '+exN(m.awayScore)+' '+m.away).join('، ')]);if(r.highest.length)data.push(['پرگل‌ترین مسابقه',exN(Number(r.highest[0].homeScore)+Number(r.highest[0].awayScore)),r.highest.map(m=>m.home+' '+exN(m.homeScore)+' – '+exN(m.awayScore)+' '+m.away).join('، ')]);note='منبع و نوع مسابقات مطابق انتخاب بخش رکوردهاست. رکورد بدون تاریخ در مجموع بازی‌ها و گل‌ها شمرده نشده است.'}
 else if(kind==='weekly'){cols=['عنوان','منتخب'];const a=activeAward();if(a){const t=teams.find(t=>t.name===a.team),p=published?league.players.find(p=>p.id===a.playerId):null;if(t)data.push(['تیم منتخب',t.name]);if(p)data.push(['بهترین بازیکن',p.name]);note='منتخبان اعلام‌شده هفته '+faDate(a.week)}}
 return {title:exReportTypes[kind]||'گزارش لیگ',date:faDate(todayISO()),cols,data:data.map(r=>r.map(exSportText)),note};
}
function exReportsView(){if(!exReportDate)exReportDate=todayISO();const matches=fixtures();if(!matches.some(m=>m.id===exReportMatch))exReportMatch=matches[0]?.id||'';return '<div class="stats-selects"><label>نوع گزارش<select id="exReportKind">'+exOptions(Object.entries(exReportTypes),exReportKind)+'</select></label><label>روز گزارش (تاریخ شمسی)<input id="exReportDate" value="'+esc(jalaliInput(exReportDate))+'" placeholder="۱۴۰۵/۰۹/۱۴"></label><label>انتخاب مسابقه<select id="exReportMatch">'+exOptions(matches.map(m=>[m.id,faDate(m.date)+' · '+m.home+' – '+m.away]),exReportMatch)+'</select></label></div><p class="muted">خروجی چاپ A4 و ذخیره PDF از پنجره چاپ مرورگر؛ تصویر PNG برای اشتراک‌گذاری.</p><div class="stats-actions"><button type="button" id="exPrintButton" class="primary-action">چاپ / ذخیره PDF</button><button type="button" id="exShareButton" class="soft-btn">ساخت تصویر اشتراک‌گذاری</button></div><p id="exReportStatus" role="status" class="muted"></p><div id="exReportPreview">'+exReportHTML(exReportData(exReportKind,exReportDate,exReportMatch),false)+'</div>'}
function exReportHTML(r,print){return '<article class="ex-report '+(print?'ex-report-paper':'')+'"><header><img src="/league-icon-blue-hq.webp" alt="لوگوی The Final Kick" width="56" height="56"><div><h2>'+esc(r.title)+'</h2><p>The Final Kick | آخرین ضربه · '+esc(r.date)+'</p></div></header>'+(r.data.length?'<table><thead><tr>'+r.cols.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+r.data.map(row=>'<tr>'+row.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table>':'<p>داده رسمی برای این گزارش ثبت نشده است.</p>')+'<p class="report-note">'+esc(r.note)+'</p></article>'}
function exReadReportControls(){const raw=$('#exReportDate').value;const d=jalaliToISO(raw);if(!d){$('#exReportStatus').textContent='تاریخ شمسی معتبر وارد کنید.';return null}exReportDate=d;exReportKind=$('#exReportKind').value;exReportMatch=$('#exReportMatch').value;return exReportData(exReportKind,exReportDate,exReportMatch)}
function bindExReports(){const update=()=>{const r=exReadReportControls();if(r)$('#exReportPreview').innerHTML=exReportHTML(r,false)};for(const id of ['exReportKind','exReportDate','exReportMatch'])$('#'+id).onchange=update;
 $('#exPrintButton').onclick=async()=>{const r=exReadReportControls();if(!r)return;const host=$('#leaguePrintReport');host.innerHTML=exReportHTML(r,true);host.hidden=false;try{await Promise.race([document.fonts?.ready||Promise.resolve(),new Promise(resolve=>setTimeout(resolve,3000))]);const im=host.querySelector('img');if(im?.decode)await im.decode().catch(()=>{});window.print()}finally{host.hidden=true;host.innerHTML=''}};
 $('#exShareButton').onclick=async()=>{const r=exReadReportControls();if(!r)return;const status=$('#exReportStatus');status.textContent='در حال ساخت تصویر…';try{await exMakeShare(r);status.textContent='تصویر آماده شد.'}catch{status.textContent='ساخت تصویر در این مرورگر انجام نشد.'}};
}
async function exMakeShare(r){
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');if(!ctx)throw Error('canvas unavailable');await Promise.race([document.fonts?.ready||Promise.resolve(),new Promise(resolve=>setTimeout(resolve,3000))]);
 const w=1080,margin=60,cell=(w-2*margin)/Math.max(1,r.cols.length);ctx.font='500 27px Vazirmatn, Arial';ctx.direction='rtl';
 const wrap=(v,max)=>{let lines=[],line='';for(const word of String(v).split(/\s+/)){const next=line?line+' '+word:word;if(ctx.measureText(next).width>max&&line){lines.push(line);line=word}else line=next;if(ctx.measureText(line).width>max){let part='';for(const ch of line){if(ctx.measureText(part+ch).width>max&&part){lines.push(part);part=ch}else part+=ch}line=part}}if(line)lines.push(line);return lines.length?lines:['—']};
 const visible=r.data.slice(0,60),wrapped=visible.map(row=>row.map(v=>wrap(v,cell-24))),heights=wrapped.map(row=>Math.max(58,...row.map(lines=>lines.length*38+22))),height=Math.min(16000,320+heights.reduce((n,x)=>n+x,0)+100);
 canvas.width=w;canvas.height=height;ctx.fillStyle='#0b1720';ctx.fillRect(0,0,w,height);ctx.fillStyle='#173b37';ctx.fillRect(0,0,w,190);ctx.fillStyle='#78e5b3';ctx.fillRect(60,188,960,4);
 const logo=new Image();logo.src='/league-icon-blue-hq.webp';try{await logo.decode();ctx.drawImage(logo,900,32,110,110)}catch{}
 ctx.direction='rtl';ctx.textAlign='right';ctx.fillStyle='#eef9f4';ctx.font='700 43px Vazirmatn, Arial';ctx.fillText(r.title,870,82,800);ctx.font='400 26px Vazirmatn, Arial';ctx.fillStyle='#b8d5d3';ctx.fillText('The Final Kick | آخرین ضربه · '+r.date,870,130,800);
 let y=220;ctx.font='700 27px Vazirmatn, Arial';ctx.fillStyle='#78e5b3';r.cols.forEach((v,i)=>ctx.fillText(v,w-margin-i*cell-12,y+36,cell-24));y+=58;
 ctx.font='500 27px Vazirmatn, Arial';for(let i=0;i<wrapped.length&&y+heights[i]<height-85;i++){ctx.fillStyle=i%2?'#152b34':'#10232d';ctx.fillRect(margin,y,w-2*margin,heights[i]-3);ctx.fillStyle='#eef9f4';wrapped[i].forEach((lines,j)=>lines.forEach((v,k)=>ctx.fillText(v,w-margin-j*cell-12,y+38+k*38,cell-24)));y+=heights[i]}
 if(!visible.length){ctx.fillStyle='#b8d5d3';ctx.fillText('داده رسمی ثبت نشده است.',w-margin,y+40)}
 ctx.fillStyle='#b8d5d3';ctx.font='400 21px Vazirmatn, Arial';ctx.fillText(r.data.length>visible.length?'بخشی از گزارش · '+exN(visible.length)+' ردیف از '+exN(r.data.length):'اطلاعات رسمی ثبت‌شده · league-football.github.io',w-margin,height-35,w-2*margin);
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw Error('no image');const file=new File([blob],'league-report.png',{type:'image/png'});
 if(navigator.canShare?.({files:[file]})&&navigator.share){try{await navigator.share({files:[file],title:r.title});return}catch(e){if(e.name==='AbortError')return}}
 const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download='league-report.png';a.click();setTimeout(()=>URL.revokeObjectURL(u),2000)
}

/* Public generic alerts; only browser-local preference/read marker is persisted. */
const noticeKinds={result:['نتیجه مسابقه منتشر یا اصلاح شد','matches'],schedule:['برنامه مسابقات به‌روزرسانی شد','matches'],cancelled:['یک مسابقه لغو شد','matches'],transfer:['نقل‌وانتقال جدید ثبت شد','transfers'],notice:['اطلاعیه رسمی لیگ به‌روزرسانی شد','news'],rules:['قوانین لیگ تغییر کرد','rules'],draw:['برنامه قرعه‌کشی منتشر شد','draw'],champion:['تیم به هدف قهرمانی رسید','table']};
let noticeItems=[],noticeLoading=false,noticeReady=false,noticeMax=0,noticeTimer=false,noticeError=false;
const noticePrefKey='league-notice-pref-v1',noticeSeenKey='league-notice-seen-v1',noticeDeviceKey='league-notice-device-v1';
function exLocalGet(k,fallback=''){try{return localStorage.getItem(k)??fallback}catch{return fallback}}
function exLocalPut(k,v){try{localStorage.setItem(k,String(v));return true}catch{return false}}
function noticePref(){const saved=window.LeagueExperience?.publicSettings(),p=saved?saved.publicMode:window.LeagueExperience?.hasAccount()?'all':exLocalGet(noticePrefKey,'all');return ['all','favorite','off'].includes(p)?p:'all'}
let noticeSeenMemory=0,noticeSeenSaveFailed=false;
function noticeSeen(){
 try{const value=Number(localStorage.getItem(noticeSeenKey)||0);if(Number.isSafeInteger(value)&&value>=0)noticeSeenMemory=Math.max(noticeSeenMemory,value)}catch{}
 return noticeSeenMemory;
}
function noticeIsRead(id){const saved=window.LeagueExperience?.publicSettings();return window.LeagueExperience?.hasAccount()?!!saved?.publicReadIds?.includes(Number(id)):Number(id)<=noticeSeen()}
function noticeMarkRead(){
 if(window.LeagueExperience?.hasAccount()){void window.LeagueExperience.ackPublic().then(ok=>{noticeSeenSaveFailed=!ok;renderNotices()});return}
 const value=Math.max(noticeSeen(),noticeMax);
 noticeSeenMemory=value;
 try{localStorage.setItem(noticeSeenKey,String(value));noticeSeenSaveFailed=localStorage.getItem(noticeSeenKey)!==String(value)}catch{noticeSeenSaveFailed=true}
 renderNotices();
}
window.addEventListener('storage',e=>{if(e.key===noticeSeenKey){noticeSeen();renderNotices()}});

function noticeFiltered(items=noticeItems,pref=noticePref(),fav=league?exFavoriteRead():''){if(pref==='off')return [];return items.filter(n=>Object.hasOwn(noticeKinds,n.kind)&&(pref!=='favorite'||(!n.home&&!n.away)||(fav&&(n.home===fav||n.away===fav))))}
function noticeCount(items=noticeItems){return noticeFiltered(items).filter(n=>!noticeIsRead(n.id)).length}
function renderNoticeBell(){const b=$('#noticeBell'),badge=$('#noticeUnread');if(!b||!badge)return;b.onclick=()=>navigate('notices');const n=noticeCount();badge.hidden=n===0;badge.textContent=exN(Math.min(n,99))+(n>99?'+':'');b.setAttribute('aria-label','مرکز اعلان‌ها؛ '+exN(n)+' خوانده‌نشده');window.LeagueNext?.updateNotices()}
/* V46 opt-in device Push: only public generic alerts, no account or private payload. */
const lp46TokenKey='league-push-token-v46',lp46StateKey='league-push-state-v46',lp46StampKey='league-push-stamp-v46';
let lp46Busy=false,lp46Message='',lp46KeyPromise=null,lp46Attached=false;
function lp46State(){return exLocalGet(lp46StateKey,'off')}
function lp46Supported(){return !preview&&location.origin==='https://league-football.github.io'&&window.isSecureContext===true&&'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window}
function lp46Token(){const t=exLocalGet(lp46TokenKey);return /^[0-9a-f]{64}$/.test(t)?t:''}
function lp46CreateToken(){let t=lp46Token();if(t)return t;t=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');if(!exLocalPut(lp46TokenKey,t))throw Error('مرورگر اجازه ذخیره تنظیمات اعلان را نمی‌دهد.');return t}
function lp46Preferences(){const p=noticePref();return {preference:p,favorite:p==='favorite'&&league?exFavoriteRead():''}}
function lp46Stamp(){return JSON.stringify(lp46Preferences())}
function lp46Remember(){return exLocalPut(lp46StampKey,JSON.stringify({settings:lp46Stamp(),at:Date.now()}))}
function lp46NeedsRenew(){try{const x=JSON.parse(exLocalGet(lp46StampKey,'{}'));return x.settings!==lp46Stamp()||!Number.isFinite(x.at)||Date.now()-x.at>7*86400000}catch{return true}}
async function lp46Api(action,data={}){
 if(preview||location.origin!=='https://league-football.github.io')throw Error('اعلان واقعی فقط در سایت رسمی فعال است.');
 const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),15000);
 try{
  const r=await fetch('https://tzcmwolpvoygelavuxwz.supabase.co/functions/v1/league-push',{method:'POST',credentials:'omit',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...data}),signal:abort.signal});
  let d;try{d=await r.json()}catch{throw Error('پاسخ سرویس اعلان معتبر نیست.')}
  if(!r.ok||d.ok!==true){const msg={rate:'درخواست‌های زیادی ارسال شده؛ کمی بعد دوباره تلاش کنید.',capacity:'ظرفیت فعلی اعلان دستگاه تکمیل شده است.',conflict:'این اشتراک با ثبت دیگری تداخل دارد؛ آن را غیرفعال و دوباره فعال کنید.',missing:'اشتراک فعال در سرور پیدا نشد؛ اعلان را دوباره فعال کنید.',invalid:'این سرویس اعلان مرورگر پشتیبانی نمی‌شود.',gone:'اشتراک منقضی شده؛ اعلان را دوباره فعال کنید.',retry:'سرویس ارسال اعلان موقتاً در دسترس نیست.'};throw Error(msg[d.code]||'ارتباط با سرویس اعلان برقرار نشد.')}
  return d;
 }finally{clearTimeout(timer)}
}
function lp46Key(){if(!lp46KeyPromise)lp46KeyPromise=lp46Api('key').then(d=>{if(typeof d.key!=='string'||!/^[A-Za-z0-9_-]{87}$/.test(d.key))throw Error('کلید سرویس اعلان معتبر نیست.');const bytes=Uint8Array.from(atob(d.key.replace(/-/g,'+').replace(/_/g,'/')+'='),c=>c.charCodeAt(0));if(bytes.length!==65||bytes[0]!==4)throw Error('کلید سرویس اعلان معتبر نیست.');return bytes}).catch(e=>{lp46KeyPromise=null;throw e});return lp46KeyPromise}
async function lp46Registration(){const r=await navigator.serviceWorker.getRegistration();if(r?.active)return r;let timer;try{return await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('سرویس نصب برنامه آماده نیست؛ صفحه را تازه‌سازی کنید.')),12000)})])}finally{clearTimeout(timer)}}
function lp46SameKey(sub,key){const old=sub?.options?.applicationServerKey;if(!old)return true;const a=new Uint8Array(old);return a.length===key.length&&a.every((v,i)=>v===key[i])}
async function lp46Off(){
 const token=lp46Token(),hadPush=lp46State()!=='off'||!!token;exLocalPut(noticeDeviceKey,'off');
 if(!hadPush){lp46Message='اعلان دستگاه غیرفعال شد.';return}
 exLocalPut(lp46StateKey,'pending-off');
 let localDone=false,remoteDone=!token;
 try{if('serviceWorker' in navigator){const reg=await navigator.serviceWorker.getRegistration();const sub=await reg?.pushManager?.getSubscription();localDone=!sub||await sub.unsubscribe()}}catch{}
 if(token)try{await lp46Api('unsubscribe',{token});remoteDone=true}catch{}
 if(remoteDone){exLocalPut(lp46StateKey,'off');lp46Message='ارسال اعلان دستگاه از سرور غیرفعال شد.'}
 else{lp46Message=localDone?'اشتراک دستگاه لغو شد؛ حذف ثبت سرور پس از اتصال دوباره انجام می‌شود.':'لغو ثبت اعلان هنوز تأیید نشده؛ بعد از اتصال دوباره تلاش کنید.'}
}
async function lp46On(){
 if(noticePref()==='off')throw Error('ابتدا نمایش همه اعلان‌ها یا اعلان‌های تیم محبوب را انتخاب کنید.');
 if(!('Notification' in window))throw Error('این مرورگر اعلان دستگاه را پشتیبانی نمی‌کند.');
 const permission=Notification.permission==='granted'?'granted':await Notification.requestPermission();
 if(permission!=='granted')throw Error('اجازه اعلان صادر نشد. تنظیمات اعلان مرورگر یا دستگاه را بررسی کنید.');
 if(!lp46Supported()){exLocalPut(noticeDeviceKey,'on');lp46Message='اعلان فقط هنگام باز بودن سایت فعال است. برای اعلان پس‌زمینه، مرورگر سازگار یا برنامه نصب‌شده لازم است.';return}
 const [key,reg]=await Promise.all([lp46Key(),lp46Registration()]);
 if(!reg?.pushManager)throw Error('اعلان پس‌زمینه در این مرورگر در دسترس نیست.');
 const existingToken=lp46Token(),token=lp46CreateToken();
 let sub=await reg.pushManager.getSubscription(),created=false;
 if(sub&&(!existingToken||!lp46SameKey(sub,key))){await sub.unsubscribe();sub=null}
 try{
  if(!sub){sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});created=true}
  await lp46Api('subscribe',{token,endpoint:sub.endpoint,...lp46Preferences()});
  if(!exLocalPut(lp46StateKey,'on')){await lp46Api('unsubscribe',{token}).catch(()=>{});throw Error('ذخیره وضعیت اعلان دستگاه ممکن نشد.')}
  exLocalPut(noticeDeviceKey,'off');lp46Remember();lp46Message='ثبت اعلان پس‌زمینه انجام شد. برای بررسی تحویل روی همین دستگاه، دکمه ارسال اعلان آزمایشی را بزنید.';
 }catch(e){if(created&&sub)await sub.unsubscribe().catch(()=>{});throw e}
}
async function lp46Sync(){
 if(lp46State()==='pending-off'){await lp46Off();return}
 if(lp46State()!=='on')return;
 if(noticePref()==='off'||!lp46Supported()||Notification.permission!=='granted'||!lp46Token()){await lp46Off();return}
 const reg=await lp46Registration(),sub=await reg.pushManager?.getSubscription();
 if(!sub){await lp46Off();return}
 if(!lp46NeedsRenew())return;
 try{await lp46Api('subscribe',{token:lp46Token(),endpoint:sub.endpoint,...lp46Preferences()});lp46Remember();lp46Message='تنظیمات اعلان پس‌زمینه به‌روزرسانی شد.'}
 catch(e){await lp46Off();throw Error('همگام‌سازی تنظیمات اعلان ممکن نشد؛ ارسال پس‌زمینه متوقف یا در انتظار لغو است.')}
}
async function lp46Test(){if(lp46State()!=='on'||!lp46Token())throw Error('ابتدا اعلان پس‌زمینه را فعال کنید.');await lp46Api('test',{token:lp46Token()});lp46Message='سرویس ارسال، اعلان آزمایشی را پذیرفت. رسیدن اعلان به این دستگاه را بررسی کنید.'}
async function lp46Run(task){if(lp46Busy)return;lp46Busy=true;lp46Message='در حال ارتباط با سرویس اعلان…';renderNotices();try{await task()}catch(e){lp46Message=e instanceof Error?e.message:'عملیات اعلان انجام نشد.'}finally{lp46Busy=false;renderNotices()}}
function lp46PrefsChanged(){if(noticePref()==='off'){exLocalPut(noticeDeviceKey,'off');if(lp46State()!=='off')void lp46Run(lp46Off);return}if(lp46State()==='on')void lp46Run(lp46Sync)}
function lp46Attach(){if(lp46Attached)return;lp46Attached=true;if(lp46State()!=='off')void lp46Run(lp46Sync);window.addEventListener('online',()=>{if(lp46State()!=='off')void lp46Run(lp46Sync)})}
function lp46Render(){
 const btn=$('#noticePermission'),test=$('#noticePushTest'),status=$('#noticePushStatus');if(!btn||!test||!status)return;
 const state=lp46State(),foreground=exLocalGet(noticeDeviceKey)==='on';
 btn.disabled=lp46Busy;btn.textContent=state==='pending-off'?'تلاش مجدد برای لغو اعلان':state==='on'||foreground?'غیرفعال‌کردن اعلان دستگاه':'فعال‌کردن اعلان دستگاه';
 btn.onclick=()=>lp46Run(state!=='off'||foreground?lp46Off:lp46On);
 test.hidden=state!=='on';test.disabled=lp46Busy;test.onclick=()=>lp46Run(lp46Test);
 status.textContent=lp46Message||(state==='on'?'اعلان پس‌زمینه برای این دستگاه ثبت شده؛ تحویل را با اعلان آزمایشی بررسی کنید.':state==='pending-off'?'لغو اشتراک در انتظار تأیید است.':foreground?'اعلان فقط در زمان باز بودن سایت فعال است.':lp46Supported()?'اعلان دستگاه اختیاری است؛ فقط اعلان عمومی لیگ ارسال می‌شود.':'برای دریافت اعلان پس‌زمینه از مرورگر سازگار یا برنامه نصب‌شده استفاده کنید.');
 if(lp46Supported()&&state==='off'&&!lp46Busy)void lp46Key().catch(()=>{});
}

let officialEventLimit=5;
function renderNotices(){
 renderNoticeBell();const root=$('#noticeList');if(!root||location.hash!=='#notices')return;
 const pref=$('#noticePreference'),status=$('#noticeStatus');pref.value=noticePref();pref.disabled=lp46Busy;pref.onchange=()=>{if(window.LeagueExperience?.hasAccount()){void window.LeagueExperience.setPublic({mode:pref.value}).then(ok=>{if(ok){lp46PrefsChanged();renderNotices()}else status.textContent='ذخیره تنظیمات حساب تأیید نشد.'});return}if(exLocalPut(noticePrefKey,pref.value)){lp46PrefsChanged();renderNotices()}else status.textContent='ذخیره تنظیمات مرورگر ممکن نشد.'};
 $('#noticeReadAll').disabled=!noticeReady;$('#noticeReadAll').onclick=noticeMarkRead;$('#noticeRefresh').onclick=()=>refreshNotices();
 lp46Render();
 const seenKeys=new Set(),items=noticeFiltered().slice().sort((a,b)=>Number(b.id)-Number(a.id)).filter(n=>{const key=JSON.stringify([n.kind,n.home||"",n.away||"",n.created_at||n.id]);if(seenKeys.has(key))return false;seenKeys.add(key);return true});status.textContent=noticeSeenSaveFailed?'ثبت خوانده‌شدن اعلان‌ها تأیید نشد؛ دوباره تلاش کنید.':noticeLoading?'در حال دریافت اعلان‌ها…':noticeError?'ارتباط با سرویس اعلان‌ها برقرار نیست.':noticePref()==='off'?'نمایش اعلان‌ها غیرفعال است.':'اعلان‌های عمومی رسمی لیگ؛ دریافت اعلان دستگاه با انتخاب خود کاربر فعال می‌شود.';
 root.innerHTML=items.length?items.slice(0,officialEventLimit).map(n=>'<button type="button" class="notice-entry" data-notice-route="'+noticeKinds[n.kind][1]+'"><span><b>'+esc(noticeKinds[n.kind][0])+'</b><small>'+esc([n.home,n.away].filter(Boolean).join(' – '))+' · '+esc(marketDate(n.created_at))+'</small></span>'+(!noticeIsRead(n.id)?'<i aria-label="خوانده نشده"></i>':'')+'</button>').join(''):'<p class="muted">اعلان قابل نمایش ثبت نشده است.</p>';
 root.querySelectorAll('[data-notice-route]').forEach(b=>b.onclick=()=>navigate(b.dataset.noticeRoute));if(items.length>officialEventLimit){const more=document.createElement('button');more.type='button';more.className='soft-btn ln-notice-more';more.textContent='نمایش بیشتر';more.onclick=()=>{officialEventLimit+=5;renderNotices()};root.append(more)}
}
async function refreshNotices(){
 if(!online||!client||noticeLoading||connectionOffline()||document.hidden)return false;noticeLoading=true;renderNotices();
 try{const {data,error}=await client.rpc('league_notices');if(error||!Array.isArray(data))throw Error('notices unavailable');const valid=data.filter(n=>Object.hasOwn(noticeKinds,n.kind)&&Number.isSafeInteger(Number(n.id))&&Number(n.id)>0);const max=Math.max(0,...valid.map(n=>Number(n.id)));
  const newItems=noticeReady?noticeFiltered(valid).filter(n=>Number(n.id)>noticeMax&&!noticeIsRead(n.id)):[];noticeItems=valid;noticeMax=Math.max(noticeMax,max);noticeReady=true;noticeError=false;
  if(newItems.length&&lp46State()!=='on'&&exLocalGet(noticeDeviceKey)==='on'&&'Notification' in window&&Notification.permission==='granted'){const n=newItems[0],title=noticeKinds[n.kind][0];try{const reg=await navigator.serviceWorker?.getRegistration();if(reg)await reg.showNotification(title,{body:'برای مشاهده وارد سایت لیگ شوید.',icon:'/league-icon-blue-hq.webp',tag:'league-notice-'+n.id});else new Notification(title,{body:'برای مشاهده وارد سایت لیگ شوید.',icon:'/league-icon-blue-hq.webp'})}catch{}}
  return true;
 }catch{noticeError=true;return false}finally{noticeLoading=false;renderNotices()}
}
function startNoticeTimers(){if(noticeTimer)return;noticeTimer=true;lp46Attach();refreshNotices();const fresh=()=>{if(!document.hidden&&!busy&&!authWorking)void refreshNotices()};setInterval(fresh,30000);window.addEventListener('focus',fresh);window.addEventListener('online',fresh);document.addEventListener('visibilitychange',fresh)}
/* Private admin history and explicit reason before a state write. */
function requestChangeReason(){
 const dialog=$('#changeReasonDialog'),form=$('#changeReasonForm');
 if(!dialog?.showModal||!form){const x=window.prompt('دلیل رسمی اصلاح اطلاعات (۳ تا ۵۰۰ نویسه)');return Promise.resolve(x&&x.trim().length>=3&&x.trim().length<=500?x.trim():null)}
 return new Promise(resolve=>{let done=false;const finish=v=>{if(done)return;done=true;form.onsubmit=null;dialog.oncancel=null;dialog.onclose=null;$('#changeReasonCancel').onclick=null;dialog.close();resolve(v)};
 form.reset();form.onsubmit=e=>{e.preventDefault();const v=form.elements.reason.value.trim();if(v.length>=3&&v.length<=500)finish(v)};dialog.oncancel=e=>{e.preventDefault();finish(null)};dialog.onclose=()=>finish(null);$('#changeReasonCancel').onclick=()=>finish(null);dialog.showModal()});
}
let activityEpoch=0,activityOwner=null,activityItems=[],activityLoading=false;
function activityUID(){return !passwordSetup&&admin&&session?.user?.id?session.user.id:null}
function clearActivity(){activityEpoch++;activityOwner=null;activityItems=[];activityLoading=false;const root=$('#activityContent'),status=$('#activityStatus');if(root)root.innerHTML='';if(status)status.textContent=''}
const activityNames={teams:'تیم‌ها، امتیازات و بودجه‌ها',weeklyFixtures:'مسابقات',players:'بازیکنان',transferHistory:'نقل‌وانتقالات',gameRules:'قوانین بازی',transferRules:'قوانین نقل‌وانتقال',weeklyAwards:'منتخبان هفته',news:'اخبار',draws:'قرعه‌کشی',publishPlayers:'مجوز نمایش بازیکنان',publishContacts:'مجوز نمایش تماس'};
function activityText(v){return v===null||v===undefined?'ثبت نشده':typeof v==='object'?JSON.stringify(v,null,2):String(v)}
function activityDiffHTML(d){if(!d?.available)return '<p class="muted">نسخه قبل یا بعد این تغییر در آرشیو موجود نیست.</p>';return (d.changes||[]).map(x=>'<details class="rule-item"><summary>'+esc(activityNames[x.section]||x.section)+'</summary><div class="cards-2"><div><h4>پیش از تغییر</h4><pre>'+esc(activityText(x.old))+'</pre></div><div><h4>پس از تغییر</h4><pre>'+esc(activityText(x.new))+'</pre></div></div></details>').join('')||'<p class="muted">در بخش‌های قابل گزارش تغییری ثبت نشده است.</p>'}
function renderActivity(){const root=$('#activityContent');if(!root||location.hash!=='#activity')return;const uid=activityUID();if(!uid){root.innerHTML='<div class="notice">این بخش فقط برای مدیران مجاز است.</div>';return}
 if(activityOwner!==uid){root.innerHTML='<p class="muted">در حال بررسی دسترسی…</p>';return}
 root.innerHTML='<form id="adminLabelForm" class="review-decision"><label>نام رسمی من در گزارش‌های خصوصی<input name="label" minlength="2" maxlength="60" required></label><button class="soft-btn" type="submit">ذخیره نام نمایشی</button></form><div class="stats-actions"><button id="activityReload" class="soft-btn" type="button">تازه‌سازی</button></div>'+activityItems.map(a=>'<article class="market-request"><h4>ثبت '+exN(a.revision)+' · '+esc(a.actor)+'</h4><p class="muted">'+esc(marketDate(a.date))+'</p><p>'+esc(a.reason||'دلیل در سوابق قدیمی ثبت نشده است.')+'</p><button class="soft-btn" type="button" data-activity-rev="'+esc(a.revision)+'">مشاهده تغییرات</button><div data-activity-detail="'+esc(a.revision)+'"></div></article>').join('')+(activityItems.length>=30?'<button id="activityMore" class="soft-btn" type="button">سوابق قدیمی‌تر</button>':'');
 $('#activityReload').onclick=()=>loadActivity(false);const more=$('#activityMore');if(more)more.onclick=()=>loadActivity(true);
 $('#adminLabelForm').onsubmit=async e=>{e.preventDefault();if(!activityUID()||connectionOffline())return;try{const v=e.target.elements.label.value.trim();if(v.length<2||v.length>60)return;const {data,error}=await client.rpc('league_admin_label',{label_arg:v});if(error||data!==true)throw Error();$('#activityStatus').textContent='نام نمایشی ثبت شد.';await loadActivity(false)}catch{$('#activityStatus').textContent='ثبت نام انجام نشد.'}};
 root.querySelectorAll('[data-activity-rev]').forEach(b=>b.onclick=async()=>{const uid=activityUID(),epoch=activityEpoch;if(!uid)return;const target=root.querySelector('[data-activity-detail="'+b.dataset.activityRev+'"]');b.disabled=true;try{const {data,error}=await client.rpc('league_admin_activity_detail',{rev_arg:Number(b.dataset.activityRev)});if(error)throw Error();if(epoch===activityEpoch&&activityUID()===uid&&location.hash==='#activity')target.innerHTML=activityDiffHTML(data)}catch{if(epoch===activityEpoch)target.textContent='دریافت جزئیات انجام نشد.'}finally{b.disabled=false}});
}
async function loadActivity(more=false){const uid=activityUID();if(!uid||activityLoading||location.hash!=='#activity')return;const epoch=++activityEpoch;activityLoading=true;activityOwner=uid;if(!more)activityItems=[];renderActivity();try{const {data,error}=await client.rpc('league_admin_activity',{before_revision:more?activityItems.at(-1)?.revision:null});if(error||!Array.isArray(data))throw Error();if(epoch!==activityEpoch||activityUID()!==uid||location.hash!=='#activity')return;activityItems=more?activityItems.concat(data):data;$('#activityStatus').textContent='';renderActivity()}catch{if(epoch===activityEpoch)$('#activityStatus').textContent='دریافت گزارش خصوصی انجام نشد.'}finally{if(epoch===activityEpoch)activityLoading=false}}
function openActivityPage(){const uid=activityUID();if(activityOwner&&activityOwner!==uid)clearActivity();renderActivity();if(uid&&!activityLoading&&activityOwner!==uid)loadActivity(false)}
/* On-demand player value history; reasons are returned only to an authorized manager. */
let valueEpoch=0;
function clearValueView(){valueEpoch++;const root=$('#valueHistoryHost');if(root)root.innerHTML=''}
function valueHistoryHTML(rows,allowReason){
 const valid=rows.filter(x=>x.price!==null&&Number.isFinite(Number(x.price))&&Number(x.price)>=0);
 if(!valid.length)return '<p class="muted">تاریخچه ارزش در دسترس نیست.</p>';
 const max=Math.max(1,...valid.map(x=>Number(x.price))),w=330,h=145,x=i=>valid.length===1?165:25+i*280/(valid.length-1),y=v=>120-Number(v)/max*95;
 const chart='<svg class="pro-chart" viewBox="0 0 330 145" role="img" aria-label="تاریخچه ارزش مجازی"><polyline points="'+valid.map((v,i)=>x(i)+','+y(v.price)).join(' ')+'" fill="none" stroke="#65e6ac" stroke-width="3"/>'+valid.map((v,i)=>'<circle cx="'+x(i)+'" cy="'+y(v.price)+'" r="4" fill="#65e6ac"><title>'+esc(exN(v.price))+'</title></circle>').join('')+'</svg>';
 return chart+'<table class="league-compact"><thead><tr><th>زمان ثبت</th><th>ارزش (میلیون)</th><th>تغییر</th></tr></thead><tbody>'+valid.slice().reverse().map(v=>{const delta=v.old_price==null?null:Number(v.price)-Number(v.old_price);return '<tr><td>'+esc(v.date?marketDate(v.date):'تاریخ ثبت نشده')+'</td><td>'+exN(v.price)+'</td><td>'+esc(delta===null?'ثبت اولیه':(delta>0?'+':'')+exN(delta))+'</td></tr>'+(allowReason&&v.reason?'<tr><td colspan="3">'+esc(v.reason)+'</td></tr>':'')}).join('')+'</tbody></table><p class="muted">مقادیر از سوابق ثبت‌شده استخراج شده‌اند؛ تاریخ یا دلیل نامعلوم حدس زده نمی‌شود.</p>';
}
async function loadValueHistory(pid){const root=$('#valueHistoryHost');if(!root||!client||!online)return;const epoch=++valueEpoch,uid=session?.user?.id||null,wasAdmin=admin;try{const {data,error}=await client.rpc('league_value_history',{player_id_arg:pid});if(error||!Array.isArray(data))throw Error();if(epoch!==valueEpoch||location.hash!=='#profile/'+pid||uid!==(session?.user?.id||null)||wasAdmin!==admin)return;root.innerHTML='<h3>تاریخچه ارزش مجازی</h3>'+valueHistoryHTML(data,admin)}catch{if(epoch===valueEpoch&&location.hash==='#profile/'+pid)root.innerHTML='<h3>تاریخچه ارزش مجازی</h3><p class="muted">دریافت سوابق انجام نشد.</p>'}}

/* Private competition operations; frontend only presents server-authorized views. */
const seasonModulePromises=new Map();
function loadSeasonModule(name,src){if(window[name])return Promise.resolve(window[name]);if(seasonModulePromises.has(name))return seasonModulePromises.get(name);const promise=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=src;script.async=true;script.onload=()=>window[name]?resolve(window[name]):reject(Error('Module not loaded'));script.onerror=()=>reject(Error('Module unavailable'));document.head.append(script)}).catch(e=>{seasonModulePromises.delete(name);throw e});seasonModulePromises.set(name,promise);return promise}
let normalizedOps=null,normalizedRoster=null,normalizedOpsEpoch=0;
let refereeMode=false,opsData=null,opsOwner=null,opsEpoch=0,opsLoading=false,opsWorking=false,opsFixture='',opsTab='';
const opsPresenceNames={present:'حاضر',absent:'غایب',unknown:'نامشخص'};
const opsPositions={gk:'دروازه‌بان',def:'مدافع',mid:'هافبک',att:'مهاجم'};
function opsUID(){return !passwordSetup&&session?.user?.id&&(admin||marketCaptain()||refereeMode)?session.user.id:null}
function opsOnPage(){return location.hash.slice(1).split('/')[0]==='operations'}
function clearOps(){normalizedOpsEpoch++;normalizedOps?.destroy();normalizedOps=null;normalizedRoster?.destroy();normalizedRoster=null;opsEpoch++;opsData=null;opsOwner=null;opsLoading=false;opsWorking=false;opsFixture='';opsTab='';const root=$('#opsContent'),status=$('#opsStatus');if(root)root.innerHTML='';if(status)status.textContent=''}
function opsValid(d){return d&&typeof d.admin==='boolean'&&typeof d.referee==='boolean'&&(d.admin||d.referee||typeof d.captain_team==='string')&&['fixtures','players','referees','assignments','eligibility','attendance','lineups','reports'].every(k=>Array.isArray(d[k]))}
function opsFixtureLabel(m){return faDate(m.date)+' · زنگ '+exN(m.slot)+' · '+m.home+' – '+m.away}
function opsEligible(d,fid,p){return d.eligibility.find(x=>x.fixture_id===fid&&x.player_id===p.id&&x.team===p.team)?.eligible}
function opsAttendance(d,fid,p){return d.attendance.find(x=>x.fixture_id===fid&&x.player_id===p.id&&x.team===p.team)?.status||'unknown'}
function opsAllowed(d,fid,p){return opsEligible(d,fid,p)===true&&opsAttendance(d,fid,p)!=='absent'}
function opsTabs(d){const t=[];if(d.admin)t.push(['admin','مدیریت داوران و صلاحیت']);if(d.captain_team)t.push(['captain','حضور و ترکیب تیم من']);if(d.referee)t.push(['referee','مسابقات من و گزارش داوری']);if(d.admin)t.push(['reports','بررسی گزارش‌ها']);if(d.admin||d.referee)t.push(['appeals','اعتراضات داوری']);return t}
function opsPitch(players,roster){const valid=players.filter(x=>x.role==='starter'&&Object.hasOwn(opsPositions,x.position));return '<div class="ops-pitch">'+['att','mid','def','gk'].map(pos=>'<div class="ops-pitch-line"><small>'+opsPositions[pos]+'</small><div>'+valid.filter(x=>x.position===pos).map(x=>'<span class="ops-shirt">'+esc(roster.find(p=>p.id===x.id)?.name||'بازیکن سابق')+'</span>').join('')+'</div></div>').join('')+'</div>'}
function opsAdminView(d,m){
 const refs=d.referees,assigned=d.assignments.find(x=>x.fixture_id===m?.id),available=refs.filter(r=>r.confirmed&&!r.self&&(!m||![m.home,m.away].some(t=>t===r.player_team||t===r.captain_team)));
 let out='<div class="rule-item"><h4>عضویت داوران</h4><p>بازیکنان از حساب تأییدشده خود درخواست می‌دهند.</p><a class="soft-btn" href="/account/?v=pin-theme-4">بررسی درخواست‌های داوری در پنل مدیر</a></div>';
 out+='<div class="list">'+refs.map(r=>'<div class="rule-item"><b>'+esc(r.label)+'</b><p class="muted">'+(r.active===false?'نقش داوری غیرفعال':r.confirmed?'حساب تأییدشده':'حساب نیازمند بررسی')+'</p></div>').join('')+'</div>';
 if(!m)return out+'<p class="muted">مسابقه‌ای انتخاب نشده است.</p>';
 if(m.status==='scheduled'&&available.length)out+='<form class="review-decision" data-ops-form="assign_referee"><input name="fixture_id" type="hidden" value="'+esc(m.id)+'"><label>داور مسابقه<select name="referee_id">'+exOptions(available.map(r=>[r.id,r.label]),assigned?.referee||'')+'</select></label><button type="submit" class="soft-btn">تخصیص داور</button></form>';
 const roster=d.players.filter(p=>[m.home,m.away].includes(p.team));
 out+='<h4>صلاحیت بازیکنان و وضعیت حضور (خصوصی)</h4><p class="muted">صلاحیت نامشخص مانع انتخاب در ترکیب است؛ ابتدا وضعیت محرومیت و شرایط رسمی را بررسی کنید.</p>';
 for(const team of [m.home,m.away]){const ps=roster.filter(p=>p.team===team),ready=ps.filter(p=>opsAttendance(d,m.id,p)==='present'&&opsEligible(d,m.id,p)===true).length;
 out+='<div class="rule-item"><h4>تیم '+esc(team)+' · '+exN(ready)+' بازیکن حاضر و مجاز</h4>'+ps.map(p=>{const el=opsEligible(d,m.id,p);return '<form class="ops-inline" data-ops-form="eligibility"><input type="hidden" name="fixture_id" value="'+esc(m.id)+'"><input type="hidden" name="team" value="'+esc(team)+'"><input type="hidden" name="player_id" value="'+esc(p.id)+'"><span>'+esc(p.name)+'<small>'+opsPresenceNames[opsAttendance(d,m.id,p)]+'</small></span><select name="eligible" '+(!m.can_edit?'disabled':'')+'><option value="" '+(el===undefined?'selected':'')+'>تأیید نشده</option><option value="true" '+(el===true?'selected':'')+'>مجاز</option><option value="false" '+(el===false?'selected':'')+'>غیرمجاز</option></select><button class="soft-btn" type="submit" '+(!m.can_edit?'disabled':'')+'>ثبت</button></form>'}).join('')+'</div>';
 const l=d.lineups.find(x=>x.fixture_id===m.id&&x.team===team);if(l)out+=opsPitch(l.players,ps)}
 return out;
}
function opsCaptainView(d,m){
 if(!m||![m.home,m.away].includes(d.captain_team))return '<p class="muted">مسابقه مربوط به تیم خود را انتخاب کنید.</p>';
 const ps=d.players.filter(p=>p.team===d.captain_team),l=d.lineups.find(x=>x.fixture_id===m.id&&x.team===d.captain_team),players=l?.players||[],count=ps.filter(p=>opsAttendance(d,m.id,p)==='present'&&opsEligible(d,m.id,p)===true).length;
 let out='<div class="rule-item"><h4>تیم '+esc(d.captain_team)+' · '+exN(count)+' بازیکن آماده و مجاز</h4><p class="muted">وضعیت حضور فقط برای تیم شما و مدیران قابل مشاهده است.</p></div><h4>اعلام حضور</h4>';
 out+=ps.map(p=>'<form class="ops-inline" data-ops-form="attendance"><input type="hidden" name="fixture_id" value="'+esc(m.id)+'"><input type="hidden" name="player_id" value="'+esc(p.id)+'"><span>'+esc(p.name)+'</span><select name="status" '+(!m.can_edit?'disabled':'')+'>'+exOptions(Object.entries(opsPresenceNames),opsAttendance(d,m.id,p))+'</select><button type="submit" class="soft-btn" '+(!m.can_edit?'disabled':'')+'>ثبت</button></form>').join('');
 out+='<h4>ترکیب رسمی پیش از مسابقه</h4><p class="muted">بازیکن غایب یا فاقد صلاحیت تأییدشده انتخاب‌پذیر نیست. وضعیت نامشخص با غیبت یکسان نیست.</p><form id="opsLineupForm" class="review-decision" data-ops-form="lineup"><input name="fixture_id" type="hidden" value="'+esc(m.id)+'">'+ps.map(p=>{const sel=players.find(x=>x.id===p.id),allowed=opsAllowed(d,m.id,p),disabled=!m.can_edit||!allowed;return '<div class="ops-lineup-row" data-ops-player="'+esc(p.id)+'"><span>'+esc(p.name)+'<small>'+(!allowed?'فاقد صلاحیت تأییدشده یا غایب':'مجاز')+'</small></span><select name="role" '+(disabled?'disabled':'')+'>'+exOptions([['','انتخاب نشده'],['starter','اصلی'],['bench','ذخیره']],allowed?(sel?.role||''):'')+'</select><select name="position" '+(disabled?'disabled':'')+'>'+exOptions(Object.entries(opsPositions),sel?.position||'def')+'</select></div>'}).join('')+'<button type="submit" class="primary-action" '+(!m.can_edit?'disabled':'')+'>ذخیره ترکیب</button></form>';
 if(players.length){out+='<h4>آخرین ترکیب ذخیره‌شده</h4>'+opsPitch(players,ps)+'<p class="muted">ذخیره: '+players.filter(x=>x.role==='bench').map(x=>esc(ps.find(p=>p.id===x.id)?.name||'بازیکن سابق')).join('، ')+'</p>';if(players.some(x=>{const p=ps.find(p=>p.id===x.id);return !p||!opsAllowed(d,m.id,p)}))out+='<p class="notice">ترکیب ذخیره‌شده به دلیل تغییر صلاحیت یا عضویت نیازمند اصلاح است.</p>'}
 return out;
}

const opsAppealLabels={decision:'تصمیم داوری',card:'کارت و اخطار',score:'نتیجه مسابقه',other:'سایر موارد'};
const opsAppealStatuses={pending:'در انتظار بررسی',reviewing:'در حال بررسی',approved:'پذیرفته شده',rejected:'رد شده'};
function opsCardsText(d,r){return (r?.cards||[]).length?'<div class="rule-item"><h4>کارت‌های ثبت‌شده</h4>'+r.cards.map(c=>'<p>'+esc(d.players.find(p=>p.id===c.player_id)?.name||c.player_id)+' · '+exN(c.yellow)+' کارت زرد'+(c.red?' · کارت قرمز مستقیم':c.yellow===2?' · اخراج با دو اخطار':'')+'</p>').join('')+'</div>':'<p class="muted">کارتی ثبت نشده است.</p>'}
function opsCardsFields(d,m,r){const ps=d.players.filter(p=>[m.home,m.away].includes(p.team));return '<details><summary>ثبت کارت زرد و قرمز</summary><p class="muted">دو کارت زرد به معنای اخراج است؛ کارت قرمز مستقیم جداگانه ثبت می‌شود. هیچ محرومیتی خودکار اعمال نمی‌شود.</p>'+ps.map(p=>{const c=(r?.cards||[]).find(x=>x.player_id===p.id);return '<div class="ops-lineup-row" data-card-player="'+esc(p.id)+'"><span>'+esc(p.name)+' · '+esc(p.team)+'</span><label>زرد<select name="card_yellow">'+exOptions([['0','۰'],['1','۱'],['2','۲']],String(c?.yellow||0))+'</select></label><label>قرمز مستقیم<select name="card_red">'+exOptions([['false','خیر'],['true','بله']],String(!!c?.red))+'</select></label></div>'}).join('')+'</details>'}
function opsAppealsView(d){return '<p class="muted">داور فقط موضوع اعتراض و مسابقه تخصیص‌یافته را می‌بیند؛ متن خصوصی بازیکن در اختیار مدیر است. تصمیم اعتراض به‌تنهایی نتیجه یا محرومیت را تغییر نمی‌دهد.</p>'+((d.appeals||[]).map(q=>'<article class="market-request"><h4>'+esc(q.fixture_label)+'</h4><p>'+esc(opsAppealLabels[q.category]||q.category)+' · '+esc(opsAppealStatuses[q.status]||q.status)+'</p>'+(q.body?'<p>'+esc(q.body)+'</p>':'')+(q.referee_response?'<p>توضیح داور: '+esc(q.referee_response)+'</p>':'')+(q.decision?'<p>تصمیم مدیر: '+esc(q.decision)+'</p>':'')+(q.can_reply?'<form class="review-decision" data-ops-form="reply_appeal"><input type="hidden" name="appeal_id" value="'+esc(q.id)+'"><label>توضیح ورزشی داور<textarea name="response" minlength="5" maxlength="500" required></textarea></label><button class="primary-action" type="submit">ارسال توضیح برای مدیر</button></form>':'')+(d.admin&&q.can_decide!==false&&['pending','reviewing'].includes(q.status)?'<form class="review-decision" data-ops-form="decide_appeal"><input type="hidden" name="appeal_id" value="'+esc(q.id)+'"><label>تصمیم<select name="status"><option value="approved">پذیرش اعتراض</option><option value="rejected">رد اعتراض</option></select></label><label>دلیل تصمیم<textarea name="response" minlength="5" maxlength="500" required></textarea></label><label><input type="checkbox" name="faultConfirmed"> خطای داور در این اعتراض را جداگانه تأیید می‌کنم</label><div data-ops-fault-fields hidden><label>شناسه ثابت رخداد<input name="faultIncident" maxlength="60" pattern="[a-z0-9_-]{1,60}" list="ops-fault-'+esc(q.id)+'"></label><datalist id="ops-fault-'+esc(q.id)+'"></datalist><p class="muted">برای اعتراض‌های مربوط به همان رخداد، همان شناسه را استفاده کنید؛ پذیرش بدون تأیید جداگانه خطای داور ثبت نمی‌کند.</p></div><button class="primary-action" type="submit">ثبت تصمیم نهایی</button></form>':'')+'</article>').join('')||'<p class="muted">اعتراضی ثبت نشده است.</p>')}

function opsRefereeView(d,m){if(!m||!d.assignments.some(a=>a.fixture_id===m.id&&a.mine!==false))return '<p class="muted">مسابقه‌ای به شما تخصیص نیافته است.</p>';const r=d.reports.find(x=>x.fixture_id===m.id&&x.mine!==false);
 return '<div class="rule-item"><h4>'+esc(opsFixtureLabel(m))+'</h4><p class="muted">نتیجه پیشنهادی تا تأیید مدیر در جدول لیگ محاسبه نمی‌شود.</p></div>'+(r?'<p class="muted">وضعیت گزارش: '+esc(({pending:'در انتظار بررسی',approved:'تأییدشده',rejected:'ردشده'})[r.status])+'</p>'+(r.decision?'<p>'+esc(r.decision)+'</p>':'')+opsCardsText(d,r):'')+(m.can_report&&(!r||r.status==='pending')?'<form class="review-decision" data-ops-form="submit_report"><input name="fixture_id" type="hidden" value="'+esc(m.id)+'"><label>گل '+esc(m.home)+'<input type="number" name="home_score" min="0" max="99" required value="'+esc(r?.home_score??'')+'"></label><label>گل '+esc(m.away)+'<input type="number" name="away_score" min="0" max="99" required value="'+esc(r?.away_score??'')+'"></label><label>گزارش ورزشی داوری<textarea name="body" maxlength="1500" rows="4">'+esc(r?.body||'')+'</textarea></label>'+opsCardsFields(d,m,r)+'<p class="muted">اطلاعات شخصی دانش‌آموزان را وارد نکنید.</p><button class="primary-action" type="submit">ارسال گزارش پیشنهادی</button></form>':'<p class="muted">ارسال یا تغییر گزارش در حال حاضر مجاز نیست.</p>')}
function opsReportsView(d){return d.reports.length?d.reports.map(r=>{const m=d.fixtures.find(x=>x.id===r.fixture_id);return '<article class="market-request"><h4>'+esc(m?opsFixtureLabel(m):'مسابقه آرشیوی')+'</h4><p>داور: '+esc(r.referee_label)+' · نتیجه پیشنهادی '+exN(r.home_score)+' – '+exN(r.away_score)+'</p><p class="news-text">'+esc(r.body)+'</p>'+opsCardsText(d,r)+'<p>'+esc(({pending:'در انتظار بررسی',approved:'تأییدشده',rejected:'ردشده'})[r.status])+'</p>'+(r.decision?'<p>'+esc(r.decision)+'</p>':'')+(r.status==='pending'&&r.can_decide!==false?'<form class="review-decision" data-ops-form="decide_report"><input name="report_id" type="hidden" value="'+esc(r.id)+'"><label>تصمیم<select name="decision"><option value="approved">تأیید و ثبت نتیجه رسمی</option><option value="rejected">رد گزارش</option></select></label><label>دلیل رسمی<textarea name="reason" minlength="5" maxlength="500" required></textarea></label><p class="muted">در صورت تأیید، نتیجه رسمی و امتیازات لیگ به‌روزرسانی می‌شوند؛ گل‌زن‌های ثبت‌نشده اضافه نمی‌شوند.</p><button type="submit" class="primary-action">ثبت تصمیم</button></form>':'')+'</article>'}).join(''):'<p class="muted">گزارشی ثبت نشده است.</p>'}
function renderOps(){
 const root=$('#opsContent');if(!root||!opsOnPage())return;const uid=opsUID();
 if(!uid){root.innerHTML='<div class="notice">برای این بخش با حساب مجاز وارد شوید.</div>';return}
 if(opsOwner!==uid||!opsData){root.innerHTML='<p class="muted">'+(opsLoading?'در حال بررسی مجوز و دریافت داده…':'اطلاعات خصوصی در دسترس نیست.')+'</p>';return}
 const d=opsData,tabs=opsTabs(d);if(!tabs.some(x=>x[0]===opsTab))opsTab=tabs[0]?.[0]||'';
 const fs=opsTab==='captain'?d.fixtures.filter(m=>[m.home,m.away].includes(d.captain_team)):opsTab==='referee'?d.fixtures.filter(m=>d.assignments.some(a=>a.fixture_id===m.id&&a.mine!==false)):d.fixtures;
 if(!fs.some(m=>m.id===opsFixture))opsFixture=fs.find(m=>m.status==='scheduled')?.id||fs[0]?.id||'';const m=fs.find(x=>x.id===opsFixture);
 root.innerHTML='<div class="stats-tabs">'+tabs.map(([id,label])=>'<button type="button" class="soft-btn '+(opsTab===id?'selected':'')+'" data-ops-tab="'+id+'">'+label+'</button>').join('')+'</div>'+(!['reports','appeals'].includes(opsTab)?'<div class="stats-selects"><label>مسابقه<select id="opsFixtureSelect">'+exOptions(fs.map(x=>[x.id,opsFixtureLabel(x)]),opsFixture)+'</select></label></div>':'')+({admin:opsAdminView,captain:opsCaptainView,referee:opsRefereeView,reports:opsReportsView,appeals:opsAppealsView}[opsTab]?.(d,m)||'');
 root.querySelectorAll('[data-ops-tab]').forEach(b=>b.onclick=()=>{opsTab=b.dataset.opsTab;renderOps()});
 const pick=$('#opsFixtureSelect');if(pick)pick.onchange=()=>{opsFixture=pick.value;renderOps()};
 root.querySelectorAll('[data-ops-form="decide_appeal"]').forEach(form=>{const check=form.elements.faultConfirmed,fields=form.querySelector('[data-ops-fault-fields]'),list=fields.querySelector('datalist');check.onchange=async()=>{fields.hidden=!check.checked;delete form.dataset.faultRevision;if(!check.checked)return;const id=form.elements.appeal_id.value,shown=d.appeals.find(x=>x.id===id);try{const [current,incidents]=await Promise.all([client.rpc('league_season2_account_view_v1',{role_arg:'admin'}),client.rpc('league_referee_fault_incidents_v1',{source_arg:'legacy',appeal_id_arg:id})]);if(!form.isConnected||!check.checked)return;if(current.error||incidents.error)throw Error('اطلاعات رسمی رخداد در دسترس نیست.');const q=(current.data?.appeals||[]).find(x=>x.id===id);if(!q||!q.updated_at||q.can_decide!==true||q.status!==shown?.status||q.body!==shown?.body)throw Error('اعتراض تغییر کرده است؛ اطلاعات را تازه کنید.');form.dataset.faultRevision=q.updated_at;list.replaceChildren(...(incidents.data||[]).map(x=>{const o=document.createElement('option');o.value=x.incidentKey;return o}));}catch(e){if(form.isConnected)$('#opsStatus').textContent=e.message;}};});
 root.querySelectorAll('[data-ops-form]').forEach(form=>form.onsubmit=e=>{e.preventDefault();const action=form.dataset.opsForm,v=Object.fromEntries(new FormData(form));if(action==='decide_appeal'){const fault=form.elements.faultConfirmed?.checked===true;delete v.faultConfirmed;delete v.faultIncident;if(fault){const incident=form.elements.faultIncident.value.trim().toLowerCase();if(v.status!=='approved'||!form.dataset.faultRevision||!(/^[a-z0-9_-]{1,60}$/.test(incident))){$('#opsStatus').textContent='پذیرش اعتراض، شناسه معتبر رخداد و بررسی نسخه لازم است.';return;}v.faultConfirmed=true;v.incidentKey=incident;v.expected_updated_at=form.dataset.faultRevision;}}if(action==='eligibility'){if(!['true','false'].includes(v.eligible))return;v.eligible=v.eligible==='true'}if(action==='lineup'){v.players=Array.from(form.querySelectorAll('[data-ops-player]')).map(row=>({id:row.dataset.opsPlayer,role:row.querySelector('[name=role]').disabled?'':row.querySelector('[name=role]').value,position:row.querySelector('[name=position]').value})).filter(x=>x.role)}if(action==='submit_report'){v.cards=Array.from(form.querySelectorAll('[data-card-player]')).map(row=>({player_id:row.dataset.cardPlayer,yellow:Number(row.querySelector('[name=card_yellow]').value),red:row.querySelector('[name=card_red]').value==='true'})).filter(c=>c.yellow||c.red);delete v.card_yellow;delete v.card_red;if(v.cards.some(c=>c.yellow===2&&c.red)){ $('#opsStatus').textContent='دو اخطار و قرمز مستقیم هم‌زمان مجاز نیست.';return}}opsAct(action,v,form)});
}
async function refreshOps(force=false){
 const uid=opsUID();if(!uid||!opsOnPage()||opsLoading||opsWorking)return false;if(!force&&opsOwner===uid&&opsData){renderOps();return true}
 const epoch=++opsEpoch;opsOwner=uid;opsData=null;opsLoading=true;renderOps();
 try{if(connectionOffline())throw Error('اینترنت قطع است.');const {data,error}=await client.rpc('league_ops_view');if(error||!opsValid(data))throw Error('دریافت اطلاعات خصوصی انجام نشد.');if(epoch!==opsEpoch||uid!==opsUID()||!opsOnPage())return false;opsData=data;$('#opsStatus').textContent='';return true}
 catch(e){if(epoch===opsEpoch&&opsOnPage())$('#opsStatus').textContent=e.message;return false}finally{if(epoch===opsEpoch){opsLoading=false;renderOps()}}
}
function openOpsPage(){const uid=opsUID();if(seasonBridge.mode==='normalized'){
 normalizedOps?.destroy();normalizedOps=null;normalizedRoster?.destroy();normalizedRoster=null;const host=$('#opsContent'),p=seasonBridge.projection,epoch=++normalizedOpsEpoch;host.replaceChildren();host.classList.add('season2-ops');if(!uid){host.textContent='برای عملیات مسابقه وارد حساب مجاز شوید.';return}const roles=[...(admin?['manager']:[]),...(marketCaptain()?['captain']:[]),...(refereeMode?['referee']:[])];if(!roles.length){host.textContent='نقش مجاز برای عملیات این فصل در دسترس نیست.';return}
 const loading=document.createElement('p');loading.textContent='در حال آماده‌سازی مرکز عملیات فصل…';host.append(loading);
 void Promise.all([loadSeasonModule('LeagueMatchOpsUI','/league-match-ops-ui.js?v=2-performance'),loadSeasonModule('LeagueMatchRosterUI','/league-match-roster-ui.js?v=1')]).then(([ui,rosterUI])=>{if(epoch!==normalizedOpsEpoch||!opsOnPage()||uid!==opsUID())return;host.replaceChildren();const operations=document.createElement('section'),rosterBox=document.createElement('section');host.append(operations,rosterBox);const teamIds=new Map(p.core.teams.map(t=>[t.name,t.id]));if(admin||refereeMode){normalizedOps=ui.mount(operations,{client,seasonId:p.id,roles:{manager:admin,referee:refereeMode},teams:p.core.teams,players:league.players.map(x=>({id:x.id,name:x.name,teamId:teamIds.get(x.team)})),onChanged:async()=>{await fetchState();renderAll();}});normalizedOps.ready.catch(()=>{})}
  const heading=document.createElement('h3');heading.textContent='صلاحیت، حضور و ترکیب';rosterBox.append(heading);const role=document.createElement('select'),match=document.createElement('select'),detail=document.createElement('div');role.setAttribute('aria-label','نقش عملیات ترکیب');match.setAttribute('aria-label','انتخاب مسابقه برای ترکیب');const labels={manager:'مدیر',captain:'کاپیتان',referee:'داور'};roles.forEach(r=>role.add(new Option(labels[r],r)));rosterBox.append(role,match,detail);
  function updateMatches(){const rows=seasonBridge.projection?.matches||[];const old=match.value;match.replaceChildren(new Option('مسابقه را انتخاب کنید',''),...rows.map(m=>new Option(m.home+' — '+m.away+' · '+m.date,m.id)));if(rows.some(m=>m.id===old))match.value=old}
  function renderRoster(){normalizedRoster?.destroy();normalizedRoster=null;detail.replaceChildren();if(!match.value)return;normalizedRoster=rosterUI.mount(detail,{client,seasonId:p.id,matchId:match.value,role:role.value,teams:p.core.teams,onChanged:async()=>{await fetchState();renderAll()}});normalizedRoster.ready.catch(()=>{})}updateMatches();role.onchange=renderRoster;match.onchange=renderRoster;$('#opsRefresh').onclick=async()=>{await fetchState();renderAll();updateMatches();await normalizedOps?.refresh().catch(()=>{});await normalizedRoster?.refresh().catch(()=>{})};
 }).catch(()=>{if(epoch===normalizedOpsEpoch&&opsOnPage())host.textContent='مرکز عملیات فصل در دسترس نیست.'});return;
 }if(seasonBridge.mode==='unavailable'){$('#opsContent').textContent='اطلاعات رسمی فصل در دسترس نیست؛ ثبت تغییر متوقف شده است.';return}if(opsOwner&&opsOwner!==uid)clearOps();$('#opsRefresh').onclick=()=>refreshOps(true);renderOps();if(uid&&!opsLoading&&!opsData)refreshOps()}

async function opsAct(action,payload,form){if(seasonBridge.mode!=='legacy')return false;if(opsWorking||opsLoading||busy||!opsOnPage())return false;const uid=opsUID();if(!uid||opsOwner!==uid||!opsData)return false;const epoch=opsEpoch,status=$('#opsStatus'),button=form?.querySelector('button[type="submit"]');opsWorking=true;busy=true;if(button)button.disabled=true;
 try{let data;if(action==='decide_appeal'&&payload.faultConfirmed===true){await connectionWrite('league','league_referee_fault_review_v1',{source_arg:'legacy',payload:{appeal_id:payload.appeal_id,expected_updated_at:payload.expected_updated_at,decision_arg:'approved',reason_arg:payload.response,faultConfirmed:true,incidentKey:payload.incidentKey}});try{const refreshed=await client.rpc('league_ops_view');if(refreshed.error||!opsValid(refreshed.data))throw Error('تازه‌سازی ناموفق');data=refreshed.data;}catch{status.textContent='تصمیم و رخداد ثبت شدند؛ برای نمایش اطلاعات جدید صفحه را تازه کنید.';return true;}}else data=await connectionWrite('league','league_ops_action',{action,payload});if(!opsValid(data))throw Error('پاسخ سرویس معتبر نیست.');if(epoch!==opsEpoch||uid!==opsUID()||!opsOnPage())return false;opsData=data;renderOps();status.textContent='عملیات در سامانه ثبت شد.';if(action==='decide_report'&&payload.decision==='approved'){try{await fetchState();renderAll()}catch{status.textContent='تصمیم ثبت شد؛ برای دریافت جدول جدید اتصال را تازه کنید.'}}return true}
 catch(e){if(epoch===opsEpoch&&opsOnPage())status.textContent=e.message||'عملیات انجام نشد.';return false}finally{busy=false;if(epoch===opsEpoch)opsWorking=false;if(button)button.disabled=false;renderConnection()}
}

/* Read-only season navigation and account-bound polls. */
let seasonEpoch=0,seasonList=null,seasonBusy=false,pollEpoch=0,pollData=null,pollBusy=false,pollCreateKey=null,pollCreateSignature='';
function seasonOnPage(){return location.hash==='#seasons'}
function pollOnPage(){return location.hash==='#polls'}
function clearSeasonCache(){seasonEpoch++;seasonList=null;seasonBusy=false;const el=$('#seasonContent');if(el)el.innerHTML=''}
function clearPollCache(){pollEpoch++;pollData=null;pollBusy=false;const el=$('#pollContent');if(el)el.innerHTML=''}
function seasonValid(d){return d&&d.current&&Array.isArray(d.archives)&&Array.isArray(d.drafts)}
function seasonArchiveHTML(d){
 if(!d||!Array.isArray(d.teams)||!Array.isArray(d.fixtures))return '<p>آرشیو در دسترس نیست.</p>';
 const teams=d.teams.slice().sort((a,b)=>Number(b.points)-Number(a.points)),matches=exOfficial(d.fixtures);
 return '<h3>'+esc(d.title)+'</h3><p class="muted">آرشیو ثابت · '+esc(marketDate(d.date))+'</p><table class="league-compact"><thead><tr><th>تیم</th><th>امتیاز</th><th>جام ثبت‌شده</th></tr></thead><tbody>'+teams.map(t=>'<tr><td>'+esc(t.name)+'</td><td>'+esc(t.points==null?'ثبت نشده':exN(t.points))+'</td><td>'+esc(t.cups==null?'ثبت نشده':exN(t.cups))+'</td></tr>').join('')+'</tbody></table><h4>نتایج رسمی ساختاریافته ('+exN(matches.length)+')</h4>'+matches.map(m=>'<div class="rule-item">'+esc(faDate(m.date))+' · '+esc(m.type)+'<p>'+esc(m.home)+' '+exN(m.homeScore)+' — '+exN(m.awayScore)+' '+esc(m.away)+'</p></div>').join('')+'<h4>افتخارات ثبت‌شده</h4>'+(Array.isArray(d.honors)&&d.honors.length?d.honors.map(h=>'<p>'+esc(h.week||'')+' · '+esc(h.team||'')+'</p>').join(''):'<p class="muted">افتخارات جداگانه ثبت نشده‌اند.</p>');
}
function renderSeasonList(){const el=$('#seasonContent');if(!el||!seasonOnPage()||!seasonValid(seasonList))return;const d=seasonList;
 el.innerHTML='<div class="rule-item"><h4>فصل جاری: '+esc(d.current.title)+'</h4><button class="soft-btn" id="seasonCurrent">جدول جاری</button></div><h4>فصل‌های بایگانی‌شده</h4>'+(d.archives.length?d.archives.map(a=>'<button class="soft-btn" data-archive-id="'+esc(a.id)+'">'+esc(a.title)+'</button>').join(''):'<p class="muted">فصل بسته‌شده‌ای ثبت نشده است.</p>')+'<div id="seasonArchiveView"></div>'+
 (admin&&!passwordSetup?'<h4>مدیریت فصل (خصوصی)</h4>'+d.drafts.map(a=>'<p>'+esc(a.title)+' · '+esc(faDate(a.start_date))+' · پیش‌نویس</p>').join('')+'<form class="review-decision" id="seasonDraft"><label>شناسه یکتا (لاتین یا عدد)<input name="id" pattern="[A-Za-z0-9_-]{1,40}" required></label><label>عنوان فصل<input name="title" minlength="2" maxlength="80" required></label><label>تاریخ شروع شمسی<input name="start" placeholder="۱۴۰۶/۰۱/۰۱" required></label><button class="primary-action">ایجاد پیش‌نویس فصل</button></form><form class="review-decision" id="seasonArchive"><p>آرشیو قابل بازنویسی نیست؛ فصل جاری و اطلاعات آن حذف نمی‌شوند. ابتدا همه مسابقات و درخواست‌های فعال را تعیین تکلیف کنید.</p><label><input type="checkbox" name="confirm" required> تأیید بایگانی نهایی فصل جاری</label><button class="primary-action">بایگانی فصل</button></form><p class="notice">شروع فصل جدید و انتقال امتیاز، بودجه و گل‌ها تا تعیین قواعد رسمی فعال نشده است.</p>':'');
 $('#seasonCurrent').onclick=()=>navigate('table');el.querySelectorAll('[data-archive-id]').forEach(b=>b.onclick=async()=>{const epoch=seasonEpoch;try{const {data,error}=await client.rpc('league_season_view',{id_arg:b.dataset.archiveId});if(error)throw Error(error.message);if(epoch===seasonEpoch&&seasonOnPage()){$('#seasonArchiveView').innerHTML=seasonArchiveHTML(data);const link=document.createElement('a');link.className='soft-btn';link.href='/statistics/?season='+encodeURIComponent(b.dataset.archiveId);link.textContent='آمار فصل بایگانی‌شده';$('#seasonArchiveView').append(link)}}catch{if(epoch===seasonEpoch&&seasonOnPage())$('#seasonStatus').textContent='دریافت آرشیو انجام نشد.'}});
 const draft=$('#seasonDraft');if(draft)draft.onsubmit=e=>{e.preventDefault();const p=Object.fromEntries(new FormData(draft)),date=jalaliToISO(p.start);if(!date){$('#seasonStatus').textContent='تاریخ شمسی معتبر وارد کنید.';return}seasonAct('draft',{id:p.id,title:p.title,start_date:date},draft)};
 const archive=$('#seasonArchive');if(archive)archive.onsubmit=e=>{e.preventDefault();seasonAct('archive',{confirm:true,expected_revision:revision},archive)};
 if(admin&&!passwordSetup&&!window.LeagueSeasonCoreUI){if(draft)draft.hidden=true;void loadSeasonModule('LeagueSeasonCoreUI','/league-season-core-ui.js?v=2-performance').then(()=>{if(seasonOnPage())renderSeasonList()}).catch(()=>{if(seasonOnPage())$('#seasonStatus').textContent='مدیریت فصل جدید در دسترس نیست.'});}if(admin&&!passwordSetup&&window.LeagueSeasonCoreUI){if(draft)draft.hidden=true;const host=document.createElement('section');host.id='seasonCoreHost';host.className='editor-item';el.append(host);window.LeagueSeasonCoreUI.mount({root:host,client,isManager:true,onChanged:async d=>{if(['active','paused','closed','archived'].includes(d.status)){await fetchState();renderAll();}}});}

}
async function loadSeasonList(){if(!client||!seasonOnPage()||seasonBusy)return false;const epoch=++seasonEpoch;seasonBusy=true;try{const {data,error}=await client.rpc('league_seasons_list');if(error||!seasonValid(data))throw Error();if(epoch!==seasonEpoch||!seasonOnPage())return false;seasonList=data;renderSeasonList();$('#seasonStatus').textContent='';return true}catch{if(epoch===seasonEpoch&&seasonOnPage())$('#seasonStatus').textContent='دریافت فهرست فصل‌ها انجام نشد.';return false}finally{if(epoch===seasonEpoch)seasonBusy=false}}
function openSeasonPage(){const b=$('#seasonRefresh');b.onclick=()=>loadSeasonList();loadSeasonList()}
async function seasonAct(action,payload,form){if(!admin||passwordSetup||busy||seasonBusy||!seasonOnPage())return;const epoch=seasonEpoch;busy=true;seasonBusy=true;const b=form.querySelector('button');b.disabled=true;try{const d=await connectionWrite('league','league_season_action',{action,payload});if(!seasonValid(d))throw Error('پاسخ معتبر دریافت نشد.');if(epoch!==seasonEpoch||!seasonOnPage())return;seasonList=d;renderSeasonList();$('#seasonStatus').textContent='ثبت انجام شد.'}catch(e){if(epoch===seasonEpoch&&seasonOnPage())$('#seasonStatus').textContent=e.message}finally{busy=false;if(epoch===seasonEpoch)seasonBusy=false;b.disabled=false;renderConnection()}}
function pollValid(d){return d&&typeof d.admin==='boolean'&&typeof d.can_vote==='boolean'&&Array.isArray(d.polls)}
function pollCard(p,canVote){
 const voted=p.my_vote!==null&&p.my_vote!==undefined,closed=p.status==='closed',open=p.status==='open',status={scheduled:'در انتظار شروع',open:'فعال',closed:'پایان‌یافته'}[p.status]||'نامشخص';
 const options=Array.isArray(p.options)?p.options:[],results=closed&&Array.isArray(p.results)&&p.results.length===options.length?p.results:null,total=results?results.reduce((a,b)=>a+Number(b||0),0):0;
 return '<article class="rule-item"><h4>'+esc(p.title)+'</h4><p class="muted">'+(p.category==='goal'?'بهترین گل':'بهترین عملکرد')+' · '+status+'</p><p>شروع: '+esc(marketDate(p.start))+' · پایان: '+esc(marketDate(p.end))+'</p>'+
 options.map((o,i)=>'<div class="poll-option"><span>'+esc(o)+(voted&&Number(p.my_vote)===i?' · رأی شما':'')+'</span>'+(results?'<b>'+exN(results[i])+' رأی'+(total?' · '+exN(Math.round(100*Number(results[i])/total))+'٪':'')+'</b>':open&&canVote&&!voted?'<button class="soft-btn" data-poll-vote="'+esc(p.id)+'" data-choice="'+i+'">انتخاب</button>':'')+'</div>').join('')+
 (closed?(results?'<p>مجموع آرا: '+exN(total)+'</p>':'<p>نتیجه در دسترس نیست.</p>'):voted?'<p>رأی شما ثبت شده است.</p>':'<p class="muted">'+(canVote?'نتایج پس از پایان رأی‌گیری نمایش داده می‌شوند.':'برای رأی دادن حساب مجاز لازم است.')+'</p>')+'</article>';
}
function pollDateTime(date,time){const d=jalaliToISO(date);if(!d||!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(time))return null;const t=new Date(d+'T'+time+':00+03:30');return Number.isFinite(t.getTime())?t.toISOString():null}
function renderPolls(){const el=$('#pollContent');if(!el||!pollOnPage()||!pollValid(pollData))return;const d=pollData;el.innerHTML=(d.polls.length?d.polls.map(p=>pollCard(p,d.can_vote&&!passwordSetup)).join(''):'<p class="muted">رأی‌گیری رسمی منتشر نشده است.</p>')+(d.admin&&admin&&!passwordSetup?'<form class="review-decision" id="pollCreate"><h4>ایجاد رأی‌گیری</h4><label>موضوع<select name="category"><option value="goal">بهترین گل هفته</option><option value="performance">بهترین عملکرد هفته</option></select></label><label>عنوان<input name="title" minlength="2" maxlength="120" required></label><label>گزینه‌های ورزشی تأییدشده (هر گزینه یک خط)<textarea name="options" required maxlength="1220"></textarea></label><label>تاریخ شروع شمسی<input name="start" required placeholder="۱۴۰۵/۰۹/۱۲"></label><label>ساعت شروع به وقت ایران<input name="start_time" type="time" required></label><label>تاریخ پایان شمسی<input name="end" required placeholder="۱۴۰۵/۰۹/۱۳"></label><label>ساعت پایان به وقت ایران<input name="end_time" type="time" required></label><label><input type="checkbox" name="approved" required> مجوز انتشار عمومی گزینه‌های ورزشی تأیید شده است.</label><button class="primary-action">انتشار رأی‌گیری</button></form>':'');
 el.querySelectorAll('[data-poll-vote]').forEach(b=>b.onclick=()=>{if(confirm('رأی نهایی ثبت شود؟ تغییر انتخاب پس از ثبت ممکن نیست.'))pollAct('vote',{poll_id:b.dataset.pollVote,choice:Number(b.dataset.choice)},b)});
 const form=$('#pollCreate');if(form)form.onsubmit=e=>{e.preventDefault();const v=Object.fromEntries(new FormData(form)),starts_at=pollDateTime(v.start,v.start_time),ends_at=pollDateTime(v.end,v.end_time),options=v.options.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);if(!starts_at||!ends_at||starts_at>=ends_at||options.length<2||options.length>12||new Set(options).size!==options.length||options.some(o=>o.length>100)){ $('#pollStatus').textContent='تاریخ یا گزینه‌ها معتبر نیستند.';return}const payload={category:v.category,title:v.title,options,starts_at,ends_at,approved_public:true},signature=JSON.stringify(payload);if(pollCreateSignature!==signature||!pollCreateKey){pollCreateSignature=signature;pollCreateKey=crypto.randomUUID()}pollAct('create',{...payload,request_key:pollCreateKey},form.querySelector('button'))};
}
async function loadPolls(){if(!client||!pollOnPage()||pollBusy)return false;const epoch=++pollEpoch;pollBusy=true;try{const {data,error}=await client.rpc('league_polls_view');if(error||!pollValid(data))throw Error();if(epoch!==pollEpoch||!pollOnPage())return false;pollData=data;renderPolls();$('#pollStatus').textContent='';return true}catch{if(epoch===pollEpoch&&pollOnPage())$('#pollStatus').textContent='دریافت رأی‌گیری انجام نشد.';return false}finally{if(epoch===pollEpoch)pollBusy=false}}
function openPollPage(){$('#pollRefresh').onclick=()=>loadPolls();loadPolls()}
async function pollAct(action,payload,b){if(!pollOnPage()||!pollData||passwordSetup||busy||pollBusy||(action==='vote'&&!pollData.can_vote)||(action==='create'&&(!admin||!pollData.admin)))return;const epoch=pollEpoch;busy=true;pollBusy=true;b.disabled=true;try{const d=await connectionWrite('league','league_polls_action',{action,payload});if(!pollValid(d))throw Error('پاسخ معتبر دریافت نشد.');if(action==='create'){pollCreateKey=null;pollCreateSignature=''}if(epoch!==pollEpoch||!pollOnPage())return;pollData=d;renderPolls();$('#pollStatus').textContent='ثبت انجام شد.'}catch(e){if(epoch===pollEpoch&&pollOnPage())$('#pollStatus').textContent=e.message}finally{busy=false;if(epoch===pollEpoch)pollBusy=false;b.disabled=false;renderConnection()}}

/* Private photo gallery. No photo is fetched until the viewer requests it. */
const galleryBucket='league-gallery-private';
let galleryEpoch=0,galleryData=null,galleryBusy=false,galleryURLs=[],galleryPending=null;
function galleryOnPage(){return location.hash==='#gallery'}
function galleryValid(d){return d&&typeof d.admin==='boolean'&&Array.isArray(d.images)}
function galleryClearURLs(){galleryURLs.forEach(u=>URL.revokeObjectURL(u));galleryURLs=[]}
function clearGallery(){galleryEpoch++;galleryClearURLs();galleryData=null;galleryBusy=false;galleryPending=null;const root=$('#galleryContent');if(root)root.innerHTML=''}
function galleryPublic(i){return i.published===true&&i.consent===true&&i.school_approved===true}
function galleryCard(i,canAdmin){
 if(!canAdmin&&!galleryPublic(i))return '';
 return '<article class="rule-item gallery-card"><h4>'+esc(i.title)+'</h4><p class="muted">'+esc(faDate(i.date))+' · فصل '+esc(exN(i.season))+(i.fixture_id?' · مسابقه ثبت‌شده':'')+'</p><p>'+esc(i.caption)+'</p><div class="gallery-preview"></div><button class="soft-btn" data-gallery-load="'+esc(i.id)+'">نمایش تصویر</button>'+(canAdmin?'<p>'+ (galleryPublic(i)?'منتشرشده':'خصوصی؛ منتشر نشده')+'</p>'+(galleryPublic(i)?'<button class="soft-btn" data-gallery-withdraw="'+esc(i.id)+'">لغو انتشار</button>':'<button class="soft-btn" data-gallery-approve="'+esc(i.id)+'">تأیید رضایت و انتشار</button>'):'')+'</article>';
}
function galleryFilter(d,season,date,fixture){return d.images.filter(i=>(d.admin&&admin&&!passwordSetup||galleryPublic(i))&&(!season||i.season===season)&&(!date||i.date===date)&&(!fixture||i.fixture_id===fixture))}
function renderGallery(){
 const root=$('#galleryContent');if(!root||!galleryOnPage()||!galleryValid(galleryData))return;galleryClearURLs();const d=galleryData,canAdmin=d.admin&&admin&&!passwordSetup;
 const images=d.images.filter(i=>canAdmin||galleryPublic(i)),seasons=[...new Set(images.map(i=>i.season))],dates=[...new Set(images.map(i=>i.date))],matches=[...new Set(images.map(i=>i.fixture_id).filter(Boolean))];
 root.innerHTML='<div class="stats-selects"><label>فصل<select id="gallerySeason">'+exOptions([['','همه فصل‌ها'],...seasons.map(x=>[x,exN(x)])],'')+'</select></label><label>تاریخ<select id="galleryDate">'+exOptions([['','همه تاریخ‌ها'],...dates.map(x=>[x,faDate(x)])],'')+'</select></label><label>مسابقه<select id="galleryMatch">'+exOptions([['','همه مسابقات'],...matches.map(x=>{const m=fixtures().find(f=>f.id===x);return [x,m?opsFixtureLabel(m):'مسابقه آرشیوی · '+x]})],'')+'</select></label></div><div class="gallery-grid" id="galleryCards"></div>'+(canAdmin?'<form id="galleryUpload" class="review-decision"><h4>ثبت تصویر خصوصی</h4><label>تصویر مسابقه (JPEG/PNG/WebP)<input type="file" name="file" accept="image/jpeg,image/png,image/webp" required></label><label>عنوان<input name="title" minlength="2" maxlength="100" required></label><label>توضیح ورزشی، بدون اطلاعات خصوصی<textarea name="caption" maxlength="500"></textarea></label><label>تاریخ شمسی<input name="date" placeholder="۱۴۰۵/۰۹/۱۲" required></label><label>شناسه فصل<input name="season" value="'+esc(league.meta.seasonId||'1405')+'" pattern="[A-Za-z0-9_-]{1,40}" required></label><label>مسابقه (اختیاری)<select name="fixture_id">'+exOptions([['','بدون مسابقه'],...fixtures().map(m=>[m.id,opsFixtureLabel(m)])],'')+'</select></label><label><input type="checkbox" name="consent" required> رضایت لازم همه افراد قابل شناسایی و در صورت نیاز سرپرستان آنان دریافت شده است.</label><label><input type="checkbox" name="school" required> مدرسه بارگذاری و انتشار این تصویر را مجاز دانسته است.</label><p class="muted">فایل ابتدا خصوصی است. تصویر برای انتشار مجدداً بررسی می‌شود؛ عکس پرونده بازیکنان در این بخش ثبت نمی‌شود.</p><button class="primary-action">ثبت خصوصی تصویر</button></form>':'');
 const filter=()=>{galleryClearURLs();const items=galleryFilter(d,$('#gallerySeason').value,$('#galleryDate').value,$('#galleryMatch').value);$('#galleryCards').innerHTML=items.map(i=>galleryCard(i,canAdmin)).join('')||'<p class="muted">تصویر مجاز برای این دسته ثبت نشده است.</p>';bindGalleryCards()};
 ['gallerySeason','galleryDate','galleryMatch'].forEach(id=>$('#'+id).onchange=filter);filter();
 const form=$('#galleryUpload');if(form)form.onsubmit=e=>{e.preventDefault();galleryUpload(form)};
}
function bindGalleryCards(){
 const root=$('#galleryCards');root.querySelectorAll('[data-gallery-load]').forEach(b=>b.onclick=async()=>{const i=galleryData?.images.find(x=>x.id===b.dataset.galleryLoad);if(!i||!galleryOnPage())return;const epoch=galleryEpoch;b.disabled=true;try{const {data,error}=await client.storage.from(galleryBucket).download(i.path);if(error||!data)throw Error();if(epoch!==galleryEpoch||!galleryOnPage()||!b.isConnected)return;const u=URL.createObjectURL(data);galleryURLs.push(u);const im=document.createElement('img');im.alt=i.title;im.src=u;im.loading='lazy';b.closest('article').querySelector('.gallery-preview').replaceChildren(im);b.hidden=true}catch{if(epoch===galleryEpoch&&galleryOnPage())$('#galleryStatus').textContent='تصویر قابل دریافت نیست.'}finally{b.disabled=false}});
 root.querySelectorAll('[data-gallery-approve]').forEach(b=>b.onclick=()=>{if(confirm('آیا رضایت لازم برای انتشار عمومی این تصویر همچنان معتبر است؟')&&confirm('آیا مدرسه انتشار عمومی همین تصویر را تأیید کرده است؟'))galleryAct('approve',{id:b.dataset.galleryApprove,consent:true,school_approved:true},b)});
 root.querySelectorAll('[data-gallery-withdraw]').forEach(b=>b.onclick=()=>{if(confirm('انتشار عمومی این تصویر لغو شود؟'))galleryAct('unpublish',{id:b.dataset.galleryWithdraw},b)});
}
async function loadGallery(){if(!client||!galleryOnPage()||galleryBusy)return false;const epoch=++galleryEpoch;galleryBusy=true;try{const {data,error}=await client.rpc('league_gallery_view');if(error||!galleryValid(data))throw Error();if(epoch!==galleryEpoch||!galleryOnPage())return false;galleryData=data;renderGallery();$('#galleryStatus').textContent='';return true}catch{if(epoch===galleryEpoch&&galleryOnPage())$('#galleryStatus').textContent='دریافت گالری انجام نشد.';return false}finally{if(epoch===galleryEpoch)galleryBusy=false}}
function openGalleryPage(){$('#galleryRefresh').onclick=()=>loadGallery();loadGallery()}
async function galleryAct(action,payload,b){if(!admin||passwordSetup||busy||galleryBusy||!galleryOnPage())return;const epoch=galleryEpoch;busy=true;galleryBusy=true;b.disabled=true;try{const d=await connectionWrite('league','league_gallery_action',{action,payload});if(!galleryValid(d))throw Error('پاسخ معتبر دریافت نشد.');if(epoch!==galleryEpoch||!galleryOnPage())return;galleryData=d;renderGallery();$('#galleryStatus').textContent='ثبت انجام شد.'}catch(e){if(epoch===galleryEpoch&&galleryOnPage())$('#galleryStatus').textContent=e.message}finally{busy=false;if(epoch===galleryEpoch)galleryBusy=false;b.disabled=false;renderConnection()}}
async function galleryJPEG(file){if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>15000000)throw Error('فایل تصویر معتبر و حداکثر ۱۵ مگابایت انتخاب کنید.');const bitmap=await createImageBitmap(file);try{const scale=Math.min(1,1800/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));const ctx=canvas.getContext('2d',{alpha:false});ctx.fillStyle='#ffffff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);const blob=await new Promise(r=>canvas.toBlob(r,'image/jpeg',.88));if(!blob||blob.size>5242880)throw Error('آماده‌سازی تصویر انجام نشد.');return blob}finally{bitmap.close()}}
async function galleryUpload(form){
 if(!admin||passwordSetup||busy||galleryBusy||!galleryOnPage())return;const v=Object.fromEntries(new FormData(form)),date=jalaliToISO(v.date),b=form.querySelector('button');if(!v.consent||!v.school||!date){$('#galleryStatus').textContent='تاریخ و دو مجوز لازم است.';return}
 const epoch=galleryEpoch;busy=true;galleryBusy=true;b.disabled=true;
 try{connectionGuard('league');const p={title:v.title,caption:v.caption,season:v.season,date,fixture_id:v.fixture_id||null,consent:true,school_approved:true};const sig=JSON.stringify({...p,fileName:v.file.name,fileSize:v.file.size,fileTime:v.file.lastModified});if(!galleryPending||galleryPending.sig!==sig){const blob=await galleryJPEG(v.file);if(epoch!==galleryEpoch||!galleryOnPage())return;const path=crypto.randomUUID()+'.jpg';galleryPending={sig,path,uploaded:false,blob}}
 if(!galleryPending.uploaded){const {error}=await client.storage.from(galleryBucket).upload(galleryPending.path,galleryPending.blob,{contentType:'image/jpeg',upsert:false,cacheControl:'0'});if(error)throw Error('بارگذاری خصوصی انجام نشد؛ وضعیت اتصال و فایل را بررسی کنید.');galleryPending.uploaded=true;galleryPending.blob=null}
 if(epoch!==galleryEpoch||!galleryOnPage())return;const d=await connectionWrite('league','league_gallery_action',{action:'register',payload:{...p,path:galleryPending.path}});if(!galleryValid(d))throw Error('ثبت تصویر تأیید نشد.');galleryPending=null;if(epoch!==galleryEpoch||!galleryOnPage())return;galleryData=d;renderGallery();$('#galleryStatus').textContent='تصویر به‌صورت خصوصی ثبت شد؛ انتشار نیازمند تأیید جداگانه است.'
 }catch(e){if(epoch===galleryEpoch&&galleryOnPage())$('#galleryStatus').textContent=e.message||'ثبت تصویر انجام نشد.'}finally{busy=false;if(epoch===galleryEpoch)galleryBusy=false;b.disabled=false;renderConnection()}
}

/* Official supplemental records and completed market transactions. */
const officialKinds={league_champion:'قهرمان لیگ',cup_champion:'قهرمان جام حذفی',top_scorer:'آقای گل فصل',best_player:'بهترین بازیکن فصل',fair_play:'جایزه بازی جوانمردانه',team_honor:'افتخار تیمی',assists:'پاس گل',appearances:'تعداد بازی'};
const officialTeamKinds=['league_champion','cup_champion','fair_play','team_honor'];
let officialSport=null,officialLoading=false,officialEpoch=0,officialOwner=null;
function officialUID(){return admin&&!passwordSetup?session?.user?.id||null:null}
function clearOfficialSport(){officialEpoch++;officialSport=null;officialOwner=null;officialLoading=false}
function officialValid(d){return d&&typeof d.current_season==='string'&&Array.isArray(d.records)&&Array.isArray(d.transfers)}
function officialRows(){return officialSport?.records||[]}
function officialCompareRows(a,b,row){const s=officialSport?.current_season;return ['assists','appearances'].map(k=>{const v=id=>officialRows().find(x=>x.season===s&&x.kind===k&&x.subject_id===id)?.amount;const av=v(a.id),bv=v(b.id);return av==null&&bv==null?'':row(officialKinds[k],av==null?'':exN(av),bv==null?'':exN(bv))}).join('')}
function officialRecordCards(){const rs=officialRows().filter(x=>!['assists','appearances'].includes(x.kind));return rs.length?'<div class="stats-record-grid">'+rs.map(r=>'<div class="stats-record stats-honor"><small>'+esc(officialKinds[r.kind]||r.kind)+' · فصل '+esc(exN(r.season))+'</small><strong>'+esc(r.name)+'</strong><b>'+esc(r.date?faDate(r.date):'تاریخ ثبت نشده')+'</b>'+(r.amount!=null?'<small>'+esc(exN(r.amount))+'</small>':'')+'</div>').join('')+'</div>':'<p class="muted">افتخارات فصل و تاریخ کسب آن‌ها هنوز ثبت نشده‌اند.</p>'}
function officialTransferTable(){const rs=officialSport?.transfers||[];return '<h4>گران‌ترین انتقال‌های تکمیل‌شده</h4>'+(rs.length?'<table class="league-compact"><thead><tr><th>بازیکن</th><th>از تیم</th><th>به تیم</th><th>مبلغ مجازی</th></tr></thead><tbody>'+rs.map(r=>'<tr><td>'+esc(r.name)+'</td><td>'+esc(r.seller)+'</td><td>'+esc(r.buyer)+'</td><td>'+esc(exN(r.price))+'</td></tr>').join('')+'</tbody></table>':'<p class="muted">انتقال تکمیل‌شده با مبلغ ساختاریافته هنوز ثبت نشده است.</p>')}
function exOfficialSportView(){
 const d=officialSport,rs=officialRows();const stats=['assists','appearances'].map(k=>{const rows=rs.filter(r=>r.kind===k&&r.season===d?.current_season&&r.amount!=null).sort((a,b)=>b.amount-a.amount);return rows.length?'<h4>'+officialKinds[k]+' · فصل جاری</h4><table class="league-compact"><tbody>'+rows.map(r=>'<tr><td>'+esc(r.name)+'</td><td>'+exN(r.amount)+'</td></tr>').join('')+'</tbody></table>':''}).join('');
 return '<p class="muted">سوابقی که مدیر به‌صورت رسمی تأیید کرده است؛ مقادیر ثبت‌نشده نمایش داده نمی‌شوند.</p><button class="soft-btn" id="officialRefresh">تازه‌سازی</button>'+officialRecordCards()+stats+officialTransferTable()+(admin&&!passwordSetup?'<form class="review-decision" id="officialRecordForm"><h4>ثبت یا اصلاح سابقه رسمی</h4><label>شناسه فصل<input name="season" value="'+esc(d?.current_season||league.meta.seasonId||'1405')+'" required></label><label>نوع رکورد<select name="kind">'+exOptions(Object.entries(officialKinds),'league_champion')+'</select></label><label>تیم یا بازیکن<select name="subject_id" id="officialSubject"></select></label><label>مقدار (برای تعداد بازی یا پاس گل الزامی)<input name="amount" type="number" min="0" max="10000"></label><label>تاریخ شمسی کسب افتخار (در صورت ثبت)<input name="date" placeholder="۱۴۰۵/۰۹/۱۲"></label><label>دلیل ثبت یا اصلاح<textarea name="reason" minlength="3" maxlength="500" required></textarea></label><label><input type="checkbox" name="confirmed" required> اطلاعات ورزشی و مجوز انتشار آن تأیید شده است.</label><button class="primary-action">ثبت رسمی</button></form>':'')+'<p class="muted" id="officialStatus" role="status"></p>';
}
function bindOfficialSport(){const b=$('#officialRefresh');if(b)b.onclick=()=>loadOfficialSport(true);const f=$('#officialRecordForm');if(!f)return;const sync=()=>{$('#officialSubject').innerHTML=exOptions((officialTeamKinds.includes(f.elements.kind.value)?league.teams.map(t=>[t.name,t.name]):league.players.map(p=>[p.id,p.name])),'')};f.elements.kind.onchange=sync;sync();f.onsubmit=async e=>{e.preventDefault();if(!admin||busy||passwordSetup)return;const v=Object.fromEntries(new FormData(f)),date=v.date?jalaliToISO(v.date):null;if(v.date&&!date){$('#officialStatus').textContent='تاریخ معتبر نیست.';return}const epoch=officialEpoch,owner=officialUID(),b=f.querySelector('button');busy=true;b.disabled=true;try{const d=await connectionWrite('league','league_sport_record',{payload:{season:v.season,kind:v.kind,subject_id:v.subject_id,amount:v.amount===''?null:Number(v.amount),date,reason:v.reason,confirmed:v.confirmed==='on'}});if(!officialValid(d))throw Error('پاسخ معتبر نیست.');if(epoch!==officialEpoch||owner!==officialUID())return;officialSport=d;renderExpansionStats();$('#officialStatus').textContent='سابقه رسمی ثبت شد.'}catch(e){if(epoch===officialEpoch&&$('#officialStatus'))$('#officialStatus').textContent=e.message}finally{busy=false;b.disabled=false;renderConnection()}}}
async function loadOfficialSport(force=false){if(!client||!online||officialLoading||connectionOffline())return false;const owner=officialUID();if(!force&&officialSport&&officialOwner===owner)return true;const epoch=++officialEpoch;officialLoading=true;officialOwner=owner;try{const {data,error}=await client.rpc('league_sport_records');if(error||!officialValid(data))throw Error();if(epoch!==officialEpoch||owner!==officialUID())return false;officialSport=data;if(location.hash==='#analytics'&&['official','honors','players','values','records'].includes(expansionTab))renderExpansionStats();return true}catch{if($('#officialStatus'))$('#officialStatus').textContent='دریافت سوابق رسمی انجام نشد.';return false}finally{if(epoch===officialEpoch)officialLoading=false}}
