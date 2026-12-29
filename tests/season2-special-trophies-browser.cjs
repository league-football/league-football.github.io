const {spawn}=require('node:child_process'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const origin='http://127.0.0.1:8782',demo=process.env.TROPHY_PREVIEW_DIR||path.resolve('qa-preview/league-preview-mobile');
const server=spawn('python3',['-m','http.server','8782','--bind','127.0.0.1'],{cwd:demo,stdio:'ignore'});let browser;
(async()=>{for(let i=0;i<60;i++){try{if((await fetch(origin)).ok)break}catch{}await new Promise(r=>setTimeout(r,150))}
browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
for(const width of [390,1440]){
const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'}),p=await context.newPage(),outbound=[],errors=[];p.on('pageerror',e=>errors.push(String(e)));await p.route('**/*',r=>{if(new URL(r.request().url()).origin!==origin){outbound.push(r.request().url());return r.abort()}return r.continue()});
const qs='?demoRole=public&demoTeams=4&demoNormalized=1&demoSpecialTrophies=1';
await p.goto(origin+'/'+qs+'#team/'+encodeURIComponent('۸/۱'));await p.locator('[data-special-honor="demo:cup-final"]').waitFor({timeout:15000});
assert.equal(await p.locator('[data-special-honor="demo:supercup"]').count(),0);
assert.ok(await p.locator('#teamDetailContent').innerText().then(s=>s.includes('قهرمانی جام حذفی')));
assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+3));
await p.goto(origin+'/'+qs+'#team/'+encodeURIComponent('۸/۲'));await p.locator('[data-special-honor="demo:supercup"]').waitFor();
assert.equal(await p.locator('[data-special-honor="demo:cup-final"]').count(),0);
await p.goto(origin+'/'+qs+'#profile/demo-p1');await p.locator('#profileContent [data-special-honor="demo:cup-final"]').waitFor();assert.equal(await p.locator('#profileContent [data-special-honor="demo:supercup"]').count(),0);assert.equal(await p.locator('#profileContent [data-special-honor]').count(),1);assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+3));
await p.goto(origin+'/'+qs+'#profile/demo-p7');await p.locator('#profileContent').getByRole('heading',{name:'بازیکن نمونه 7',exact:true}).waitFor();assert.equal(await p.locator('#profileContent [data-special-honor]').count(),0);
await p.goto(origin+'/account/?demoRole=player&demoTeams=4&demoNormalized=1&demoSpecialTrophies=1');await p.locator('[data-special-honor="demo:cup-final"]').waitFor({state:'attached'});assert.equal(await p.locator('[data-special-honor="demo:supercup"]').count(),0);
assert.deepEqual(errors,[]);assert.deepEqual(outbound,[]);await context.close();console.log('PASS special trophy team, player and private panel at width',width);
}})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();server.kill()});
