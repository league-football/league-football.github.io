const {spawn}=require('node:child_process'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const origin='http://127.0.0.1:8768',demo=process.env.CONTRACT_PREVIEW_DIR||path.resolve('qa-preview/league-preview-mobile');
const server=spawn('python3',['-m','http.server','8768','--bind','127.0.0.1'],{cwd:demo,stdio:'ignore'});let browser;
(async()=>{for(let i=0;i<60;i++){try{if((await fetch(origin)).ok)break}catch{}await new Promise(r=>setTimeout(r,150))}
browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
for(const width of [390,1440]){
const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'}),p=await context.newPage(),outbound=[],errors=[];p.on('pageerror',e=>errors.push(String(e)));await p.route('**/*',r=>{if(new URL(r.request().url()).origin!==origin){outbound.push(r.request().url());return r.abort()}return r.continue()});
await p.goto(origin+'/?demoRole=manager&demoTeams=4&demoContractWindow=after&demoTeamExtension=open#contracts');
await p.getByText('مهلت تنظیم قرارداد تیم ۸/۴ تا دوشنبه ۷ دی، ساعت ۲۳:۵۹ است.',{exact:true}).waitFor({timeout:15000});
await p.getByText('مهلت تنظیم قرارداد تیم ۸/۱ تا دوشنبه ۷ دی، ساعت ۸ صبح است.',{exact:true}).waitFor();
assert.equal(await p.getByText(/مهلت عمومی تنظیم قرارداد اولیه پایان یافت/).count(),1);
assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+3));
await p.goto(origin+'/?demoRole=public&demoTeams=4&demoContractWindow=after&demoTeamExtension=open#contracts');await p.getByText(/مهلت تنظیم قرارداد اولیه پایان یافت/).first().waitFor();assert.equal(await p.locator('[data-contract-team-extension]').count(),0);
await p.goto(origin+'/?demoRole=manager&demoTeams=4&demoContractWindow=after&demoTeamExtension=closed#contracts');await p.getByText(/مهلت تنظیم قرارداد اولیه پایان یافت/).first().waitFor();assert.equal(await p.locator('[data-contract-team-extension]').count(),0);
assert.deepEqual(errors,[]);assert.deepEqual(outbound,[]);await context.close();console.log('PASS isolated 8/4 extension private notice before and after own cutoff',width);
}})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();server.kill()});
