begin;
insert into auth.users(id,email,email_confirmed_at) values
 ('aaaaaaaa-0000-0000-0000-000000000001','admin@example.test',now()),('aaaaaaaa-0000-0000-0000-000000000002','one@example.test',now()),('aaaaaaaa-0000-0000-0000-000000000003','two@example.test',now());
insert into public.studio_admins values('aaaaaaaa-0000-0000-0000-000000000001');
insert into public.crm_customers(id,name,email,account_id) values('bbbbbbbb-0000-0000-0000-000000000001','One','one@example.test','aaaaaaaa-0000-0000-0000-000000000002'),('bbbbbbbb-0000-0000-0000-000000000002','Two','two@example.test','aaaaaaaa-0000-0000-0000-000000000003');
set local role authenticated;
set local request.jwt.claim.sub='aaaaaaaa-0000-0000-0000-000000000001';
insert into client_projects(id,title,customer_id) values('cccccccc-0000-0000-0000-000000000007','Fixture build','bbbbbbbb-0000-0000-0000-000000000001');
set local request.jwt.claim.sub='aaaaaaaa-0000-0000-0000-000000000002';
select client_save_intake('cccccccc-0000-0000-0000-000000000007','{"Website requirements":"Initial scope"}',0);
do $$begin
 begin perform build_approve('cccccccc-0000-0000-0000-000000000007',1);raise exception 'customer approval';exception when insufficient_privilege then null;end;
end$$;
set local request.jwt.claim.sub='aaaaaaaa-0000-0000-0000-000000000001';
select set_config('build_test.quote',ops_quote_draft('cccccccc-0000-0000-0000-000000000007',0,'Scope','Terms','[{"name":"Homepage","cycle":"Once","qty":1,"cents":100}]',0,current_date+7)::text,true);
select ops_quote_action(current_setting('build_test.quote')::uuid,'Shared');
set local request.jwt.claim.sub='aaaaaaaa-0000-0000-0000-000000000002';
select ops_quote_action(current_setting('build_test.quote')::uuid,'Accepted');
set local request.jwt.claim.sub='aaaaaaaa-0000-0000-0000-000000000001';
select build_approve('cccccccc-0000-0000-0000-000000000007',1);
select client_save_intake('cccccccc-0000-0000-0000-000000000007','{"Website requirements":"Revised scope"}',1);
do $$declare project uuid:='cccccccc-0000-0000-0000-000000000007'; a uuid; b uuid;begin
 begin perform build_approve(project,1);raise exception 'Stale approval';exception when serialization_failure then null;end;
 if exists(select from build_briefs where package#>>'{requirements,Website requirements}'<>'Initial scope') then raise exception 'Old brief changed';end if;
 perform build_approve(project,2);
 if build_scope_tasks(project,2)<>1 then raise exception 'Missing scope task';end if;
 if build_scope_tasks(project,2)<>0 then raise exception 'Duplicate scope task';end if;
 a:=build_register(project,2,'Test','','General','["Services","Contact"]','#123456','Georgia');
 b:=build_register(project,2,'Test','','General','["Services","Contact"]','#123456','Georgia');
 if a<>b or not exists(select from studio_website_customers where site_id=a and customer_id='bbbbbbbb-0000-0000-0000-000000000001') then raise exception 'Registration mismatch';end if;
end$$;
set local request.jwt.claim.sub='aaaaaaaa-0000-0000-0000-000000000003';
do $$begin if exists(select from build_briefs) then raise exception 'Brief exposed';end if;
 begin perform build_register('cccccccc-0000-0000-0000-000000000007',2,'Test','','General','["Contact"]','#123456','Georgia');raise exception 'Customer registered website';exception when insufficient_privilege then null;end;
end$$;
rollback;
