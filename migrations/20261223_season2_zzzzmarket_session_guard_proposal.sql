-- PROPOSAL ONLY: preserve exact established market RPC signatures and behavior
-- before the first normalized activation. Thereafter even non-snapshot actions
-- (listing, inquiry, replies, read acknowledgements) require a live session.
begin;
create function league_seasons.market_normalized_session_guard_v2(require_identity boolean) returns void
language plpgsql stable security definer set search_path=pg_catalog as $$
declare who uuid:=auth.uid();
begin
 if not exists(select 1 from league_seasons.current_pointer where singleton) then return;end if;
 if who is null then
  if require_identity then raise exception 'Verified active account required' using errcode='42501';end if;
 elsif league_player_v1.active_uid() is distinct from who then raise exception 'Verified active account required' using errcode='42501';end if;
end $$;
revoke all on function league_seasons.market_normalized_session_guard_v2(boolean) from public,anon,authenticated,service_role;

-- Keep the existing function bodies internally without preserving a second
-- callable path. Recreate both private and public wrappers under exact old names.
alter function league_market.act_market(text,text,uuid,boolean) rename to act_market_legacy_v1;
alter function league_market.view_market() rename to view_market_legacy_v1;
alter function league_market.captain_sale(text,text,boolean) rename to captain_sale_legacy_v1;
revoke all on function league_market.act_market_legacy_v1(text,text,uuid,boolean),league_market.view_market_legacy_v1(),league_market.captain_sale_legacy_v1(text,text,boolean) from public,anon,authenticated,service_role;
create function league_market.act_market(action text,player_id_arg text default null,request_id_arg uuid default null,confirm_player boolean default false) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$
begin perform league_seasons.market_normalized_session_guard_v2(true);return league_market.act_market_legacy_v1(action,player_id_arg,request_id_arg,confirm_player);end $$;
create function league_market.view_market() returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
begin perform league_seasons.market_normalized_session_guard_v2(false);return league_market.view_market_legacy_v1();end $$;
create function league_market.captain_sale(player_id_arg text,successor_id_arg text,consent_arg boolean) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$
begin perform league_seasons.market_normalized_session_guard_v2(true);return league_market.captain_sale_legacy_v1(player_id_arg,successor_id_arg,consent_arg);end $$;
revoke all on function league_market.act_market(text,text,uuid,boolean),league_market.view_market(),league_market.captain_sale(text,text,boolean) from public,anon,authenticated,service_role;
grant execute on function league_market.act_market(text,text,uuid,boolean),league_market.captain_sale(text,text,boolean) to authenticated;
grant execute on function league_market.view_market() to anon,authenticated;
create or replace function public.league_market_action(action text,player_id_arg text default null,request_id_arg uuid default null,confirm_player boolean default false) returns jsonb
language sql security invoker set search_path=pg_catalog,league_market as $$select league_market.act_market(action,player_id_arg,request_id_arg,confirm_player)$$;
create or replace function public.league_market_view() returns jsonb language sql security invoker set search_path=pg_catalog,league_market as $$select league_market.view_market()$$;
create or replace function public.league_captain_sale(player_id_arg text,successor_id_arg text,consent_arg boolean) returns jsonb
language sql security invoker set search_path=pg_catalog as $$select league_market.captain_sale(player_id_arg,successor_id_arg,consent_arg)$$;
revoke all on function public.league_market_action(text,text,uuid,boolean),public.league_market_view(),public.league_captain_sale(text,text,boolean) from public,anon,authenticated,service_role;
grant execute on function public.league_market_action(text,text,uuid,boolean),public.league_captain_sale(text,text,boolean) to authenticated;
grant execute on function public.league_market_view() to anon,authenticated;
notify pgrst,'reload schema';
commit;
