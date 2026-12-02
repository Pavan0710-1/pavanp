-- Dedicated disposable database only. Reserved identities for the Connect checks.
insert into auth.users(id,email,email_confirmed_at) values
 ('aaaaaaaa-0050-0000-0000-000000000001','studio@connect.test',now()),
 ('aaaaaaaa-0050-0000-0000-000000000002','one@connect.test',now()),
 ('aaaaaaaa-0050-0000-0000-000000000003','two@connect.test',now());
insert into public.studio_admins values ('aaaaaaaa-0050-0000-0000-000000000001');
insert into public.crm_customers(id,name,email,account_id) values
 ('bbbbbbbb-0050-0000-0000-000000000001','One','one@connect.test','aaaaaaaa-0050-0000-0000-000000000002'),
 ('bbbbbbbb-0050-0000-0000-000000000002','Two','two@connect.test','aaaaaaaa-0050-0000-0000-000000000003');
insert into public.studio_websites(id,name,category,domain) values
 ('cccccccc-0050-0000-0000-000000000001','Connect fixture One','Development','https://one.example'),
 ('cccccccc-0050-0000-0000-000000000002','Connect fixture Two','Development','https://two.example');
insert into public.client_projects(id,customer_id,title,website_id,contact_id) values
 ('dddddddd-0050-0000-0000-000000000001','bbbbbbbb-0050-0000-0000-000000000001','One website','cccccccc-0050-0000-0000-000000000001','aaaaaaaa-0050-0000-0000-000000000001'),
 ('dddddddd-0050-0000-0000-000000000002','bbbbbbbb-0050-0000-0000-000000000002','Two website','cccccccc-0050-0000-0000-000000000002','aaaaaaaa-0050-0000-0000-000000000001');
