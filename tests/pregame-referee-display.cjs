const assert=require('node:assert/strict');
const C=require('../league-match-center.js');
const base={id:'M/1',seasonId:'فصل دو',home:'A',away:'B',status:'scheduled',revision:1,homeScore:0,awayScore:0,refereeUid:'SECRET',privateReport:{body:'SECRET'},publicDetails:{approved:false,refereeLabel:'SECRET'}};
const get=m=>C.detail([m],m.seasonId,m.id);
function element(tag){return {tag,className:'',children:[],textContent:'',ownerDocument:{createElement:element},replaceChildren(){this.children=[]},appendChild(e){this.children.push(e)}}};
function texts(e){return [e.textContent,...e.children.flatMap(texts)].join(' ')}
function byClass(e,c){return [...(e.className.split(' ').includes(c)?[e]:[]),...e.children.flatMap(x=>byClass(x,c))]}
const assigned=get({...base,refereeLabel:'داور الف'});
assert.equal(assigned.score,null);assert.equal(assigned.refereeLabel,'داور الف');assert.equal(JSON.stringify(assigned).includes('SECRET'),false);
let host=element('main');C.render(host,assigned);assert.match(texts(host),/داور مسابقه داور الف/);assert.doesNotMatch(texts(host),/نتیجه رسمی|ترکیب‌های منتشرشده|SECRET/);
C.render(host,get({...base,refereeLabel:null}));assert.match(texts(host),/تعیین نشده/);
C.render(host,get(base));assert.match(texts(host),/اطلاعات داور در دسترس نیست/);
const privateLineup={...base,publicDetails:{approved:true,lineups:[{team:'home',players:['SECRET']}]},lineup:{status:'approved',lineup_players:[{name:'SECRET'}]},publicPregameLineups:{approved:true,published:false,publishPlayers:true,teams:[{team:'home',players:[{name:'SECRET',role:'starter',position:'att'}]}]}};
C.render(host,get(privateLineup));assert.match(texts(host),/ترکیب احتمالی/);assert.equal(texts(host).match(/هنوز اعلام نشده/g).length,2);assert.doesNotMatch(texts(host),/SECRET/);
const prediction={generated:true,publishPlayers:true,source:'official-complete-participation',basisMatches:3,teams:[{team:'home',players:[{name:'بازیکن الف',position:'gk',id:'SECRET'},{name:'بازیکن ب',position:'def',uid:'SECRET'},{id:'SECRET',position:'mid'},{name:'SECRET',position:'invalid'}]}]};
C.render(host,get({...base,publicPregamePrediction:prediction}));assert.equal(byClass(host,'pregame-formation-pitch').length,2);assert.equal(byClass(host,'pro-pitch-player').length,2);assert.match(texts(host),/بازیکن الف/);assert.match(texts(host),/بازیکن ب/);const lines=byClass(host,'pro-pitch-line');assert.ok(lines.some(x=>texts(x).includes('دروازه‌بان')&&texts(x).includes('بازیکن الف')));assert.ok(lines.some(x=>texts(x).includes('خط دفاع')&&texts(x).includes('بازیکن ب')));assert.match(texts(host),/حداقل دو بازی از سه بازی رسمی اخیر/);assert.match(texts(host),/ترکیب قطعی نیست/);assert.doesNotMatch(texts(host),/بازیکنان اصلی|بازیکنان ذخیره|SECRET/);assert.equal(texts(host).match(/هنوز اعلام نشده/g).length,1);
for(const [flag,value] of [['publishPlayers',false],['generated',false],['source','private-lineup'],['basisMatches',2]]){C.render(host,get({...base,publicPregamePrediction:{...prediction,[flag]:value}}));assert.doesNotMatch(texts(host),/بازیکن الف|بازیکن ب/);assert.equal(texts(host).match(/هنوز اعلام نشده/g).length,2);}
C.render(host,get({...base,publicPregameLineups:{approved:true,published:true,publishPlayers:true,teams:[{team:'home',players:[{name:'SECRET',role:'starter',position:'att'}]}]}}));assert.doesNotMatch(texts(host),/SECRET/);assert.equal(texts(host).match(/هنوز اعلام نشده/g).length,2);
const ongoing=get({...base,status:'in_progress',refereeLabel:'داور الف',liveHomeScore:1,liveAwayScore:0});assert.equal(ongoing.score.kind,'live');C.render(host,ongoing);assert.match(texts(host),/داور الف/);
for(const status of ['cancelled','postponed','pending_review']){const d=get({...base,status,refereeLabel:'SECRET'});assert.equal(d.refereeLabel,null);C.render(host,d);assert.doesNotMatch(texts(host),/SECRET|داور مسابقه/)}
const official=get({...base,status:'approved',official:true,homeScore:2,awayScore:1,refereeLabel:'SECRET',publicDetails:{approved:true,refereeLabel:'داور قبلی',goals:[{team:'home',scorerLabel:'علی'}]}});C.render(host,official);assert.match(texts(host),/نتیجه رسمی: 2 – 1/);assert.match(texts(host),/داور: داور قبلی/);assert.doesNotMatch(texts(host),/SECRET|ترکیب احتمالی/);
// Normalized summary redacts names; the authorized detail contains real scorers.
const four=get({...base,status:'approved',official:true,homeScore:3,awayScore:1,publicDetails:{approved:true,goals:[{team:'home'},{team:'home'},{team:'home'},{team:'away'}]}});
const detailed={...four,matchStats:{goals:[{team:'home',scorerLabel:'بازیکن یک',assistLabel:'بازیکن دو'},{team:'home',scorerLabel:'بازیکن یک',assistLabel:'بازیکن سه'},{team:'home',scorerLabel:'بازیکن دو',assistLabel:'بازیکن یک'},{team:'away',scorerLabel:'بازیکن چهار',assistStatus:'none'}]}};
C.render(host,detailed);assert.equal(host.children.filter(x=>x.tag==='ul').length,1);assert.equal(host.children.find(x=>x.tag==='ul').children.length,4);assert.match(texts(host),/بازیکن یک.*پاس گل: بازیکن دو/);assert.match(texts(host),/بازیکن چهار.*بدون پاس گل/);assert.doesNotMatch(texts(host),/گل‌زن نامشخص/);
C.render(host,{...detailed,matchStats:{goals:detailed.matchStats.goals.map((g,i)=>i===0?{...g,goalType:'penalty',assistStatus:'none',assistLabel:null}:i===1?{...g,goalType:'free-kick',assistStatus:'none',assistLabel:null}:g)}});assert.match(texts(host),/بازیکن یک \(پنالتی\) \| پاس گل: بدون پاس گل/);assert.match(texts(host),/بازیکن یک \(کاشته\) \| پاس گل: بدون پاس گل/);
C.render(host,{...four,matchStats:null});assert.equal(host.children.find(x=>x.tag==='ul').children.length,4);assert.doesNotMatch(texts(host),/بازیکن یک/);
C.render(host,{...detailed,officialGoals:four.officialGoals.map((g,i)=>({...g,ownGoal:i===3})),matchStats:{goals:detailed.matchStats.goals.map((g,i)=>i===3?{...g,scorerLabel:null}:g)}});assert.match(texts(host),/گل‌زن نامشخص \(گل به خودی\)/);
C.render(host,{...detailed,matchStats:{goals:[{team:'home',scorerLabel:'partial'}]}});assert.equal(host.children.find(x=>x.tag==='ul').children.length,4);assert.doesNotMatch(texts(host),/partial/);
const handlers={},location={hash:'#dashboard'},container={ownerDocument:{defaultView:{location}},addEventListener(name,fn){assert.equal(handlers[name],undefined);handlers[name]=fn}};
const matchHash=C.href(base.seasonId,base.id),card={closest(sel){return sel==='[data-match-href]'?this:null},getAttribute(){return matchHash}},nested={closest(sel){return sel==='[data-match-href]'?card:this}};
C.bindDashboard(container);C.bindDashboard(container);
const mouse=(target,x=0,y=0)=>({target,clientX:x,clientY:y,button:0});
handlers.pointerdown(mouse(card));handlers.pointerup(mouse(card));handlers.click(mouse(card));assert.equal(location.hash,matchHash);
location.hash='#dashboard';handlers.pointerdown(mouse(card));handlers.pointermove(mouse(card,40));handlers.pointerup(mouse(card,40));handlers.click(mouse(card,40));assert.equal(location.hash,'#dashboard');
handlers.pointerdown(mouse(nested));handlers.click(mouse(nested));assert.equal(location.hash,'#dashboard');
handlers.keydown({target:card,key:'Enter',preventDefault(){}});assert.equal(location.hash,matchHash);
console.log('PASS pregame referee display, route, privacy, swipe/nested controls, and final match regression');