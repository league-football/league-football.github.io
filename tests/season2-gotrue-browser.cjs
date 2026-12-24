// Real account entry through the browser + real local GoTrue/PostgREST, no production traffic.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),{createHmac}=require('node:crypto'),{chromium}=require('playwright');
if(process.env.SEASON2_HTTP_GOTRUE!=='disposable'||process.env.SEASON2_HTTP_TEST_DB!=='disposable'||process.env.PGRST_JWT_SECRET!=='synthetic-local-only-jwt-secret-at-least-32-characters')throw Error('Explicit disposable Auth stack required');
const root=path.resolve(__dirname,'..'),origin='http://127.0.0.1:8123',prod='https://tzcmwolpvoygelavuxwz.supabase.co';
const sdk=path.join(root,'node_modules/@supabase/supabase-js/dist/umd/supabase.js');assert.ok(fs.existsSync(sdk));
const users=JSON.parse(fs.readFileSync('/tmp/season2-gotrue-identities.json','utf8'));
const b64=x=>Buffer.from(JSON.stringify(x)).toString('base64url'),body=b64({alg:'HS256',typ:'JWT'})+'.'+b64({role:'anon',exp:Math.floor(Date.now()/1000)+3600});
const anonKey=body+'.'+createHmac('sha256',process.env.PGRST_JWT_SECRET).update(body).digest('base64url');
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.json':'application/json','.woff2':'font/woff2'};
const reqs=[];
const server=http.createServer((req,res)=>{
 const p=new URL(req.url,origin),api=p.pathname.match(/^\/(auth|rest)\/v1(\/.*)$/);
 if(api){const [,area,sub]=api;reqs.push({area,path:sub,method:req.method});const headers={...req.headers};delete headers.host;delete headers.origin;delete headers.referer;const up=http.request({hostname:'127.0.0.1',port:area==='auth'?9999:3000,path:sub+p.search,method:req.method,headers},r=>{res.writeHead(r.statusCode,r.headers);r.pipe(res)});up.on('error',()=>{res.writeHead(502);res.end('Local QA API unavailable')});req.pipe(up);return}
 if(req.method!=='GET'){res.writeHead(405);res.end();return}
 if(p.pathname==='/__qa_supabase_sdk.js'){res.writeHead(200,{'content-type':'application/javascript'});fs.createReadStream(sdk).pipe(res);return}
 const f=path.resolve(root,'.'+p.pathname+(p.pathname.endsWith('/')?'index.html':''));if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404);res.end();return}
 const ext=path.extname(f);res.setHeader('content-type',mime[ext]||'application/octet-stream');
 if(['.html','.js','.css'].includes(ext)){let text=fs.readFileSync(f,'utf8').replaceAll(prod,origin).replaceAll('sb_publishable_hMB2y-crpSpao8340NlDTQ_XrzVu_0j',anonKey);if(ext==='.html')text=text.replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@[^"']+/g,'/__qa_supabase_sdk.js');res.end(text)}else fs.createReadStream(f).pipe(res);
});
(async()=>{await new Promise(r=>server.listen(8123,'127.0.0.1',r));const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 try{for(const width of [390,1440])for(const [i,role] of [[1,'admin'],[2,'player'],[3,'captain'],[4,'referee'],[5,'admin']]){
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'}),page=await context.newPage(),errors=[],external=[],start=reqs.length;page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',r=>{if(new URL(r.request().url()).origin===origin)return r.continue();external.push(new URL(r.request().url()).origin);return r.abort()});
  await page.goto(origin+'/account/');const form=page.locator('#login');await form.waitFor();await form.locator('[name=email]').fill(users[i-1].email);await form.locator('[name=password]').fill(users[i-1].password);await form.locator('button').click();
  try{await page.locator('#logout').waitFor({timeout:15000})}catch(e){throw Error(`Local browser sign-in role ${role}/${i} failed: ${await page.locator('#status').textContent()}`)}
  assert.equal(await page.locator('[data-role=admin]').count(),role==='admin'?1:0,'admin button limited to actual managers');assert.equal(await page.locator('[data-role=captain]').count(),role==='captain'?1:0,'captain button limited to assigned captain');
  await page.locator('[data-role='+role+']').click();if(role!=='admin')await page.locator('[data-role-group=season] > summary').click();await page.locator('.season2-account-summary').getByText('نمای فصل s2',{exact:true}).waitFor({timeout:15000});
  assert.ok(reqs.slice(start).some(x=>x.area==='auth'&&x.path==='/token'&&x.method==='POST'),'real password auth request');assert.ok(reqs.slice(start).some(x=>x.path==='/rpc/league_season2_account_view_v1'),'real role RPC request');assert.deepEqual(errors,[]);assert.ok(!external.some(x=>x.includes('.supabase.co')),'no hosted API traffic');assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no document overflow');
  console.log('PASS disposable GoTrue browser account UI',role,i,width);await context.close();
 }}finally{await browser.close();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e.message);server.close();process.exitCode=1});
