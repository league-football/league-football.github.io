-- Run on Supabase only after explicit production publication approval.
-- Existing applications and referee roles are preserved.
begin;
create table if not exists league_ops.referee_recruitment_window (
  id integer primary key check (id=1),
  opens_at timestamptz not null,
  closes_at timestamptz not null,
  updated_at timestamptz not null default now(),
  updated_by uuid,
  constraint referee_window_order check (opens_at < closes_at)
);
insert into league_ops.referee_recruitment_window(id,opens_at,closes_at)
values (1, '2026-12-01 00:00:00+03:30'::timestamptz,
           '2026-12-14 00:00:00+03:30'::timestamptz)
on conflict (id) do nothing;
alter table league_ops.referee_recruitment_window enable row level security;
revoke all on league_ops.referee_recruitment_window from public, anon, authenticated;

create or replace function public.league_referee_application_v1(op text, args jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, league_ops
as $$
declare
  who uuid;
  role_data record;
  w league_ops.referee_recruitment_window%rowtype;
  payload jsonb;
  new_open timestamptz;
  new_close timestamptz;
begin
  who := league_player_v1.active_uid();
  if who is null then raise exception 'authentication required' using errcode='42501'; end if;
  if args is null or jsonb_typeof(args)<>'object' or pg_column_size(args)>4096 then
    raise exception 'invalid request';
  end if;
  select * into w from league_ops.referee_recruitment_window where id=1;
  if not found then raise exception 'recruitment configuration missing'; end if;
  if op in ('settings','set_deadline') then
    select * into role_data from league_ops.role_info();
    if role_data.uid is distinct from who or not coalesce(role_data.admin,false) then
      raise exception 'manager required' using errcode='42501';
    end if;
    if op='set_deadline' then
      if not (args ? 'opens_at' and args ? 'closes_at') then raise exception 'dates required'; end if;
      new_open := (args->>'opens_at')::timestamptz;
      new_close := (args->>'closes_at')::timestamptz;
      if new_open is null or new_close is null or not isfinite(new_open) or not isfinite(new_close) or new_open >= new_close then raise exception 'invalid date range'; end if;
      update league_ops.referee_recruitment_window
      set opens_at=new_open,closes_at=new_close,updated_at=now(),updated_by=who
      where id=1 returning * into w;
    end if;
    return jsonb_build_object('opens_at',w.opens_at,'closes_at',w.closes_at,
      'open',now()>=w.opens_at and now()<w.closes_at,'server_now',now());
  end if;
  if op is null or op not in ('settings','set_deadline','preview','apply','mine','list','approve','reject','revoke','withdraw') then
    raise exception 'unsupported referee operation' using errcode='22023';
  end if;
  if op in ('preview','apply') then
    -- Serialize an application with a concurrent manager schedule change.
    select * into w from league_ops.referee_recruitment_window where id=1 for share;
    if not found or not (now()>=w.opens_at and now()<w.closes_at) then
      raise exception 'referee recruitment is closed' using errcode='22023';
    end if;
  end if;
  payload := league_ops.referee_application(op,args);
  if op in ('mine','list') then
    return payload || jsonb_build_object('recruitment_open',
      now()>=w.opens_at and now()<w.closes_at,'recruitment_opens_at',w.opens_at,
      'recruitment_closes_at',w.closes_at,'server_now',now());
  end if;
  return payload;
end;
$$;
-- Prevent bypassing the deadline via the old internal RPC entry point.
revoke all on function league_ops.referee_application(text,jsonb) from public, anon, authenticated;
revoke all on function public.league_referee_application_v1(text,jsonb) from public, anon;
grant execute on function public.league_referee_application_v1(text,jsonb) to authenticated;
commit;
