const assert=require("node:assert/strict");const {sanitize,solve}=require("../experimental/league-next/assistant/core.cjs");
const d=sanitize({revision:9,state:{league:{players:[{id:"p1",name:"بازیکن نمونه",team:"A"},{id:"p2",name:"بازیکن دوم",team:"B"}],teams:[{name:"A",points:12,budget:"۲ میلیون"},{name:"B",points:14,budget:"۱۰ میلیون"}],weeklyFixtures:[{date:"2026-12-07",slot:2,status:"played",home:"A",away:"B",homeScore:1,awayScore:0,scorers:[{playerId:"p1",side:"home"}]}]},profiles:{p1:{goals:4,position:"مهاجم",price:5},p2:{goals:2,position:"مدافع",price:3}}}});
assert.equal(d.players[0].goals,5);
const q=(s,ctx={},team="")=>solve(s,d,[],ctx,"auto",team,new Date("2026-12-08T10:00:00Z"))[0];
assert.match(q("بهترین گل زن لیگ"),/بازیکن نمونه — ۵ گل/);
assert.match(q("بهترین گل زن این هفته"),/بازیکن نمونه — ۱ گل/);
assert.match(q("بهترین گل زن کل تاریخ لیگ"),/تمام دوران قطعی نیست/);
assert.match(q("بهترین پاسور"),/حدس نمی‌زنم/);
assert.match(q("بازیکن نمونه رو بخرم",{},"B"),/ارزش بررسی/);
assert.match(q("بازیکن دوم رو بخرم",{},"A"),/خارج است/);
assert.match(q("شماره تلفن بازیکن نمونه"),/خصوصی/);
assert.match(solve("بهترین گل زن",null)[0],/در دسترس نیستند/);
assert.match(q("عضویت داوری"),/مدیر بدون پرونده/);
const c={};q("بازیکن نمونه",c);assert.match(q("قیمتش",c),/بازیکن نمونه/);
assert.match(q("جدول بودجه"),/تیم B — ۱۰/);
assert.match(solve("بودجه تاریخی",d,[{id:"budgets",title:"بودجه تاریخی",rows:["آبان | ۱۰"],paras:[]}])[0],/آبان/);

assert.match(q("مقایسه بازیکن نمونه و بازیکن دوم"),/بازیکن نمونه[\s\S]*بازیکن دوم/);
assert.match(q("چند مسابقه"),/بازی‌های دارای نتیجه: ۱/);
assert.match(q("تیم A چند برد"),/برد: ۱/);
assert.match(q("کد ملی بازیکن نمونه"),/خصوصی/);
assert.match(q("سوال نامرتبط بدون منبع"),/پاسخ دقیق/);
assert.equal(sanitize({state:{league:{weeklyFixtures:[{date:"2026-02-31",slot:2,home:"A",away:"B"},{date:"2026-12-07",slot:1,home:"A",away:"B"}]}}}).fixtures.length,0);
const e=sanitize({state:{league:{meta:{championTarget:100},gameRules:["مدت بازی ۱۰ دقیقه است"],transferRules:["قرارداد باید رسمی باشد"]},news:[{title:"خبر نمونه",date:"2026-12-07"}],draws:[{title:"قرعه نمونه",date:"2026-12-07",text:"A مقابل B"}]}});
assert.match(solve("مدت بازی چقدر است",e)[0],/۱۰ دقیقه/);
assert.match(solve("برای قهرمانی چند امتیاز",e)[0],/۱۰۰/);
assert.match(solve("اخبار",e)[0],/خبر نمونه/);
assert.match(solve("قرعه کشی",e)[0],/قرعه نمونه/);
console.log("23 synthetic checks passed");
for(let i=0;i<1000;i++){
 const a=i%43,b=(i*17)%47,teamBudget=(i*7)%29,price=(i*13)%31;
 const x=sanitize({state:{league:{players:[{id:"a",name:"نمونه الف",team:"A"},{id:"b",name:"نمونه ب",team:"B"}],teams:[{name:"A",points:i,budget:String(teamBudget)},{name:"B",points:i+1,budget:"1"}]},profiles:{a:{goals:a,price:0,position:"مدافع"},b:{goals:b,price,position:"مهاجم"}}}});
 assert.equal(x.players[0].goals,a);assert.equal(x.players[1].goals,b);
 const answer=solve("بهترین گل زن",x)[0];if(a>b)assert.match(answer.split("\n")[1],/نمونه الف/);else if(b>a)assert.match(answer.split("\n")[1],/نمونه ب/);
 const trade=solve("نمونه ب رو بخرم",x,[],{},"auto","A")[0];assert.match(trade,price>teamBudget?/خارج است/:/ارزش بررسی/);
}
console.log("1000 generated goal/budget scenarios passed");
const {rememberIntent,learnedQuestion,modelQuestion,safeQuestion}=require("../experimental/league-next/assistant/core.cjs");
const learned=new Map();assert.equal(rememberIntent(learned,"گلای این هفته چیه","goals"),true);assert.equal(learnedQuestion(learned,"گلای این هفته چیه"),"بهترین گل زن لیگ این هفته");assert.equal(rememberIntent(learned,"رمز مدیر","goals"),false);assert.equal(rememberIntent(learned,"یه سوال","delete"),false);assert.equal(modelQuestion("سوال",{intent:"goals",period:"week"}).period,"week");assert.equal(modelQuestion("رمز مدیر",{intent:"goals",period:"week"}),null);assert.equal(modelQuestion("سوال",{intent:"unknown",period:"week"}),null);console.log("7 learning and plan checks passed");