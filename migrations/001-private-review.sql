-- Staged migration; run only after review and deployment approval.
create schema if not exists league_review;
revoke all on schema league_review from public,anon,authenticated;
grant usage on schema league_review to authenticated;
create table if not exists league_review.requests (
 id uuid primary key default gen_random_uuid(),
 request_key uuid not null,
 actor uuid not null,
 team text not null,
 category text not null check(category in ('result','scorer','suspension','transfer','referee','information','other')),
 body text not null check(char_length(body) between 5 and 1500),
 status text not null default 'registered' check(status in ('registered','reviewing','approved','rejected')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 decision text check(decision is null or char_length(decision) between 5 and 1500),
 decided_by uuid,
 unique(actor,request_key)
);
alter table league_review.requests enable row level security;
revoke all on league_review.requests from public,anon,authenticated;

create or replace function league_review.actor_role()
returns table(uid uuid,admin boolean,captain_team text)
language sql stable security definer set search_path=pg_catalog,league_review
as $$
 select u.id,coalesce(u.raw_app_meta_data->>'league_admin','false')='true',
 c.team from auth.users u left join league_market.captain_accounts c on c.user_id=u.id
 where u.id=auth.uid() and u.email_confirmed_at is not null
$$;
revoke all on function league_review.actor_role() from public,anon,authenticated;

create or replace function league_review.view_requests()
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,league_review as $$
declare a record; items jsonb;
begin
 select * into a from league_review.actor_role();
 if a.uid is null or (not a.admin and a.captain_team is null) then raise exception 'دسترسی مجاز نیست.' using errcode='42501';end if;
 select coalesce(jsonb_agg(x order by x->>'created_at' desc),'[]'::jsonb) into items
 from (select jsonb_build_object('id',r.id,'team',r.team,'category',r.category,'body',r.body,'status',r.status,'created_at',r.created_at,'updated_at',r.updated_at,'decision',r.decision,'own',r.actor=a.uid) x
 from league_review.requests r where a.admin or (r.actor=a.uid and r.team=a.captain_team) order by r.created_at desc limit 200) q;
 return jsonb_build_object('admin',a.admin,'captain_team',a.captain_team,'requests',items);
end $$;
revoke all on function league_review.view_requests() from public,anon,authenticated;
grant execute on function league_review.view_requests() to authenticated;

create or replace function league_review.act_request(action text,key_arg uuid default null,id_arg uuid default null,category_arg text default null,body_arg text default null,status_arg text default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog,league_review as $$
declare a record; r league_review.requests%rowtype; clean text; n integer;
begin
 select * into a from league_review.actor_role();
 if a.uid is null or (not a.admin and a.captain_team is null) then raise exception 'دسترسی مجاز نیست.' using errcode='42501';end if;
 clean:=btrim(coalesce(body_arg,''));
 if action='submit' then
  if a.captain_team is null then raise exception 'فقط کاپیتان مجاز به ثبت درخواست است.' using errcode='42501';end if;
  if key_arg is null or category_arg is null or category_arg not in ('result','scorer','suspension','transfer','referee','information','other') or char_length(clean) not between 5 and 1500 then raise exception 'موضوع یا متن درخواست معتبر نیست.';end if;
  -- Serialize submissions by captain to enforce a daily limit without a race.
  perform pg_advisory_xact_lock(hashtextextended(a.uid::text,0));
  select * into r from league_review.requests where actor=a.uid and request_key=key_arg;
  if found then
   if r.category<>category_arg or r.body<>clean or r.team<>a.captain_team then raise exception 'شناسه درخواست قبلاً استفاده شده است.';end if;
   return league_review.view_requests();
  end if;
  select count(*) into n from league_review.requests where actor=a.uid and created_at>=now()-interval '24 hours';
  if n>=10 then raise exception 'سقف ثبت درخواست در ۲۴ ساعت تکمیل شده است.';end if;
  insert into league_review.requests(request_key,actor,team,category,body) values(key_arg,a.uid,a.captain_team,category_arg,clean);
 elsif action='decide' then
  if not a.admin then raise exception 'فقط مدیر مجاز به بررسی درخواست است.' using errcode='42501';end if;
  select * into r from league_review.requests where id=id_arg for update;
  if not found then raise exception 'درخواست یافت نشد.';end if;
  if r.actor=a.uid then raise exception 'درخواست خودتان باید توسط مدیر دیگر بررسی شود.' using errcode='42501';end if;
  if r.status in ('approved','rejected') then raise exception 'تصمیم نهایی قبلاً ثبت شده است.';end if;
  if status_arg='reviewing' and r.status='registered' then
   update league_review.requests set status='reviewing',updated_at=now() where id=r.id;
  elsif status_arg in ('approved','rejected') and char_length(clean) between 5 and 1500 then
   update league_review.requests set status=status_arg,decision=clean,decided_by=a.uid,updated_at=now() where id=r.id;
  else raise exception 'وضعیت یا دلیل تصمیم معتبر نیست.';end if;
 else raise exception 'عملیات معتبر نیست.';
 end if;
 return league_review.view_requests();
end $$;
revoke all on function league_review.act_request(text,uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function league_review.act_request(text,uuid,uuid,text,text,text) to authenticated;

create or replace function public.league_review_view()
returns jsonb language sql stable security invoker set search_path=pg_catalog as $$ select league_review.view_requests() $$;
create or replace function public.league_review_action(action text,key_arg uuid default null,id_arg uuid default null,category_arg text default null,body_arg text default null,status_arg text default null)
returns jsonb language sql security invoker set search_path=pg_catalog as $$ select league_review.act_request(action,key_arg,id_arg,category_arg,body_arg,status_arg) $$;
revoke all on function public.league_review_view() from public,anon,authenticated;
revoke all on function public.league_review_action(text,uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.league_review_view() to authenticated;
grant execute on function public.league_review_action(text,uuid,uuid,text,text,text) to authenticated;
