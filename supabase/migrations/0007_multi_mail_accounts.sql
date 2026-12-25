create table public.mail_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  email text not null,
  provider text not null check (provider in ('gmail', 'outlook', 'mock')),
  label text not null,
  sync_enabled boolean not null default true,
  last_mail_sync_at timestamptz,
  status text not null default 'active' check (status in ('active', 'needs_reauth', 'error')),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

alter table public.mail_accounts enable row level security;
create policy own on public.mail_accounts to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.mail_accounts to authenticated;

alter table public.mail_items
  add column if not exists account_id uuid;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'mail_items_account_user_fkey'
      and conrelid = 'public.mail_items'::regclass
  ) then
    alter table public.mail_items
      add constraint mail_items_account_user_fkey
      foreign key (account_id, user_id)
      references public.mail_accounts(id, user_id)
      on delete cascade;
  end if;
end $$;

alter table public.mail_items
  drop constraint if exists mail_items_user_id_external_message_id_key;
create unique index if not exists mail_items_user_account_external_id_key
  on public.mail_items(user_id, account_id, external_message_id);

create index if not exists mail_accounts_user_created_idx
  on public.mail_accounts(user_id, created_at);
create index if not exists mail_items_account_received_idx
  on public.mail_items(account_id, received_at desc);
