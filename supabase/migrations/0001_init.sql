create table public.profiles(
  id uuid primary key references auth.users on delete cascade,
  full_name text, mail_provider text check (mail_provider in ('google','microsoft')),
  mail_sync_enabled boolean not null default false, last_mail_sync_at timestamptz,
  notifications_enabled boolean not null default false);
create table public.courses(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null, code text, instructor text, color_hex text default '#2F6F5E',
  unique(id,user_id));
create table public.schedule_items(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  course_id uuid not null, day_of_week int not null check(day_of_week between 1 and 7),
  start_time time not null, end_time time not null check(end_time>start_time), room text,
  foreign key(course_id,user_id) references public.courses(id,user_id) on delete cascade);
create table public.tasks(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  course_id uuid, title text not null, description text, due_at timestamptz,
  is_completed boolean not null default false, attachment_path text,
  notification_id text, source text not null default 'manual' check(source in ('manual','mail','note','campus')),
  created_at timestamptz not null default now(),
  unique(id,user_id),
  foreign key(course_id,user_id) references public.courses(id,user_id) on delete set null (course_id));
create table public.events(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null, location text, starts_at timestamptz not null,
  ends_at timestamptz check(ends_at is null or ends_at >= starts_at),
  notification_id text, source text not null default 'manual' check(source in ('manual','mail','campus','note')),
  created_at timestamptz not null default now(),
  unique(id,user_id));
create table public.campus_events(
  id uuid primary key default gen_random_uuid(), external_url text not null unique,
  title text not null, description text, starts_at timestamptz, location text,
  fetched_at timestamptz not null default now());
create table public.mail_items(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  external_message_id text not null, subject text, sender text, snippet text,
  received_at timestamptz, category text not null check(category in ('odev','duyuru','onemli','reklam')),
  is_read boolean not null default false,
  converted_task_id uuid, converted_event_id uuid,
  unique(user_id,external_message_id),
  foreign key(converted_task_id,user_id) references public.tasks(id,user_id) on delete set null (converted_task_id),
  foreign key(converted_event_id,user_id) references public.events(id,user_id) on delete set null (converted_event_id));
create table public.note_archives(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  course_id uuid, title text not null, clean_markdown text,
  key_concepts jsonb not null default '[]', exam_highlights jsonb not null default '[]',
  suggested_actions jsonb not null default '[]', pdf_path text,
  created_at timestamptz not null default now(),
  unique(id,user_id),
  foreign key(course_id,user_id) references public.courses(id,user_id) on delete set null (course_id));
create table public.note_photos(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  note_id uuid not null, storage_path text not null, sort_order int not null default 0,
  foreign key(note_id,user_id) references public.note_archives(id,user_id) on delete cascade);

create index on public.schedule_items(user_id,day_of_week);
create index on public.tasks(user_id,due_at);
create index on public.events(user_id,starts_at);
create index on public.note_archives(user_id,course_id);
create index on public.note_archives(user_id,created_at desc);
create index on public.mail_items(user_id,received_at desc);
create index on public.campus_events(fetched_at desc);

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  insert into public.profiles(id,full_name) values(new.id,new.raw_user_meta_data->>'full_name')
  on conflict(id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;
create policy own on public.profiles to authenticated
using(id=auth.uid()) with check(id=auth.uid());
do $$ declare t text; begin
  foreach t in array array['courses','schedule_items','tasks','events','mail_items','note_archives','note_photos'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('create policy own on public.%I to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid())',t);
  end loop;
end $$;
alter table public.campus_events enable row level security;
create policy read_all on public.campus_events for select to authenticated using(true);

grant select,insert,update,delete on public.profiles,public.courses,public.schedule_items,
  public.tasks,public.events,public.mail_items,public.note_archives,public.note_photos to authenticated;
grant select on public.campus_events to authenticated;
grant all on all tables in schema public to service_role;

insert into storage.buckets(id,name,public) values
 ('task-attachments','task-attachments',false),('note-photos','note-photos',false),('note-pdfs','note-pdfs',false)
on conflict(id) do nothing;
create policy own_files on storage.objects to authenticated
using(bucket_id in ('task-attachments','note-photos','note-pdfs') and (storage.foldername(name))[1]=auth.uid()::text)
with check(bucket_id in ('task-attachments','note-photos','note-pdfs') and (storage.foldername(name))[1]=auth.uid()::text);
