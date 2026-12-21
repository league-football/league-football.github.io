import {PGlite} from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const db=new PGlite();await db.exec(`create role anon;create role authenticated;create schema league_ops;grant usage on schema league_ops to authenticated; create table league_ops.referee_recruitment_window(id integer primary key check(id=1),opens_at timestamptz not null,closes_at timestamptz not null,updated_at timestamptz not null default now(),updated_by uuid);alter table league_ops.referee_recruitment_window enable row level security;insert into league_ops.referee_recruitment_window(id,opens_at,closes_at)values(1,now()-interval '2 days',now()-interval '1 day');revoke all on league_ops.referee_recruitment_window from public,anon,authenticated;`);
await db.exec(fs.readFileSync(new URL('../migrations/20261222_referee_recruitment_public_status.sql',import.meta.url),'utf8'));
for(const role of ['anon','authenticated']){
 for(const [a,b,open] of [['-2 days','-1 day',false],['-1 hour','1 hour',true],['1 day','2 days',false]]){
  await db.exec(`reset role;update league_ops.referee_recruitment_window set opens_at=now()+interval '${a}',closes_at=now()+interval '${b}';set role ${role};`);
  let r=(await db.query('select public.league_referee_recruitment_status_v1() as status')).rows[0].status;
  assert.equal(r.recruitment_open,open);assert.deepEqual(Object.keys(r).sort(),['recruitment_closes_at','recruitment_open','recruitment_opens_at','server_now']);
 }
 for(const s of ['select updated_by from league_ops.referee_recruitment_window','update league_ops.referee_recruitment_window set closes_at=now()','delete from league_ops.referee_recruitment_window']){
  await assert.rejects(db.exec(s));
 }
 console.log('PASS',role,'future/open/closed; schedule dates only; cannot write or read manager identity');
}
await db.close();
