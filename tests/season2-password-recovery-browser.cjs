const {spawn}=require('node:child_process'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const origin='http://127.0.0.1:8785',root=path.resolve('qa-preview/league-preview-mobile');
const server=spawn('python3',['-m','http.server','8785','--bind','127.0.0.1'],{cwd:root,stdio:'ignore'});let browser;
(async()=>{
 for(let i=0;i<60;i++){try{if((await fetch(origin)).ok)break}catch{}await new Promise(r=>setTimeout(r,150))}
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
 for(const width of [390,1440]){
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'}),p=await context.newPage(),outbound=[],errors=[];
  p.on('pageerror',e=>errors.push(String(e)));await p.route('**/*',r=>{if(new URL(r.request().url()).origin!==origin){outbound.push(r.request().url());return r.abort()}return r.continue()});
  await p.goto(origin+'/account/?demoRole=manager&demoTeams=4&demoPasswordRecovery=1');
  await p.getByText('بررسی حساب‌ها و صدور کد اتصال',{exact:false}).click();
  await p.getByText('بازیابی رمز حساب فعال',{exact:false}).click();
  const issue=p.locator('#issueRecoveryCode');await issue.locator('[name=player_id]').selectOption('demo-p1');await issue.locator('[name=consent]').check();await issue.getByRole('button',{name:'صدور کد بازیابی'}).click();
  await p.locator('#recoveryCodeBox').waitFor();assert.equal(await p.locator('#recoveryCode').innerText(),'a'.repeat(56));
  await p.goto(origin+'/account/?demoRole=manager2&demoTeams=4&demoPasswordRecovery=1');await p.getByText('بررسی حساب‌ها و صدور کد اتصال',{exact:false}).click();
  assert.equal(await p.locator('#issueRecoveryCode').count(),0);
  await p.goto(origin+'/account/?demoRole=public&demoTeams=4&demoPasswordRecovery=1');
  await p.getByRole('button',{name:'بازیابی رمز با کد',exact:true}).click();
  const f=p.locator('#recoverPassword');await f.locator('[name=code]').fill('a'.repeat(56));await f.locator('[name=password]').fill('synthetic-new-pass!');await f.locator('[name=confirm]').fill('synthetic-new-pass!');await f.locator('[name=consent]').check();await f.getByRole('button',{name:'تغییر رمز',exact:true}).click();
  await p.getByText('رمز جدید ثبت شد و نشست‌های قبلی پایان یافتند.',{exact:false}).waitFor();
  await p.getByRole('button',{name:'بازیابی رمز با کد',exact:true}).click();await f.locator('[name=code]').fill('a'.repeat(56));await f.locator('[name=password]').fill('synthetic-new-pass!');await f.locator('[name=confirm]').fill('synthetic-new-pass!');await f.locator('[name=consent]').check();await f.getByRole('button',{name:'تغییر رمز',exact:true}).click();await p.getByText('کد نامعتبر، مصرف‌شده یا منقضی است.',{exact:false}).waitFor();
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+3));assert.deepEqual(errors,[]);assert.deepEqual(outbound,[]);await context.close();console.log('PASS isolated recovery manager issue, second manager denied, one-time redemption at width',width);
 }
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();server.kill()});
