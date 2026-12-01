begin;
insert into auth.users(id) values ('aaaaaaaa-0000-0000-0000-000000000001'),('aaaaaaaa-0000-0000-0000-000000000002');
insert into public.studio_websites(id,name,category,adapter) values
 ('bbbbbbbb-0000-0000-0000-000000000001','Test A','Development','fields-v1'),
 ('bbbbbbbb-0000-0000-0000-000000000002','Test B','Development','fields-v1');
insert into public.studio_website_members values
 ('bbbbbbbb-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000001','editor'),
 ('bbbbbbbb-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000002','reader');
set local role authenticated;
set local request.jwt.claim.sub='aaaaaaaa-0000-0000-0000-000000000001';
do $$declare a uuid:='bbbbbbbb-0000-0000-0000-000000000001';b uuid:='bbbbbbbb-0000-0000-0000-000000000002';begin
 if (select count(*) from public.studio_websites)<>1 then raise exception 'Registry isolation failed';end if;
 perform public.studio_site_save(a,0,'{"fields":{"title":"First"}}',true);
 perform public.studio_site_save(a,1,'{"fields":{"title":"Second"}}',false);
 if public.studio_site_live(a)#>>'{fields,title}'<>'First' then raise exception 'Draft leaked';end if;
 begin perform public.studio_site_save(b,0,'{"fields":{}}',true);raise exception 'Cross-site save';exception when insufficient_privilege then null;end;
 begin perform public.studio_site_save(a,0,'{"fields":{}}',false);raise exception 'Lost update';exception when serialization_failure then null;end;
 perform public.studio_site_save(a,2,(select document from public.studio_website_releases where site_id=a and revision=1),true);
 if (select revision from public.studio_website_drafts where site_id=a)<>3 then raise exception 'Restore failed';end if;
 if exists(select from public.crm_customers) or exists(select from public.studio_website_customers) then raise exception 'Private customer data';end if;
end$$;
set local request.jwt.claim.sub='aaaaaaaa-0000-0000-0000-000000000002';
do $$begin
 if (select count(*) from public.studio_website_drafts)<>1 then raise exception 'Reader access';end if;
 begin perform public.studio_site_save('bbbbbbbb-0000-0000-0000-000000000001',3,'{"fields":{}}',true);raise exception 'Reader wrote';exception when insufficient_privilege then null;end;
end$$;
set local role anon;
do $$begin
 if public.studio_site_live('bbbbbbbb-0000-0000-0000-000000000001')#>>'{fields,title}'<>'First' then raise exception 'Release unavailable';end if;
 begin perform 1 from public.studio_website_drafts;raise exception 'Anonymous draft access';exception when insufficient_privilege then null;end;
end$$;
rollback;
