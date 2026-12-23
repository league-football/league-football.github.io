// Real GoTrue accounts and password sessions, on localhost with fake identities only.
import assert from 'node:assert/strict';
import {createHmac,randomUUID} from 'node:crypto';
import fs from 'node:fs';
const origin='http://127.0.0.1:9999',secret=process.env.PGRST_JWT_SECRET;
if(process.env.SEASON2_HTTP_GOTRUE!=='disposable'||process.env.SEASON2_HTTP_TEST_DB!=='disposable'||secret!=='synthetic-local-only-jwt-secret-at-least-32-characters')throw Error('Explicit local-only Auth test configuration required');
const b64=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
const jwtHeader=b64({alg:'HS256',typ:'JWT'}),jwtPayload=b64({role:'service_role',aud:'authenticated',iss:'supabase',iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+3600});
const message=jwtHeader+'.'+jwtPayload,adminToken=message+'.'+createHmac('sha256',secret).update(message).digest('base64url');
let ready=false;for(let i=0;i<60;i++){try{const r=await fetch(origin+'/health',{signal:AbortSignal.timeout(2000)});if(r.ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,500))}assert.ok(ready,'GoTrue local health');
async function post(path,body,token){const res=await fetch(origin+path,{method:'POST',signal:AbortSignal.timeout(10000),headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});const payload=await res.json();if(!res.ok)throw Error(`${path} ${res.status}: ${payload.msg||payload.message||payload.error_description||payload.error_code||'request failed'}`);return payload;}
const users=[];
for(let i=1;i<=6;i++){
 const email=`league-qa-${i}@example.invalid`,password=`Synthetic-${randomUUID()}-A1!`,manager=i===1||i===5;
 const user=await post('/admin/users',{email,password,email_confirm:true,app_metadata:{league_admin:manager},user_metadata:i===2?{league_admin:true}:{}},adminToken);
 assert.ok(user.id,'created local test identity');
 const login=await post('/token?grant_type=password',{email,password});
 const token=login.access_token,claims=JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString('utf8'));
 assert.equal(claims.sub,user.id);assert.equal(claims.role,'authenticated');assert.equal(claims.app_metadata.league_admin,manager);assert.ok(claims.session_id);if(i===2)assert.equal(claims.user_metadata.league_admin,true);
 users.push({uid:user.id,sid:claims.session_id,token,email,password});
}
assert.equal(new Set(users.map(x=>x.uid)).size,6);assert.equal(new Set(users.map(x=>x.sid)).size,6);
fs.writeFileSync('/tmp/season2-gotrue-identities.json',JSON.stringify(users),{mode:0o600,flag:'wx'});
console.log('PASS six independently password-authenticated synthetic GoTrue identities and distinct sessions; two admin app_metadata claims and ordinary user metadata cannot grant admin.');
