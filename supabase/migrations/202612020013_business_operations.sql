begin;
alter table public.client_projects add column source_lead uuid unique references public.crm_leads;
create function public.ops_convert(lead uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare l public.crm_leads; result uuid;
begin
 if not public.studio_is_admin() then raise insufficient_privilege;end if;
 select * into strict l from public.crm_leads where id=lead for update;
 select id into result from public.client_projects where source_lead=lead;
 if result is null then insert into public.client_projects(customer_id,title,source_lead) values(l.customer_id,l.title,l.id) returning id into result;end if;
 return result;
end$$;

create table public.ops_quotes(
 id uuid primary key default gen_random_uuid(),project_id uuid not null references public.client_projects,
 version integer not null, state text not null check(state in ('Draft','Shared','Accepted','Declined','Superseded')),
 scope text not null check(length(trim(scope)) between 1 and 8000), terms text not null check(length(terms)<=8000),
 items jsonb not null,discount_cents bigint not null check(discount_cents>=0),once_cents bigint not null,monthly_cents bigint not null,
 valid_until date not null,created_at timestamptz not null default now(),decided_at timestamptz,decided_by uuid references auth.users,
 unique(project_id,version)
);
alter table public.ops_quotes enable row level security;
revoke all on public.ops_quotes from public,anon,authenticated;
grant select on public.ops_quotes to authenticated;
create policy quote_read on public.ops_quotes for select to authenticated using(public.studio_is_admin() or (state<>'Draft' and public.client_allowed(project_id)));
create function public.ops_quote_draft(project uuid,prior integer,scope_text text,terms_text text,lines jsonb,discount bigint,expiry date) returns uuid language plpgsql security definer set search_path='' as $$
declare latest integer; item jsonb; amount bigint; upfront bigint:=0; recurring bigint:=0; receipt uuid;
begin
 if not public.studio_is_admin() then raise insufficient_privilege;end if;
 perform id from public.client_projects where id=project for update;
 select coalesce(max(version),0) into latest from public.ops_quotes where project_id=project;
 if latest is distinct from prior then raise exception 'A newer revision exists. Refresh quotations.';end if;
 if jsonb_typeof(lines) is distinct from 'array' or jsonb_array_length(lines) not between 1 and 80 or octet_length(lines::text)>32000 then raise exception 'Enter between 1 and 80 quote items';end if;
 for item in select * from jsonb_array_elements(lines) loop
 if coalesce(length(trim(item->>'name')),0) not between 1 and 160 or coalesce(item->>'cycle','') not in ('Once','Monthly') or coalesce(item->>'cents','') !~ '^[0-9]{1,9}$' or coalesce(item->>'qty','') !~ '^[1-9][0-9]{0,2}$' then raise exception 'Invalid quote item';end if;
 amount:=(item->>'qty')::bigint*(item->>'cents')::bigint;
 if item->>'cycle'='Once' then upfront:=upfront+amount;else recurring:=recurring+amount;end if;
 end loop;
 if discount>upfront then raise exception 'Discount exceeds one-off subtotal';end if;
 insert into public.ops_quotes(project_id,version,state,scope,terms,items,discount_cents,once_cents,monthly_cents,valid_until) values(project,latest+1,'Draft',scope_text,terms_text,lines,discount,upfront-discount,recurring,expiry) returning id into receipt;
 return receipt;
end$$;
create function public.ops_quote_action(quote uuid,decision text) returns text language plpgsql security definer set search_path='' as $$
declare q public.ops_quotes;
begin
 select * into strict q from public.ops_quotes where id=quote;
 if not public.client_allowed(q.project_id) then raise insufficient_privilege;end if;
 perform id from public.client_projects where id=q.project_id for update;
 select * into strict q from public.ops_quotes where id=quote for update;
 if decision='Shared' then
 if not public.studio_is_admin() then raise insufficient_privilege;end if;
 if q.state='Shared' then return q.state;end if;
 if q.state<>'Draft' or exists(select from public.ops_quotes where project_id=q.project_id and version>q.version) or q.valid_until<current_date then raise exception 'Only the latest unexpired draft can be shared';end if;
 update public.ops_quotes set state='Superseded' where project_id=q.project_id and state='Shared';
 update public.ops_quotes set state=decision where id=quote;
 perform public.client_post(q.project_id,'Update','Quotation v'||q.version||' ready','Review it under Quotations.');
 elsif decision in ('Accepted','Declined') then
 if public.studio_is_admin() then raise insufficient_privilege;end if;
 if q.state=decision then return decision;end if;
 if q.state<>'Shared' or q.valid_until<current_date then raise exception 'Quotation closed or expired';end if;
 update public.ops_quotes set state=decision,decided_by=auth.uid(),decided_at=now() where id=quote;
 else raise exception 'Unsupported decision';end if;
 return decision;
end$$;
revoke all on function public.ops_convert(uuid),public.ops_quote_draft(uuid,integer,text,text,jsonb,bigint,date),public.ops_quote_action(uuid,text) from public,anon;
grant execute on function public.ops_convert(uuid),public.ops_quote_draft(uuid,integer,text,text,jsonb,bigint,date),public.ops_quote_action(uuid,text) to authenticated;
create table public.ops_tasks(
 id uuid primary key default gen_random_uuid(), project_id uuid not null references public.client_projects,
 title text not null check(length(trim(title)) between 1 and 200), source text not null default 'Manual',
 source_key text not null default gen_random_uuid()::text, due_on date,done boolean not null default false,
 unique(project_id,source,source_key)
);
alter table public.ops_tasks enable row level security;
revoke all on public.ops_tasks from public,anon,authenticated;
grant select,insert,update(done,due_on,title) on public.ops_tasks to authenticated;
create policy ops_staff on public.ops_tasks for all to authenticated using(public.studio_is_admin()) with check(public.studio_is_admin());
create table public.ops_settings(id boolean primary key check(id),support_to_task boolean not null default false);
insert into public.ops_settings values(true,false);
alter table public.ops_settings enable row level security;
revoke all on public.ops_settings from public,anon,authenticated;
grant select,update(support_to_task) on public.ops_settings to authenticated;
create policy ops_settings_staff on public.ops_settings for all to authenticated using(public.studio_is_admin()) with check(public.studio_is_admin());
create function public.ops_support_task() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.kind='Support' and (select support_to_task from public.ops_settings where id) then
 insert into public.ops_tasks(project_id,title,source,source_key) values(new.project_id,new.title,'Support',new.id::text) on conflict do nothing;
 elsif new.kind='Resolution' then update public.ops_tasks set done=true where project_id=new.project_id and source='Support' and source_key=new.parent_id::text;end if;
 return new;
end$$;
create trigger ops_support after insert on public.client_entries for each row execute function public.ops_support_task();
revoke all on function public.ops_support_task() from public,anon,authenticated;
create function public.ops_prepare_launch(project uuid) returns void language plpgsql security invoker set search_path='' as $$
begin
 if not public.studio_is_admin() then raise insufficient_privilege;end if;
 insert into public.ops_tasks(project_id,title,source,source_key)
 select project,name,'Launch',name from unnest(array['Desktop and mobile','Keyboard and accessibility','Performance','SEO metadata','Enquiry delivery','Broken links','Business details','Security review','Domain and hosting','Recoverable backup','Customer approval']) as name on conflict do nothing;
end$$;
revoke all on function public.ops_prepare_launch(uuid) from public,anon;
grant execute on function public.ops_prepare_launch(uuid) to authenticated;
create table public.ops_handover(project_id uuid primary key references public.client_projects,live_url text not null check(live_url ~ '^https://'),launched date not null,evidence text not null check(length(trim(evidence)) between 1 and 1000), guide text not null check(length(trim(guide)) between 1 and 6000),shared_at timestamptz not null default now());
alter table public.ops_handover enable row level security;
revoke all on public.ops_handover from public,anon,authenticated;
grant select on public.ops_handover to authenticated;
create policy handover_read on public.ops_handover for select to authenticated using(public.client_allowed(project_id));
create function public.ops_handover_share(project uuid,url text,launch_date date,observation text,instructions text) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.studio_is_admin() then raise insufficient_privilege;end if;
 perform id from public.client_projects where id=project for update;
 perform id from public.ops_tasks where project_id=project and source='Launch' for update;
 if (select count(*) from public.ops_tasks where project_id=project and source='Launch' and done)<11 or exists(select from public.ops_tasks where project_id=project and source='Launch' and not done) then raise exception 'Complete the launch checklist first';end if;
 if launch_date>current_date then raise exception 'Use the actual launch date';end if;
 insert into public.ops_handover values(project,url,launch_date,observation,instructions,now());
 perform public.client_post(project,'Update','Website handover ready','Open Delivery for the live address, verification record and operating guide.');
end$$;
revoke all on function public.ops_handover_share(uuid,text,date,text,text) from public,anon;
grant execute on function public.ops_handover_share(uuid,text,date,text,text) to authenticated;
commit;
