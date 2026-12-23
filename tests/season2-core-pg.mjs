import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
const db=new PGlite();
try {
 for (const file of ['tests/season2-core-pg-fixture.sql','migrations/20261223_season2_core_proposal.sql','tests/season2-core-pg.cases.sql']){
   console.log('Running',file);await db.exec(await readFile(new URL('../'+file,import.meta.url),'utf8'));
 }
 console.log('PASS isolated season core role, revision, five/six teams, idempotency, certificate gate, activation, ledger and archival tests');
} finally { await db.close(); }
