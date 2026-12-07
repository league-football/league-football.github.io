import assert from 'node:assert/strict';
import {normalizeUsername,renameUsername} from '../supabase/functions/player-username-change/core.mjs';
const suffix='@league-player.example.com',id='synthetic-player',password='not-a-real-user-password';
const user={id,email:'p-abcdef0123456789'+suffix,email_confirmed_at:'confirmed',app_metadata:{league_player_alias:true}};
let updateCalls=0;
function deps(overrides={}){return {getUser:async()=>({data:{user}}),view:async()=>({data:{linked:true}}),verifyPassword:async(email,p)=>({data:{user:p===password?user:null}}),update:async(uid,attrs)=>{updateCalls++;assert.equal(uid,id);assert.deepEqual(Object.keys(attrs).sort(),['email','email_confirm']);assert.equal(attrs.email_confirm,true);return {data:{user:{...user,email:attrs.email}}}},...overrides}}
for(let i=0;i<1000;i++){
 const n='player_'+i,body={username:' '+n.toUpperCase()+' ',password};
 assert.equal(normalizeUsername(body.username),n);
 assert.equal((await renameUsername(body,'synthetic-token',deps())).body.username,n);
 assert.equal((await renameUsername(body,'synthetic-token',deps({update:async()=>({error:{code:'email_exists'}})}))).status,409);
 assert.equal((await renameUsername({...body,password:'incorrect'},'synthetic-token',deps())).status,401);
 assert.equal((await renameUsername(body,'synthetic-token',deps({view:async()=>({data:{linked:false}})}))).status,403);
 assert.equal((await renameUsername(body,'synthetic-token',deps({getUser:async()=>({data:{user:{...user,app_metadata:{}}}})}))).status,403);
 assert.equal((await renameUsername(body,'synthetic-token',deps({verifyPassword:async()=>({data:{user:{id:'another'}}})}))).status,401);
}
for(const bad of ['admin','ADMIN','support','p-abcdef0123456789','ab','a'.repeat(25),'a..b','a-_b','a-b-','1abc','abc@foo.com','نام','a b','a/b','a😀b','__proto__',null,7]){
 assert.equal(normalizeUsername(bad),null);assert.equal((await renameUsername({username:bad,password},'token',deps())).status,400);
}
assert.equal((await renameUsername({username:'valid_user',password},'',deps())).status,400);
assert.equal((await renameUsername({username:'valid_user',password:'x'.repeat(73)},'token',deps())).status,400);
for(let i=0;i<1000;i++){
 const body={username:'collision_'+i,password},email=body.username+suffix;
 const opaque=async()=>({error:{code:'unexpected_failure'}});
 const same=async()=>({data:{user}});
 assert.equal((await renameUsername(body,'synthetic-token',deps({update:opaque,getCurrent:same,isTaken:async()=>({data:true})}))).status,409);
 assert.equal((await renameUsername(body,'synthetic-token',deps({update:opaque,getCurrent:same,isTaken:async()=>({data:false})}))).status,503);
 assert.equal((await renameUsername(body,'synthetic-token',deps({update:opaque,getCurrent:async()=>({data:{user:{...user,email}}})}))).status,200);
}
assert.equal(updateCalls,1000);
console.log('PASS 7000+ deterministic username validation, authorization, reauthentication and collision simulations');
