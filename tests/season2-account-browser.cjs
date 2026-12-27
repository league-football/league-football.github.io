const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),origin='https://account-season2-test.invalid';
const mock=`window.supabase={createClient:()=>({auth:{getUser:async()=>({data:{user:{id:location.search.slice(1),email:'test@example.invalid',app_metadata:{}}}}),onAuthStateChange:()=>({}),signOut:async()=>({})},rpc:async(name,p)=>window.__testRPC(name,p)})};`;
const active={id:'contract-active',team:'A',season_id:'s2',status:'signed',effective_status:'expiring',can_request:true,start_date:'2026-12-10',end_date:'2026-12-25',duration:'14',release_clause:3,days_remaining:2,alert_key:'contract-active:2026-12-25'};
const expired={...active,id:'contract-expired',effective_status:'expired',can_request:false,alert_key:null};
let alertRead=false,policyRevision=0;
function server(user,name,p){
 const roles={player:{linked:true},captain:{linked:true,captain_team:'A'},referee:{linked:false},admin:{linked:false,admin:true}};
 const base=roles[user],ok=data=>({data}),deny={error:{code:'42501',message:'denied'}};
 if(name==='league_player_account_v1')return ok({...base,profile:base.linked?{name:'نام تست',team:'A',goals:2,cups:0}:null,contracts:[active,expired],teams:['A','B'],fixtures:[],requests:[]});
 if(name==='league_ops_role')return ok({admin:!!base.admin,referee:user==='referee',captain_team:base.captain_team});
 if(name==='league_season2_account_view_v1'){
  const role=p?.role_arg,ids={player:['player'],captain:['captain','player'],referee:['referee'],admin:['admin']};if(!ids[user].includes(role))return deny;
  const data={role,season_id:'s2',server_day:'2026-12-23',contracts:[],fixtures:[],counts:{},appeals:[]};
  if(role==='player')Object.assign(data,{team:'A',contracts:[{...active,alert_read:alertRead},expired],appeals:[{label:'اعتراض آزمایشی',status:'approved',history:[{status:'pending'}],decision:'پاسخ آزمایشی'}]});
  if(role==='captain')Object.assign(data,{team:'A',team_summary:{budget:42,points:3},counts:{offers:1},contracts:[active]});
  if(role==='referee')Object.assign(data,{referee_active:true,fixtures:[{id:'m1',home:'داوری A',away:'داوری B',status:'scheduled',date:'2026-12-24'}],reports:[]});
  if(role==='admin'){data.counts={referee_applications:1,player_requests:2,reports:3,contracts:4,appeals:5};data.contract_policy={revision:policyRevision,warning_days:policyRevision?7:null};data.appeals=[{id:'a1',label:'اعتراض خصوصی نمونه',can_decide:true,body:'نمونه خصوصی',status:'pending',updated_at:'2026-12-23T10:00:00Z'}];}
  return ok(data);
 }
 if(name==='league_season2_contract_alert_read_v1'){assert.deepEqual(p,{role_arg:'player',alert_key_arg:active.alert_key});alertRead=true;return user==='player'?ok({ok:true}):deny;}
 if(name==='league_season2_contract_policy_v1'){assert.deepEqual(p,{season_id_arg:'s2',expected_revision:0,warning_days_arg:7});policyRevision=1;return user==='admin'?ok({ok:true,revision:1}):deny;}
 if(name==='league_referee_fault_incidents_v1')return ok([{incidentKey:'minute23-card',findingId:'f1'}]);
 if(name==='league_referee_fault_review_v1'){assert.equal(p.source_arg,'legacy');assert.equal(p.payload.incidentKey,'minute23-card');assert.equal(p.payload.faultConfirmed,true);assert.equal(p.payload.decision_arg,'approved');return user==='admin'?ok({ok:true}):deny;}
 if(name==='league_season2_appeal_decision_v1'){assert.deepEqual(p,{appeal_id:'a1',expected_updated_at:'2026-12-23T10:00:00Z',decision_arg:'changes_requested',reason_arg:'دلیل اصلاح آزمایشی'});return user==='admin'?ok({ok:true}):deny;}
 if(name==='league_performance_self_v1')return ok({role:p.role_arg,policyApproved:true,eligible:true,score:82,components:{goals:20},marketValueMillion:4});
 if(name==='league_referee_feedback_v1')return user==='referee'?ok({role:'referee',fixtures:[{fixtureId:'approved-match',home:'داوری الف',away:'داوری ب',date:'2026-12-21',status:'approved'}],findings:[{appealId:'approved-appeal',fixtureId:'approved-match',category:'decision',status:'approved',managerUpheld:true,faultConfirmed:true}]}):deny;
 if(name==='league_assistant_identity_v1')return ok({});
 if(name==='league_referee_appeal_v1')return ok({items:[],cards:[],fixtures:[]});
 if(name==='league_referee_application_v1'||name==='league_referee_recruitment_status_v1'||name==='league_account_manage_v1')return ok({status:'none',items:[],referee:user==='referee',recruitment_open:false,server_now:'2026-12-26T00:00:00Z',recruitment_opens_at:'2026-12-22T00:00:00Z',recruitment_closes_at:'2026-12-25T00:00:00Z'});
 if(name==='league_player_enroll_admin')return ok({players:[],can_issue:false,reviewer_configured:true});
 if(name==='league_calls_feed')return ok([]);
 return deny;
}
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css'};
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox']});
 try{
 for(const width of [390,1440])for(const user of ['player','captain','referee','admin']){
  alertRead=false;policyRevision=0;
  const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'}),page=await ctx.newPage();const errors=[];
  page.on('pageerror',e=>errors.push(String(e.message)));
  await page.exposeFunction('__testRPC',(name,p)=>server(user,name,p));
  await page.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname==='cdn.jsdelivr.net'||(u.origin===origin&&/^\/vendor\/supabase-[0-9.]+\.js$/.test(u.pathname)))return r.fulfill({body:mock,contentType:'application/javascript'});
   if(u.origin!==origin)return r.abort();
   const f=path.resolve(root,u.pathname.slice(1)+(u.pathname.endsWith('/')?'index.html':''));
   if(!f.startsWith(root+path.sep))return r.abort();
   if(fs.existsSync(f)&&fs.statSync(f).isFile())return r.fulfill({body:fs.readFileSync(f),contentType:mime[path.extname(f)]||'application/octet-stream'});return r.abort();});
  await page.goto(origin+'/account/?'+user);
  await page.locator('[data-role='+user+']').click();
  if(user!=='admin'){
   const folds=page.locator('details.role-fold');assert.ok(await folds.count()>=2);
   assert.equal(await page.locator('details.role-fold[open]').count(),0);
   const season=page.locator('details.role-fold[data-role-group=season] > summary');
   await season.focus();await page.keyboard.press('Enter');assert.equal(await page.locator('details.role-fold[data-role-group=season]').evaluate(el=>el.open),true);
   if(user==='player'&&await page.locator('[data-role-group=letter] > summary').count())await page.locator('[data-role-group=letter] > summary').click();
   assert.equal(await page.locator('[data-role-group=other]').count(),0);
  }else assert.equal(await page.locator('details.role-fold').count(),0);

  const panel=page.locator('.season2-account-summary');await panel.getByText('نمای فصل s2',{exact:true}).waitFor();
  if(user==='player'){
   await page.locator('[data-role-group=performance] > summary').click();await page.getByText('امتیاز عملکرد:',{exact:false}).first().waitFor();assert.ok((await page.locator('[data-role-group=performance]').textContent()).includes('4 میلیون تومان'));
   assert.ok(await panel.getByText('هشدار قرارداد',{exact:true}).isVisible());
   await page.locator('#kind').selectOption('release');
   assert.equal(await page.locator('#fields option[value="contract-active"]').count(),1);
   assert.equal(await page.locator('#fields option[value="contract-expired"]').count(),0);
   assert.equal(await page.locator('[data-role=admin]').count(),0);
   await panel.locator('[data-season2-alert]').click();
   await page.waitForFunction(()=>!document.querySelector('[data-season2-alert]'));
   assert.equal(alertRead,true);
   await panel.locator('summary').filter({hasText:'سوابق تصمیم اعتراضات'}).click();assert.ok(await panel.getByText('پاسخ آزمایشی').isVisible());
  }
  if(user==='captain'){assert.ok(await panel.getByText(/بودجه مجازی/).isVisible());assert.ok((await panel.textContent()).includes('۴۲'));assert.equal(await page.locator('[data-role=admin]').count(),0);}
  if(user==='referee'){assert.equal(await page.locator('#matchAppeal').count(),0);await page.locator('[data-role-group=feedback] > summary').click();await page.getByText('خطای داوری توسط مدیر تأیید شد؛ در صورت تصویب سیاست، در امتیاز عملکرد لحاظ می‌شود.',{exact:true}).waitFor();await page.locator('[data-role-group=performance] > summary').click();await page.locator('[data-role-group=performance]').getByText('82',{exact:true}).waitFor();assert.ok(await panel.getByText('وظایف داوری',{exact:true}).isVisible());assert.ok(await panel.getByText('داوری A — داوری B',{exact:true}).isVisible());assert.equal(await page.locator('[data-role=admin]').count(),0);}
  if(user==='admin'){assert.ok(await panel.getByText('اعتراض: ۵',{exact:true}).isVisible());assert.equal(await page.locator('details.admin-fold').count()>=4,true);await panel.getByText('تنظیم هشدار پایان قرارداد',{exact:true}).click();const policy=panel.locator('[data-season2-policy=s2]');await policy.locator('[name=days]').fill('7');await policy.locator('[name=confirm]').check();await policy.locator('button').click();await page.getByText('تنظیم هشدار فصل ثبت شد.',{exact:true}).waitFor();assert.equal(policyRevision,1);await panel.getByText('بررسی خصوصی اعتراضات',{exact:true}).click();const form=panel.locator('[data-season2-appeal=a1]');await form.locator('select').selectOption('changes_requested');await form.locator('textarea').fill('دلیل اصلاح آزمایشی');await form.locator('button').click();await page.getByText('تصمیم اعتراض ثبت شد؛ هیچ نتیجه مسابقه تغییر نکرد.',{exact:true}).waitFor();await panel.getByText('بررسی خصوصی اعتراضات',{exact:true}).click();const approved=panel.locator('[data-season2-appeal=a1]');await approved.locator('[name=decision]').selectOption('approved');await approved.locator('[name=fault]').check();await approved.locator('datalist option[value=minute23-card]').waitFor({state:'attached'});await approved.locator('[name=faultIncident]').fill('minute23-card');await approved.locator('[name=reason]').fill('تأیید خطای آزمایشی');await approved.locator('button').click();await page.getByText('تصمیم اعتراض ثبت شد؛ هیچ نتیجه مسابقه تغییر نکرد.',{exact:true}).waitFor();}
  assert.deepEqual(errors,[]);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await ctx.close();
  console.log('PASS account page role',user,width);
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

