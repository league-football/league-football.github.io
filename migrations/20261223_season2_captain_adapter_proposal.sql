-- Lifecycle role adapter: preserve old captain mappings privately, never remove accounts or identities.
-- Only invoked inside the manager-confirmed, independently certified season activation transaction.
create table league_seasons.captain_binding_history(season_id text not null,team text not null,user_id uuid not null,recorded_at timestamptz not null default now(),primary key(season_id,team));
alter table league_seasons.captain_binding_history enable row level security;
revoke all on league_seasons.captain_binding_history from public,anon,authenticated;
create function league_seasons.sync_captains(sid text,old_sid text) returns void language plpgsql security definer set search_path=pg_catalog as $$
declare expected int;actual int;
begin
 if not league_seasons.core_manager() or not exists(select 1 from league_seasons.season_registry where season_id=sid and status='ready') then raise exception 'Certified manager activation required' using errcode='42501';end if;
 -- A new team's captain must have a verified, non-suspended stable linked player identity.
 select count(*) into expected from league_seasons.season_teams where season_id=sid;
 select count(distinct b.uid) into actual from league_seasons.season_teams t join league_player_v1.bindings b on b.player_id=t.captain_id join auth.users u on u.id=b.uid where t.season_id=sid and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now()) and not exists(select 1 from league_player_v1.account_restrictions ar where ar.uid=b.uid);
 if expected<2 or actual<>expected then raise exception 'Each new captain needs a verified linked account';end if;
 lock table league_market.captain_accounts in exclusive mode;
 insert into league_seasons.captain_binding_history(season_id,team,user_id) select old_sid,team,user_id from league_market.captain_accounts on conflict do nothing;
 -- This is a season-role mapping change, not deletion of a user's account or binding.
 delete from league_market.captain_accounts;
 insert into league_market.captain_accounts(team,user_id) select t.name,b.uid from league_seasons.season_teams t join league_player_v1.bindings b on b.player_id=t.captain_id where t.season_id=sid;
end $$;
revoke all on function league_seasons.sync_captains(text,text) from public,anon,authenticated;
