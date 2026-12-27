const {spawn}=require('node:child_process'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const origin='http://127.0.0.1:8767',demo=process.env.CONTRACT_PREVIEW_DIR||path.resolve('qa-preview/league-preview-mobile');
const server=spawn('python3',['-m','http.server','8767','--bind','127.0.0.1'],{cwd:demo,stdio:'ignore'});let browser;
(async()=>{for(let i=0;i<60;i++){try{if((await fetch(origin)).ok)break}catch{}await new Promise(r=>setTimeout(r,150))}
browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
for(const width of [390,1440]){const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'}),p=await context.newPage(),outbound=[],errors=[];p.on('pageerror',e=>errors.push(String(e)));await p.route('**/*',r=>{if(new URL(r.request().url()).origin!==origin){outbound.push(r.request().url());return r.abort()}return r.continue()});
await p.goto(origin+'/?demoRole=manager&demoTeams=4&demoContractWindow=before#contracts');
await p.getByText('مهلت تنظیم قرارداد اولیه تا یکشنبه ۶ دی، ساعت ۲۳:۵۹ است.',{exact:true}).waitFor({timeout:15000});
assert.equal(await p.getByRole('button',{name:'بستن رسمی قراردادهای فصل'}).count(),1);
await p.evaluate(()=>location.hash='market');
await p.locator('#marketStatus').getByText(/نقل‌وانتقالات از ساعت ۰۰:۰۰/).waitFor();
await p.evaluate(()=>location.hash='players');const list=p.locator('[data-market-action=list]').first();await list.waitFor();assert.equal(await list.isDisabled(),true);
assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+3));
await p.goto(origin+'/?demoRole=manager&demoTeams=4&demoContractWindow=after#market');
await p.locator('#marketContent .market-sale-tag').first().waitFor({timeout:15000});assert.match(await p.locator('#marketContent').innerText(),/در لیست فروش/);
await p.evaluate(()=>location.hash='contracts');await p.getByText(/مهلت تنظیم قرارداد اولیه پایان یافت/).first().waitFor();
assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+3));
assert.deepEqual(errors,[]);assert.deepEqual(outbound,[]);await context.close();console.log('PASS full preview before and after contract cutoff, market actions and original season controls',width)}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();server.kill()});
