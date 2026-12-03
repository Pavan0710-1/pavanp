begin;
create table public.agency_assessments (
 lead_id uuid primary key references public.crm_leads,
 revision integer not null default 1,
 industry text not null check(length(industry)<=120),
 qualification text not null check(qualification in ('To review','Qualified','On hold','Unsuitable')),
 source text not null check(length(source)<=160),outreach text not null check(outreach in ('Not contacted','Draft prepared','Contacted','Replied','No further contact')),
 value_cents bigint check(value_cents between 0 and 99999999999),
 lost_reason text not null check(length(lost_reason)<=1000),tags text not null check(length(tags)<=400),
 observations text not null check(length(observations)<=3500),solution text not null check(length(solution)<=3500),
 updated_by uuid not null references auth.users,updated_at timestamptz not null default now()
);
alter table public.agency_assessments enable row level security;
revoke all on public.agency_assessments from public,anon,authenticated;
grant select on public.agency_assessments to authenticated;
create policy assessments_staff on public.agency_assessments for select to authenticated using((select public.studio_is_admin()));

create function public.agency_assess(lead uuid,expected integer,fields jsonb) returns integer
language plpgsql security definer set search_path='' as $$
declare prior public.agency_assessments; nextrow public.agency_assessments; customer uuid;
begin
 if not public.studio_is_admin() then raise insufficient_privilege;end if;
 if jsonb_typeof(fields) is distinct from 'object' or octet_length(fields::text)>32000 or
 fields-array['industry','qualification','source','outreach','value_cents','lost_reason','tags','observations','solution']<>'{}'::jsonb
 then raise exception 'Review assessment fields';end if;
 select l.customer_id into strict customer from public.crm_leads l join public.crm_customers c on c.id=l.customer_id and not c.archived where l.id=lead for update of l;
 select * into prior from public.agency_assessments where lead_id=lead;
 nextrow:=jsonb_populate_record(null::public.agency_assessments,fields);
 nextrow.lead_id:=lead;nextrow.updated_by:=auth.uid();nextrow.updated_at:=now();nextrow.revision:=expected+1;
 if prior.revision=nextrow.revision and (to_jsonb(nextrow)-'updated_at')=(to_jsonb(prior)-'updated_at') then return prior.revision;end if;
 if coalesce(prior.revision,0) is distinct from expected then raise exception 'Assessment changed. Reload and compare your edits.' using errcode='40001';end if;
 insert into public.agency_assessments select nextrow.* on conflict(lead_id) do update set
 revision=excluded.revision,industry=excluded.industry,qualification=excluded.qualification,source=excluded.source,outreach=excluded.outreach,
 value_cents=excluded.value_cents,lost_reason=excluded.lost_reason,tags=excluded.tags,observations=excluded.observations,solution=excluded.solution,
 updated_by=excluded.updated_by,updated_at=excluded.updated_at;
 insert into public.crm_activity(customer_id,kind,title) values(customer,'Note','Opportunity assessment saved · v'||nextrow.revision);
 return nextrow.revision;
end$$;
revoke all on function public.agency_assess(uuid,integer,jsonb) from public,anon,authenticated;
grant execute on function public.agency_assess(uuid,integer,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
