import { createClient } from "npm:@supabase/supabase-js@2.49.4";
import { issueRecovery } from "./core.mjs";
const origin="https://league-football.github.io";
const headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json","Cache-Control":"no-store","Vary":"Origin"};
const send=(status:number,body:object)=>new Response(JSON.stringify(body),{status,headers});
const auth={persistSession:false,autoRefreshToken:false,detectSessionInUrl:false};
Deno.serve(async req=>{
  if(req.headers.get("origin")&&req.headers.get("origin")!==origin)return send(403,{error:"origin"});
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(req.method!=="POST")return send(405,{error:"method"});
  const token=req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
  if(!token||!req.headers.get("content-type")?.startsWith("application/json")||Number(req.headers.get("content-length")||0)>4096)return send(400,{error:"invalid_input"});
  let body;try{const raw=await req.text();if(raw.length>4096)return send(400,{error:"invalid_input"});body=JSON.parse(raw)}catch{return send(400,{error:"invalid_input"})}
  const url=Deno.env.get("SUPABASE_URL"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),anon=Deno.env.get("SUPABASE_ANON_KEY");
  if(!url||!service||!anon)return send(503,{error:"unavailable"});
  const db=createClient(url,service,{auth});
  try{
    const result=await issueRecovery(body,token,{
      getUser:(t:string)=>db.auth.getUser(t),
      authorize:(t:string,id:string)=>createClient(url,anon,{auth,global:{headers:{Authorization:"Bearer "+t}}}).rpc("league_player_password_recovery_target_v1",{player_id_arg:id,consent_arg:true}),
      getTarget:(id:string)=>db.auth.admin.getUserById(id),
      generate:(email:string)=>db.auth.admin.generateLink({type:"recovery",email})
    });
    return send(result.status,result.body);
  }catch{return send(503,{error:"uncertain"})}
});
