const {chromium}=require('playwright'),assert=require('node:assert/strict');
const origin='https://league-football.github.io';
const safe=new Set(['get_league','league_market_view','league_ops_role','league_news_pins_feed_v1','league_calls_feed','league_referee_recruitment_status_v1','league_notices','league_sport_records','league_seasons_list','league_season_view','league_polls_view','league_gallery_view','league_contracts_view','league_value_history','league_review_view','league_assistant_identity_v1']);
(async()=>{const b=await chromium.launch();try{for(const width of [390,1440]){
const ctx=await b.newContext({viewport:{width,height:900},serviceWorkers:'block'}),p=await ctx.newPage(),errors=[],feeds=[],blocked=[];
p.on('pageerror',e=>errors.push(String(e)));
p.on('response',async r=>{if(r.url().includes('/rpc/league_news_pins_feed_v1')&&r.request().method()==='POST'){try{const v=await r.json();feeds.push({status:r.status(),valid:Array.isArray(v.items),count:v.items?.length})}catch{feeds.push({status:r.status(),valid:false})}}});
await p.route('**/*',r=>{const req=r.request(),u=new URL(req.url());if(['GET','HEAD','OPTIONS'].includes(req.method())||(req.method()==='POST'&&u.hostname.endsWith('.supabase.co')&&u.pathname.startsWith('/rest/v1/rpc/')&&safe.has(u.pathname.split('/').pop())))return r.continue();blocked.push(u.pathname);return r.abort()});
const resp=await p.goto(origin+'/?liveqa='+Date.now()+'#news',{waitUntil:'domcontentloaded',timeout:45000});assert.ok(resp?.ok(),'public site HTTP error');
await p.locator('#newsList [data-news-key="static:season-start-1405"]').waitFor({state:'attached',timeout:45000});
assert.equal(await p.locator('#leaguePinnedNews').count(),1);
assert.ok(await p.evaluate(()=>!!window.LeagueNewsPins),'pin script missing');
assert.equal(await p.locator('.league-news-actions').count(),0,'guest saw manager action');
await p.waitForFunction(()=>document.querySelector('#newsPage')?.classList.contains('active'));
for(let i=0;i<40&&!feeds.length;i++)await p.waitForTimeout(250);
assert.ok(feeds.some(x=>x.status===200&&x.valid),'live pin feed unavailable');
for(const route of ['dashboard','table','news']){await p.evaluate(x=>location.hash=x,route);await p.waitForFunction(x=>document.querySelector('#'+x+'Page')?.classList.contains('active'),route);assert.equal(await p.locator('#leaguePinnedNews').count(),1);const h=p.locator('#leaguePinnedNews');if(await h.isVisible())assert.ok(await h.evaluate(e=>e.scrollWidth<=e.clientWidth+3));}
console.log('PASS live news and navigation',width,'feed',JSON.stringify(feeds));
for(const path of ['/account/','/assistant/','/archive-1405/']){const n=feeds.length;const res=await p.goto(origin+path+'?liveqa='+Date.now(),{waitUntil:'domcontentloaded',timeout:45000});assert.ok(res?.ok(),path+' HTTP error');await p.waitForFunction(()=>!!window.LeagueNewsPins);assert.equal(await p.locator('[data-public-pin-host]').count(),1);for(let i=0;i<40&&feeds.length===n;i++)await p.waitForTimeout(250);assert.ok(feeds.slice(n).some(x=>x.status===200&&x.valid),path+' pin feed unavailable');assert.equal(await p.locator('.league-news-actions').count(),0);const h=p.locator('[data-public-pin-host]');if(await h.isVisible())assert.ok(await h.evaluate(e=>e.scrollWidth<=e.clientWidth+3));console.log('PASS live',width,path,'feed',JSON.stringify(feeds.slice(n)));}
console.log('LIVE runtime errors',JSON.stringify(errors),'blocked non-read requests',JSON.stringify(blocked));assert.deepEqual(errors,[]);await ctx.close();
}}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});