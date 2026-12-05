import { createClient } from "npm:@supabase/supabase-js@2.49.4";
function utf8Size(s){let n=0;for(const c of s){const p=c.codePointAt(0);n+=p<=0x7f?1:p<=0x7ff?2:p<=0xffff?3:4}return n}
async function activate(body, db){
 if(!body||typeof body.code!=="string"||! /^[0-9a-f]{48}$/.test(body.code)||typeof body.password!=="string"||body.password.length<12||utf8Size(body.password)>72||!body.password.trim()||body.consent!==true)return {status:400,body:{error:"invalid_input"}};
 let r;try{r=await db.rpc("league_player_enroll_claim",{code:body.code})}catch{return {status:503,body:{error:"unavailable"}}}
 if(r.error)return {status:503,body:{error:"unavailable"}};
 if(!r.data)return {status:400,body:{error:"invalid_or_used_code"}};
 const lease=r.data.reservation,name=r.data.login_name;
 if(typeof lease!=="string"||! /^[0-9a-f-]{36}$/.test(lease)||typeof name!=="string"||! /^p-[0-9a-f]{16}$/.test(name))return {status:503,body:{error:"unavailable"}};
 const email=name+"@league-player.example.com";
 let created;try{created=await db.auth.admin.createUser({email,password:body.password,email_confirm:true,app_metadata:{league_enrollment_reservation:lease,league_player_alias:true}})}catch{return {status:503,body:{error:"activation_uncertain",login_name:name}}}
 if(created.error||!created.data?.user?.id){
  if(created.error&&[400,422].includes(created.error.status)){try{await db.rpc("league_player_enroll_abort",{lease})}catch{}}
  return {status:503,body:{error:"activation_unavailable",login_name:name}}
 }
 const newUid=created.data.user.id;
 let finished;try{finished=await db.rpc("league_player_enroll_finish",{lease,new_uid:newUid})}catch{return {status:503,body:{error:"activation_uncertain",login_name:name}}}
 if(finished.error)return {status:503,body:{error:"activation_uncertain",login_name:name}};
 if(finished.data!==true){
  try{const deleted=await db.auth.admin.deleteUser(newUid);if(!deleted.error)await db.rpc("league_player_enroll_abort",{lease})}catch{}
  return {status:503,body:{error:"activation_unavailable",login_name:name}}
 }
 return {status:200,body:{ok:true,login_name:name}};
}
const allowed="https://league-football.github.io";
const headers={"Access-Control-Allow-Origin":allowed,"Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json","Cache-Control":"no-store","Vary":"Origin"};
const send=(status,body)=>new Response(JSON.stringify(body),{status,headers});
Deno.serve(async(req)=>{
 if(req.headers.get("origin")&&req.headers.get("origin")!==allowed)return send(403,{error:"origin"});
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method==="GET")return send(200,{service:"player-invitation-activation",version:1});
 if(req.method!=="POST")return send(405,{error:"method"});
 if(!req.headers.get("content-type")?.startsWith("application/json")||Number(req.headers.get("content-length")||0)>4096)return send(400,{error:"invalid_input"});
 let body;try{const raw=await req.text();if(raw.length>4096)return send(400,{error:"invalid_input"});body=JSON.parse(raw)}catch{return send(400,{error:"invalid_input"})}
 const url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!key)return send(503,{error:"unavailable"});
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 const result=await activate(body,db);return send(result.status,result.body);
});
