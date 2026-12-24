const A=require('node:assert/strict'),P=require('../account/role-performance.js');
const base={role:'player',eligible:true,policyApproved:true,score:85,components:{goals:20}};
for(const x of [0,1.5,7,null,'3'])A.ok(P.performance({...base,marketValueMillion:x},'player').includes('داده کافی نیست'));
for(const x of [1,2,3,4,5,6])A.ok(P.performance({...base,marketValueMillion:x},'player').includes(x+' میلیون تومان'));
A.ok(!P.performance({...base,policyApproved:false,score:85},'player').includes('85'));
A.ok(P.performance({role:'player',eligible:false,valueBasis:'retained',currentMarketValueMillion:3},'player').includes('3 میلیون تومان (ارزش قبلی بدون تغییر)'));
const data={role:'referee',fixtures:[{fixtureId:'a',home:'A',away:'B',status:'approved'}],findings:[{appealId:'q',findingId:'same',fixtureId:'a',managerUpheld:true,status:'approved',faultConfirmed:true,category:'decision',body:'SECRET',owner:'PRIVATE'},{appealId:'q2',findingId:'same',fixtureId:'a',managerUpheld:true,status:'approved',faultConfirmed:true},{appealId:'foreign',fixtureId:'b',managerUpheld:true,status:'approved',faultConfirmed:true}]};
const f=P.feedback(data);A.ok(!f.includes('SECRET')&&!f.includes('PRIVATE'));A.equal((f.match(/خطای داوری توسط مدیر تأیید شد/g)||[]).length,1);A.ok(f.includes('کسر امتیاز دوباره ندارد'));A.ok(!P.performance({role:'player',eligible:true,policyApproved:true,score:70},'referee').includes('70'));
console.log('PASS integer value tiers, no fabricated score, role-safe feedback and dedup');
