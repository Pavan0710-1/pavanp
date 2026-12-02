begin;
create table public.intelligence_reports(
 id uuid primary key,site_id uuid not null references public.studio_websites,
 customer_id uuid references public.crm_customers,document jsonb not null check(jsonb_typeof(document)='object' and octet_length(document::text)<120000),
 shared boolean not null default false,created_at timestamptz not null default now()
);
create index intelligence_site_history on public.intelligence_reports(site_id,created_at desc);
alter table public.intelligence_reports enable row level security;
revoke all on public.intelligence_reports from public,anon,authenticated;
grant select,update(shared) on public.intelligence_reports to authenticated;
create policy intelligence_admin on public.intelligence_reports for all to authenticated using(public.studio_is_admin()) with check(public.studio_is_admin());
create function public.intelligence_customer(site uuid,customer uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.studio_website_customers c join public.client_projects p on p.website_id=c.site_id and p.customer_id=c.customer_id join public.crm_customers cust on cust.id=c.customer_id
 where c.site_id=site and c.customer_id=customer and cust.account_id=auth.uid() and public.client_allowed(p.id))
$$;
create policy intelligence_client on public.intelligence_reports for select to authenticated using(shared and public.intelligence_customer(site_id,customer_id));
create function public.intelligence_save(receipt uuid,site uuid,report jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare domain text; customer uuid;
begin
 if not public.studio_is_admin() then raise insufficient_privilege;end if;
 select w.domain into strict domain from public.studio_websites w where w.id=site for share;
 if rtrim(report->>'url','/') is distinct from rtrim(domain,'/') or report->>'schema' is distinct from '1' or coalesce(report->>'device','') not in ('desktop','mobile') then raise exception 'Report must match the registered website and device';end if;
 select customer_id into customer from public.studio_website_customers where site_id=site for share;
 insert into public.intelligence_reports(id,site_id,customer_id,document) values(receipt,site,customer,report) on conflict(id) do nothing;
 if not exists(select from public.intelligence_reports where id=receipt and site_id=site and document=report) then raise exception 'Conflicting report receipt';end if;
 return receipt;
end$$;
create table public.intelligence_tasks(report_id uuid references public.intelligence_reports,finding text,task_id uuid references public.studio_website_tasks,primary key(report_id,finding));
alter table public.intelligence_tasks enable row level security;
revoke all on public.intelligence_tasks from public,anon,authenticated;
grant select on public.intelligence_tasks to authenticated;
create policy intelligence_task_admin on public.intelligence_tasks for select to authenticated using(public.studio_is_admin());
create function public.intelligence_assign(report uuid,finding_key text) returns uuid language plpgsql security definer set search_path='' as $$
declare r public.intelligence_reports; title text; task uuid;
begin
 if not public.studio_is_admin() then raise insufficient_privilege;end if;
 select * into strict r from public.intelligence_reports where id=report for update;
 select task_id into task from public.intelligence_tasks where report_id=report and finding=finding_key;
 if found then return task;end if;
 select c->>'title' into strict title from jsonb_array_elements(coalesce(nullif(r.document#>'{page,checks}','null'),'[]')||coalesce(nullif(r.document#>'{lab,checks}','null'),'[]')) c where c->>'id'=finding_key and c->>'state'='Review' limit 1;
 insert into public.studio_website_tasks(site_id,title) values(r.site_id,left(title,240)) returning id into task;
 insert into public.intelligence_tasks values(report,finding_key,task);return task;
end$$;
revoke all on function public.intelligence_customer(uuid,uuid),public.intelligence_save(uuid,uuid,jsonb),public.intelligence_assign(uuid,text) from public,anon;
grant execute on function public.intelligence_customer(uuid,uuid),public.intelligence_save(uuid,uuid,jsonb),public.intelligence_assign(uuid,text) to authenticated;
create table public.intelligence_schedule(
 site_id uuid primary key references public.studio_websites,days integer not null default 0 check(days in(0,7,30)),
 due_at timestamptz not null default now(),ticket uuid,lease_customer uuid,target text,last_status text,last_attempt timestamptz
);
alter table public.intelligence_schedule enable row level security;
revoke all on public.intelligence_schedule from public,anon,authenticated;
grant select,insert(site_id,days),update(days) on public.intelligence_schedule to authenticated;
create policy intelligence_schedule_admin on public.intelligence_schedule for all to authenticated using(public.studio_is_admin()) with check(public.studio_is_admin());
create function public.intelligence_claim(secret text) returns table(site uuid,url text,receipt uuid)
language plpgsql security definer set search_path='' as $$
begin
 perform public.care_auth(secret);
 return query with due as (select s.site_id,w.domain from public.intelligence_schedule s join public.studio_websites w on w.id=s.site_id
 where s.days>0 and w.category<>'Archived' and s.due_at<=now() order by s.due_at limit 2 for update of s skip locked)
 update public.intelligence_schedule s set ticket=gen_random_uuid(),target=d.domain,due_at=now()+interval '1 day',last_attempt=now(),last_status='Claimed',
 lease_customer=(select customer_id from public.studio_website_customers where site_id=s.site_id)
 from due d where s.site_id=d.site_id returning s.site_id,s.target,s.ticket;
end$$;
create function public.intelligence_finish(secret text,site uuid,receipt uuid,report jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare s public.intelligence_schedule;
begin
 perform public.care_auth(secret);
 select * into strict s from public.intelligence_schedule where site_id=site for update;
 if s.ticket is null or s.ticket is distinct from receipt or s.days=0 then return;end if;
 if report is null or report->>'url' is distinct from s.target or not exists(select from public.studio_websites where id=site and domain=s.target and category<>'Archived') or s.lease_customer is distinct from (select customer_id from public.studio_website_customers where site_id=site) then
 update public.intelligence_schedule set ticket=null,last_status='Unavailable' where site_id=site;return;end if;
 insert into public.intelligence_reports(id,site_id,customer_id,document) values(receipt,site,s.lease_customer,report);
 update public.intelligence_schedule set ticket=null,last_status='Saved',due_at=now()+make_interval(days=>s.days) where site_id=site;
end$$;
revoke all on function public.intelligence_claim(text),public.intelligence_finish(text,uuid,uuid,jsonb) from public;
grant execute on function public.intelligence_claim(text),public.intelligence_finish(text,uuid,uuid,jsonb) to anon,authenticated;
commit;
