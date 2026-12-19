\set ON_ERROR_STOP on
-- Run on the disposable database before the deadline migration.
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000003","session_id":"10000000-0000-0000-0000-000000000003","app_metadata":{}}',false);
select public.league_referee_application_v1('apply',jsonb_build_object('consent',true,'note','existing synthetic application','confirmed_letter',public.league_referee_application_v1('preview','{"note":"existing synthetic application"}')->>'letter'));
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000004","session_id":"10000000-0000-0000-0000-000000000004","app_metadata":{}}',false);
select public.league_referee_application_v1('apply',jsonb_build_object('consent',true,'confirmed_letter',public.league_referee_application_v1('preview','{}')->>'letter'));
reset role;
create table public.deadline_preservation_fixture as select to_jsonb(a) as record from league_ops.referee_applications a;
do $$ begin
  if (select count(*) from public.deadline_preservation_fixture) <> 2 then raise exception 'pre-migration fixture must contain two requests'; end if;
end $$;
