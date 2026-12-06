-- Run in Supabase SQL Editor. Authentication handled by Supabase Auth.
create table if not exists public.shift_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  shift_date date not null,
  runs jsonb not null default '[]'::jsonb check (jsonb_typeof(runs) = 'array' and jsonb_array_length(runs) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, name, shift_date)
);
create index if not exists shift_sets_owner_idx on public.shift_sets (user_id, shift_date);
alter table public.shift_sets enable row level security;
revoke all on public.shift_sets from anon;
grant select, insert, update, delete on public.shift_sets to authenticated;
drop policy if exists "owner select" on public.shift_sets;
drop policy if exists "owner insert" on public.shift_sets;
drop policy if exists "owner update" on public.shift_sets;
drop policy if exists "owner delete" on public.shift_sets;
create policy "owner select" on public.shift_sets for select to authenticated using ((select auth.uid()) = user_id);
create policy "owner insert" on public.shift_sets for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "owner update" on public.shift_sets for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "owner delete" on public.shift_sets for delete to authenticated using ((select auth.uid()) = user_id);
