-- Applied to production as close_school_survey_preserve_private_results.
-- Retains the existing consent, two-manager allowlist, and response-retention rules.
begin;
update league_survey.settings set enabled=false where id;
create or replace function public.league_survey_submit(p_code text,p_request uuid,p_answers jsonb,p_notice_version integer,p_consent boolean)
returns jsonb language sql security invoker set search_path=pg_catalog as $$ select jsonb_build_object('status','closed') $$;
revoke all on function public.league_survey_submit(text,uuid,jsonb,integer,boolean) from public,anon,authenticated;
revoke all on function public.league_survey_issue_invite(text),public.league_survey_check_invite(text) from public,anon,authenticated;
create or replace function league_survey.guard_closed_response()
returns trigger language plpgsql set search_path=pg_catalog,league_survey as $$
begin
 if not coalesce((select enabled from league_survey.settings where id for share),false) then raise exception 'survey closed' using errcode='42501';end if;
 return new;
end $$;
revoke all on function league_survey.guard_closed_response() from public,anon,authenticated;
drop trigger if exists guard_closed_response on league_survey.responses;
create trigger guard_closed_response before insert on league_survey.responses for each row execute function league_survey.guard_closed_response();
select league_survey.release_report('[]'::jsonb);
create or replace function public.league_survey_admin_results()
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,league_survey as $$
declare r jsonb;
begin
 if not league_survey.can_read_individual() or league_player_v1.active_uid() is null then return jsonb_build_object('status','forbidden');end if;
 select report||jsonb_build_object('suggestions',reviewed_suggestions,'released_at',released_at) into r from league_survey.released_report where id;
 return coalesce(r,jsonb_build_object('status','not_released'));
end $$;
revoke all on function public.league_survey_admin_results() from public,anon,authenticated;
grant execute on function public.league_survey_admin_results() to authenticated;
commit;