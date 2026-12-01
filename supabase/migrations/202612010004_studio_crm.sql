begin;

create table public.crm_customers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 160),
  email text unique check (email=lower(trim(email)) and length(email)<=320 and email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'),
  business text not null default '' check (length(business)<=200),
  phone text not null default '' check (length(phone)<=80),
  website text not null default '' check (length(website)<=1000),
  archived boolean not null default false,
  account_id uuid unique references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.crm_stages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 80),
  phase text not null default 'lead' check (phase in ('lead','client','closed')),
  position integer not null default 100 check (position between 0 and 10000),
  archived boolean not null default false,
  intake boolean not null default false check (not intake or (not archived and phase='lead'))
);
create unique index crm_stage_names on public.crm_stages(lower(trim(name)));
create unique index crm_intake_stage on public.crm_stages(intake) where intake;
insert into public.crm_stages(name,phase,position,intake) values
  ('New lead','lead',10,true),('Contacted','lead',20,false),('Discovery','lead',30,false),
  ('Decision pending','lead',40,false),('Paying client','client',50,false),('Closed','closed',60,false);

create table public.crm_leads (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.crm_customers(id),
  stage_id uuid not null references public.crm_stages(id),
  enquiry_id uuid unique references public.studio_enquiries(id) on delete set null,
  title text not null check (length(trim(title)) between 1 and 160),
  created_at timestamptz not null default now()
);
create index crm_leads_customer on public.crm_leads(customer_id,created_at desc);
create index crm_leads_stage on public.crm_leads(stage_id,created_at desc);

create table public.crm_reminders (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.crm_customers(id),
  enquiry_id uuid unique references public.studio_enquiries(id) on delete set null,
  title text not null check (length(trim(title)) between 1 and 160),
  due_on date not null,
  done boolean not null default false,
  created_at timestamptz not null default now()
);
create index crm_pending_reminders on public.crm_reminders(due_on,id) where not done;
create index crm_reminders_customer on public.crm_reminders(customer_id,due_on);

create table public.crm_activity (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.crm_customers(id),
  kind text not null check (kind in ('Profile','Lead','Enquiry','Note','Communication','Reminder','Account','Notification')),
  title text not null check (length(trim(title)) between 1 and 200),
  detail text not null default '' check (length(detail)<=10000),
  created_at timestamptz not null default clock_timestamp(),
  actor_id uuid default auth.uid() references auth.users(id) on delete set null
);
create index crm_activity_customer on public.crm_activity(customer_id,created_at desc,id);
create index crm_activity_recent on public.crm_activity(created_at desc,id);

create table public.crm_notifications (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.crm_customers(id),
  recipient_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 120),
  body text not null check (length(trim(body)) between 1 and 1600),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index crm_notice_recipient on public.crm_notifications(recipient_id,created_at desc,id);

alter table public.crm_customers enable row level security;
alter table public.crm_stages enable row level security;
alter table public.crm_leads enable row level security;
alter table public.crm_reminders enable row level security;
alter table public.crm_activity enable row level security;
alter table public.crm_notifications enable row level security;

revoke all on public.crm_customers,public.crm_stages,public.crm_leads,public.crm_reminders,public.crm_activity,public.crm_notifications from public,anon,authenticated;
grant select on public.crm_customers,public.crm_stages,public.crm_leads,public.crm_reminders,public.crm_activity to authenticated;
grant insert(name,email,business,phone,website),update(name,email,business,phone,website,archived) on public.crm_customers to authenticated;
grant insert(name,phase,position),update(name,phase,position,archived) on public.crm_stages to authenticated;
grant insert(customer_id,stage_id,title),update(stage_id,title) on public.crm_leads to authenticated;
grant insert(customer_id,title,due_on),update(title,due_on,done) on public.crm_reminders to authenticated;
grant insert(customer_id,kind,title,detail) on public.crm_activity to authenticated;

create policy crm_customer_admin on public.crm_customers for all to authenticated
  using ((select public.studio_is_admin())) with check ((select public.studio_is_admin()));
create policy crm_stage_admin on public.crm_stages for all to authenticated
  using ((select public.studio_is_admin())) with check ((select public.studio_is_admin()));
create policy crm_lead_admin on public.crm_leads for all to authenticated
  using ((select public.studio_is_admin())) with check ((select public.studio_is_admin()));
create policy crm_reminder_admin on public.crm_reminders for all to authenticated
  using ((select public.studio_is_admin())) with check ((select public.studio_is_admin()));
create policy crm_activity_admin_read on public.crm_activity for select to authenticated using ((select public.studio_is_admin()));
create policy crm_activity_admin_add on public.crm_activity for insert to authenticated
  with check ((select public.studio_is_admin()) and kind in ('Note','Communication'));

