-- Public scheduling metadata only; the private settings table remains outside the exposed API.
-- Do not publish until league management approves. No account data or existing dates are modified.
begin;
create policy referee_window_public_read
  on league_ops.referee_recruitment_window
  for select to anon, authenticated using (id = 1);
grant select (id, opens_at, closes_at) on league_ops.referee_recruitment_window to anon, authenticated;
create or replace function public.league_referee_recruitment_status_v1()
returns jsonb
language sql stable security invoker set search_path = ''
begin atomic
  select pg_catalog.jsonb_build_object(
    'recruitment_open', now() >= opens_at and now() < closes_at,
    'recruitment_opens_at', opens_at,
    'recruitment_closes_at', closes_at,
    'server_now', now()
  )
  from league_ops.referee_recruitment_window
  where id = 1;
end;
revoke all on function public.league_referee_recruitment_status_v1() from public, anon, authenticated;
grant execute on function public.league_referee_recruitment_status_v1() to anon, authenticated;
commit;
