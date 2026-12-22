-- M01 proposal. Do not apply to production until the complete season package is approved.
-- Uses existing snapshot data shape; no data backfill or new public API.
begin;
create or replace function league_private.validate_schedule_delta_v2(previous_state jsonb, next_state jsonb)
returns void language plpgsql security invoker set search_path=pg_catalog as $$
declare
  before_rows jsonb:=coalesce(previous_state#>'{league,weeklyFixtures}','[]'::jsonb);
  after_rows jsonb:=coalesce(next_state#>'{league,weeklyFixtures}','[]'::jsonb);
  team_rows jsonb:=coalesce(next_state#>'{league,teams}','[]'::jsonb);
  settings jsonb:=coalesce(next_state#>'{league,weeklyDrawSettings}','{}'::jsonb);
  m jsonb; prior jsonb; fid text; h text; a text; dt text; z text; st text; day_of_week integer;
begin
  if before_rows=after_rows then return; end if;
  if jsonb_typeof(before_rows)<>'array' or jsonb_typeof(after_rows)<>'array' or jsonb_typeof(team_rows)<>'array' then
    raise exception 'ساختار برنامه مسابقات معتبر نیست.' using errcode='22023';
  end if;
  -- Reject newly introduced duplicate IDs even when copied rows are byte-identical.
  if exists (
    select 1 from (
      select value->>'id' as match_id,count(*) as occurrences
      from jsonb_array_elements(after_rows) group by value->>'id'
    ) x
    where x.occurrences>1 and x.occurrences>(
      select count(*) from jsonb_array_elements(before_rows) y
      where y.value->>'id' is not distinct from x.match_id
    )
  ) then raise exception 'شناسه مسابقه نامعتبر یا تکراری است.' using errcode='22023';end if;
  for m in select value from jsonb_array_elements(after_rows) loop
    if exists(select 1 from jsonb_array_elements(before_rows) x where x.value=m) then continue; end if;
    fid:=m->>'id'; h:=m->>'home'; a:=m->>'away'; dt:=m->>'date'; z:=m->>'slot'; st:=m->>'status';
    if fid is null or length(btrim(fid))=0 or length(fid)>160 or
      (select count(*) from jsonb_array_elements(after_rows) x where x.value->>'id'=fid)<>1 then
      raise exception 'شناسه مسابقه نامعتبر یا تکراری است.' using errcode='22023';
    end if;
    select value into prior from jsonb_array_elements(before_rows) x where x.value->>'id'=fid limit 1;
    if st is null or st not in ('scheduled','played','cancelled','postponed') then
      raise exception 'وضعیت مسابقه معتبر نیست.' using errcode='22023';
    end if;
    -- Editing a score or note on an already recorded placement must not
    -- retroactively invalidate the archived schedule after rules change.
    if prior is not null and
      prior->>'home' is not distinct from h and prior->>'away' is not distinct from a and
      prior->>'date' is not distinct from dt and prior->>'slot' is not distinct from z and
      (coalesce(prior->>'status','') not in ('cancelled','postponed') or st in ('cancelled','postponed')) then
      continue;
    end if;
    if dt is null or dt !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or z is null or z !~ '^[2-5]$' then
      raise exception 'تاریخ یا زنگ مسابقه معتبر نیست.' using errcode='22023';
    end if;
    if to_char(dt::date,'YYYY-MM-DD')<>dt then raise exception 'تاریخ مسابقه معتبر نیست.' using errcode='22023';end if;
    if h is null or a is null or h=a or not exists(select 1 from jsonb_array_elements(team_rows) x where x.value->>'name'=h)
      or not exists(select 1 from jsonb_array_elements(team_rows) x where x.value->>'name'=a) then
      raise exception 'تیم‌های مسابقه معتبر نیستند.' using errcode='22023';
    end if;
    if (select count(*) from jsonb_array_elements(after_rows) x where x.value->>'date'=dt and x.value->>'slot'=z)>1 then
      raise exception 'زنگ مسابقه از قبل اشغال شده است.' using errcode='22023';
    end if;
    if st in ('cancelled','postponed') then continue;end if;
    if jsonb_typeof(settings->'excludedDates')='array' and settings->'excludedDates' @> jsonb_build_array(dt) then
      raise exception 'روز مسابقه تعطیل است.' using errcode='22023';
    end if;
    day_of_week:=extract(dow from dt::date)::integer;
    if jsonb_typeof(settings->'weekdays')='array' then
      if jsonb_array_length(settings->'weekdays')>0 and not(settings->'weekdays' @> jsonb_build_array(day_of_week)) then
        raise exception 'روز مجاز نیست.' using errcode='22023';
      end if;
    end if;
    if jsonb_typeof(settings->'slots')='array' then
      if jsonb_array_length(settings->'slots')>0 and not(settings->'slots' @> jsonb_build_array(z::int)) then
        raise exception 'زنگ مجاز نیست.' using errcode='22023';
      end if;
    end if;
    if (select count(*) from jsonb_array_elements(after_rows) x where x.value->>'date'=dt and coalesce(x.value->>'status','') not in ('cancelled','postponed') and (x.value->>'home'=h or x.value->>'away'=h))>3
      or (select count(*) from jsonb_array_elements(after_rows) x where x.value->>'date'=dt and coalesce(x.value->>'status','') not in ('cancelled','postponed') and (x.value->>'home'=a or x.value->>'away'=a))>3 then
      raise exception 'سقف سه بازی هر تیم در روز رعایت نشده است.' using errcode='22023';
    end if;
  end loop;
end $$;
revoke all on function league_private.validate_schedule_delta_v2(jsonb,jsonb) from public;
create or replace function league_private.schedule_guard_v2() returns trigger
language plpgsql security invoker set search_path=pg_catalog as $$
begin
  perform league_private.validate_schedule_delta_v2(old.state,new.state);
  return new;
end $$;
revoke all on function league_private.schedule_guard_v2() from public;
drop trigger if exists league_schedule_guard_v2 on league_private.snapshot;
create trigger league_schedule_guard_v2 before update of state on league_private.snapshot
for each row execute function league_private.schedule_guard_v2();
commit;
