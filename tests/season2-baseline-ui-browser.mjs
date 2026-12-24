import assert from 'node:assert/strict';import {chromium} from 'playwright';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
try {
 const page=await browser.newPage({viewport:{width:390,height:844}});
 await page.route('http://127.0.0.1:8765/**',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><main id="root"></main>'}));
 await page.goto('http://127.0.0.1:8765/');await page.addScriptTag({path:process.env.BASELINE_UI_PATH||new URL('../league-season-core-ui.js',import.meta.url).pathname});
 await page.evaluate(()=>{
 let draft={id:'s',title:'Synthetic season',status:'ready',revision:7,teams:[{id:'t',name:'Synthetic',playerIds:['p1','p2']}],rules:{}};let initial=null;window.calls=[];
 const client={rpc:async(name,args)=>{window.calls.push({name,args});
  if(name==='league_season_core_catalog')return {data:{snapshotRevision:1,seasons:[draft],players:[{id:'p1',name:'Existing'},{id:'p2',name:'New'}]}};
  if(name==='league_season_core_action')return {data:draft};
  if(name==='league_performance_baseline_status_v1')return {data:{seasonId:'s',revision:draft.revision,missing:initial===null?1:0,rows:[{playerId:'p1',tier:5,source:'inherited'},{playerId:'p2',tier:initial,source:initial===null?'missing':'explicit'}]}};
  if(name==='league_performance_baseline_set_v1'){if(args.expected_revision!==draft.revision)return {error:{message:'stale'}};initial=args.tier_arg;draft={...draft,revision:draft.revision+1};return {data:true};}
  return {error:{message:'unexpected'}};
 }};window.LeagueSeasonCoreUI.mount({root:document.getElementById('root'),client,isManager:true});
 });
 await page.locator('select[name=pick]').selectOption('s');
 const inherited=page.locator('[data-player-baseline=p1]'),fresh=page.locator('[data-player-baseline=p2]'),activate=page.getByText('فعال‌سازی رسمی فصل',{exact:true});
 await inherited.getByText(/غیرقابل تغییر/).waitFor();assert.equal(await inherited.locator('select').count(),0);
 assert.equal(await activate.isDisabled(),true);
 await fresh.locator('select[name=initialTier]').selectOption('4');await fresh.getByText('ثبت ارزش اولیه',{exact:true}).click();
 await page.getByText('ارزش اولیه بازیکن ثبت شد.',{exact:true}).waitFor();assert.equal(await activate.isEnabled(),true);
 const call=await page.evaluate(()=>window.calls.find(x=>x.name==='league_performance_baseline_set_v1'));assert.deepEqual(call.args,{sid:'s',pid:'p2',tier_arg:4,expected_revision:7});
 await page.setViewportSize({width:1440,height:900});assert.equal(await fresh.locator('select').inputValue(),'4');assert.equal(await inherited.locator('select').count(),0);
 console.log('PASS synthetic draft manager baseline display, immutable inherited tier, explicit new tier exact revision, activation gate and responsive DOM.');
} finally {await browser.close()}
