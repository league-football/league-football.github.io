const assert=require('node:assert/strict'),A=require('../account/season2-account.js');
const active={effective_status:'active',can_request:true},ending={effective_status:'expiring',can_request:true,alert_key:'c1:2026-12-25',days_remaining:2};
assert.equal(A.requestable(active),true);assert.equal(A.requestable({...active,can_request:false}),false);assert.equal(A.requestable({...active,effective_status:'expired'}),false);assert.equal(A.requestable({status:'active'}),false);
assert.deepEqual(A.alerts([ending,ending,{...ending,alert_key:null},{...ending,effective_status:'expired'},{...ending,alert_key:'already-read',alert_read:true}]),[ending]);
const base={role:'player',season_id:'s2',team:'<script>alert(1)</script>',server_day:'2026-12-23',contracts:[ending],fixtures:[{home:'A',away:'B',date:'2026-12-17',status:'scheduled'},{home:'C',away:'A',date:'2026-12-24',status:'scheduled'}],appeals:[{label:'match',decision:'<img onerror=alert(1)>',status:'approved',history:[]}]};
let html=A.render(base,'player');
assert.ok(html.includes('هشدار قرارداد'));assert.ok(html.includes('C — A'));assert.ok(!html.includes('A — B'));assert.ok(!html.includes('<script>'));assert.ok(!html.includes('<img onerror'));
assert.ok(!A.render({...base,role:'admin',counts:{appeals:2}},'player').includes('صف‌های بررسی'));
assert.ok(A.render({role:'admin',counts:{appeals:2}},'admin').includes('اعتراض: ۲'));
assert.ok(!A.render({role:'referee',referee_active:false,fixtures:[{home:'Secret team',away:'B',status:'played'}]},'referee').includes('Secret team'));
assert.ok(A.render({role:'referee',referee_active:true,fixtures:[{home:'A',away:'B',status:'played'}],reports:[]},'referee').includes('A — B'));
assert.ok(A.render({role:'admin',counts:{},appeals:[{id:'a1',updated_at:'2026-12-23T09:00:00Z',can_decide:true}]},'admin').includes('data-season2-appeal="a1"'));
assert.ok(!A.render({role:'admin',counts:{},appeals:[{id:'a1',can_decide:false}]},'admin').includes('data-season2-appeal'));
console.log('PASS account role render, guard-only actionable contracts, escaped data, date and deduplicated warnings');

