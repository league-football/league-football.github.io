-- School survey V62. Current league project is a locked staging deployment.
-- Real collection requires independent school-controlled hosting and privacy approval.
begin;
create schema league_survey;
revoke all on schema league_survey from public, anon, authenticated;
create table league_survey.settings(
 id boolean primary key default true check(id),
 enabled boolean not null default false constraint league_survey_staging_only check(not enabled),
 retention_days integer not null default 90 check(retention_days between 1 and 90)
);
insert into league_survey.settings(id) values(true);
create table league_survey.invites(
 token_hash bytea primary key check(octet_length(token_hash)=32),
 expires_at timestamptz not null,
 issued_at timestamptz not null default now()
);
create table league_survey.responses(
 token_hash bytea primary key references league_survey.invites(token_hash),
 request_id uuid not null unique,
 answers jsonb not null check(jsonb_typeof(answers)='object'),
 created_at timestamptz not null default now(),
 delete_after timestamptz not null
);
create table league_survey.released_report(
 id boolean primary key default true check(id),
 report jsonb not null check(jsonb_typeof(report)='object'),
 reviewed_suggestions jsonb not null default '[]'::jsonb check(jsonb_typeof(reviewed_suggestions)='array'),
 released_at timestamptz not null default now()
);
alter table league_survey.settings enable row level security;
alter table league_survey.invites enable row level security;
alter table league_survey.responses enable row level security;
alter table league_survey.released_report enable row level security;
revoke all on all tables in schema league_survey from public,anon,authenticated;
create function league_survey.valid_answers(a jsonb) returns boolean language plpgsql immutable
set search_path=pg_catalog,league_survey as $$
declare k text; v jsonb; n int; nm text; part text;
begin
 if a is null or jsonb_typeof(a)<>'object' or octet_length(a::text)>12000 or jsonb_typeof(a->'q01') is distinct from 'string' then return false; end if;
 nm=btrim(a->>'q01');
 if char_length(nm)>100 or cardinality(regexp_split_to_array(nm,'[[:space:]]+'))<2 then return false; end if;
 for part in select regexp_split_to_table(nm,'[[:space:]]+') loop
  if part !~ '[[:alpha:]ء-ی]' or part !~ '^[[:alpha:]ء-ی‌''-]+$' then return false; end if;
 end loop;
 for k,v in select key,value from jsonb_each(a) loop
  if k !~ '^q(0[1-9]|[12][0-9]|3[0-4])$' then return false; end if;
  n=substring(k from 2)::int;
  if n=1 then continue;
  elsif n between 32 and 34 then
   if jsonb_typeof(v)<>'string' or char_length(a->>k)>600 then return false; end if;
  else
   if jsonb_typeof(v)<>'number' or v::text !~ '^[0-7]$' then return false; end if;
   if (v::text)::int > (case when n in(24,30) then 3 when n=31 then 7 else 5 end) then return false; end if;
  end if;
 end loop;
 return true;
end $$;
create function league_survey.ingest(p_code text,p_request uuid,p_answers jsonb) returns jsonb
language plpgsql set search_path=pg_catalog,league_survey as $$
declare h bytea; iv league_survey.invites%rowtype; rr league_survey.responses%rowtype;
begin
 if p_code is null or p_code !~ '^[0-9a-fA-F]{32}$' or p_request is null or not league_survey.valid_answers(p_answers) then return jsonb_build_object('status','invalid'); end if;
 h=extensions.digest(lower(p_code),'sha256');
 select * into iv from league_survey.invites where token_hash=h for update;
 if not found then return jsonb_build_object('status','invalid'); end if;
 select * into rr from league_survey.responses where token_hash=h;
 if found then
  if rr.request_id=p_request and rr.answers=p_answers then return jsonb_build_object('status','accepted'); end if;
  return jsonb_build_object('status','used');
 end if;
 if iv.expires_at<=now() then return jsonb_build_object('status','invalid'); end if;
 if exists(select 1 from league_survey.responses where request_id=p_request) then return jsonb_build_object('status','invalid'); end if;
 insert into league_survey.responses(token_hash,request_id,answers,delete_after)
 values(h,p_request,p_answers,now()+make_interval(days=>(select retention_days from league_survey.settings where id)));
 return jsonb_build_object('status','accepted');
