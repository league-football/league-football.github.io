begin;
alter table league_survey.invites add column player_id text unique;
-- A reader's role is not enough: a live authenticated session is also required.
create function public.league_survey_issue_invite(p_player_id text) returns jsonb
language plpgsql security definer set search_path=pg_catalog,league_survey as $$
declare token text; expiry timestamptz;
begin
 if not league_survey.can_read_individual() or not exists(select 1 from auth.sessions s where s.user_id=auth.uid() and s.id::text=auth.jwt()->>'session_id') then return jsonb_build_object('status','forbidden');end if;
 if not coalesce((select enabled from league_survey.settings where id for update),false) then return jsonb_build_object('status','closed');end if;
 if p_player_id is null or char_length(p_player_id)>120 or not exists(select 1 from league_private.snapshot s cross join lateral jsonb_array_elements(s.state#>'{league,players}') p where s.id=1 and p->>'id'=p_player_id) then return jsonb_build_object('status','invalid');end if;
 if exists(select 1 from league_survey.invites where player_id=p_player_id) then return jsonb_build_object('status','issued');end if;
 token=encode(extensions.gen_random_bytes(16),'hex');expiry=now()+interval '30 days';
 insert into league_survey.invites(token_hash,expires_at,player_id) values(extensions.digest(token,'sha256'),expiry,p_player_id);
 return jsonb_build_object('status','ready','token',token,'expires_at',expiry);
exception when unique_violation then return jsonb_build_object('status','issued');
end $$;
create function public.league_survey_check_invite(p_code text) returns jsonb language plpgsql stable security definer
set search_path=pg_catalog,league_survey as $$
begin
 if not coalesce((select enabled from league_survey.settings where id),false) or p_code is null or p_code !~ '^[a-fA-F0-9]{32}$' then return jsonb_build_object('valid',false);end if;
 return jsonb_build_object('valid',exists(select 1 from league_survey.invites i where i.token_hash=extensions.digest(lower(p_code),'sha256') and i.expires_at>now() and not exists(select 1 from league_survey.responses r where r.token_hash=i.token_hash)));
end $$;
revoke all on function public.league_survey_issue_invite(text) from public,anon,authenticated;
grant execute on function public.league_survey_issue_invite(text) to authenticated;
revoke all on function public.league_survey_check_invite(text) from public,anon,authenticated;
grant execute on function public.league_survey_check_invite(text) to anon,authenticated;
commit;