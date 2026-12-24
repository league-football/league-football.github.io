const {spawn}=require('node:child_process'),path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict'),pw=require('playwright');
const engine=process.env.BROWSER||'chromium',root=path.resolve('qa-preview'),out=path.resolve('qa-preview-evidence');
const origins=['http://127.0.0.1:8731','http://127.0.0.1:8732'];
const servers=['mobile','laptop'].map((name,i)=>spawn('python3',[path.join(root,'league-preview-'+name,'start.py'),String(8731+i),'--no-browser'],{stdio:'ignore'}));
const evidence=[];
const ready=async url=>{for(let i=0;i<30;i++){try{if((await fetch(url)).ok)return}catch{}await new Promise(r=>setTimeout(r,200))}throw Error('preview server failed: '+url)};
(async()=>{
  fs.mkdirSync(out,{recursive:true});
  await Promise.all(origins.map(ready));
  const browser=await pw[engine].launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}: {})});
  try{
    for(const width of [320,390,768,1440]){
      const origin=origins[width<=390?0:1];
      const ctx=await browser.newContext({viewport:{width,height:900},colorScheme:'dark',serviceWorkers:'block',reducedMotion:'reduce'}),p=await ctx.newPage(),errors=[],outbound=[],missing=[];
      p.on('pageerror',e=>{errors.push(String(e));console.error('PAGE ERROR',String(e))});
      p.on('response',r=>{if(r.status()>=400&&r.url().startsWith(origin))missing.push(r.status()+' '+r.url())});
      await p.route('**/*',r=>{if(new URL(r.request().url()).origin!==origin){outbound.push(r.request().url());console.error('BLOCKED EXTERNAL',r.request().url());return r.abort()}return r.continue()});
      await p.goto(origin+'/preview-launch.html');
      await p.frameLocator('iframe').locator('#dashboardPage.active #dashboardStandings .pro-race-card').first().waitFor({state:'attached',timeout:20000});
      await p.goto(origin+'/?demoRole=player#dashboard');
      await p.locator('#dashboardPage.active #dashboardStandings .pro-race-card').first().waitFor({state:'attached',timeout:20000});
      await p.locator('#dashboardPage.active').waitFor({state:'visible'});
      if(width===390||width===1440)await p.screenshot({path:path.join(out,engine+'-'+width+'-dashboard.png'),fullPage:true});
      const routes=[];
      for(const key of ['table','matches','teams','players','profile/demo-p1','team/'+encodeURIComponent('۸/۱'),'contracts','transfers','market','news','draw','rules','support','analytics','settings','notices','seasons','polls','gallery']){
        await p.evaluate(k=>{location.hash=k},key);
        const base=key.split('/')[0],expected=({team:'teamDetailPage',profile:'profilePage',settings:'appSettingsPage'})[base]||base+'Page';
        await p.waitForFunction(([k,id])=>location.hash==='#'+k&&document.querySelector('.page.active')?.id===id,[key,expected]);
        await p.waitForTimeout(100);
        const info=await p.evaluate(()=>({page:document.querySelector('.page.active')?.id,over:document.documentElement.scrollWidth-innerWidth}));
        assert.ok(info.page,'no page '+key);assert.ok(info.over<=3,'horizontal overflow '+width+' '+key+' '+info.over);
        routes.push({key,page:info.page});
      }
      await p.goto(origin+'/account/?demoRole=player#referee');await p.getByText(/مهلت درخواست عضویت در تیم داوری به پایان رسیده است/).waitFor();
      assert.equal(await p.locator('#refApply').count(),0);
      if(width===390||width===1440)await p.screenshot({path:path.join(out,engine+'-'+width+'-player-closed.png'),fullPage:true});
      await p.goto(origin+'/account/?demoRole=manager');await p.locator('summary').filter({hasText:'پنل داوری و فراخوان عضویت'}).click();await p.locator('#accountRefereePanel h3').waitFor();
      assert.equal(await p.locator('#refDeadlineForm').count(),0);
      await p.locator('#calls').locator('..').locator(':scope > summary').click();
      const f=p.locator('#calls form'),local=delta=>new Date(Date.now()+delta+210*60000).toISOString().slice(0,16),from=local(-3600000),to=local(3600000);
      await f.locator('[name=d0]').fill(from.slice(0,10));await f.locator('[name=t0]').fill(from.slice(11));
      await f.locator('[name=d1]').fill(to.slice(0,10));await f.locator('[name=t1]').fill(to.slice(11));
      await f.locator('[name=sync]').check();await f.locator('button').click();await p.getByRole('button',{name:'ثبت فراخوان و انتشار خبر'}).click();await p.locator('#calls output').getByText('فراخوان در اخبار ثبت شد.').waitFor();await p.getByText(/وضعیت ثبت‌نام: باز/).waitFor();
      if(width===390||width===1440)await p.screenshot({path:path.join(out,engine+'-'+width+'-manager.png'),fullPage:true});
      await p.goto(origin+'/account/?demoRole=player#referee');await p.locator('#refApply').waitFor();await p.locator('#refApply textarea').fill('نامه ساختگی');await p.locator('#refApply input[type=checkbox]').check();await p.locator('#refApply button').click();await p.locator('#refLetter').waitFor();await p.locator('#refSend').click();await p.locator('#withdrawRef').waitFor();
      await p.goto(origin+'/account/?demoRole=manager');await p.locator('summary').filter({hasText:'پنل داوری و فراخوان عضویت'}).click();await p.locator('[data-account-id="demo-player"]>summary').click();await p.locator('[data-account-id="demo-player"] [data-account-action=approve]').click();await p.locator('.account-action-confirm input[name=confirm]').check();await p.locator('.account-action-confirm form button').first().click();await p.locator('[data-account-id="demo-player"] .account-state').filter({hasText:/^تأیید$/}).waitFor();
      await p.goto(origin+'/account/?demoRole=captain');await p.locator('[data-role=captain]').click();await p.locator('#panel h2').first().waitFor();
      await p.goto(origin+'/account/?demoRole=referee#referee');await p.locator('#refereeCenter a[href="/#operations"]').waitFor();
      await p.goto(origin+'/?demoRole=manager#admin');await p.locator('#adminPage.active').waitFor();
      await p.goto(origin+'/?demoRole=referee#operations');await p.locator('#operationsPage.active').waitFor();
      await p.goto(origin+'/assistant/?demoRole=player');await p.locator('#workspace').waitFor({timeout:20000});
      await p.locator('#question').fill('جدول لیگ');await p.locator('#send').click();await p.waitForTimeout(750);
      await p.goto(origin+'/account/?demoRole=player&demoTeams=5&demoNormalized=0');await p.locator('[data-role-group=performance] > summary').click();await p.locator('[data-role-group=performance]').getByText(/امتیاز عملکرد:/).waitFor();assert.match(await p.locator('[data-role-group=performance]').innerText(),/4 میلیون/);
      await p.goto(origin+'/account/?demoRole=referee');await p.locator('[data-role=referee]').click();assert.equal(await p.locator('#matchAppeal').count(),0);await p.locator('[data-role-group=feedback] > summary').click();await p.getByText('اعتراضات تأییدشده توسط مدیر',{exact:true}).waitFor();
      await p.goto(origin+'/statistics/?demoRole=manager&demoTeams=5&demoNormalized=0');await p.locator('#monthlyAnalysis').getByText('بهترین تیم ماه',{exact:true}).waitFor();await p.locator('#monthlyAnalysis').getByText('بهترین داور ماه',{exact:true}).waitFor();
      await p.goto(origin+'/?demoRole=manager&demoTeams=5&demoNormalized=0#match/demo-5/demo-match-1');await p.locator('#matchCenterPage.active').getByText('منتخب‌های مسابقه',{exact:true}).waitFor();assert.match(await p.locator('#matchCenterPage.active').innerText(),/پاس گل/);assert.match(await p.locator('#matchCenterPage.active').innerText(),/بهترین مدافع/);assert.match(await p.locator('#matchCenterPage.active').innerText(),/کارت‌ها/);
      await p.goto(origin+'/archive-1405/');await p.locator('#points').waitFor();
      await p.goto(origin+'/?demoRole=player#dashboard');await p.locator('#dashboardStandings .pro-race-card').first().waitFor({state:'attached'});
      await ctx.setOffline(true);assert.equal(await p.evaluate(()=>navigator.onLine),false);await p.waitForTimeout(150);assert.ok(await p.locator('#dashboardPage').isVisible());await ctx.setOffline(false);
      assert.deepEqual(errors,[],'runtime JS errors');assert.deepEqual(outbound,[],'outbound requests from isolated preview');assert.deepEqual(missing,[],'missing assets');
      evidence.push({browser:engine,width,routes,deadline:'passed',offline:'view remains readable',errors,outbound,missing});
      await ctx.close();console.log('PASS isolated complete preview',engine,width,routes.length,'routes, roles and deadline');
    }
  }finally{await browser.close()}
})().then(()=>{fs.writeFileSync(path.join(out,engine+'.json'),JSON.stringify(evidence,null,2))}).catch(e=>{console.error(e);process.exitCode=1}).finally(()=>servers.forEach(s=>s.kill()));

