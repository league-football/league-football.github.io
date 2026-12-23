/* Read-only contract evaluation; never changes signed records. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LeagueContractStatus=api})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
function validDate(value){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value||''))return false;
 const date=new Date(value+'T00:00:00Z');return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value;
}
function evaluate(contract,{today,closedSeasons=[],warningDays=null}={}){
 if(!contract||!validDate(today))return {status:'unknown',reason:'invalid-input'};
 if(contract.status==='terminated')return {status:'terminated'};
 if(contract.status==='replaced')return {status:'replaced'};
 if(contract.status==='transferred')return {status:'transferred'};
 if(contract.status==='season_end')return {status:validDate(contract.endDate)&&contract.closedOn===contract.endDate?'expired':'season-ended'};
 if(!['signed','active'].includes(contract.status))return {status:'inactive'};
 if(contract.startDate!=null&&(!validDate(contract.startDate)||(validDate(contract.endDate)&&contract.endDate<=contract.startDate)))return {status:'unknown',reason:'invalid-start-date'};
 if(validDate(contract.startDate)&&contract.startDate>today)return {status:'not-started'};
 if(closedSeasons.includes(contract.seasonId))return {status:'season-ended'};
 if(contract.duration==='season'&&!contract.endDate)return {status:'active-until-season-end'};
 if(!validDate(contract.endDate))return {status:'unknown',reason:'missing-end-date'};
 const end=Date.parse(contract.endDate+'T00:00:00Z'),now=Date.parse(today+'T00:00:00Z');
 if(!Number.isFinite(end)||!Number.isFinite(now))return {status:'unknown',reason:'invalid-date'};
 const days=Math.round((end-now)/86400000);
 if(days<=0)return {status:'expired',daysRemaining:days};
 if(Number.isInteger(warningDays)&&warningDays>=0&&days<=warningDays)return {status:'expiring',daysRemaining:days};
 return {status:'active',daysRemaining:days};
}
function dueAlerts(contracts,options,recipientFor){
 if(!options||!Number.isInteger(options.warningDays)||options.warningDays<0||typeof recipientFor!=='function')return [];
 const seen=new Set(),out=[];
 for(const c of Array.isArray(contracts)?contracts:[]){
  const state=evaluate(c,options);if(state.status!=='expiring')continue;
  const recipient=recipientFor(c);if(!recipient)continue;
  const key=[c.id,c.endDate,recipient].join(':');if(seen.has(key))continue;seen.add(key);
  out.push({key,recipientId:recipient,contractId:c.id,daysRemaining:state.daysRemaining});
 }
 return out;
}
return Object.freeze({evaluate,dueAlerts});
});