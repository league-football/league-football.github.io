// Generic, opt-in Web Push. No message payload or student information is sent.
// No third-party SDK: P-256 signing via Web Crypto and Web Push over HTTPS.
const SITE='https://league-football.github.io';
const project=Deno.env.get('SUPABASE_URL')||'';
const service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'';
const encoder=new TextEncoder();
const b64=(a:Uint8Array)=>btoa(String.fromCharCode(...a)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const unb64=(s:string)=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));
function safeEndpoint(raw:unknown): URL | null {
 if(typeof raw!=='string'||raw.length>2048||!/^https:\/\//.test(raw)||/[\s\\#]/.test(raw))return null;
 try{
  const u=new URL(raw);
  if(u.protocol!=='https:'||u.port||u.username||u.password||u.hash||u.pathname==='/'||u.href!==raw)return null;
  if(u.hostname==='fcm.googleapis.com'&&/^\/(?:fcm\/send\/|wp\/)/.test(u.pathname))return u;
  if(u.hostname==='updates.push.services.mozilla.com'&&/^\/wpush\/v[12]\//.test(u.pathname))return u;
  if((u.hostname==='web.push.apple.com'||/^[a-z0-9-]+\.push\.apple\.com$/.test(u.hostname))&&u.pathname.length>8)return u;
  return null;
 }catch{return null}
}
function json(data:unknown,status=200,origin=''){
 const headers:Record<string,string>={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin'};
 if(origin===SITE){headers['Access-Control-Allow-Origin']=SITE;headers['Access-Control-Allow-Methods']='POST,OPTIONS';headers['Access-Control-Allow-Headers']='content-type,apikey';}
 return new Response(JSON.stringify(data),{status,headers});
}
async function rpc(action:string,payload:unknown):Promise<any>{
 if(!project||!service)throw Error('server configuration');
 const r=await fetch(project+'/rest/v1/rpc/league_push_internal',{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify({action,payload}),signal:AbortSignal.timeout(10000)});
 if(!r.ok)throw Error('database request');
 return r.json();
}
async function getKeys():Promise<{public:string,private:string}>{
 let keys=await rpc('keys',{});
 if(keys.missing){
  const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
  keys=await rpc('keys',{public:b64(new Uint8Array(await crypto.subtle.exportKey('raw',pair.publicKey))),private:b64(new Uint8Array(await crypto.subtle.exportKey('pkcs8',pair.privateKey)))});
 }
 if(!keys.public||!keys.private)throw Error('key setup');
 return keys;
}
async function send(raw:unknown,keys:{public:string,private:string}):Promise<string>{
 const endpoint=safeEndpoint(raw);if(!endpoint)return 'invalid';
 try{
  const key=await crypto.subtle.importKey('pkcs8',unb64(keys.private),{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
  const header=b64(encoder.encode(JSON.stringify({typ:'JWT',alg:'ES256'})));
  const claims=b64(encoder.encode(JSON.stringify({aud:endpoint.origin,exp:Math.floor(Date.now()/1000)+3600,sub:SITE+'/'})));
  const input=header+'.'+claims;
  const signature=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,encoder.encode(input));
  const token=input+'.'+b64(new Uint8Array(signature));
  // An empty push has no private payload. Redirects are never followed.
  const r=await fetch(endpoint.href,{method:'POST',headers:{Authorization:'vapid t='+token+', k='+keys.public,TTL:'3600',Urgency:'normal'},redirect:'error',signal:AbortSignal.timeout(8000),body:new Uint8Array(0)});
  if(r.ok)return 'sent';
  if(r.status===404||r.status===410)return 'gone';
  if(r.status===429||r.status>=500)return 'retry';
  return 'invalid';
 }catch{return 'retry'}
}
async function readBody(req:Request){
 const reader=req.body?.getReader();if(!reader)throw Error('body');
 let n=0,s='';const decoder=new TextDecoder();
 try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>4096)throw Error('size');s+=decoder.decode(value,{stream:true})}s+=decoder.decode();return JSON.parse(s)}
 finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
}
Deno.serve(async req=>{
 const origin=req.headers.get('origin')||'';
 if(req.method==='OPTIONS')return origin===SITE?new Response(null,{status:204,headers:{'Access-Control-Allow-Origin':SITE,'Access-Control-Allow-Methods':'POST,OPTIONS','Access-Control-Allow-Headers':'content-type,apikey','Access-Control-Max-Age':'600','Vary':'Origin'}}):json({ok:false},403);
 if(req.method!=='POST')return json({ok:false},405,origin);
 try{
  // Cron only: the header is verified through the private RPC before dispatch.
  if(req.headers.has('x-league-dispatch')){
   const secret=req.headers.get('x-league-dispatch')||'';
   if(!/^[a-f0-9]{64}$/.test(secret)||(await rpc('authorize_dispatch',{secret})).allowed!==true)return json({ok:false},403);
   const batch=await rpc('claim',{});
   if(!Array.isArray(batch)||!batch.length)return json({ok:true,sent:0,claimed:0});
   const keys=await getKeys();let sent=0;
   for(let i=0;i<batch.length;i+=5)await Promise.all(batch.slice(i,i+5).map(async (d:any)=>{
    const outcome=await send(d.endpoint,keys);if(outcome==='sent')sent++;
    await rpc('finish',{id:d.id,lease:d.lease,target:d.target,outcome});
   }));
   return json({ok:true,sent,claimed:batch.length});
  }
  if(origin!==SITE)return json({ok:false},403);
  let body:any;try{body=await readBody(req)}catch{return json({ok:false,code:'body'},400,origin)}
  if(!body||typeof body!=='object'||Array.isArray(body))return json({ok:false,code:'body'},400,origin);
  if(body.action==='key'){const keys=await getKeys();return json({ok:true,key:keys.public},200,origin)}
  if(typeof body.token!=='string'||!/^[a-f0-9]{64}$/.test(body.token))return json({ok:false,code:'token'},400,origin);
  if(body.action==='subscribe'){
   if(!safeEndpoint(body.endpoint)||!['all','favorite'].includes(body.preference)||typeof body.favorite!=='string'||body.favorite.length>32)return json({ok:false,code:'invalid'},400,origin);
   const result=await rpc('subscribe',{token:body.token,endpoint:body.endpoint,preference:body.preference,favorite:body.favorite});
   return json(result,result.ok?200:result.code==='rate'?429:409,origin);
  }
  if(body.action==='unsubscribe'){const result=await rpc('unsubscribe',{token:body.token});return json({ok:result.ok===true},200,origin)}
  if(body.action==='test'){
   const d=await rpc('test',{token:body.token});
   if(!d.ok)return json({ok:false,code:d.code},d.code==='rate'?429:404,origin);
   const result=await send(d.endpoint,await getKeys());
   return json({ok:result==='sent',code:result},result==='sent'?200:502,origin);
  }
  return json({ok:false,code:'unknown'},400,origin);
 }catch{return json({ok:false,code:'unavailable'},503,origin)}
});
