(()=>{"use strict";
const media=matchMedia("(prefers-reduced-motion: reduce)"),mobile=matchMedia("(max-width: 960px), (pointer: coarse)"),ease="cubic-bezier(.16,1,.3,1)",active=new WeakMap(),running=new Set(),ephemeral=new Set(),disposers=new Map();
let lastRoute=null,routeTime=0,lastPoint=null,lastTab=null,drag=null,previousCard=null,viewObserver=null,viewSeen=new WeakSet(),celebrated=new WeakSet(),routeRoot=null,observed=new WeakSet(),sceneRoot=null,sceneQueue=new Set();
const reduced=()=>matchMedia("(prefers-reduced-motion: reduce)").matches;
const q=(s,r=document)=>r.querySelector(s),all=(s,r=document)=>[...r.querySelectorAll(s)];
const visible=e=>!!e&&e.isConnected&&e.getClientRects().length>0&&!e.closest("[hidden],[inert],.page:not(.active)");
function viewportRect(e){const r=e.getBoundingClientRect(),c=e.closest("#nextMatches.lm-carousel");const b=c&&c!==e?c.getBoundingClientRect():{left:0,top:0,right:innerWidth,bottom:innerHeight};return {left:Math.max(0,r.left,b.left),top:Math.max(0,r.top,b.top),right:Math.min(innerWidth,r.right,b.right),bottom:Math.min(innerHeight,r.bottom,b.bottom)}}
function onscreen(e){if(!visible(e))return false;const r=viewportRect(e);return r.right>r.left&&r.bottom>r.top}
const key=(transform="none",opacity=1,extra={})=>({transform,opacity,...extra});
const E={
duo:[key("scale(.975)",.42,{filter:"blur(7px)"}),key("scale(1)",1,{filter:"blur(0px)"})],
zoom:[key("translateY(22px) scale(.83)",.5,{borderRadius:"28px"}),key("none",1)],
axis:[key("translateX(64px)",.25),key("none")],
fade:[key("scale(.965)",0),key("scale(.965)",.25,{offset:.30}),key("none")],
depth:[key("perspective(1200px) translateZ(-180px) scale(.89)",.15,{filter:"blur(6px)"}),key("none",1,{filter:"blur(0px)"})],
iris:[key("none",.75,{clipPath:"circle(0% at 75% 65%)"}),key("none",1,{clipPath:"circle(150% at 75% 65%)"})],
wipe:[key("none",.75,{clipPath:"inset(0 100% 0 0 round 18px)"}),key("none",1,{clipPath:"inset(0 0 0 0 round 0)"})],
flip:[key("perspective(1000px) rotateY(-72deg)",.2),key("none")],
split:[key("scale(.96)",.4),key("none")],
morph:[key("scale(.72)",.5,{clipPath:"inset(15% 23% 15% 23% round 44px)"}),key("none",1,{clipPath:"inset(0 round 0)"})],
sheet:[key("translateY(48px) scale(.95)",.3),key("translateY(-3px) scale(1.005)",1,{offset:.72}),key("none")],
island:[key("scaleX(.45) scaleY(.75)",.45),key("scale(1.08)",1,{offset:.62}),key("none")],
toast:[key("translateY(-25px) scale(.93)",.2),key("none")],
stack:[key("translateY(30px) rotate(3deg)",.28),key("none")],
stagger:[key("translateY(18px)",.45),key("none")],
drag:[key("translateX(9px)"),key("translateX(-4px)"),key("translateX(2px)"),key("none")],
magnet:[key("translate(0,0)"),key("translate(3px,-2px)"),key("none")],
toggle:[key("scale(.8)"),key("scale(1.16)"),key("none")],
tabs:[key("scaleX(.35)",.5),key("none")],
bounce:[key("scale(.96)"),key("scale(1.045)"),key("none")],
ripple:[key("scale(.25)",.72),key("scale(2.6)",0)],
heart:[key("scale(.85)"),key("scale(1.24) rotate(-5deg)"),key("scale(.94)"),key("none")],
shake:[key("none"),key("translateX(-5px)"),key("translateX(5px)"),key("translateX(-3px)"),key("none")],
pulse:[key("scale(1)"),key("scale(1.10)"),key("none")],
shimmer:[key("translateX(-110%)"),key("translateX(110%)")],
spinner:[key("rotate(0)"),key("rotate(360deg)")],
progress:[key("scaleX(0)"),key("scaleX(1)")],
check:[key("scale(.2) rotate(-25deg)",0),key("scale(1.15) rotate(5deg)",1,{offset:.65}),key("none")],
path:[{strokeDashoffset:100},{strokeDashoffset:0}],
goal:[key("translate(0,0) rotate(0)",.9),key("translate(65px,-23px) rotate(240deg)",1,{offset:.6}),key("translate(110px,4px) rotate(540deg)",0)],
trophy:[key("translateY(24px) scale(.64)",.2),key("translateY(-4px) scale(1.09)",1,{offset:.65}),key("none")],
score:[key("translateY(18px)",.1,{filter:"blur(5px)"}),key("none",1,{filter:"blur(0px)"})],
title:[key("translateY(13px)",.5,{clipPath:"inset(100% 0 0 0)"}),key("none",1,{clipPath:"inset(0)"})],
carousel:[key("translateX(24px)",.65),key("none")],
player:[key("perspective(1100px) rotateY(-38deg) scale(.9)",.25),key("none")],
draw:[key("translateY(16px) rotateX(-20deg)",.15),key("translateY(-2px)",1,{offset:.7}),key("none")]
};
const durations={duo:1050,zoom:850,axis:700,fade:680,depth:820,iris:760,wipe:760,flip:800,split:850,morph:800,sheet:780,island:650,toast:620,stack:670,stagger:520,drag:540,magnet:380,toggle:450,tabs:480,bounce:370,ripple:620,heart:620,shake:420,pulse:700,shimmer:1300,spinner:1000,progress:950,check:650,path:700,goal:1050,trophy:900,score:740,title:650,carousel:600,player:830,draw:850};
const sourceNames={zoom:"zoomcard",axis:"axisnew",fade:"fadenew",depth:"depth",iris:"iris",wipe:"wipe",flip:"flip",sheet:"sheet",toast:"toast",stack:"stack",stagger:"slideup",bounce:"bounce",ripple:"ripple",heart:"heart",shake:"shake",pulse:"pulse",shimmer:"shine",spinner:"spin",progress:"barfill",check:"check",path:"path",goal:"ball",trophy:"trophy",score:"tick",title:"reveal",carousel:"scrollstrip",player:"spin3d",draw:"tick"};
const originalFrames=new Map();
function sourceFrames(name){
 if(originalFrames.has(name))return originalFrames.get(name);
 for(const sheet of document.styleSheets){let rules;try{rules=sheet.cssRules}catch{continue}for(const r of rules){if(r.type!==7||r.name!=="v7-"+name)continue;let frames=[];for(const k of r.cssRules){const obj={};for(const prop of Array.from(k.style)){const key=prop.replace(/-([a-z])/g,(_,x)=>x.toUpperCase());obj[key]=k.style.getPropertyValue(prop)}for(const part of k.keyText.split(",")){const p=part.trim();frames.push({...obj,offset:p==="from"?0:p==="to"?1:parseFloat(p)/100})}}frames.sort((a,b)=>a.offset-b.offset);originalFrames.set(name,frames);return frames}}
 return null;
}
function play(el,name,delay=0,frames=E[name],duration=1800){
 const source=sourceNames[name];if(frames===E[name]&&source)frames=sourceFrames(source)||frames;
 // WebKit can fail to interpolate a clip-only animation. Keep the reveal, with a
 // small compositor-driven translation and opacity change as a cross-browser fallback.
 if(name==="wipe"&&source){frames=[{clipPath:"inset(0 100% 0 0 round 16px)",transform:"translate3d(20px,0,0)",opacity:.4,offset:0},{clipPath:"inset(0 0% 0 0 round 16px)",transform:"translate3d(0,0,0)",opacity:1,offset:1}]}
 if(name==="stack"&&el)el.style.setProperty("--i","0");
 if(reduced()||!el?.isConnected||typeof el.animate!=="function"||!frames)return null;
 // Use compositor-friendly equivalents on touch devices for expensive blur and layout animation.
 if(mobile.matches){frames=frames.map(f=>{const g={...f};delete g.filter;return g});if(name==="morph"||name==="island"){const rect=el.getBoundingClientRect(),w=Math.max(1,rect.width),h=Math.max(1,rect.height);frames=frames.map(f=>{const g={...f};let sx=1,sy=1;if(g.width)sx=g.width.endsWith("%")?parseFloat(g.width)/100:parseFloat(g.width)/w;if(g.height)sy=g.height.endsWith("%")?parseFloat(g.height)/100:parseFloat(g.height)/h;delete g.width;delete g.height;g.transform="scale("+sx+","+sy+")";return g})}}

 const prev=active.get(el);if(prev)prev.cancel();
 let a;try{a=el.animate(frames,{duration,delay,easing:ease,fill:"both"});}catch{return null}
 active.set(el,a);running.add(a);guardMotion();a.id="v7-"+name;const timer=setTimeout(()=>{if(active.get(el)===a)a.cancel()},duration+delay+150);const done=()=>{clearTimeout(timer);running.delete(a);if(active.get(el)===a){active.delete(el);a.cancel()}};a.finished.then(done,done);return a;
}
function remove(el){if(weeklyFlap===el)weeklyFlap=null;const dispose=disposers.get(el);disposers.delete(el);if(dispose)dispose();ephemeral.delete(el);if(sceneRoot===el){sceneRoot=null;if(!clearing)requestAnimationFrame(drainScenes)}for(const a of el.getAnimations?.({subtree:true})||[])a.cancel();el.remove()}
let clearing=false;function clearOverlays(){clearing=true;sceneQueue.clear();for(const el of [...ephemeral])remove(el);clearing=false}
function temp(tag,cls,parent=document.body){const el=document.createElement(tag);el.className=cls;el.setAttribute("aria-hidden","true");ephemeral.add(el);parent.append(el);guardMotion();return el}
function cleanup(el,a){if(!a){remove(el);return}const prior=disposers.get(el);const timing=a.effect?.getComputedTiming();const deadline=Math.max(0,Number(timing?.endTime)||1800)+100;const timer=setTimeout(()=>remove(el),deadline);disposers.set(el,()=>{clearTimeout(timer);if(prior)prior();a.cancel()});a.finished.then(()=>remove(el),()=>remove(el))}
function overlay(el){const r=viewportRect(el),x=r.left,y=r.top,w=r.right-x,h=r.bottom-y;if(w<24||h<24)return null;const p=temp("div","lm-v7-scene");Object.assign(p.style,{left:x+"px",top:y+"px",width:w+"px",height:h+"px"});return p}
function cleanClone(el){
 // Never duplicate a complete page or hundreds of hidden descendants just for a transition.
 const clone=el.cloneNode(false);for(const child of Array.from(el.children).slice(0,8)){if(child.matches("form,script,iframe,video,audio")||child.hidden)continue;const copy=child.cloneNode(false);if(child.childElementCount>12){copy.textContent=(child.textContent||"").trim().slice(0,180)}else copy.append(...Array.from(child.childNodes).slice(0,12).map(n=>n.cloneNode(true)));clone.append(copy)}
 if(!clone.childNodes.length)clone.textContent=(el.textContent||"").trim().slice(0,180);clone.removeAttribute("id");clone.removeAttribute("style");clone.querySelectorAll("[id]").forEach(n=>n.removeAttribute("id"));clone.querySelectorAll("input,textarea,select,iframe,video,audio,form,script,.lm-v7-scene,.lm-v7-check,.lm-v7-ripple").forEach(n=>n.remove());clone.setAttribute("inert","");clone.setAttribute("aria-hidden","true");Object.assign(clone.style,{width:"100%",height:"100%",margin:"0",overflow:"hidden",pointerEvents:"none"});return clone;
}
function firstCard(el){return all(":scope > .card,:scope > .hero,:scope > .sv-banner,:scope > div,:scope > section",el).find(onscreen)||el}
function capture(){previousCard=null;if(reduced())return;const old=q(".page.active");if(!old||!/^(dashboard|table|matches|players|teams|news|draw|rules)Page$/.test(old.id)||!onscreen(old))return;const el=firstCard(old);if(onscreen(el))previousCard=cleanClone(el)}
function original(el,name,delay=0,duration=1800){const frames=sourceFrames(name);return frames?play(el,name,delay,frames,duration):null}
function cover(el,name,old){
 if(reduced()||!onscreen(el))return;const p=overlay(el);if(!p)return;
 if(name==="duo"){
  const flap=document.createElement("div");flap.className="lm-v7-hinge";flap.append(old||cleanClone(el));p.append(flap);p.dataset.v7Scene="duo";
  let frame=0,start=null;const originalFilter=el.style.filter,originalOpacity=el.style.opacity;
  function restore(){el.style.filter=originalFilter;el.style.opacity=originalOpacity}
  const deadline=setTimeout(()=>remove(p),2300);disposers.set(p,()=>{clearTimeout(deadline);cancelAnimationFrame(frame);restore()});
  function draw(t){if(!p.isConnected||reduced()){remove(p);return}if(start===null)start=t;const f=Math.min(1,(t-start)/2200),v=f*f*(3-2*f);flap.style.transform="rotateY("+(-v*148)+"deg)";flap.style.opacity=String(1-Math.max(0,(v-.58)/.42));if(!mobile.matches){flap.style.filter="blur("+(Math.sin(v*Math.PI)*4)+"px)";el.style.filter="blur("+((1-v)*8)+"px)"}el.style.opacity=String(.4+.6*v);if(f<1)frame=requestAnimationFrame(draw);else remove(p)}draw(performance.now());

 }else if(name==="split"){p.dataset.v7Scene="split";for(const side of ["L","R"]){const flap=document.createElement("div");flap.className="lm-v7-split"+side;p.append(flap);const a=original(flap,"split"+side);if(side==="R")cleanup(p,a)}}
 else if(name==="axis"||name==="fade"){if(!old){remove(p);return}p.dataset.v7Scene=name;p.append(old);cleanup(p,original(old,name==="axis"?"axisold":"fadeold"))}
 else if(name==="morph"||name==="island"){p.dataset.v7Scene=name;const panel=document.createElement("div");panel.className="lm-v7-"+name;panel.append(cleanClone(el));p.append(panel);cleanup(p,original(panel,name))}
}
function confetti(el){if(!onscreen(el)||reduced())return;const p=overlay(el);if(!p)return;const group=document.createElement("div");group.className="lm-v7-confetti";p.append(group);let animations=[];for(let i=0;i<24;i++){const n=document.createElement("i");for(const [k,v] of Object.entries({"--x":Math.round(Math.cos(i*2.4)*125)+"px","--y":Math.round(Math.sin(i*2.4)*80+28)+"px","--r":i*73+"deg","--c":["#a5f8c9","#f8db88","#88aaff","#ef89bd"][i%4]}))n.style.setProperty(k,v);group.append(n);const a=original(n,"confetti",i*32);if(a)animations.push(a.finished.catch(()=>{}))}const deadline=setTimeout(()=>remove(p),1800+23*32+100);disposers.set(p,()=>clearTimeout(deadline));Promise.all(animations).then(()=>remove(p))}
const routeMap={dashboard:"stagger",table:"axis",matches:"wipe",players:"iris",profile:"zoom",teams:"split",team:"flip",contracts:"depth",contract:"zoom",transfers:"axis",market:"depth",analytics:"morph",news:"fade",draw:"draw",rules:"fade",support:"sheet",admin:"depth",notices:"island",review:"wipe",settings:"morph",operations:"axis",activity:"fade",seasons:"stack",polls:"morph",gallery:"flip"};
function setupSwitches(root=document){all('input[type="checkbox"]:not([hidden])',root).forEach(n=>n.classList.add("lm-v7-input-switch"))}
let weekly=null,weeklyIndex=0,weeklyKey=null,weeklyFlap=null,weeklyPointer=null,weeklyWheelAt=0,weeklyChanges=0;
function weeklyCards(el){return all(":scope > .pro-match",el)}
function updateWeeklyNotice(){if(!weekly)return;const n=q(".lm-weekly-motion-note",weekly.controls);if(n)n.removeAttribute("hidden");document.documentElement.dataset.leagueMotion=reduced()?"reduced":typeof Element.prototype.animate==="function"?"active":"css-fallback"}
function showWeekly(i){
 if(!weekly||!weekly.cards.length)return;
 const {el,cards,controls}=weekly;weeklyIndex=Math.max(0,Math.min(cards.length-1,i));weeklyKey=cards[weeklyIndex].dataset.matchKey||null;
 cards.forEach((card,j)=>{const hidden=j!==weeklyIndex;card.toggleAttribute("data-weekly-hidden",hidden);card.inert=hidden;if(hidden)card.setAttribute("aria-hidden","true");else card.removeAttribute("aria-hidden")});
 const prev=q("[data-weekly-prev]",controls),next=q("[data-weekly-next]",controls);prev.disabled=weeklyIndex===0;next.disabled=weeklyIndex===cards.length-1;
 const label=(weeklyIndex+1).toLocaleString("fa-IR")+" از "+cards.length.toLocaleString("fa-IR");const count=q(".lm-weekly-count",controls);if(count.textContent!==label)count.textContent=label;
 el.dataset.weeklyIndex=String(weeklyIndex);updateWeeklyNotice();
}
function setupCarousel(){
 const el=q("#nextMatches");if(!el)return;const cards=weeklyCards(el);
 if(weekly?.el===el&&cards.length===weekly.cards.length&&cards.every((c,i)=>c===weekly.cards[i])){updateWeeklyNotice();return}
 if(weeklyFlap)remove(weeklyFlap);weeklyFlap=null;
 let controls=q("#weeklyMatchNav");
 if(!controls){controls=document.createElement("div");controls.id="weeklyMatchNav";controls.className="lm-weekly-nav";controls.innerHTML='<div class="lm-weekly-buttons"><button type="button" class="soft-btn" data-weekly-prev aria-label="بازی قبلی">‹ قبلی</button><span class="lm-weekly-count" aria-live="polite"></span><button type="button" class="soft-btn" data-weekly-next aria-label="بازی بعدی">بعدی ›</button></div><p class="lm-weekly-motion-note">کاهش حرکت در تنظیمات دستگاه فعال است؛ کارت‌ها بدون انیمیشن عوض می‌شوند.</p>';el.after(controls)}
 el.classList.remove("lm-carousel","lm-v7-carousel");el.classList.toggle("lm-v7-weekly",cards.length>0);
 controls.hidden=cards.length<2;weekly={el,cards,controls};el.tabIndex=cards.length>1?0:-1;el.setAttribute("aria-label","نتایج هفتگی؛ با فلش‌ها یا کشیدن کارت، بازی را تغییر دهید");
 const index=weeklyKey?cards.findIndex(c=>c.dataset.matchKey===weeklyKey):-1;if(cards.length)showWeekly(index>=0?index:Math.min(weeklyIndex,cards.length-1));
}
function moveWeekly(step,gesture=false){
 setupCarousel();if(!weekly||!step)return false;
 const {el,cards}=weekly,next=weeklyIndex+step;if(next<0||next>=cards.length)return false;
 const old=cards[weeklyIndex],incoming=cards[next];
 if(weeklyFlap)remove(weeklyFlap);weeklyFlap=null;
 // Snapshot only the outgoing match; no simulated pitch and no page-level cover.
 let copy=null;if(!reduced()&&onscreen(old)){copy=cleanClone(old);copy.removeAttribute("data-weekly-hidden");copy.removeAttribute("aria-hidden");copy.inert=true;copy.querySelectorAll("button").forEach(n=>n.remove())}
 showWeekly(next);weeklyChanges++;viewSeen.add(incoming);if(gesture)el.dataset.weeklyGesture="swipe";
 if(copy&&!reduced()){
  const scene=temp("div","lm-weekly-transition",el);weeklyFlap=scene;scene.dataset.v7Scene="weekly-duo";scene.classList.toggle("lm-weekly-back",step<0);
  const flap=document.createElement("div");flap.className="lm-weekly-flap lm-v7-weekly-hinge";flap.append(copy);scene.append(flap);
  const angle=step>0?-148:148;
  const a=play(flap,"duo",0,[{transform:"rotateY(0deg)",opacity:1,offset:0},{transform:"rotateY("+angle*.68+"deg)",opacity:.93,offset:.60},{transform:"rotateY("+angle+"deg)",opacity:0,offset:1}],2200);
  const board=q(".pro-match-board",incoming)||incoming;
  play(board,"carousel",0,[{transform:"translate3d("+(-step*12)+"px,0,0) scale(.97)",opacity:.62},{transform:"translate3d(0,0,0) scale(1)",opacity:1}],1800);
  if(a)cleanup(scene,a);else{scene.classList.add("lm-weekly-css");const timer=setTimeout(()=>remove(scene),2300);disposers.set(scene,()=>clearTimeout(timer))}
 }
 if(!reduced()){const score=q(".pro-score",incoming);if(score)play(score,"score",120);matchCelebration(incoming,true)}
 return true;
}
document.addEventListener("click",e=>{const b=e.target.closest("[data-weekly-prev],[data-weekly-next]");if(b&&!b.disabled){moveWeekly(b.hasAttribute("data-weekly-next")?1:-1);e.preventDefault()}},true);
document.addEventListener("pointerdown",e=>{const el=e.target.closest("#nextMatches.lm-v7-weekly");if(!el||e.button!==0||e.target.closest("button,a,input,select,textarea"))return;weeklyPointer={id:e.pointerId,x:e.clientX,y:e.clientY,el,card:weekly?.cards[weeklyIndex],drag:false}},true);
document.addEventListener("pointermove",e=>{const d=weeklyPointer;if(!d||d.id!==e.pointerId)return;const dx=e.clientX-d.x,dy=e.clientY-d.y;if(!d.drag&&Math.abs(dx)>14&&Math.abs(dx)>Math.abs(dy)*1.3){d.drag=true;try{d.el.setPointerCapture(e.pointerId)}catch{}}
 if(d.drag&&d.card&&!reduced()){d.card.classList.add("lm-weekly-dragging");d.card.style.transform="translate3d("+Math.max(-45,Math.min(45,dx*.32))+"px,0,0)"}},true);
function endWeeklyPointer(e,commit=false){const d=weeklyPointer;if(!d||e&&e.pointerId!==d.id)return;weeklyPointer=null;if(d.card){d.card.style.transform="";d.card.classList.remove("lm-weekly-dragging")}try{if(d.el.hasPointerCapture?.(d.id))d.el.releasePointerCapture(d.id)}catch{}if(commit&&d.drag&&Math.abs(e.clientX-d.x)>45)moveWeekly(e.clientX>d.x?1:-1,true)}
document.addEventListener("pointerup",e=>endWeeklyPointer(e,true),true);document.addEventListener("pointercancel",e=>endWeeklyPointer(e),true);window.addEventListener("blur",()=>endWeeklyPointer(null));
document.addEventListener("wheel",e=>{if(!e.target.closest("#nextMatches.lm-v7-weekly")||Math.abs(e.deltaX)<Math.max(14,Math.abs(e.deltaY)*1.4))return;e.preventDefault();if(performance.now()-weeklyWheelAt<700)return;weeklyWheelAt=performance.now();moveWeekly(e.deltaX<0?1:-1,true)},{passive:false});
function drainScenes(){}
function matchCelebration(row,force=false){
 if(reduced()||(!force&&celebrated.has(row))||!onscreen(row)||!q(".pro-match-state.done",row))return;
 celebrated.add(row);
 const final=q(".lm-inline-trophy",row),ball=q(".lm-inline-goal",row);
 if(final)play(final,"trophy",0,[{transform:"translateY(7px) scale(.65)",opacity:.6},{transform:"translateY(-3px) scale(1.15)",opacity:1,offset:.65},{transform:"none",opacity:1}]);
 if(ball)play(ball,"goal",0,[{transform:"translateX(0) scale(.8) rotate(0deg)",opacity:.7},{transform:"translateX(-6px) scale(1.22) rotate(-35deg)",opacity:1,offset:.55},{transform:"none",opacity:1}]);
}
function carouselMotion(card,delay=0){
 const target=q(".pro-match-board",card)||card;
 if(!onscreen(card)||!target)return null;
 const prev=active.get(target);if(prev?.id==="v7-carousel"&&prev.playState==="running")return prev;
 // The card itself remains in its scroll-snap slot, so the observer cannot
 // mistake its own animation for exiting the viewport.
 return play(target,"carousel",delay,[{transform:"translate3d(22%,0,0)",opacity:.4,offset:0},{transform:"translate3d(-10%,0,0)",opacity:1,offset:.7},{transform:"translate3d(0,0,0)",opacity:1,offset:1}],1800);
}
function scoreEffects(root){
 const rows=all(".pro-match",root).filter(onscreen).slice(0,5);
 rows.slice(0,mobile.matches?2:4).forEach((row,i)=>{const s=q(".pro-score",row);if(s)play(s,"score",i*85);matchCelebration(row)});
}
function route(k,el,id=k,force=false){
 if(!el||(!force&&lastRoute===id))return;lastRoute=id;routeRoot=el;routeTime=performance.now();endWeeklyPointer(null);if(viewObserver)viewObserver.disconnect();observed=new WeakSet();viewSeen=new WeakSet();celebrated=new WeakSet();for(const a of running)a.cancel();running.clear();clearOverlays();endDrag();setupCarousel();setupSwitches(el);
 updateWeeklyNotice();if(reduced()){previousCard=null;return}const name=routeMap[k]||"fade";
 if(typeof el.animate!=="function"){el.classList.remove("lm-fallback");void el.offsetWidth;el.classList.add("lm-fallback");return}
 const first=all(":scope > .card,:scope > .hero,:scope > .sv-banner,:scope > div,:scope > section",el).find(onscreen)||el;
 const old=previousCard;previousCard=null;el.dataset.v7Route=name;viewSeen.add(first);
 if(name==="duo"||name==="split"||name==="morph"||name==="island"){cover(first,name,old);if(name!=="duo")original(first,"appear")}
 else{const target=(name==="axis"||name==="fade")&&!mobile.matches?el:first;play(target,name);if(name==="axis"||name==="fade")cover(first,name,old)}
 const title=all("h2,h3",el).find(onscreen);if(title){play(title,"title",150);viewSeen.add(title)}
 const cards=all(".player-card,.pro-team-card,.stat-card,.dashboard-stat-box,.rule-item,.pro-match,.list-item,.timeline-item",el).filter(n=>onscreen(n)&&n!==first&&!n.closest("#nextMatches.lm-v7-weekly")).slice(0,mobile.matches?3:6);cards.forEach((c,i)=>{viewSeen.add(c);play(c,k==="players"?"player":k==="draw"?"draw":k==="news"?"stack":"stagger",Math.min(i*85,400))});
 if(k==="profile")play(q(".profile-hero .avatar",el),"player",180);if(k==="matches"||k==="dashboard")scoreEffects(el);
 const carousel=q("#nextMatches.lm-v7-weekly",el);if(carousel){const cards=all(":scope > .pro-match",carousel).filter(onscreen);cards.forEach(c=>{viewSeen.add(c);carouselMotion(c,120)})}
 all(".progress>span,.pro-track>span",el).filter(onscreen).slice(0,5).forEach(n=>{viewSeen.add(n);play(n,"progress",120)});
 observeView(el);if(lastPoint&&performance.now()-lastPoint.time<400){const {x,y,control}=lastPoint;if(visible(control))play(control,"bounce");const r=temp("i","lm-v7-ripple");Object.assign(r.style,{left:(x-45)+"px",top:(y-45)+"px"});cleanup(r,play(r,"ripple"));}lastPoint=null;
}
const viewSelector=".card,.hero,.stat-card,.player-card,.pro-team-card,.pro-match,.rule-item,.timeline-item,.dashboard-stat-box,.pro-track>span,.progress>span,.section-title h3";
function observeView(root){
 if(reduced()||!root||!window.IntersectionObserver)return;
 if(!viewObserver)viewObserver=new IntersectionObserver(entries=>{
  if(reduced())return;
  let delay=0;for(const entry of entries){const n=entry.target;if(!routeRoot?.contains(n)){viewObserver.unobserve(n);continue}if(!entry.isIntersecting){if(!active.has(n)){viewSeen.delete(n);celebrated.delete(n)}continue}if(viewSeen.has(n)||!visible(n))continue;
    viewSeen.add(n);const name=n.matches(".player-card")?"player":n.matches(".pro-track>span,.progress>span")?"progress":n.matches("h3")?"title":n.matches(".timeline-item")?"stack":n.matches(".pro-team-card")?"flip":n.matches(".pro-match")&&n.closest("#nextMatches")?"carousel":"stagger";
    if(name==="carousel"){if(!weeklyFlap)carouselMotion(n,Math.min(delay,170))}else if(!active.has(n)&&(!mobile.matches||running.size<8))play(n,name,Math.min(delay,350));delay+=85;
    if(n.matches(".pro-match")){const score=q(".pro-score",n);if(score)play(score,"score",140);matchCelebration(n)}

  }
 },{threshold:.12});
 for(const n of all(viewSelector,root))if(!observed.has(n)&&!n.closest(".lm-v7-scene,.lm-weekly-transition")){observed.add(n);viewObserver.observe(n)}
}
const statusSelector=".status-message,[role=status],#status,#connectionTitle";
const statusSeen=new WeakMap(),successRe=/^(?:✅|✓|✔|عملیات با موفقیت ثبت شد|نتیجه و گل‌زن‌ها ذخیره شدند|پاسخ ثبت شد|نامه ثبت شد|نتیجه بررسی ثبت شد|ورود موفق|ورود کاپیتان موفق بود|ورود مدیر موفق بود|ورود بازیکن موفق بود|اطلاعات تازه شد|قرعه آماده بررسی است|رمز ذخیره شد)/;
const loadingRe=/^در حال (?:بررسی|دریافت|بارگذاری|ثبت|ذخیره|ارسال|اتصال|به‌روزرسانی)/;
function successIcon(el){if(!onscreen(el)||reduced())return;const wrap=document.createElement("span");wrap.className="lm-v7-check";wrap.setAttribute("aria-hidden","true");const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("width","22");svg.setAttribute("height","22");const p=document.createElementNS("http://www.w3.org/2000/svg","path");for(const [k,v] of Object.entries({d:"M4 12 L9 17 L20 6",fill:"none",stroke:"currentColor","stroke-width":"2.8","stroke-linecap":"round","stroke-linejoin":"round",pathLength:"100","stroke-dasharray":"100"}))p.setAttribute(k,v);svg.append(p);wrap.append(svg);el.append(wrap);ephemeral.add(wrap);play(p,"path");cleanup(wrap,play(wrap,"check"))}
function status(el){if(!el?.isConnected)return;const t=el.textContent.trim();if(statusSeen.get(el)===t)return;statusSeen.set(el,t);const loading=loadingRe.test(t);el.classList.toggle("lm-loading",loading);if(!t||!onscreen(el)||reduced())return;play(el,"toast");if(loading){el.dataset.v7Loading="active"}else{delete el.dataset.v7Loading;if(successRe.test(t)&&!/(?:ناموفق|نامعتبر|انجام نشد|نشدند)/.test(t))successIcon(el);else if(/نامعتبر|ناموفق|خطا|نادرست|انجام نشد/.test(t))play(el,"shake")}}
const tabSel="[data-market-tab],[data-stats-tab],[data-admin-tab],[role=tab],[data-role]";
function tabEffect(el){const group=el.parentElement;if(!group)return;const next=all(tabSel,group).find(b=>b.classList.contains("selected")||b.getAttribute("aria-selected")==="true"||b.getAttribute("aria-pressed")==="true")||el;if(!onscreen(next))return;
 const r=next.getBoundingClientRect();for(const n of all(".lm-v7-tab"))remove(n);const mark=temp("i","lm-v7-tab");Object.assign(mark.style,{position:"fixed",zIndex:"9999",top:r.top+"px",left:r.left+"px",width:r.width+"px",height:r.height+"px",background:"#a5f8c955",border:"1px solid #a5f8c9",borderRadius:"10px"});const dx=lastTab?lastTab.left-r.left:0;
 if(typeof mark.animate!=="function"){remove(mark);return}const a=mark.animate([{transform:"translateX("+dx+"px)",width:(lastTab?.width||r.width)+"px"},{transform:"translateX(0)",width:r.width+"px"}],{duration:1400,easing:"cubic-bezier(.2,1.4,.4,1)",fill:"both"});a.id="v7-tabs";disposers.set(mark,()=>a.cancel());cleanup(mark,a);
}
document.addEventListener("pointerdown",e=>{if(e.button!==0||reduced())return;lastPoint={x:e.clientX,y:e.clientY,time:performance.now(),control:e.target.closest("button,a.soft-btn,a.primary-action")};const b=lastPoint.control;if(b&&!b.disabled&&visible(b)){if(b.matches(tabSel)){const prior=all(tabSel,b.parentElement).find(x=>x.classList.contains("selected")||x.getAttribute("aria-selected")==="true"||x.getAttribute("aria-pressed")==="true");lastTab=(prior||b).getBoundingClientRect()}play(b,"bounce");const r=temp("i","lm-v7-ripple");Object.assign(r.style,{left:(e.clientX-45)+"px",top:(e.clientY-45)+"px",color:getComputedStyle(b).color});cleanup(r,play(r,"ripple"))}const cr=e.target.closest("#nextMatches.lm-carousel");if(cr&&e.pointerType==="mouse"&&!e.target.closest("button,a,input,select,textarea"))drag={el:cr,x:e.clientX,y:e.clientY,id:e.pointerId,left:cr.scrollLeft,mouse:e.pointerType==="mouse",moved:false,card:e.target.closest(".pro-match")};},true);
document.addEventListener("pointermove",e=>{
 if(drag&&drag.id===e.pointerId&&(!drag.mouse||e.buttons===1)){
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(!drag.moved&&Math.abs(dx)>12&&Math.abs(dx)>Math.abs(dy)){drag.moved=true;try{drag.el.setPointerCapture(e.pointerId)}catch{}}
  if(drag.moved){drag.el.scrollLeft=drag.left-dx;if(drag.card){const x=Math.max(-drag.card.clientWidth/3,Math.min(drag.card.clientWidth/3,dx));drag.card.classList.remove("lm-v7-shift");drag.card.classList.add("lm-v7-dragging");drag.card.style.transform="translateX("+x+"px) rotate("+x/9+"deg)"}}
 }
 const b=e.target.closest(".primary-action,.soft-btn");if(!reduced()&&b&&b.matches(":hover")&&e.pointerType==="mouse"&&!b.disabled){const r=b.getBoundingClientRect();b.classList.add("lm-v7-magnet");b.style.transform="translate("+((e.clientX-r.left-r.width/2)*.24)+"px,"+((e.clientY-r.top-r.height/2)*.24)+"px)"}
},true);
document.addEventListener("pointerout",e=>{const b=e.target.closest(".lm-v7-magnet");if(b&&!b.contains(e.relatedTarget))b.style.transform=""},true);
function endDrag(){const d=drag;drag=null;if(d?.card){d.card.classList.remove("lm-v7-dragging");d.card.classList.add("lm-v7-shift");d.card.style.transform=""}if(d?.el.hasPointerCapture?.(d.id)){try{d.el.releasePointerCapture(d.id)}catch{}}}
document.addEventListener("pointerup",e=>{if(drag?.id===e.pointerId)endDrag()},true);
document.addEventListener("pointercancel",endDrag,true);window.addEventListener("blur",endDrag);
document.addEventListener("pointerover",e=>{if(reduced()||e.pointerType!=="mouse")return;const b=e.target.closest(".primary-action,.soft-btn");if(!b||b.contains(e.relatedTarget)||!onscreen(b)||b.disabled)return;b.classList.add("lm-v7-magnet")},true);
document.addEventListener("click",e=>{const b=e.target.closest(tabSel);if(!b||reduced())return;const group=b.parentElement,sel=b.hasAttribute("data-market-tab")?"#marketTabs":b.hasAttribute("data-stats-tab")?"#statsTabs":null;requestAnimationFrame(()=>{const root=sel?q(sel):group;const next=root&&all(tabSel,root).find(x=>x.classList.contains("selected")||x.getAttribute("aria-selected")==="true"||x.getAttribute("aria-pressed")==="true");if(next||b.isConnected)tabEffect(next||b)})},true);
document.addEventListener("change",e=>{const b=e.target;if(b.id==="favoriteTeamSelect"){requestAnimationFrame(()=>{const panel=q("#favoriteTeamPanel");if(panel&&q("#favoriteTeamSelect")?.value)play(q(".lm-v7-favorite-heart",panel)||q(".section-title h3",panel)||panel,"heart")});return}if(b.matches('input[type="radio"]')&&onscreen(b))play(b,"bounce");if(b.matches('input[type="checkbox"],[role=switch]')&&onscreen(b)){b.classList.add("lm-v7-input-switch");if(b.getAttribute("role")==="switch"&&b.tagName!=="INPUT")play(b,"toggle")}},true);
document.addEventListener("toggle",e=>{const d=e.target;if(d.tagName==="DETAILS"&&d.open&&onscreen(d)){all(":scope > :not(summary)",d).filter(onscreen).slice(0,6).forEach((n,i)=>play(n,"stagger",i*45))}},true);
document.addEventListener("invalid",e=>{if(onscreen(e.target))play(e.target,"shake")},true);
document.addEventListener("keydown",e=>{if(!e.target.closest("#nextMatches.lm-v7-weekly,#weeklyMatchNav")||!["ArrowLeft","ArrowRight"].includes(e.key))return;e.preventDefault();moveWeekly(e.key==="ArrowLeft"?1:-1)});
function drawPreview(root){const names=all(".pro-match-board>div:not(.pro-score)>b",root);if(!names.length||reduced())return;const el=names.find(onscreen);if(!el)return;const candidates=[...new Set(names.map(x=>x.textContent.trim()).filter(Boolean))];if(candidates.length<2){play(el,"draw");return}const p=overlay(el);if(!p){play(el,"draw");return}const display=document.createElement("b");display.style.cssText="display:grid;place-items:center;width:100%;height:100%;background:#10232c;color:#b1ffda;font:inherit";p.append(display);let n=0;display.textContent=candidates[0];const timer=setInterval(()=>{if(!p.isConnected){remove(p);return}display.textContent=candidates[n++%candidates.length];if(n>=12){clearInterval(timer);display.textContent=el.textContent;remove(p);play(el,"draw")}},150);disposers.set(p,()=>clearInterval(timer))}
const selector=".player-card,.pro-match,.pro-team-card,.stat-card,.dashboard-stat-box,.rule-item,.market-request,.market-sale-card,.list-item,.news-card,.timeline-item";
const ob=new MutationObserver(records=>{const cards=new Set(),statuses=new Set(),targets=new Set();let newContent=false;for(const r of records){
 if(r.type==="attributes"){const t=r.target;if(t.tagName==="DIALOG"&&t.open&&onscreen(t))play(t,"sheet");if(t.id==="noticeUnread"&&!t.hidden&&onscreen(t)){play(t,"pulse");const bell=q("#noticeBell");if(bell)cover(bell,"island")};continue}
 const target=r.target.nodeType===1?r.target:r.target.parentElement;if(!target||target.closest(".lm-fx-overlay,.lm-v7-scene,.lm-check-icon,.lm-v7-check,.lm-ripple,.lm-v7-ripple,.lm-v7-tab,.lm-tab-indicator"))continue;const st=target.closest(statusSelector);if(st)statuses.add(st);
 const special=target.closest("#nextMatches,#weeklyDrawPreview,#drawList,#noticeUnread,#favoriteTeamPanel");if(special)targets.add(special);
 for(const n of r.addedNodes){if(n.nodeType!==1||n.matches(".lm-fx-overlay,.lm-v7-scene,.lm-check-icon,.lm-v7-check,.lm-ripple,.lm-v7-ripple,.lm-v7-tab,.lm-tab-indicator"))continue;newContent=true;if(n.matches(statusSelector))statuses.add(n);if(n.matches(selector))cards.add(n);else for(const v of all(selector,n).slice(0,12))cards.add(v)}
 }for(const n of statuses)status(n);for(const r of records)for(const n of r.addedNodes||[])if(n.nodeType===1){if(n.matches('input[type="checkbox"]'))n.classList.add("lm-v7-input-switch");else setupSwitches(n)}
 for(const n of targets){if(n.id==="nextMatches")setupCarousel();if(n.id==="noticeUnread"&&!n.hidden&&onscreen(n)){const bell=q("#noticeBell");if(bell)cover(bell,"island")};if(n.id==="weeklyDrawPreview"&&n.textContent.trim()&&onscreen(n))drawPreview(n);if(n.id==="drawList"&&n.textContent.trim()&&onscreen(n))play(n,"draw")}
 if(newContent)observeView(q(".page.active"));if(performance.now()-routeTime<100||reduced())return;let i=0;for(const n of cards){if(i>=(mobile.matches?3:6))break;if(!onscreen(n)||viewSeen.has(n)||n.closest(".lm-weekly-transition"))continue;viewSeen.add(n);const d=Math.min(i++*35,180);if(n.matches(".pro-match")&&n.closest("#nextMatches")){if(!weeklyFlap)carouselMotion(n,d)}else play(n,n.matches(".player-card")?"player":n.closest("#newsList")?"stack":"stagger",d);if(n.matches(".pro-match")){const s=q(".pro-score",n);if(s)play(s,"score",100);matchCelebration(n)}}});
ob.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:["open","hidden"]});
const changed=()=>{updateWeeklyNotice();if(reduced()){if(viewObserver)viewObserver.disconnect();for(const a of running)a.cancel();running.clear();clearOverlays();endDrag();all(".lm-v7-magnet").forEach(n=>{n.style.transform=""})}};
const onMotionChange=()=>{changed();updateWeeklyNotice();if(!reduced()){observed=new WeakSet();viewSeen=new WeakSet();observeView(q(".page.active"))}};if(media.addEventListener)media.addEventListener("change",onMotionChange);if(media.addListener)media.addListener(onMotionChange);
let motionGuard=null;function guardMotion(){if(motionGuard!==null)return;motionGuard=setInterval(()=>{changed();if(!running.size&&!ephemeral.size){clearInterval(motionGuard);motionGuard=null}},100)}
document.addEventListener("visibilitychange",changed);window.addEventListener("focus",changed);
window.LeagueMotion=Object.freeze({route,capture,version:"7-weekly-duo",catalog:Object.freeze(Object.keys(E)),diagnostics:()=>({version:"7-weekly-duo",reducedMotion:reduced(),waapi:typeof Element.prototype.animate==="function",route:lastRoute,weeklyIndex,weeklyChanges,running:running.size,overlays:ephemeral.size})});
})();