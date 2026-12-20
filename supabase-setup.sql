-- Team TraJectory Grassroots database setup
-- Run in Supabase SQL Editor. Authenticated coaches own their records.
create extension if not exists pgcrypto;
create table if not exists public.athletes (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 name text not null, age integer check (age between 5 and 99), category text not null default 'Elementary', primary_event text not null default '100m',
 created_at timestamptz not null default now()
);
create table if not exists public.workout_plans (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 title text not null, date date not null default current_date, category text not null, details text not null,
 created_at timestamptz not null default now()
);
create table if not exists public.performance_records (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 athlete_id uuid not null references public.athletes(id) on delete cascade, event text not null,
 result numeric(10,2) not null check (result > 0), unit text not null check (unit in ('seconds','meters')),
 date date not null default current_date, meet text, created_at timestamptz not null default now()
);
create table if not exists public.competitions (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 name text not null, date date not null default current_date, location text, notes text,
 created_at timestamptz not null default now()
);
-- Enable row-level security and restrict all operations to the owning signed-in coach.
do $$ declare t text; begin foreach t in array array['athletes','workout_plans','performance_records','competitions'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('drop policy if exists owner_select on public.%I',t);
 execute format('create policy owner_select on public.%I for select to authenticated using (auth.uid() = user_id)',t);
 execute format('drop policy if exists owner_insert on public.%I',t);
 execute format('create policy owner_insert on public.%I for insert to authenticated with check (auth.uid() = user_id)',t);
 execute format('drop policy if exists owner_update on public.%I',t);
 execute format('create policy owner_update on public.%I for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id)',t);
 execute format('drop policy if exists owner_delete on public.%I',t);
 execute format('create policy owner_delete on public.%I for delete to authenticated using (auth.uid() = user_id)',t);
 end loop; end $$;
create index if not exists performance_records_athlete_event_idx on public.performance_records(athlete_id,event);
create index if not exists performance_records_user_date_idx on public.performance_records(user_id,date desc);
