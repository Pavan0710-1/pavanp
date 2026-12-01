-- Disposable platform fixture only. Production Storage already enables row security.
begin;
alter table storage.objects enable row level security;
grant usage on schema storage to anon;
grant select on storage.objects to anon;
insert into storage.objects(bucket_id,name) values ('studio-library','visible.jpg'),('studio-library','draft.jpg');
insert into public.studio_live(id,revision,document) values(true,1,
  '{"pages":[{"blocks":[],"sections":[{"visual":{"section":{"media":"visible.jpg"}}}]}]}')
on conflict(id) do update set document=excluded.document;
set local role anon;
do $$
begin
  if (select count(*) from storage.objects where name='visible.jpg')<>1
     or exists(select from storage.objects where name='draft.jpg') then
    raise exception 'Visual media release visibility failed';
  end if;
end $$;
rollback;
