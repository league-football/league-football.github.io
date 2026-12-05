(()=>{"use strict";
const media=matchMedia("(prefers-reduced-motion: reduce)"),ease="cubic-bezier(.16,1,.3,1)",active=new WeakMap(),running=new Set();let lastRoute=null,routeTime=0;
function play(el,frames,duration=540,delay=0){
 if(!el||!el.isConnected||media.matches||typeof el.animate!=="function")return;
 const prev=active.get(el);if(prev)prev.cancel();
 let a;try{a=el.animate(frames,{duration,delay,easing:ease,fill:"none"});}catch{return}
 active.set(el,a);running.add(a);
 const done=()=>{running.delete(a);if(active.get(el)===a)active.delete(el)};
 a.finished.then(done,done);
 return a;
}
const rise=[{opacity:.55,transform:"translateY(16px)"},{opacity:1,transform:"none"}];
const effects={
 dashboard:[{opacity:.55,transform:"scale(.965) translateY(14px)"},{opacity:1,transform:"none"}],
 profile:[{opacity:.45,transform:"perspective(1200px) rotateY(-7deg) scale(.96)"},{opacity:1,transform:"none"}],
 team:[{opacity:.5,transform:"scale(.955) translateY(12px)"},{opacity:1,transform:"none"}],
 contract:[{opacity:.5,transform:"translateY(22px) scale(.98)"},{opacity:1,transform:"none"}],
 matches:[{opacity:.5,transform:"translateY(20px) scale(.98)"},{opacity:1,transform:"none"}],
 draw:[{opacity:.55,transform:"scale(.96) translateY(15px)"},{opacity:1,transform:"none"}],
 players:[{opacity:.55,transform:"translateX(18px)"},{opacity:1,transform:"none"}],
 news:[{opacity:.45,transform:"translateY(14px)"},{opacity:1,transform:"none"}],
 admin:[{opacity:.65,transform:"translateY(12px)"},{opacity:1,transform:"none"}]
};
function route(key,el,identity=key){
 if(!el||lastRoute===identity)return;lastRoute=identity;routeTime=performance.now();
 if(media.matches)return;
 if(typeof el.animate!=="function"){el.classList.remove("lm-fallback");void el.offsetWidth;el.classList.add("lm-fallback");return}
 play(el,effects[key]||rise,["profile","team","matches","dashboard"].includes(key)?740:620);
}
const item=".player-card,.pro-match,.pro-team-card,.stat-card,.rule-item,.market-request,.market-sale-card,.list-item,.news-card,.timeline-item";
const status=".status-message,[role=status]";
const visible=e=>!!e&&e.isConnected&&e.getClientRects().length>0&&!e.closest("[hidden],[inert],.page:not(.active)");
function entrance(el,i=0){if(visible(el))play(el,rise,460,Math.min(i*28,140))}
document.addEventListener("pointerdown",e=>{if(e.button!==0||media.matches)return;const b=e.target.closest("button,a.soft-btn,a.primary-action");if(!b||b.disabled||!visible(b))return;play(b,[{scale:1},{scale:.955,offset:.36},{scale:1}],330)},true);
document.addEventListener("toggle",e=>{const el=e.target;if(el.tagName!=="DETAILS"||!el.open||!visible(el))return;let i=0;for(const child of el.children){if(child.tagName!=="SUMMARY"&&i<5)entrance(child,i++)}},true);
document.addEventListener("invalid",e=>{if(!visible(e.target))return;play(e.target,[{transform:"translateX(0)"},{transform:"translateX(4px)"},{transform:"translateX(-4px)"},{transform:"translateX(0)"}],320)},true);
const ob=new MutationObserver(records=>{if(media.matches)return;const found=new Set(),messages=new Set();for(const r of records){if(r.type==="attributes"){if(r.target.tagName==="DIALOG"&&r.target.open&&visible(r.target))play(r.target,[{opacity:.45,transform:"translateY(15px) scale(.94)"},{opacity:1,transform:"none"}],580);continue}
 const target=r.target.nodeType===1?r.target:r.target.parentElement;const st=target?.closest(status);if(st&&st.textContent.trim())messages.add(st);
 if(performance.now()-routeTime<100)continue;
 for(const n of r.addedNodes){if(n.nodeType!==1)continue;if(n.matches(item))found.add(n);else for(const x of n.querySelectorAll(item)){found.add(x);if(found.size>=12)break}if(found.size>=12)break}
 }let i=0;for(const n of found){if(i>=12)break;if(visible(n))entrance(n,i++)}for(const n of messages){if(visible(n))play(n,[{opacity:.5,transform:"translateY(5px)"},{opacity:1,transform:"none"}],400)}});
ob.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:["open"]});
const changed=()=>{if(media.matches){for(const a of running)a.cancel();running.clear()}};if(media.addEventListener)media.addEventListener("change",changed);else if(media.addListener)media.addListener(changed);
window.LeagueMotion=Object.freeze({route});
})();