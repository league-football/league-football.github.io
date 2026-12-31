/* League Next experimental shell: links existing views, never grants access or writes sporting data. */
(()=>{
"use strict";
const q=(s,r=document)=>r.querySelector(s),all=(s,r=document)=>Array.from(r.querySelectorAll(s));
const paths={
 home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
 trophy:'<path d="M8 3h8v8a4 4 0 0 1-8 0zM8 5H3v2a5 5 0 0 0 5 5m8-7h5v2a5 5 0 0 1-5 5m-4 3v5m-5 1h10"/>',
 users:'<circle cx="9" cy="8" r="3"/><path d="M2 21v-2a6 6 0 0 1 12 0v2m1-16a3 3 0 0 1 0 6m2 3a5 5 0 0 1 5 5v2"/>',
 user:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
 transfer:'<path d="M3 7h17m-5-5 5 5-5 5M21 17H4m5-5-5 5 5 5"/>',
 chart:'<path d="M3 3v18h18M8 16v-4m5 4V8m5 8V5"/>',
 news:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 8h4v4H7zm8 0h3m-3 4h3M7 16h11"/>',
 shield:'<path d="M12 2 3 6v6c0 5 9 10 9 10s9-5 9-10V6z"/><path d="m8 12 3 3 5-6"/>',
 table:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M3 14h18M9 4v16"/>',
 ball:'<circle cx="12" cy="12" r="9"/><path d="m12 7 4 3-2 5h-4l-2-5zM12 7V3m4 7 4-2m-6 7 3 4m-7-4-3 4m1-9L4 8"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m5 4h2m4 0h2m-8 3h2"/>',
 file:'<path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6"/>',
 wallet:'<rect x="3" y="5" width="18" height="15" rx="2"/><path d="M3 8V6l13-3m5 8h-6a2 2 0 0 0 0 5h6"/>',
 tag:'<path d="m3 3 8 0 10 10-8 8L3 11z"/><circle cx="7.5" cy="7.5" r="1"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
 history:'<path d="M3 12a9 9 0 1 1 3 7M3 4v8h8m1-5v5l4 2"/>',
 image:'<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="2"/><path d="m3 17 6-5 4 4 4-5 4 4"/>',
 poll:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="m7 8 2 2 3-4m1 3h4m-9 5h9m-9 3h9"/>',
 bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 13h4"/>',
 settings:'<circle cx="12" cy="12" r="3"/><path d="m9 3-1 3-3 1-2 4 2 2v3l3 2 1 3h6l1-3 3-2v-3l2-2-2-4-3-1-1-3z"/>',
 help:'<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 4 3c-1 1-1 2-1 3m0 3h.01"/>',
 menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
 chevron:'<path d="m15 6-6 6 6 6"/>',
 arrow:'<path d="M20 12H4m6-6-6 6 6 6"/>',
 search:'<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>',
 flag:'<path d="M5 22V3m0 1h14l-3 5 3 5H5"/>',
 sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',
 moon:'<path d="M20 15a9 9 0 0 1-11-11 9 9 0 1 0 11 11z"/>',
 check:'<path d="m5 12 4 4L19 6"/>',
 alert:'<circle cx="12" cy="12" r="9"/><path d="M12 7v6m0 4h.01"/>'
};
const icon=(name)=>'<svg class="ln-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">'+(paths[name]||paths.file)+'</svg>';
const hubs=[
 {id:"competitionCenter",title:"مرکز مسابقات",icon:"trophy",desc:"برنامه، نتایج، جدول و مسیر رقابت قهرمانی در یک مرکز.",tone:"info",metrics:["teams","played","scheduled"],cards:[
 ["جدول رسمی لیگ","table","table","جدول زنده، امتیازها و رتبه تیم‌ها","teams"],
 ["برنامه مسابقات","matches","calendar","برنامه هفته و زمان مسابقات","scheduled"],
 ["نتایج مسابقات","matches/results","ball","فقط بازی‌های پایان‌یافته یا لغوشده","results"],
 ["جام حذفی","analytics/cup","trophy","مسیر جام، نتایج و مراحل رسمی"],
 ["قرعه‌کشی","draw","calendar","برنامه قرعه و مسابقات"],
 ["آمار رودررو","analytics/h2h","transfer","مقایسه نتایج تیم‌ها"],
 ["آرشیو مسابقات","matches/archive","history","مسابقات گذشته و گزارش‌ها"]
 ]},
 {id:"squadCenter",title:"مرکز تیم‌ها و بازیکنان",icon:"users",desc:"تیم‌ها، پرونده‌های ورزشی و وضعیت اعضای لیگ.",tone:"info",metrics:["teams","players"],cards:[
 ["تیم‌ها","teams","shield","پرونده و آمار تیم‌ها","teams"],
 ["بازیکنان فعال","players","users","کارت بازیکنان و دسترسی مستقیم به پرونده کامل","players"],
 ["کاپیتان‌ها","dashboard/captains","flag","کاپیتان‌های رسمی تیم‌ها"],
 ["آرشیو بازیکنان سابق","players/archive","history","سوابق بازیکنان سابق"]
 ]},
 {id:"transferCenter",title:"مرکز نقل‌وانتقالات",icon:"transfer",desc:"معاملات، قراردادها و بودجه مجازی؛ مطابق قوانین و دسترسی‌های فعلی.",tone:"info",metrics:["teams","listings","loans"],cards:[
 ["قراردادها","contracts","file","قراردادهای ورزشی ثبت‌شده"],
 ["مرکز معاملات","market","transfer","استعلام، خرید و فروش و پیگیری مجاز"],
 ["وضعیت نقل‌وانتقالات","transfers","users","لیست فروش، قرضی‌های فعال، بازیکنان آزاد و محرومان در یک صفحه"],
 ["بودجه تیم‌ها","table/budgets","wallet","بودجه رسمی و قوانین ریست"],
 ["تاریخچه نقل‌وانتقالات","transfers/history","history","جابه‌جایی‌ها و سوابق ثبت‌شده"]
 ]},
 {id:"statisticsCenter",title:"مرکز آمار و رکوردها",icon:"chart",desc:"آمار مستند ورزشی، رکوردها و تاریخچه فصل‌ها.",tone:"gold",metrics:["played","goals"],cards:[
 ["جدول آقای گلی","table/scorers","ball","رتبه‌بندی گل‌زنان ثبت‌شده"],
 ["رکوردهای لیگ","analytics/records","trophy","رکوردها و داده‌های رسمی"],
 ["آمار تیم‌ها","analytics/h2h","chart","آمار رودررو و مقایسه تیم‌ها"],
 ["آمار بازیکنان","analytics/players","users","مقایسه و آمار بازیکنان"],
 ["تاریخچه رتبه‌بندی","table/ranks","history","تاریخچه رتبه تیم‌ها"],
 ["آرشیو فصل‌ها","seasons","calendar","فصل‌های مستقل"],
 ["تالار افتخارات","analytics/honors","trophy","افتخارات ثبت‌شده"],
 ["گزارش‌ها و ارزش مجازی","analytics","chart","گزارش‌های آماری، سوابق رسمی و ارزش مجازی"]
 ]},
 {id:"mediaCenter",title:"مرکز رسانه لیگ",icon:"news",desc:"خبرها، اعلان‌های رسمی، رسانه و نظر اعضای لیگ.",tone:"info",metrics:["news"],cards:[
 ["اخبار و گزارش‌ها","news","news","آخرین اخبار منتشرشده","news"],
 ["اطلاعیه‌ها","notices","bell","اطلاعیه‌های رسمی لیگ"],
 ["گالری رسمی","gallery","image","تصاویر دارای مجوز انتشار"],
 ["رأی‌گیری کاربران","polls","poll","رأی‌گیری‌های عمومی"]
 ]},
 {id:"officialCenter",title:"مرکز رسمی لیگ",icon:"shield",desc:"مرجع قوانین، مسئولیت‌ها، تاریخچه و پشتیبانی رسمی.",tone:"info",metrics:[],cards:[
 ["قوانین مسابقات","rules/games","file","قوانین بازی و داوری"],
 ["قوانین نقل‌وانتقالات","rules/transfers","file","قوانین مصوب نقل‌وانتقالات"],
 ["تاریخچه لیگ","/archive-1405/","history","آرشیو تاریخی مستقل لیگ"],
 ["پشتیبانی و ارتباطات","support","help","مسئولان رسمی، شرح وظایف، راه‌های ارتباطی و کانال‌های اطلاع‌رسانی"],
 ["درخواست بررسی","review","file","ثبت و پیگیری طبق دسترسی حساب"]
 ]},
 {id:"accountCenter",title:"حساب کاربری",icon:"user",desc:"دسترسی به حساب اختصاصی، اعلان‌ها و تنظیمات دستگاه.",tone:"info",metrics:[],cards:[
 ["پنل اختصاصی بازیکنان","/account/?v=pin-theme-4","user","ورود، پرونده شخصی، اطلاعات حساب و درخواست‌های رسمی"],
 ["اعلان‌های شخصی","notices","bell","تنظیم اعلان تیم محبوب و اعلان‌های رسمی"],
 ["تنظیمات و نصب برنامه","settings","settings","حالت نمایش و نصب سایت"]
 ]}
];
const hubOf={table:"competitionCenter",matches:"competitionCenter",draw:"competitionCenter",teams:"squadCenter",team:"squadCenter",players:"squadCenter",profile:"squadCenter",contracts:"transferCenter",contract:"transferCenter",market:"transferCenter",transfers:"transferCenter",analytics:"statisticsCenter",seasons:"statisticsCenter",news:"mediaCenter",notices:"mediaCenter",polls:"mediaCenter",gallery:"mediaCenter",rules:"officialCenter",support:"officialCenter",review:"officialCenter",settings:"accountCenter"};
const detailRoute={
 "matches/results":["#lnResultsView","نتایج مسابقات"],
 "matches/archive":["#lnArchiveView","آرشیو مسابقات"],
 "dashboard/captains":["#captainsList","کاپیتان‌ها"],
 "players/archive":["#removedPlayers","بازیکنان سابق"],
 "transfers/loans":["#lnLoansView","وضعیت نقل‌وانتقالات"],
 "transfers/history":["#lnTransferHistoryView","تاریخچه نقل‌وانتقالات"],
 "table/budgets":["#budgetSummary","بودجه تیم‌ها"],
 "table/scorers":["#scorerTable","جدول آقای گلی"],
 "table/ranks":["#rankHistoryPanel","تاریخچه رتبه‌بندی"],
 "rules/games":["#gameRules","قوانین مسابقات"],
 "rules/transfers":["#transferRules","قوانین نقل‌وانتقالات"]
};
const metricNames={teams:"تیم‌های فعال",players:"بازیکنان فعال",played:"بازی‌های برگزارشده",scheduled:"مسابقات برنامه‌ریزی‌شده",goals:"گل‌های ثبت‌شده",listings:"موارد فروش قابل مشاهده",loans:"قرضی‌های فعال",news:"خبرهای منتشرشده"};
const href=r=>r.startsWith("/")?r:"#"+r;
const fa=v=>String(v).replace(/\d/g,d=>"۰۱۲۳۴۵۶۷۸۹"[d]);
let pageMap=null,lastReceived=null,lastChanged=null,toastTimer=null,initial=true,observer=null,noticeSignature=null,latestRoute="";
const values={};
function safeCount(v){return Number.isSafeInteger(v)&&v>=0?v:null}
function navButton(id,title,i,extra=""){return '<button type="button" class="soft-btn" data-page="'+id+'">'+icon(i)+'<span>'+title+'</span>'+extra+'</button>'}
function linkCard(c){const [title,route,i,desc,count]=c;return '<a class="ln-card" href="'+href(route)+'" data-ln-destination="'+route+'"><div class="ln-card-head"><span class="ln-card-icon">'+icon(i)+'</span>'+(count?'<span class="ln-card-count" data-ln-count="'+count+'"></span>':'')+'</div><h3>'+title+'</h3><p>'+desc+'</p><div class="ln-card-foot"><span>مشاهده</span>'+icon("arrow")+'</div></a>'}
function createHub(h){
 const el=document.createElement("section");el.className="page ln-hub";el.id=h.id+"Page";el.setAttribute("aria-label",h.title);
 if(h.tone==="gold")el.classList.add("ln-hub-gold");
 el.innerHTML='<header class="ln-hub-head"><span class="ln-hub-emblem">'+icon(h.icon)+'</span><div><small data-current-season-label>TFK · فصل ثبت‌شده</small><h2>'+h.title+'</h2><p>'+h.desc+'</p></div></header>'+
 (h.metrics.length?'<div class="ln-hub-summary" aria-label="خلاصه وضعیت">'+h.metrics.map(k=>'<div class="ln-metric"><strong data-ln-metric="'+k+'">—</strong><small>'+metricNames[k]+'</small></div>').join("")+'</div>':'')+
 '<div class="ln-hub-section-title"><h3>بخش‌های مرکز</h3></div><div class="ln-hub-grid">'+h.cards.map(linkCard).join("")+'</div>';
 q(".shell").append(el);pageMap[h.id]={label:h.title,el:el.id};
}
function init(pages){
 if(pageMap)return;pageMap=pages;
 hubs.forEach(createHub);
 const nav=q("#desktopNav"),more=q("#moreMenu");
 const common=hubs.map(h=>navButton(h.id,h.title,h.icon,h.id==="transferCenter"?'<span class="market-unread" hidden></span>':"")).join("");
 nav.innerHTML=navButton("dashboard","داشبورد","home")+'<div class="ln-nav-heading">دسترسی سریع</div>'+navButton("table","جدول لیگ","table")+navButton("matches","بازی‌ها","ball")+navButton("players","بازیکنان","users")+'<div class="ln-nav-heading">مراکز لیگ</div>'+common+'<div class="ln-nav-heading">مدیریت</div>'+navButton("admin","پنل مدیریت","settings");
 more.innerHTML=common+navButton("admin","پنل مدیریت","settings");
 const assistantNav='<a class="soft-btn" data-assistant-nav href="/assistant/" hidden style="display:none;text-align:center">🤖 دستیار لیگ</a>';
 nav.insertAdjacentHTML("beforeend",assistantNav);more.insertAdjacentHTML("afterbegin",assistantNav);
 const officialGrid=q("#officialCenterPage .ln-hub-grid");
 if(officialGrid)officialGrid.insertAdjacentHTML("afterbegin",linkCard(["دستیار لیگ","/assistant/","help","صفحه اختصاصی گفت‌وگو با دستیار هوشمند لیگ"]).replace('<a class="ln-card"','<a class="ln-card" data-assistant-nav hidden style="display:none"'));
 const mobile=q("#mobileNav"),map={dashboard:["home","خانه"],table:["table","جدول لیگ"],matches:["ball","بازی‌ها"],players:["users","بازیکنان"]};
 for(const b of all("[data-page]",mobile)){const m=map[b.dataset.page];if(m)b.innerHTML=icon(m[0])+"<span>"+m[1]+"</span>"}
 q("#moreBtn").innerHTML=icon("menu")+"<span>بیشتر</span>";
 const crumb=q(".crumb");crumb.classList.add("ln-crumb");crumb.innerHTML='<a href="#dashboard">خانه</a>'+icon("chevron")+'<b id="crumb">داشبورد</b>';crumb.insertAdjacentHTML("afterend",'<h1 id="lnPageTitle">داشبورد</h1>');
 q(".top-actions").insertAdjacentHTML("afterbegin",'<button class="soft-btn" type="button" data-page="accountCenter" aria-label="حساب کاربری">'+icon("user")+'</button>');
 const shortcut=q("#appSettingsShortcut");if(shortcut)shortcut.innerHTML=icon("settings");
 const dash=q("#dashboardPage");
 const quick=document.createElement("div");quick.className="ln-quick";quick.innerHTML=[["table","table","جدول لیگ"],["matches","ball","مسابقات"],["players","users","بازیکنان"],["transferCenter","transfer","نقل‌وانتقالات"]].map(([r,i,t])=>'<a href="#'+r+'">'+icon(i)+'<span>'+t+'</span></a>').join("");
 dash.prepend(quick);
 const hero=q("#dashboardHero");if(hero)hero.insertAdjacentHTML("afterend",'<section class="card glass" id="lnDashboardNotices"><div class="section-title"><h3>اطلاعیه‌های مهم</h3><div class="row"><button type="button" class="soft-btn" id="lnNoticeRefresh">تازه‌سازی</button> <a class="soft-btn" href="#notices">مشاهده همه</a></div></div><p id="lnNoticeStatus" class="muted" role="status"></p><div id="lnNoticeSummary"><p class="muted">در انتظار دریافت اطلاعیه‌ها…</p></div></section>');
 const noticeCard=q("#lnDashboardNotices"),heroMain=q("#dashboardHeroMain"),weeklyCard=q("#dashboardWeeklyCard"),infoGrid=q("#dashboardInfoGrid"),season=q("#dashboardSeasonCard"),bottom=q("#dashboardBottomGrid"),notes=q("#dashboardNotesCard"),kickoff=q("#nextKickoffPanel");
 const refreshButton=q("#lnNoticeRefresh");if(refreshButton)refreshButton.onclick=()=>{void refreshNotices();void refreshSiteReleases(true)};attachSiteReleases();
 if(hero&&noticeCard&&heroMain&&weeklyCard&&infoGrid&&season&&bottom&&notes&&kickoff&&window.matchMedia){
  const wide=window.matchMedia("(min-width:1101px)"),phone=window.matchMedia("(max-width:767px)"),noticePage=q("#noticesPage"),favorite=q("#favoriteTeamPanel");
  const layout=()=>{
   if(wide.matches){if(notes.parentElement!==bottom)bottom.append(notes);if(weeklyCard.parentElement!==heroMain)heroMain.append(weeklyCard);if(season.parentElement!==dash)kickoff.after(season);if(noticeCard.parentElement!==notes)notes.append(noticeCard);}
   else if(phone.matches){if(weeklyCard.parentElement!==dash)kickoff.after(weeklyCard);if(season.parentElement!==dash)weeklyCard.after(season);if(noticeCard.parentElement!==dash)hero.after(noticeCard);if(notes.parentElement!==noticePage){notes.querySelector("h3").textContent="یادآوری‌های لیگ";noticePage.append(notes)}}
   else{if(notes.parentElement!==bottom)bottom.append(notes);if(weeklyCard.parentElement!==infoGrid)infoGrid.prepend(weeklyCard);if(season.parentElement!==bottom)bottom.prepend(season);if(noticeCard.parentElement!==dash)hero.after(noticeCard);}
   if(!phone.matches)notes.querySelector("h3").textContent="اطلاعیه‌های مهم";
   infoGrid.classList.toggle("ln-weekly-relocated",wide.matches);dash.classList.toggle("ln-wide-dashboard",wide.matches);dash.classList.toggle("ln-phone-dashboard",phone.matches);
  };
  layout();for(const m of [wide,phone])if(m.addEventListener)m.addEventListener("change",layout);else m.addListener?.(layout);

 }
 const standing=q("#tablePage .section-title");if(standing)standing.insertAdjacentHTML("afterend",'<p class="ln-data-stamp" id="lnTableStamp" aria-live="polite"></p><p class="ln-scroll-hint">برای دیدن همه ستون‌ها، جدول را افقی پیمایش کنید.</p>');
 const loading=document.createElement("section");loading.id="lnInitialLoading";loading.className="ln-loading";loading.setAttribute("role","status");loading.innerHTML='<p>در حال دریافت اطلاعات رسمی لیگ…</p><div class="ln-skeleton-row" aria-hidden="true"><span></span><span></span><span></span></div><div class="ln-skeleton-table" aria-hidden="true"><span class="ln-skeleton-line"></span><span class="ln-skeleton-line"></span><span class="ln-skeleton-line"></span></div>';
 q("#connectionBanner").after(loading);document.documentElement.dataset.lnLoading="initial";
 // Close mobile menu with Escape or outside click. Existing navigation keeps its original handlers.
 document.addEventListener("keydown",e=>{if(e.key==="Escape"&&more.classList.contains("open")){more.classList.remove("open");q("#moreBtn").setAttribute("aria-expanded","false");q("#moreBtn").focus()}});
 document.addEventListener("click",e=>{if(!e.target.closest("#moreMenu,#moreBtn")&&more.classList.contains("open")){more.classList.remove("open");q("#moreBtn").setAttribute("aria-expanded","false")}});
 window.addEventListener('league-call-news-rendered',refreshNewsMetric);
 observeStatus();decorate(document);
}
function prepare(key,id){
 // Reuse the current tab rendering functions; only whitelisted UI routes are accepted.
 if(key==="analytics"&&["h2h","cup","records","archive","players","values","honors","reports","official"].includes(id))expansionTab=id;
 if(key==="market"&&id==="list")marketTab="list";
}
let playerObserver=null;
function animatePlayers(){
 if(playerObserver){playerObserver.disconnect();playerObserver=null}
 if(!q("#playersPage.active")||q("#lnPlayerDirectory").hidden||(window.LeagueMotion? !window.LeagueMotion.getEnabled():matchMedia("(prefers-reduced-motion: reduce)").matches))return;
 const cards=all("#playersGrid .ln-player-card");
 if(!("IntersectionObserver" in window)){cards.slice(0,6).forEach(n=>n.classList.add("ln-card-enter"));return}
 playerObserver=new IntersectionObserver(entries=>{
   let batch=0;for(const e of entries){if(!e.isIntersecting)continue;playerObserver?.unobserve(e.target);if(batch++<6){e.target.classList.remove("ln-card-enter");e.target.classList.add("ln-card-enter");e.target.addEventListener("animationend",()=>e.target.classList.remove("ln-card-enter"),{once:true})}}
 },{threshold:.12});
 cards.forEach(n=>playerObserver.observe(n));
}
function applySectionViews(key,id){
 const hide=(selector,on)=>{const n=q(selector);if(n)n.hidden=on};
 if(key==="matches"){
  const result=id==="results",archive=id==="archive";
  hide("#lnScheduleView",result||archive);hide("#lnResultsView",!result);hide("#lnArchiveView",!archive);hide("#lnHistoryView",!archive);
  for(const a of all("#matchesPage .ln-view-tabs a")){const selected=a.getAttribute("href")==="#matches"+(result?"/results":archive?"/archive":"");a.classList.toggle("selected",selected);if(selected)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current")}
 }
 if(key==="players"){
  const archive=id==="archive",directory=!archive;
  hide("#lnPlayerDirectory",!directory);hide("#lnPlayerScorers",!directory);hide("#lnPlayerOther",directory);hide("#lnPlayerArchive",!archive);hide("#lnPlayerStatus",true);
  q("#lnPlayerHeading").textContent="بازیکنان فعال";
  q("#lnPlayerDescription").textContent="برای مشاهده پرونده کامل، روی کارت بازیکن بزنید."
  if(directory)animatePlayers();
 }
 if(key==="transfers"){
  const history=id==="history";
  for(const el of ["#lnSaleView","#lnLoansView","#lnFreeView","#lnStatusView"])hide(el,history);
  hide("#lnTransferHistoryView",!history);
 }
}
function afterRoute(key,id){
 latestRoute=key+(id?"/"+id:"");
 applySectionViews(key,id);
 if(key!=="players"&&playerObserver){playerObserver.disconnect();playerObserver=null}
 const center=hubOf[key]||null;const detail=detailRoute[latestRoute];
 const directTitle=detail?.[1]||(key==="matches"?"برنامه مسابقات":key==="transfers"?"وضعیت نقل‌وانتقالات":key==="players"?"بازیکنان فعال":null)||(key==="analytics"?({"h2h":"آمار رودررو","cup":"جام حذفی","records":"رکوردها","archive":"روند تاریخی","players":"آمار بازیکنان","honors":"تالار افتخارات"}[id]):null)||(key==="contracts"&&id==="free"?"بررسی وضعیت بازیکنان آزاد":pageMap[key]?.label)||"داشبورد";
 const parent=key==="analytics"&&["h2h","cup"].includes(id)?"competitionCenter":key==="table"&&["scorers","ranks"].includes(id)?"statisticsCenter":key==="table"&&id==="budgets"?"transferCenter":key==="dashboard"&&id==="captains"?"squadCenter":center;
 const chain=[["dashboard","خانه"]];if(parent)chain.push([parent,pageMap[parent]?.label]);if(key==="profile")chain.push(["players","بازیکنان فعال"]);if(key==="team")chain.push(["teams","تیم‌ها"]);if(key==="contract")chain.push(["contracts","قراردادها"]);
 const crumb=q(".crumb");if(crumb){crumb.replaceChildren();if(key!=="dashboard"||id){for(const [r,t] of chain){if(!t)continue;const a=document.createElement("a");a.href="#"+r;a.textContent=t;crumb.append(a);crumb.insertAdjacentHTML("beforeend",icon("chevron"))}}const current=document.createElement("b");current.id="crumb";current.textContent=directTitle;current.setAttribute("aria-current","page");crumb.append(current)}
 q("#lnPageTitle").textContent=directTitle;document.title=directTitle+" | The Final Kick | آخرین ضربه";
 for(const n of all("#desktopNav [data-page],#moreMenu [data-page]")){const selected=n.dataset.page===key||n.dataset.page===parent;n.classList.toggle("active",selected);if(selected)n.setAttribute("aria-current",n.dataset.page===key?"page":"true");else n.removeAttribute("aria-current")}
 const quick=["dashboard","table","matches","players"];q("#moreBtn").classList.toggle("active",!quick.includes(key));
 for(const n of all("#mobileNav [data-page]")){if(n.classList.contains("active"))n.setAttribute("aria-current","page");else n.removeAttribute("aria-current")}
 if(detail){const route=latestRoute;requestAnimationFrame(()=>{if(route!==latestRoute)return;const el=q(detail[0]);if(el){for(let p=el.parentElement;p&&p!==document.body;p=p.parentElement)if(p.tagName==="DETAILS")p.open=true;el.scrollIntoView({block:"start",behavior:"instant"})}})}
 updateNotices();decorate(q(".page.active")||document);
}
function refresh(){
 if(typeof state==="undefined"||!state||!league)return;initial=false;delete document.documentElement.dataset.lnLoading;const loading=q("#lnInitialLoading");if(loading)loading.hidden=true;
 const rows=fixtures(),played=rows.filter(validPlayed),planned=rows.filter(m=>m.status==="scheduled");
 Object.assign(values,{teams:safeCount(league.meta?.activeTeamsCount),players:safeCount(league.meta?.currentPlayersCount),played:played.length,results:rows.filter(m=>validPlayed(m)||m.status==="cancelled").length,scheduled:rows.filter(m=>!validPlayed(m)&&m.status!=="cancelled").length,goals:played.reduce((n,m)=>n+Number(m.homeScore)+Number(m.awayScore),0),loans:Array.isArray(league.loans)?league.loans.filter(l=>!transferLoanArchived(l,todayISO())).length:null,listings:marketAvailable?marketSaleEntries().length:null,news:newsCount()});
 updateMetrics();stamp();updateNotices();decorate(q(".page.active")||document);
}
// Count the same rendered articles as the news page, including approved
// static announcements and the asynchronously received call feed.
function newsCount(){if(!q('#newsList')||!q('#callsNews'))return null;return all('#newsList > article[data-news-key],#callsNews > article[data-news-key]').filter(a=>!a.hidden).length}
function refreshNewsMetric(){if(typeof state==='undefined'||!state)return;values.news=newsCount();updateMetrics()}
function updateMetrics(){
 for(const n of all("[data-ln-count],[data-ln-metric]")){const k=n.dataset.lnCount||n.dataset.lnMetric,v=values[k];const label=v==null?(n.hasAttribute("data-ln-metric")?"در دسترس نیست":""):fa(v)+(n.hasAttribute("data-ln-count")?" مورد":"");if(n.textContent!==label)n.textContent=label}
}
function marketRefresh(){if(typeof league==="undefined"||!league)return;values.listings=marketAvailable?marketSaleEntries().length:null;updateMetrics()}
function received(data){
 lastReceived=new Date();const raw=data?.updated_at??data?.updatedAt;const t=typeof raw==="string"?new Date(raw):null;lastChanged=t&&Number.isFinite(t.getTime())?t:null;stamp();
}
function stamp(){const n=q("#lnTableStamp");if(!n)return;const time=lastChanged||lastReceived;if(!time){n.textContent="زمان آخرین تغییر رسمی از سرور اعلام نشده است.";return}n.textContent=(lastChanged?"آخرین تغییر اعلام‌شده سرور: ":"آخرین دریافت موفق جدول: ")+time.toLocaleString("fa-IR",{calendar:"persian",timeZone:"Asia/Tehran",hour:"2-digit",minute:"2-digit",year:"numeric",month:"2-digit",day:"2-digit"})}
function connection(hasData,info,checking){
 const n=q("#lnInitialLoading");if(!n)return;
 if(hasData){initial=false;delete document.documentElement.dataset.lnLoading;n.hidden=true}
 else{document.documentElement.dataset.lnLoading="initial";n.hidden=!!info&&!checking;if(info&&!checking){delete document.documentElement.dataset.lnLoading;for(const p of all(".page.active"))p.classList.remove("active")}}
}
/* Public deployment feed. Only successful main-branch Pages runs are displayed. */
const releaseSeed=[{"id":48063620695,"sha":"03e3dd5bd5a884e2a93a440c6d21697c32ccb59e","date":"2026-12-08T12:50:12Z","title":"بازطراحی خانه لپ‌تاپ و ترتیب جدول لیگ؛ نمایش بودجه تیم‌ها"},{"id":48057912621,"sha":"2b00f81541cb90a1475758ce91d32b439e9c6196","date":"2026-12-08T12:17:03Z","title":"اصلاح آیکون برنامه نصب‌شده در Chrome"},{"id":48056365132,"sha":"f93d2dfb8104c6f5f556c8cc435cbefcbbf8eba9","date":"2026-12-08T12:07:45Z","title":"اصلاح آیکون اختصاصی مک"},{"id":48055913743,"sha":"65c6aca343335678299657781241ffe1cb1fe5bf","date":"2026-12-08T12:05:07Z","title":"انتقال برنامه و نتایج هفته به بالای داشبورد"},{"id":48054229022,"sha":"736f40773cdb768c3ae1783529d120720b1d09cd","date":"2026-12-08T11:54:44Z","title":"بزرگ‌تر شدن لوگوی سایت و آیکون برنامه"},{"id":48049833020,"sha":"7ada0dfac1b9ae60d014318d10597358f8695491","date":"2026-12-08T11:27:30Z","title":"برداشتن میان‌بر دستیار از داشبورد"},{"id":48047394761,"sha":"6ed17f7cb92d758269232b4d45cfa893fbb7d306","date":"2026-12-08T11:12:56Z","title":"ذخیره تنظیمات دستیار و اصلاح حالت روشن و خودکار"},{"id":48044995890,"sha":"8f7616257e3614abbde216ab74be598a449fe498","date":"2026-12-08T10:58:45Z","title":"تغییر نام هوش مصنوعی به دستیار لیگ"},{"id":48044667793,"sha":"82061679eac704f68305147cca4573926a224687","date":"2026-12-08T10:56:27Z","title":"اصلاح پاسخ نتایج هفتگی دستیار"},{"id":48044071154,"sha":"d84c11086b0045159256df8c2028863b719daa23","date":"2026-12-08T10:52:55Z","title":"افزودن دستیار به مرکز رسمی لیگ"},{"id":48043717886,"sha":"259f4c1f0a9be1ba7316af161c429764b0ecd793","date":"2026-12-08T10:50:42Z","title":"اصلاح نمایش ورودی دستیار در منوها"},{"id":48043035681,"sha":"e39876441affa42db83b37ce7b376fa35ff853c4","date":"2026-12-08T10:46:37Z","title":"دسترسی دستیار برای همه حساب‌های تأییدشده"},{"id":48040789411,"sha":"4edced1ca4127275214d4325b0767be3c27aa42d","date":"2026-12-08T10:33:29Z","title":"انتشار نسخه اول دستیار لیگ"},{"id":48030287841,"sha":"367f85fdb69d2089f17ac0453d6ea306f99c11ee","date":"2026-12-08T09:32:09Z","title":"نسخه جدید سایت لیگ منتشر شد"},{"id":48025396848,"sha":"1afe13f19a4646c07dc64b83411a37767181e327","date":"2026-12-08T09:03:29Z","title":"نسخه جدید سایت لیگ منتشر شد"},{"id":48023706868,"sha":"44eea25f51e9392e2cc5b98c23b434b2e48b2215","date":"2026-12-08T08:52:58Z","title":"نسخه جدید سایت لیگ منتشر شد"},{"id":48002019383,"sha":"b74af1c1f48ef85cb177a21d0f39fa0567fd1994","date":"2026-12-08T06:25:30Z","title":"نسخه جدید سایت لیگ منتشر شد"},{"id":47895027160,"sha":"d6f342f595510f3fbe8c25640b0cb96b04275968","date":"2026-12-07T18:49:27Z","title":"نسخه جدید سایت لیگ منتشر شد"},{"id":47800455255,"sha":"9db0f98714b77d2981ec30aa9a6e0890161e8897","date":"2026-12-07T10:28:52Z","title":"نسخه جدید سایت لیگ منتشر شد"},{"id":47799251922,"sha":"0bf2b999866bd21a2f579cafc492c68542d07546","date":"2026-12-07T10:21:45Z","title":"نسخه جدید سایت لیگ منتشر شد"}];
const releaseTitles=new Map(releaseSeed.map(r=>[r.sha,r.title]));
const releaseEndpoint="https://api.github.com/repos/league-football/league-football.github.io/actions/runs?branch=main&event=dynamic&status=success&per_page=50";
const releaseCacheKey="tfk-public-pages-release-history-v1";
let siteReleases=readCachedSiteReleases(),releaseBusy=false,releaseChecked=0,releaseError=false,releaseSignature="",releaseLimit=5;
function readCachedSiteReleases(){
 try{const rows=JSON.parse(localStorage.getItem(releaseCacheKey)||"[]");return verifiedSiteReleases(Array.isArray(rows)?rows:[])}catch{return releaseSeed.slice()}
}
function cacheConfirmedSiteReleases(rows){
 try{localStorage.setItem(releaseCacheKey,JSON.stringify(rows.map(r=>({id:r.id,head_sha:r.sha,updated_at:r.date,path:"dynamic/pages/pages-build-deployment",head_branch:"main",status:"completed",conclusion:"success"}))))}catch{/* storage can be disabled; keep current in-memory history */}
}
function verifiedSiteReleases(rows,fallback=releaseSeed){
 const bySha=new Map(fallback.map(r=>[r.sha,r]));
 for(const r of rows||[]){
  if(!r||r.path!=="dynamic/pages/pages-build-deployment"||r.head_branch!=="main"||r.status!=="completed"||r.conclusion!=="success"||!Number.isSafeInteger(r.id)||r.id<=0||!/^([a-f0-9]{40})$/.test(r.head_sha||"")||!Number.isFinite(Date.parse(r.updated_at)))continue;
  const item={id:r.id,sha:r.head_sha,date:r.updated_at,title:releaseTitles.get(r.head_sha)||"نسخه جدید سایت لیگ منتشر شد"};
  const old=bySha.get(item.sha);if(!old||Date.parse(item.date)>Date.parse(old.date))bySha.set(item.sha,item);
 }
 return [...bySha.values()].sort((a,b)=>Date.parse(b.date)-Date.parse(a.date)).slice(0,50);
}
function releaseLink(r){const a=document.createElement("a");a.className="notice-entry ln-release-entry";a.href="https://github.com/league-football/league-football.github.io/actions/runs/"+r.id;a.target="_blank";a.rel="noopener noreferrer";const span=document.createElement("span"),tag=document.createElement("small"),title=document.createElement("b"),date=document.createElement("small");tag.textContent="✓ انتشار موفق سایت";title.textContent=r.title;date.textContent=marketDate(r.date);span.append(tag,title,date);a.append(span);return a}
function renderSiteReleases(){
 const status=q("#lnReleaseStatus"),full=q("#lnReleaseHistoryStatus");const message=releaseBusy?"در حال بررسی انتشارهای جدید…":releaseError?"تاریخچه تأییدشده قبلی؛ اتصال به GitHub فعلاً برقرار نیست.":releaseChecked?"آخرین انتشارهای موفق سایت":"تاریخچه تأییدشده هنگام انتشار نسخه";
 for(const el of [status,full])if(el)el.textContent=message;
 const sig=JSON.stringify([siteReleases,releaseLimit]);if(sig===releaseSignature)return;releaseSignature=sig;
 for(const [id,max] of [["#lnReleaseSummary",3],["#lnReleaseHistory",releaseLimit]]){const el=q(id);if(el)el.replaceChildren(...siteReleases.slice(0,max).map(releaseLink))}const more=q("#lnReleaseMore");if(more)more.hidden=siteReleases.length<=releaseLimit;
}
async function refreshSiteReleases(force=false){
 if(releaseBusy||(!force&&Date.now()-releaseChecked<300000)||document.hidden)return;
 releaseBusy=true;releaseChecked=Date.now();renderSiteReleases();let timer;
 try{const controller=new AbortController();timer=setTimeout(()=>controller.abort(),8000);const r=await fetch(releaseEndpoint,{credentials:"omit",referrerPolicy:"no-referrer",signal:controller.signal,headers:{Accept:"application/vnd.github+json"}});if(!r.ok)throw Error("release source unavailable");const data=await r.json();if(!Array.isArray(data.workflow_runs))throw Error("invalid release response");siteReleases=verifiedSiteReleases(data.workflow_runs,siteReleases);cacheConfirmedSiteReleases(siteReleases);releaseError=false}catch{releaseError=true}finally{clearTimeout(timer);releaseBusy=false;renderSiteReleases()}
}
function attachSiteReleases(){
 const card=q("#lnDashboardNotices"),page=q("#noticesPage");if(!card||!page)return;
 card.insertAdjacentHTML("beforeend",'<div class="ln-release-section"><div class="section-title"><h3>به‌روزرسانی‌های سایت</h3><a class="soft-btn" href="#notices">تاریخچه کامل</a></div><p id="lnReleaseStatus" class="muted" role="status"></p><div id="lnReleaseSummary"></div></div>');
 page.insertAdjacentHTML("beforeend",'<section class="card glass"><div class="section-title"><h3>تاریخچه به‌روزرسانی‌های سایت</h3><button class="soft-btn" type="button" id="lnReleaseRefresh">تازه‌سازی</button></div><p id="lnReleaseHistoryStatus" class="muted" role="status"></p><div id="lnReleaseHistory"></div><button type="button" class="soft-btn ln-notice-more" id="lnReleaseMore" hidden>نمایش بیشتر</button></section>');
 q("#lnReleaseRefresh").onclick=()=>void refreshSiteReleases(true);q("#lnReleaseMore").onclick=()=>{releaseLimit+=5;renderSiteReleases()};
 page.firstElementChild.insertAdjacentHTML("afterend",'<section class="card glass" id="lnOfficialNews"><div class="section-title"><h3>اخبار و اطلاعیه‌های رسمی لیگ</h3></div><div id="lnOfficialNewsList"></div><button type="button" class="soft-btn ln-notice-more" id="lnOfficialNewsMore" hidden>نمایش بیشتر</button></section>');q("#lnOfficialNewsMore").onclick=()=>{officialNewsLimit+=5;renderOfficialNews(window.LeagueNewsPins?.newsRows?window.LeagueNewsPins.newsRows(typeof state!=="undefined"?state?.news:[]).slice().reverse():(typeof state!=="undefined"?state?.news:[]))};
 renderSiteReleases();void refreshSiteReleases();const check=()=>{if(!document.hidden&&["","#dashboard","#notices"].includes(location.hash))void refreshSiteReleases()};
 setInterval(check,300000);window.addEventListener("focus",check);window.addEventListener("online",check);document.addEventListener("visibilitychange",check);window.addEventListener("hashchange",check);
}
let officialNewsLimit=5,officialNewsSignature="";
function renderOfficialNews(news){
 const root=q("#lnOfficialNewsList"),more=q("#lnOfficialNewsMore");if(!root)return;
 const seen=new Set(),items=(Array.isArray(news)?news:[]).slice().reverse().filter(n=>{if(!n||typeof n.title!=="string"||!n.title.trim())return false;const key=n.title.trim()+"|"+String(n.date||"");if(seen.has(key))return false;seen.add(key);return true});
 const sig=JSON.stringify([items.map(n=>[n.title,n.date,n.category]),officialNewsLimit]);if(sig===officialNewsSignature)return;officialNewsSignature=sig;
 root.replaceChildren(...items.slice(0,officialNewsLimit).map(n=>{const el=document.createElement("a");el.href="#news";el.className="notice-entry";const content=document.createElement("span"),title=document.createElement("b"),date=document.createElement("small");title.textContent=n.title;date.textContent=displayStoredDate(n.date);content.append(title,date);el.append(content);return el}));
 if(!items.length){const p=document.createElement("p");p.className="muted";p.textContent="خبر رسمی ثبت نشده است.";root.append(p)}if(more)more.hidden=items.length<=officialNewsLimit;
}
function dashboardNoticeData(news=[],events=[]){
 const published=news.filter(n=>n&&typeof n.title==="string"&&n.title.trim()).slice().reverse().slice(0,3).map(n=>({title:n.title.trim(),date:displayStoredDate(n.date),route:"news",type:"خبر رسمی",category:String(n.category||"")}));
 const seen=new Set(),alerts=[];
 for(const n of events.slice().sort((a,b)=>Number(b.id)-Number(a.id))){const kind=noticeKinds[n.kind];if(!kind)continue;const teams=[n.home,n.away].filter(Boolean).join(" – ");const key=n.kind+"|"+teams;if(seen.has(key))continue;seen.add(key);alerts.push({title:kind[0],date:marketDate(n.created_at),route:kind[1],type:"اعلان رسمی",category:teams});if(alerts.length>=3)break}
 return [...published,...alerts];
}
function updateNotices(){
 const root=q("#lnNoticeSummary"),status=q("#lnNoticeStatus"),refresh=q("#lnNoticeRefresh");if(!root)return;
 const ready=typeof noticeReady!=="undefined"&&noticeReady,loading=typeof noticeLoading!=="undefined"&&noticeLoading,error=typeof noticeError!=="undefined"&&noticeError;
 if(refresh)refresh.disabled=loading;
 if(status)status.textContent=error?"ارتباط با سرویس اعلان‌ها برقرار نیست؛ آخرین اطلاعات دریافت‌شده نمایش داده می‌شود.":loading?"در حال دریافت اطلاعیه‌های جدید…":ready?"آخرین خبرها و اعلان‌های رسمی لیگ":"در انتظار دریافت اعلان‌های رسمی…";
 const raw=typeof state!=="undefined"&&Array.isArray(state?.news)?state.news:[];const news=window.LeagueNewsPins?.newsRows?window.LeagueNewsPins.newsRows(raw).slice().reverse():raw;
 renderOfficialNews(news);const items=dashboardNoticeData(news,ready?noticeItems:[]);const signature=JSON.stringify(items);
 if(signature===noticeSignature)return;noticeSignature=signature;root.replaceChildren();
 if(!items.length){const p=document.createElement("p");p.className="muted";p.textContent=ready?"اطلاعیه رسمی قابل نمایش ثبت نشده است.":"در انتظار دریافت اطلاعیه‌ها…";root.append(p);return}
 for(const n of items){const a=document.createElement("a");a.className="notice-entry";a.href="#"+n.route;const label=document.createElement("span"),type=document.createElement("small"),title=document.createElement("b"),date=document.createElement("small");type.textContent=n.type+(n.category?" · "+n.category:"");title.textContent=n.title;date.textContent=n.date;label.append(type,title,date);a.append(label);root.append(a)}
}
function decorate(root){
 // Only style existing elements; never convert an unknown sporting status into a result.
 for(const n of all(".pro-match-state,.market-sale-tag,.tag",root)){
  const t=n.textContent.trim();
  let kind=n.classList.contains("done")?"success":n.classList.contains("cancelled")?"danger":/محروم|رد شده|لغو شده|لغوشده|باخت|ناموفق|فسخ/.test(t)?"danger":/در انتظار|هشدار|رو به پایان|به تعویق|تعویق/.test(t)?"warning":/غیرفعال|برگزارنشده|منقضی/.test(t)?"neutral":/قهرمان|افتخار|رتبه اول/.test(t)?"gold":/تأیید شده|تایید شده|موفق|فعال$|برد$|انتقال انجام شد/.test(t)?"success":null;
  if(kind)n.dataset.lnStatus=kind;else if(n.hasAttribute("data-ln-status"))n.removeAttribute("data-ln-status")
 }
 for(const img of all(".page img",root)){if(!img.hasAttribute("loading"))img.loading="lazy";img.decoding="async"}
}
function observeStatus(){
 if(observer)return;
 const seen=new WeakMap();let scheduled=false;
 const run=()=>{scheduled=false;const root=q(".page.active");if(!root)return;decorate(root);
 for(const n of all(".status-message,[role=status]",root)){
  if(n.closest(".ln-toast,.ln-loading")||n.id==="lnTableStamp")continue;const t=n.textContent.trim();if(seen.get(n)===t)continue;seen.set(n,t);
  if(!t||!n.getClientRects().length)continue;
  if(/^(?:✅|✓|✔|نتیجه و گل‌زن‌ها ذخیره شدند|پاسخ ثبت شد|نامه ثبت شد|عملیات با موفقیت|رمز ذخیره شد)/.test(t)&&!/(?:ناموفق|انجام نشد)/.test(t))toast(t,"success");
  else if(/^(?:خطا:|خطا در |ثبت انجام نشد)/.test(t))toast(t,"error")
 }};
 observer=new MutationObserver(records=>{if(!records.some(r=>{const t=r.target.nodeType===1?r.target:r.target.parentElement;return t?.closest(".page.active")&&!t.closest(".ln-toast,.lm-weekly-transition,.lm-v7-scene")}))return;if(!scheduled){scheduled=true;requestAnimationFrame(run)}});
 observer.observe(document.body,{subtree:true,childList:true,characterData:true});
}
function toast(t,kind){let n=q(".ln-toast");if(!n){n=document.createElement("div");n.className="ln-toast";n.setAttribute("role","status");document.body.append(n)}n.dataset.kind=kind;n.textContent=t.slice(0,180);clearTimeout(toastTimer);toastTimer=setTimeout(()=>n.remove(),2600)}
window.LeagueNext=Object.freeze({init,prepare,afterRoute,refresh,received,connection,marketRefresh,updateNotices,animatePlayers,version:"next-final-1",hubIds:hubs.map(h=>h.id)});
})();
