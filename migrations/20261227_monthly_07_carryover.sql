-- Isolated additive carry-over migration. No historical records or prices changed by applying it.
begin;
-- Price evidence belongs to stable profiles, not membership in a particular roster.
alter table league_monthly.valuation_baseline drop constraint valuation_baseline_season_id_player_id_fkey;
alter table league_monthly.valuation_baseline add constraint valuation_baseline_season_fk foreign key(season_id) references league_seasons.season_registry(season_id);
-- Internal inherited price from exactly one stable source profile. Prior approved dynamic tier is accepted only
-- from a closed/archived season with its full official prefix snapshot still matching the trusted fingerprint.
-- If stale/missing, retain prior approved baseline; otherwise a valid legacy integer tier. No invented prices.
create function league_monthly.carried_baseline(prior_sid text,pid text,previous_state jsonb) returns jsonb language plpgsql stable security definer set search_path=pg_catalog as $$
declare legacy text; n int; base int; reviewed int; snapshot_row league_monthly.snapshot%rowtype; boundary date;
begin
 select count(*),min(x->>'price') into n,legacy from jsonb_array_elements(coalesce(previous_state#>'{league,players}','[]')) x where x->>'id'=pid;
 if n<>1 then return jsonb_build_object('tier',null,'source','missing-or-ambiguous-profile');end if;
 select tier into base from league_monthly.valuation_baseline where season_id=prior_sid and player_id=pid;
 if base between 1 and 6 and exists(select 1 from league_seasons.season_registry r join league_monthly.policy p on p.season_id=r.season_id and p.version='monthly-v1' and p.status='approved' where r.season_id=prior_sid and r.status in ('closed','archived')) then
  select s.* into snapshot_row from league_monthly.snapshot s join league_monthly.month_boundary b on b.month=s.month
  where s.season_id=prior_sid and s.policy_version='monthly-v1' and b.starts_on<=(now() at time zone 'Asia/Tehran')::date order by b.ends_before desc limit 1;
  if found and snapshot_row.input_revisions is not distinct from league_monthly.fingerprint(prior_sid,snapshot_row.month) then
   select ends_before into boundary from league_monthly.month_boundary where month=snapshot_row.month;
   -- Reject a partial old month if any later approved fixture is absent from that fingerprint.
   if not exists(select 1 from league_monthly.official_fixture_input(prior_sid) f where (f.item->>'date')::date>=boundary) then
    select w.new_tier into reviewed from league_monthly.window_review w where w.season_id=prior_sid and w.month=snapshot_row.month and w.policy_version='monthly-v1' and w.player_id=pid order by w.window_no desc limit 1;
    if reviewed between 1 and 6 then return jsonb_build_object('tier',reviewed,'source','prior-official-tier');end if;
   end if;
  end if;
 end if;
 if base between 1 and 6 then return jsonb_build_object('tier',base,'source','prior-approved-baseline');end if;
 if legacy~'^[1-6]$' then return jsonb_build_object('tier',legacy::int,'source','validated-legacy-price');end if;
 return jsonb_build_object('tier',null,'source','missing');
end $$;
revoke all on function league_monthly.carried_baseline(text,text,jsonb) from public,anon,authenticated,service_role;
create or replace function public.league_performance_baseline_set_v1(sid text,pid text,tier_arg int,expected_revision bigint) returns boolean language plpgsql security definer set search_path=pg_catalog as $$
declare r league_seasons.season_registry%rowtype; s jsonb; prior_sid text; carry jsonb;
begin
 if auth.uid() is null or not coalesce(league_seasons.core_manager(),false) then raise exception 'verified manager required' using errcode='42501';end if;
 -- Preserve lifecycle lock order: snapshot then current pointer then target registry.
 select state into s from league_private.snapshot where id=1 for share;
 select season_id into prior_sid from league_seasons.current_pointer where singleton for share;
 prior_sid:=coalesce(prior_sid,s#>>'{league,meta,seasonId}');
 select * into r from league_seasons.season_registry where season_id=sid for update;
 if not found or r.status not in ('draft','ready') or r.revision is distinct from expected_revision or tier_arg not between 1 and 6 or not exists(select 1 from league_seasons.season_roster where season_id=sid and player_id=pid) then raise exception 'invalid draft baseline or revision' using errcode='22023';end if;
 carry:=league_monthly.carried_baseline(prior_sid,pid,s);
 if (carry->>'tier')~'^[1-6]$' then raise exception 'validated existing baseline must be preserved' using errcode='22023';end if;
 insert into league_monthly.baseline_draft(season_id,player_id,tier,actor) values(sid,pid,tier_arg,auth.uid())
 on conflict(season_id,player_id) do update set tier=excluded.tier,actor=excluded.actor,entered_at=now();
 -- Baseline changes invalidate any release certificate for the earlier draft revision.
 update league_seasons.season_registry set revision=revision+1 where season_id=sid;
 return true;
end $$;
create or replace function public.league_performance_baseline_status_v1(sid text,expected_revision bigint)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare r league_seasons.season_registry%rowtype;s jsonb;prior_sid text;rows jsonb;missing int;
begin
 if auth.uid() is null or not coalesce(league_seasons.core_manager(),false) then raise exception 'verified manager required' using errcode='42501';end if;
 -- Lock snapshot before registry, matching season lifecycle operation order.
 select state into s from league_private.snapshot where id=1 for share;
 select season_id into prior_sid from league_seasons.current_pointer where singleton for share;
 prior_sid:=coalesce(prior_sid,s#>>'{league,meta,seasonId}');
 select * into r from league_seasons.season_registry where season_id=sid for share;
 if not found or r.status not in ('draft','ready') or r.revision is distinct from expected_revision then raise exception 'draft or revision changed; refresh' using errcode='PT409';end if;
 select coalesce(jsonb_agg(jsonb_build_object('playerId',p.player_id,'tier',coalesce((c.source->>'tier')::int,d.tier),'source',case when (c.source->>'tier')~'^[1-6]$' then 'inherited' when d.tier is not null then 'explicit' else 'missing' end,'sourceDetail',c.source->>'source') order by p.player_id),'[]') into rows
 from league_seasons.season_roster p
 cross join lateral(select league_monthly.carried_baseline(prior_sid,p.player_id,s) source) c
 left join league_monthly.baseline_draft d on d.season_id=p.season_id and d.player_id=p.player_id
 where p.season_id=sid;
 select count(*) into missing from jsonb_array_elements(rows) x where x->>'source'='missing';
 return jsonb_build_object('seasonId',sid,'revision',r.revision,'rows',rows,'missing',missing);
end $$;
create or replace function league_monthly.activate_new_season() returns trigger language plpgsql security definer set search_path=pg_catalog as $$
declare prev league_seasons.activation_baseline%rowtype; missing int; current_month text; today date:=(now() at time zone 'Asia/Tehran')::date;
begin
 -- Do not affect existing active season, legacy archive, resume, or drafts. Only the certified activation transaction.
 if new.status<>'active' or old.status not in ('ready','draft') then return new;end if;
 select * into prev from league_seasons.activation_baseline where season_id=new.season_id;
 if not found or prev.previous_season_id=new.season_id or not exists(select 1 from league_seasons.current_pointer where singleton and season_id=new.season_id) then return new;end if;
 if not exists(select 1 from league_monthly.month_boundary where greatest(new.start_date,today)>=starts_on and greatest(new.start_date,today)<ends_before) then raise exception 'Jalali calendar boundary required' using errcode='22023';end if;
 -- Preserve every stable legacy profile with a validated carried tier, including an unrostered/free profile.
 -- Only target roster membership is required for competition and trade eligibility elsewhere.
 insert into league_monthly.valuation_baseline(season_id,player_id,tier,approved_by)
 select new.season_id,p.pid,coalesce((source->>'tier')::int,d.tier),prev.actor
 from (
   select r.player_id pid from league_seasons.season_roster r where r.season_id=new.season_id
   union
   select x->>'id' from jsonb_array_elements(coalesce(prev.previous_state#>'{league,players}','[]')) x where nullif(x->>'id','') is not null
 ) p cross join lateral (select league_monthly.carried_baseline(prev.previous_season_id,p.pid,prev.previous_state) source) c
 left join league_monthly.baseline_draft d on d.season_id=new.season_id and d.player_id=p.pid
 where (source->>'tier')~'^[1-6]$' or (d.tier between 1 and 6 and exists(select 1 from league_seasons.season_roster r where r.season_id=new.season_id and r.player_id=p.pid))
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
notify pgrst,'reload schema';
commit;
