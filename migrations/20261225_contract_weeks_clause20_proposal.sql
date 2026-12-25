-- Approved duration tiers (3–8 weeks or season) and optional integer 1–20 release clauses.
-- Existing signed contracts, pending offers, archives and consent paths are untouched.
-- Historic storage retains old duration values; normalized authorized new requests use the approved policy.
begin;
alter table league_contracts.contracts drop constraint contracts_duration_check,
 drop constraint contracts_release_clause_check, drop constraint contracts_release_clause_integer;
alter table league_contracts.contracts
 add constraint contracts_duration_check check(duration in ('3','7','14','30','60','90','21','28','35','42','49','56','season')),
 add constraint contracts_release_clause_check check(release_clause is null or (release_clause>0 and release_clause<=20 and release_clause=round(release_clause,6))),
 add constraint contracts_release_clause_integer check(release_clause is null or (release_clause>=1 and release_clause<=20 and release_clause=trunc(release_clause)));
alter table league_contracts.offers drop constraint offers_duration_check,
 drop constraint offers_release_clause_check, drop constraint offers_release_clause_integer;
alter table league_contracts.offers
 add constraint offers_duration_check check(duration in ('3','7','14','30','60','90','21','28','35','42','49','56','season')),
 add constraint offers_release_clause_check check(release_clause is null or (release_clause>0 and release_clause<=20 and release_clause=round(release_clause,6))),
 add constraint offers_release_clause_integer check(release_clause is null or (release_clause>=1 and release_clause<=20 and release_clause=trunc(release_clause)));

