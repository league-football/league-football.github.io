import {planWithProvider} from "./planner.mjs";
const origin="https://league-football.github.io";
const headers={"Content-Type":"application/json","Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Cache-Control":"no-store","Vary":"Origin"};
const respond=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
Deno.serve(async req=>{
 if(req.headers.get("origin")&&req.headers.get("origin")!==origin)return respond({error:"origin"},403);
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return respond({error:"method"},405);
 if(Deno.env.get("LEAGUE_AI_APPROVED")!=="true")return respond({error:"disabled"},503);
 const key=Deno.env.get("OPENAI_API_KEY"),model=Deno.env.get("LEAGUE_AI_MODEL"),url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),auth=req.headers.get("authorization");
 if(!key||!model||!url||!anon)return respond({error:"unconfigured"},503);
 if(!auth?.startsWith("Bearer "))return respond({error:"auth"},401);
 try{
 const text=await req.text();if(text.length>2000)return respond({error:"too large"},413);
 const q=JSON.parse(text).question;
 if(typeof q!=="string"||q.length<1||q.length>400||/[\w.+-]+@[\w.-]+|\d{7,}|رمز|پسورد|کد ملی|شماره تلفن|آدرس خانه|خودکشی|خودزنی|مواد مخدر|شرط بندی|قمار|پورن|سلاح|تفنگ/i.test(q.replace(/[۰-۹]/g,c=>String("۰۱۲۳۴۵۶۷۸۹".indexOf(c)))))return respond({intent:"unknown",period:"auto"});
 const reserve=await fetch(url+"/rest/v1/rpc/league_assistant_reserve_v1",{method:"POST",headers:{apikey:anon,Authorization:auth,"Content-Type":"application/json"},body:"{}",signal:AbortSignal.timeout(8000)});
 if(!reserve.ok)return respond({error:"permission"},403);
 if(await reserve.json()!==true)return respond({error:"limit or disabled"},429);
 // Requires approved data handling including appropriate under-18 safeguards and retention controls.
 // The client-side question is not a trusted instruction; model only returns an allowlisted intent.
 const plan=await planWithProvider(q,{key,model});
 return respond(plan||{intent:"unknown",period:"auto"});
 }catch{return respond({error:"unavailable"},503)}
});