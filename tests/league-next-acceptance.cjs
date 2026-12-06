/* Experimental UI acceptance. Live anonymous reads only, no production mutations. */
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict"),pw=require("playwright");
const root=process.cwd(),origin="https://league-football.github.io";
const reads=new Set(["get_league","league_market_view","league_notices","league_sport_records","league_seasons_list","league_season_view","league_polls_view","league_gallery_view","league_contracts_view","league_value_history"]);
const types={".html":"text/html; charset=utf-8",".js":"application/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".webp":"image/webp",".svg":"image/svg+xml",".png":"image/png",".json":"application/json",".webmanifest":"application/manifest+json",".ico":"image/x-icon",".jpg":"image/jpeg",".woff2":"font/woff2"};
const hubIds=["competitionCenter","squadCenter","transferCenter","statisticsCenter","mediaCenter","officialCenter","accountCenter"];
const pageIds={dashboard:"dashboardPage",table:"tablePage",matches:"matchesPage",teams:"teamsPage",team:"teamDetailPage",players:"playersPage",profile:"profilePage",contracts:"contractsPage",contract:"contractDetailPage",market:"marketPage",transfers:"transfersPage",analytics:"analyticsPage",draw:"drawPage",rules:"rulesPage",support:"supportPage",review:"reviewPage",news:"newsPage",notices:"noticesPage",gallery:"galleryPage",polls:"pollsPage",seasons:"seasonsPage",settings:"appSettingsPage",admin:"adminPage",activity:"activityPage",operations:"operationsPage",...Object.fromEntries(hubIds.map(h=>[h,h+"Page"]))};
const report={engine:process.env.BROWSER||"chromium",platform:process.platform,checks:[],errors:0};
const record=(name,detail={})=>{report.checks.push({name,pass:true,...detail});console.log("PASS",name,JSON.stringify(detail))};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let savedSnapshot=null;
async function setup(browser,viewport,theme="dark",opts={}){
 const ctx=await browser.newContext({viewport,deviceScaleFactor:1,serviceWorkers:"block",reducedMotion:"no-preference",hasTouch:viewport.width<700});
 const p=await ctx.newPage(),errors=[],blocked=[];
 p.on("pageerror",e=>errors.push(String(e).slice(0,200)));
 await p.addInitScript(({theme})=>{try{if(!localStorage.getItem("league-theme-v1"))localStorage.setItem("league-theme-v1",theme)}catch{}},{theme});
 await p.route("**/*",async route=>{
  const req=route.request(),u=new URL(req.url()),method=req.method();
  if(u.origin===origin){
   let rel=u.pathname.replace(/^\/+/,"")||"index.html";if(rel.endsWith("/"))rel+="index.html";const f=path.resolve(root,rel);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return route.abort();
   return route.fulfill({status:200,body:fs.readFileSync(f),contentType:types[path.extname(f)]||"application/octet-stream"});
  }
  if(method==="POST"&&u.pathname.includes("/rest/v1/rpc/")){
   const rpc=u.pathname.split("/").pop();
   if(rpc==="get_league"&&opts.failLeague)return route.abort();
   if(rpc==="get_league"&&opts.delayLeague)await sleep(opts.delayLeague);
   if(reads.has(rpc)&&u.hostname.endsWith(".supabase.co")){
    if(rpc==="get_league"){
     // Freeze the anonymous sporting snapshot across routes within this test. Never log or persist the payload.
     if(!savedSnapshot){const response=await route.fetch();if(!response.ok())return route.fulfill({response});savedSnapshot={status:response.status(),headers:response.headers(),body:await response.body()}}
     return route.fulfill(savedSnapshot);
    }
    return route.continue()
   }
  }
  if(["GET","HEAD","OPTIONS"].includes(method))return route.continue();
  blocked.push({method,path:u.pathname.split("/").pop()});return route.abort()
 });
 return {p,ctx,errors,blocked};
}
async function boot(p,route="dashboard"){
 await p.goto(origin+"/?stage=league-next#"+route,{waitUntil:"domcontentloaded"});
 await p.waitForFunction(()=>window.LeagueNext?.version==="next-preview-1"&&!!document.querySelector("#dashboardPage .stat-card")&&document.documentElement.dataset.lnLoading!=="initial",{},{timeout:30000});
 await p.waitForTimeout(320);
}
async function go(p,route){
 await p.evaluate(r=>{if(location.hash==="#"+r)navigate(r);else location.hash=r},route);
 const target=pageIds[route.split("/")[0]];assert.ok(target,"Missing test route");
 await p.waitForFunction(id=>document.querySelector(".page.active")?.id===id,target,{timeout:10000});
 await p.waitForTimeout(310);
 assert.equal(await p.locator(".page.active").count(),1,"Exactly one active page");
}
async function dimensions(p,name){
 const d=await p.evaluate(()=>{const active=document.querySelector(".page.active");return{width:innerWidth,scroll:document.documentElement.scrollWidth,active:active?.id,theme:document.documentElement.dataset.theme,activeWidth:active?.getBoundingClientRect().width}});
 assert.ok(d.scroll<=d.width+2,name+" document overflows: "+JSON.stringify(d));assert.ok(d.activeWidth<=d.width+2,name+" active page overflows");return d
}
async function themeCheck(p,theme){
 assert.equal(await p.evaluate(()=>document.documentElement.dataset.theme),theme);
 const a=await p.evaluate(()=>{const s=getComputedStyle(document.documentElement);return{bg:s.getPropertyValue("--ln-bg").trim(),ink:s.getPropertyValue("--ln-text").trim()}});assert.equal(a.bg,theme==="light"?"#f0f3f8":"#0b1220");assert.equal(a.ink,theme==="light"?"#17263a":"#f4f6fa");
}
async function assertRoute(p,r){await go(p,r);await dimensions(p,r)}
async function hubCheck(p,theme,viewport){
 for(const hub of hubIds){await assertRoute(p,hub);const section=p.locator("#"+hub+"Page");const cards=section.locator(".ln-card");assert.ok(await cards.count()>=4);assert.ok(await section.locator(".ln-hub-head").isVisible());assert.ok(await section.locator(".ln-card .ln-icon").count()>=await cards.count());assert.ok((await p.locator("#lnPageTitle").textContent()).trim().length>0);
  const links=await cards.evaluateAll(nodes=>nodes.map(n=>n.getAttribute("href")));assert.ok(links.every(l=>l.startsWith("/")||Object.hasOwn(pageIdsForTest,l.slice(1).split("/")[0])),"invalid hub destination");
  const count=await cards.count();record("hub:"+hub+":"+theme+":"+viewport.width,{cards:count});
 }
}
const pageIdsForTest=pageIds;
async function screenshot(p,name){if(process.env.SCREENSHOTS!=="1")return;fs.mkdirSync("qa-next/screenshots",{recursive:true});await p.screenshot({path:"qa-next/screenshots/"+name+".png",fullPage:true,animations:"disabled"})}
(async()=>{
 const engine=report.engine,browser=await pw[engine].launch({headless:true,...(process.env.CHANNEL?{channel:process.env.CHANNEL}:{})});report.browser=browser.version();
 try{
  for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
   const {p,ctx,errors,blocked}=await setup(browser,viewport);
   try{
    await boot(p);await themeCheck(p,"dark");await dimensions(p,"dashboard");
    const initialData=await p.evaluate(()=>JSON.stringify({league:state.league,revision,profiles:state.profiles}));
    const originalPermissions=await p.evaluate(()=>({admin,refereeMode,playerAccountLinked}));
    assert.deepEqual(originalPermissions,{admin:false,refereeMode:false,playerAccountLinked:false});
    assert.ok(await p.locator("#lnInitialLoading").isHidden());
    assert.equal(await p.locator(".lm-v7-pitch,.lm-v7-match-scene").count(),0);
    await hubCheck(p,"dark",viewport);
    await go(p,"transferCenter");await screenshot(p,"transfer-dark-"+viewport.width);
    // Test actual card navigation, not simply changing the hash.
    await p.locator('#transferCenterPage [data-ln-destination="table/budgets"]').click();await p.waitForFunction(()=>document.querySelector(".page.active")?.id==="tablePage");await p.waitForTimeout(300);
    assert.equal(await p.locator("#lnPageTitle").textContent(),"بودجه تیم‌ها");assert.ok(await p.locator("#budgetSummary").isVisible());
    await p.locator('.ln-crumb a[href="#transferCenter"]').click();await p.waitForFunction(()=>document.querySelector(".page.active")?.id==="transferCenterPage");
    await p.goBack();await p.waitForFunction(()=>document.querySelector(".page.active")?.id==="tablePage");record("breadcrumb-and-back:"+viewport.width);
    await assertRoute(p,"table");const table=await p.locator(".league-standings-table").evaluate(t=>({cols:t.tHead.rows[0].cells.length,rows:t.tBodies[0].rows.length,allVisible:[...t.tHead.rows[0].cells].every(c=>getComputedStyle(c).display!=="none"),wrap:t.parentElement.clientWidth,scroll:t.parentElement.scrollWidth}));assert.equal(table.cols,7);assert.ok(table.rows>=2&&table.allVisible);if(viewport.width<700)assert.ok(table.scroll>table.wrap,"Full table should be horizontally accessible");assert.ok((await p.locator("#lnTableStamp").textContent()).includes("آخرین"));record("official-table:"+viewport.width,{columns:table.cols});
    const direct=["matches","matches/archive","players","players/status","players/archive","teams","transfers","transfers/loans","transfers/history","rules/games","rules/transfers","support/official","news","draw","analytics/cup","analytics/h2h","analytics/records","analytics/players","contracts","contracts/free","market/list","review","notices","gallery","polls","seasons","settings","operations","activity","admin"];
    for(const route of direct){await assertRoute(p,route);if(route.startsWith("analytics/"))assert.ok(await p.locator('[data-stats-tab="'+route.split("/")[1]+'"].selected').isVisible(),"Existing analytics tab not selected");record("route:"+route+":"+viewport.width)}
    await go(p,"players");const player=p.locator("#playersGrid [data-profile]").first();if(await player.count()){await player.click();await p.waitForFunction(()=>document.querySelector(".page.active")?.id==="profilePage");await dimensions(p,"player profile");record("existing-player-profile:"+viewport.width)}else record("player-profile-not-public:"+viewport.width,{skip:"No published player card; no invented fixture"});
    await go(p,"teams");const team=await p.evaluate(()=>league.teams[0]?.name);assert.ok(team);await go(p,"team/"+encodeURIComponent(team));await dimensions(p,"team detail");
    await go(p,"settings");await p.locator("#themePreference").selectOption("light");await themeCheck(p,"light");assert.ok(await p.locator("#installLeagueApp").isVisible());record("existing-settings-and-install-control:"+viewport.width);
    await hubCheck(p,"light",viewport);await go(p,"competitionCenter");await screenshot(p,"competition-light-"+viewport.width);
    await go(p,"dashboard");await dimensions(p,"light-dashboard");await go(p,"table");await dimensions(p,"light-table");await go(p,"matches");await dimensions(p,"light-matches");
    await go(p,"dashboard");const next=p.locator("[data-weekly-next]");if(await next.count()&&await next.isVisible()&&await next.isEnabled()){
     await p.locator("#weeklyMatchNav").scrollIntoViewIfNeeded();const idx=await p.locator("#nextMatches").getAttribute("data-weekly-index");
     await p.evaluate(()=>{window.__duoEvidence=[];const track=document.querySelector("#nextMatches");const seen=new WeakSet();new MutationObserver(()=>{for(const scene of track.querySelectorAll(".lm-weekly-transition")){if(seen.has(scene))continue;seen.add(scene);const el=scene.querySelector(".lm-weekly-flap");const record={duration:Number(scene.dataset.motionDuration),initial:el.style.transform,advanced:false,visible:false,frames:0};window.__duoEvidence.push(record);const sample=()=>{if(!el.isConnected)return;const r=el.getBoundingClientRect();record.visible ||= r.width>0&&r.height>0&&r.bottom>0&&r.top<innerHeight;record.advanced ||= el.style.transform!==record.initial&&getComputedStyle(el).transform!=="none";record.frames++;if(!record.advanced||!record.visible||record.frames<2)requestAnimationFrame(sample)};requestAnimationFrame(sample)}}).observe(track,{subtree:true,childList:true})});
     // Scroll the actual card into the viewport; click the real next button.
     await p.locator("#nextMatches").evaluate(e=>e.scrollIntoView({block:"center",behavior:"instant"}));
     await next.click();await p.waitForTimeout(260);
     const evidence=await p.evaluate(()=>window.__duoEvidence);
     assert.ok(evidence.length&&evidence.every(e=>e.duration>=150&&e.duration<=250)&&evidence.some(e=>e.advanced&&e.visible&&e.frames>=2),"Duo evidence: "+JSON.stringify(evidence));
     const timing=evidence.map(e=>e.duration);
     await p.waitForTimeout(330);assert.notEqual(await p.locator("#nextMatches").getAttribute("data-weekly-index"),idx);assert.equal(await p.locator(".lm-weekly-transition").count(),0);
     await p.emulateMedia({reducedMotion:"reduce"});const prev=p.locator("[data-weekly-prev]");await prev.click();assert.equal(await p.locator(".lm-weekly-transition").count(),0);await p.emulateMedia({reducedMotion:"no-preference"});record("weekly-duo-and-reduced-motion:"+viewport.width,{duration:timing[0]});
    }else record("weekly-duo-unavailable:"+viewport.width,{skip:"Fewer than two displayed weekly fixtures"});
    if(viewport.width<700){await go(p,"dashboard");await p.locator("#moreBtn").click();assert.ok(await p.locator("#moreMenu").isVisible());await p.locator('#moreMenu [data-page="mediaCenter"]').click();await p.waitForFunction(()=>document.querySelector(".page.active")?.id==="mediaCenterPage");assert.equal(await p.locator("#moreMenu").isVisible(),false);record("mobile-more-menu:"+viewport.width)}
    assert.deepEqual(await p.evaluate(()=>({admin,refereeMode,playerAccountLinked})),originalPermissions,"UI changed auth flags");
    assert.equal(await p.evaluate(()=>JSON.stringify({league:state.league,revision,profiles:state.profiles})),initialData,"Navigation must not change league state");
    assert.deepEqual(errors,[],"Page errors");assert.equal(blocked.some(x=>["league_save_reasoned","league_player_account_v1","league_market_action","league_contracts_action"].includes(x.path)),false,"Unexpected write attempt");record("data-and-permission-preserved:"+viewport.width);
    // Existing standalone pages and shared theme. No credentials entered.
    await p.goto(origin+"/account/",{waitUntil:"domcontentloaded"});await p.waitForSelector("#lnStandaloneTheme");assert.ok(await p.locator("#lnStandaloneTheme").isVisible());await themeCheck(p,"light");
    await p.waitForFunction(()=>!!document.querySelector("#root form")||document.querySelector("#root")?.textContent?.includes("ارتباط"),{},{timeout:15000});assert.equal(await p.locator("#root [data-decision]").count(),0);record("account-entry-no-auth:"+viewport.width);
    await p.goto(origin+"/survey/?demo=1",{waitUntil:"domcontentloaded"});await p.waitForSelector("#lnStandaloneTheme");await themeCheck(p,"light");assert.ok(await p.locator("#surveyApp").count());record("survey-shell:"+viewport.width);
    await p.goto(origin+"/archive-1405/",{waitUntil:"domcontentloaded"});await p.waitForSelector("#lnStandaloneTheme");await themeCheck(p,"light");assert.ok(await p.locator("#points table").count());record("archive-preserved:"+viewport.width);
    assert.deepEqual(errors,[],"Standalone page errors");
   }finally{await ctx.close()}
  }
  // Controlled slow/failing connection, not a real outage or mutation.
  const slow=await setup(browser,{width:390,height:844},"dark",{delayLeague:700,failLeague:false});
  try{await slow.p.goto(origin+"/?stage=loading#dashboard",{waitUntil:"domcontentloaded"});assert.ok(await slow.p.locator("#lnInitialLoading").isVisible());await slow.p.waitForFunction(()=>document.documentElement.dataset.lnLoading!=="initial"&&!!document.querySelector("#dashboardPage .stat-card"),{},{timeout:30000});assert.ok(await slow.p.locator("#lnInitialLoading").isHidden());record("skeleton-real-read")}finally{await slow.ctx.close()}
  const fail=await setup(browser,{width:390,height:844},"dark",{failLeague:true});
  try{await fail.p.goto(origin+"/?stage=failed#dashboard",{waitUntil:"domcontentloaded"});await fail.p.waitForFunction(()=>!document.querySelector("#connectionBanner").hidden,{},{timeout:20000});assert.ok(await fail.p.locator("#connectionRetry").isVisible());assert.equal(await fail.p.locator("#dashboardPage .stat-card").count(),0);record("failed-read-no-fake-zero")}finally{await fail.ctx.close()}
  console.log("QA RESULTS",JSON.stringify({passed:report.checks.length,errors:0,platform:report.platform,engine,version:report.browser}));
 }catch(e){report.errors++;console.error("QA FAILURE",String(e),e.stack?.split("\n").slice(1,4).join("\n"));throw e}
 finally{fs.mkdirSync("qa-next",{recursive:true});fs.writeFileSync("qa-next/report-"+report.platform+"-"+report.engine+".json",JSON.stringify(report,null,2));await browser.close()}
})().catch(()=>process.exit(1));
