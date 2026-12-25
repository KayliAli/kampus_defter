alter table public.note_archives
  add column if not exists clean_html text;
