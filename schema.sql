create table if not exists venues (
  id           text primary key,
  section      text not null default 'halls',
  sort         int  not null default 0,
  visible      boolean not null default true,
  show_section boolean not null default true,
  bookable     boolean not null default true,
  name         text not null,
  kind         text default '',
  price        text default '',
  seats        text default '',
  includes     jsonb not null default '[]'::jsonb,
  note         text default '',
  photos       jsonb not null default '[]'::jsonb
);

create table if not exists settings (
  id      int primary key default 1,
  title   text not null default '',
  fact    text default '',
  intro   text default '',
  closing text default ''
);

create table if not exists requests (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  venue_id   text,
  venue_name text,
  price      text,
  date       text,
  date_label text,
  period     text,
  name       text,
  phone      text,
  notes      text,
  status     text not null default 'new'
);

alter table venues     enable row level security;
alter table settings   enable row level security;
alter table requests   enable row level security;

drop policy if exists venues_read on venues;
create policy venues_read on venues for select using (true);
drop policy if exists settings_read on settings;
create policy settings_read on settings for select using (true);

drop policy if exists venues_write on venues;
create policy venues_write on venues for all to authenticated using (true) with check (true);
drop policy if exists settings_write on settings;
create policy settings_write on settings for all to authenticated using (true) with check (true);

drop policy if exists requests_insert on requests;
create policy requests_insert on requests for insert to anon, authenticated with check (true);
drop policy if exists requests_admin on requests;
create policy requests_admin on requests for select to authenticated using (true);
drop policy if exists requests_admin_update on requests;
create policy requests_admin_update on requests for update to authenticated using (true) with check (true);

insert into storage.buckets (id, name, public) values ('photos', 'photos', true)
  on conflict (id) do nothing;
drop policy if exists photos_read on storage.objects;
create policy photos_read on storage.objects for select using (bucket_id = 'photos');
drop policy if exists photos_write on storage.objects;
create policy photos_write on storage.objects for insert to authenticated with check (bucket_id = 'photos');
drop policy if exists photos_delete on storage.objects;
create policy photos_delete on storage.objects for delete to authenticated using (bucket_id = 'photos');

-- فيديوهات الزباين
create table if not exists videos (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  title text not null default '',
  description text default '',
  kind text not null default 'link',
  url text not null default '',
  poster text default '',
  sort int not null default 0,
  visible boolean not null default true
);
alter table videos enable row level security;
drop policy if exists videos_read on videos;
create policy videos_read on videos for select using (true);
drop policy if exists videos_write on videos;
create policy videos_write on videos for all to authenticated using (true) with check (true);

insert into storage.buckets (id, name, public) values ('videos', 'videos', true)
  on conflict (id) do nothing;
drop policy if exists videos_bucket_read on storage.objects;
create policy videos_bucket_read on storage.objects for select using (bucket_id = 'videos');
drop policy if exists videos_bucket_write on storage.objects;
create policy videos_bucket_write on storage.objects for insert to authenticated with check (bucket_id = 'videos');
drop policy if exists videos_bucket_delete on storage.objects;
create policy videos_bucket_delete on storage.objects for delete to authenticated using (bucket_id = 'videos');