exception when unique_violation then return jsonb_build_object('status','invalid');
end $$;
create function league_survey.make_report() returns jsonb language plpgsql stable
set search_path=pg_catalog,league_survey as $$
declare n int; q text; total int; valid int; positive int; answered int; cnt jsonb; result jsonb:='{}'; j int; maxopt int;
begin
 select count(*) into total from league_survey.responses where delete_after>now();
 if total<5 then return jsonb_build_object('status','insufficient'); end if;
 for n in 2..31 loop
  q='q'||lpad(n::text,2,'0');
  maxopt=case when n in(24,30) then 3 when n=31 then 7 else 5 end;
  select count(*) into answered from league_survey.responses where delete_after>now() and answers ? q;
  select coalesce(jsonb_agg(c order by opt),'[]'::jsonb) into cnt from
   (select opt,(select count(*) from league_survey.responses where delete_after>now() and answers->q=to_jsonb(opt)) c from generate_series(0,maxopt) opt) x;
  if n in(24,30,31) then
   result=result||jsonb_build_object(q,case when answered>=5 then jsonb_build_object('counts',cnt,'answered',answered,'skipped',total-answered) else jsonb_build_object('suppressed',true) end);
  else
   valid=0;positive=0;
   for j in 0..4 loop valid=valid+(cnt->>j)::int; end loop;
   positive=(cnt->>3)::int+(cnt->>4)::int;
   result=result||jsonb_build_object(q,case when valid>=5 then jsonb_build_object('counts',cnt,'answered',answered,'valid',valid,'positive',positive,'skipped',total-answered,'unknown',(cnt->>5)::int,'satisfaction',round(100.0*positive/valid,1)) else jsonb_build_object('suppressed',true) end);
  end if;
 end loop;
 return jsonb_build_object('status','ready','total',total,'questions',result,'schema_version',1);
end $$;
-- One frozen aggregate release, no public row-level access or student-facing release operation.
create function league_survey.release_report(p_reviewed jsonb) returns boolean language plpgsql
set search_path=pg_catalog,league_survey as $$
declare r jsonb; v jsonb;
begin
 if (select enabled from league_survey.settings where id) or jsonb_typeof(p_reviewed) is distinct from 'array' or jsonb_array_length(p_reviewed)>30 then return false; end if;
 for v in select value from jsonb_array_elements(p_reviewed) loop
  if jsonb_typeof(v)<>'string' or char_length(v#>>'{}')>400 then return false; end if;
 end loop;
 r=league_survey.make_report();
 if r->>'status'<>'ready' then return false; end if;
 insert into league_survey.released_report(id,report,reviewed_suggestions) values(true,r,p_reviewed) on conflict(id) do nothing;
 return found;
end $$;
create function league_survey.purge_expired() returns integer language plpgsql set search_path=pg_catalog,league_survey as $$
declare n int;
begin delete from league_survey.responses where delete_after<=now();get diagnostics n=row_count;delete from league_survey.invites i where expires_at<=now() and not exists(select 1 from league_survey.responses r where r.token_hash=i.token_hash);return n;end $$;
revoke all on all functions in schema league_survey from public,anon,authenticated;
create function public.league_survey_status() returns jsonb language sql stable security definer
set search_path=pg_catalog,league_survey as $$
 select jsonb_build_object('open',coalesce((select enabled from league_survey.settings where id),false),'schema_version',1)
$$;
create function public.league_survey_submit(p_code text,p_request uuid,p_answers jsonb) returns jsonb language plpgsql security definer
set search_path=pg_catalog,league_survey as $$
begin
 if not coalesce((select enabled from league_survey.settings where id),false) then return jsonb_build_object('status','closed');end if;
 return league_survey.ingest(p_code,p_request,p_answers);
end $$;
create function public.league_survey_admin_results() returns jsonb language plpgsql stable security definer
set search_path=pg_catalog,league_survey as $$
declare r jsonb;
begin
 if not league_insights.is_admin() then return jsonb_build_object('status','forbidden');end if;
 select report||jsonb_build_object('suggestions',reviewed_suggestions,'released_at',released_at) into r from league_survey.released_report where id;
 return coalesce(r,jsonb_build_object('status','not_released'));
end $$;
revoke all on function public.league_survey_status() from public,anon,authenticated;
revoke all on function public.league_survey_submit(text,uuid,jsonb) from public,anon,authenticated;
revoke all on function public.league_survey_admin_results() from public,anon,authenticated;
grant execute on function public.league_survey_status() to anon,authenticated;
grant execute on function public.league_survey_submit(text,uuid,jsonb) to anon,authenticated;
grant execute on function public.league_survey_admin_results() to authenticated;
commit;