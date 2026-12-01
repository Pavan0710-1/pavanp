begin;
-- Only files referenced by sections in the filtered public release may be signed by visitors.
create policy studio_visual_release_read on storage.objects for select to anon,authenticated using (
 bucket_id='studio-library' and exists (
   select 1 from public.studio_live l,
     jsonb_array_elements(l.document->'pages') p,
     jsonb_array_elements(p->'sections') s,
     jsonb_each(case when jsonb_typeof(s->'visual')='object' then s->'visual' else '{}'::jsonb end) e
   where e.value->>'media'=storage.objects.name
 )
);
commit;
