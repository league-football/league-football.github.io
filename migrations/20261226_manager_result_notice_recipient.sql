-- Official manager results may have no assigned referee; do not generate a notice without a real recipient.
CREATE OR REPLACE FUNCTION league_experience.capture_normalized_report()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
begin
 if not exists(select 1 from league_seasons.current_pointer p join league_seasons.season_registry r using(season_id) where p.singleton and p.season_id=new.season_id and r.status='active') then return new;end if;
 if tg_op='INSERT' then
  -- Draft reports never generate alerts. A new approved row is an official correction.
  if new.status='submitted' then perform league_experience.add_match_event(new.season_id,new.fixture_id,new.report_revision,'manager',null,null,'manager_match_review',new.updated_at);
  elsif new.status='approved' and new.referee_uid is not null then perform league_experience.add_match_event(new.season_id,new.fixture_id,new.report_revision,'referee',new.referee_uid,null,'referee_report',new.updated_at);end if;
 elsif old.status='submitted' and new.status in ('approved','rejected','changes-requested') and new.referee_uid is not null then
  perform league_experience.add_match_event(new.season_id,new.fixture_id,new.report_revision,'referee',new.referee_uid,null,'referee_report',new.updated_at);
 end if;
 return new;
end $function$
;
