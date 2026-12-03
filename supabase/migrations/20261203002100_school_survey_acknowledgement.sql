begin;
-- Explicit acknowledgement is checked by the server before any authorized collection.
alter table league_survey.responses add column notice_version integer not null default 1 check(notice_version=1);
drop function public.league_survey_submit(text,uuid,jsonb);
create function public.league_survey_submit(p_code text,p_request uuid,p_answers jsonb,p_notice_version integer,p_consent boolean) returns jsonb language plpgsql security definer
set search_path=pg_catalog,league_survey as $$
begin
 if not coalesce((select enabled from league_survey.settings where id),false) then return jsonb_build_object('status','closed');end if;
 if p_consent is distinct from true or p_notice_version is distinct from 1 then return jsonb_build_object('status','invalid');end if;
 return league_survey.ingest(p_code,p_request,p_answers);
end $$;
revoke all on function public.league_survey_submit(text,uuid,jsonb,integer,boolean) from public,anon,authenticated;
grant execute on function public.league_survey_submit(text,uuid,jsonb,integer,boolean) to anon,authenticated;
commit;