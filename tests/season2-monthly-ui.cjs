const assert=require('node:assert/strict'),U=require('../league-monthly-stats-ui');
assert.equal(U.model({status:'pending',reason:'recompute-required'}).groups.length,0);
const m=U.model({status:'ready',month:'1405-10',teams:[{label:'تیم نمونه',score:85,rank:1},{label:'جعلی',score:101,rank:2}],matches:[{label:'نمونه',score:80,rank:1}],people:[{kind:'player',label:'بازیکن مجاز',score:90,rank:1,privateText:'secret'},{kind:'referee',label:'داور مجاز',score:90,rank:1}]});
assert.equal(m.groups.length,4);assert.equal(m.groups[0].rows.length,1);assert.equal(m.groups[2].rows[0].label,'بازیکن مجاز');assert.equal(JSON.stringify(m).includes('secret'),false);assert.equal(m.groups[3].rows[0].score,90);
assert.equal(U.model(null).groups.length,0);
console.log('PASS safe monthly stats UI model, pending and consent-filtered server rows');
