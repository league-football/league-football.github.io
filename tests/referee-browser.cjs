const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const pw=require('playwright'),browserName=process.env.BROWSER||'chromium',origin='https://referee-test.invalid',root=process.cwd();
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml'};
let state='none',note='',decision='';
const mockSDK=`window.supabase={createClient:()=>({auth:{getUser:async()=>({data:{user:{id:window.location.search.includes('manager')?'manager':'captain',email:'synthetic@example.invalid',app_metadata:{}}}}),onAuthStateChange:()=>({}),signOut:async()=>({})},rpc:async(name,p)=>window.__testRPC(name,p)})};`;
async function mockRPC(manager,name,p){
 if(name==='league_player_account_v1')return {data:manager?{admin:true,linked:false,requests:[]}:{linked:true,admin:false,captain_team:'A',profile:{name:'بازیکن آزمایشی',team:'A',goals:0,cups:0},fixtures:[],contracts:[],requests:[],teams:['A','B','C']}};
 if(name==='league_player_enroll_admin')return {data:{players:[],can_issue:false,reviewer_configured:true}};
 if(name!=='league_referee_application_v1')return {error:{message:'unmocked'}};
 const op=p.op,args=p.args||{};
 if(op==='mine')return {data:{status:state,decision,referee:state==='approved',registered:state==='approved',eligible:true,captain:true}};
 if(op==='apply'&&!manager&&args.consent){state='pending';note=args.note;decision='';return {data:{status:state}}}
 if(op==='withdraw'&&!manager&&state==='pending'){state='withdrawn';return {data:{status:state}}}
 if(op==='list'&&manager)return {data:{items:['none','withdrawn'].includes(state)?[]:[{id:'00000000-0000-0000-0000-000000000003',name:'بازیکن آزمایشی',team:'A',status:state,note,decision,can_approve:state==='pending'}]}};
 if(op==='approve'&&manager&&args.consent&&state==='pending'){state='approved';return {data:{status:state}}}
 if(op==='revoke'&&manager&&state==='approved'){state='revoked';decision=args.decision;return {data:{status:state}}}
 return {error:{code:'42501',message:'test denied'}};
}
(async()=>{const browser=await pw[browserName].launch({headless:true});try{
 for(const width of [320,390,768,1440]){
  state='none';note='';decision='';const errors=[];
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
  await p.goto(origin+'/account/');await p.locator('[data-role=referee]').click();
  await p.locator('#refApply').waitFor();
  await p.locator('#refApply textarea').fill('آزمایش درخواست');
  await p.locator('#refApply input[type=checkbox]').check();
  await p.locator('#refApply button').click();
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
  assert.deepEqual(errors,[]);await ctx.close();console.log('PASS',browserName,width,'application, approval, role switch, revocation, layout');
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
