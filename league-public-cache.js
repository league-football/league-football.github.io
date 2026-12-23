/* An offline cache contains only public sporting information. Never cache raw API records. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LeaguePublicCache=api})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
const arr=v=>Array.isArray(v)?v:[];
const primitive=v=>typeof v==='string'||typeof v==='number'||typeof v==='boolean'||v===null;
// Even allowed names and labels must not disclose accidentally pasted contact details.
function safe(v){if(typeof v!=='string')return primitive(v)?v:undefined;return v.replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi,'[اطلاعات تماس حذف شد]').replace(/(?:\+?98|0)[\s-]*9(?:[\s-]*[0-9۰-۹٠-٩]){9}/g,'[اطلاعات تماس حذف شد]')}
function pick(row,keys){const out={};if(!row||typeof row!=='object')return out;for(const k of keys)if(Object.prototype.hasOwnProperty.call(row,k)&&primitive(row[k]))out[k]=safe(row[k]);return out}
function list(row,keys){return arr(row).map(x=>pick(x,keys))}
const profileKeys=['name','nickname','number','team','position','secondPosition','foot','joined','price','firstTeam','biggestTransfer','lastTransfer','cups','goals'];
const playerKeys=['id','name','team','price','priceText','status'];
const teamKeys=['id','name','points','budget','captain','cups','rank','seasonId'];
const fixtureKeys=['id','seasonId','date','slot','home','away','type','competition','stage','status','homeScore','awayScore','homePenalties','awayPenalties','cupLegs','cupLeg','cupTie','cupPenaltyFinal','official','revision'];
const metadataKeys=['title','theme','activeTeamsCount','currentPlayersCount','championTarget','currentSnapshot','seasonId','seasonTitle','seasonStatus'];
function project(state){
 if(!state||!Array.isArray(state.league?.teams)||!Array.isArray(state.league?.players))return null;
 const source=state.league,allowPlayers=state.publishPlayers===true||state.publishPlayers==='true';
 const l={meta:pick(source.meta,metadataKeys),teams:list(source.teams,teamKeys),players:allowPlayers?list(source.players,playerKeys):[],weeklyFixtures:arr(source.weeklyFixtures).map(m=>{const f=pick(m,fixtureKeys);if(allowPlayers)f.scorers=list(m.scorers,['playerId','player_id','name','side','count','goals','team','ownGoal']);return f}),activeFixtureWeek:safe(source.activeFixtureWeek)||'',weeklyDrawSettings:pick(source.weeklyDrawSettings,['enabled']),captains:allowPlayers?list(source.captains,['name','team']):[]};
 // The public cache does not have approved private/free-text classifications. Keep the online source authoritative for detail views.
 for(const k of ['statuses','removedPlayers','rules','matches','transfers','goals','goalScorers','news','history','fixtures','awards','standings','seasons','champions','notices','draw23Azar','gameRules','latestTransfers','loans','quickNotes','resultsHistory','schedule8Azar','transferHistory','transferRules'])l[k]=[];
 const profiles={};if(allowPlayers){const ids=new Set(l.players.map(p=>String(p.id)));for(const [id,p] of Object.entries(state.profiles||{}))if(ids.has(id)&&p&&typeof p==='object')profiles[id]=pick(p,profileKeys)}
 return {league:l,profiles,publishPlayers:allowPlayers,publishContacts:false,news:[],support:[],channels:[],draws:[]};
}
return Object.freeze({project});
});
