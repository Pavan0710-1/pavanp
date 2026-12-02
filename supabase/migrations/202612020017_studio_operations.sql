begin;

-- Private operational records supplement the website registry, project records and Care.
create table public.infrastructure_records (
 id uuid primary key, kind text not null check(kind in ('Domain','Hosting','Integration','Expense','Budget','Resource','Change','Article')),
 site_id uuid references public.studio_websites, project_id uuid references public.client_projects,
 related_id uuid references public.infrastructure_records, task_id uuid references public.studio_website_tasks,
 title text not null check(length(trim(title)) between 1 and 180),
 notes text not null default '' check(length(notes)<=30000),
 due_on date, reminder_days integer not null default 30 check(reminder_days between 0 and 365),
 attributes jsonb not null check(jsonb_typeof(attributes)='object' and octet_length(attributes::text)<=8000),
 archived boolean not null default false, revision integer not null default 1,
 updated_at timestamptz not null default now(), check(related_id is distinct from id)
);
create index infrastructure_site on public.infrastructure_records(site_id,kind);
create index infrastructure_due on public.infrastructure_records(due_on) where not archived;
create table public.infrastructure_versions (
 record_id uuid not null references public.infrastructure_records, revision integer not null,
 snapshot jsonb not null, changed_by uuid not null references auth.users, changed_at timestamptz not null default now(),
 primary key(record_id,revision)
);
create table public.infrastructure_actions (
 record_id uuid primary key references public.infrastructure_records, task_id uuid not null references public.studio_website_tasks,
 ran_at timestamptz not null default now()
);
alter table public.infrastructure_records enable row level security;
alter table public.infrastructure_versions enable row level security;
alter table public.infrastructure_actions enable row level security;
revoke all on public.infrastructure_records,public.infrastructure_versions,public.infrastructure_actions from public,anon,authenticated;
grant select on public.infrastructure_records,public.infrastructure_versions,public.infrastructure_actions to authenticated;
create policy staff_records on public.infrastructure_records for select to authenticated using((select public.studio_is_admin()));
create policy staff_history on public.infrastructure_versions for select to authenticated using((select public.studio_is_admin()));
create policy staff_actions on public.infrastructure_actions for select to authenticated using((select public.studio_is_admin()));

create function public.infrastructure_save(record_id uuid, expected integer, document jsonb) returns integer
language plpgsql security definer set search_path='' as $$
declare
 r public.infrastructure_records; old_record public.infrastructure_records; a jsonb; allowed text[];
 task uuid; item record;
