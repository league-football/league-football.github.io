const {spawn}=require('node:child_process'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const origin='http://127.0.0.1:8799',demo=process.env.SPECIAL_PREVIEW_DIR||path.resolve('qa-preview/league-preview-mobile');const server=spawn('python3',['-m','http.server','8799','--bind','127.0.0.1'],{cwd:demo,stdio:'ignore'});let browser;
(async()=>{for(let i=0;i<60;i++){try{if((await fetch(origin)).ok)break}catch{}await new Promise(r=>setTimeout(r,150))}browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
for(const width of [390,1440]){
const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'}),p=await context.newPage(),outbound=[],errors=[];p.on('pageerror',e=>errors.push(String(e)));await p.route('**/*',r=>{if(new URL(r.request().url()).origin!==origin){outbound.push(r.request().url());return r.abort()}return r.continue()});
await p.goto(origin+'/?demoRole=manager&demoTeams=4&demoNormalized=1&demoSpecialFinals=1#matches');
let final=p.locator('#schedule8Azar [data-special="cup-final"]'),supercup=p.locator('#schedule8Azar [data-special="supercup"]');
await final.waitFor({timeout:15000});assert.equal(await supercup.getByText('برنده فینال جام حذفی',{exact:true}).count(),1);assert.equal(await final.locator('form').count(),1);assert.equal(await supercup.locator('form').count(),0);
const section=final.locator('..');assert.equal(await section.locator(':scope > .match-center-entry').count(),2);assert.equal(await section.locator(':scope > article[data-special]').count(),2);assert.equal(await section.locator(':scope > *').nth(2).getAttribute('data-special'),'cup-final');assert.equal(await section.locator(':scope > *').nth(3).getAttribute('data-special'),'supercup');assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+3));
await final.locator('.pro-match-head').click();await p.locator('#matchCenterContent').getByRole('heading',{name:'۸/۳ — ۸/۱'}).waitFor();assert.ok((await p.locator('#matchCenterContent').innerText()).includes('تعیین نشده'));assert.ok((await p.locator('#matchCenterContent').innerText()).includes('۱۵ دقیقه'));await p.getByRole('button',{name:'بازگشت به مسابقات'}).click();await final.waitFor();
await supercup.locator('[data-special-detail]').click();await p.locator('#matchCenterContent').getByRole('heading',{name:'برنده فینال جام حذفی — ۸/۲'}).waitFor();assert.ok((await p.locator('#matchCenterContent').innerText()).includes('۲۵ دقیقه'));await p.getByRole('button',{name:'بازگشت به مسابقات'}).click();await final.waitFor();
await section.screenshot({path:path.resolve(__dirname,'../special-finals-manager-'+width+'.png')});
await final.locator('[name=homeScore]').fill('1');await final.locator('[name=awayScore]').fill('1');await final.locator('[name=homePenalties]').fill('4');await final.locator('[name=awayPenalties]').fill('3');p.once('dialog',d=>d.accept());await final.locator('button[type=submit]').click();
await supercup.getByText('تیم ۸/۳',{exact:true}).waitFor();await p.locator('#lnResultsList [data-special="cup-final"]').getByText(/برنده: ۸\/۳/).waitFor({state:"attached"});assert.equal(await supercup.locator('form').count(),1);
const resultHref=await p.locator('#lnResultsList [data-special="cup-final"] [data-special-detail]').getAttribute('href');assert.equal(resultHref,'#match/1405-2/special-cup-final');await p.goto(origin+'/?demoRole=manager&demoTeams=4&demoNormalized=1&demoSpecialFinals=1'+resultHref);await p.locator('#matchCenterContent').getByText(/برنده: ۸\/۳/).waitFor();assert.ok((await p.locator('#matchCenterContent').innerText()).includes('۴ – ۳'));
const dn=p.locator('#matchCenterContent .tfk-special-detail-penalties');assert.equal(await dn.count(),1);assert.equal(await dn.evaluate(e=>e.previousElementSibling.tagName),'STRONG');
await p.goto(origin+'/?demoRole=manager&demoTeams=4&demoNormalized=1&demoSpecialFinals=1#matches/results');
const scored=p.locator('#lnResultsList [data-special="cup-final"]');await scored.locator('.tfk-special-penalties').waitFor();
for(const theme of ['light','dark']){
 await p.evaluate(t=>document.documentElement.dataset.theme=t,theme);
 const result=await scored.evaluate(el=>{const a=el.querySelector('.tfk-special-main-score'),b=el.querySelector('.tfk-special-penalties'),ap=a.getBoundingClientRect(),bp=b.getBoundingClientRect();return {main:a.textContent,pen:b.textContent,below:bp.top>=ap.bottom-1,small:parseFloat(getComputedStyle(b).fontSize)<parseFloat(getComputedStyle(a).fontSize),readable:getComputedStyle(b).color===getComputedStyle(a).color,overflow:document.documentElement.scrollWidth>innerWidth+3}});
 assert.ok(result.below&&result.small&&result.readable&&!result.overflow,JSON.stringify({width,theme,result}));assert.ok(result.pen.includes('۴ – ۳'));
}


await p.goto(origin+'/?demoRole=manager&demoTeams=4&demoNormalized=1&demoSpecialFinals=1'+resultHref);
await p.getByRole('button',{name:'ویرایش نتیجه و جزئیات',exact:true}).click();
const editor=p.locator('form[data-special-editor]');await editor.waitFor();
assert.equal(await editor.locator('[name=homeScore]').inputValue(),'1');assert.equal(await editor.locator('[name=homePenalties]').inputValue(),'4');
await editor.locator('[name=homeScore]').fill('2');await editor.locator('[name=awayScore]').fill('1');await editor.locator('[name=awayScore]').blur();
assert.equal(await editor.locator('[data-goal-row=home]').count(),2);await editor.locator('[data-goal-row=home] [data-scorer]').first().selectOption({index:1});await editor.locator('[data-goal-row=home] [data-assist]').first().selectOption('none');
await editor.locator('[name=cardsKnown]').check();await editor.locator('[name=bestPlayer]').selectOption({index:1});p.once('dialog',d=>d.accept());await editor.getByRole('button',{name:'ذخیره اصلاحات رسمی'}).click();await p.locator('#matchCenterContent').getByText('نتیجه رسمی: 2 – 1',{exact:true}).waitFor();assert.equal(await p.locator('.tfk-special-detail-penalties').count(),0);
assert.ok((await p.locator('#matchCenterContent').innerText()).includes('بدون کارت ثبت شد'));
await p.goto(origin+'/?demoRole=public&demoTeams=4&demoNormalized=1&demoSpecialFinals=1'+resultHref);
await p.locator('#matchCenterContent').getByText('نتیجه رسمی: 2 – 1',{exact:true}).waitFor();assert.equal(await p.getByRole('button',{name:'ویرایش نتیجه و جزئیات',exact:true}).count(),0);
await p.goto(origin+'/?demoRole=public&demoTeams=4&demoNormalized=1&demoSpecialFinals=1#matches');await supercup.waitFor();assert.equal(await supercup.locator('form').count(),0);assert.equal(await supercup.getByText('تیم ۸/۳',{exact:true}).count(),1);assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+3));await supercup.screenshot({path:path.resolve(__dirname,'../special-finals-public-'+width+'.png')});
assert.deepEqual(errors,[]);assert.ok(outbound.length===0);await context.close();console.log('PASS isolated integrated schedule, order, manager-only result, TBD winner update, public display',width);
}})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();server.kill()});