create function public.crm_update_profile() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.email is distinct from old.email then new.account_id := null; end if;
  new.updated_at := clock_timestamp();
  return new;
end $$;
create trigger crm_customer_updating before update on public.crm_customers
  for each row when (old is distinct from new) execute function public.crm_update_profile();

create function public.crm_check_lead_stage() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_op='UPDATE' and new.stage_id=old.stage_id then return new; end if;
  perform 1 from public.crm_stages where id=new.stage_id and not archived for share;
  if not found then raise exception 'Choose an active pipeline status' using errcode='22023'; end if;
  return new;
end $$;
create trigger crm_lead_stage_check before insert or update of stage_id on public.crm_leads
  for each row execute function public.crm_check_lead_stage();

create function public.crm_audit() returns trigger
language plpgsql security definer set search_path='' as $$
declare customer uuid; event_kind text; event_title text; event_detail text := '';
begin
  if tg_table_name='crm_customers' then
    customer := new.id;
    event_kind := 'Profile';
    if tg_op='INSERT' then event_title := 'Customer profile created';
    elsif new.account_id is distinct from old.account_id then
      event_kind := 'Account';
      event_title := case when new.account_id is null then 'Account unlinked' else 'Verified account linked' end;
    elsif new.archived is distinct from old.archived then
      event_title := case when new.archived then 'Customer archived' else 'Customer restored' end;
    else event_title := 'Contact information updated';
    end if;
  elsif tg_table_name='crm_leads' then
    customer := new.customer_id;
    event_kind := 'Lead';
    if tg_op='INSERT' then event_title := case when new.enquiry_id is null then 'Lead created' else 'Website enquiry added to pipeline' end;
    elsif new.stage_id is distinct from old.stage_id then
      event_title := 'Pipeline status changed';
      select name into event_detail from public.crm_stages where id=new.stage_id;
    elsif new.title is distinct from old.title then event_title := 'Lead title updated';
    else return new;
    end if;
  else
    customer := new.customer_id;
    event_kind := 'Reminder';
    if tg_op='INSERT' then event_title := 'Follow-up scheduled';
    elsif new.done is distinct from old.done then
      event_title := case when new.done then 'Follow-up completed' else 'Follow-up reopened' end;
    else event_title := 'Follow-up updated';
    end if;
    event_detail := new.title || ' · ' || new.due_on;
  end if;
  insert into public.crm_activity(customer_id,kind,title,detail) values(customer,event_kind,event_title,coalesce(event_detail,''));
  return new;
end $$;
create trigger crm_customer_created after insert on public.crm_customers for each row execute function public.crm_audit();
create trigger crm_customer_changed after update on public.crm_customers
  for each row when (old is distinct from new) execute function public.crm_audit();
create trigger crm_lead_changed after insert or update on public.crm_leads for each row execute function public.crm_audit();
create trigger crm_reminder_created after insert on public.crm_reminders for each row execute function public.crm_audit();
create trigger crm_reminder_changed after update on public.crm_reminders
  for each row when (old is distinct from new) execute function public.crm_audit();

create function public.crm_capture_enquiry(enquiry public.studio_enquiries) returns void
language plpgsql security definer set search_path='' as $$
declare customer uuid; initial_stage uuid; normalized text := lower(trim(enquiry.contact)); pipeline_name text;
begin
  if exists(select from public.crm_leads where enquiry_id=enquiry.id) then return; end if;
  if normalized !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then normalized := null; end if;
  insert into public.crm_customers(name,email,business,website,created_at)
    values(left(coalesce(nullif(trim(enquiry.project->>'name'),''),nullif(trim(enquiry.contact),''),'Website contact'),160),normalized,
      left(coalesce(enquiry.project->>'business',''),200),left(coalesce(enquiry.project->>'website',''),1000),enquiry.created_at)
    on conflict(email) do nothing returning id into customer;
  if customer is null then
    select id into customer from public.crm_customers where email=normalized;
  end if;
  select id into strict initial_stage from public.crm_stages where intake;
  pipeline_name := case enquiry.status when 'In progress' then 'Discovery' when 'Contacted' then 'Contacted'
    when 'Call proposed' then 'Discovery' when 'Call booked' then 'Discovery'
    when 'Quoted' then 'Decision pending' when 'Closed' then 'Closed' end;
  if pipeline_name is not null then
    initial_stage := coalesce((select id from public.crm_stages where name=pipeline_name and not archived),initial_stage);
  end if;
  insert into public.crm_leads(customer_id,stage_id,enquiry_id,title,created_at)
    values(customer,initial_stage,enquiry.id,
      case when enquiry.project->>'kind'='call' then 'Discovery call request' else 'Website project enquiry' end,enquiry.created_at)
    on conflict(enquiry_id) do nothing;
  if enquiry.follow_up_on is not null then
    insert into public.crm_reminders(customer_id,enquiry_id,title,due_on) values(customer,enquiry.id,'Website enquiry follow-up',enquiry.follow_up_on)
      on conflict(enquiry_id) do nothing;
  end if;
  if enquiry.last_contacted_at is not null then
    insert into public.crm_activity(customer_id,kind,title,created_at)
      values(customer,'Communication','Contact recorded in Project requests',enquiry.last_contacted_at);
  end if;
