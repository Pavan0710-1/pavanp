begin;
create table if not exists public.care_plans(
 id uuid primary key default gen_random_uuid(),name text not null check(length(trim(name)) between 1 and 100),
 services text[] not null default '{}',limits text not null default '' check(length(limits)<=2000),
 monthly_aud numeric(10,2) check(monthly_aud>=0),price_kind text not null default 'Illustrative' check(price_kind in ('Illustrative','Approved'))
);
create table if not exists public.care_sites(
 site_id uuid primary key references public.studio_websites on delete cascade,
 hours integer not null default 0 check(hours in (0,1,6,12,24,168)),
 plan_id uuid references public.care_plans,plan_customer uuid references public.crm_customers,
 expiry date,expiry_source text not null default '' check(length(expiry_source)<=300),
 next_check timestamptz not null default now(),lease uuid,lease_until timestamptz,target text,lease_customer uuid,
 failures integer not null default 0,outage boolean not null default false
);
create table if not exists public.care_checks(
 id bigint generated always as identity primary key,site_id uuid not null references public.studio_websites on delete cascade,
 customer_id uuid references public.crm_customers,checked_at timestamptz not null default now(),target text not null,
 outcome text not null check(outcome in ('up','failed','unverified')),detail text not null check(length(detail)<=300),
 http integer check(http between 100 and 599),ms integer check(ms>=0),tls_until timestamptz,
 links integer not null check(links between 0 and 3),broken text[] not null default '{}',alert text check(alert in ('Downtime','Recovery'))
);
create index if not exists care_recent on public.care_checks(site_id,checked_at desc,id desc);
create table if not exists public.care_runner(id boolean primary key default true check(id),digest text not null,last_contact timestamptz);
alter table public.studio_website_tasks
 add column if not exists priority text not null default 'Normal' check(priority in ('Low','Normal','High','Urgent')),
 add column if not exists due_on date, add column if not exists repeat_days integer not null default 0 check(repeat_days between 0 and 366),
 add column if not exists checklist jsonb not null default '{}' check(jsonb_typeof(checklist)='object' and octet_length(checklist::text)<=4000),
 add column if not exists resolution text not null default '' check(length(resolution)<=2000),
 add column if not exists client_summary text not null default '' check(length(client_summary)<=1000),
 add column if not exists care_issue boolean not null default false,add column if not exists completed_at timestamptz,
 add column if not exists shared_with uuid references public.crm_customers,
 add column if not exists previous_task uuid unique references public.studio_website_tasks;
create or replace function public.care_task_change() returns trigger language plpgsql set search_path='' as $$
begin
 if exists(select from jsonb_each(new.checklist) e where length(trim(e.key)) not between 1 and 120 or jsonb_typeof(e.value)<>'boolean') then raise exception 'Invalid checklist item';end if;
 if new.done and exists(select from jsonb_each(new.checklist) e where e.value='false') then raise exception 'Complete all checklist items first';end if;
 if new.done and (tg_op='INSERT' or not old.done) then
  new.completed_at:=now();
  select customer_id into new.shared_with from public.studio_website_customers where site_id=new.site_id;
 elsif not new.done then new.completed_at:=null;new.shared_with:=null;
 else new.completed_at:=old.completed_at;new.shared_with:=old.shared_with;end if;
 return new;
end$$;
create or replace function public.care_task_repeat() returns trigger language plpgsql set search_path='' as $$
begin
 if new.done and not old.done and new.repeat_days>0 then
 insert into public.studio_website_tasks(site_id,title,priority,due_on,repeat_days,checklist,previous_task)
 values(new.site_id,new.title,new.priority,greatest(current_date,coalesce(new.due_on,current_date))+new.repeat_days,new.repeat_days,
 coalesce((select jsonb_object_agg(k,false) from jsonb_object_keys(new.checklist) k),'{}'),new.id) on conflict(previous_task) do nothing;
 end if;return new;
end$$;
drop trigger if exists care_task_change on public.studio_website_tasks;
create trigger care_task_change before insert or update on public.studio_website_tasks for each row execute function public.care_task_change();
drop trigger if exists care_task_repeat on public.studio_website_tasks;
create trigger care_task_repeat after update of done on public.studio_website_tasks for each row execute function public.care_task_repeat();

