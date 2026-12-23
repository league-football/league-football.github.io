/* Local synthetic comparison. BASELINE_DIR must contain the unmodified commit's preview. */
const {spawn}=require('node:child_process'),path=require('node:path'),{chromium}=require('playwright');
const dirs=[process.env.BASELINE_DIR||'baseline-source/qa-preview/league-preview-mobile','qa-preview/league-preview-mobile'],ports=[8735,8736];let processes=[],browser;
(async()=>{for(let i=0;i<2;i++){processes.push(spawn('python3',[path.resolve(dirs[i],'start.py'),String(ports[i]),'--no-browser'],{stdio:'ignore'}));for(let j=0;j<60;j++){try{if((await fetch('http://127.0.0.1:'+ports[i])).ok)break}catch{}await new Promise(r=>setTimeout(r,200))}}
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});const results=[];
 for(const width of [390,1440])for(const slow of [false,true])for(const variant of [0,1]){
 const origin='http://127.0.0.1:'+ports[variant],context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'}),p=await context.newPage();await p.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 if(slow){const cdp=await context.newCDPSession(p);await cdp.send('Network.enable');await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:150,downloadThroughput:1200000/8,uploadThroughput:600000/8})}
 const rows=[];
 for(let run=0;run<3;run++){const t=Date.now();await p.goto(origin+'/?demoRole=player&demoTeams=6#dashboard');await p.waitForFunction(()=>document.querySelectorAll('#dashboardStandings .pro-race-card').length===6);if(variant)await p.locator('#experience-dashboard .experience-status[data-status=active]').waitFor();rows.push({readyMs:Date.now()-t,...await p.evaluate(()=>{const n=performance.getEntriesByType('navigation')[0];return {requests:performance.getEntriesByType('resource').length,dclMs:Math.round(n.domContentLoadedEventEnd),transfer:performance.getEntriesByType('resource').reduce((n,r)=>n+r.transferSize,0)}})})}
 results.push({width,slow,variant:variant?'candidate':'baseline',rows});await context.close();
 }console.log(JSON.stringify(results,null,2))
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();processes.forEach(x=>x.kill())});
