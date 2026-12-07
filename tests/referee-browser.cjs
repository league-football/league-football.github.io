const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const pw=require('playwright'),browserName=process.env.BROWSER||'chromium',origin='https://referee-test.invalid',root=process.cwd();
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml'};
let state='none',note='',decision='',appeal=null;
const mockSDK=`window.supabase={createClient:()=>({auth:{getUser:async()=>({data:{user:{id:window.location.search.includes('manager')?'manager':'captain',email:'synthetic@example.invalid',app_metadata:{}}}}),onAuthStateChange:()=>({}),signOut:async()=>({})},rpc:async(name,p)=>window.__testRPC(name,p)})};`;
async function mockRPC(manager,name,p){
 if(name==='league_player_account_v1')return {data:manager?{admin:true,linked:false,requests:[]}:{linked:true,admin:true,captain_team:'A',profile:{name:'بازیکن آزمایشی',team:'A',goals:0,cups:0},fixtures:[],contracts:[],requests:[],teams:['A','B','C']}};
 if(name==='league_player_enroll_admin')return {data:{players:[],can_issue:false,reviewer_configured:true}};
 if(name==='league_referee_appeal_v1'&&!manager){if(p.op==='submit')appeal={fixture_id:'past',fixture_label:'A – B',category:p.args.category,body:p.args.body,status:'pending'};return {data:{items:appeal?[appeal]:[],fixtures:appeal?[]:[{id:'past',home:'A',away:'B',date:'2026-12-01'}],cards:[{fixture_label:'A – B',yellow:1,red:false}]}}}
 if(name!=='league_referee_application_v1')return {error:{message:'unmocked'}};
 const op=p.op,args=p.args||{};
 if(op==='mine')return {data:{status:state,decision,referee:state==='approved',registered:state==='approved',eligible:true,captain:!manager,needs_name:manager}};
 if(op==='preview')return {data:{letter:manager?'نامه رسمی · '+args.name+' · مدیر · '+args.note:'نامه رسمی · بازیکن آزمایشی · A · '+args.note}};
 if(op==='apply'&&args.consent&&args.confirmed_letter===(manager?'نامه رسمی · '+args.name+' · مدیر · '+args.note:'نامه رسمی · بازیکن آزمایشی · A · '+args.note)){state='pending';note=args.note;decision='';return {data:{status:state}}}
 if(op==='withdraw'&&!manager&&state==='pending'){state='withdrawn';return {data:{status:state}}}
 if(op==='list'&&manager)return {data:{items:['none','withdrawn'].includes(state)?[]:[{id:'00000000-0000-0000-0000-000000000003',name:'بازیکن آزمایشی',team:'A',status:state,note,decision,can_approve:state==='pending'}]}};
 if(op==='approve'&&manager&&args.consent&&state==='pending'){state='approved';return {data:{status:state}}}
 if(op==='revoke'&&manager&&state==='approved'){state='revoked';decision=args.decision;return {data:{status:state}}}
 return {error:{code:'42501',message:'test denied'}};
}
(async()=>{const browser=await pw[browserName].launch({headless:true});try{
 for(const width of [320,390,768,1440]){
  state='none';note='';decision='';appeal=null;const errors=[];
  const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'});
  const p=await ctx.newPage(),admin=await ctx.newPage();
  for(const [page,isAdmin] of [[p,false],[admin,true]]){
   page.on('pageerror',e=>errors.push(String(e)));
   await page.exposeFunction('__testRPC',(name,args)=>mockRPC(isAdmin,name,args));
   await page.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname==='cdn.jsdelivr.net'&&u.pathname.includes('supabase-js'))return r.fulfill({body:mockSDK,contentType:'application/javascript'});
    if(u.origin!==origin)return r.abort();
    const f=path.resolve(root,u.pathname.slice(1)+(u.pathname.endsWith('/')?'index.html':''));
    if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.abort();
    return r.fulfill({body:fs.readFileSync(f),contentType:types[path.extname(f)]||'application/octet-stream'});});
  }
  await p.goto(origin+'/account/');
  await p.locator('[data-role=player]').waitFor();
  assert.equal(await p.locator('body').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(11, 18, 32)');
  assert.equal(await p.locator('[data-role=player]').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(131, 186, 255)');
  assert.equal(await p.locator('[data-role=admin]').count(),1);
  await p.locator('[data-role=referee]').click();
  await p.locator('#refApply').waitFor();
  assert.equal(await p.locator('#refApply button').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(131, 186, 255)');
  assert.equal(await p.locator('#matchAppeal button').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(131, 186, 255)');
  await p.locator('#matchAppeal').waitFor();await p.locator('#matchAppeal select[name=category]').selectOption('card');await p.locator('#matchAppeal textarea').fill('اعتراض آزمایشی به کارت');await p.locator('#matchAppeal button').click();await p.getByText('کارت و اخطار · اعتراض آزمایشی به کارت',{exact:true}).waitFor();assert.equal(appeal.category,'card');
  await p.locator('#refApply textarea').fill('آزمایش درخواست');
  await p.locator('#refApply input[type=checkbox]').check();
  await p.locator('#refApply button').click();
  await p.locator('#refLetter').waitFor();assert.equal(state,'none');assert.ok((await p.locator('#refLetter').textContent()).includes('آزمایش درخواست'));
  await p.locator('#refSend').click();
  await p.locator('#withdrawRef').waitFor();
  assert.equal(state,'pending');
  await admin.goto(origin+'/account/?manager=1');await admin.locator('[data-ref-approve]').waitFor();
  await admin.locator('[data-ref-approve] input').check();
  await admin.locator('[data-ref-approve] button').click();
  await admin.locator('[data-ref-revoke]').waitFor();
  assert.equal(state,'approved');
  await p.locator('#refresh').click();await p.locator('#refereeCenter a[href="/#operations"]').waitFor();
  assert.equal(await p.locator('[data-role=player]').count(),1);assert.equal(await p.locator('[data-role=captain]').count(),1);
  await p.locator('[data-role=captain]').click();await p.locator('#panel h2').first().waitFor();
  await p.locator('[data-role=referee]').click();await p.locator('#refereeCenter a[href="/#operations"]').waitFor();
  await admin.locator('[data-ref-revoke] textarea').fill('دلیل آزمایشی');
  await admin.locator('[data-ref-revoke] button').click();
  await admin.getByText('دسترسی داوری غیرفعال شده',{exact:true}).waitFor();assert.equal(state,'revoked');
  await p.locator('#refresh').click();await p.locator('#refereeCenter').getByText('دسترسی داوری غیرفعال شده',{exact:true}).waitFor();
  assert.equal(await p.locator('#refereeCenter a[href="/#operations"]').count(),0);
  for(const page of [p,admin])assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'horizontal overflow '+width);
  
  // Run the actual operations renderer with synthetic authorized data, not a separately designed form.
  const source=fs.readFileSync(path.join(root,'league-next-expansion.js'),'utf8');
  const begin=source.indexOf('const opsAppealLabels='),end=source.indexOf('async function refreshOps(',begin);
  assert.ok(begin>=0&&end>begin);
  const tabsStart=source.indexOf('function opsTabs('),tabsEnd=source.indexOf('function opsPitch(',tabsStart);
  const ops=await ctx.newPage();
  await ops.setContent('<!doctype html><html dir="rtl"><meta name="viewport" content="width=device-width, initial-scale=1"><body><div id="opsStatus"></div><div id="opsContent"></div></body></html>');
  await ops.evaluate(({src,tabSrc})=>{
    const pre="const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>\\x22\\x27]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\\x22':'&quot;','\\x27':'&#39;'}[c])),exN=String,opsFixtureLabel=m=>m.home+' – '+m.away,exOptions=(a,v)=>a.map(([k,l])=>'<option value=\"'+esc(k)+'\" '+(String(k)===String(v)?'selected':'')+'>'+esc(l)+'</option>').join('');let opsTab='referee',opsFixture='',opsOwner='u',opsLoading=false;const opsUID=()=> 'u',opsOnPage=()=>true,opsAdminView=()=>'',opsCaptainView=()=>'';let opsData={admin:false,captain_team:'A',referee:true,fixtures:[{id:'own',home:'A',away:'B',status:'scheduled',can_report:true},{id:'neutral',home:'B',away:'C',status:'scheduled',can_report:true}],players:[{id:'a',team:'A',name:'A player'},{id:'b',team:'B',name:'B player'},{id:'c',team:'C',name:'C player'}],assignments:[{fixture_id:'neutral'}],reports:[],appeals:[{id:'a1',fixture_id:'neutral',fixture_label:'B – C',category:'card',status:'pending',can_reply:true}]};function opsAct(action,payload){window.testPayload={action,payload}};";
    (0,eval)(pre+tabSrc+src+';renderOps();');
  },{src:source.slice(begin,end),tabSrc:source.slice(tabsStart,tabsEnd)});
  assert.equal(await ops.locator('#opsFixtureSelect option').count(),1);
  await ops.locator('summary').click();assert.equal(await ops.locator('[data-card-player]').count(),2);
  await ops.locator('[name=home_score]').fill('2');await ops.locator('[name=away_score]').fill('1');
  await ops.locator('[data-card-player=b] [name=card_yellow]').selectOption('2');
  await ops.locator('[data-card-player=c] [name=card_red]').selectOption('true');
  await ops.locator('[data-ops-form=submit_report] button').click();
  assert.deepEqual((await ops.evaluate(()=>window.testPayload)).payload.cards,[{player_id:'b',yellow:2,red:false},{player_id:'c',yellow:0,red:true}]);
  await ops.locator('[data-ops-tab=appeals]').click();
  await ops.locator('[data-ops-form=reply_appeal] textarea').fill('Synthetic referee response');
  await ops.locator('[data-ops-form=reply_appeal] button').click();
  assert.equal((await ops.evaluate(()=>window.testPayload)).action,'reply_appeal');
  assert.equal(await ops.locator('[data-ops-form=decide_appeal]').count(),0);
  state='none';await admin.locator('[data-role=referee]').click();await admin.locator('#refApply input[name=name]').fill('مدیر آزمایشی');await admin.locator('#refApply input[type=checkbox]').check();await admin.locator('#refApply button').click();await admin.locator('#refLetter').waitFor();assert.ok((await admin.locator('#refLetter').textContent()).includes('مدیر آزمایشی'));await admin.locator('#refSend').click();await admin.locator('#withdrawRef').waitFor();assert.equal(state,'pending');
  assert.deepEqual(errors,[]);await ctx.close();console.log('PASS',browserName,width,'application, approval, role switch, revocation, layout');
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
