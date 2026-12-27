const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const contract=fs.readFileSync('league-next-contracts.js','utf8'),html=fs.readFileSync('index.html','utf8');
const market=html.slice(html.indexOf('function marketSetupBlocked('),html.indexOf('function marketPlayerControl('));
for(const flag of [false,true,null]){
 const root={innerHTML:''}; const context=vm.createContext({location:{hash:'#contracts'},$:()=>root,league:{players:[],teams:[{name:'T1'}]},esc:String,toFaDigits:String,jalaliInput:()=>'',marketData:{initial_setup:flag===null?null:{market_open:flag}}});
 vm.runInContext(contract+'\nc47Bind=()=>{}; c47={season:"s2",admin:true,closed:false,durations:["21","28","35","42","49","56","season"],history:[],offers:[],initial_setup:marketData.initial_setup}; c47Render();\n'+market,context);
 assert.match(root.innerHTML,/فصل فعال/);
 assert.equal(root.innerHTML.includes('مهلت تنظیم قرارداد اولیه تا یکشنبه'),flag===false);
 assert.equal(root.innerHTML.includes('مهلت تنظیم قرارداد اولیه پایان یافت'),flag===true);
 for(const action of ['list','inquire','activate_clause','accept','approve','unlist','reject','cancel']){const result=vm.runInContext('marketButton('+JSON.stringify(action)+',"p","r","عملیات")',context);assert.equal(result.includes(' disabled'),flag===false&&['list','inquire','activate_clause','accept','approve'].includes(action));}
}
console.log('PASS contract phase notice and sale actions follow server without changing historical contracts or unrelated controls');
