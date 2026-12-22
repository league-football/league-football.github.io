const fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const source=fs.readFileSync('news-pins.js','utf8'),css=fs.readFileSync('news-pins.css','utf8'),main=fs.readFileSync('index.html','utf8');
const host=main.match(/<section class="league-pinned-news league-pinned-global" id="leaguePinnedNews"[\s\S]*?<\/section>/)[0];
assert.ok(main.indexOf(host)<main.indexOf('id="dashboardPage"'));assert.equal((main.match(/id="leaguePinnedNews"/g)||[]).length,1);
const key='news:12345678-1234-1234-1234-123456789abc',call='call:'+'a'.repeat(32);
const article=(k,t)=>'<article data-news-key="'+k+'" data-news-title="'+t+'" data-news-date="۱۴۰۵/۱۰/۱"><h3>'+t+'</h3><p class="news-text">متن آزمایشی خبر</p></article>';
const fixture='<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>*{box-sizing:border-box}body{background:#102035;color:white;font:14px Tahoma;margin:10px}article{padding:14px;border:1px solid #888;margin:10px 0}.page{display:none}.page.active{display:block}'+css+'</style><body>'+host+'<p id="leaguePinMessage"></p><section class="page active" id="dashboardPage">داشبورد</section><section class="page" id="newsPage"><div id="newsList">'+article(key,'خبر جدید نمونه')+article('static:season-start-1405','آغاز فصل جدید لیگ')+'<article data-news-key="static:referee-recruitment" data-recruitment="true"><h3>داوری</h3></article></div><div id="callsNews">'+article(call,'فراخوان نمونه')+'</div></section><section class="page" id="tablePage">جدول لیگ</section><script src="/news-pins.js"></script></body></html>';
const origin='https://league-football.github.io',now=()=>new Date().toISOString();
let pins=[],role='manager',writes=0;
const rows=()=>pins.map(news_key=>({news_key,pinned_at:now(),expires_at:null,referee_opens_at:null}));
(async()=>{const browser=await chromium.launch();fs.mkdirSync('pin-qa',{recursive:true});try{for(const width of [320,390,768,1440]){
 pins=[];role='manager';writes=0;
 const ctx=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block',reducedMotion:'reduce',hasTouch:width<600}),p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(String(e)));
 await p.route('**/*',async r=>{const u=new URL(r.request().url());if(u.origin===origin){
  if(u.pathname==='/news-pins.js')return r.fulfill({body:source,contentType:'application/javascript; charset=utf-8'});
  if(u.pathname==='/news-pins.css')return r.fulfill({body:css,contentType:'text/css; charset=utf-8'});
  if(u.pathname==='/fixture')return r.fulfill({body:fixture,contentType:'text/html; charset=utf-8'});
  if(['/account/','/assistant/','/archive-1405/'].includes(u.pathname)){const html=fs.readFileSync(u.pathname.slice(1)+'index.html','utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,m=>m.includes('/news-pins.js')?m:'');return r.fulfill({body:html,contentType:'text/html; charset=utf-8'})}
  return r.fulfill({status:200,body:''});
 }if(u.hostname.endsWith('.supabase.co')){const rpc=u.pathname.split('/').pop(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'POST, OPTIONS'};if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers});
 const data=rpc==='league_news_pins_feed_v1'?{server_now:now(),items:rows()}:rpc==='get_league'?{state:{news:[{news_id:key,title:'خبر جدید نمونه',date:'۱۴۰۵/۱۰/۱',text:'متن آزمایشی خبر'}]}}:rpc==='league_calls_feed'?[{news_key:call,title:'فراخوان نمونه',body:'متن فراخوان',created:now()}]:null;
 if(data===null)return r.abort();return r.fulfill({json:data,headers});}return r.abort()});
 await p.exposeFunction('testPinRpc',(n,a)=>{if(n==='league_news_pins_feed_v1')return {data:{server_now:now(),items:rows()}};if(n==='league_news_pin_set_v1'){if(!['manager','manager2'].includes(role))return {error:{code:'42501'}};writes++;pins=pins.filter(x=>x!==a.key_arg);if(a.pinned_arg)pins.unshift(a.key_arg);return {data:a.pinned_arg}};return {error:{code:'unknown'}}});
 await p.goto(origin+'/fixture#news');await p.evaluate(()=>{window.LeagueRefereeNews={status:()=>({status:'ended'})};window.LeagueNewsPins.mount({rpc:(n,a)=>window.testPinRpc(n,a)});window.LeagueNewsPins.sync(true);const show=()=>{document.querySelectorAll('.page').forEach(e=>e.classList.toggle('active',e.id===(location.hash.slice(1)||'dashboard')+'Page'))};window.addEventListener('hashchange',show);show()});
 const a=p.locator('[data-news-key="'+key+'"]'),b=a.locator('.league-pin-toggle');await b.waitFor({state:'attached'});await p.waitForFunction(()=>!document.querySelector('[data-news-key^="news:"] .league-pin-toggle').disabled);
 if(width<600){await a.locator('h3').dispatchEvent('pointerdown',{pointerType:'touch',pointerId:1,clientX:25,clientY:25});await p.waitForTimeout(650);await a.locator('h3').dispatchEvent('pointerup',{pointerType:'touch',pointerId:1});}else await a.locator('h3').click({button:'right'});
 assert.ok(await a.locator('details').evaluate(e=>e.open));await b.click();await p.locator('#leaguePinnedNews [data-pinned-key="'+key+'"]').waitFor();assert.equal(writes,1);
 const preview=p.locator('#leaguePinnedNews [data-pinned-key="'+key+'"] .league-pinned-summary');await preview.waitFor({state:'visible',timeout:5000});assert.equal((await preview.textContent()).trim(),'متن آزمایشی خبر','compact pin must include the exact news summary');
 for(const route of ['dashboard','table','news']){await p.evaluate(x=>location.hash=x,route);assert.ok(await p.locator('#leaguePinnedNews').isVisible());assert.ok(await p.locator('#leaguePinnedNews').evaluate(e=>e.scrollWidth<=e.clientWidth+2))}
 await p.locator('#leaguePinnedNews [data-pinned-key="'+key+'"]').click();await p.waitForFunction(()=>location.hash==='#news');
 assert.ok(await p.locator('[data-recruitment=true] .league-pin-toggle').isDisabled());
 role='manager2';await b.click();await p.locator('#leaguePinnedNews').waitFor({state:'hidden'});assert.equal(writes,2);
 await p.evaluate(()=>window.LeagueNewsPins.sync(false));assert.equal(await p.locator('.league-news-actions').count(),0);role='player';assert.equal((await p.evaluate(()=>window.testPinRpc('league_news_pin_set_v1',{key_arg:'static:season-start-1405',pinned_arg:true}))).error.code,'42501');assert.equal(writes,2);
 pins=[key,'static:season-start-1405',call];
 for(const path of ['/account/','/assistant/','/archive-1405/']){await p.goto(origin+path);const h=p.locator('[data-public-pin-host]');await h.locator('[data-pinned-key="'+key+'"]').waitFor({timeout:10000});assert.equal(await h.locator('[data-pinned-key]').count(),3);assert.equal(await h.locator('[data-pinned-key="'+key+'"]').getAttribute('href'),'/?pinned_news='+encodeURIComponent(key)+'#news');assert.ok(await h.evaluate(e=>e.scrollWidth<=e.clientWidth+2));assert.equal(await p.locator('.league-news-actions').count(),0)}
 if(width===390||width===1440)await p.screenshot({path:'pin-qa/'+width+'.png',fullPage:false});
 assert.deepEqual(errors,[]);await ctx.close();console.log('PASS',width,'pin/unpin, two managers, public denial, cross-page feed, layout');
 }}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});