begin;
alter table public.ops_quotes add column proposal jsonb not null default '{}',
 add column audit_snapshot jsonb,add column revision_request text,
 add column revision_requested_at timestamptz, add column revision_requested_by uuid references auth.users;
-- Keep the same quote ID, price calculation, RLS, sharing and acceptance path.
create function public.agency_proposal_draft(project uuid,prior integer,scope_text text,terms_text text,lines jsonb,
 discount bigint,expiry date,sections jsonb,audit uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare p public.client_projects;r public.intelligence_reports; snapshot jsonb; receipt uuid;
begin
 if not public.studio_is_admin() then raise insufficient_privilege;end if;
 if jsonb_typeof(sections) is distinct from 'object' or octet_length(sections::text)>32000
 or sections-array['Introduction','Objectives','Manual observations','Recommended solution','Pages and features','Design direction','Deliverables','Payment milestones','Maintenance options']<>'{}'::jsonb
 or exists(select from jsonb_each(sections) x where jsonb_typeof(x.value)<>'string' or length(x.value#>>'{}')>3500)
 then raise exception 'Review proposal sections and their length';end if;
 select * into strict p from public.client_projects where id=project for update;
 if audit is not null then
  select a.* into strict r from public.intelligence_reports a join public.studio_website_customers c on c.site_id=a.site_id and c.customer_id=a.customer_id
   where a.id=audit and a.site_id=p.website_id and a.customer_id=p.customer_id and a.shared for share of a,c;
  select jsonb_build_object('reportId',r.id,'url',r.document->>'url','savedAt',r.created_at,'device',r.document->>'device','findings',
   coalesce(jsonb_agg(jsonb_build_object('title',left(x->>'title',200),'evidence',left(x->>'evidence',600))),'[]'::jsonb)) into snapshot
   from (select x from jsonb_array_elements(coalesce(nullif(r.document#>'{page,checks}','null'),'[]')||coalesce(nullif(r.document#>'{lab,checks}','null'),'[]')) x
   where x->>'state'='Review' limit 8) as observed;
 end if;
 receipt:=public.ops_quote_draft(project,prior,scope_text,terms_text,lines,discount,expiry);
 update public.ops_quotes set proposal=sections,audit_snapshot=snapshot where id=receipt;
 return receipt;
end$$;
create function public.agency_request_revision(quotation uuid,reason text) returns void language plpgsql security definer set search_path='' as $$
declare q public.ops_quotes;
begin
 if public.studio_is_admin() then raise insufficient_privilege;end if;
 select * into strict q from public.ops_quotes where id=quotation and public.client_allowed(project_id) for update;
 if q.state<>'Shared' or q.valid_until<current_date then raise exception 'Proposal is closed or expired';end if;
 if q.revision_request=trim(reason) then return;end if;
 if q.revision_request is not null then raise exception 'Revision request already recorded';end if;
 if coalesce(length(trim(reason)),0) not between 1 and 2000 then raise exception 'Describe the changes in 1–2000 characters';end if;
 update public.ops_quotes set revision_request=trim(reason),revision_requested_by=auth.uid(),revision_requested_at=now() where id=q.id;
 insert into public.ops_tasks(project_id,title,source,source_key) values(q.project_id,'Review requested changes to quotation v'||q.version,'Proposal revision',q.id::text)
 on conflict(project_id,source,source_key) do nothing;
end$$;
-- The customer must review a new version after requesting changes.
create function public.agency_proposal_decision() returns trigger language plpgsql set search_path='' as $$
begin
 if new.state='Accepted' and old.revision_request is not null then raise exception 'Review the revised proposal before accepting';end if;
 return new;
end$$;
create trigger agency_review_decision before update of state on public.ops_quotes for each row execute function public.agency_proposal_decision();
revoke all on function public.agency_proposal_draft(uuid,integer,text,text,jsonb,bigint,date,jsonb,uuid),public.agency_request_revision(uuid,text),public.agency_proposal_decision() from public,anon,authenticated;
grant execute on function public.agency_proposal_draft(uuid,integer,text,text,jsonb,bigint,date,jsonb,uuid),public.agency_request_revision(uuid,text) to authenticated;
notify pgrst,'reload schema';
commit;
