import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const db=new PGlite();
await db.exec('create schema league_private;');
await db.exec(readFileSync(new URL('./fixtures/public-news-projection-baseline.sql',import.meta.url),'utf8'));
const id='news:01234567-89ab-4cde-8f01-23456789abcd';
const legacy='legacy:0123456789abcdef0123456789abcdef';
const state={league:{},profiles:{secret:{email:'private@example.com'}},news:[
{news_id:id,title:'Holiday',text:'Notice',date:'1405/10/08',privateField:'do not expose'},
{news_id:legacy,title:'Older',text:'Notice'}, {news_id:'private@example.com',title:'Invalid'},
{news_id:{secret:'hidden'},title:'Bad type'},null
]};
const project=async()=> (await db.query('select league_private.public_sporting_projection($1::jsonb) p',[JSON.stringify(state)])).rows[0].p;
const before=await project();
assert.equal(before.news[0].news_id,undefined);
await db.exec(readFileSync(new URL('../migrations/20261230_public_news_pin_identity.sql',import.meta.url),'utf8'));
const after=await project();
assert.equal(after.news[0].news_id,id);assert.equal(after.news[1].news_id,legacy);
assert.equal(after.news[2].news_id,undefined);assert.equal(after.news[3].news_id,undefined);
assert.equal(after.news[0].privateField,undefined);
assert.deepEqual({...after,news:after.news.map(({news_id,...rest})=>rest)},before);
assert.equal(after.news.find(n=>n.news_id===id).title,'Holiday');
await db.exec(readFileSync(new URL('../migrations/20261230_public_news_pin_identity.sql',import.meta.url),'utf8'));
assert.deepEqual(await project(),after);
await db.close();
console.log('PASS public pin joins validated news identity; malformed identifiers, secrets and every other projected field unchanged; idempotent migration');