do $$declare t text;begin
 foreach t in array array['care_sites','care_plans','care_checks','care_runner'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 if t<>'care_runner' then
 execute format('grant select on public.%I to authenticated',t);
 execute format('drop policy if exists administrator on public.%I',t);
 execute format('create policy administrator on public.%I for all to authenticated using(public.studio_is_admin()) with check(public.studio_is_admin())',t);
 end if;end loop;
end$$;
grant insert,update on public.care_plans to authenticated;
create or replace function public.care_config(site uuid,frequency integer,plan uuid,domain_expiry date,evidence text)
returns void language plpgsql security definer set search_path='' as $$
declare customer uuid;
begin
 if not public.studio_is_admin() then raise insufficient_privilege;end if;
 if frequency>0 and not exists(select from public.studio_websites where id=site and category<>'Archived' and domain<>'') then raise exception 'Monitoring requires an active registered HTTPS website';end if;
 if domain_expiry is not null and nullif(trim(evidence),'') is null then raise exception 'Record the registrar evidence';end if;
 select customer_id into customer from public.studio_website_customers where site_id=site;
 insert into public.care_sites(site_id,hours,plan_id,plan_customer,expiry,expiry_source) values(site,frequency,plan,customer,domain_expiry,trim(evidence))
 on conflict(site_id) do update set hours=excluded.hours,plan_id=excluded.plan_id,plan_customer=excluded.plan_customer,expiry=excluded.expiry,expiry_source=excluded.expiry_source,
 lease=case when care_sites.hours=frequency then care_sites.lease end,
 failures=case when frequency=0 then 0 else care_sites.failures end,outage=case when frequency=0 then false else care_sites.outage end,
 next_check=case when care_sites.hours=frequency then care_sites.next_check else now() end;
end$$;
create or replace function public.care_rotate() returns text language plpgsql security definer set search_path='' as $$
declare secret text:=gen_random_uuid()::text||gen_random_uuid()::text;
begin
 if not public.studio_is_admin() then raise insufficient_privilege;end if;
 insert into public.care_runner(id,digest) values(true,encode(sha256(convert_to(secret,'utf8')),'hex'))
 on conflict(id) do update set digest=excluded.digest,last_contact=null;return secret;
end$$;
create or replace function public.care_auth(secret text) returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from public.care_runner where digest=encode(sha256(convert_to(secret,'utf8')),'hex')) then raise insufficient_privilege;end if;
end$$;
create or replace function public.care_claim(secret text) returns table(site uuid,url text,ticket uuid) language plpgsql security definer set search_path='' as $$
begin
 perform public.care_auth(secret);
 update public.care_runner set last_contact=now() where id;
 delete from public.care_checks where checked_at<now()-interval '90 days';
 return query with due as (
 select c.site_id,w.domain from public.care_sites c join public.studio_websites w on w.id=c.site_id
 where c.hours>0 and w.category<>'Archived' and c.next_check<=now() and (c.lease is null or c.lease_until<now())
 order by c.next_check,c.site_id limit 8 for update of c skip locked)
 update public.care_sites c set lease=gen_random_uuid(),lease_until=now()+interval '12 minutes',target=d.domain,lease_customer=(select customer_id from public.studio_website_customers where site_id=c.site_id)
 from due d where c.site_id=d.site_id returning c.site_id,c.target,c.lease;
