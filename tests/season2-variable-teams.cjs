const {spawn}=require('node:child_process'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const origin='http://127.0.0.1:8731',server=spawn('python3',[path.resolve('qa-preview/league-preview-mobile/start.py'),'8731','--no-browser'],{stdio:'ignore'});
(async()=>{for(let i=0;i<60;i++){try{if((await fetch(origin)).ok)break}catch{}await new Promise(r=>setTimeout(r,200))}
 const b=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']}: {});try{for(const width of [320,390,768,1440])for(const count of [5,6]){
 const ctx=await b.newContext({viewport:{width,height:900},serviceWorkers:'block'}),p=await ctx.newPage(),outbound=[],errors=[],missing=[];
 p.on('pageerror',e=>errors.push(String(e)));p.on('response',r=>{if(r.status()>=400&&r.url().startsWith(origin))missing.push(r.status()+' '+r.url())});await p.route('**/*',r=>{if(new URL(r.request().url()).origin!==origin){outbound.push(r.request().url());return r.abort()}return r.continue()});
 await p.goto(origin+'/?demoRole=player&demoTeams='+count+'#dashboard');
 await p.waitForFunction(n=>document.querySelectorAll('#dashboardStandings .pro-race-card').length===n,count,{timeout:30000});
 assert.ok((await p.locator('#heroBadges').innerText()).includes('فصل آزمایشی '+count+' تیمی'));
 await p.evaluate(()=>location.hash='players');await p.locator('#playersPage.active').waitFor();
 assert.equal(await p.locator('#teamFilter option').count(),count+1);
 const names=await p.locator('#teamFilter option').evaluateAll(nodes=>nodes.map(x=>x.value));
 for(const name of names.slice(1)){await p.locator('#teamFilter').selectOption(name);assert.equal(await p.locator('#playersGrid [data-profile]').count(),3)}
 await p.evaluate(()=>location.hash='news');await p.locator('#newsPage.active').waitFor();
 assert.equal(await p.locator('#newsList [data-news-key="static:season-start-1405"]').count(),1);
 await p.evaluate(()=>location.hash='dashboard');await p.locator('#dashboardPage.active').waitFor();
 await p.locator('#lnNoticeSummary').getByText(/اطلاعیه آغاز فصل جدید لیگ فوتبال/).waitFor({state:'attached',timeout:15000});
 await p.evaluate(()=>location.hash='notices');await p.locator('#noticesPage.active').waitFor();
 await p.locator('#lnOfficialNewsList').getByText(/اطلاعیه آغاز فصل جدید لیگ فوتبال/).waitFor({timeout:15000});
 for(const route of ['table','matches','teams','contracts','seasons','analytics']){await p.evaluate(k=>location.hash=k,route);await p.waitForFunction(k=>document.querySelector('.page.active')?.id===k+'Page',route);assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+3),'overflow '+route+' '+width+' '+count)}
 assert.deepEqual(errors,[]);assert.deepEqual(outbound,[]);assert.deepEqual(missing,[]);await ctx.close();console.log('PASS actual isolated UI',count,'teams',width);
 }}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.kill());