-- Additive manager read-only recommendation projection. Never assigns/refuses
-- a fixture automatically; rely on existing hard eligibility RPC.
begin;
create or replace function public.league_referee_assignment_scores_v1(sid text,fid text)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare who uuid:=league_player_v1.active_uid();m league_seasons.match_v2%rowtype;
 base jsonb; c jsonb; grade_info jsonb; out jsonb:='[]'; selected_month text; approved boolean:=false;
begin
 if who is null or who is distinct from auth.uid() or not coalesce(league_seasons.is_admin(),false) then raise exception 'Verified manager required' using errcode='42501';end if;
 select * into m from league_seasons.match_v2 where season_id=sid and fixture_id=fid;
 if not found or m.status<>'scheduled' then raise exception 'Scheduled match required' using errcode='22023';end if;
 base:=public.league_match_v2_action('referee-suggestions',jsonb_build_object('seasonId',sid,'id',fid));
 select month into selected_month from league_monthly.month_boundary where (now() at time zone 'Asia/Tehran')::date>=starts_on and (now() at time zone 'Asia/Tehran')::date<ends_before;
 for c in select value from jsonb_array_elements(coalesce(base->'referees','[]')) loop
  grade_info:=league_monthly.referee_priority(sid,(c->>'id')::uuid);
  approved:=approved or coalesce(grade_info->'scoreApproved'='true'::jsonb,false);
  out:=out||jsonb_build_array(c||grade_info);
 end loop;
 return jsonb_build_object('referees',out,'scoreMonth',case when approved then selected_month end,'assignedRefereeId',m.referee_uid,'fixture',jsonb_build_object('id',fid,'day',m.match_date,'slot',m.slot,'homeTeamId',m.home_team_id,'awayTeamId',m.away_team_id,'assignedRefereeId',m.referee_uid));
end $$;
revoke all on function public.league_referee_assignment_scores_v1(text,text) from public,anon,authenticated;
grant execute on function public.league_referee_assignment_scores_v1(text,text) to authenticated;
commit;
