-- Disposable database after migration 008 or later.
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000009001');
insert into studio_admins values ('00000000-0000-0000-0000-000000009001');
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-0000-0000-000000009001';
do $$
declare previous jsonb; draft jsonb; version bigint;
begin
 select document,revision into previous,version from studio_draft where id;
 draft:=jsonb_set(previous,'{site}',coalesce(previous->'site','{}')||'{"sales":{"adaptive":{"business":{"heading":"Fixture headline","first":"plan"}}}}');
 version:=studio_save(version,draft,false);
 if exists(select from studio_live where document#>>'{site,sales,adaptive,business,heading}'='Fixture headline') then raise exception 'Draft exposed';end if;
 version:=studio_save(version,draft,true);
 if not exists(select from studio_live where document#>>'{site,sales,adaptive,business,first}'='plan') then raise exception 'Configuration missing';end if;
 perform studio_save(version,previous,true);
 if exists(select from studio_live where document#>>'{site,sales,adaptive,business,heading}'='Fixture headline') then raise exception 'Previous configuration not restored';end if;
end$$;
rollback;
