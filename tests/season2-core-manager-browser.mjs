import assert from 'node:assert/strict';import {chromium} from 'playwright-core';import {fileURLToPath} from 'node:url';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
try {
 const page=await browser.newPage({viewport:{width:390,height:844}});
 await page.route('http://127.0.0.1:8765/**',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><main id="root"></main>'}));
 await page.goto('http://127.0.0.1:8765/');
 await page.addScriptTag({path:fileURLToPath(new URL('../league-season-core-ui.js',import.meta.url))});
 await page.evaluate(()=>{
 window.calls=[];window.saved=null;
 const client={rpc:async(name,body)=>{
  window.calls.push({name,body});
  if(name==='league_season_core_catalog')return {data:{snapshotRevision:7,seasons:window.saved?[window.saved]:[],players:Array.from({length:6},(_,i)=>({id:'p'+(i+1),name:'بازیکن '+(i+1),team:'قدیمی'}))}};
  if(body.op==='create'){window.saved={...body.args,status:'draft',revision:0};return {data:window.saved};}
  if(body.op==='view')return {data:window.saved};
  if(body.op==='ready'){window.saved={...window.saved,status:'ready',revision:1};return {data:window.saved};}
  if(body.op==='activate')return {error:{message:'Independent release certificate absent or stale'}};
  return {error:{message:'unexpected'}};
 }};
 window.mount=()=>window.LeagueSeasonCoreUI.mount({root:document.getElementById('root'),client,isManager:true});
 window.mount();
 });
 await page.getByText('پیش‌نویس جدید',{exact:true}).click();
 await page.locator('input[name=id]').fill('synthetic');
 await page.locator('input[name=title]').fill('Synthetic season');
 await page.locator('input[name=startDate]').fill('2026-12-23');
 for(let i=0;i<5;i++){await page.getByText('افزودن تیم',{exact:true}).click();const row=page.locator('[data-season-team="'+i+'"]');await row.locator('input[name=id]').fill('t'+(i+1));await row.locator('input[name=name]').fill('Team '+(i+1));await row.locator('input[name=initialBudget]').fill('0');await row.locator('input[name=initialPoints]').fill('0');await row.locator('select[name=roster]').selectOption('p'+(i+1));await row.locator('select[name=captain]').selectOption('p'+(i+1));}
 await page.locator('select[name=contractApproval]').selectOption('any-manager');await page.locator('input[name=contractDurations]').fill('14,season');await page.locator('select[name=oneStepMode]').selectOption('none');await page.locator('input[name=contractApproved]').check();
 await page.getByText('ذخیره پیش‌نویس',{exact:true}).click();
 await page.getByText('عملیات در سرور ثبت شد.',{exact:true}).waitFor();
 let saved=await page.evaluate(()=>window.saved);assert.equal(saved.teams.length,5);assert.equal(saved.teams[0].initialBudget,0);assert.equal(saved.teams[4].captainId,'p5');assert.deepEqual(saved.rules.contractPolicy,{approved:true,approvalMode:'any-manager',durations:['14','season'],oneStepTeamIds:[]});
 page.on('dialog',d=>d.accept());await page.getByText('آماده‌سازی فصل',{exact:true}).click();await page.getByText('فعال‌سازی رسمی فصل',{exact:true}).waitFor();
 await page.getByText('فعال‌سازی رسمی فصل',{exact:true}).click();await page.getByText(/Independent release certificate absent or stale/).waitFor();
 const sent=await page.evaluate(()=>window.calls.find(c=>c.body?.op==='activate').body.args);assert.equal(sent.expectedRevision,1);assert.equal(sent.expectedSnapshotRevision,7);assert.equal(sent.confirm,true);assert.ok(sent.requestKey);
 await page.setViewportSize({width:1440,height:900});assert.equal(await page.getByText('فعال‌سازی رسمی فصل',{exact:true}).count(),1);
 await page.evaluate(()=>window.LeagueSeasonCoreUI.mount({root:document.getElementById('root'),client:{rpc:()=>{throw Error('must not fetch')}},isManager:false}));assert.equal(await page.locator('#root').textContent(),'');
 console.log('PASS synthetic browser manager draft form: five teams, captain, zero values, ready/activation confirmation, server denial, mobile/desktop viewport, no non-manager fetch.');
} finally {await browser.close();}
