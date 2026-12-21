-- Fixture-only: never execute against production.
-- Fixtures use users 1/5 as managers, 2 as ordinary player, 3 as captain, 4 as referee.
update auth.users set raw_app_meta_data='{"league_admin":true}' where id='00000000-0000-0000-0000-000000000005';
insert into league_ops.referee_applications(user_id,player_id,applicant_name,status)
 values('00000000-0000-0000-0000-000000000004','p4','Other Player','approved');
insert into league_ops.referees(user_id,label,active) values('00000000-0000-0000-0000-000000000004','Other Player',true);
insert into league_ops.assignments(fixture_id,referee,assigned_by)
 values('own','00000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000001');
create function pg_temp.login_as(i int, manager boolean default false) returns void language plpgsql as $$
begin
 perform set_config('request.jwt.claims',jsonb_build_object('sub','00000000-0000-0000-0000-00000000000'||i,
 'session_id','10000000-0000-0000-0000-00000000000'||i,'app_metadata',jsonb_build_object('league_admin',manager))::text,false);
end $$;
do $$
declare p2 text:='00000000-0000-0000-0000-000000000002'; p3 text:='00000000-0000-0000-0000-000000000003'; p4 text:='00000000-0000-0000-0000-000000000004'; x jsonb;
begin
 perform pg_temp.login_as(1,true);
 x:=public.league_account_manage_v1('list_players','{}');
 assert jsonb_array_length(x->'items')=1 and x->'items'->0->>'id'=p2,'ordinary list excludes both captain and referee';
 begin perform public.league_account_manage_v1('remove_player',jsonb_build_object('id',p3,'confirm',true,'reason','test reason'));raise exception 'captain allowed';exception when insufficient_privilege then null;end;
 begin perform public.league_account_manage_v1('suspend_player',jsonb_build_object('id',p4,'confirm',true,'reason','test reason'));raise exception 'referee allowed';exception when insufficient_privilege then null;end;
 begin perform public.league_account_manage_v1('suspend_player',jsonb_build_object('id',p2,'reason','test reason'));raise exception 'missing confirmation allowed';exception when insufficient_privilege then null;end;
 perform public.league_account_manage_v1('suspend_referee',jsonb_build_object('id',p4,'confirm',true,'reason','test reason'));
 x:=public.league_account_manage_v1('list_referees','{}');
 assert (x->'items'->0->>'suspended')::boolean;
 perform pg_temp.login_as(4);
 assert (select not referee from league_ops.role_info());
 assert (public.league_player_account_v1('view','{}')->>'linked')::boolean;
 begin perform public.league_account_manage_v1('list_players','{}');raise exception 'ordinary allowed';exception when insufficient_privilege then null;end;
 perform pg_temp.login_as(5,true);
 perform public.league_account_manage_v1('restore_referee',jsonb_build_object('id',p4,'confirm',true));
 perform pg_temp.login_as(4);
 assert (select referee from league_ops.role_info());
 perform pg_temp.login_as(1,true);
 perform public.league_referee_application_v1('revoke',jsonb_build_object('id',p4,'decision','test reason'));
 assert (select not active from league_ops.referees where user_id=p4::uuid);
 assert (select status='revoked' from league_ops.referee_applications where user_id=p4::uuid);
 assert exists(select 1 from league_ops.assignments where referee=p4::uuid);
 perform public.league_account_manage_v1('suspend_player',jsonb_build_object('id',p2,'confirm',true,'reason','test reason'));
 perform pg_temp.login_as(2);
 assert league_player_v1.active_uid() is null;
 begin perform public.league_player_account_v1('view','{}');raise exception 'blocked access allowed';exception when insufficient_privilege then null;end;
 perform pg_temp.login_as(5,true);
 perform public.league_account_manage_v1('restore_player',jsonb_build_object('id',p2,'confirm',true));
 perform pg_temp.login_as(2);
 assert (public.league_player_account_v1('view','{}')->>'linked')::boolean;
 perform pg_temp.login_as(1,true);
 perform public.league_account_manage_v1('remove_player',jsonb_build_object('id',p2,'confirm',true,'reason','test reason'));
 assert exists(select 1 from league_player_v1.bindings where uid=p2::uuid);
 assert exists(select 1 from auth.users where id=p2::uuid);
 assert (select status='removed' from league_player_v1.account_restrictions where uid=p2::uuid);
 begin perform public.league_account_manage_v1('restore_player',jsonb_build_object('id',p2,'confirm',true));raise exception 'removed restored';exception when raise_exception then if sqlerrm<>'state changed' then raise;end if;end;
 perform pg_temp.login_as(2);
 assert league_player_v1.active_uid() is null;
 perform pg_temp.login_as(5,true);
 assert (select count(*) from league_player_v1.account_management_log)=5;
 assert not has_function_privilege('anon','public.league_account_manage_v1(text,jsonb)','execute');
 assert not has_table_privilege('authenticated','league_player_v1.account_restrictions','select');
 assert not has_table_privilege('authenticated','league_player_v1.account_management_log','insert');
end $$;
