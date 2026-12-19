\set ON_ERROR_STOP on
-- All identities and matches below are synthetic and isolated.
create function public.test_login(i int, admin boolean default false) returns void language plpgsql as $$
begin perform set_config('request.jwt.claims',jsonb_build_object('sub','00000000-0000-0000-0000-00000000000'||i,'session_id','10000000-0000-0000-0000-00000000000'||i,'app_metadata',jsonb_build_object('league_admin',admin))::text,false);end $$;
create function public.test_ok(ok boolean,label text) returns void language plpgsql as $$begin if ok is distinct from true then raise exception 'FAIL: %',label;end if;raise notice 'PASS: %',label;end$$;
create function public.test_denied(q text,label text) returns void language plpgsql as $$begin begin execute q; exception when insufficient_privilege then raise notice 'PASS: %',label;return;end;raise exception 'FAIL: %',label;end$$;
create function public.test_apply(note text default '') returns jsonb language sql as $$ select public.league_referee_application_v1('apply',jsonb_build_object('consent',true,'note',note,'confirmed_letter',public.league_referee_application_v1('preview',jsonb_build_object('note',note))->>'letter')) $$;
-- The release candidate starts with a closed historical window.
-- Reopen only this disposable database before exercising the old authorization suite.
set role authenticated;
select public.test_login(1,true);
select public.test_ok((public.league_referee_application_v1('set_deadline',jsonb_build_object('opens_at',now()-interval '1 day','closes_at',now()+interval '1 day'))->>'open')::boolean,'synthetic recruitment opened');
reset role;
set role anon;
select public.test_denied('select public.league_referee_application_v1(''mine'',''{}'')','anonymous RPC denied');
reset role;
set role authenticated;
select public.test_login(5);
select public.test_denied('select public.league_referee_application_v1(''apply'',''{"consent":true}'')','unlinked application denied');
select public.test_login(2);
select public.test_ok(public.league_referee_application_v1('mine','{}')->>'status'='none','player starts without request');
select public.test_ok(public.league_referee_application_v1('preview','{"note":"Test note","name":"Forged"}')->>'letter' like '%Test Player%Test note%','official template uses verified identity');
select public.test_ok(public.test_apply('Test note')->>'status'='pending','player applies');
select public.test_ok(public.league_referee_application_v1('mine','{}')->>'letter' like '%Test Player%','official letter stored');
select public.test_ok(public.test_apply()->>'status'='pending','duplicate idempotent');
select public.test_denied('select public.league_referee_application_v1(''list'',''{}'')','player cannot read admin queue');
select public.test_denied('select public.league_referee_application_v1(''approve'',''{"id":"00000000-0000-0000-0000-000000000002","consent":true}'')','player cannot self approve');
select public.test_login(3);
select public.test_ok(public.league_referee_application_v1('mine','{}')->>'status'='none','captain cannot see other player request');
select public.test_ok(public.test_apply()->>'status'='pending','captain applies');
select public.test_login(4);
select public.test_ok(public.test_apply()->>'status'='pending','third player applies');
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

