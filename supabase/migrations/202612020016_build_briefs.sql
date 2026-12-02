begin;
-- Studio-only source documents. Customer-facing content still uses the existing publishing APIs.
create table public.build_briefs(
 project_id uuid not null references public.client_projects,revision integer not null,
 package jsonb not null,approved_at timestamptz not null default now(),approved_by uuid not null references auth.users,
 primary key(project_id,revision)
);
alter table public.build_briefs enable row level security;
revoke all on public.build_briefs from public,anon,authenticated;
grant select on public.build_briefs to authenticated;
create policy studio_read_build_briefs on public.build_briefs for select to authenticated using(public.studio_is_admin());

create function public.build_approve(project uuid,expected integer) returns integer
language plpgsql security definer set search_path='' as $$
declare p public.client_projects; brief public.client_intake; scope jsonb;
begin
 if not public.studio_is_admin() then raise insufficient_privilege;end if;
 select * into strict p from public.client_projects where id=project for share;
 select * into strict brief from public.client_intake where project_id=project for share;
 if brief.revision is distinct from expected then raise exception 'The brief changed. Reload and review the latest revision.' using errcode='40001';end if;
 if jsonb_typeof(brief.answers->'Website requirements') is distinct from 'string' or nullif(trim(brief.answers->>'Website requirements'),'') is null then raise exception 'Record website requirements before approval';end if;
 select jsonb_build_object('version',version,'scope',q.scope,'items',items,'oneOffCents',once_cents,'monthlyCents',monthly_cents,'currency','AUD') into scope from public.ops_quotes q where project_id=project and state='Accepted' order by version desc limit 1;
 insert into public.build_briefs(project_id,revision,approved_by,package) values(project,expected,auth.uid(),
 jsonb_build_object('format','pavanp-development-brief-v1','projectId',p.id,'project',p.title,'business',p.business,'logo',p.logo,'briefRevision',expected,'requirements',brief.answers,'acceptedScope',scope))
 on conflict do nothing;
 return expected;
end$$;

create function public.build_register(project uuid,approved_revision integer,site_name text,homepage text,sector text,sections jsonb,accent text,typeface text) returns uuid
language plpgsql security definer set search_path='' as $$
declare p public.client_projects; site uuid;
begin
 if not public.studio_is_admin() then raise insufficient_privilege;end if;
 select * into strict p from public.client_projects where id=project for update;
 if p.website_id is not null then
 if not exists(select from public.studio_website_customers where site_id=p.website_id and customer_id=p.customer_id) then raise exception 'Check the website customer association in Studio';end if;
 return p.website_id;
 end if;
 perform revision from public.client_intake where project_id=project and revision=approved_revision for share;
 if not found or not exists(select from public.build_briefs where project_id=project and revision=approved_revision) then raise exception 'Approve the current brief before creating the website';end if;
 if nullif(trim(site_name),'') is null or length(site_name)>160 or (homepage<>'' and homepage!~'^https://[a-zA-Z0-9.-]+(/[^?#[:space:]]*)?$') or accent!~'^#[0-9a-fA-F]{6}$' or typeface not in ('System sans','Georgia') or length(sector)>80 then raise exception 'Check the website identity and branding';end if;
 if jsonb_typeof(sections) is distinct from 'array' or jsonb_array_length(sections) not between 1 and 16 or exists(select from jsonb_array_elements(sections) s where jsonb_typeof(s)<>'string' or length(trim(s#>>'{}')) not between 1 and 80) then raise exception 'Choose 1–16 named sections';end if;
 site:=gen_random_uuid();
 perform public.studio_register_website(site,jsonb_build_object('name',trim(site_name),'domain',homepage,'category','Customer','industry',sector,'design',jsonb_build_object('sections',sections,'accent',accent,'typeface',typeface)),p.customer_id);
 update public.client_projects set website_id=site where id=p.id;
 return site;
end$$;
revoke all on function public.build_approve(uuid,integer),public.build_register(uuid,integer,text,text,text,jsonb,text,text) from public,anon;
grant execute on function public.build_approve(uuid,integer),public.build_register(uuid,integer,text,text,text,jsonb,text,text) to authenticated;
-- Each accepted scope line can create one internal work item, even across retries.
create function public.build_scope_tasks(project uuid,approved_revision integer) returns integer
language plpgsql security invoker set search_path='' as $$
declare snapshot jsonb; inserted integer;
begin
 if not public.studio_is_admin() then raise insufficient_privilege;end if;
 select package->'acceptedScope' into strict snapshot from public.build_briefs where project_id=project and revision=approved_revision;
 if jsonb_typeof(snapshot) is distinct from 'object' then raise exception 'The approved package has no accepted scope';end if;
 insert into public.ops_tasks(project_id,title,source,source_key)
 select project,left(line->>'name',200),'Accepted scope',(snapshot->>'version')||'/'||position
 from jsonb_array_elements(snapshot->'items') with ordinality as x(line,position)
 on conflict(project_id,source,source_key) do nothing;
 get diagnostics inserted=row_count;return inserted;
end$$;
revoke all on function public.build_scope_tasks(uuid,integer) from public,anon;
grant execute on function public.build_scope_tasks(uuid,integer) to authenticated;
commit;
