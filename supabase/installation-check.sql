-- Read-only diagnostic for the existing Supabase project. Compare against migration history.
with markers(migration,present) as (values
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
), required_functions(migration,signature) as (values
 ('018','finance_settings(integer,text,text,text,text,text)'),
 ('018','finance_draft(uuid,uuid,integer,text,text,date,bigint,bigint,date)'),
 ('018','finance_decide(uuid,integer,text)'),
 ('018','finance_record(uuid,uuid,text,bigint,date,text)'),('018','finance_reconcile(uuid)'),
 ('019','agency_proposal_draft(uuid,integer,text,text,jsonb,bigint,date,jsonb,uuid)'),
 ('019','agency_request_revision(uuid,text)'),('020','agency_assess(uuid,integer,jsonb)')
), required_policies(migration,relation,policy) as (values
 ('018','finance_profile','finance_profile_staff'),('018','finance_invoices','finance_invoice_reader'),
 ('018','finance_movements','finance_ledger_staff'),('020','agency_assessments','assessments_staff')
), evidence(migration,object,exists_here,configured) as (
 select migration,signature,id is not null,
   coalesce(has_function_privilege('authenticated',id,'execute') and not has_function_privilege('anon',id,'execute'),false)
 from required_functions cross join lateral (select to_regprocedure('public.'||signature) id) f
 union all
 select p.migration,p.relation||'.'||p.policy,c.oid is not null,coalesce(c.relrowsecurity and exists(
   select from pg_policies q where q.schemaname='public' and q.tablename=p.relation and q.policyname=p.policy
   and q.cmd='SELECT' and q.roles=array['authenticated']::name[]),false)
 from required_policies p left join pg_class c on c.oid=to_regclass('public.'||p.relation)
 union all
 select '019','ops_quotes.'||name,column_exists,column_exists
 from unnest(array['proposal','audit_snapshot','revision_request','revision_requested_at','revision_requested_by']) name
 cross join lateral (select exists(select from information_schema.columns where table_schema='public'
   and table_name='ops_quotes' and column_name=name) column_exists) field
), summaries as (
 select migration,bool_and(configured) ready,bool_or(exists_here) any_present,
   string_agg(object,', ' order by object) filter(where not configured) needs_review
 from evidence group by migration
)
select m.migration,coalesce(s.ready,m.present) present,
 case when s.ready then 'Checked objects and grants present'
      when s.any_present then 'Partial or unexpected permissions – review before installation'
      when s.migration is not null then 'Checked objects absent'
      when m.present then 'Migration marker present' else 'Migration marker missing' end as diagnosis,
 s.needs_review
from markers m left join summaries s on s.migration=left(m.migration,3) order by m.migration;
