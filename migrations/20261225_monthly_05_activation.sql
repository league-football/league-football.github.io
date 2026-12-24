-- Requires monthly projection, official source, computation, and verified monthly-calendar-seed.sql.
-- No activation, policy insertion, player values or historical data changes occur by applying this file.
begin;
create table league_monthly.baseline_draft(
 season_id text not null,player_id text not null,tier int not null check(tier between 1 and 6),
 actor uuid not null,entered_at timestamptz not null default now(),primary key(season_id,player_id),
 foreign key(season_id,player_id) references league_seasons.season_roster(season_id,player_id)
);
alter table league_monthly.baseline_draft enable row level security;
revoke all on league_monthly.baseline_draft from public,anon,authenticated;
-- Manager explicitly supplies new player tier while target season is still draft/ready.
-- Existing player with verified integer initial price is carried, cannot silently be overridden.
create function public.league_performance_baseline_set_v1(sid text,pid text,tier_arg int,expected_revision bigint) returns boolean language plpgsql security definer set search_path=pg_catalog as $$
declare r league_seasons.season_registry%rowtype;
begin
 if not league_seasons.core_manager() then raise exception 'verified manager required' using errcode='42501';end if;
 select * into r from league_seasons.season_registry where season_id=sid for update;
 if r.status not in ('draft','ready') or r.revision is distinct from expected_revision or tier_arg not between 1 and 6 or not exists(select 1 from league_seasons.season_roster where season_id=sid and player_id=pid) then raise exception 'invalid draft baseline or revision' using errcode='22023';end if;
 if exists(select 1 from league_private.snapshot s cross join lateral jsonb_array_elements(coalesce(s.state#>'{league,players}','[]')) p where s.id=1 and p->>'id'=pid and p->>'price'~'^[1-6]$') then raise exception 'validated existing baseline must be preserved' using errcode='22023';end if;
 insert into league_monthly.baseline_draft(season_id,player_id,tier,actor) values(sid,pid,tier_arg,auth.uid())
 on conflict(season_id,player_id) do update set tier=excluded.tier,actor=excluded.actor,entered_at=now();
 -- Baseline changes invalidate any release certificate for the earlier draft revision.
 update league_seasons.season_registry set revision=revision+1 where season_id=sid;
 return true;
end $$;
revoke all on function public.league_performance_baseline_set_v1(text,text,int,bigint) from public,anon,authenticated;
grant execute on function public.league_performance_baseline_set_v1(text,text,int,bigint) to authenticated;
create function league_monthly.activate_new_season() returns trigger language plpgsql security definer set search_path=pg_catalog as $$
declare prev league_seasons.activation_baseline%rowtype; missing int; current_month text; today date:=(now() at time zone 'Asia/Tehran')::date;
begin
 -- Do not affect existing active season, legacy archive, resume, or drafts. Only the certified activation transaction.
 if new.status<>'active' or old.status not in ('ready','draft') then return new;end if;
 select * into prev from league_seasons.activation_baseline where season_id=new.season_id;
 if not found or prev.previous_season_id=new.season_id or not exists(select 1 from league_seasons.current_pointer where singleton and season_id=new.season_id) then return new;end if;
 if not exists(select 1 from league_monthly.month_boundary where greatest(new.start_date,today)>=starts_on and greatest(new.start_date,today)<ends_before) then raise exception 'Jalali calendar boundary required' using errcode='22023';end if;
 -- Preserve exactly stable existing ID and valid old integer price; no historical guessing.
 insert into league_monthly.valuation_baseline(season_id,player_id,tier,approved_by)
 select new.season_id,r.player_id,case when p.price~'^[1-6]$' then p.price::int else d.tier end,prev.actor
 from league_seasons.season_roster r
 left join lateral(select x->>'price' price from jsonb_array_elements(coalesce(prev.previous_state#>'{league,players}','[]')) x where x->>'id'=r.player_id limit 1) p on true
 left join league_monthly.baseline_draft d on d.season_id=r.season_id and d.player_id=r.player_id
 where r.season_id=new.season_id and (p.price~'^[1-6]$' or d.tier between 1 and 6)
 on conflict(season_id,player_id) do nothing;
 select count(*) into missing from league_seasons.season_roster r where r.season_id=new.season_id and not exists(select 1 from league_monthly.valuation_baseline v where v.season_id=r.season_id and v.player_id=r.player_id);
 if missing>0 then raise exception 'Explicit manager price 1–6 required for all new or unvalidated players before activation' using errcode='22023';end if;
 insert into league_monthly.policy(season_id,version,configuration,effective_start,status,approved_by,approved_at)
 values(new.season_id,'monthly-v1','{"calendar":"persian","zone":"Asia/Tehran","minPlayerGames":2,"minTeamGames":2,"minRefereeGames":2,"valuationGames":3,"valuationRaise":80,"valuationLower":40,"valuationCapMillion":6,"refereePenalty":10,"disciplineYellow":4,"disciplineRed":12,"disciplineCap":20,"roles":{"forward":{"goals":0.45,"assists":0.30,"bestPlayer":0.25},"midfielder":{"goals":0.30,"assists":0.45,"bestPlayer":0.25},"defender":{"goals":0.10,"assists":0.15,"bestDefender":0.50,"bestPlayer":0.25},"goalkeeper":{"bestGoalkeeper":0.75,"bestPlayer":0.25}},"teamWeights":{"result":0.75,"goalBalance":0.25},"matchWeights":{"goals":0.6,"closeness":0.4}}'::jsonb,greatest(new.start_date,today),'approved',prev.actor,now())
 on conflict(season_id,version) do nothing;
 select month into current_month from league_monthly.month_boundary where today>=starts_on and today<ends_before;
 if current_month is null or not league_monthly.refresh_month(new.season_id,current_month) then raise exception 'Initial performance valuation could not be verified' using errcode='22023';end if;
 return new;
end $$;
revoke all on function league_monthly.activate_new_season() from public,anon,authenticated;
create trigger monthly_new_season_only after update of status on league_seasons.season_registry for each row execute function league_monthly.activate_new_season();
commit;
