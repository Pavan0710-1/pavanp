begin;
insert into auth.users(id) values ('aaaaaaaa-0000-0000-0000-000000000111'),('aaaaaaaa-0000-0000-0000-000000000112');
insert into public.studio_admins values ('aaaaaaaa-0000-0000-0000-000000000111');
insert into public.crm_customers(id,name) values('aaaaaaaa-0000-0000-0000-000000000113','Fixture');
set local role authenticated;
set local request.jwt.claim.sub='aaaaaaaa-0000-0000-0000-000000000111';
do $$declare
 a uuid:='aaaaaaaa-0000-0000-0000-000000000121'; b uuid:='aaaaaaaa-0000-0000-0000-000000000122';
 native uuid:='00000000-0000-0000-0000-000000000001'; initial bigint; original jsonb;
begin
 perform public.studio_register_website(a,'{"name":"Fixture A","category":"Development","industry":"Testing","planned_capabilities":["SEO"]}','aaaaaaaa-0000-0000-0000-000000000113');
 perform public.studio_register_website(b,'{"name":"Fixture B","category":"Development","industry":"Testing"}',null);
 if not exists(select from public.studio_website_customers where site_id=a and customer_id='aaaaaaaa-0000-0000-0000-000000000113') then raise exception 'Missing CRM association';end if;
 if not exists(select from public.studio_websites where id=a and adapter='registered' and planned_capabilities=array['SEO']) then raise exception 'Incorrect initial connection state';end if;
 update public.studio_websites set adapter='fields-v1' where id in(a,b);
 insert into public.studio_website_members values(a,'aaaaaaaa-0000-0000-0000-000000000112','editor');
 perform public.studio_site_save(a,0,'{"fields":{"home.title":"First"}}',true);
 perform public.studio_backup_website(a,1);perform public.studio_backup_website(a,1);
 perform public.studio_site_save(a,1,'{"fields":{"home.title":"Second"}}',true);
 begin perform public.studio_backup_website(a,1);raise exception 'Stale snapshot';exception when serialization_failure then null;end;
 begin perform public.studio_restore_website_backup(b,1,0);raise exception 'Wrong website';exception when no_data_found then null;end;
 perform public.studio_restore_website_backup(a,1,2);
 if public.studio_site_live(a)#>>'{fields,home.title}'<>'Second' then raise exception 'Restore changed release';end if;
 if (select document#>>'{fields,home.title}' from public.studio_website_drafts where site_id=a)<>'First' then raise exception 'Restore failed';end if;
 select revision,document into initial,original from public.studio_draft;
 initial:=public.studio_save(initial,original,false);
 perform public.studio_backup_website(native,initial);
 if public.studio_restore_website_backup(native,initial,initial)<>initial+1 then raise exception 'Native restore failed';end if;
end$$;
set local request.jwt.claim.sub='aaaaaaaa-0000-0000-0000-000000000112';
do $$begin
 if exists(select from public.studio_website_backups) then raise exception 'Non-admin read';end if;
 begin perform public.studio_backup_website('aaaaaaaa-0000-0000-0000-000000000121',3);raise exception 'Non-admin snapshot';exception when insufficient_privilege then null;end;
 begin perform public.studio_restore_website_backup('aaaaaaaa-0000-0000-0000-000000000121',1,3);raise exception 'Non-admin restore';exception when insufficient_privilege then null;end;
 begin perform public.studio_register_website(gen_random_uuid(),'{}',null);raise exception 'Non-admin registered';exception when insufficient_privilege then null;end;
end$$;
reset role;
set local role anon;
do $$begin
 begin perform 1 from public.studio_website_backups;raise exception 'Anonymous read';exception when insufficient_privilege then null;end;
end$$;
rollback;
