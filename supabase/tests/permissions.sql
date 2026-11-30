-- Run only in a disposable database with the Auth/Storage fixture below.
begin;
insert into auth.users values ('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002');
insert into public.studio_admins values ('00000000-0000-0000-0000-000000000001');
set role authenticated;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
do $$ begin
 if public.studio_is_admin() or exists(select from public.studio_draft) then raise exception 'draft exposed'; end if;
 begin perform public.studio_save(0,'{"pages":[],"media":[]}',true);raise exception 'ordinary user published';exception when insufficient_privilege then null;end;
end $$;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
select public.studio_save(0,'{"pages":[{"id":"one","blocks":[{"title":"secret","enabled":false},{"title":"public"}]},{"id":"draft","enabled":false,"blocks":[]}],"media":["private"]}',false);
do $$begin if exists(select from public.studio_live) then raise exception 'draft released';end if;end$$;
select public.studio_save(1,document,true) from public.studio_draft;
do $$begin begin perform public.studio_save(0,'{"pages":[],"media":[]}',true);raise exception 'lost update';exception when serialization_failure then null;end;end$$;
reset role;set role anon;
do $$begin if (select document::text from public.studio_live) ~ 'secret|draft|private' then raise exception 'unpublished content leaked';end if;end $$;
select public.studio_submit('test@example.test','An enquiry');
do $$begin begin perform public.studio_submit('test@example.test','Duplicate');exception when raise_exception then if sqlerrm='Please wait a minute before sending another enquiry' then return;end if;raise;end;raise exception 'Rate limit failed';end $$;
reset role;
do $$begin if (select count(*) from public.studio_versions)<>1 or (select count(*) from public.studio_enquiries)<>1 then raise exception 'invalid persisted state';end if;end $$;
rollback;
