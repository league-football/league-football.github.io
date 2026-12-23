/* All data is synthetic and ephemeral; no production API or persistence. */
(()=>{'use strict';const $=id=>document.getElementById(id);let season,match,appeal,refereeSuggestion;
const teams=n=>Array.from({length:n},(_,i)=>({id:'demo-t'+(i+1),name:'تیم نمونه '+(i+1),playerIds:['demo-p'+(i+1)],captainId:'demo-p'+(i+1)}));
function render(){
 const n=Number($('teamCount').value);season={id:'demo-season',title:'فصل آزمایشی',status:'draft',teams:teams(n),initialBudget:10,initialPoints:0,revision:0};match={id:'demo-match',seasonId:season.id,home:season.teams[0].id,away:season.teams[1].id,date:'2026-12-25',slot:2,status:'scheduled',revision:0,homeScore:2,awayScore:1};appeal=null;refereeSuggestion=null;const ids=season.teams.map(x=>x.id);
 const fixtures=ids.length>=2?[{id:'demo-game',seasonId:season.id,home:ids[0],away:ids[1],homeScore:2,awayScore:1,status:'played',official:true,competition:'league',date:'2026-12-23'}]:[];
 const rows=LeagueSeasonViews.compare(fixtures,season.id,ids);$('standings').replaceChildren(...rows.map(r=>{const tr=document.createElement('tr');for(const v of [season.teams.find(t=>t.id===r.teamId).name,r.played,r.points,r.goalDifference]){const td=document.createElement('td');td.textContent=v;tr.append(td)}return tr}));
 const bracket=LeagueKnockout.firstRound(ids);$('bracket').textContent=bracket.byes+' تیم استراحت؛ '+bracket.entries.filter(x=>!x.bye).length+' مسابقه در دور اول';
 $('notices').textContent=LeagueNotices.news([{id:'demo-news',status:'published',title:'خبر ساختگی فصل',body:'فقط پیش‌نمایش',publishedAt:'2026-12-20'}],season.id,'2026-12-23').map(x=>x.title).join('، ');
 $('contracts').textContent=LeagueContractStatus.evaluate({id:'demo-contract',status:'signed',seasonId:season.id,duration:'fixed',endDate:'2026-12-25'},{today:'2026-12-23',warningDays:3}).status;
 $('release').textContent='قابل انتشار: '+(LeagueReleaseGate.evaluate({}).allowed?'بله':'خیر')+' — '+LeagueReleaseGate.ids.length+' مورد نیازمند تأیید کامل';
 $('error').textContent='';$('rosterTeam').replaceChildren(...season.teams.map(t=>{const option=document.createElement('option');option.value=t.id;option.textContent=t.name;return option}));status();renderExtras();
}
function renderExtras(){
 $('rosterOutput').replaceChildren(...season.teams.map(t=>{const p=document.createElement('p');p.textContent=t.name+': '+t.playerIds.join('، ')+' | کاپیتان: '+(t.captainId||'ندارد');return p}));
 $('matchStatus').textContent='وضعیت بازی: '+match.status+' | نتیجه: '+match.homeScore+' - '+match.awayScore;
 $('refereeOutput').textContent=refereeSuggestion?'داور پیشنهادی: '+(refereeSuggestion.refereeId||'یافت نشد'):'هنوز داوری پیشنهاد نشده';
 $('appealStatus').textContent=appeal?'اعتراض '+appeal.id+' — '+appeal.status:'اعتراضی ثبت نشده';
}
function act(fn){try{fn();$('error').textContent='';renderExtras()}catch(e){$('error').textContent=e.message}}
$('assignPlayer').addEventListener('click',()=>act(()=>{season=LeagueDraftRoster.edit(season,{type:'assign',teamId:$('rosterTeam').value,playerId:$('rosterPlayer').value,expectedRevision:season.revision,verifiedManager:true})}));
$('setCaptain').addEventListener('click',()=>act(()=>{season=LeagueDraftRoster.edit(season,{type:'captain',teamId:$('rosterTeam').value,playerId:$('rosterPlayer').value,expectedRevision:season.revision,verifiedManager:true})}));
$('startMatch').addEventListener('click',()=>act(()=>{match=LeagueMatchLifecycle.change(match,'in_progress',{assignedReferee:true,expectedRevision:match.revision});$('matchLog').textContent='مسابقه شروع شد'}));
$('reportMatch').addEventListener('click',()=>act(()=>{match=LeagueMatchLifecycle.change(match,'pending_review',{assignedReferee:true,expectedRevision:match.revision});$('matchLog').textContent='گزارش برای تأیید مدیر ارسال شد'}));
$('approveMatch').addEventListener('click',()=>act(()=>{match=LeagueMatchLifecycle.change(match,'approved',{verifiedManager:true,expectedRevision:match.revision});$('matchLog').textContent='نتیجه تأیید شد'}));
$('assignReferee').addEventListener('click',()=>act(()=>{refereeSuggestion=LeagueRefereeAssignments.suggest([match],[{id:'demo-referee',seasonId:season.id,approved:true,active:true,teamIds:[]}])[0]}));
$('submitAppeal').addEventListener('click',()=>act(()=>{appeal=LeagueAppeals.submit({id:'demo-appeal',ownerId:'demo-player',seasonId:season.id,matchId:match.id,type:'result',text:$('appealText').value},{viewerId:'demo-player',match,existing:appeal?[appeal]:[]})}));
$('decideAppeal').addEventListener('click',()=>act(()=>{appeal=LeagueAppeals.decide(appeal,'accepted',{verifiedManager:true,expectedRevision:appeal.revision,reason:'بررسی توسط مدیر آزمایشی'})}));
function status(){$('seasonStatus').textContent=season.title+' — '+season.status+' — '+season.teams.length+' تیم'}
$('generate').addEventListener('click',render);
$('ready').addEventListener('click',()=>{try{season=LeagueSeasonDraft.transition(season,'ready');status();$('error').textContent=''}catch(e){$('error').textContent=e.message}});
$('activate').addEventListener('click',()=>{try{season=LeagueSeasonDraft.transition(season,'active',{managerApproved:false,testsPassed:true,backupVerified:false});status()}catch(e){$('error').textContent='فعال‌سازی مسدود شد: '+e.message}});
render();
})();