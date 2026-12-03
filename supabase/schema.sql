-- Run this once in Supabase: SQL Editor > New query > Run
create table if not exists public.reports (
  id          uuid primary key default gen_random_uuid(),
  topic       text not null,
  industry    text,
  region      text,
  result      jsonb not null,
  created_at  timestamptz not null default now()
);

-- Only the server (service key) touches this table, so lock it down.
alter table public.reports enable row level security;
