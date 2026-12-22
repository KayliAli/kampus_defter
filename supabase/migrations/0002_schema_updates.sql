-- Mevcut 0001_init.sql kurulumu için güvenli (idempotent) güncelleme migrasyonu.
alter table public.tasks add column if not exists created_at timestamptz not null default now();
alter table public.events add column if not exists created_at timestamptz not null default now();
alter table public.mail_items add column if not exists is_read boolean not null default false;
alter table public.note_archives add column if not exists created_at timestamptz not null default now();

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'events_ends_at_check'
  ) then
    alter table public.events
      add constraint events_ends_at_check check (ends_at is null or ends_at >= starts_at);
  end if;
end $$;

alter table public.events drop constraint if exists events_source_check;
alter table public.events
  add constraint events_source_check check (source in ('manual', 'mail', 'campus', 'note'));

alter table public.tasks drop constraint if exists tasks_source_check;
alter table public.tasks
  add constraint tasks_source_check check (source in ('manual', 'mail', 'note', 'campus'));

create index if not exists note_archives_user_created_idx on public.note_archives(user_id, created_at desc);
create index if not exists mail_items_user_received_idx on public.mail_items(user_id, received_at desc);
create index if not exists campus_events_fetched_idx on public.campus_events(fetched_at desc);
