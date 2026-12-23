const assert=require('node:assert/strict'),N=require('../league-notices.js');let n=0;function eq(a,b){assert.deepEqual(a,b);n++}
const rows=[{id:'a',seasonId:'s1',status:'published',title:'old',body:'text',publishedAt:'2026-12-01',updatedAt:'2026-12-01',callToAction:{expiresAt:'2026-12-10'}},{id:'a',seasonId:'s1',status:'published',title:'updated',body:'text',publishedAt:'2026-12-01',updatedAt:'2026-12-02'},{id:'b',seasonId:'s2',status:'published',publishedAt:'2026-12-01'},{id:'c',seasonId:'s1',status:'draft',publishedAt:'2026-12-01'},{id:'d',seasonId:'s1',status:'published',publishedAt:'2027-01-01'}];
eq(N.news(rows,'s1','2026-12-23').length,1);eq(N.news(rows,'s1','2026-12-23')[0].title,'updated');eq(N.news(rows.slice(0,1),'s1','2026-12-23')[0].callToActionActive,false);
assert.throws(()=>N.pin({id:'a'}),/manager/);n++;eq(N.pin({id:'a'},{verifiedManager:true}).pinned,true);
const events=[{id:'1',audience:'all',type:'result'},{id:'2',audience:'person',personId:'p1',type:'contract'},{id:'3',audience:'team',teamId:'t1',type:'match'},{id:'4',audience:'manager',type:'review'},{id:'2',audience:'person',personId:'p1',type:'contract'}];
eq(N.notifications(events,{id:'p1',teamIds:['t1'],readIds:['1']}).map(x=>x.id),['1','2','3']);
eq(N.notifications(events,{id:'p2',teamIds:[]}).map(x=>x.id),['1']);
eq(N.notifications(events,{id:'p1',teamIds:['t1'],disabledTypes:['contract']}).map(x=>x.id),['1','3']);
eq(N.notifications(events,{id:'admin',verifiedManager:true}).map(x=>x.id),['1','4']);
console.log('PASS isolated news and audience notification rules',n,'assertions');