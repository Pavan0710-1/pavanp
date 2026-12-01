-- Run after migrations 001–008 in a disposable database.
begin;
insert into auth.users(id) values('00000000-0000-0000-0000-000000008001');
insert into studio_admins values('00000000-0000-0000-0000-000000008001');
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-0000-0000-000000008001';
do $$
declare
  revision_before bigint;
  document_before jsonb;
  staged jsonb;
  draft_revision bigint;
  price_path text[] := '{site,sales,pricing,enabled}';
begin
  select revision,document into revision_before,document_before from studio_draft where id;
  staged := jsonb_set(document_before,'{site}',coalesce(document_before->'site','{}') || '{"sales":{"pricing":{"enabled":true}}}',true);
  draft_revision := studio_save(revision_before,staged,false);
  if exists(select from studio_live where document#>price_path='true') then raise exception 'Draft rates leaked'; end if;
  draft_revision := studio_save(draft_revision,staged,true);
  if not exists(select from studio_live where document#>price_path='true') then raise exception 'Sales pricing did not publish'; end if;
  perform studio_save(draft_revision,document_before,true);
  if exists(select from studio_live where document#>price_path='true') then raise exception 'Sales pricing did not restore'; end if;
end $$;
reset role;
set local role anon;
select studio_sales_event('feature_selected','Online bookings');
select studio_submit_project('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','fixture@example.test','Complete brief',
 '{"kind":"quote","name":"Fixture","message":"New site","plan":{"industry":"Landscaping","estimate":null}}');
select studio_submit_project('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','fixture@example.test','Complete brief',
 '{"kind":"quote","name":"Fixture","message":"New site","plan":{"industry":"Landscaping","estimate":null}}');
do $$ begin
  begin perform studio_sales_event('feature_selected','private@example.test'); raise exception 'Invalid event accepted';
  exception when invalid_parameter_value then null; end;
  begin perform studio_sales_summary(); raise exception 'Anonymous summary read accepted';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-0000-0000-000000008002';
do $$ begin
  begin perform studio_sales_summary(); raise exception 'Non-admin summary read accepted';
  exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claim.sub='00000000-0000-0000-0000-000000008001';
do $$ begin
  if (select count(*) from crm_leads where enquiry_id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')<>1 then raise exception 'Duplicate or missing lead'; end if;
  if (select total from studio_sales_summary() where event='enquiry_succeeded') is distinct from 1 then raise exception 'Incorrect receipts'; end if;
  if (select total from studio_sales_summary() where option='Online bookings') is distinct from 1 then raise exception 'Missing feature count'; end if;
end $$;
rollback;
