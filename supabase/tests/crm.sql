-- Run against an isolated database after migrations 001–003, before applying CRM.
insert into public.studio_enquiries(id,contact,brief,status,follow_up_on,internal_note,last_contacted_at)
values ('00000000-0000-0000-0000-000000004001',' Existing@Example.test ','Prior brief','Contacted',current_date,'Prior private note',now());
\ir ../migrations/202612010004_studio_crm.sql

begin;
insert into auth.users(id,email,email_confirmed_at) values
  ('00000000-0000-0000-0000-000000004010','owner@example.test',now()),
  ('00000000-0000-0000-0000-000000004011','existing@example.test',now()),
  ('00000000-0000-0000-0000-000000004012','other@example.test',now()),
  ('00000000-0000-0000-0000-000000004013','unconfirmed@example.test',null);
insert into public.studio_admins values ('00000000-0000-0000-0000-000000004010');

set local role anon;
select public.studio_submit_project('00000000-0000-0000-0000-000000004002','existing@example.test','New brief',
  '{"kind":"quote","name":"Intake name","message":"New brief"}');
select public.studio_submit_project('00000000-0000-0000-0000-000000004002','existing@example.test','New brief',
  '{"kind":"quote","name":"Intake name","message":"New brief"}');
do $$ begin
  begin perform count(*) from public.crm_customers; raise exception 'Anonymous contact read permitted';
  exception when insufficient_privilege then null; end;
  begin perform public.crm_overview(); raise exception 'Anonymous dashboard permitted';
  exception when insufficient_privilege then null; end;
  begin perform public.crm_my_notices(); raise exception 'Anonymous notice read permitted';
  exception when insufficient_privilege then null; end;
end $$;

