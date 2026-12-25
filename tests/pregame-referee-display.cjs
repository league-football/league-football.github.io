const assert=require('node:assert/strict');
const C=require('../league-match-center.js');
const base={id:'M/1',seasonId:'فصل دو',home:'A',away:'B',status:'scheduled',revision:1,homeScore:0,awayScore:0,refereeUid:'SECRET',privateReport:{body:'SECRET'},publicDetails:{approved:false,refereeLabel:'SECRET'}};
const get=m=>C.detail([m],m.seasonId,m.id);
function element(tag){return {tag,className:'',children:[],textContent:'',ownerDocument:{createElement:element},replaceChildren(){this.children=[]},appendChild(e){this.children.push(e)}}};
function texts(e){return [e.textContent,...e.children.flatMap(texts)].join(' ')}
const assigned=get({...base,refereeLabel:'داور الف'});
assert.equal(assigned.score,null);assert.equal(assigned.refereeLabel,'داور الف');assert.equal(JSON.stringify(assigned).includes('SECRET'),false);
let host=element('main');C.render(host,assigned);assert.match(texts(host),/داور مسابقه داور الف/);assert.doesNotMatch(texts(host),/نتیجه رسمی|ترکیب|SECRET/);
C.render(host,get({...base,refereeLabel:null}));assert.match(texts(host),/تعیین نشده/);
C.render(host,get(base));assert.match(texts(host),/اطلاعات داور در دسترس نیست/);
const ongoing=get({...base,status:'in_progress',refereeLabel:'داور الف',liveHomeScore:1,liveAwayScore:0});assert.equal(ongoing.score.kind,'live');C.render(host,ongoing);assert.match(texts(host),/داور الف/);
for(const status of ['cancelled','postponed','pending_review']){const d=get({...base,status,refereeLabel:'SECRET'});assert.equal(d.refereeLabel,null);C.render(host,d);assert.doesNotMatch(texts(host),/SECRET|داور مسابقه/)}
const official=get({...base,status:'approved',official:true,homeScore:2,awayScore:1,refereeLabel:'SECRET',publicDetails:{approved:true,refereeLabel:'داور قبلی',goals:[{team:'home',scorerLabel:'علی'}]}});C.render(host,official);assert.match(texts(host),/نتیجه رسمی: 2 – 1/);assert.match(texts(host),/داور: داور قبلی/);assert.doesNotMatch(texts(host),/SECRET/);
const handlers={},location={hash:'#dashboard'},container={ownerDocument:{defaultView:{location}},addEventListener(name,fn){assert.equal(handlers[name],undefined);handlers[name]=fn}};
const matchHash=C.href(base.seasonId,base.id),card={closest(sel){return sel==='[data-match-href]'?this:null},getAttribute(){return matchHash}},nested={closest(sel){return sel==='[data-match-href]'?card:this}};
C.bindDashboard(container);C.bindDashboard(container);
const mouse=(target,x=0,y=0)=>({target,clientX:x,clientY:y,button:0});
handlers.pointerdown(mouse(card));handlers.pointerup(mouse(card));handlers.click(mouse(card));assert.equal(location.hash,matchHash);
location.hash='#dashboard';handlers.pointerdown(mouse(card));handlers.pointermove(mouse(card,40));handlers.pointerup(mouse(card,40));handlers.click(mouse(card,40));assert.equal(location.hash,'#dashboard');
handlers.pointerdown(mouse(nested));handlers.click(mouse(nested));assert.equal(location.hash,'#dashboard');
handlers.keydown({target:card,key:'Enter',preventDefault(){}});assert.equal(location.hash,matchHash);
console.log('PASS pregame referee display, route, privacy, swipe/nested controls, and final match regression');