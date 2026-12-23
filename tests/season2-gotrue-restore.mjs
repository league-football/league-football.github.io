// Re-authenticate synthetic accounts against a separately restored database and REST API.
// This does not read or back up any production data.
import fs from 'node:fs';import assert from 'node:assert/strict';
if(process.env.SEASON2_HTTP_GOTRUE!=='disposable'||process.env.SEASON2_HTTP_TEST_DB!=='disposable'||process.env.PGRST_JWT_SECRET!=='synthetic-local-only-jwt-secret-at-least-32-characters')throw Error('Explicit disposable Auth stack required');
const auth='http://127.0.0.1:9998',rest='http://127.0.0.1:3001',users=JSON.parse(fs.readFileSync('/tmp/season2-gotrue-identities.json','utf8'));
async function wait(url){for(let i=0;i<60;i++){try{const r=await fetch(url,{signal:AbortSignal.timeout(2000)});if(r.ok)return}catch{}await new Promise(r=>setTimeout(r,500))}throw Error('Restored local service not ready: '+url)}
await wait(auth+'/health');await wait(rest+'/');
async function login(i){const {email,password,uid}=users[i-1],r=await fetch(auth+'/token?grant_type=password',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email,password}),signal:AbortSignal.timeout(10000)});assert.equal(r.status,200,'restored synthetic password login');const ans=await r.json();assert.equal(ans.user.id,uid);return ans.access_token}
async function rpc(name,args={},token){const r=await fetch(rest+'/rpc/'+name,{method:'POST',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:JSON.stringify(args),signal:AbortSignal.timeout(8000)});return {status:r.status,body:await r.json()}}
const [m1,p,c,r,m2]=await Promise.all([1,2,3,4,5].map(login));
for(const t of [m1,m2]){const x=await rpc('league_season_core_catalog',{},t);assert.equal(x.status,200);assert.equal(x.body.current.id,'s2')}
for(const t of [null,p,c,r]){const x=await rpc('league_season_core_catalog',{},t);assert.ok([401,403].includes(x.status),'restored unauthorized access denied')}
const owner=await rpc('league_season2_account_view_v1',{role_arg:'player'},p);assert.equal(owner.status,200);assert.equal(owner.body.team_id,'tt-b');assert.equal(owner.body.normalized_appeals[0].status,'approved');assert.equal(owner.body.fixtures.find(x=>x.id==='m1').home_score,1);
const pins=await rpc('league_news_pins_feed_v1');assert.equal(pins.status,200);assert.equal(pins.body.revision,3);assert.ok(pins.body.items.some(x=>x.news_key==='static:qa-pin'));
console.log('PASS five re-authenticated GoTrue accounts on separate restored database; manager scope, private ownership, approved score, appeal and pin revision survived. Synthetic data only.');
