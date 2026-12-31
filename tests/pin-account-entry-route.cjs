const fs=require('node:fs'),assert=require('node:assert/strict');
const paths=['index.html','assistant/index.html','calls.js','league-next.js','league-experience.js','league-next-expansion.js','league-runtime.min.js'];
for(const path of paths){
 const source=fs.readFileSync(path,'utf8');
 assert.ok(source.includes('/account/?v=pin-theme-4'),path);
 assert.ok(!/\/account\/(?=['"#])/.test(source),path+' retains a cache-prone route');
 for(const ref of source.matchAll(/\/account\/\?v=pin-theme-4(?:#[a-z-]+)?/g)){
  const u=new URL(ref[0],'https://league-football.github.io');
  assert.equal(u.pathname,'/account/');assert.equal(u.searchParams.get('v'),'pin-theme-4');
 }
}
const main=fs.readFileSync('index.html','utf8'),account=fs.readFileSync('account/index.html','utf8');
assert.ok(main.includes('league-runtime.min.js?v=pin-theme-4'));
assert.ok(main.includes('/account/?v=pin-theme-4#activate'));assert.ok(main.includes('/account/?v=pin-theme-4#referee'));
assert.ok(account.includes('news-pins.css?v=4-theme'));assert.ok(account.includes('calls.js?v=6-pin-route'));
console.log('PASS versioned entry routes, cache keys and preserved activation/referee anchors');
