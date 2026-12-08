const assert=require("node:assert/strict");const {sanitize,solve,parseLocalPlan,localQuestion,validLocalPlan,rememberIntent,learnedQuestion,applyApproved,localModels}=require("../experimental/league-next/assistant/core.cjs");
const fa=n=>String(n).replace(/\d/g,d=>"۰۱۲۳۴۵۶۷۸۹"[d]);
const groups={ranking:0,budget:0,results:0,privacy:0,plan:0,learning:0,archive:0,dates:0,missing:0,comparison:0};
for(let i=0;i<10000;i++){const kind=i%10,a=(i*17+2)%99,b=(i*13+3)%97,price=(i*7)%41,budget=(i*11)%43;
const d=sanitize({state:{league:{players:[{id:"a",name:"نمونه الف",team:"A"},{id:"b",name:"نمونه ب",team:"B"}],teams:[{name:"A",points:i,budget:String(budget)},{name:"B",points:i+1,budget:"1"}],weeklyFixtures:[{date:"2026-12-07",slot:2,status:"played",home:"A",away:"B",homeScore:a,awayScore:b}]},profiles:{a:{goals:a,position:"مدافع",price:0},b:{goals:b,position:"مهاجم",price}}}});
const q=(s,p="auto",team="")=>solve(s,d,[],{},p,team,new Date("2026-12-08T10:00:00Z"))[0];
switch(kind){
case 0:{const x=q("بهترین گل زن");if(a>b)assert.match(x.split("\n")[1],/نمونه الف/);else if(b>a)assert.match(x.split("\n")[1],/نمونه ب/);else if(a>0)assert.match(x,/نمونه الف[\s\S]*نمونه ب|نمونه ب[\s\S]*نمونه الف/);groups.ranking++;break}
case 1:assert.match(q("نمونه ب رو بخرم","auto","A"),price>budget?/خارج است/:/ارزش بررسی/);groups.budget++;break;
case 2:{const x=q("تیم A چند برد");assert.ok(x.includes("برد: "+fa(a>b?1:0)));assert.ok(x.includes("گل زده: "+fa(a)));groups.results++;break}
case 3:assert.match(q(["رمز","شماره تلفن","کد ملی","اطلاعات شخصی"][i%4]+" نمونه الف "+i),/خصوصی/);groups.privacy++;break;
case 4:{const p=i%2?{intent:"goals",period:"week"}:{intent:"unknown",period:"auto"};assert.deepEqual(parseLocalPlan(JSON.stringify(p)),p);assert.equal(parseLocalPlan(JSON.stringify({...p,extra:i})),null);assert.equal(localQuestion("رمز مدیر",p,d),null);groups.plan++;break}
case 5:{const m=new Map();applyApproved(m,{g2:"goals"});assert.equal(learnedQuestion(m,"گلای این هفته چیه"),"بهترین گل زن لیگ این هفته");assert.equal(rememberIntent(m,"عبارت "+i,"delete"),false);groups.learning++;break}
case 6:{const x=solve("بودجه تاریخی",d,[{id:"budgets",title:"بودجه تاریخی",rows:["آبان | "+i],paras:[]}])[0];assert.ok(x.includes(String(i)));groups.archive++;break}
case 7:{const x=sanitize({state:{league:{weeklyFixtures:[{date:"2026-02-31",slot:2,home:"A",away:"B"},{date:"2026-12-07",slot:i%2?1:6,home:"A",away:"B"}]}}});assert.equal(x.fixtures.length,0);groups.dates++;break}
case 8:assert.match(q("بهترین پاسور"),/حدس نمی‌زنم/);assert.match(solve("بهترین گل زن",null)[0],/در دسترس نیستند/);groups.missing++;break;
case 9:{const p=localQuestion("مقایسه نمونه الف و نمونه ب",{intent:"compare",period:"current"},d);assert.ok(p);assert.match(q(p.question),/نمونه الف[\s\S]*نمونه ب/);assert.equal(localQuestion("مقایسه فرد ناموجود",{intent:"compare",period:"current"},d),null);groups.comparison++;break}
}}
console.log("10,000 generated deterministic scenarios passed",JSON.stringify(groups));console.log("These are not 10,000 real model generations.");