end$$;
create or replace function public.care_finish(secret text,site uuid,ticket uuid,result jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare c public.care_sites;customer uuid;outcome text:=result->>'outcome';incident text;faults integer;
begin
 perform public.care_auth(secret);
 if octet_length(result::text)>5000 or jsonb_typeof(coalesce(result->'broken','[]'))<>'array' then raise exception 'Invalid check result';end if;
 if jsonb_array_length(coalesce(result->'broken','[]'))>3 then raise exception 'Too many link results';end if;
 select * into c from public.care_sites where site_id=site and lease=ticket and hours>0 and lease_until>now() for update;
 if not found then return;end if;
 if not exists(select from public.studio_websites where id=site and domain=c.target and category<>'Archived') then
  update public.care_sites set lease=null,next_check=now() where site_id=site;return;end if;
 faults:=case outcome when 'failed' then c.failures+1 else 0 end;
 if faults>=2 and not c.outage then incident:='Downtime';elsif c.outage and outcome='up' then incident:='Recovery';end if;
 select customer_id into customer from public.studio_website_customers where site_id=site;
 if c.lease_customer is distinct from customer then customer:=null;end if;
 insert into public.care_checks(site_id,customer_id,target,outcome,detail,http,ms,tls_until,links,broken,alert)
 values(site,customer,c.target,outcome,result->>'detail',(result->>'http')::integer,(result->>'ms')::integer,(result->>'tls_until')::timestamptz,
 coalesce((result->>'links')::integer,0),array(select jsonb_array_elements_text(result->'broken')),incident);
 update public.care_sites set failures=faults,outage=case incident when 'Downtime' then true when 'Recovery' then false else c.outage end,
 next_check=date_trunc('hour',now())+make_interval(hours=>c.hours),lease=null,lease_until=null where site_id=site;
end$$;

-- Reset the monitor when the registry target changes. An old lease cannot record
-- a result for the replacement website, and registrar evidence belongs to its domain.
create or replace function public.care_target_change() returns trigger language plpgsql security definer set search_path='' as $$
begin update public.care_sites set lease=null,next_check=now(),outage=false,failures=0,expiry=null,expiry_source='' where site_id=new.id;return new;end$$;
drop trigger if exists care_target_change on public.studio_websites;
create trigger care_target_change after update of domain on public.studio_websites for each row when(old.domain is distinct from new.domain) execute function public.care_target_change();
create or replace function public.care_heartbeat() returns timestamptz language sql stable security definer set search_path='' as $$
 select last_contact from public.care_runner where public.studio_is_admin()
$$;
create or replace function public.care_client_report(project uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare p public.client_projects;w public.studio_websites;
begin
 if not public.client_allowed(project) then raise insufficient_privilege;end if;
 select * into strict p from public.client_projects where id=project;
 select s.* into w from public.studio_websites s join public.studio_website_customers a on a.site_id=s.id
 where s.id=p.website_id and a.customer_id=p.customer_id and s.category='Customer';
 if w.id is null then return null;end if;
 return jsonb_build_object('website',w.name,'domain',w.domain,'as_of',now(),'hours',coalesce((select hours from public.care_sites where site_id=w.id),0),
 'plan',(select jsonb_build_object('name',pl.name,'services',pl.services,'limits',pl.limits,'monthly_aud',pl.monthly_aud,'price_kind',pl.price_kind)
 from public.care_sites c join public.care_plans pl on pl.id=c.plan_id where c.site_id=w.id and c.plan_customer=p.customer_id),
 'history',(select coalesce(jsonb_agg(row_to_json(r) order by r.checked_at desc),'[]') from (select checked_at,outcome,http,ms,tls_until,links,cardinality(broken) as broken_count,alert from public.care_checks
 where site_id=w.id and customer_id=p.customer_id and target=w.domain and checked_at>=now()-interval '30 days' order by checked_at desc limit 744) r),
 'work',(select coalesce(jsonb_agg(jsonb_build_object('summary',t.client_summary,'date',t.completed_at) order by t.completed_at desc),'[]')
 from public.studio_website_tasks t where t.site_id=w.id and t.shared_with=p.customer_id and t.done and t.client_summary<>'' and t.completed_at>=now()-interval '30 days'));
end$$;
revoke all on function public.care_auth(text),public.care_task_change(),public.care_task_repeat(),public.care_target_change(),public.care_rotate(),public.care_config(uuid,integer,uuid,date,text),public.care_claim(text),public.care_finish(text,uuid,uuid,jsonb),public.care_client_report(uuid),public.care_heartbeat() from public,anon,authenticated;
grant execute on function public.care_rotate(),public.care_config(uuid,integer,uuid,date,text),public.care_client_report(uuid),public.care_heartbeat() to authenticated;
grant execute on function public.care_claim(text),public.care_finish(text,uuid,uuid,jsonb) to anon;
create or replace function public.care_overview() returns table(site_id uuid,name text,domain text,adapter text,category text,repository text,
 hours integer,outage boolean,checked_at timestamptz,outcome text,detail text,ms integer,http integer,tls_until timestamptz,links integer,broken text[],
 expiry date,updated timestamptz,backup timestamptz,open_tasks bigint)
language sql stable security invoker set search_path='' as $$
 select w.id,w.name,w.domain,w.adapter,w.category,w.repository,coalesce(c.hours,0),coalesce(c.outage,false),r.checked_at,r.outcome,r.detail,r.ms,r.http,r.tls_until,r.links,r.broken,c.expiry,
 case when w.adapter='native' then (select max(v.published_at) from public.studio_versions v)
 else (select max(v.published_at) from public.studio_website_releases v where v.site_id=w.id) end,
 (select max(b.created_at) from public.studio_website_backups b where b.site_id=w.id),
 (select count(*) from public.studio_website_tasks t where t.site_id=w.id and not t.done and t.kind='task')
 from public.studio_websites w left join public.care_sites c on c.site_id=w.id
 left join lateral(select * from public.care_checks k where k.site_id=w.id and k.target=w.domain order by k.checked_at desc,k.id desc limit 1) r on true
 where public.studio_is_admin() order by w.name,w.id
$$;
revoke all on function public.care_overview() from public,anon;
grant execute on function public.care_overview() to authenticated;
notify pgrst,'reload schema';
commit;
