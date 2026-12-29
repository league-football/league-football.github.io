const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../league-next.js'),'utf8'),contracts=fs.readFileSync(path.join(__dirname,'../league-next-contracts.js'),'utf8');
let rows=Array.from({length:15},()=>({hidden:false})),updated=null;
const ctx=vm.createContext({q:()=>({}),all:()=>rows,state:{news:Array(12)},values:{},updateMetrics:()=>{updated=ctx.values.news}});
vm.runInContext(src.slice(src.indexOf('function newsCount(){'),src.indexOf('function updateMetrics(){')),ctx);
vm.runInContext('refreshNewsMetric()',ctx);assert.equal(updated,15);rows.push({hidden:false});vm.runInContext('refreshNewsMetric()',ctx);assert.equal(updated,16);rows.push({hidden:true});vm.runInContext('refreshNewsMetric()',ctx);assert.equal(updated,16);rows.pop();rows.pop();vm.runInContext('refreshNewsMetric()',ctx);assert.equal(updated,15);
assert.ok(src.includes("window.addEventListener('league-call-news-rendered',refreshNewsMetric)"));assert.ok(src.includes('news:newsCount()'));
console.log('PASS news actual 15→16→15, hidden rows excluded, refresh event wired');
