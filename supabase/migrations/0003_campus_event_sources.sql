alter table public.campus_events
  add column if not exists source_id text not null default 'malatya-inonu-muhendislik';

create index if not exists campus_events_source_fetched_idx
  on public.campus_events(source_id, fetched_at desc);
