import assert from 'node:assert/strict';import {chromium} from 'playwright-core';import {readFile} from 'node:fs/promises';import path from 'node:path';
const origin='http://127.0.0.1:8773',root=process.env.CORE_PREVIEW_DIR||path.resolve('qa-preview/league-preview-laptop');const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.woff2':'font/woff2'};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
try {
 for(const n of [5,6]){
  const context=await browser.newContext({viewport:{width:n===5?390:1440,height:900},serviceWorkers:'block'}),page=await context.newPage(),outbound=[];
  await page.route('**/*',async r=>{const u=new URL(r.request().url());if(u.origin!==origin){outbound.push(u.href);return r.abort()}let file=path.join(root,decodeURIComponent(u.pathname));if(u.pathname.endsWith('/'))file=path.join(file,'index.html');try{return r.fulfill({contentType:types[path.extname(file)]||'application/octet-stream',body:await readFile(file)})}catch{return r.fulfill({status:404,body:'Not found'})}});
  page.on('dialog',d=>d.accept());
  await page.goto(origin+'/?demoRole=manager&demoTeams='+n+'#seasons');
  const host=page.locator('#seasonCoreHost');
  await host.getByText('پیش‌نویس جدید',{exact:true}).click();
  await host.locator('input[name=id]').fill('synthetic-'+n);await host.locator('input[name=title]').fill('Synthetic season '+n);
  await host.locator('input[name=startDate]').fill('2026-12-23');
  for(let i=0;i<n;i++){await host.getByText('افزودن تیم',{exact:true}).click();const row=host.locator('[data-season-team="'+i+'"]');await row.locator('input[name=id]').fill('t'+(i+1));await row.locator('input[name=name]').fill('Team '+(i+1));await row.locator('input[name=initialBudget]').fill('0');await row.locator('input[name=initialPoints]').fill('0');await row.locator('select[name=roster]').selectOption('demo-p'+(i+1));await row.locator('select[name=captain]').selectOption('demo-p'+(i+1));}
  for(const [k,v] of Object.entries({minRoster:'1',championTarget:'100',win:'3',draw:'1',loss:'0',competitionFormat:'single round',tieBreakers:'goalDifference',allowedSlots:'2,3,4,5',allowedWeekdays:'0,1,2,3,4,6'}))await host.locator('input[name="'+k+'"]').fill(v);
  for(const [k,v] of Object.entries({budgetCarryover:'none',contractCarryover:'reviewed',suspensionCarryover:'reviewed',legs:'1',penalty:'allowed'}))await host.locator('select[name="'+k+'"]').selectOption(v);
  await host.locator('input[name=approved]').check();
  await host.getByText('ذخیره پیش‌نویس',{exact:true}).click();await host.getByText('عملیات در سرور ثبت شد.',{exact:true}).waitFor();
  assert.equal(await host.locator('[data-season-team]').count(),n);
  await host.getByText('آماده‌سازی فصل',{exact:true}).click();await host.getByText(/explicit rules, roster, captain and initial values required/).waitFor();
  await host.locator('select[name=requireApprovedLineups]').selectOption('yes');
  await host.locator('select[name=awardWeekBasis]').selectOption('season_start');
  await host.locator('input[name=awardPositions]').fill('FW,GK');
  await host.getByText('ذخیره پیش‌نویس',{exact:true}).click();await host.getByText('عملیات در سرور ثبت شد.',{exact:true}).waitFor();
  await host.getByText('آماده‌سازی فصل',{exact:true}).click();await host.getByText(/explicit rules, roster, captain and initial values required/).waitFor();
  await host.locator('select[name=contractApproval]').selectOption('any-manager');await host.locator('input[name=contractDurations]').fill('14,season');await host.locator('select[name=oneStepMode]').selectOption('selected');await host.locator('input[name=oneStepTeamIds]').fill('unknown-team');await host.locator('input[name=contractApproved]').check();
  await host.getByText('ذخیره پیش‌نویس',{exact:true}).click();await host.getByText('عملیات در سرور ثبت شد.',{exact:true}).waitFor();
  await host.getByText('آماده‌سازی فصل',{exact:true}).click();await host.getByText(/explicit rules, roster, captain and initial values required/).waitFor();
  await host.locator('select[name=oneStepMode]').selectOption('none');
  await host.getByText('ذخیره پیش‌نویس',{exact:true}).click();await host.getByText('عملیات در سرور ثبت شد.',{exact:true}).waitFor();
  await host.getByText('آماده‌سازی فصل',{exact:true}).click();await host.getByText('فعال‌سازی رسمی فصل',{exact:true}).waitFor();
  await host.getByText('فعال‌سازی رسمی فصل',{exact:true}).click();await host.getByText(/Independent release certificate absent or stale/).waitFor();
  assert.deepEqual(outbound,[]);await context.close();console.log('PASS actual manager seasons page in isolated preview',n,'teams');
 }
}finally{await browser.close();}
