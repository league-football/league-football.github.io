-- Only new quote/list/inquire; historical pending quotes remain untouched.
begin;
create or replace function league_seasons.market_require_quote_v2(s jsonb,pid text,season_arg text,tier_arg integer,revision_arg text) returns void
language plpgsql stable set search_path=pg_catalog as $$
declare v jsonb:=league_seasons.market_dynamic_value_v2(s,pid);
begin
 if v->'active'='true'::jsonb then
  if not exists(select 1 from league_seasons.season_roster r where r.season_id=s#>>'{league,meta,seasonId}' and r.player_id=pid) then raise exception 'Unrostered profile cannot create a new market quote' using errcode='42501';end if;
  if s#>>'{league,meta,seasonId}' is distinct from season_arg or tier_arg is null or tier_arg not between 1 and 6 or v->>'tier' is distinct from tier_arg::text or v->>'revision' is distinct from revision_arg or revision_arg is null then raise exception 'Market price changed or is not verified; refresh and confirm a new quote' using errcode='PT409';end if;
 elsif season_arg is not null or tier_arg is not null or revision_arg is not null then raise exception 'Market price policy changed; refresh' using errcode='PT409';
 end if;
end $$;
commit;