-- Discipline and appeals with a completed neutral fixture, synthetic identities only.
create function public.test_invalid(q text,label text) returns void language plpgsql as $$begin begin execute q; exception when raise_exception then raise notice 'PASS: %',label;return;end;raise exception 'FAIL: %',label;end$$;
set role authenticated;
select public.test_login(3);
select public.test_invalid('select public.league_ops_action(''submit_report'',''{"fixture_id":"neutral","home_score":2,"away_score":1,"cards":[{"player_id":"p3","yellow":1,"red":false}]}'')','out-of-match card rejected');
select public.test_invalid('select public.league_ops_action(''submit_report'',''{"fixture_id":"neutral","home_score":2,"away_score":1,"cards":[{"player_id":"p2","yellow":2,"red":true}]}'')','invalid card combination rejected');
select public.test_invalid('select public.league_ops_action(''submit_report'',''{"fixture_id":"neutral","home_score":2,"away_score":1,"cards":[{"player_id":"p2","yellow":1,"red":false},{"player_id":"p2","yellow":1,"red":false}]}'')','duplicate card player rejected');
select public.test_ok(jsonb_array_length(public.league_ops_action('submit_report','{"fixture_id":"neutral","home_score":2,"away_score":1,"body":"Synthetic report","cards":[{"player_id":"p2","yellow":2,"red":false},{"player_id":"p4","yellow":0,"red":true}]}')->'reports'->0->'cards')=2,'structured cards accepted');
reset role;
select public.test_ok((select jsonb_array_length(cards)=2 from league_ops.reports where fixture_id='neutral'),'structured cards persisted');
-- Test an approved match without consuming the original pending report used in transfer tests.
insert into league_private.snapshot(id,state,revision) select 2,state,revision from league_private.snapshot where id=1;
update league_private.snapshot set state=jsonb_set(state,'{league,weeklyFixtures,1,status}','"played"') where id=1;
update league_ops.reports set status='approved' where fixture_id='neutral';
set role authenticated;
select public.test_login(2);
select public.test_ok(jsonb_array_length(public.league_referee_appeal_v1('mine','{}')->'cards')=1,'player sees only own approved cards');
select public.test_ok(jsonb_array_length(public.league_referee_appeal_v1('submit','{"fixture_id":"neutral","category":"card","body":"Synthetic card appeal"}')->'items')=1,'player files own match appeal');
select public.test_ok(jsonb_array_length(public.league_referee_appeal_v1('submit','{"fixture_id":"neutral","category":"card","body":"Duplicate appeal"}')->'items')=1,'duplicate appeal idempotent');
select public.test_login(4);
select public.test_ok(jsonb_array_length(public.league_referee_appeal_v1('mine','{}')->'items')=0,'other player cannot see appeal');
select public.test_login(3);
select public.test_ok((public.league_ops_view()->'appeals'->0->>'body') is null,'referee cannot see private appeal body');
select public.test_ok((public.league_ops_action('reply_appeal',jsonb_build_object('appeal_id',public.league_ops_view()->'appeals'->0->>'id','response','Synthetic response'))->'appeals'->0->>'status')='reviewing','assigned referee responds');
select public.test_denied(format('select public.league_ops_action(''decide_appeal'',%L)',jsonb_build_object('appeal_id',public.league_ops_view()->'appeals'->0->>'id','status','approved','response','Synthetic decision')::text),'referee cannot decide appeal');
select public.test_login(1,true);
select public.test_ok((public.league_ops_action('decide_appeal',jsonb_build_object('appeal_id',public.league_ops_view()->'appeals'->0->>'id','status','approved','response','Synthetic decision'))->'appeals'->0->>'status')='approved','manager decides appeal');
select public.test_login(2);
select public.test_ok(public.league_referee_appeal_v1('mine','{}')->'items'->0->>'status'='approved','player receives decision');
reset role;
update league_private.snapshot s set state=b.state,revision=b.revision from league_private.snapshot b where s.id=1 and b.id=2;
delete from league_private.snapshot where id=2;
update league_ops.reports set status='pending' where fixture_id='neutral';
select public.test_ok(not has_table_privilege('authenticated','league_ops.referee_appeals','SELECT'),'appeal table private');
select public.test_ok(not has_function_privilege('anon','public.league_referee_appeal_v1(text,jsonb)','EXECUTE'),'anonymous appeal denied');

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

