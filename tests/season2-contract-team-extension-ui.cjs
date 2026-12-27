const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const contract=fs.readFileSync('league-next-contracts.js','utf8');
for(const market_open of [true,false]){
 for(const role of [{admin:true},{captain:'۸/۴'},{captain:'۸/۱'},{}]){
  const context=vm.createContext({location:{hash:'#contracts'}});vm.runInContext(contract,context);
  context.model={...role,initial_setup:{market_open,team_extensions:[{team:'۸/۴',open:true,processed:false},{team:'۸/۱',open:true,processed:false}]}};
  context.esc=String;const notice=vm.runInContext('c47=model;c47SetupNotice()',context);
  assert.equal(notice.includes('مهلت تنظیم قرارداد تیم ۸/۴ تا دوشنبه ۷ دی، ساعت ۲۳:۵۹'),role.admin===true||role.captain==='۸/۴');
  assert.equal(notice.includes('مهلت تنظیم قرارداد تیم ۸/۱ تا دوشنبه ۷ دی، ساعت ۸ صبح'),role.admin===true||role.captain==='۸/۱');
  if(market_open&&role.captain==='۸/۴')assert.match(notice,/مهلت عمومی/);
  context.model.initial_setup.team_extensions.forEach(e=>e.open=false);
  assert.equal(vm.runInContext('c47SetupNotice()',context).includes('data-contract-team-extension'),false);
 }
}
const html=fs.readFileSync('index.html','utf8');const fn=html.slice(html.indexOf('function contractReminderNewsPoster()'),html.indexOf('function defaultNewsPoster('));
const p=vm.runInNewContext(fn+'\ncontractReminderNewsPoster()');
assert.match(p,/آخرین فرصت تنظیم قرارداد/);assert.match(p,/۲۳:۵۹/);assert.match(p,/cdp-art/);assert.doesNotMatch(p,/۸\/۴/);
assert.match(html,/html\[data-theme=light\] #newsPage \.contract-deadline-poster/);
console.log('PASS manager and 8/4 captain see their own extension, no leak in general notice; dedicated themed reminder poster');
