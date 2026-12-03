begin;
-- Only newly consented, invited responses are visible to the two already designated accounts.
alter table league_survey.settings drop constraint league_survey_staging_only;
alter table league_survey.settings add column individual_enabled boolean not null default true;
alter table league_survey.responses drop constraint responses_notice_version_check;
alter table league_survey.responses alter column notice_version set default 2;
alter table league_survey.responses add constraint responses_notice_version_check check(notice_version in (1,2));
create or replace function public.league_survey_status() returns jsonb language sql stable security definer
set search_path=pg_catalog,league_survey as $$
 select jsonb_build_object('open',coalesce((select enabled from league_survey.settings where id),false),'schema_version',2)
$$;
create or replace function public.league_survey_submit(p_code text,p_request uuid,p_answers jsonb,p_notice_version integer,p_consent boolean) returns jsonb language plpgsql security definer
set search_path=pg_catalog,league_survey as $$
begin
 if not coalesce((select enabled from league_survey.settings where id),false) then return jsonb_build_object('status','closed');end if;
 if p_consent is distinct from true or p_notice_version is distinct from 2 then return jsonb_build_object('status','invalid');end if;
 return league_survey.ingest(p_code,p_request,p_answers);
end $$;
create or replace function public.league_survey_individual_read(p_response uuid default null,p_offset integer default 0) returns jsonb language plpgsql stable security definer
set search_path=pg_catalog,league_survey as $$
declare result jsonb;
begin
 if not league_survey.can_read_individual() then return jsonb_build_object('status','forbidden');end if;
 if not exists(select 1 from auth.sessions s where s.user_id=auth.uid() and s.id::text=auth.jwt()->>'session_id') then return jsonb_build_object('status','forbidden');end if;
 if not coalesce((select individual_enabled from league_survey.settings where id),false) then return jsonb_build_object('status','closed','authorized',true);end if;
 if p_offset is null or p_offset<0 or p_offset>10000 then return jsonb_build_object('status','invalid');end if;
 if p_response is not null then
  select jsonb_build_object('status','ready','response',jsonb_build_object('id',r.request_id,'created_at',r.created_at,'answers',r.answers)) into result
  from league_survey.responses r where r.request_id=p_response and r.delete_after>now() and r.notice_version=2;
  return coalesce(result,jsonb_build_object('status','not_found'));
 end if;
 select jsonb_build_object('status','ready','rows',coalesce(jsonb_agg(x),'[]'::jsonb)) into result from
 (select r.request_id as id,r.answers->>'q01' as name,r.created_at
 from league_survey.responses r where r.delete_after>now() and r.notice_version=2
 order by r.created_at desc,r.request_id limit 25 offset p_offset) x;
 return result;
end $$;
revoke all on function public.league_survey_status() from public,anon,authenticated;
revoke all on function public.league_survey_submit(text,uuid,jsonb,integer,boolean) from public,anon,authenticated;
revoke all on function public.league_survey_individual_read(uuid,integer) from public,anon,authenticated;
grant execute on function public.league_survey_status() to anon,authenticated;
grant execute on function public.league_survey_submit(text,uuid,jsonb,integer,boolean) to anon,authenticated;
grant execute on function public.league_survey_individual_read(uuid,integer) to authenticated;
-- Keep intake closed until the updated notice has been deployed. No invitations are created here.
select cron.schedule('league_survey_retention_daily','23 2 * * *','select league_survey.purge_expired();');
commit;