\set ON_ERROR_STOP on
-- All identities and matches below are synthetic and isolated.
create function public.test_login(i int, admin boolean default false) returns void language plpgsql as $$
begin perform set_config('request.jwt.claims',jsonb_build_object('sub','00000000-0000-0000-0000-00000000000'||i,'session_id','10000000-0000-0000-0000-00000000000'||i,'app_metadata',jsonb_build_object('league_admin',admin))::text,false);end $$;
create function public.test_ok(ok boolean,label text) returns void language plpgsql as $$begin if ok is distinct from true then raise exception 'FAIL: %',label;end if;raise notice 'PASS: %',label;end$$;
create function public.test_denied(q text,label text) returns void language plpgsql as $$begin begin execute q; exception when insufficient_privilege then raise notice 'PASS: %',label;return;end;raise exception 'FAIL: %',label;end$$;
set role anon;
select public.test_denied('select public.league_referee_application_v1(''mine'',''{}'')','anonymous RPC denied');
reset role;
set role authenticated;
select public.test_login(5);
select public.test_denied('select public.league_referee_application_v1(''apply'',''{"consent":true}'')','unlinked application denied');
select public.test_login(2);
select public.test_ok(public.league_referee_application_v1('mine','{}')->>'status'='none','player starts without request');
select public.test_ok(public.league_referee_application_v1('apply','{"consent":true,"note":"Test note"}')->>'status'='pending','player applies');
select public.test_ok(public.league_referee_application_v1('apply','{"consent":true}')->>'status'='pending','duplicate idempotent');
select public.test_denied('select public.league_referee_application_v1(''list'',''{}'')','player cannot read admin queue');
select public.test_denied('select public.league_referee_application_v1(''approve'',''{"id":"00000000-0000-0000-0000-000000000002","consent":true}'')','player cannot self approve');
select public.test_login(3);
select public.test_ok(public.league_referee_application_v1('mine','{}')->>'status'='none','captain cannot see other player request');
select public.test_ok(public.league_referee_application_v1('apply','{"consent":true}')->>'status'='pending','captain applies');
select public.test_login(4);
select public.test_ok(public.league_referee_application_v1('apply','{"consent":true}')->>'status'='pending','third player applies');
select public.test_ok(public.league_referee_application_v1('withdraw','{}')->>'status'='withdrawn','own withdrawal');
select public.test_login(1,true);
select public.test_ok(jsonb_array_length(public.league_referee_application_v1('list','{}')->'items')=2,'manager sees only nonwithdrawn requests');
select public.test_ok(public.league_referee_application_v1('approve','{"id":"00000000-0000-0000-0000-000000000003","consent":true}')->>'status'='approved','manager approves captain');
select public.test_ok(public.league_referee_application_v1('reject','{"id":"00000000-0000-0000-0000-000000000002","decision":"Test reason"}')->>'status'='rejected','manager rejects other request');
select public.test_denied('select public.league_ops_action(''assign_referee'',''{"fixture_id":"own","referee_id":"00000000-0000-0000-0000-000000000003"}'')','own-team assignment denied');
select public.test_ok(jsonb_array_length(public.league_ops_action('assign_referee','{"fixture_id":"neutral","referee_id":"00000000-0000-0000-0000-000000000003"}')->'assignments')=1,'neutral assignment accepted');
select public.test_login(3);
select public.test_ok(public.league_ops_role()->>'captain_team'='A' and (public.league_ops_role()->>'referee')::boolean,'captain and referee both active');
select public.test_ok((public.league_referee_application_v1('mine','{}')->>'referee')::boolean,'same account now referee');
select public.test_ok(jsonb_array_length(public.league_ops_view()->'assignments')=1,'referee sees assigned fixtures');
select public.test_ok(jsonb_array_length(public.league_ops_view()->'fixtures')=3,'captain and referee fixture union');
select public.test_denied('select public.league_ops_action(''submit_report'',''{"fixture_id":"own","home_score":1,"away_score":0}'')','unassigned own-team report denied');
select public.test_ok(jsonb_array_length(public.league_ops_action('submit_report','{"fixture_id":"neutral","home_score":2,"away_score":1,"body":"Synthetic report"}')->'reports')=1,'assigned referee submits report');
select public.test_denied('select public.league_ops_action(''decide_report'',''{}'')','referee cannot approve result');
select public.test_ok(jsonb_array_length(public.league_ops_action('attendance','{"fixture_id":"future","player_id":"p3","status":"present"}')->'attendance')=1,'captain retains attendance permission');
reset role;
-- Transfer creates a conflict after assignment; report approval must fail and assignment disappear from referee view.
update league_private.snapshot set state=jsonb_set(state,'{league,players,1,team}','"B"');
set role authenticated;
select public.test_login(3);
select public.test_ok(jsonb_array_length(public.league_ops_view()->'assignments')=0,'changed team hides conflicting assignment');
select public.test_denied('select public.league_ops_action(''submit_report'',''{"fixture_id":"neutral","home_score":2,"away_score":1}'')','changed team blocks report edit');
reset role;
select public.test_ok((select count(*)=1 from league_ops.referees),'exactly one approved referee');
select public.test_ok((select count(*)=3 from league_player_v1.bindings),'all player bindings preserved');
select public.test_ok((select count(*)=1 from league_market.captain_accounts),'captain binding preserved');
select public.test_ok(not has_table_privilege('authenticated','league_ops.referee_applications','SELECT'),'private application table not exposed');
select public.test_ok(not has_function_privilege('anon','public.league_referee_application_v1(text,jsonb)','EXECUTE'),'anonymous function grant denied');
select public.test_ok((select relrowsecurity from pg_class where oid='league_ops.referee_applications'::regclass),'RLS enabled');

-- Role revocation preserves all prior data, but stops access immediately.
set role authenticated;
select public.test_login(1,true);
select public.test_ok(public.league_referee_application_v1('revoke','{"id":"00000000-0000-0000-0000-000000000003","decision":"Synthetic revocation"}')->>'status'='revoked','manager can revoke only referee role');
select public.test_login(3);
select public.test_ok(public.league_ops_role()->>'captain_team'='A' and not (public.league_ops_role()->>'referee')::boolean,'revocation preserves captain role');
select public.test_ok(public.league_referee_application_v1('mine','{}')->>'status'='revoked','player sees revoked status');
select public.test_denied('select public.league_ops_action(''submit_report'',''{"fixture_id":"neutral","home_score":1,"away_score":1}'')','revoked referee cannot report');
reset role;
select public.test_ok((select count(*)=1 from league_ops.reports),'prior report preserved after revocation');
select public.test_ok((select count(*)=3 from league_player_v1.bindings),'player bindings still preserved');
select public.test_ok((select count(*)=1 from league_ops.referees where not active),'revoked identity retained for history');
