const DOMAIN='@league-player.example.com';
const reply=(status,body)=>({status,body});
export async function issueRecovery(body,token,deps){
  if(!token||typeof body?.player_id!=='string'||body.player_id.length<1||body.player_id.length>128||body.consent!==true)return reply(400,{error:'invalid_input'});
  const verified=await deps.getUser(token),issuer=verified?.data?.user;
  if(verified?.error||!issuer?.id||issuer.app_metadata?.league_admin!==true)return reply(403,{error:'not_authorized'});
  const allowed=await deps.authorize(token,body.player_id);
  if(allowed?.error||!allowed?.data?.uid||allowed.data.uid===issuer.id)return reply(403,{error:'not_authorized'});
  const target=await deps.getTarget(allowed.data.uid),u=target?.data?.user;
  if(target?.error||u?.id!==allowed.data.uid||u.app_metadata?.league_admin===true||u.app_metadata?.league_player_alias!==true||!u.email_confirmed_at||!String(u.email||'').endsWith(DOMAIN)||u.banned_until&&Date.parse(u.banned_until)>Date.now())return reply(403,{error:'not_eligible'});
  const generated=await deps.generate(u.email);
  const code=generated?.data?.properties?.hashed_token;
  if(generated?.error||generated?.data?.user?.id!==u.id||typeof code!=='string'||!/^[A-Za-z0-9_-]{40,128}$/.test(code)) return reply(503,{error:'uncertain'});
  return reply(200,{ok:true,code,player_name:allowed.data.player_name});
}
