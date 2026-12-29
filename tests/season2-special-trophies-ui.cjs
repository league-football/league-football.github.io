const assert=require('node:assert/strict'),fs=require('node:fs');
const b=require('../league-season-bridge');
const c={id:'1405-2',current:true,revision:1,teams:[{id:'A',name:'A'},{id:'B',name:'B'}],specialHonors:[
{id:'s:cup-final',kind:'cup-final',teamId:'A',teamName:'A',date:'2026-12-28',playerIds:['a','b']},
{id:'s:supercup',kind:'supercup',teamId:'B',teamName:'B',date:'2026-12-28',playerIds:['c']},
{id:'s:supercup',kind:'supercup',teamId:'B',teamName:'B',date:'2026-12-28',playerIds:['c']},
{id:'bad',kind:'unknown',teamId:'A',teamName:'A',date:'2026-12-28',playerIds:['a']}]};
let legacy={meta:{seasonId:'1405-2'},teams:[{id:'A',name:'A',cups:'۱'},{id:'B',name:'B',cups:1}]};
const rows=[{teamId:'A',points:4,rank:1},{teamId:'B',points:1,rank:2}];
const p=b.convert(c,[],rows,legacy);assert.deepEqual(p.teams.map(t=>t.cups),[2,2]);assert.equal(p.teams[0].legacyCups,'۱');assert.equal(p.teams[0].specialHonors[0].kind,'cup-final');assert.equal(p.teams[1].specialHonors[0].kind,'supercup');
assert.equal(b.withHonors({id:'a',cups:0,team:'B'},c,false).cups,1); // transfer doesn't move trophy
assert.equal(b.withHonors({id:'c',cups:2},c,false).cups,3);
assert.equal(b.withHonors({id:'loser',cups:0},c,false).cups,0);
assert.deepEqual(b.withHonors({id:'a',cups:3},{specialHonors:[]},false).cups,3);
assert.equal(b.withHonors({id:'unknown',cups:null},c,false).cups,null);
assert.equal(b.trophyRows(c).length,2);
assert.equal(b.titleCount('۱',2),3);assert.equal(b.titleCount('٠',1),1);assert.equal(b.titleCount(null,1),1);
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
assert.match(html,/specialTrophyCards\(t.specialHonors\)/);assert.match(html,/specialTrophyCards\(p.specialHonors\)/);
assert.match(html,/cups:Object.hasOwn\(t,'legacyCups'\)\?t.legacyCups:t.cups/);assert.match(html,/p=\{\.\.\.p,cups:p.legacyCups\}/);
assert.match(html,/oldTitles!==JSON.stringify/);
const acct=fs.readFileSync(require('node:path').join(__dirname,'../account/app.js'),'utf8');assert.match(acct,/p.specialHonors/);
console.log('PASS special trophy UI projection: distinct titles, baseline, transfers, no duplicates, edit safety, refresh, account');
