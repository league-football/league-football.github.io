import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {issueRecovery} from '../supabase/functions/player-password-recovery/core.mjs';
const db=new PGlite();
const primary='00000000-0000-0000-0000-000000000001',secondary='00000000-0000-0000-0000-000000000002',captain='00000000-0000-0000-0000-000000000003',other='00000000-0000-0000-0000-000000000004',blocked='00000000-0000-0000-0000-000000000005';
await db.exec(`
create role anon;create role authenticated;
create schema auth;create schema league_player_v1;create schema league_contracts;create schema league_private;create schema league_ops;create schema league_market;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,deleted_at timestamptz,banned_until timestamptz,raw_app_meta_data jsonb);
create function auth.jwt() returns jsonb language sql as $$select coalesce(nullif(current_setting('test.jwt',true),''),'{}')::jsonb$$;
create table league_player_v1.bindings(uid uuid primary key,player_id text unique);
create table league_player_v1.account_restrictions(uid uuid);
create table league_player_v1.school_authorizers(uid uuid);
create table league_player_v1.account_management_log(target_uid uuid,actor_uid uuid,operation text,reason text,created_at timestamptz default now());
create table league_contracts.approval_settings(primary_user uuid);
create table league_private.snapshot(id int,state jsonb);
create table league_market.captain_accounts(user_id uuid,team text);
create function league_player_v1.active_uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
create function league_ops.player_team(s jsonb,pid text) returns text language sql as $$select x->>'team' from jsonb_array_elements(s#>'{league,players}') x where x->>'id'=pid$$;
insert into auth.users values
 ('${primary}','primary@real.test',now(),null,null,'{"league_admin":true}'),
 ('${secondary}','secondary@real.test',now(),null,null,'{"league_admin":true}'),
 ('${captain}','captain@league-player.example.com',now(),null,null,'{"league_player_alias":true}'),
 ('${other}','other@league-player.example.com',now(),null,null,'{"league_player_alias":true}'),
 ('${blocked}','blocked@league-player.example.com',now(),null,null,'{"league_player_alias":true}');
insert into league_player_v1.bindings values ('${primary}','p1'),('${captain}','p3'),('${other}','p4'),('${blocked}','p5');
insert into league_player_v1.account_restrictions values ('${blocked}');
insert into league_contracts.approval_settings values ('${primary}');
insert into league_market.captain_accounts values ('${captain}','8/1');
insert into league_private.snapshot values(1,'{"league":{"players":[{"id":"p1","name":"Admin","team":"8/2"},{"id":"p3","name":"Captain","team":"8/1"},{"id":"p4","name":"Other","team":"8/3"},{"id":"p5","name":"Blocked","team":"8/4"}]}}');
`);
await db.exec(await readFile(new URL('../migrations/20261230_player_password_recovery.sql',import.meta.url),'utf8'));
const as=async(uid,admin)=>db.query("select set_config('test.uid',$1,false),set_config('test.jwt',$2,false)",[uid,JSON.stringify({app_metadata:{league_admin:admin}})]);
const call=(p,consent=true)=>db.query("select public.league_player_password_recovery_target_v1($1,$2) v",[p,consent]);
await as(secondary,true);await assert.rejects(()=>call('p3'),/primary manager/);
await as(other,false);await assert.rejects(()=>call('p3'),/primary manager/);
await as(primary,false);await assert.rejects(()=>call('p3'),/primary manager/);
await as(primary,true);await assert.rejects(()=>call('p3',false),/confirmation/);
await assert.rejects(()=>call('p1'),/eligible verified/);await assert.rejects(()=>call('p5'),/eligible verified/);
const before=(await db.query('select (select jsonb_agg(b) from league_player_v1.bindings b) bindings,(select jsonb_agg(c) from league_market.captain_accounts c) captain,(select state from league_private.snapshot where id=1) snapshot')).rows[0];
const data=(await call('p3')).rows[0].v;assert.equal(data.uid,captain);assert.equal(data.player_name,'Captain');
await assert.rejects(()=>call('p3'),/rate limited/);
const after=(await db.query('select (select jsonb_agg(b) from league_player_v1.bindings b) bindings,(select jsonb_agg(c) from league_market.captain_accounts c) captain,(select state from league_private.snapshot where id=1) snapshot')).rows[0];assert.deepEqual(before,after);
assert.equal((await db.query("select count(*)::int n from league_player_v1.account_management_log where actor_uid=$1 and target_uid=$2",[primary,captain])).rows[0].n,1);
const grant=(await db.query("select has_function_privilege('anon','public.league_player_password_recovery_target_v1(text,boolean)','execute') anon,has_function_privilege('authenticated','public.league_player_password_recovery_target_v1(text,boolean)','execute') signed")).rows[0];assert.equal(grant.anon,false);assert.equal(grant.signed,true);
let generated=0;
const deps={getUser:async()=>({data:{user:{id:primary,app_metadata:{league_admin:true}}}}),authorize:async()=>({data}),getTarget:async()=>({data:{user:{id:captain,email:'captain@league-player.example.com',email_confirmed_at:'2026-12-30',app_metadata:{league_player_alias:true}}}}),generate:async()=>{generated++;return {data:{user:{id:captain},properties:{hashed_token:'a'.repeat(56),action_link:'secret-link',email_otp:'secret-otp'}}}}};
const body={player_id:'p3',consent:true};assert.equal((await issueRecovery(body,'t',deps)).status,200);assert.equal(generated,1);
assert.deepEqual((await issueRecovery(body,'t',deps)).body,{ok:true,code:'a'.repeat(56),player_name:'Captain'});
assert.equal((await issueRecovery({...body,consent:false},'t',deps)).status,400);
assert.equal((await issueRecovery(body,'t',{...deps,authorize:async()=>({error:true})})).status,403);
assert.equal((await issueRecovery(body,'t',{...deps,getTarget:async()=>({data:{user:{id:other,email:'other@league-player.example.com',app_metadata:{league_player_alias:true}}}})})).status,403);
assert.equal((await issueRecovery(body,'t',{...deps,getUser:async()=>({data:{user:{id:other,app_metadata:{league_admin:false}}}})})).status,403);
console.log('PASS verified primary only, consent, alias, active bound player and captain preservation, audit, rate lock, no anon grant; native token only and denied mismatches.');
await db.close();
