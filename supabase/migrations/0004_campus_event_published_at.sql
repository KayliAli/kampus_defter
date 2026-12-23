alter table public.campus_events
  add column if not exists published_at timestamptz;
