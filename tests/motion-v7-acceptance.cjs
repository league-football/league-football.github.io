const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict"),{chromium}=require("playwright");
const origin="https://league-football.github.io",root=process.cwd();
const expected="duo zoom axis fade depth iris wipe flip split morph sheet island toast stack stagger drag magnet toggle tabs bounce ripple heart shake pulse shimmer spinner progress check path goal trophy score title carousel player draw".split(" ");
const report={},errors=[],failures=[];
const css=fs.readFileSync("league-motion.css","utf8");
let src=css.slice(css.indexOf("@keyframes v7-zoomcard"),css.indexOf("\n.lm-v7-scene",css.indexOf("@keyframes v7-zoomcard"))).trim().replace(/@keyframes v7-/g,"@keyframes ");
let hash=2166136261;for(const c of src)hash=Math.imul(hash^c.charCodeAt(0),16777619)>>>0;
assert.equal(hash.toString(16),"fc7786c8","V7 reference keyframes changed");
assert.equal([...src.matchAll(/@keyframes /g)].length,36);
const reads=new Set(["get_league","league_market_view","league_notices","league_sport_records","league_seasons_list","league_season_view","league_polls_view","league_gallery_view","league_contracts_view","league_value_history"]);
const types={".html":"text/html; charset=utf-8",".js":"application/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".webp":"image/webp",".svg":"image/svg+xml",".png":"image/png",".json":"application/json",".webmanifest":"application/manifest+json",".ico":"image/x-icon"};
async function staged(browser,preview){
 const ctx=await browser.newContext({viewport:process.env.DESKTOP==="1"?{width:1536,height:885}:{width:390,height:844},deviceScaleFactor:1,serviceWorkers:"block",reducedMotion:"no-preference"});
 const p=await ctx.newPage();
 if(preview)await p.addInitScript({content:"window.LEAGUE_PREVIEW="+JSON.stringify(preview)+";"});
 p.on("pageerror",e=>errors.push(String(e)));
 await p.route("**/*",async route=>{
  const req=route.request(),u=new URL(req.url()),method=req.method();
  if(u.origin===origin){
   if(!preview&&process.env.LIVE_PUBLIC==="1")return ["GET","HEAD","OPTIONS"].includes(method)?route.continue():route.abort();
   let rel=u.pathname.replace(/^\/+/,"")||"index.html";let f=path.resolve(root,rel);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return route.abort();
   return route.fulfill({status:200,body:fs.readFileSync(f),contentType:types[path.extname(f)]||"application/octet-stream"});
  }
  if(preview&&!["GET","HEAD","OPTIONS"].includes(method))return route.abort();
  if(!["GET","HEAD","OPTIONS"].includes(method)&&!(method==="POST"&&u.pathname.includes("/rest/v1/rpc/")&&reads.has(u.pathname.split("/").pop())))return route.abort();
  return route.continue();
 });
 await p.goto(origin+"/?stage=exact-v7",{waitUntil:"domcontentloaded"});
 await p.waitForFunction(()=>window.LeagueMotion?.version==="7-performance3"&&document.querySelector("#dashboardPage .stat-card"),{},{timeout:25000});
 await p.waitForTimeout(2600);return {p,ctx};
}
async function jump(p,key){await p.evaluate(k=>{location.hash=k},key);const target=key.split("/")[0];await p.waitForFunction(k=>document.querySelector(".page.active")?.id===(k==="team"?"teamDetailPage":k+"Page")||document.querySelector(".page.active")?.dataset.v7Route&&location.hash.split("/")[0]==="#"+k,target,{timeout:3000}).catch(()=>{});await p.waitForTimeout(80)}
async function sample(p,ids,selector=null){
 return p.evaluate(({ids,selector})=>{
  const visible=e=>e&&e.isConnected&&e.getClientRects?.().length&&getComputedStyle(e).visibility!=="hidden";
  let a;
  if(selector){const e=document.querySelector(selector);a=e?.getAnimations?.({subtree:true})?.find(x=>ids.includes(x.id)||ids.includes(x.animationName)||ids.includes(x.transitionProperty))}
  else a=document.getAnimations().find(x=>(ids.includes(x.id)||ids.includes(x.animationName)||ids.includes(x.transitionProperty))&&visible(x.effect?.target));
  if(!a)return null;window.__qaMotion=a;const e=a.effect.target,r=e.getBoundingClientRect(),c=getComputedStyle(e,a.effect.pseudoElement||(a.animationName==="v7-shine"?"::after":a.animationName==="v7-spin"?"::before":null));
  return {id:a.id||a.animationName||a.transitionProperty,progress:a.effect.getComputedTiming().progress,rect:[r.x,r.y,r.width,r.height],style:[c.transform,c.opacity,c.filter,c.clipPath,c.strokeDashoffset,c.width,c.height,c.backgroundColor,c.boxShadow,c.left,c.top,c.borderRadius].join("|"),visible:r.width>0&&r.height>0&&r.right>0&&r.left<innerWidth&&r.bottom>0&&r.top<innerHeight};
 },{ids,selector});
}
async function sampleAgain(p){return p.evaluate(()=>{const a=window.__qaMotion;if(!a||!a.effect?.target)return null;const e=a.effect.target,r=e.getBoundingClientRect(),c=getComputedStyle(e,a.effect.pseudoElement||(a.animationName==="v7-shine"?"::after":a.animationName==="v7-spin"?"::before":null));return {progress:a.effect.getComputedTiming().progress,style:[c.transform,c.opacity,c.filter,c.clipPath,c.strokeDashoffset,c.width,c.height,c.backgroundColor,c.boxShadow,c.left,c.top,c.borderRadius].join("|"),visible:r.width>0&&r.height>0&&r.right>0&&r.left<innerWidth&&r.bottom>0&&r.top<innerHeight}})}
async function mark(name,mode,fn){try{const evidence=await fn();report[name]={pass:true,mode,...evidence};console.log("EFFECT PASS",name,mode,JSON.stringify(evidence))}catch(e){report[name]={pass:false,mode,error:String(e)};failures.push(name);console.log("EFFECT FAIL",name,mode,String(e))}}
async function anim(p,name,ids,selector=null){
 const first=await sample(p,ids,selector);assert.ok(first,"No active named motion: "+name);
 await p.waitForTimeout(260);const last=await sampleAgain(p);assert.ok(last&&last.progress!==first.progress,"Animation timeline did not advance");
 assert.notEqual(last.style,first.style,"Computed visual properties did not change");
 assert.ok(first.visible||last.visible,"Motion target outside viewport");
 return {id:first.id,visualChanged:true,progress:[first.progress,last.progress]};
}
async function settled(p){await p.waitForTimeout(2750)}
async function routeEffect(p,name,key,ids,selector=null){await mark(name,"staged-public-route",async()=>{await jump(p,key);return await anim(p,name,ids,selector)});await settled(p)}
async function customMotion(p,selector,prop="transform"){return p.evaluate(({selector,prop})=>{const e=document.querySelector(selector);if(!e)return null;const r=e.getBoundingClientRect();return {style:getComputedStyle(e)[prop],visible:r.width>0&&r.height>0&&r.right>0&&r.left<innerWidth&&r.bottom>0&&r.top<innerHeight}},{selector,prop})}
async function scroll(p,selector){const l=p.locator(selector).first();await l.waitFor({state:"visible",timeout:6000});await l.evaluate(e=>e.scrollIntoView({block:"center",inline:"center",behavior:"instant"}));await p.waitForTimeout(100);return l}
(async()=>{const browser=await chromium.launch({headless:true});let publicCtx,previewCtx;try{
 const a=await staged(browser);const p=a.p;publicCtx=a.ctx;
 const publicState=await p.evaluate(()=>JSON.parse(JSON.stringify(state)));
 assert.ok(publicState?.league?.teams?.length>=2,"Public league unavailable");
 const team=publicState.league.teams[0].name;
 await routeEffect(p,"axis","table",["v7-axis"]);
 await routeEffect(p,"wipe","matches",["v7-wipe"]);
 await routeEffect(p,"iris","players",["v7-iris"]);
 await routeEffect(p,"split","teams",["v7-splitL","v7-splitR"]);
 await routeEffect(p,"flip","team/"+encodeURIComponent(team),["v7-flip"]);
 await routeEffect(p,"fade","news",["v7-fade"]);
 await routeEffect(p,"depth","market",["v7-depth"]);
 await routeEffect(p,"morph","analytics",["v7-morph"]);
 await mark("tabs","staged-public-control",async()=>{const b=await scroll(p,'#statsTabs [data-stats-tab="cup"]');await settled(p);await b.click();await p.waitForTimeout(100);return await anim(p,"tabs",["v7-tabs"])});
 await settled(p);
 await routeEffect(p,"sheet","support",["v7-sheet"]);
 await routeEffect(p,"island","notices",["v7-island"]);
 await routeEffect(p,"stack","seasons",["v7-stack"]);
 await routeEffect(p,"draw","draw",["v7-draw"]);
 await mark("duo","staged-public-route",async()=>{await jump(p,"dashboard");const f=await customMotion(p,".lm-v7-hinge");await p.waitForTimeout(350);const l=await customMotion(p,".lm-v7-hinge");assert.ok(f&&l&&l.visible);assert.notEqual(f.style,l.style);return {hingeChanged:true}});
 await mark("title","staged-public-route",async()=>await anim(p,"title",["v7-title"]));
 await settled(p);
 await mark("heart","staged-public-control",async()=>{const b=await scroll(p,"#favoriteTeamSelect");await settled(p);await b.selectOption({index:1});await p.waitForTimeout(100);return await anim(p,"heart",["v7-heart"],".lm-v7-favorite-heart")});
 await settled(p);
 await mark("carousel","staged-public-scroll",async()=>{await jump(p,"table");await settled(p);await jump(p,"dashboard");await settled(p);await p.locator("#nextMatches").evaluate(e=>{e.scrollLeft=0;e.scrollIntoView({block:"center",behavior:"instant"})});await settled(p);
 const target=p.locator("#nextMatches .pro-match:last-child");await target.evaluate(e=>e.scrollIntoView({block:"center",inline:"center",behavior:"instant"}));
 await p.waitForFunction(()=>{const e=document.querySelector("#nextMatches .pro-match:last-child"),a=e?.getAnimations({subtree:true}).find(a=>a.id==="v7-carousel"&&a.playState==="running");const pr=a?.effect.getComputedTiming().progress;return pr>0&&pr<.75},{},{timeout:2500});
 return await anim(p,"carousel",["v7-carousel"],"#nextMatches .pro-match:last-child")});
 await settled(p);
 await mark("drag","staged-public-control",async()=>{const b=await scroll(p,"#nextMatches .pro-match");const r=await b.boundingBox();const x=r.x+r.width*.45,y=r.y+r.height*.5;await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+55,y,{steps:5});const f=await customMotion(p,".lm-v7-dragging");await p.mouse.up();assert.ok(f&&f.style!=="none","Spring drag did not move");await p.waitForTimeout(180);assert.equal(await p.locator(".lm-v7-dragging").count(),0);return {dragChanged:true,springRelease:true}});
 await settled(p);
 await mark("magnet","staged-public-control",async()=>{await p.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));const b=p.locator("#appSettingsShortcut"),r=await b.boundingBox();assert.ok(r);await p.mouse.move(r.x+5,r.y+5);await p.mouse.move(r.x+r.width-8,r.y+r.height-6,{steps:4});await p.waitForTimeout(350);const f=await customMotion(p,"#appSettingsShortcut");await p.mouse.move(1,1);assert.ok(f&&f.style!=="none");return {transform:f.style}});
 await mark("bounce","staged-public-control",async()=>{const r=await p.locator("#appSettingsShortcut").boundingBox();await p.mouse.move(r.x+r.width/2,r.y+r.height/2);await p.mouse.down();await p.waitForTimeout(70);const evidence=await anim(p,"bounce",["v7-bounce"]);return evidence});
 await mark("ripple","staged-public-control",async()=>await anim(p,"ripple",["v7-ripple"]));await p.mouse.up();await settled(p);
 if(process.env.DESKTOP==="1"){
   // Match the screenshot: desktop sidebar navigation and a completed match card.
   const nav=p.locator('button[data-page="dashboard"]:visible').first();
   await nav.click();await settled(p);
   await nav.click();await p.waitForTimeout(100);
   const hinge=await customMotion(p,".lm-v7-hinge");assert.ok(hinge?.visible,"Repeated sidebar click did not replay Duo");
   await settled(p);
   const replay=await scroll(p,"#nextMatches [data-v7-result]");await settled(p);
   const row=replay.locator("xpath=ancestor::article[1]");
   for(let i=0;i<2;i++){
    await replay.click();await p.waitForTimeout(100);
    const cardMotion=await row.evaluate(e=>({scene:!!e.querySelector(".lm-v7-match-scene"),score:e.querySelector(".pro-score").getAnimations().some(a=>a.id==="v7-score"),motion:e.getAnimations({subtree:true}).length}));
    assert.ok(cardMotion.score&&cardMotion.motion,"Actual score button did not replay");
    console.log("DESKTOP REPLAY",i+1,JSON.stringify(cardMotion));await settled(p);
   }
   await p.emulateMedia({reducedMotion:"reduce"});await replay.click();assert.ok(await row.locator(".lm-v7-reduced-note").isVisible());assert.equal(await row.locator(".lm-v7-match-scene").count(),0);
   console.log("DESKTOP REDUCED MOTION EXPLICIT FEEDBACK PASS");
   await p.emulateMedia({reducedMotion:"no-preference"});
 }
 await publicCtx.close();publicCtx=null;
 // Controlled UI scenarios use only in-memory fictional fixtures and the site's own preview mode.
 // This does not sign in or submit anything to the real database.
 const f=JSON.parse(JSON.stringify(publicState)),teams=f.league.teams;
 f.league.players=[{id:"qa-motion-player",name:"بازیکن آزمایش",team:teams[0].name,price:1,goals:0,cups:0,position:"مهاجم"}];f.profiles={};f.publishPlayers=true;
 const slot=f.league.weeklyFixtures?.[0]?.slot||2;const date=f.league.activeFixtureWeek||new Date().toISOString().slice(0,10);
 const nextDate=new Date(Date.parse(date+"T12:00:00Z")+86400000).toISOString().slice(0,10);
 f.league.activeFixtureWeek=date;f.league.weeklyFixtures=[{id:"qa-normal",date,slot,home:teams[0].name,away:teams[1].name,type:"لیگ",stage:"",status:"played",homeScore:2,awayScore:1,scorers:[]},{id:"qa-final",date:nextDate,slot,home:teams[0].name,away:teams[1].name,type:"جام حذفی",stage:"final",status:"played",homeScore:3,awayScore:1,scorers:[]}];
 f.news=[];f.support=[];f.channels=[];f.draws=[];f.league.captains=[];f.league.removedPlayers=[];
 const b=await staged(browser,f);const t=b.p;previewCtx=b.ctx;
 await mark("player","staged-fictional-player",async()=>{await jump(t,"players");await scroll(t,".player-card");return await anim(t,"player",["v7-player"])});
 await settled(t);
 await mark("zoom","staged-fictional-player",async()=>{await jump(t,"profile/qa-motion-player");return await anim(t,"zoom",["v7-zoom"])});
 await settled(t);
 await mark("progress","staged-fictional-fixture",async()=>{await jump(t,"table");await scroll(t,".page.active .pro-track>span,.page.active .progress>span");return await anim(t,"progress",["v7-progress","v7-barfill"])});
 await settled(t);
 await mark("stagger","staged-fixture-scroll",async()=>{await jump(t,"matches");await scroll(t,"#schedule8Azar .pro-match");return await anim(t,"stagger",["v7-stagger"])});
 await mark("score","staged-fixture-scroll",async()=>await anim(t,"score",["v7-score"]));
 await mark("goal","staged-fictional-scored-match",async()=>{
 const row=t.locator("#schedule8Azar .pro-match:not(.pro-final)").first();
 // Test the actual completed-match replay button, including the ball in this specific card.
 await settled(t);const button=row.locator("[data-v7-result]");await button.scrollIntoViewIfNeeded();await button.click();await t.waitForTimeout(100);
 const evidence=await anim(t,"goal",["v7-ball"],"#schedule8Azar .pro-match:not(.pro-final)");
 await t.waitForTimeout(1850);assert.equal(await row.locator(".lm-v7-match-scene").count(),0,"Goal overlay not cleaned");
 await button.click();await t.waitForTimeout(120);assert.ok(await row.locator(".lm-v7-ball").isVisible(),"Repeated goal playback missing");return {...evidence,replay:true,cleanup:true}
 });
 await settled(t);
 await mark("trophy","staged-fictional-final",async()=>{await jump(t,"table");await settled(t);await jump(t,"matches");const row=await scroll(t,"#schedule8Azar .pro-final");await settled(t);await row.locator("[data-v7-result]").click();await t.waitForTimeout(100);return await anim(t,"trophy",["v7-trophy"],"#schedule8Azar .pro-final")});
 await settled(t);
 await jump(t,"admin");await settled(t);await t.locator("#previewToggle").click();await jump(t,"admin/matches");await settled(t);
 await mark("toggle","staged-local-admin-control",async()=>{await t.locator("#weeklyDrawForm details").evaluate(e=>e.open=true);const c=await scroll(t,'#weeklyDrawForm input[type="checkbox"]');await settled(t);const f=await c.evaluate(e=>getComputedStyle(e,"::after").transform);await c.click();await t.waitForTimeout(350);const l=await c.evaluate(e=>getComputedStyle(e,"::after").transform);assert.notEqual(f,l);return {switchThumbChanged:true}});
 await jump(t,"admin");await settled(t);
 const status=async(text)=>{await t.locator("#adminStatus").evaluate((n,v)=>{n.textContent=v;n.scrollIntoView({block:"center",behavior:"instant"})},text);await t.waitForTimeout(100)};
 await mark("toast","staged-simulated-response",async()=>{await status("اطلاعات تازه شد");return await anim(t,"toast",["v7-toast"])});
 await settled(t);
 await mark("check","staged-simulated-response",async()=>{await status("✅ نتیجه ثبت شد");return await anim(t,"check",["v7-check"])});
 await mark("path","staged-simulated-response",async()=>await anim(t,"path",["v7-path"]));
 await settled(t);
 await mark("shake","staged-simulated-error",async()=>{await status("خطا: داده آزمایشی نامعتبر است");return await anim(t,"shake",["v7-shake"])});
 await settled(t);
 await mark("shimmer","staged-simulated-loading",async()=>{await status("در حال دریافت اطلاعات");return await anim(t,"shimmer",["v7-shine"],"#adminStatus")});
 await mark("spinner","staged-simulated-loading",async()=>await anim(t,"spinner",["v7-spin"],"#adminStatus"));
 await status("");
 await mark("pulse","staged-simulated-unread-notice",async()=>{await t.evaluate(()=>{window.scrollTo({top:0,behavior:"instant"});const n=document.querySelector("#noticeUnread");n.hidden=false;n.textContent="1"});await t.waitForTimeout(100);return await anim(t,"pulse",["v7-pulse","lm-pulse"])});
 await settled(t);
 // The result is a per-effect ledger, not a catalog length or a generic count of animations.
 for(const k of expected)if(!report[k]){report[k]={pass:false,error:"No acceptance scenario"};failures.push(k)}
 console.log("QA RESULTS",JSON.stringify({passed:expected.filter(k=>report[k]?.pass).length,total:expected.length,failures,errors:errors.length}));
 fs.mkdirSync("qa-output",{recursive:true});fs.writeFileSync("qa-output/v7-motion-acceptance.json",JSON.stringify({sourceHash:hash.toString(16),report,errors:errors.length},null,2));
 assert.deepEqual(failures,[],"Not all 36 effects passed");assert.deepEqual(errors,[],"Page errors");
 }finally{if(publicCtx)await publicCtx.close();if(previewCtx)await previewCtx.close();await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
