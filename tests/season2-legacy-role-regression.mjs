// Real PostgreSQL WASM engine; synthetic identities, no network/production.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
const read = f => readFileSync(new URL('../'+f, import.meta.url), 'utf8').replace(/^\\set .*$/mg,'');
const db = new PGlite(); await db.waitReady;
try {
 for (const f of ['tests/referee-fixture.sql','migrations/003-private-operations.sql','docs/referee-applications-preview.sql','migrations/20261219_referee_recruitment_deadline.sql','tests/referee-authorization.sql']) {
   await db.exec(read(f));
 }
 console.log('PASS real PostgreSQL engine: guest, distinct player, captain, referee, manager and second manager; private report/appeal controls');
} finally { await db.close(); }
