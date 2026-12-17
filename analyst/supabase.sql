begin;
create table public.analyses (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users(id) on delete cascade,
  config jsonb not null check (octet_length(config::text) <= 64000),
  created timestamptz not null default now()
);
create index analyses_owner_created on public.analyses(owner, created desc);
alter table public.analyses enable row level security;
revoke all on public.analyses from public, anon, authenticated;
grant select, insert(owner,config), update(config), delete on public.analyses to authenticated;
create policy own_analyses on public.analyses for all to authenticated
using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
commit;
