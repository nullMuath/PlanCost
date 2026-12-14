-- PlanCost — Supabase Database Schema (Profiles, Projects & Work History)
-- Paste and run this once in your Supabase SQL Editor.

-- 1. User profiles (PM / Engineer identity & estimation defaults)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text not null default 'Project Manager',
  role text not null default 'Project manager',
  organization text not null default '',
  department text not null default '',
  bio text not null default '',
  avatar_colour integer not null default 0,
  default_rate numeric not null default 8000,
  default_language text not null default 'Java',
  team_skill text not null default 'steady',
  theme text not null default 'light',
  ai_mode text not null default 'auto',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Saved projects (full PlanCost project payload per user)
create table if not exists public.projects (
  id text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  status text not null default 'Draft',
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- 3. Work history (chronological audit trail of estimates, check-ins, reports & edits)
create table if not exists public.work_history (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  project_id text,
  project_name text not null,
  action text not null,
  summary text not null,
  snapshot jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_projects_user_updated on public.projects (user_id, updated_at desc);
create index if not exists idx_work_history_user_created on public.work_history (user_id, created_at desc);

-- 4. Permissions & Row Level Security (every user only accesses their own data)
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.projects to authenticated;
grant select, insert, update, delete on public.work_history to authenticated;

alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.work_history enable row level security;

drop policy if exists "Users read own profile" on public.profiles;
create policy "Users read own profile" on public.profiles
  for select using (auth.uid() = id);

drop policy if exists "Users insert own profile" on public.profiles;
create policy "Users insert own profile" on public.profiles
  for insert with check (auth.uid() = id);

drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile" on public.profiles
  for update using (auth.uid() = id);

drop policy if exists "Users manage own projects" on public.projects;
create policy "Users manage own projects" on public.projects
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users manage own work history" on public.work_history;
create policy "Users manage own work history" on public.work_history
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 5. Automatically create a profile row when a new user signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, role, organization)
  values (
    new.id,
    new.email,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1)),
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'role'), ''), 'Project manager'),
    coalesce(trim(new.raw_user_meta_data ->> 'organization'), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();
