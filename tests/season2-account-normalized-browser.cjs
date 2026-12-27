const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),origin='https://normalized-accounts-test.invalid';
const sdk=`window.supabase={createClient:()=>({auth:{getUser:async()=>({data:{user:{id:location.search.slice(1),email:'test@example.invalid',app_metadata:{}}}}),onAuthStateChange:()=>({}),signOut:async()=>({})},rpc:async(name,p)=>window.__testRPC(name,p)})};`;
const fixture={id:'m1',date:'2026-12-23',home:'A',away:'B',status:'approved',home_score:2,away_score:1,revision:5};
let calls=[];
function server(user,name,p){
 const roles={player:{linked:true},referee:{linked:false},admin:{linked:false,admin:true}};
 const base=roles[user],ok=data=>({data}),deny={error:{code:'42501',message:'denied'}};
 if(name==='league_player_account_v1')return ok({...base,profile:base.linked?{name:'نام تست',team:'Legacy team',goals:2,cups:0}:null,contracts:[],teams:['A','B'],fixtures:[],requests:[]});
 if(name==='league_ops_role')return ok({admin:!!base.admin,referee:user==='referee'});
 if(name==='league_season2_account_view_v1'){
  if(user!==p.role_arg)return deny;
  const item={id:'a1',fixture_id:'m1',season_id:'s2',label:'مسابقه A — B',category:'result',status:'pending',revision:2,filed_match_revision:5,current_match_revision:5,body:user==='referee'?null:'SECRET PRIVATE TEXT',history:[]};
  const data={normalized:true,role:user,season_id:'s2',server_day:'2026-12-23',team:'A',fixtures:[fixture],contracts:[],reports:[],counts:{},normalized_appeals:[{...item,can_reply:user==='referee',can_decide:user==='admin'}],normalized_appeal_choices:user==='player'?[fixture]:[],referee_active:user==='referee'};
  if(user==='player')data.appeals=[{label:'اعتراض قدیمی',status:'approved',decision:'حفظ شد',history:[]}];
  return ok(data);
 }
 if(name==='league_season2_match_appeal_v2'){calls.push(p);return ok({ok:true});}
 if(name==='league_referee_fault_incidents_v1')return ok([{incidentKey:'minute23-card',findingId:'f1'}]);
 if(name==='league_referee_fault_review_v1'){calls.push({op:'fault',args:p});return ok({ok:true});}
 if(name==='league_referee_appeal_v1')return ok({items:[],cards:[],fixtures:[{id:'legacy',date:'2026-12-01',home:'A',away:'B'}]});
 if(name==='league_assistant_identity_v1')return ok({});
 if(['league_referee_application_v1','league_referee_recruitment_status_v1','league_account_manage_v1'].includes(name))return ok({status:'none',items:[],referee:user==='referee',recruitment_open:false,server_now:'2026-12-26T00:00:00Z',recruitment_opens_at:'2026-12-22T00:00:00Z',recruitment_closes_at:'2026-12-25T00:00:00Z'});
 if(name==='league_player_enroll_admin')return ok({players:[],can_issue:false,reviewer_configured:true});
 if(name==='league_calls_feed')return ok([]);
 return deny;
}
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css'};
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox']});
 try{
 for(const width of [390,1440])for(const user of ['player','referee','admin']){
  calls=[];const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'}),page=await ctx.newPage();const errors=[];
  page.on('pageerror',e=>errors.push(String(e.message)));await page.exposeFunction('__testRPC',(name,p)=>server(user,name,p));
  await page.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname==='cdn.jsdelivr.net'||(u.origin===origin&&/^\/vendor\/supabase-[0-9.]+\.js$/.test(u.pathname)))return r.fulfill({body:sdk,contentType:'application/javascript'});if(u.origin!==origin)return r.abort();const f=path.resolve(root,u.pathname.slice(1)+(u.pathname.endsWith('/')?'index.html':''));if(!f.startsWith(root+path.sep))return r.abort();if(fs.existsSync(f)&&fs.statSync(f).isFile())return r.fulfill({body:fs.readFileSync(f),contentType:mime[path.extname(f)]||'application/octet-stream'});return r.abort();});
  await page.goto(origin+'/account/?'+user);await page.locator('[data-role='+user+']').click();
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
   assert.equal(await page.locator('#matchAppeal').count(),0);
   assert.equal(await page.locator('#kind option[value=appeal_result]').count(),0);
   await panel.getByText('اعتراض مسابقات رسمی فصل',{exact:true}).click();
   const form=panel.locator('[data-normalized-appeal-op=submit]');
   await form.locator('[name=body]').fill('متن اعتراض آزمایشی');await form.locator('button').click();
   await page.getByText('اعتراض یا پاسخ رسمی ثبت شد؛ هیچ نتیجه مسابقه تغییر نکرد.',{exact:true}).waitFor();
   assert.equal(calls[0].op,'submit');assert.equal(calls[0].args.fixtureId,'m1');assert.equal(calls[0].args.expectedMatchRevision,5);assert.ok(calls[0].args.requestKey);
  }
  if(user==='referee'||user==='admin'){
   const heading=user==='referee'?'پاسخ به موضوع اعتراض مسابقات محول‌شده':'مدیریت اعتراض‌های فصل رسمی';
   await panel.getByText(heading,{exact:true}).click();
   assert.equal((await panel.textContent()).includes('SECRET PRIVATE TEXT'),user==='admin');
   const op=user==='admin'?'decide':'reply',form=panel.locator('[data-normalized-appeal-op='+op+']');
   if(user==='admin')await form.locator('[name=decision]').selectOption('changes_requested');
   await form.locator('[name=reason]').fill('پاسخ آزمایشی رسمی');await form.locator('button').click();
   await page.getByText('اعتراض یا پاسخ رسمی ثبت شد؛ هیچ نتیجه مسابقه تغییر نکرد.',{exact:true}).waitFor();
   assert.equal(calls[0].op,op);assert.equal(calls[0].args.expectedRevision,2);assert.equal(calls[0].args.expectedMatchRevision,5);
   if(user==='admin'){await panel.getByText(heading,{exact:true}).click();const approved=panel.locator('[data-normalized-appeal-op=decide]');await approved.locator('[name=decision]').selectOption('approved');await approved.locator('[name=fault]').check();await approved.locator('datalist option[value=minute23-card]').waitFor({state:'attached'});await approved.locator('[name=faultIncident]').fill('minute23-card');await approved.locator('[name=reason]').fill('تأیید خطای آزمایشی');await approved.locator('button').click();await page.getByText('اعتراض یا پاسخ رسمی ثبت شد؛ هیچ نتیجه مسابقه تغییر نکرد.',{exact:true}).waitFor();assert.equal(calls[1].op,'fault');assert.equal(calls[1].args.source_arg,'normalized');assert.equal(calls[1].args.payload.incidentKey,'minute23-card');}

  }
  assert.deepEqual(errors,[]);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await ctx.close();
  console.log('PASS normalized account entry',user,width);
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