end $$;

create function public.crm_enquiry_changed() returns trigger
language plpgsql security definer set search_path='' as $$
declare customer uuid;
begin
  if tg_op='INSERT' then perform public.crm_capture_enquiry(new); return new; end if;
  select customer_id into customer from public.crm_leads where enquiry_id=new.id;
  if customer is null then return new; end if;
  if new.status is distinct from old.status then
    insert into public.crm_activity(customer_id,kind,title,detail) values(customer,'Enquiry','Enquiry status changed',new.status);
  end if;
  if new.internal_note is distinct from old.internal_note then
    insert into public.crm_activity(customer_id,kind,title) values(customer,'Enquiry','Private Project requests note updated');
  end if;
  if new.confirmed_call is distinct from old.confirmed_call then
    insert into public.crm_activity(customer_id,kind,title,detail)
      values(customer,'Enquiry','Confirmed call time updated',coalesce(new.confirmed_call,''));
  end if;
  if new.last_contacted_at is distinct from old.last_contacted_at and new.last_contacted_at is not null then
    insert into public.crm_activity(customer_id,kind,title,created_at)
      values(customer,'Communication','Contact recorded in Project requests',new.last_contacted_at);
  end if;
  if new.follow_up_on is distinct from old.follow_up_on then
    if new.follow_up_on is not null then
      insert into public.crm_reminders(customer_id,enquiry_id,title,due_on)
        values(customer,new.id,'Website enquiry follow-up',new.follow_up_on)
        on conflict(enquiry_id) do update set due_on=excluded.due_on,done=false;
    else update public.crm_reminders set done=true where enquiry_id=new.id and not done;
    end if;
  end if;
  return new;
end $$;
-- Keep submissions and inbox edits consistent while backfilling and enabling the trigger.
lock table public.studio_enquiries in share row exclusive mode;
do $$
declare enquiry public.studio_enquiries;
begin
  for enquiry in select * from public.studio_enquiries order by created_at,id loop
    perform public.crm_capture_enquiry(enquiry);
  end loop;
end $$;
create trigger crm_sales_synced after insert or update of status,last_contacted_at,follow_up_on,internal_note,confirmed_call on public.studio_enquiries
  for each row execute function public.crm_enquiry_changed();

-- The trigger functions and ingestion routine are internal entry points.
revoke all on function public.crm_update_profile(),public.crm_check_lead_stage(),public.crm_audit(),public.crm_capture_enquiry(public.studio_enquiries),public.crm_enquiry_changed() from public,anon,authenticated;

create function public.crm_link_account(customer uuid, link boolean) returns uuid
language plpgsql security definer set search_path='' as $$
declare address text; account uuid;
begin
  if not public.studio_is_admin() then raise exception 'Administrator access required' using errcode='42501'; end if;
  select email into address from public.crm_customers where id=customer for update;
  if not found then raise exception 'Customer no longer exists' using errcode='22023'; end if;
  if link then
    begin
      select u.id into strict account from auth.users u
        where lower(trim(u.email))=address and u.email_confirmed_at is not null and u.deleted_at is null;
    exception
      when no_data_found then raise exception 'No verified account matches this email' using errcode='22023';
      when too_many_rows then raise exception 'More than one verified account matches this email' using errcode='22023';
    end;
  end if;
  update public.crm_customers set account_id=account where id=customer;
  return account;
end $$;

create function public.crm_send_notice(customer uuid, subject text, message text) returns uuid
language plpgsql security definer set search_path='' as $$
declare account uuid; receipt uuid;
begin
  if not public.studio_is_admin() then raise exception 'Administrator access required' using errcode='42501'; end if;
  select c.account_id into account from public.crm_customers c join auth.users u on u.id=c.account_id
    where c.id=customer and not c.archived and lower(trim(u.email))=c.email and u.email_confirmed_at is not null and u.deleted_at is null
    for update of c;
  if account is null then raise exception 'Link a verified account before sending an update' using errcode='22023'; end if;
  insert into public.crm_notifications(customer_id,recipient_id,title,body)
    values(customer,account,trim(subject),trim(message)) returning id into receipt;
  insert into public.crm_activity(customer_id,kind,title,detail) values(customer,'Notification',trim(subject),trim(message));
  return receipt;
end $$;

