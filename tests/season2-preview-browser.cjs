const {spawn}=require('node:child_process'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),origin='http://127.0.0.1:8732';
const server=spawn('python3',['-m','http.server','8732','--bind','127.0.0.1'],{cwd:root,stdio:'ignore'});
(async()=>{for(let i=0;i<80;i++){try{if((await fetch(origin)).ok)break}catch{}await new Promise(r=>setTimeout(r,150))}
 const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']}: {});
 try{for(const width of [320,390,768,1440])for(const teams of [5,6]){
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'}),page=await context.newPage(),errors=[],outbound=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/*',r=>{if(new URL(r.request().url()).origin!==origin){outbound.push(r.request().url());return r.abort()}return r.continue()});
  await page.goto(origin+'/experimental/season2-preview/');
  await page.locator('#teamCount').selectOption(String(teams));
  assert.equal(await page.locator('#standings tr').count(),teams);
  assert.match(await page.locator('#seasonStatus').innerText(),new RegExp(teams+' تیم'));
  assert.match(await page.locator('#releaseStatus').innerText(),/انتشار مسدود/);
  assert.match(await page.locator('#lifecycle').innerText(),/فعال‌سازی/);
  assert.match(await page.locator('#contractState').innerText(),/expiring/);
  assert.match(await page.locator('#reportState').innerText(),/submitted/);
  await page.locator('#role').selectOption('manager');
  assert.equal(await page.locator('#notifications li').count(),2);
  await page.locator('#role').selectOption('guest');
  assert.equal(await page.locator('#notifications li').count(),1);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+3),true,'overflow '+width);
  assert.deepEqual(errors,[]);assert.deepEqual(outbound,[]);
  await context.close();console.log('PASS synthetic season2 preview',teams,'teams',width);
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.kill());