\set ON_ERROR_STOP on
create function public.deadline_login(i int, admin boolean default false) returns void language plpgsql as $$
begin perform set_config('request.jwt.claims',jsonb_build_object('sub','00000000-0000-0000-0000-00000000000'||i,'session_id','10000000-0000-0000-0000-00000000000'||i,'app_metadata',jsonb_build_object('league_admin',admin))::text,false);end $$;
create function public.deadline_assert(ok boolean, label text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'FAIL: %',label; end if; raise notice 'PASS: %',label;end $$;
create function public.deadline_reject(q text,label text) returns void language plpgsql as $$
begin begin execute q; exception when others then raise notice 'PASS: % (% %)',label,SQLSTATE,SQLERRM;return;end;raise exception 'FAIL: %',label;end $$;
set role authenticated;
select public.deadline_login(2);
select public.deadline_assert(public.league_referee_application_v1('mine','{}')->>'recruitment_open'='false','closed status');
select public.deadline_reject($q$select public.league_referee_application_v1('apply','{}')$q$,'closed application denied');
select public.deadline_reject($q$select public.league_referee_application_v1('preview','{}')$q$,'closed preview denied');
select public.deadline_reject($q$select league_ops.referee_application('apply','{}')$q$,'direct internal API denied');
select public.deadline_reject($q$select public.league_referee_application_v1('set_deadline','{}')$q$,'non-manager cannot schedule');
select public.deadline_login(1,true);
select public.deadline_assert(public.league_referee_application_v1('settings','{}')->>'open'='false','manager sees closed recruitment');
select public.deadline_assert(public.league_referee_application_v1('set_deadline',jsonb_build_object('opens_at',now()-interval '1 day','closes_at',now()+interval '1 day'))->>'open'='true','manager reopens');
select public.deadline_login(2);
select public.deadline_assert(public.league_referee_application_v1('mine','{}')->>'recruitment_open'='true','player sees reopened recruitment');
select public.deadline_assert(public.league_referee_application_v1('preview','{}') ? 'letter','preview works while open');
select public.deadline_login(1,true);
select public.deadline_reject($q$select public.league_referee_application_v1('set_deadline','{"opens_at":null,"closes_at":null}')$q$,'null dates rejected');
select public.deadline_assert((select count(*)=0 from league_ops.referee_applications),'existing application data untouched');
reset role;