create or replace function league_seasons.contract_policy_shape_valid(policy jsonb) returns boolean
language plpgsql immutable set search_path=pg_catalog as $$
begin
 return coalesce(jsonb_typeof(policy)='object' and policy->'approved'='true'::jsonb and policy->>'approvalMode'='any-manager'
 and jsonb_typeof(policy->'durations')='array' and jsonb_array_length(policy->'durations') between 1 and 7
 and not exists(select 1 from jsonb_array_elements(policy->'durations') v where jsonb_typeof(v)<>'string' or (v#>>'{}') not in ('21','28','35','42','49','56','season'))
 and (select count(distinct value) from jsonb_array_elements(policy->'durations'))=jsonb_array_length(policy->'durations')
 and jsonb_typeof(policy->'oneStepTeamIds')='array' and jsonb_array_length(policy->'oneStepTeamIds')<=64
 and not exists(select 1 from jsonb_array_elements(policy->'oneStepTeamIds') v where jsonb_typeof(v)<>'string' or (v#>>'{}') !~ '^[A-Za-z0-9_-]{1,40}$')
 and (select count(distinct value) from jsonb_array_elements(policy->'oneStepTeamIds'))=jsonb_array_length(policy->'oneStepTeamIds'),false);
exception when others then return false;end $$;

create or replace function league_contracts.clause_amount(payload jsonb) returns numeric language plpgsql immutable set search_path=pg_catalog as $$
declare raw jsonb:=payload->'release_clause';
begin
 if raw is null or raw='null'::jsonb then return null;end if;
 if jsonb_typeof(raw) not in ('number','string') or (raw#>>'{}') !~ '^([1-9]|1[0-9]|20)$' then
   raise exception 'بند فسخ فقط یکی از اعداد صحیح ۱ تا ۲۰ میلیون است.';
 end if;
 return (raw#>>'{}')::numeric;
end $$;
create or replace function league_market.release_contract(s jsonb,pid text) returns uuid language sql stable set search_path=pg_catalog as $$
 select c.id from league_contracts.contracts c
 where c.player_id=pid and c.season_id=league_contracts.sid(s) and c.status='signed'
 and c.team=league_market.player(s,pid)->>'team' and c.release_clause between 1 and 20
 and (c.end_date is null or c.end_date>league_contracts.day_now())
 and not league_contracts.champion(s)
 and not exists(select 1 from league_contracts.seasons x where x.season_id=c.season_id and (x.closed_at is not null or x.planned_end<=league_contracts.day_now()))
 and not exists(select 1 from league_seasons.archives a where a.season_id=c.season_id)
 order by c.created_at desc limit 1
$$;

create or replace function league_player_v1.letter_for(k text,n text,team text,fields jsonb) returns text language plpgsql immutable set search_path=pg_catalog as $$
declare dur text; clause text; reason text:=btrim(coalesce(fields->>'reason','')); note text:=btrim(coalesce(fields->>'note','')); body text; dest text;
begin
 if length(note)>500 or length(reason)>500 or jsonb_typeof(fields)<>'object' then raise exception 'invalid fields'; end if;
 if k in ('offer','renew') then
 dur:=case fields->>'duration' when '21' then '۳ هفته' when '28' then '۴ هفته' when '35' then '۵ هفته' when '42' then '۶ هفته' when '49' then '۷ هفته' when '56' then '۸ هفته' when 'season' then 'تا پایان فصل' end;
 clause:=nullif(fields->>'clause','');
 if dur is null or (clause is not null and clause !~ '^([1-9]|1[0-9]|20)$') then raise exception 'invalid contract terms'; end if;
 clause:=case when clause is null then 'بدون بند فسخ' else clause||' میلیون از واحد مالی لیگ' end;
 end if;
 if k<>'offer' and length(reason)<5 then raise exception 'reason required'; end if;
 case k
 when 'offer' then
 if nullif(btrim(fields->>'target'),'') is null or fields->>'target'=team then raise exception 'invalid destination'; end if;
 dest:='کاپیتان محترم تیم '||(fields->>'target');
 body:='اینجانب '||n||'، بازیکن تیم '||team||'، تمایل خود را برای پیوستن به تیم شما اعلام می‌کنم.'||E'\n'||'مدت پیشنهادی قرارداد: '||dur||E'\n'||'بند فسخ پیشنهادی: '||clause||'.';
 when 'appeal_referee' then dest:='مسئول محترم بررسی مسابقات'; body:='اینجانب '||n||'، درخواست بررسی تصمیم داوری مسابقه '||coalesce(fields->>'fixture_label','')||' را دارم.'||E'\n'||'دلیل: '||reason;
 when 'appeal_result' then dest:='مسئول محترم بررسی مسابقات'; body:='اینجانب '||n||'، درخواست بازبینی نتیجه ثبت‌شده مسابقه '||coalesce(fields->>'fixture_label','')||' را دارم.'||E'\n'||'دلیل: '||reason;
 when 'renew' then dest:='مسئول محترم قراردادها'; body:='اینجانب '||n||'، درخواست بررسی تمدید قرارداد فعلی خود به مدت '||dur||' با بند فسخ پیشنهادی '||clause||' را دارم.'||E'\n'||'دلیل: '||reason;
 when 'release' then dest:='مسئول محترم قراردادها'; body:='اینجانب '||n||'، درخواست بررسی شرایط فسخ قرارداد فعلی خود را دارم.'||E'\n'||'دلیل: '||reason;
 when 'message' then dest:='مسئول محترم مدرسه'; body:='اینجانب '||n||'، درخواست زیر را برای بررسی اعلام می‌کنم:'||E'\n'||reason;
 else raise exception 'invalid kind'; end case;
 return 'به نام خدا'||E'\n'||dest||E'\n'||'با سلام و احترام،'||E'\n'||body||case when note<>'' then E'\n'||'توضیح تکمیلی: '||note else '' end||E'\n'||'خواهشمندم نتیجه بررسی را از طریق سامانه لیگ اعلام فرمایید. این درخواست به‌تنهایی موجب انتقال بازیکن یا تغییر قرارداد نمی‌شود.'||E'\n'||'با احترام، '||n;
end $$;

commit;