create function public.crm_owns_notice(customer uuid, recipient uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select recipient=(select auth.uid()) and exists(
    select from public.crm_customers c join auth.users u on u.id=c.account_id
    where c.id=customer and c.account_id=recipient and lower(trim(u.email))=c.email
      and u.email_confirmed_at is not null and u.deleted_at is null
  )
$$;
revoke all on function public.crm_owns_notice(uuid,uuid) from public,anon,authenticated;

create function public.crm_my_notices(page_offset integer default 0)
returns table(id uuid,title text,body text,created_at timestamptz,read_at timestamptz)
language sql stable security definer set search_path='' as $$
  select n.id,n.title,n.body,n.created_at,n.read_at from public.crm_notifications n
    where n.recipient_id=(select auth.uid()) and public.crm_owns_notice(n.customer_id,n.recipient_id)
    order by n.created_at desc,n.id limit 26 offset greatest(0,coalesce(page_offset,0))
$$;
create function public.crm_mark_notice(notice uuid) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  update public.crm_notifications n set read_at=coalesce(n.read_at,now())
    where n.id=notice and n.recipient_id=(select auth.uid()) and public.crm_owns_notice(n.customer_id,n.recipient_id);
  return found;
end $$;
revoke all on function public.crm_link_account(uuid,boolean),public.crm_send_notice(uuid,text,text),public.crm_my_notices(integer),public.crm_mark_notice(uuid) from public,anon;
grant execute on function public.crm_link_account(uuid,boolean),public.crm_send_notice(uuid,text,text),public.crm_my_notices(integer),public.crm_mark_notice(uuid) to authenticated;

create function public.crm_overview() returns jsonb
language plpgsql stable security invoker set search_path='' as $$
begin
  if not public.studio_is_admin() then raise exception 'Administrator access required' using errcode='42501'; end if;
  return jsonb_build_object(
    'customers',(select count(*) from public.crm_customers where not archived),
    'leads',(select count(*) from public.crm_leads l join public.crm_stages s on s.id=l.stage_id join public.crm_customers c on c.id=l.customer_id where s.phase='lead' and not c.archived),
    'clients',(select count(distinct l.customer_id) from public.crm_leads l join public.crm_stages s on s.id=l.stage_id join public.crm_customers c on c.id=l.customer_id where s.phase='client' and not c.archived),
    'due',(select count(*) from public.crm_reminders r join public.crm_customers c on c.id=r.customer_id where not c.archived and not r.done and r.due_on<=(now() at time zone 'Australia/Sydney')::date)
  );
end $$;
revoke all on function public.crm_overview() from public,anon;
grant execute on function public.crm_overview() to authenticated;

create function public.crm_find_customers(term text, include_archived boolean, sort_by text, page_offset integer)
returns setof public.crm_customers
language sql stable security invoker set search_path='' as $$
  select c.* from public.crm_customers c
  where (include_archived or not c.archived)
    and (nullif(trim(term),'') is null or strpos(lower(concat_ws(' ',c.name,c.email,c.business,c.phone)),lower(left(trim(term),160)))>0)
  order by case when sort_by='name' then lower(c.name) end, c.created_at desc,c.id
  limit 26 offset greatest(0,coalesce(page_offset,0))
$$;
revoke all on function public.crm_find_customers(text,boolean,text,integer) from public,anon;
grant execute on function public.crm_find_customers(text,boolean,text,integer) to authenticated;

create function public.crm_export_customer(customer uuid) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare profile public.crm_customers;
begin
  if not public.studio_is_admin() then raise exception 'Administrator access required' using errcode='42501'; end if;
  select * into strict profile from public.crm_customers where id=customer;
  return jsonb_build_object(
    'customer',to_jsonb(profile),
    'leads',coalesce((select jsonb_agg(to_jsonb(l)||jsonb_build_object('stage',s.name) order by l.created_at,l.id)
      from public.crm_leads l join public.crm_stages s on s.id=l.stage_id where l.customer_id=customer),'[]'::jsonb),
    'project_requests',coalesce((select jsonb_agg(to_jsonb(e) order by e.created_at,e.id)
      from public.studio_enquiries e join public.crm_leads l on e.id=l.enquiry_id where l.customer_id=customer),'[]'::jsonb),
    'reminders',coalesce((select jsonb_agg(to_jsonb(r) order by r.due_on,r.id) from public.crm_reminders r where r.customer_id=customer),'[]'::jsonb),
    'activity',coalesce((select jsonb_agg(to_jsonb(a) order by a.created_at,a.id) from public.crm_activity a where a.customer_id=customer),'[]'::jsonb)
  );
end $$;
revoke all on function public.crm_export_customer(uuid) from public,anon;
grant execute on function public.crm_export_customer(uuid) to authenticated;

notify pgrst, 'reload schema';
commit;
