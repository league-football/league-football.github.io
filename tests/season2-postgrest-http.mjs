// Real PostgREST HTTP/JWT authorization against disposable PostgreSQL only.
import assert from 'node:assert/strict';import {createHmac,randomUUID} from 'node:crypto';
const secret=process.env.PGRST_JWT_SECRET,origin='http://127.0.0.1:3000';
setTimeout(()=>{console.error('Disposable HTTP QA exceeded two minutes');process.exit(1)},120000).unref();
if(process.env.SEASON2_HTTP_TEST_DB!=='disposable'||secret!=='synthetic-local-only-jwt-secret-at-least-32-characters')throw Error('Explicit disposable local test required');
const uid=i=>'00000000-0000-0000-0000-00000000000'+i,sid=i=>'10000000-0000-0000-0000-00000000000'+i;
function jwt(i,admin=false,overrides={},sign=secret){
 const b64=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
 const content=b64({alg:'HS256',typ:'JWT'})+'.'+b64({role:'authenticated',sub:uid(i),session_id:sid(i),app_metadata:{league_admin:admin},exp:Math.floor(Date.now()/1000)+3600,...overrides});
 return content+'.'+createHmac('sha256',sign).update(content).digest('base64url');
}
const manager=jwt(1,true),manager2=jwt(5,true),player=jwt(2),captain=jwt(3),referee=jwt(4),expired=jwt(1,true,{exp:Math.floor(Date.now()/1000)-300}),invalid=jwt(1,true,{},'incorrect-secret'),stale=jwt(1,true,{session_id:'10000000-0000-0000-0000-000000000099'}),foreignSession=jwt(1,true,{session_id:sid(5)}),forgedUser=jwt(2,false,{user_metadata:{league_admin:true}}),forgedClaim=jwt(2,true),missingClaim=jwt(1,false);
async function rpc(name,args={},token){const response=await fetch(origin+'/rpc/'+name,{method:'POST',signal:AbortSignal.timeout(8000),headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:JSON.stringify(args)});return {status:response.status,body:await response.json()};}
const success=async(name,args,t)=>{const r=await rpc(name,args,t);assert.equal(r.status,200,JSON.stringify(r));return r.body;};
const denied=async(name,args,t,label=name)=>{const r=await rpc(name,args,t);assert.ok([401,403].includes(r.status),label+': '+JSON.stringify(r)); console.log('PASS denied',label,r.status);};
let ready=false;for(let i=0;i<60;i++){try{const r=await fetch(origin+'/',{signal:AbortSignal.timeout(2000)});if(r.ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,500))}assert.ok(ready,'PostgREST readiness');
const view='league_season_core_view',catalog='league_season_core_catalog',account='league_season2_account_view_v1',roster='league_match_roster_v2_view';
assert.equal((await success(view,{},null)).id,'s2');
for(const [label,t] of [['anonymous',undefined],['player',player],['captain',captain],['referee',referee],['JWT expired beyond clock tolerance',expired],['invalid signature',invalid],['stale session',stale],['foreign session',foreignSession],['forged user metadata',forgedUser],['forged admin claim',forgedClaim],['missing admin claim',missingClaim],['expired account session',jwt(6)]])await denied(catalog,{},t,label);
assert.equal((await success(catalog,{},manager)).current.id,'s2');
assert.equal((await success(catalog,{},manager2)).current.id,'s2');
await denied(account,{role_arg:'player'},undefined);await denied(account,{role_arg:'admin'},player);
await denied(account,{role_arg:'captain'},player);await denied(account,{role_arg:'admin'},forgedClaim);
const p=await success(account,{role_arg:'player'},player);assert.equal(p.team_id,'tt-b');
assert.ok(!p.fixtures.some(x=>x.id==='hidden'));
const c=await success(account,{role_arg:'captain'},captain);assert.equal(c.team_id,'tt-a');
const r=await success(account,{role_arg:'referee'},referee);assert.ok(!r.fixtures.some(x=>x.id==='hidden'));
for(const t of [undefined,player,captain,referee,stale,forgedClaim])await denied(roster,{sid:'s2',fid:'m3',role_arg:'manager'},t);
assert.equal((await success(roster,{sid:'s2',fid:'m3',role_arg:'manager'},manager)).teams.length,2);
assert.equal((await success(roster,{sid:'s2',fid:'m3',role_arg:'manager'},manager2)).teams.length,2);
assert.deepEqual((await success(roster,{sid:'s2',fid:'m3',role_arg:'captain'},captain)).teams.map(t=>t.teamId),['tt-a']);
await denied(roster,{sid:'s2',fid:'hidden',role_arg:'captain'},captain);
await denied(roster,{sid:'s2',fid:'hidden',role_arg:'referee'},referee);
const rr=await success(roster,{sid:'s2',fid:'m3',role_arg:'referee'},referee);assert.equal(rr.teams.length,2);assert.ok(rr.teams.every(t=>!Object.hasOwn(t,'roster')));
const match='league_match_v2_action',args={op:'assign',args:{seasonId:'s2',id:'hidden',expectedRevision:0,refereeUid:uid(4)}};
for(const t of [undefined,player,captain,referee,forgedClaim,stale])await denied(match,args,t);
const a=await success(match,args,manager);assert.equal(a.revision,1);
const old=await rpc(match,args,manager2);assert.equal(old.status,409,JSON.stringify(old));assert.equal(old.body.code,'PT409');console.log('PASS stale manager revision returns HTTP 409 promptly');
const result=await success(match,{op:'assign',args:{...args.args,expectedRevision:1}},manager2);assert.equal(result.revision,2);
const appealName='league_season2_match_appeal_v2',appealArgs={seasonId:'s2',fixtureId:'m1',expectedMatchRevision:5,requestKey:randomUUID(),category:'result',body:'SYNTHETIC PRIVATE APPEAL'};
const ap=await success(appealName,{op:'submit',args:appealArgs},player);assert.equal(ap.revision,0);assert.deepEqual(await success(appealName,{op:'submit',args:appealArgs},player),ap);
const refereeAppeals=await success(account,{role_arg:'referee'},referee);assert.ok(!JSON.stringify(refereeAppeals).includes(appealArgs.body));assert.equal(refereeAppeals.normalized_appeals[0].body,null);
const reply={seasonId:'s2',appealId:ap.appeal_id,expectedRevision:0,expectedMatchRevision:5,reason:'Synthetic neutral referee response'};
await denied(appealName,{op:'reply',args:reply},captain);assert.equal((await success(appealName,{op:'reply',args:reply},referee)).revision,1);
const decision={...reply,expectedRevision:1,decision:'approved',reason:'Synthetic manager verified review'};assert.equal((await success(appealName,{op:'decide',args:decision},manager)).revision,2);
const conflict=await rpc(appealName,{op:'decide',args:decision},manager2);assert.equal(conflict.status,409,JSON.stringify(conflict));assert.equal(conflict.body.code,'PT409');
const owner=await success(account,{role_arg:'player'},player);assert.equal(owner.normalized_appeals[0].status,'approved');assert.equal(owner.fixtures.find(x=>x.id==='m1').home_score,1);
console.log('PASS normalized appeal actual HTTP owner/referee/manager privacy and optimistic stale review; official score unchanged.');
console.log('PASS native PostgreSQL + PostgREST JWT guest/player/captain/referee/two-manager role scope, guest/public view, session revocation, forged metadata/signatures, roster privacy and stale manager revision. Synthetic identities only; NOT GoTrue/hosted Supabase certification.');
