import {PGlite} from '@electric-sql/pglite';
import fs from 'node:fs';
const path=new URL('../',import.meta.url).pathname;
const read=f=>fs.readFileSync(path+f,'utf8').replace(/^\\set .*$/mg,'');
async function run(files, extra){
 const db=new PGlite({onNotice:n=>console.log(n.message)});await db.waitReady;
 try{for(const f of files){console.log('RUN',f);const sql=read(f); for(const chunk of sql.split(/(?=^begin;$)|(?<=^rollback;$)/mi))if(chunk.trim())await db.exec(chunk);console.log('OK',f)}if(extra)await extra(db)}
 finally{await db.close()}
}
await run(['tests/referee-fixture.sql','migrations/003-private-operations.sql','docs/referee-applications-preview.sql','migrations/20261219_referee_recruitment_deadline.sql'],async db=>{
 let account=read('docs/player-accounts-v1-gated.sql').replace('create schema league_player_v1;','').replace(/^create table league_player_v1.bindings\(.*$/m,'').replace('create function league_player_v1.active_uid()','create or replace function league_player_v1.active_uid()');
 console.log("RUN player account");await db.exec(account);console.log("OK player account");
 await db.exec("create schema league_contracts; create table league_contracts.contracts(id uuid, player_id text, team text, duration text, status text, release_clause int, start_date date, end_date date); update auth.users set raw_app_meta_data='{\"league_admin\":true}' where id='00000000-0000-0000-0000-000000000005';");
 await db.exec(read('calls.sql'));console.log('OK calls schema');await db.exec(read('migrations/20261221_calls_server_status.sql'));console.log('OK calls migration');const r=await db.exec(read('tests/calls-authorization.sql'));console.log('OK calls authorization',r.length);
});
