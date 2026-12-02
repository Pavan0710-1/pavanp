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
commit;
