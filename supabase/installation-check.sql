-- Read-only diagnostic for the existing Supabase project. Compare against migration history.
select migration, present from (values
 ('001 Studio',to_regclass('public.studio_admins') is not null),
 ('002 Builder',to_regprocedure('public.studio_builder_version()') is not null),
 ('003 Enquiries',to_regprocedure('public.studio_submit_project(uuid,text,text,jsonb)') is not null),
 ('004 CRM',to_regclass('public.crm_customers') is not null),
 ('005 Visual media',exists(select from pg_policies where schemaname='storage' and tablename='objects' and policyname='studio_visual_release_read')),
 ('006 Website registry',to_regclass('public.studio_websites') is not null),
 ('007 Portfolio',to_regprocedure('public.studio_save_v2(bigint,jsonb,boolean)') is not null),
 ('008 Sales activity',to_regclass('public.studio_sales_counts') is not null),
 ('009 Website backups',to_regclass('public.studio_website_backups') is not null),
 ('010 Client Space',to_regclass('public.client_projects') is not null),
 ('011 Invitations',to_regclass('public.portal_invitations') is not null),
 ('012 Care',to_regclass('public.care_sites') is not null),
 ('013 Operations',to_regclass('public.ops_quotes') is not null),
 ('014 Intelligence',to_regclass('public.intelligence_reports') is not null),
 ('015 Connect',to_regclass('public.connect_installations') is not null),
 ('016 Development briefs',to_regclass('public.build_briefs') is not null),
 ('017 Operations Centre',to_regclass('public.infrastructure_records') is not null),
 ('018 Project finance',to_regclass('public.finance_invoices') is not null and to_regprocedure('public.finance_record(uuid,uuid,text,bigint,date,text)') is not null),
 ('019 Structured proposals',to_regprocedure('public.agency_request_revision(uuid,text)') is not null),
 ('020 Sales assessments',to_regprocedure('public.agency_assess(uuid,integer,jsonb)') is not null)
) as markers(migration,present) order by migration;
