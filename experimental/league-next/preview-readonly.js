/* Preview is anonymous/read-only. Never reuses production auth or preferences. */
window.LEAGUE_EXPERIMENT=true;
const lnMemory=new Map();
const lnStorage=Object.freeze({getItem:k=>lnMemory.get(String(k))??null,setItem:(k,v)=>lnMemory.set(String(k),String(v)),removeItem:k=>lnMemory.delete(String(k)),clear:()=>lnMemory.clear()});
window.supabase={createClient(url,key){
 const allowed=new Set(["get_league","league_market_view","league_notices","league_sport_records","league_seasons_list","league_season_view","league_polls_view","league_gallery_view","league_contracts_view","league_value_history"]);
 const fail=()=>({data:null,error:{message:"این پیش‌نمایش فقط خواندنی است."}});
 const auth=new Proxy({}, {get:(_,p)=>p==="getSession"?async()=>({data:{session:null}}):p==="getUser"?async()=>({data:{user:null}}):p==="onAuthStateChange"?()=>({data:{subscription:{unsubscribe(){}}}}):async()=>fail()});
 return Object.freeze({auth,rpc:async(name,args={})=>{
  if(!allowed.has(name))return fail();
  try{const response=await fetch(url+"/rest/v1/rpc/"+name,{method:"POST",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify(args||{}),credentials:"omit",cache:"no-store",redirect:"error"});
  if(!response.ok)return fail();return {data:await response.json(),error:null};}catch{return fail()}
 },from:()=>{throw Error("پیش‌نمایش فقط خواندنی است.")},storage:{from:()=>{throw Error("پیش‌نمایش فقط خواندنی است.")}}});
}};
document.addEventListener("click",e=>{const a=e.target.closest("a[href]");if(!a)return;const u=new URL(a.href,location.href);if(u.origin!==location.origin)return;if(u.pathname===location.pathname||u.pathname.startsWith("/experimental/league-next/"))return;if(u.pathname==="/"){e.preventDefault();location.hash=u.hash||"#dashboard";return}if(["/account/","/survey/","/archive-1405/"].includes(u.pathname)){e.preventDefault();location.href="/experimental/league-next/"+u.pathname.slice(1)+u.search+u.hash}},true);
