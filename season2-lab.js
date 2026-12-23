/* All data is synthetic and ephemeral; no production API or persistence. */
(()=>{'use strict';const $=id=>document.getElementById(id);let season;
const teams=n=>Array.from({length:n},(_,i)=>({id:'demo-t'+(i+1),name:'تیم نمونه '+(i+1),playerIds:['demo-p'+(i+1)],captainId:'demo-p'+(i+1)}));
function render(){
 const n=Number($('teamCount').value);season={id:'demo-season',title:'فصل آزمایشی',status:'draft',teams:teams(n),initialBudget:10,initialPoints:0};const ids=season.teams.map(x=>x.id);
 const fixtures=ids.length>=2?[{id:'demo-game',seasonId:season.id,home:ids[0],away:ids[1],homeScore:2,awayScore:1,status:'played',official:true,competition:'league',date:'2026-12-23'}]:[];
 const rows=LeagueSeasonViews.compare(fixtures,season.id,ids);$('standings').replaceChildren(...rows.map(r=>{const tr=document.createElement('tr');for(const v of [season.teams.find(t=>t.id===r.teamId).name,r.played,r.points,r.goalDifference]){const td=document.createElement('td');td.textContent=v;tr.append(td)}return tr}));
 const bracket=LeagueKnockout.firstRound(ids);$('bracket').textContent=bracket.byes+' تیم استراحت؛ '+bracket.entries.filter(x=>!x.bye).length+' مسابقه در دور اول';
 $('notices').textContent=LeagueNotices.news([{id:'demo-news',status:'published',title:'خبر ساختگی فصل',body:'فقط پیش‌نمایش',publishedAt:'2026-12-20'}],season.id,'2026-12-23').map(x=>x.title).join('، ');
 $('contracts').textContent=LeagueContractStatus.evaluate({id:'demo-contract',status:'signed',seasonId:season.id,duration:'fixed',endDate:'2026-12-25'},{today:'2026-12-23',warningDays:3}).status;
 $('release').textContent='قابل انتشار: '+(LeagueReleaseGate.evaluate({}).allowed?'بله':'خیر')+' — '+LeagueReleaseGate.ids.length+' مورد نیازمند تأیید کامل';
 $('error').textContent='';status();
}
function status(){$('seasonStatus').textContent=season.title+' — '+season.status+' — '+season.teams.length+' تیم'}
$('generate').addEventListener('click',render);
$('ready').addEventListener('click',()=>{try{season=LeagueSeasonDraft.transition(season,'ready');status();$('error').textContent=''}catch(e){$('error').textContent=e.message}});
$('activate').addEventListener('click',()=>{try{season=LeagueSeasonDraft.transition(season,'active',{managerApproved:false,testsPassed:true,backupVerified:false});status()}catch(e){$('error').textContent='فعال‌سازی مسدود شد: '+e.message}});
render();
})();