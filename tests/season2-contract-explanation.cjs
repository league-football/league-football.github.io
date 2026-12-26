const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'league-next-contracts.js'), 'utf8');
for (const admin of [false, true]) {
  const root = {innerHTML:''};
  const context = vm.createContext({location:{hash:'#contracts'}, $:()=>root,
    league:{players:[],teams:[{name:'T1'}]}, esc:String,toFaDigits:String,jalaliInput:()=>''});
  vm.runInContext(source + '\nc47Bind=()=>{}; c47={season:"s2",admin:'+admin+',closed:false,durations:["21","28","35","42","49","56","season"],history:[],offers:[]}; c47Render();',context);
  assert.match(root.innerHTML,/هر روز تعطیلی رسمی ثبت‌شده در تقویم لیگ جزو مدت قراردادهای روزشمار نیستند/);
  assert.match(root.innerHTML,/هر هفته قرارداد شامل ۵ روز عادی لیگ است/);
  assert.doesNotMatch(root.innerHTML,/تعطیلی ۱۴ و ۱۵ آذر/);
  assert.match(root.innerHTML,/تا پایان فصل/);
  assert.equal(root.innerHTML.includes('id="c47Plan"'),admin);
}
console.log('PASS contract center explains all officially recorded closures; existing durations and admin-only controls preserved');