begin
 if not public.studio_is_admin() then raise insufficient_privilege; end if;
 if record_id is null or expected is null or expected<0 or octet_length(document::text)>150000 then raise exception 'Invalid operations record'; end if;
 -- Serialise retries, including creation when the row does not yet exist.
 perform pg_advisory_xact_lock(hashtextextended(record_id::text,0));
 select * into old_record from public.infrastructure_records where id=record_id;
 r:=jsonb_populate_record(null::public.infrastructure_records,document);
 r.id:=record_id; r.notes:=coalesce(r.notes,''); r.archived:=coalesce(r.archived,false);
 r.reminder_days:=coalesce(r.reminder_days,30); r.updated_at:=clock_timestamp(); r.revision:=expected+1;
 if old_record.revision=r.revision and (to_jsonb(old_record)-'updated_at')=(to_jsonb(r)-'updated_at') then return old_record.revision;end if;
 if expected<>coalesce(old_record.revision,0) then raise exception 'Record changed. Refresh and compare your edits.' using errcode='40001'; end if;
 if expected>0 and (r.kind<>old_record.kind or r.site_id is distinct from old_record.site_id or r.project_id is distinct from old_record.project_id) then raise exception 'Keep the original record type and associations'; end if;
 if r.project_id is not null and r.site_id is not null and not exists(select from public.client_projects where id=r.project_id and website_id=r.site_id) then raise exception 'Choose a project assigned to this website';end if;
 if r.task_id is not null and not exists(select from public.studio_website_tasks where id=r.task_id and site_id=r.site_id) then raise exception 'Choose a task for this website';end if;
 if r.related_id is not null and not exists(select from public.infrastructure_records where id=r.related_id and site_id is not distinct from r.site_id) then raise exception 'Choose a related record in the same workspace';end if;
 a:=r.attributes;
 allowed:=case r.kind
 when 'Domain' then array['registrar','owner','registered','dashboard','cost','dns']
 when 'Hosting' then array['provider','plan','dashboard','preview','reference']
 when 'Integration' then array['provider','state','capabilities','permissions','dashboard','docs','verified','error']
 when 'Expense' then array['amount','basis','cycle','category','incurred']
 when 'Budget' then array['amount']
 when 'Resource' then array['used','capacity','unit','observed','provider','threshold']
 when 'Change' then array['state','category','evidence','version','tests','autoTask']
 when 'Article' then array['folder','tags','favourite']
 end;
 if allowed is null or jsonb_typeof(a) is distinct from 'object' or a-allowed<>'{}'::jsonb then raise exception 'Invalid record fields'; end if;
 for item in select key,value from jsonb_each(a) loop
  if jsonb_typeof(item.value)<>'string' then raise exception 'Use plain text field values'; end if;
  if item.key in ('dashboard','docs','preview','evidence') and item.value#>>'{}'<>'' and
    (item.value#>>'{}') !~ '^https://[a-zA-Z0-9.-]+(:[0-9]{1,5})?(/[^[:space:]]*)?$' then raise exception 'Use a public HTTPS reference without credentials'; end if;
  if item.key in ('amount','cost','used','capacity','threshold') and (item.value#>>'{}')<>'' and (item.value#>>'{}') !~ '^[0-9]{1,9}([.][0-9]{1,2})?$' then raise exception 'Enter a non-negative number with at most two decimal places';end if;
  if item.key in ('incurred','registered','observed','verified') and (item.value#>>'{}')<>'' then perform (item.value#>>'{}')::date;end if;
 end loop;
 if r.kind in ('Expense','Budget') and nullif(a->>'amount','') is null then raise exception 'Enter an AUD amount';end if;
 if r.kind='Expense' and (coalesce(a->>'cycle','') not in ('Once','Monthly','Annually') or coalesce(a->>'basis','') not in ('Actual','Estimate') or nullif(a->>'incurred','') is null) then raise exception 'Choose an expense date, basis and frequency';end if;
 if r.kind='Resource' and (nullif(a->>'used','') is null or nullif(a->>'unit','') is null or nullif(a->>'observed','') is null or coalesce(nullif(a->>'threshold','')::numeric,80)>100) then raise exception 'Check the usage, units, observation date and threshold';end if;
 if r.kind='Change' and (coalesce(a->>'state','') not in ('Planned','In development','Awaiting review','Awaiting deployment','Deployed','Verified live','Failed') or (a->>'state'='Verified live' and (nullif(a->>'evidence','') is null or nullif(trim(a->>'tests'),'') is null))) then raise exception 'A live verification needs its HTTPS evidence and test result';end if;
 if r.kind='Change' and a->>'autoTask'='Yes' and r.site_id is null then raise exception 'Choose a website for failure follow-up';end if;
 insert into public.infrastructure_records select r.* on conflict(id) do update set
 title=excluded.title,notes=excluded.notes,related_id=excluded.related_id,task_id=excluded.task_id,due_on=excluded.due_on,
 reminder_days=excluded.reminder_days,attributes=excluded.attributes,archived=excluded.archived,revision=excluded.revision,updated_at=excluded.updated_at;
 insert into public.infrastructure_versions values(r.id,r.revision,to_jsonb(r),auth.uid(),r.updated_at);
 if not r.archived and r.kind='Change' and a->>'state'='Failed' and a->>'autoTask'='Yes' and not exists(select from public.infrastructure_actions x where x.record_id=r.id) then
  insert into public.studio_website_tasks(site_id,title,care_issue,priority,due_on) values(r.site_id,'Failed release · '||r.title,true,'High',r.due_on) returning id into task;
  insert into public.infrastructure_actions values(r.id,task,r.updated_at);
 end if;
 return r.revision;
end$$;
revoke all on function public.infrastructure_save(uuid,integer,jsonb) from public,anon;
grant execute on function public.infrastructure_save(uuid,integer,jsonb) to authenticated;

-- Care emits one Downtime transition per incident. Keep the observation even when
-- follow-up fails. Retry only the recorded transition, under the website's current scope.
create table public.infrastructure_watch_rules(
 site_id uuid primary key references public.studio_websites, enabled boolean not null,
 changed_by uuid not null references auth.users, changed_at timestamptz not null default now()
);
create table public.infrastructure_monitor_runs(
 check_id bigint primary key, site_id uuid not null references public.studio_websites,
 customer_id uuid references public.crm_customers, target text not null, observed_at timestamptz not null,
 task_id uuid references public.studio_website_tasks, attempts integer not null default 0,
 error_code text, ran_at timestamptz
);
alter table public.infrastructure_watch_rules enable row level security;
alter table public.infrastructure_monitor_runs enable row level security;
revoke all on public.infrastructure_watch_rules,public.infrastructure_monitor_runs from public,anon,authenticated;
grant select on public.infrastructure_watch_rules,public.infrastructure_monitor_runs to authenticated;
create policy staff_watch_rules on public.infrastructure_watch_rules for select to authenticated using((select public.studio_is_admin()));
create policy staff_monitor_runs on public.infrastructure_monitor_runs for select to authenticated using((select public.studio_is_admin()));

create function public.infrastructure_watch(site uuid,active boolean) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.studio_is_admin() then raise insufficient_privilege;end if;
 insert into public.infrastructure_watch_rules values(site,active,auth.uid(),now())
 on conflict(site_id) do update set enabled=excluded.enabled,changed_by=excluded.changed_by,changed_at=now();
end$$;
create function public.infrastructure_do_run(observation bigint) returns void language plpgsql security definer set search_path='' as $$
declare run public.infrastructure_monitor_runs; task uuid;
begin
 select * into strict run from public.infrastructure_monitor_runs where check_id=observation for update;
 if run.task_id is not null then return;end if;
 if run.attempts>=5 then raise exception 'Retry limit reached. Review the incident in Care.';end if;
 begin
  if not exists(select from public.infrastructure_watch_rules where site_id=run.site_id and enabled)
   or not exists(select from public.studio_websites where id=run.site_id and domain=run.target)
   or run.customer_id is distinct from (select customer_id from public.studio_website_customers where site_id=run.site_id)
   then raise exception 'Rule or website association changed' using errcode='55000';end if;
  insert into public.studio_website_tasks(site_id,title,priority,care_issue)
   values(run.site_id,'Investigate downtime · '||run.observed_at::date,'Urgent',true) returning id into task;
  update public.infrastructure_monitor_runs set task_id=task,attempts=attempts+1,error_code=null,ran_at=now() where check_id=observation;
 exception when others then
  update public.infrastructure_monitor_runs set attempts=attempts+1,error_code=sqlstate,ran_at=now() where check_id=observation;
 end;
end$$;
create function public.infrastructure_on_downtime() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select from public.infrastructure_watch_rules where site_id=new.site_id and enabled) then
  insert into public.infrastructure_monitor_runs(check_id,site_id,customer_id,target,observed_at)
   values(new.id,new.site_id,new.customer_id,new.target,new.checked_at) on conflict do nothing;
  perform public.infrastructure_do_run(new.id);
 end if;
 return new;
end$$;
create trigger infrastructure_downtime after insert on public.care_checks for each row when(new.alert='Downtime') execute function public.infrastructure_on_downtime();
create function public.infrastructure_retry(observation bigint) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.studio_is_admin() then raise insufficient_privilege;end if;
 perform public.infrastructure_do_run(observation);
end$$;
revoke all on function public.infrastructure_watch(uuid,boolean),public.infrastructure_do_run(bigint),public.infrastructure_on_downtime(),public.infrastructure_retry(bigint) from public,anon,authenticated;
grant execute on function public.infrastructure_watch(uuid,boolean),public.infrastructure_retry(bigint) to authenticated;
commit;
