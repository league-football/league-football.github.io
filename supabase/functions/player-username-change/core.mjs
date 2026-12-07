// Server-only account rename logic. The Auth database enforces unique email values.
// Existing generated logins and real email accounts remain valid until their owner changes an alias.
const DOMAIN='@league-player.example.com';
const RESERVED=new Set(['admin','administrator','root','support','staff','moderator','league','football','system','superadmin','security','official','manager','null','undefined','www','api','account','login','signup']);
export function normalizeUsername(raw){
 if(typeof raw!=='string')return null;
 const n=raw.trim().toLowerCase();
 return /^[a-z][a-z0-9._-]{2,23}$/.test(n)&&!/[._-]{2}|[._-]$/.test(n)&&!/^p-[0-9a-f]{16}$/.test(n)&&!RESERVED.has(n)?n:null;
}
export async function renameUsername(body,token,deps){
 const name=normalizeUsername(body?.username),password=body?.password;
 if(!token||!name||typeof password!=='string'||!password||new TextEncoder().encode(password).length>72)return {status:400,body:{error:'invalid_input'}};
 const verified=await deps.getUser(token),u=verified?.data?.user;
 if(verified?.error||!u?.id)return {status:401,body:{error:'unauthorized'}};
 if(u.app_metadata?.league_player_alias!==true||!u.email_confirmed_at||!String(u.email||'').endsWith(DOMAIN))return {status:403,body:{error:'not_alias_account'}};
 const role=await deps.view(token);
 if(role?.error||role?.data?.linked!==true)return {status:403,body:{error:'not_linked'}};
 const proof=await deps.verifyPassword(u.email,password);
 if(proof?.error||proof?.data?.user?.id!==u.id)return {status:401,body:{error:'wrong_password'}};
 const email=name+DOMAIN;
 if(email===u.email)return {status:200,body:{ok:true,username:name}};
 // No read-before-write uniqueness check; GoTrue's unique constraint resolves concurrent claims.
 const updated=await deps.update(u.id,{email,email_confirm:true});
 if(updated?.error){
  const code=updated.error.code||'';
  if(code==='email_exists'||code==='user_already_exists')return {status:409,body:{error:'taken'}};
  // A concurrent unique-index violation may be returned as an opaque 500.
  // Inspect the authenticated owner's state and target occupancy without retrying a mutation.
  try{
   const current=await deps.getCurrent(u.id);
   if(current?.data?.user?.id===u.id&&current.data.user.email===email)return {status:200,body:{ok:true,username:name}};
   if(current?.data?.user?.id===u.id&&current.data.user.email===u.email){
    const conflict=await deps.isTaken(email,u.id);
    if(conflict?.data===true&&!conflict.error)return {status:409,body:{error:'taken'}};
   }
  }catch{}
  return {status:503,body:{error:'uncertain'}};
 }
 if(updated?.data?.user?.id!==u.id||updated?.data?.user?.email!==email)return {status:503,body:{error:'uncertain'}};
 return {status:200,body:{ok:true,username:name}};
}
