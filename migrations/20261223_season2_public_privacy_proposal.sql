-- PROPOSAL ONLY: public sporting projection and season-scoped history.
-- Never apply to production until all 41 gates and regression/rollback review pass.
-- No data deletion or rewrite; the existing verified-administrator path remains intact.
create or replace function league_private.public_safe_text(v jsonb) returns jsonb
language sql immutable set search_path=pg_catalog as $$
 select case when jsonb_typeof(v)='string' then to_jsonb(regexp_replace(regexp_replace(v#>>'{}','[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}','[اطلاعات تماس حذف شد]','gi'),'([+]98|0)[[:space:]-]*[9۹٩]([[:space:]-]*[0-9۰-۹٠-٩]){9}','[اطلاعات تماس حذف شد]','g')) when jsonb_typeof(v) in ('number','boolean','null') then v else null end
$$;
create or replace function league_private.public_fields(v jsonb,keys text[]) returns jsonb
language sql immutable set search_path=pg_catalog as $$
 select coalesce(jsonb_object_agg(k,league_private.public_safe_text(value)) filter(where league_private.public_safe_text(value) is not null),'{}') from jsonb_each(case when jsonb_typeof(v)='object' then v else '{}' end) t(k,value) where k=any(keys)
$$;
create or replace function league_private.public_rows(v jsonb,keys text[]) returns jsonb
language sql immutable set search_path=pg_catalog as $$
 select coalesce(jsonb_agg(league_private.public_fields(x,keys) order by ord),'[]') from jsonb_array_elements(case when jsonb_typeof(v)='array' then v else '[]' end) with ordinality t(x,ord) where jsonb_typeof(x)='object'
$$;
create or replace function league_private.public_strings(v jsonb) returns jsonb
language sql immutable set search_path=pg_catalog as $$
 select coalesce(jsonb_agg(league_private.public_safe_text(x) order by ord),'[]') from jsonb_array_elements(case when jsonb_typeof(v)='array' then v else '[]' end) with ordinality t(x,ord) where jsonb_typeof(x) in ('string','number','boolean')
$$;
-- Free-form player-status text is a separate privacy boundary. An already
-- published sporting status does not authorize republishing a medical diagnosis
-- or the underlying disciplinary reason. Keep availability/duration, not details.
create or replace function league_private.public_status_text(v jsonb) returns jsonb
language plpgsql immutable set search_path=pg_catalog as $$
declare cleaned jsonb:=league_private.public_safe_text(v); t text; ret text[];
begin
 if jsonb_typeof(cleaned) is distinct from 'string' then return cleaned; end if;
 t:=cleaned#>>'{}';
 if t~*'(مصدوم|آسیب[‌ ]?(دید|دیدگی)|شکستگی|جراحت|بیماری|تشخیص پزشکی|عمل جراحی|درمان پزشکی|injur(y|ed)|fracture|diagnos(is|ed)|medical reason)' then
  ret:=regexp_match(t,'(?:بازگشت|برگشت)[[:space:]:：‌]*(?:تا[[:space:]]+)?([0-9۰-۹٠-٩]+|یک|دو|سه|چهار|پنج|شش|هفت|هشت|نه|ده)[[:space:]‌]*(روز|هفته|ماه|بازی)');
  return to_jsonb('مصدوم؛ جزئیات پزشکی خصوصی است' || case when ret is not null then '؛ زمان بازگشت: '||ret[1]||' '||ret[2] else '' end);
 end if;
 if t~*'(محروم|تعلیق|غیبت|اخراج|حذف|انضباط|suspend|disciplin)' and t~*'(دلیل|علت|به[‌ ]?خاطر|بابت|reason|because)' then
  t:=btrim(regexp_replace(t,'[[:space:]،؛:：–-]*(?:به[[:space:]‌]+)?(?:دلیل|علت|به[‌ ]?خاطر|بابت|reason|because).*$','','i'));
  if t!~*'(محروم|تعلیق|غیبت|اخراج|حذف|انضباط|suspend|disciplin)' then t:='وضعیت انضباطی؛ دلیل خصوصی است'; end if;
  return to_jsonb(t);
 end if;
 return cleaned;
end $$;
create or replace function league_private.public_status_fields(v jsonb,keys text[]) returns jsonb
language sql immutable set search_path=pg_catalog as $$
 select coalesce(jsonb_object_agg(k,case when k=any(array['text','status','extra','note','summary']) then league_private.public_status_text(value) else league_private.public_safe_text(value) end) filter(where league_private.public_safe_text(value) is not null),'{}') from jsonb_each(case when jsonb_typeof(v)='object' then v else '{}' end) t(k,value) where k=any(keys)
$$;
create or replace function league_private.public_status_rows(v jsonb,keys text[]) returns jsonb
language sql immutable set search_path=pg_catalog as $$
 select coalesce(jsonb_agg(league_private.public_status_fields(x,keys) order by ord),'[]') from jsonb_array_elements(case when jsonb_typeof(v)='array' then v else '[]' end) with ordinality t(x,ord) where jsonb_typeof(x)='object'
$$;
create or replace function league_private.public_sporting_projection(s jsonb) returns jsonb
language plpgsql stable set search_path=pg_catalog as $$
declare l jsonb:=coalesce(s->'league','{}'); output jsonb; prof jsonb:='{}'; row jsonb; id text; k text; public_players boolean:=coalesce(s->>'publishPlayers','false')='true';public_contacts boolean:=coalesce(s->>'publishContacts','false')='true';
begin
 output:=jsonb_build_object('meta',league_private.public_fields(l->'meta',array['title','theme','activeTeamsCount','currentPlayersCount','championTarget','currentSnapshot','seasonId','seasonTitle','seasonStatus']),'activeFixtureWeek',league_private.public_safe_text(l->'activeFixtureWeek'));
 output:=output||jsonb_build_object('teams',coalesce((select jsonb_agg(league_private.public_fields(t,array['id','name','points','budget','captain','cups','rank','seasonId','initialBudget','initialPoints','note'])||jsonb_build_object('players',case when public_players then league_private.public_strings(t->'players') else '[]' end,'captain',case when public_players then league_private.public_safe_text(t->'captain') else '"—"'::jsonb end,'note',case when public_players then league_private.public_status_text(t->'note') else '""'::jsonb end) order by ord) from jsonb_array_elements(case when jsonb_typeof(l->'teams')='array' then l->'teams' else '[]' end) with ordinality t(t,ord)),'[]'));
 output:=output||jsonb_build_object('weeklyFixtures',coalesce((select jsonb_agg(league_private.public_fields(f,array['id','seasonId','revision','date','slot','home','away','type','competition','stage','status','homeScore','awayScore','homePenalties','awayPenalties','cupLegs','cupLeg','cupTie','cupPenaltyFinal','official','liveHomeScore','liveAwayScore','serverUpdatedAt'])||jsonb_build_object('scorers',case when public_players and f->>'status' in ('played','approved') then league_private.public_rows(f->'scorers',array['playerId','player_id','side','count','name','ownGoal']) else '[]' end) order by ord) from jsonb_array_elements(case when jsonb_typeof(l->'weeklyFixtures')='array' then l->'weeklyFixtures' else '[]' end) with ordinality t(f,ord)),'[]'));
 output:=output||jsonb_build_object('weeklyDrawSettings',league_private.public_fields(l->'weeklyDrawSettings',array['enabled'])||jsonb_build_object('slots',league_private.public_strings(l#>'{weeklyDrawSettings,slots}'),'weekdays',league_private.public_strings(l#>'{weeklyDrawSettings,weekdays}'),'excludedDates',league_private.public_strings(l#>'{weeklyDrawSettings,excludedDates}')));
 foreach k in array array['gameRules','transferRules','quickNotes'] loop output:=output||jsonb_build_object(k,league_private.public_strings(l->k));end loop;
 output:=output||jsonb_build_object('weeklyAwards',case when public_players then coalesce((select jsonb_object_agg(w.key,league_private.public_fields(w.value,array['week','team','bestPlayer','bestPlayerId','bestGoalkeeper','title','status'])) from jsonb_each(case when jsonb_typeof(l->'weeklyAwards')='object' then l->'weeklyAwards' else '{}' end) w),'{}') else '{}'::jsonb end);
 output:=output||jsonb_build_object('draw23Azar',league_private.public_rows(l->'draw23Azar',array['break','mon','tue']),'schedule8Azar',league_private.public_rows(l->'schedule8Azar',array['break','fixture','pre','type']));
 if public_players then
  output:=output||jsonb_build_object('players',league_private.public_status_rows(l->'players',array['id','name','team','price','priceText','status','extra']),'captains',league_private.public_status_rows(l->'captains',array['name','team','note']),'statuses',league_private.public_status_rows(l->'statuses',array['title','text','status','kind','player_id']),'removedPlayers',league_private.public_status_rows(l->'removedPlayers',array['name','price']),'latestTransfers',league_private.public_status_rows(l->'latestTransfers',array['title','text']),'transferHistory',league_private.public_status_rows(l->'transferHistory',array['title','text']),'loans',league_private.public_status_rows(l->'loans',array['player','host','owner','state','term']),'resultsHistory',coalesce((select jsonb_agg(league_private.public_status_fields(r,array['date','summary'])||jsonb_build_object('results',league_private.public_strings(r->'results')) order by ord) from jsonb_array_elements(case when jsonb_typeof(l->'resultsHistory')='array' then l->'resultsHistory' else '[]' end) with ordinality t(r,ord)),'[]'));
  for id,row in select key,value from jsonb_each(case when jsonb_typeof(s->'profiles')='object' then s->'profiles' else '{}' end) loop
   if exists(select from jsonb_array_elements(output->'players') p where p->>'id'=id) then prof:=prof||jsonb_build_object(id,league_private.public_fields(row,array['name','nickname','number','team','position','secondPosition','foot','joined','price','contract','firstTeam','previous','biggestTransfer','lastTransfer','captainHistory','cups','goals']));end if;
  end loop;
 else foreach k in array array['players','captains','statuses','removedPlayers','latestTransfers','transferHistory','loans','resultsHistory'] loop output:=output||jsonb_build_object(k,'[]'::jsonb);end loop;end if;
 -- Only previously official notices and organization-approved contact channels pass through; no private record fields.
 return jsonb_build_object('league',output,'profiles',prof,'publishPlayers',public_players,'publishContacts',public_contacts,'news',league_private.public_rows(s->'news',array['category','date','text','title','id']),'draws',league_private.public_rows(s->'draws',array['date','title','text','type','id']),'support',case when public_contacts then coalesce((select jsonb_agg(jsonb_build_object('title',r->'title','hours',r->'hours','icon',r->'icon','call',r->'call','phone',r->'phone','telegram',r->'telegram','whatsapp',r->'whatsapp')) from jsonb_array_elements(case when jsonb_typeof(s->'support')='array' then s->'support' else '[]' end) r),'[]') else '[]' end,'channels',case when public_contacts then coalesce((select jsonb_agg(jsonb_build_object('platform',r->'platform','title',r->'title','url',r->'url')) from jsonb_array_elements(case when jsonb_typeof(s->'channels')='array' then s->'channels' else '[]' end) r),'[]') else '[]' end);
end $$;
revoke all on function league_private.public_safe_text(jsonb),league_private.public_fields(jsonb,text[]),league_private.public_rows(jsonb,text[]),league_private.public_strings(jsonb),league_private.public_sporting_projection(jsonb),league_private.public_status_text(jsonb),league_private.public_status_fields(jsonb,text[]),league_private.public_status_rows(jsonb,text[]) from public,anon,authenticated;
-- New public reads use the explicit projection rather than returning all fields from a mutable snapshot.
-- The source issue is broader than an allowlist: existing explicitly published free-text sporting entries require an authorized human review before release.
create or replace function public.get_league() returns jsonb language plpgsql security definer set search_path=pg_catalog,league_private as $$
declare s jsonb;rev bigint;rank_history jsonb;sid text;is_admin boolean:=auth.uid() is not null and league_player_v1.active_uid()=auth.uid() and exists(select from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null and u.raw_app_meta_data->>'league_admin'='true') and coalesce(auth.jwt()->'app_metadata'->>'league_admin','false')='true';
begin
 select state,revision into s,rev from league_private.snapshot where id=1;if s is null then return null;end if;
 sid:=coalesce(s#>>'{league,meta,seasonId}','1405');
 if is_admin is distinct from true then s:=league_private.public_sporting_projection(s);end if;
 with active as (select t->>'name' as team_name from jsonb_array_elements(s#>'{league,teams}') t),
 samples as (select a.revision-1 as sample_version,a.previous_state#>'{league,teams}' as teams from (select revision,previous_state from league_private.audit where coalesce(previous_state#>>'{league,meta,seasonId}','1405')=sid order by revision desc limit 100) a union all select rev,s#>'{league,teams}'),
 scored as (select samples.sample_version,t->>'name' as team_name,(t->>'points')::numeric as points from samples cross join lateral jsonb_array_elements(case when jsonb_typeof(teams)='array' then teams else '[]'::jsonb end) t where t->>'name' in (select team_name from active) and (t->>'points')~'^[0-9]+$'),
 ranked as (select sample_version,team_name,points,rank() over(partition by sample_version order by points desc) as place from scored),
 grouped as (select sample_version,jsonb_agg(jsonb_build_object('team',team_name,'points',points,'rank',place) order by team_name) as entries from ranked group by sample_version having count(*)=(select count(*) from active)),
 changed as (select sample_version,entries,lag(entries) over(order by sample_version) as prior from grouped)
 select coalesce(jsonb_agg(jsonb_build_object('revision',sample_version,'teams',entries) order by sample_version),'[]') into rank_history from changed where entries is distinct from prior;
 return jsonb_build_object('state',s,'revision',rev,'rankHistory',rank_history);
end $$;
revoke all on function public.get_league() from public,anon,authenticated;
grant execute on function public.get_league() to anon,authenticated;
