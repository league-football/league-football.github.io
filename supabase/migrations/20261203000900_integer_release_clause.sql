-- V53: release clauses use whole millions only. Existing clauses are preserved.
alter table league_contracts.contracts add constraint contracts_release_clause_integer check (release_clause is null or (release_clause between 1 and 12 and release_clause=trunc(release_clause)));
alter table league_contracts.offers add constraint offers_release_clause_integer check (release_clause is null or (release_clause between 1 and 12 and release_clause=trunc(release_clause)));
create or replace function league_contracts.clause_amount(payload jsonb) returns numeric language plpgsql immutable set search_path=pg_catalog as $$
declare raw jsonb:=payload->'release_clause';
begin
 if raw is null or raw='null'::jsonb then return null;end if;
 if jsonb_typeof(raw) not in ('number','string') or (raw#>>'{}') !~ '^([1-9]|1[012])$' then
   raise exception 'بند فسخ فقط یکی از اعداد صحیح ۱ تا ۱۲ میلیون است.';
 end if;
 return (raw#>>'{}')::numeric;
end $$;
revoke all on function league_contracts.clause_amount(jsonb) from public,anon,authenticated,service_role;
notify pgrst,'reload schema';
