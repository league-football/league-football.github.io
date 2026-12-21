const {chromium}=require('playwright'), fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const root=process.cwd(),origin='https://account-test.invalid';
const mock=`window.supabase={createClient:()=>({auth:{getUser:async()=>({data:{user:{id:location.search.includes('player')?'player':'admin',email:'test@example.invalid',app_metadata:{}}}}),onAuthStateChange:()=>({}),signOut:async()=>({})},rpc:async(name,p)=>window.__testRPC(name,p)})};`;
let refs,players,actions;
const timing={recruitment_open:false,recruitment_opens_at:'2026-12-20T00:00:00Z',recruitment_closes_at:'2026-12-25T00:00:00Z',server_now:'2026-12-26T00:00:00Z'};
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css'};
function server(isAdmin,name,p){const op=p?.op,args=p?.args||{},success=data=>({data}),deny={error:{code:'42501',message:'denied'}};
 if(name==='league_player_account_v1')return success(isAdmin?{admin:true,linked:false,requests:[]}:{linked:true,profile:{name:'بازیکن آزمایشی',team:'A'},teams:[],contracts:[],requests:[],fixtures:[]});
 if(name==='league_player_enroll_admin')return success({players:[],can_issue:false,reviewer_configured:true});
 if(name==='league_assistant_identity_v1')return success({});
 if(name==='league_calls_feed')return success([]);
 if(name==='league_referee_appeal_v1')return success({items:[],fixtures:[],cards:[]});
 if(name==='league_account_manage_v1'&&isAdmin){
  if(op==='list_referees')return success({items:refs,...timing});
  if(op==='list_players')return success({items:players});
  if(args.confirm!==true)return deny;
  const item=(op.endsWith('_referee')?refs:players).find(x=>x.id===args.id);
  if(!item)return deny;actions.push(op);
  if(op==='suspend_referee')item.suspended=true;else if(op==='restore_referee')item.suspended=false;else item.status=op==='suspend_player'?'suspended':op==='remove_player'?'removed':'active';
  return success({status:item.status});
 }
 if(name==='league_referee_application_v1'){
  if(op==='mine')return success({status:'none',...timing,eligible:true});
  if(!isAdmin)return deny;
  const item=refs.find(x=>x.id===args.id); if(!item)return deny;
  if(op==='approve'&&args.consent){item.status='approved';item.can_approve=false;}
  else if(op==='reject'&&args.decision)item.status='rejected';else if(op==='revoke'&&args.decision)item.status='revoked';else return deny;
  actions.push(op);return success({status:item.status});
 }
 return deny;
}
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox']});
 try{for(const width of [320,390,768,1440]){
 refs=[{id:'a',name:'داور آزمایشی اول',status:'approved'},{id:'b',name:'داور آزمایشی دوم',status:'pending',can_approve:true,letter:'نامه آزمایشی'},{id:'c',name:'داور آزمایشی سوم',status:'pending',can_approve:true}];
 players=[{id:'d',name:'علی نمونه',team:'A',status:'active'},{id:'e',name:'رضا نمونه',team:'B',status:'active'}];actions=[];
 const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce',colorScheme:'dark'}); const admin=await context.newPage(), player=await context.newPage();let errors=[];
 for(const [page,isAdmin] of [[admin,true],[player,false]]){
  page.on('pageerror',e=>errors.push(e.message));
  await page.exposeFunction('__testRPC',(name,p)=>server(isAdmin,name,p));
  await page.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname==='cdn.jsdelivr.net')return r.fulfill({body:mock,contentType:'application/javascript'});
   if(u.origin!==origin)return r.abort(); const f=path.resolve(root,u.pathname.slice(1)+(u.pathname.endsWith('/')?'index.html':''));
   if(!f.startsWith(root+path.sep))return r.abort();
   if(fs.existsSync(f)&&fs.statSync(f).isFile())return r.fulfill({body:fs.readFileSync(f),contentType:types[path.extname(f)]||'application/octet-stream'});
   if(u.pathname.endsWith('.webp'))return r.fulfill({body:Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7','base64'),contentType:'image/gif'});return r.abort();
  });
 }
 await admin.goto(origin+'/account/');await admin.locator('[data-role=admin]').click();await admin.getByText('🚩 پنل داوری و فراخوان عضویت',{exact:true}).click();
 const ref=admin.locator('#accountRefereePanel');await ref.locator('[data-account-id=a]').waitFor();
 assert.equal(await ref.locator('#refDeadlineForm').count(),0);
 assert.equal(await admin.locator('#calls form').count(),1);
 assert.equal(await admin.locator('#calls [name=sync]').isChecked(),false);
 assert.ok(await ref.getByText(/وضعیت ثبت‌نام:/).isVisible());
 assert.equal(await ref.locator('[data-account-id=a] summary').innerText(),'داور آزمایشی اول\nتأیید');
 assert.equal(await ref.locator('[data-account-id=a] [data-account-action=revoke]').isVisible(),false);
 if(width===390||width===1440){
   await ref.locator('[data-account-id=a]>summary').click();
   await admin.locator('#ordinaryPlayerFold>summary').click();
   await admin.locator('#managePlayerSearch').fill('علی');
   await admin.locator('[data-account-id=d]>summary').click();
   fs.mkdirSync('qa-evidence',{recursive:true});await admin.screenshot({path:'qa-evidence/account-management-'+width+'.png',fullPage:true});
   await ref.locator('[data-account-id=a]>summary').click();await admin.locator('#ordinaryPlayerFold>summary').click();
 }
 const choose=async (id,op,reason='')=>{const row=admin.locator('[data-account-id="'+id+'"]');if(!await row.evaluate(e=>e.open))await row.locator('summary').click();await row.locator('[data-account-action='+op+']').click();const form=row.locator('.account-action-confirm form');if(reason)await form.locator('textarea').fill(reason);await form.locator('[name=confirm]').check();const old=await form.elementHandle();await form.locator('button').first().click();await admin.waitForFunction(el=>!el.isConnected,old);};
 await choose('a','suspend_referee','تست تعلیق');await ref.locator('[data-account-id=a] .account-state').filter({hasText:'موقتاً حذف شده'}).waitFor();
 await choose('a','restore_referee');await ref.locator('[data-account-id=a] .account-state').filter({hasText:'تأیید'}).waitFor();
 await choose('b','approve');await ref.locator('[data-account-id=b] .account-state').filter({hasText:/^تأیید$/}).waitFor();
 await choose('c','reject','رد آزمایشی');await ref.locator('[data-account-id=c] .account-state').filter({hasText:'رد شده'}).waitFor();
 await choose('a','revoke','حذف آزمایشی');await ref.locator('[data-account-id=a] .account-state').filter({hasText:'غیرفعال شده'}).waitFor();
 await admin.locator('#ordinaryPlayerFold>summary').click();await admin.locator('#managePlayerSearch').fill('علي');assert.equal(await admin.locator('[data-account-id=d]').isVisible(),true);assert.equal(await admin.locator('[data-account-id=e]').isVisible(),false);
 await choose('d','suspend_player','تست تعلیق');await admin.locator('[data-account-id=d] .account-state').filter({hasText:'موقتاً حذف شده'}).waitFor();
 assert.equal(await admin.locator('#managePlayerSearch').inputValue(),'علي');
 await choose('d','restore_player');await admin.locator('[data-account-id=d] .account-state').filter({hasText:'فعال'}).waitFor();
 await choose('d','remove_player','تست حذف');await admin.locator('[data-account-id=d] .account-state').filter({hasText:/^حذف شده$/}).waitFor();
 assert.deepEqual(actions,['suspend_referee','restore_referee','approve','reject','revoke','suspend_player','restore_player','remove_player']);
 await player.goto(origin+'/account/?player=1');await player.locator('[data-role=player]').waitFor();assert.equal(await player.locator('[data-role=admin]').count(),0);assert.equal(await player.locator('#ordinaryPlayerFold').count(),0);assert.equal(await player.locator('#calls').count(),0);
 assert.equal(await admin.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);assert.deepEqual(errors,[]);
 // Capture collapsed fixture list with actual rendered UI; never production identities.
 await admin.locator('#managePlayerSearch').fill('');

 console.log('PASS browser width',width);await context.close();
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
