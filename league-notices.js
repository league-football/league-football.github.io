/* Deterministic isolated news and notifications projections. No outbound delivery. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LeagueNotices=api})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
function news(rows,seasonId,now){
 const byId=new Map();
 for(const x of Array.isArray(rows)?rows:[]){
  if(!x||!x.id||x.status!=='published'||(x.seasonId&&x.seasonId!==seasonId)||x.publishedAt>now)continue;
  const prev=byId.get(x.id);if(!prev||String(x.updatedAt||'')>String(prev.updatedAt||''))byId.set(x.id,x);
 }
 return [...byId.values()].sort((a,b)=>String(b.publishedAt).localeCompare(String(a.publishedAt))).map(x=>({id:x.id,title:x.title,body:x.body,publishedAt:x.publishedAt,pinned:x.pinned===true,posterUrl:x.publicPosterUrl||null,callToActionActive:!!(x.callToAction&&x.callToAction.expiresAt>now)}));
}
function notifications(events,viewer){
 const out=[],seen=new Set();
 for(const e of Array.isArray(events)?events:[]){
  if(!e||!e.id||seen.has(e.id)||!viewer||viewer.disabledTypes?.includes(e.type))continue;
  if(e.audience==='person'&&(!viewer.id||e.personId!==viewer.id))continue;
  if(e.audience==='team'&&!viewer.teamIds?.includes(e.teamId))continue;
  if(e.audience==='manager'&&!viewer.verifiedManager)continue;
  if(!['all','person','team','manager'].includes(e.audience))continue;
  seen.add(e.id);out.push({id:e.id,type:e.type,title:e.publicTitle||'اعلان جدید',read:viewer.readIds?.includes(e.id)===true});
 }
 return out;
}
function pin(newsItem,{verifiedManager=false}={}){if(!verifiedManager)throw Error('Verified manager required');return {...newsItem,pinned:true};}
return Object.freeze({news,notifications,pin});
});