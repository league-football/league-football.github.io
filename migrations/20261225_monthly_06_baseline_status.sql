-- Apply only after monthly-performance-activation-proposal.sql. No data writes.
begin;
-- Draft-team saves replace equivalent roster rows transactionally. The explicit
-- tier belongs to the season + stable ID, not that transient row. Both setter
-- and activation check current membership; orphan draft values are never used.
alter table league_monthly.baseline_draft drop constraint baseline_draft_season_id_player_id_fkey;
alter table league_monthly.baseline_draft add constraint baseline_draft_season_fk
 foreign key(season_id) references league_seasons.season_registry(season_id);
create function public.league_performance_baseline_status_v1(sid text,expected_revision bigint)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare r league_seasons.season_registry%rowtype;s jsonb;rows jsonb;missing int;
begin
 if auth.uid() is null or not coalesce(league_seasons.core_manager(),false) then raise exception 'verified manager required' using errcode='42501';end if;
 -- Lock snapshot before registry, matching season lifecycle operation order.
 select state into s from league_private.snapshot where id=1 for share;
 select * into r from league_seasons.season_registry where season_id=sid for share;
 if not found or r.status not in ('draft','ready') or r.revision is distinct from expected_revision then raise exception 'draft or revision changed; refresh' using errcode='PT409';end if;
 select coalesce(jsonb_agg(jsonb_build_object('playerId',p.player_id,'tier',case when old.price~'^[1-6]$' then old.price::int else d.tier end,'source',case when old.price~'^[1-6]$' then 'inherited' when d.tier is not null then 'explicit' else 'missing' end) order by p.player_id),'[]') into rows
 from league_seasons.season_roster p
 left join lateral(select x->>'price' price from jsonb_array_elements(coalesce(s#>'{league,players}','[]')) x where x->>'id'=p.player_id limit 1) old on true
 left join league_monthly.baseline_draft d on d.season_id=p.season_id and d.player_id=p.player_id
 where p.season_id=sid;
 select count(*) into missing from jsonb_array_elements(rows) x where x->>'source'='missing';
 return jsonb_build_object('seasonId',sid,'revision',r.revision,'rows',rows,'missing',missing);
end $$;
revoke all on function public.league_performance_baseline_status_v1(text,bigint) from public,anon,authenticated,service_role;
grant execute on function public.league_performance_baseline_status_v1(text,bigint) to authenticated;
notify pgrst,'reload schema';
commit;
