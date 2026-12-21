const {spawn}=require('node:child_process'),path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const origin='http://127.0.0.1:8732',out='qa-preview-evidence',server=spawn('python3',['qa-preview/league-preview-laptop/start.py','8732','--no-browser'],{stdio:'ignore'});
const folds=p=>p.locator('#panel > section > details');
const openCalls=async p=>{await p.getByText('🚩 پنل داوری و فراخوان عضویت',{exact:true}).click();await p.getByText('📣 مدیریت فراخوان‌ها',{exact:true}).click()};
const form=p=>p.locator('#calls form');
const status=p=>p.locator('#calls output');
const ready=async()=>{for(let i=0;i<50;i++){try{if((await fetch(origin)).ok)return}catch{}await new Promise(r=>setTimeout(r,200))}throw Error('server unavailable')};
(async()=>{
 await ready();fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}: {})});
 try{for(const width of [320,390,768,1440]){
   const ctx=await browser.newContext({viewport:{width,height:900},timezoneId:'Asia/Tehran',serviceWorkers:'block',reducedMotion:'reduce'}),p=await ctx.newPage(),errors=[],outbound=[],missing=[];
   p.on('pageerror',e=>errors.push(String(e)));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
   p.on('response',r=>{if(r.status()>=400&&r.url().startsWith(origin))missing.push(r.status()+' '+r.url())});await p.route('**/*',r=>{if(new URL(r.request().url()).origin!==origin){outbound.push(r.request().url());return r.abort()}return r.continue()});
   await p.goto(origin+'/account/?demoRole=manager');await folds(p).first().waitFor();assert.equal(await folds(p).count(),4);assert.equal(await p.locator('#panel > section > details[open]').count(),0);
   for(let i=0;i<4;i++){await folds(p).nth(i).locator(':scope > summary').click();assert.ok(await folds(p).nth(i).evaluate(e=>e.open));await folds(p).nth(i).locator(':scope > summary').click();assert.equal(await folds(p).nth(i).evaluate(e=>e.open),false)}
   await folds(p).nth(1).locator(':scope > summary').click();await p.locator('#newIssue').waitFor();await p.locator('#issuePlayer').selectOption('demo-p4');await p.locator('#issueKind').selectOption('existing');await p.locator('#newIssue input[name=consent]').check();await p.locator('#issueButton').click();await p.locator('#issuedCard').waitFor();assert.equal(await p.locator('#newCode').innerText(),'0'.repeat(48));await folds(p).nth(1).locator(':scope > summary').click();
   await openCalls(p);await form(p).waitFor();assert.equal(await form(p).locator('[name=sync]').isChecked(),false);
   assert.equal(await p.locator('.callbox').evaluate(e=>getComputedStyle(e).display),'grid');
   assert.equal(await form(p).locator('[name=d0]').inputValue(),'2026-12-20');
   assert.equal(await form(p).locator('[name=d1]').inputValue(),'2026-12-25');
   const scope=await p.evaluate(async()=>{let x=await window.supabase.createClient().rpc('league_referee_application_v1',{op:'settings'});return x.data});
   await form(p).locator('[name=t0]').fill('09:00');await form(p).locator('[name=t1]').fill('18:00');await form(p).locator('[name=d1]').fill('2026-12-19');await form(p).getByRole('button').click();await status(p).getByText(/پایان باید بعد از شروع/).waitFor();
   await form(p).locator('[name=d1]').fill('2026-12-25');await form(p).getByRole('button').click();await p.locator('#calls canvas').waitFor();assert.equal(await p.locator('#calls canvas').evaluate(c=>c.toDataURL().startsWith('data:image/png;base64,')),true);
   assert.ok(await p.locator('#calls canvas').evaluate(c=>c.width===1080&&c.height===760));
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth<=3),'horizontal overflow '+width);
   if([390,1440].includes(width))await p.screenshot({path:out+'/calls-'+width+'-preview.png',fullPage:true});
   const save=p.getByRole('button',{name:'ثبت فراخوان و انتشار خبر'});await form(p).locator('[name=title]').fill('عنوان تغییر یافته');assert.equal(await save.isVisible(),false);await form(p).locator('[name=title]').fill('عضویت در تیم داوری');await form(p).getByRole('button').click();await save.click();await status(p).getByText('فراخوان در اخبار ثبت شد.').waitFor();
   assert.equal(await p.locator('#calls .history details').count(),1);
   const after=await p.evaluate(async()=>{let x=await window.supabase.createClient().rpc('league_referee_application_v1',{op:'settings'});return x.data});
   assert.equal(after.opens_at,scope.opens_at);assert.equal(after.closes_at,scope.closes_at);
   await p.reload();await openCalls(p);await p.locator('#calls .history summary').waitFor();
   await p.goto(origin+'/account/?demoRole=manager2');await folds(p).nth(1).locator(':scope > summary').click();await p.locator('[data-finalize=demo-p5]').waitFor();await p.locator('[data-finalize=demo-p5] input').check();await p.locator('[data-finalize=demo-p5] button').click();await p.getByText('تأیید نهایی انجام شد و پرونده متصل شد.',{exact:true}).waitFor();await folds(p).nth(1).locator(':scope > summary').click();await openCalls(p);await p.locator('#calls .history summary').waitFor();assert.equal(await p.locator('#calls .history details').count(),1);await form(p).locator('[name=title]').fill('فراخوان آزمایشی دوم');await form(p).locator('[name=t0]').fill('09:00');await form(p).locator('[name=t1]').fill('18:00');await form(p).getByRole('button').click();await p.getByRole('button',{name:'ثبت فراخوان و انتشار خبر'}).click();await status(p).getByText('فراخوان در اخبار ثبت شد.').waitFor();assert.equal(await p.locator('#calls .history details').count(),2);
   await p.goto(origin+'/account/?demoRole=player');await p.getByRole('button',{name:'پنل بازیکن'}).waitFor();assert.equal(await p.locator('#calls').count(),0);assert.equal(await p.locator('[data-role=admin]').count(),0);
   const denied=await p.evaluate(async()=>window.supabase.createClient().rpc('league_calls_publish',{item:{title:'unauthorized'}}));assert.equal(denied.error.code,'42501');
   await p.goto(origin+'/?demoRole=public#news');await p.locator('#callsNews canvas').first().waitFor();assert.equal(await p.locator('#callsNews canvas').count(),2);assert.ok(await p.locator('#callsNews').getByText(/مدیریت لیگ فوتبال/).first().isVisible());
   if([390,1440].includes(width))await p.screenshot({path:out+'/calls-'+width+'-news.png',fullPage:true});
   const meaningful=errors.filter(e=>!e.includes('service worker'));
   assert.deepEqual(meaningful,[],'console errors');assert.deepEqual(outbound,[],'external requests');assert.deepEqual(missing,[],'missing assets');
   console.log('PASS',width,'3 collapsible panels, invalid date, preview, publish, no schedule change, persisted, two managers, synthetic invitation and review, player denied, news poster; zero console/network errors');await ctx.close();
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.kill());