reset role;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000004010';
do $$
declare customer uuid; other uuid; phase_id uuid; reminder uuid; lead uuid; denied_customer uuid; receipt uuid;
begin
  if not public.studio_is_admin() then raise exception 'Existing admin lost access'; end if;
  select id into strict customer from public.crm_customers where email='existing@example.test';
  if (select count(*) from public.crm_leads where customer_id=customer)<>2 then raise exception 'Backfill, merge or retry failed'; end if;
  if not exists(select from public.crm_leads l join public.crm_stages s on s.id=l.stage_id where l.enquiry_id='00000000-0000-0000-0000-000000004001' and s.name='Contacted') then
    raise exception 'Prior enquiry status lost';
  end if;
  if (select count(*) from public.crm_activity where customer_id=customer and kind='Communication')<>1 then raise exception 'Prior contact history lost'; end if;
  if (public.crm_export_customer(customer)#>>'{project_requests,0,internal_note}') is distinct from 'Prior private note' then raise exception 'Prior private note lost'; end if;
  if (public.crm_overview()->>'leads')::integer<>2 then raise exception 'Incorrect lead counter'; end if;

  update public.crm_customers set name='Edited Customer',phone='555',business='Existing business' where id=customer;
  if (select count(*) from public.crm_find_customers('555',false,'name',0))<>1 then raise exception 'Search failed'; end if;
  insert into public.crm_customers(name,email) values('Other Customer','other@example.test') returning id into other;
  insert into public.crm_customers(name,email) values('Unverified Customer','unconfirmed@example.test') returning id into denied_customer;
  begin perform public.crm_link_account(denied_customer,true); raise exception 'Linked unverified email';
  exception when invalid_parameter_value then null; end;
  if public.crm_link_account(customer,true) is distinct from '00000000-0000-0000-0000-000000004011'::uuid then raise exception 'Verified link failed'; end if;
  perform public.crm_link_account(other,true);
  receipt := public.crm_send_notice(customer,'Next steps','Please confirm your availability.');
  perform set_config('test.crm_notice',receipt::text,true);
  perform public.crm_send_notice(other,'Another update','Visible to the second customer only.');

  insert into public.crm_stages(name,phase,position) values('Signed','client',55) returning id into phase_id;
  update public.crm_leads set stage_id=phase_id where enquiry_id='00000000-0000-0000-0000-000000004002' returning id into lead;
  if (public.crm_overview()->>'clients')::integer<>1 then raise exception 'Client counter did not update'; end if;
  update public.crm_stages set archived=true where id=phase_id;
  begin insert into public.crm_leads(customer_id,stage_id,title) values(other,phase_id,'Archived stage'); raise exception 'Archived status accepted';
  exception when invalid_parameter_value then null; end;
  if (select stage_id from public.crm_leads where id=lead)<>phase_id then raise exception 'Archived stage removed lead history'; end if;

  insert into public.crm_activity(customer_id,kind,title,detail) values(customer,'Note','Private note','Do not share'),(customer,'Communication','Email sent','Customer asked about scheduling');
  if not exists(select from public.crm_activity where customer_id=customer and kind='Note' and actor_id='00000000-0000-0000-0000-000000004010') then raise exception 'Note was not tracked'; end if;
  insert into public.crm_reminders(customer_id,title,due_on) values(customer,'Call back',current_date+1) returning id into reminder;
  update public.crm_reminders set due_on=current_date,done=true where id=reminder;
  update public.studio_enquiries set follow_up_on=current_date+7,last_contacted_at=clock_timestamp(),status='Quoted' where id='00000000-0000-0000-0000-000000004001';
  if not exists(select from public.crm_reminders where customer_id=customer and not done and due_on=current_date+7) then raise exception 'Enquiry reminder did not synchronize'; end if;
  update public.studio_enquiries set follow_up_on=null where id='00000000-0000-0000-0000-000000004001';
  if exists(select from public.crm_reminders where customer_id=customer and not done) then raise exception 'Linked follow-up did not complete'; end if;
  if not exists(select from public.crm_activity where customer_id=customer and kind='Enquiry' and detail='Quoted') then raise exception 'Enquiry status activity missing'; end if;
  if (select jsonb_array_length(public.crm_export_customer(customer)->'leads'))<>2 then raise exception 'Export did not include all leads'; end if;
  update public.crm_customers set archived=true where id=other;
  if exists(select from public.crm_find_customers('other',false,'name',0)) then raise exception 'Archive filter failed'; end if;
  if not exists(select from public.crm_find_customers('other',true,'name',0)) then raise exception 'Archived customer inaccessible'; end if;
end $$;

set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000004012';
do $$
declare foreign_notice uuid := current_setting('test.crm_notice')::uuid; mine uuid;
begin
  if public.studio_is_admin() then raise exception 'Customer gained Studio access'; end if;
  if exists(select from public.crm_customers) or exists(select from public.crm_leads) or exists(select from public.crm_activity)
    or exists(select from public.crm_reminders) or exists(select from public.crm_stages) or exists(select from public.studio_enquiries)
    or exists(select from public.crm_find_customers('',true,'name',0)) then raise exception 'Private CRM data was visible'; end if;
  begin insert into public.studio_admins(user_id) values('00000000-0000-0000-0000-000000004012'); raise exception 'Self promotion was possible';
  exception when insufficient_privilege then null; end;
  begin insert into public.crm_customers(name) values('Unauthorized'); raise exception 'Unauthorized contact write possible';
  exception when insufficient_privilege then null; end;
  begin perform public.crm_export_customer(gen_random_uuid()); raise exception 'Export bypass';
  exception when insufficient_privilege then null; end;
  begin perform public.crm_link_account(gen_random_uuid(),true); raise exception 'Link bypass';
  exception when insufficient_privilege then null; end;
  begin perform public.crm_send_notice(gen_random_uuid(),'Subject','Unauthorised'); raise exception 'Send bypass';
  exception when insufficient_privilege then null; end;
  if public.crm_mark_notice(foreign_notice) then raise exception 'Customer marked another notification'; end if;
  select id into strict mine from public.crm_my_notices() where title='Another update' and read_at is null;
  if (select count(*) from public.crm_my_notices())<>1 then raise exception 'Foreign notification was visible'; end if;
  if not public.crm_mark_notice(mine) then raise exception 'Could not mark own notification as read'; end if;
  if not exists(select from public.crm_my_notices() where id=mine and read_at is not null) then
    raise exception 'Read state was not persisted';
  end if;
end $$;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000004011';
do $$ begin
  if (select count(*) from public.crm_my_notices() where title='Next steps' and read_at is null)<>1 then raise exception 'Intended notification missing'; end if;
end $$;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000004010';
update public.crm_customers set email='changed@example.test' where email='existing@example.test';
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000004011';
do $$ begin
  if exists(select from public.crm_my_notices()) then raise exception 'Previous contact retained access after unlink'; end if;
end $$;
rollback;
