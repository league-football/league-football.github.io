CREATE OR REPLACE FUNCTION league_private.public_safe_text(v jsonb)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'pg_catalog'
AS $function$
 select case when jsonb_typeof(v)='string' then to_jsonb(regexp_replace(regexp_replace(v#>>'{}','[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}','[اطلاعات تماس حذف شد]','gi'),'([+]98|0)[[:space:]-]*[9۹٩]([[:space:]-]*[0-9۰-۹٠-٩]){9}','[اطلاعات تماس حذف شد]','g')) when jsonb_typeof(v) in ('number','boolean','null') then v else null end
$function$
;
CREATE OR REPLACE FUNCTION league_private.public_fields(v jsonb, keys text[])
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'pg_catalog'
AS $function$
 select coalesce(jsonb_object_agg(k,league_private.public_safe_text(value)) filter(where league_private.public_safe_text(value) is not null),'{}') from jsonb_each(case when jsonb_typeof(v)='object' then v else '{}' end) t(k,value) where k=any(keys)
$function$
;
CREATE OR REPLACE FUNCTION league_private.public_rows(v jsonb, keys text[])
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'pg_catalog'
AS $function$
 select coalesce(jsonb_agg(league_private.public_fields(x,keys) order by ord),'[]') from jsonb_array_elements(case when jsonb_typeof(v)='array' then v else '[]' end) with ordinality t(x,ord) where jsonb_typeof(x)='object'
$function$
;
CREATE OR REPLACE FUNCTION league_private.public_status_text(v jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'pg_catalog'
AS $function$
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
end $function$
;
CREATE OR REPLACE FUNCTION league_private.public_status_fields(v jsonb, keys text[])
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'pg_catalog'
AS $function$
 select coalesce(jsonb_object_agg(k,case when k=any(array['text','status','extra','note','summary']) then league_private.public_status_text(value) else league_private.public_safe_text(value) end) filter(where league_private.public_safe_text(value) is not null),'{}') from jsonb_each(case when jsonb_typeof(v)='object' then v else '{}' end) t(k,value) where k=any(keys)
$function$
;
CREATE OR REPLACE FUNCTION league_private.public_status_rows(v jsonb, keys text[])
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'pg_catalog'
AS $function$
 select coalesce(jsonb_agg(league_private.public_status_fields(x,keys) order by ord),'[]') from jsonb_array_elements(case when jsonb_typeof(v)='array' then v else '[]' end) with ordinality t(x,ord) where jsonb_typeof(x)='object'
$function$
;
CREATE OR REPLACE FUNCTION league_private.public_strings(v jsonb)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'pg_catalog'
AS $function$
 select coalesce(jsonb_agg(league_private.public_safe_text(x) order by ord),'[]') from jsonb_array_elements(case when jsonb_typeof(v)='array' then v else '[]' end) with ordinality t(x,ord) where jsonb_typeof(x) in ('string','number','boolean')
$function$
;
CREATE OR REPLACE FUNCTION league_private.public_sporting_projection(s jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'pg_catalog'
AS $function$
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
end $function$
;