-- Regression: a verified player who is both manager and captain.
insert into league_player_v1.bindings values('00000000-0000-0000-0000-000000000001','p1');
insert into league_market.captain_accounts values('00000000-0000-0000-0000-000000000001','A');
update auth.users set raw_app_meta_data='{"league_admin":true}' where id='00000000-0000-0000-0000-000000000006';
update league_private.snapshot set state=jsonb_set(state,'{league,players}',state#>'{league,players}'||'[{"id":"p1","name":"Test Manager Captain","team":"A"}]'::jsonb) where id=1;
set role authenticated;
select public.test_login(1,true);
select public.test_ok((public.league_referee_application_v1('mine','{}')->>'eligible')::boolean,'linked manager captain eligible');
select public.test_ok(public.league_referee_application_v1('preview','{"note":"Test reason"}')->>'letter' like '%Test Manager Captain%','manager captain letter preview');
select public.test_ok(public.test_apply('Test reason')->>'status'='pending','manager captain applies');
select public.test_denied('select public.league_referee_application_v1(''approve'',''{"id":"00000000-0000-0000-0000-000000000001","consent":true}'')','manager cannot approve own application');
select public.test_login(6,true);
select public.test_ok(public.league_referee_application_v1('approve','{"id":"00000000-0000-0000-0000-000000000001","consent":true}')->>'status'='approved','second manager approves');
select public.test_login(1,true);
select public.test_ok((public.league_ops_role()->>'admin')::boolean and (public.league_ops_role()->>'referee')::boolean and public.league_ops_role()->>'captain_team'='A','all four roles preserved');
select public.test_login(6,true);
select public.test_denied('select public.league_ops_action(''assign_referee'',''{"fixture_id":"own","referee_id":"00000000-0000-0000-0000-000000000001"}'')','manager referee own team blocked');
reset role;
-- Use a new neutral match, since the original fixture has a pending historical report.
update league_private.snapshot set state=jsonb_set(state,'{league,weeklyFixtures}',state#>'{league,weeklyFixtures}'||jsonb_build_array(jsonb_build_object('id','neutral2','home','B','away','C','date',(current_date-1)::text,'slot','4','status','scheduled'))) where id=1;
set role authenticated;
select public.test_login(1,true);
select public.test_denied('select public.league_ops_action(''assign_referee'',''{"fixture_id":"neutral2","referee_id":"00000000-0000-0000-0000-000000000001"}'')','manager referee cannot self assign');
select public.test_login(6,true);
select public.test_ok(exists(select 1 from jsonb_array_elements(public.league_ops_action('assign_referee','{"fixture_id":"neutral2","referee_id":"00000000-0000-0000-0000-000000000001"}')->'assignments') x where x->>'fixture_id'='neutral2'),'second manager assigns neutral game');
select public.test_login(1,true);
select public.test_ok(exists(select 1 from jsonb_array_elements(public.league_ops_view()->'assignments') x where x->>'fixture_id'='neutral2' and (x->>'mine')::boolean),'manager referee sees own assigned game');
select public.test_ok(exists(select 1 from jsonb_array_elements(public.league_ops_action('submit_report','{"fixture_id":"neutral2","home_score":1,"away_score":0,"body":"Synthetic report"}')->'reports') x where x->>'fixture_id'='neutral2' and (x->>'mine')::boolean and not (x->>'can_decide')::boolean),'manager referee submits but cannot decide own report');
select public.test_denied(format('select public.league_ops_action(''decide_report'',%L)',jsonb_build_object('report_id',(select x->>'id' from jsonb_array_elements(public.league_ops_view()->'reports') x where x->>'fixture_id'='neutral2'),'decision','approved','reason','Synthetic decision')::text),'manager referee own report approval denied');
reset role;

-- Standalone manager exception; an unlinked captain is still ineligible.
insert into league_market.captain_accounts values('00000000-0000-0000-0000-000000000005','C');
set role authenticated;
select public.test_login(5);
select public.test_denied('select public.league_referee_application_v1(''preview'',''{"name":"Unlinked Captain"}'')','unlinked captain cannot apply');
select public.test_login(6,false);
select public.test_denied('select public.league_referee_application_v1(''preview'',''{"name":"Test Manager"}'')','manager role requires verified JWT claim');
select public.test_login(6,true);
select public.test_ok((public.league_referee_application_v1('mine','{}')->>'eligible')::boolean and (public.league_referee_application_v1('mine','{}')->>'needs_name')::boolean,'standalone manager eligible');
select public.test_ok(public.league_referee_application_v1('preview','{"name":"Test Manager","note":"Reason"}')->>'letter' like '%Test Manager%Reason%','standalone manager letter');
select public.test_ok(public.league_referee_application_v1('apply',jsonb_build_object('name','Test Manager','consent',true,'confirmed_letter',public.league_referee_application_v1('preview','{"name":"Test Manager"}')->>'letter'))->>'status'='pending','standalone manager applies');
select public.test_ok(public.league_referee_application_v1('withdraw','{}')->>'status'='withdrawn','standalone manager can withdraw');
reset role;
update league_ops.referee_applications set updated_at=now()-interval '25 hours' where user_id='00000000-0000-0000-0000-000000000006';
set role authenticated;
select public.test_login(6,true);
select public.test_ok(public.league_referee_application_v1('apply',jsonb_build_object('name','Test Manager','consent',true,'confirmed_letter',public.league_referee_application_v1('preview','{"name":"Test Manager"}')->>'letter'))->>'status'='pending','standalone manager reapplies');
select public.test_denied('select public.league_referee_application_v1(''approve'',''{"id":"00000000-0000-0000-0000-000000000006","consent":true}'')','standalone manager cannot approve self');
select public.test_login(1,true);
select public.test_ok(exists(select 1 from jsonb_array_elements(public.league_referee_application_v1('list','{}')->'items') x where x->>'id'='00000000-0000-0000-0000-000000000006' and (x->>'can_approve')::boolean and x->>'name'='Test Manager'),'standalone manager visible to other manager');
select public.test_ok(public.league_referee_application_v1('approve','{"id":"00000000-0000-0000-0000-000000000006","consent":true}')->>'status'='approved','other manager approves standalone manager');
select public.test_login(6,true);
select public.test_ok((public.league_ops_role()->>'admin')::boolean and (public.league_ops_role()->>'referee')::boolean,'standalone manager has both roles');
reset role;
select public.test_ok((select player_id is null from league_ops.referee_applications where user_id='00000000-0000-0000-0000-000000000006'),'no fake player record created');
