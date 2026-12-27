const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const contract=fs.readFileSync('league-next-contracts.js','utf8');
for(const market_open of [true,false]){
 for(const role of [{admin:true},{captain:'۸/۴'},{captain:'۸/۱'},{}]){
  const context=vm.createContext({location:{hash:'#contracts'}});vm.runInContext(contract,context);
  context.model={...role,initial_setup:{market_open,team_extensions:[{team:'۸/۴',open:true,processed:false},{team:'۸/۱',open:true,processed:false}]}};
  context.esc=String;const notice=vm.runInContext('c47=model;c47SetupNotice()',context);
  assert.doesNotMatch(notice,/مهلت تنظیم قرارداد تیم ۸\/۴/);
  assert.doesNotMatch(notice,/مهلت تنظیم قرارداد تیم ۸\/۱|data-contract-team-extension/);
  assert.equal(context.model.initial_setup.team_extensions.length,2);assert.ok(context.model.initial_setup.team_extensions.every(e=>e.open));
  if(market_open&&(role.admin||role.captain))assert.match(notice,/مهلت عمومی/);
  else if(market_open)assert.match(notice,/مهلت تنظیم قرارداد اولیه پایان یافت/);
  else assert.match(notice,/مهلت تنظیم قرارداد اولیه تا یکشنبه/);
  context.model.initial_setup.team_extensions.forEach(e=>e.open=false);
  assert.equal(vm.runInContext('c47SetupNotice()',context).includes('data-contract-team-extension'),false);
 }
}
for(const role of [{captain:'۸/۴'},{captain:'۸/۱'},{admin:true},{}]){
 const context=vm.createContext({location:{hash:'#contract'},esc:String,toFaDigits:String,marketListing:()=>({seller:'۸/۴'})});
 vm.runInContext(contract,context);
 context.model={...role,closed:false,season:'s2',history:[],offers:[],durations:['21','season'],initial_setup:{market_open:true}};
 context.player={id:'p1',team:'۸/۴',name:'Synthetic player'};
 const card=vm.runInContext('c47=model;c47Card(player)',context),allowed=role.admin===true||role.captain==='۸/۴';
 assert.equal(card.includes('data-contract-sale-note'),allowed);assert.equal(card.includes('c47-offer'),allowed);
}
const html=fs.readFileSync('index.html','utf8');const fn=html.slice(html.indexOf('function contractReminderNewsPoster()'),html.indexOf('function defaultNewsPoster('));
const p=vm.runInNewContext(fn+'\ncontractReminderNewsPoster()');
assert.match(p,/آخرین فرصت تنظیم قرارداد/);assert.match(p,/۲۳:۵۹/);assert.match(p,/cdp-art/);assert.doesNotMatch(p,/۸\/۴/);
assert.match(html,/html\[data-theme=light\] #newsPage \.contract-deadline-poster/);
console.log('PASS extension cards removed for all roles; extension state, global notice and dedicated themed reminder poster preserved');
