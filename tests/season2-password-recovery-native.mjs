import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
if(process.env.TFK_RECOVERY_AUTH_TEST!=='disposable'||!process.env.PGRST_JWT_SECRET?.startsWith('synthetic-local-only'))throw Error('isolated recovery test only');
const base='http://127.0.0.1:9999',secret=process.env.PGRST_JWT_SECRET;
function jwt(role){const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url');const data=enc({alg:'HS256',typ:'JWT'})+'.'+enc({role,iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+3600});return data+'.'+createHmac('sha256',secret).update(data).digest('base64url')}
const service=jwt('service_role'),anon=jwt('anon');
async function call(path,method='GET',body,token=anon){const r=await fetch(base+path,{method,headers:{Authorization:'Bearer '+token,apikey:anon,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});const result=await r.text();return {status:r.status,ok:r.ok,data:result?JSON.parse(result):{}}}
for(let i=0;i<80;i++){try{if((await fetch(base+'/health')).ok)break}catch{}if(i===79)throw Error('local GoTrue unavailable');await new Promise(r=>setTimeout(r,250))}
const email='recovery-captain@league-player.example.com',oldPass='Synthetic-Pass-Before!1',newPass='Synthetic-Pass-After!2';
const created=await call('/admin/users','POST',{email,password:oldPass,email_confirm:true,app_metadata:{league_player_alias:true}},service);assert.ok(created.ok,'synthetic create failed');const uid=created.data.id;
const oldSession=await call('/token?grant_type=password','POST',{email,password:oldPass});assert.ok(oldSession.ok);assert.equal(oldSession.data.user.id,uid);
const generated=await call('/admin/generate_link','POST',{type:'recovery',email},service);assert.ok(generated.ok,'native recovery generation failed');const code=generated.data.hashed_token;assert.match(code,/^[A-Za-z0-9_-]{40,128}$/);
const verified=await call('/verify','POST',{type:'recovery',token_hash:code});assert.ok(verified.ok,'native token verification failed');assert.equal(verified.data.user.id,uid);
const update=await call('/user','PUT',{password:newPass},verified.data.access_token);assert.ok(update.ok,'native password update failed');assert.equal(update.data.id,uid);
const logout=await call('/logout?scope=global','POST',null,verified.data.access_token);assert.ok(logout.ok,'native logout failed');
assert.equal((await call('/verify','POST',{type:'recovery',token_hash:code})).ok,false,'code replay should fail');
assert.equal((await call('/token?grant_type=password','POST',{email,password:oldPass})).ok,false,'old password should fail');
const login=await call('/token?grant_type=password','POST',{email,password:newPass});assert.ok(login.ok);assert.equal(login.data.user.id,uid);assert.equal(login.data.user.app_metadata.league_player_alias,true);
const previous=await call('/token?grant_type=refresh_token','POST',{refresh_token:oldSession.data.refresh_token});assert.equal(previous.ok,false,'old session should not refresh');
console.log('PASS actual disposable GoTrue recovery: code once, same UID and role, new password works, old password and old refresh token denied.');
