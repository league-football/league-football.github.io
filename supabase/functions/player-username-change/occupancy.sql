begin;
create or replace function public.league_username_taken_v1(email_arg text, owner_arg uuid)
returns boolean language sql stable security definer set search_path=pg_catalog
as $$
 select case when email_arg ~ '^[a-z][a-z0-9._-]{2,23}@league-player[.]example[.]com$'
 and owner_arg is not null then exists(select 1 from auth.users u where lower(u.email)=email_arg and u.id<>owner_arg) else false end
$$;
revoke all on function public.league_username_taken_v1(text,uuid) from public,anon,authenticated;
grant execute on function public.league_username_taken_v1(text,uuid) to service_role;
commit;