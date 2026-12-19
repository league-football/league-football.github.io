\set ON_ERROR_STOP on
create function public.deadline_login(i int, admin boolean default false) returns void language plpgsql as $$
begin perform set_config('request.jwt.claims',jsonb_build_object('sub','00000000-0000-0000-0000-00000000000'||i,'session_id','10000000-0000-0000-0000-00000000000'||i,'app_metadata',jsonb_build_object('league_admin',admin))::text,false);end $$;
create function public.deadline_assert(ok boolean, label text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'FAIL: %',label; end if; raise notice 'PASS: %',label;end $$;
create function public.deadline_reject(q text,label text,expected_state text,expected_message text) returns void language plpgsql as $$
begin begin execute q; exception when others then if SQLSTATE <> expected_state or SQLERRM <> expected_message then raise exception 'FAIL: % unexpected error % %',label,SQLSTATE,SQLERRM; end if; raise notice 'PASS: % (% %)',label,SQLSTATE,SQLERRM;return;end;raise exception 'FAIL: %',label;end $$;
set role authenticated;
select public.deadline_login(2);
select public.deadline_assert(public.league_referee_application_v1('mine','{}')->>'recruitment_open'='false','closed status');
select public.deadline_reject($q$select public.league_referee_application_v1('apply','{}')$q$,'closed application denied','22023','referee recruitment is closed');
select public.deadline_reject($q$select public.league_referee_application_v1('preview','{}')$q$,'closed preview denied','22023','referee recruitment is closed');
select public.deadline_reject($q$select league_ops.referee_application('apply','{}')$q$,'direct internal API denied','42501','permission denied for function referee_application');
select public.deadline_reject($q$select public.league_referee_application_v1('set_deadline','{}')$q$,'non-manager cannot schedule','42501','manager required');
select public.deadline_login(1,true);
select public.deadline_assert(public.league_referee_application_v1('settings','{}')->>'open'='false','manager sees closed recruitment');
select public.deadline_assert(public.league_referee_application_v1('set_deadline',jsonb_build_object('opens_at',now()-interval '1 day','closes_at',now()+interval '1 day'))->>'open'='true','manager reopens');
select public.deadline_login(2);
select public.deadline_assert(public.league_referee_application_v1('mine','{}')->>'recruitment_open'='true','player sees reopened recruitment');
select public.deadline_assert(public.league_referee_application_v1('preview','{}') ? 'letter','preview works while open');
select public.deadline_login(1,true);
select public.deadline_reject($q$select public.league_referee_application_v1('set_deadline','{"opens_at":null,"closes_at":null}')$q$,'null dates rejected','P0001','invalid date range');
begin;
select public.deadline_assert(public.league_referee_application_v1('set_deadline',jsonb_build_object('opens_at',now(),'closes_at',now()+interval '1 day'))->>'open'='true','exact opening included');
select public.deadline_assert(public.league_referee_application_v1('set_deadline',jsonb_build_object('opens_at',now()-interval '1 day','closes_at',now()))->>'open'='false','exact closing excluded');
select public.deadline_assert(public.league_referee_application_v1('set_deadline',jsonb_build_object('opens_at',now()+interval '1 day','closes_at',now()+interval '2 days'))->>'open'='false','future opening closed');
rollback;
reset role;
select public.deadline_assert((select count(*)=0 from league_ops.referee_applications),'existing application data untouched');
