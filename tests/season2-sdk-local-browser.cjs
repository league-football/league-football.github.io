const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname,'..');
const pages = ['index.html','account/index.html','assistant/index.html','statistics/index.html'];
const tags = pages.map(file => {
  const match=fs.readFileSync(path.join(root,file),'utf8').match(/<script\b[^>]*src="(\/vendor\/supabase-[0-9.]+\.js)"[^>]*><\/script>/);
  assert(match,file+' must load the same-origin SDK');
  return match[0];
});
(async()=>{
 const server=http.createServer((req,res)=>{
   const u=new URL(req.url,'http://localhost');
   if(u.pathname.startsWith('/vendor/')){
      const f=path.join(root,u.pathname);
      if(!fs.existsSync(f)){res.writeHead(404);return res.end();}
      res.setHeader('content-type','application/javascript');return res.end(fs.readFileSync(f));
   }
   const i=Number(u.searchParams.get('i')||0);
   res.setHeader('content-type','text/html');
   if(u.pathname==='/repro'){
     return res.end('<html><head><script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0"></script></head><body>original</body></html>');
   }
   res.end('<!doctype html><html><head>'+tags[i]+'</head><body>test</body></html>');
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 let browser;
 try {
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
  const base='http://127.0.0.1:'+server.address().port;
  for(const width of [390,1440]){
   const page=await browser.newPage({viewport:{width,height:900}});
   const external=[];
   await page.route('**/*',route=>{
      if(!route.request().url().startsWith(base+'/')){external.push(route.request().url());return route.abort();}
      return route.continue();
   });
   await page.goto(base+'/repro');assert.equal(await page.evaluate(()=>typeof window.supabase),'undefined');assert.equal(external.length,1);
   external.length=0;
   for(let i=0;i<pages.length;i++){
    await page.goto(base+'/?i='+i);
    const result=await page.evaluate(async()=>{
       const sdk=window.supabase;
       if(typeof sdk?.createClient!=='function')return {loaded:false};
       const client=sdk.createClient('https://preview-backend.invalid','synthetic-public-key',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
       const {data,error}=await client.auth.getSession();
       return {loaded:true,authReady:!error&&data.session===null,rpc:typeof client.rpc==='function'};
    });
    assert.deepEqual(result,{loaded:true,authReady:true,rpc:true},pages[i]);assert.equal(external.length,0);
    console.log('PASS',width,pages[i], 'same-origin SDK, anonymous auth, RPC API, no external request');
   }
   await page.close();
  }
 } finally {await browser?.close();server.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
