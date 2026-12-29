-- Local-first cloud schema for My Bible Reading Plan.
-- Apply only after Chad creates a Supabase project and provides the public anon key.
-- Never expose the service-role key to the browser.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  reminder_time text not null default '08:00',
  reminder_enabled boolean not null default false,
  timezone text not null default 'America/Chicago',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_reminder_time_format
    check (reminder_time ~ '^(?:[01][0-9]|2[0-3]):[0-5][0-9]$')
);

create table if not exists public.completed_days (
  user_id uuid not null references auth.users (id) on delete cascade,
  plan_date date not null,
  completed_at timestamptz not null default now(),
  primary key (user_id, plan_date),
  constraint completed_days_plan_year check (
    plan_date >= date '2027-01-01' and plan_date <= date '2027-12-31'
  )
);

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.completed_days enable row level security;
alter table public.push_subscriptions enable row level security;

create policy "profiles_select_own"
  on public.profiles for select
  using (auth.uid() = id);

create policy "profiles_insert_own"
  on public.profiles for insert
  with check (auth.uid() = id);

create policy "profiles_update_own"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

create policy "completed_days_select_own"
  on public.completed_days for select
  using (auth.uid() = user_id);

create policy "completed_days_insert_own"
  on public.completed_days for insert
  with check (auth.uid() = user_id);

create policy "completed_days_delete_own"
  on public.completed_days for delete
  using (auth.uid() = user_id);

create policy "push_subscriptions_select_own"
  on public.push_subscriptions for select
  using (auth.uid() = user_id);

create policy "push_subscriptions_insert_own"
  on public.push_subscriptions for insert
  with check (auth.uid() = user_id);

create policy "push_subscriptions_update_own"
  on public.push_subscriptions for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "push_subscriptions_delete_own"
  on public.push_subscriptions for delete
  using (auth.uid() = user_id);

grant usage on schema public to authenticated;
grant select, insert, update, delete on table public.profiles to authenticated;
grant select, insert, update, delete on table public.completed_days to authenticated;
grant select, insert, update, delete on table public.push_subscriptions to authenticated;
