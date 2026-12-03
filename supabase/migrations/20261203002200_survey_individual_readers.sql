begin;
-- Explicitly scoped readers; no general database privilege or public response export.
create table league_survey.individual_viewers(
 user_id uuid primary key references auth.users(id) on delete cascade,
 granted_at timestamptz not null default now()
);
alter table league_survey.individual_viewers enable row level security;
revoke all on league_survey.individual_viewers from public,anon,authenticated;
do $$
begin
 if (select count(*) from auth.users where email_confirmed_at is not null and raw_app_meta_data->>'league_admin'='true')<>2 then
  raise exception 'Expected exactly two existing verified league admins';
 end if;
 insert into league_survey.individual_viewers(user_id)
 select id from auth.users where email_confirmed_at is not null and raw_app_meta_data->>'league_admin'='true';
end $$;
create function league_survey.can_read_individual() returns boolean language sql stable security definer
set search_path=pg_catalog,league_survey as $$
 select league_insights.is_admin() and exists(select 1 from league_survey.individual_viewers where user_id=auth.uid())
$$;
revoke all on function league_survey.can_read_individual() from public,anon,authenticated;
-- Staging stays closed. A future authorized production deployment must provide
-- a new explicit notice (version 2 or later) naming the two permitted readers.
-- Existing version-1 acknowledgements never authorize this view.
create function public.league_survey_individual_read(p_response uuid default null,p_offset integer default 0) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,league_survey as $$
declare result jsonb;
begin
 if not league_survey.can_read_individual() then return jsonb_build_object('status','forbidden');end if;
 if not coalesce((select enabled from league_survey.settings where id),false) then return jsonb_build_object('status','closed','authorized',true);end if;
 if not exists(select 1 from auth.sessions s where s.user_id=auth.uid() and s.id::text=auth.jwt()->>'session_id') then return jsonb_build_object('status','forbidden');end if;
 if p_offset is null or p_offset<0 or p_offset>10000 then return jsonb_build_object('status','invalid');end if;
 if p_response is not null then
  select jsonb_build_object('status','ready','response',jsonb_build_object('id',r.request_id,'created_at',r.created_at,'answers',r.answers)) into result
  from league_survey.responses r where r.request_id=p_response and r.delete_after>now() and r.notice_version>=2;
  return coalesce(result,jsonb_build_object('status','not_found'));
 end if;
 select jsonb_build_object('status','ready','rows',coalesce(jsonb_agg(x),'[]'::jsonb)) into result from
 (select r.request_id as id,r.answers->>'q01' as name,r.created_at
 from league_survey.responses r where r.delete_after>now() and r.notice_version>=2
 order by r.created_at desc,r.request_id limit 25 offset p_offset) x;
 return result;
end $$;
revoke all on function public.league_survey_individual_read(uuid,integer) from public,anon,authenticated;
grant execute on function public.league_survey_individual_read(uuid,integer) to authenticated;
commit;