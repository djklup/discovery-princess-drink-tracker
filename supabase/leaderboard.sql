create table if not exists public.leaderboard_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  device_id uuid not null,
  display_name text not null
    check (
      display_name = btrim(display_name)
      and display_name ~ '^[A-Za-z0-9][A-Za-z0-9 _-]{1,23}$'
    ),
  total_drinks integer not null check (total_drinks between 0 and 1000000),
  unique_drinks integer not null check (
    unique_drinks between 0 and total_drinks
  ),
  unique_places integer not null check (
    unique_places between 0 and total_drinks
  ),
  updated_at timestamptz not null default now()
);

create unique index if not exists leaderboard_profiles_display_name_lower_idx
  on public.leaderboard_profiles (lower(display_name));

alter table public.leaderboard_profiles enable row level security;

revoke all on public.leaderboard_profiles from public, anon, authenticated;
grant select, insert, update, delete
  on public.leaderboard_profiles to authenticated;

drop policy if exists "Owners can read their own leaderboard profile"
  on public.leaderboard_profiles;
create policy "Owners can read their own leaderboard profile"
  on public.leaderboard_profiles
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Owners can create their leaderboard profile"
  on public.leaderboard_profiles;
create policy "Owners can create their leaderboard profile"
  on public.leaderboard_profiles
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Owners can update their leaderboard profile"
  on public.leaderboard_profiles;
create policy "Owners can update their leaderboard profile"
  on public.leaderboard_profiles
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Owners can delete their leaderboard profile"
  on public.leaderboard_profiles;
create policy "Owners can delete their leaderboard profile"
  on public.leaderboard_profiles
  for delete to authenticated
  using ((select auth.uid()) = user_id);

create or replace function public.set_leaderboard_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = pg_catalog.now();
  return new;
end;
$$;

drop trigger if exists set_leaderboard_updated_at
  on public.leaderboard_profiles;
create trigger set_leaderboard_updated_at
  before update on public.leaderboard_profiles
  for each row execute function public.set_leaderboard_updated_at();

create or replace view public.leaderboard_public
with (security_invoker = false)
as
select display_name, total_drinks, unique_drinks, unique_places
from public.leaderboard_profiles;

grant select on public.leaderboard_public to anon, authenticated;
