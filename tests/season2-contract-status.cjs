const assert=require('node:assert/strict'),C=require('../league-contract-status.js');const base={id:'1',status:'signed',seasonId:'s1',duration:'fixed',endDate:'2026-12-25'};let n=0;function eq(x,y){assert.deepEqual(x,y);n++}
const opts={today:'2026-12-23',closedSeasons:[],warningDays:3};
eq(C.evaluate(base,opts).status,'expiring');eq(C.evaluate(base,{...opts,warningDays:1}).status,'active');eq(C.evaluate(base,{...opts,today:'2026-12-26'}).status,'expired');
eq(C.evaluate(base,{...opts,closedSeasons:['s1']}).status,'season-ended');
eq(C.evaluate({...base,status:'terminated'},opts).status,'terminated');
eq(C.evaluate({...base,status:'replaced'},opts).status,'replaced');
eq(C.evaluate({...base,status:'pending'},opts).status,'inactive');
eq(C.evaluate({...base,duration:'season',endDate:null},opts).status,'active-until-season-end');
eq(C.evaluate({...base,endDate:null},opts).status,'unknown');
eq(C.evaluate(base,{today:'not-date'}).status,'unknown');
eq(C.dueAlerts([base,base],opts,()=> 'p1').length,1);
eq(C.dueAlerts([base],{...opts,warningDays:null},()=> 'p1').length,0);
eq(C.dueAlerts([base],opts,()=>null).length,0);
eq(C.evaluate({...base,endDate:'2026-02-31'},opts).status,'unknown');
eq(C.evaluate(base,{...opts,today:'2026-02-31'}).status,'unknown');
eq(C.evaluate({...base,endDate:'2028-02-29'},opts).status,'active');
console.log('PASS contract effective-state and alert isolation',n,'assertions');