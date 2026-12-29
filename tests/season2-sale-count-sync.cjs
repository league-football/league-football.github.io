const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const range=(start,end)=>source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start)+start.length));
const players=Array.from({length:10},(_,i)=>({id:'p'+i,name:'Player '+i,team:'Team'}));
const root={innerHTML:''};let metrics=null,renderedMarket=0,refreshResult=true,nextData=null;
const ctx=vm.createContext({league:{players},marketData:{listings:[{player_id:'p0'}],release_clauses:players.slice(1,8).map(p=>({player_id:p.id}))},marketAvailable:true,$:id=>id==='#transferSaleList'?root:null,esc:String,toFaDigits:String,document:{querySelectorAll:()=>[],hidden:false},location:{hash:'#transfers'},online:true,client:{},busy:false,passwordSetup:false,authWorking:false,marketRefreshing:false,connectionRefreshing:false,connectionOffline:()=>false,renderMarketPage:()=>renderedMarket++,fetchState:async()=>{},renderAll:()=>{},window:{LeagueNext:{marketRefresh:()=>{metrics=ctx.marketAvailable?vm.runInContext('marketSaleEntries().length',ctx):null}}},refreshMarket:async()=>{ctx.marketData=nextData;ctx.marketAvailable=refreshResult;return refreshResult;}});
vm.runInContext(range('function marketSaleEntries(){','function marketSaleNotice(')+range('function renderMarketNav(){','const marketStatusLabels=')+range('async function pollMarket(){','function message(t)'),ctx);
function check(count){assert.equal(vm.runInContext('marketSaleEntries().length',ctx),count);assert.equal(metrics,count);assert.equal((root.innerHTML.match(/class="ln-status-row"/g)||[]).length,count);}
(async()=>{
 vm.runInContext('renderMarketNav()',ctx);check(1);assert.ok(root.innerHTML.includes('Player 0'));assert.ok(!root.innerHTML.includes('Player 1'));
 nextData={listings:[{player_id:'p8'},{player_id:'p9'},{player_id:'p8'},{player_id:'unknown'}],release_clauses:ctx.marketData.release_clauses};await vm.runInContext('pollMarket()',ctx);check(2);assert.ok(!root.innerHTML.includes('Player 0'));
 nextData={listings:[],release_clauses:ctx.marketData.release_clauses};await vm.runInContext('pollMarket()',ctx);check(0);
 ctx.location.hash='#market';refreshResult=false;await vm.runInContext('pollMarket()',ctx);assert.equal(metrics,null);assert.ok(root.innerHTML.includes('در دسترس نیست'));assert.equal(renderedMarket,1);
 refreshResult=true;nextData={listings:[{player_id:'p0'}],release_clauses:[]};await vm.runInContext('pollMarket()',ctx);check(1);
 assert.ok(source.includes('const entries=marketSaleEntries();'));assert.ok(source.includes('const marked=league.players.filter('));
 console.log('PASS 1 sale + 7 clauses, deduplication, stale rows removed, automatic poll 1→2→0, outage and recovery, canonical market list');
})().catch(err=>{console.error(err);process.exit(1)});
