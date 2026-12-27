import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {PGlite} from '@electric-sql/pglite';
const db=new PGlite();await db.exec(`create role anon;create role authenticated;create schema league_seasons;
create table league_seasons.match_v2(season_id text,fixture_id text,slot integer);
create table league_seasons.match_report_v2(season_id text,fixture_id text,report_revision integer,status text,match_stats jsonb);
insert into league_seasons.match_v2 values('s','2',2),('s','3',3),('s','4',4),('s','5',5);
insert into league_seasons.match_report_v2 values('s','2',1,'approved','{"participants":[{"playerId":"p","teamId":"A","minutes":30}]}');`);
await db.exec(await readFile(new URL('../migrations/20261227_match_slot_minutes.sql',import.meta.url),'utf8'));
const report=(minutes,player='p')=>JSON.stringify({participants:[{playerId:player,teamId:'A',...(minutes===undefined?{}:{minutes})}]});
const add=(slot,rev,minutes,player)=>db.query("insert into league_seasons.match_report_v2 values('s',$1,$2,'approved',$3::jsonb)",[String(slot),rev,report(minutes,player)]);
for(const [slot,max] of [[2,15],[3,15],[4,25],[5,15]]){await assert.rejects(add(slot,90,max+1),/exceed official slot/);await assert.rejects(add(slot,91,0),/Invalid playing minutes/);await assert.rejects(add(slot,92,1.5),/Invalid playing minutes/);await assert.rejects(add(slot,93,'15'),/Invalid playing minutes/);await add(slot,10,max);await add(slot,11,undefined);}
await assert.rejects(add(6,1,1),/exceed official slot/);await add(6,1,undefined);
await db.query("update league_seasons.match_report_v2 set match_stats=match_stats||'{\"other\":true}' where fixture_id='2' and report_revision=1");
await add(2,2,30);await assert.rejects(add(2,3,31),/exceed official slot/);await assert.rejects(add(2,3,30,'other'),/exceed official slot/);
assert.equal((await db.query("select match_stats#>>'{participants,0,minutes}' n from league_seasons.match_report_v2 where fixture_id='2' and report_revision=1")).rows[0].n,'30');
await db.close();console.log('PASS SQL slot caps, correction only of unchanged historical value, no attendance inference');
