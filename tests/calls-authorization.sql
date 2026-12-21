-- Disposable fixture only. Two distinct verified managers and a regular player.
create function public.calls_assert(ok boolean, label text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'FAIL: %',label;end if;raise notice 'PASS: %',label;end $$;
create function public.calls_login(i int, admin boolean default false) returns void language plpgsql as $$
begin perform set_config('request.jwt.claims',jsonb_build_object('sub','00000000-0000-0000-0000-00000000000'||i,'session_id','10000000-0000-0000-0000-00000000000'||i,'app_metadata',jsonb_build_object('league_admin',admin))::text,false);end $$;
create function public.calls_reject(q text, expected text, label text) returns void language plpgsql as $$
begin begin execute q; exception when others then if SQLSTATE=expected then raise notice 'PASS: %',label;return;end if;raise;end;raise exception 'FAIL: %',label;end $$;
select public.calls_assert(not has_table_privilege('authenticated','public.league_calls','SELECT,INSERT,UPDATE,DELETE'),'raw table is inaccessible');
select public.calls_assert(not has_function_privilege('anon','public.league_calls_publish(jsonb)','EXECUTE'),'anonymous publish denied');
select public.calls_assert(has_function_privilege('anon','public.league_calls_feed()','EXECUTE'),'news publicly readable');
create temp table saved_window as select * from league_ops.referee_recruitment_window;
set role authenticated;
select public.calls_login(2);
select public.calls_assert(public.league_player_account_v1('view','{}')->>'admin'='false','ordinary account not a manager');
select public.calls_reject($q$select public.league_calls_publish('{"title":"blocked"}')$q$,'42501','ordinary player cannot publish');
select public.calls_login(1,true);
select public.calls_assert(public.league_player_account_v1('view','{}')->>'admin'='true','manager one verified');
select public.league_calls_publish(jsonb_build_object('title','عضویت در تیم داوری','body','Synthetic', 'starts',now()-interval '1 hour','ends',now()+interval '1 hour','sync',false));
select public.calls_assert(public.league_calls_feed()->0->>'status'='active','active status calculated by server');
select public.calls_reject($q$select public.league_calls_publish(jsonb_build_object('title','Invalid','body','Synthetic','starts',now()+interval '2 hours','ends',now(),'sync',false))$q$,'23514','invalid range rejected');
select public.calls_login(5,true);
select public.calls_assert(public.league_player_account_v1('view','{}')->>'admin'='true','manager two verified');
select public.league_calls_publish(jsonb_build_object('title','Future','body','Synthetic','starts',now()+interval '1 hour','ends',now()+interval '2 hours'));
select public.league_calls_publish(jsonb_build_object('title','Past','body','Synthetic','starts',now()-interval '2 hours','ends',now()-interval '1 hour','sync',false));
reset role;
select public.calls_assert((select to_jsonb(w) from league_ops.referee_recruitment_window w)=(select to_jsonb(w) from saved_window w),'publishing without opt-in preserves referee window');
select public.calls_assert((select count(*)=3 from public.league_calls),'both managers published and records persisted');
select public.calls_assert((select count(*)=1 from jsonb_array_elements(public.league_calls_feed()) r where r->>'status'='scheduled'),'future state based on server time');
select public.calls_assert((select count(*)=1 from jsonb_array_elements(public.league_calls_feed()) r where r->>'status'='ended'),'ended state based on server time');
set role authenticated;
select public.calls_login(5,true);
select public.league_calls_publish(jsonb_build_object('title','Explicit opt-in','body','Synthetic','starts',now()-interval '1 minute','ends',now()+interval '30 minutes','sync',true));
select public.calls_assert(public.league_referee_application_v1('settings','{}')->>'open'='true','explicit opt-in updates server schedule');
reset role;
select public.calls_assert((select count(*)=0 from league_ops.referees),'publishing never grants referee role');
set role anon;
select public.calls_assert(jsonb_array_length(public.league_calls_feed())=4,'public news feed contains all four calls');
reset role;
