// Run after installing @electric-sql/pglite@0.3.14 in a disposable workspace.
import {PGlite} from '@electric-sql/pglite';
import fs from 'node:fs';
const read=f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8').replace(/^\\set .*$/mg,'');
const db=new PGlite();await db.waitReady;
try {
 await db.exec(read('tests/referee-fixture.sql'));
 await db.exec(read('docs/player-accounts-v1-gated.sql').replace('create schema league_player_v1;','').replace(/^create table league_player_v1.bindings\(.*$/m,'').replace('create function league_player_v1.active_uid()','create or replace function league_player_v1.active_uid()'));
 await db.exec("create schema league_contracts; create table league_contracts.contracts(id uuid,player_id text,team text,duration text,status text,release_clause int,start_date date,end_date date); create table league_player_v1.pending_signup(uid uuid,player_id text); update league_private.snapshot set state=jsonb_set(state,'{league,teams}','[{\"name\":\"A\"},{\"name\":\"B\"},{\"name\":\"C\"}]');");
 for(const f of ['migrations/003-private-operations.sql','docs/referee-applications-preview.sql','migrations/20261219_referee_recruitment_deadline.sql','migrations/20261221_account_management.sql'])await db.exec(read(f));
 await db.exec(read('tests/account-management-authorization.sql'));
 console.log('PASS independent PostgreSQL fixture: manager permissions, referee suspend/restore/remove, player suspend/restore/remove, stale sessions and history preservation');
}finally{await db.close()}
