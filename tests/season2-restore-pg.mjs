// Exercise restore with a separate synthetic PostgreSQL instance; not a production backup.
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const db=new PGlite(),read=f=>readFile(new URL('../'+f,import.meta.url),'utf8');
let restored;
try {
 for (const f of ['tests/season2-core-pg-fixture.sql','migrations/20261223_season2_core_proposal.sql','tests/season2-core-pg.cases.sql'])await db.exec(await read(f));
 const query=`SELECT revision,md5(state::text) AS state_hash,(select count(*) from league_seasons.archives)::int AS archives,(select md5(coalesce(jsonb_agg(to_jsonb(l) order by season_id,team_id,kind),'[]')::text) from league_seasons.season_initial_ledger l) AS ledger_hash,(select md5(coalesce(jsonb_agg(to_jsonb(b) order by season_id),'[]')::text) from league_seasons.activation_baseline b) AS baselines FROM league_private.snapshot WHERE id=1`;
 const before=(await db.query(query)).rows;
 const blob=await db.dumpDataDir('none');
 restored=new PGlite({loadDataDir:blob});await restored.waitReady;
 assert.deepEqual((await restored.query(query)).rows,before);
 assert.equal((await restored.query("select has_function_privilege('anon','public.league_season_core_action(text,jsonb)','execute') as allowed")).rows[0].allowed,false);
 await restored.exec('begin; update league_seasons.season_initial_ledger set amount=amount+99; rollback;');
 assert.deepEqual((await restored.query(query)).rows,before);
 console.log('PASS independent disposable PostgreSQL restore of season state, ledger, historic archives, baseline and ACL; no production backup verified.');
} finally {if(restored)await restored.close();await db.close()}
