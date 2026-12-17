create extension if not exists pg_cron;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  minecraft_name text not null check (char_length(minecraft_name) between 3 and 16),
  age integer not null check (age between 13 and 99),
  rank text not null,
  experience text not null check (char_length(experience) between 1 and 300),
  reason text not null check (char_length(reason) between 1 and 600),
  activity text not null,
  status text not null default 'Beklemede',
  created_at timestamptz not null default now()
);

create table if not exists public.support (
  id uuid primary key default gen_random_uuid(),
  minecraft_name text not null check (char_length(minecraft_name) between 3 and 16),
  category text not null,
  description text not null check (char_length(description) between 1 and 1000),
  evidence_url text,
  status text not null default 'Beklemede',
  created_at timestamptz not null default now()
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reported_player text not null check (char_length(reported_player) between 3 and 16),
  category text not null,
  description text not null check (char_length(description) between 1 and 1000),
  evidence_url text,
  status text not null default 'Beklemede',
  created_at timestamptz not null default now()
);

alter table public.support add column if not exists status text not null default 'Beklemede';
alter table public.reports add column if not exists status text not null default 'Beklemede';

create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 100),
  category text not null,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);

create table if not exists public.staff (
  id uuid primary key default gen_random_uuid(),
  minecraft_name text not null,
  rank text not null,
  description text not null,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.applications enable row level security;
alter table public.support enable row level security;
alter table public.reports enable row level security;
alter table public.announcements enable row level security;
alter table public.staff enable row level security;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and is_admin = true);
$$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, is_admin) values (new.id, false) on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

drop policy if exists "applications public read" on public.applications;
drop policy if exists "applications admin read" on public.applications;
create policy "applications admin read" on public.applications for select using (public.is_admin());
drop policy if exists "applications public insert" on public.applications;
create policy "applications public insert" on public.applications for insert
with check (
  char_length(minecraft_name) between 3 and 16
  and char_length(reason) between 1 and 600
  and not exists (
    select 1 from public.applications a
    where lower(a.minecraft_name) = lower(minecraft_name)
      and a.created_at > now() - interval '1 minute'
  )
);
drop policy if exists "applications admin update" on public.applications;
create policy "applications admin update" on public.applications for update using (public.is_admin()) with check (public.is_admin());
drop policy if exists "applications admin delete" on public.applications;
create policy "applications admin delete" on public.applications for delete using (public.is_admin());

drop policy if exists "support public insert" on public.support;
create policy "support public insert" on public.support for insert
with check (
  char_length(description) between 1 and 1000
  and (evidence_url is null or evidence_url ~* '^https?://')
);
drop policy if exists "support admin read" on public.support;
create policy "support admin read" on public.support for select using (public.is_admin());
drop policy if exists "support admin delete" on public.support;
create policy "support admin delete" on public.support for delete using (public.is_admin());
drop policy if exists "support admin update" on public.support;
create policy "support admin update" on public.support for update using (public.is_admin()) with check (public.is_admin());

drop policy if exists "reports public insert" on public.reports;
create policy "reports public insert" on public.reports for insert
with check (
  char_length(description) between 1 and 1000
  and (evidence_url is null or evidence_url ~* '^https?://')
);
drop policy if exists "reports admin read" on public.reports;
create policy "reports admin read" on public.reports for select using (public.is_admin());
drop policy if exists "reports admin delete" on public.reports;
create policy "reports admin delete" on public.reports for delete using (public.is_admin());
drop policy if exists "reports admin update" on public.reports;
create policy "reports admin update" on public.reports for update using (public.is_admin()) with check (public.is_admin());

drop policy if exists "announcements public read" on public.announcements;
create policy "announcements public read" on public.announcements for select using (true);
drop policy if exists "announcements admin write" on public.announcements;
create policy "announcements admin write" on public.announcements for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "staff public read" on public.staff;
create policy "staff public read" on public.staff for select using (true);
drop policy if exists "staff admin write" on public.staff;
create policy "staff admin write" on public.staff for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "profiles own read" on public.profiles;
create policy "profiles own read" on public.profiles for select using (id = auth.uid());

create or replace function public.delete_expired_applications()
returns void language sql security definer set search_path = public as $$
  delete from public.applications where created_at < now() - interval '24 hours';
$$;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    begin
      perform cron.unschedule('ekmek-delete-expired-applications');
    exception when others then null;
    end;
    perform cron.schedule('ekmek-delete-expired-applications', '*/5 * * * *',
      'select public.delete_expired_applications()');
  end;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'applications'
  ) then
    alter publication supabase_realtime add table public.applications;
  end;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'announcements'
  ) then
    alter publication supabase_realtime add table public.announcements;
  end;
end $$;
