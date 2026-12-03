-- Only invoke the dispatcher while unexpired subscriptions need fresh notices.
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;
create or replace function league_push.kick()
returns bigint language plpgsql security definer set search_path=pg_catalog as $$
declare secret text; request_id bigint;
begin
 if not exists(select 1 from league_push.devices d where d.expires_at>now() and d.next_attempt<=now() and coalesce(d.lease_until,'-infinity')<now()
   and d.last_notice<(select coalesce(max(id),0) from league_insights.notices)) then return null; end if;
 select decrypted_secret into secret from vault.decrypted_secrets where name='league_push_dispatch_v46';
 if secret is null then return null; end if;
 select net.http_post(url:='https://tzcmwolpvoygelavuxwz.supabase.co/functions/v1/league-push',
   headers:=jsonb_build_object('Content-Type','application/json','x-league-dispatch',secret),
   body:='{}'::jsonb,timeout_milliseconds:=55000) into request_id;
 return request_id;
end $$;
revoke all on function league_push.kick() from public,anon,authenticated,service_role;
-- Do not schedule until the real HTTP service checks pass.
