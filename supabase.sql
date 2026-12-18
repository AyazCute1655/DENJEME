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

alter table public.profiles add column if not exists username text;
update public.profiles
set username = 'Oyuncu-' || upper(substr(replace(id::text, '-', ''), 1, 12))
where username is null;
alter table public.profiles alter column username set not null;
create unique index if not exists profiles_username_unique on public.profiles (lower(username));

alter table public.applications add column if not exists author_id uuid references auth.users(id);
alter table public.applications add column if not exists author_name text;
alter table public.support add column if not exists author_id uuid references auth.users(id);
alter table public.support add column if not exists author_name text;
alter table public.reports add column if not exists author_id uuid references auth.users(id);
alter table public.reports add column if not exists author_name text;
update public.applications set author_name = coalesce(author_name, minecraft_name);
update public.support set author_name = coalesce(author_name, minecraft_name);
update public.reports set author_name = coalesce(author_name, reported_player);
update public.support set status = 'Açık' where status is null or status = 'Beklemede';
update public.reports set status = 'Beklemede' where status is null;
update public.applications set status = case status
  when 'Onaylandı' then 'Kabul Edildi'
  when 'Reddedildi' then 'Reddedildi'
  else 'Beklemede'
end;

alter table public.applications drop constraint if exists applications_status_check;
alter table public.applications add constraint applications_status_check
  check (status in ('Beklemede', 'Kabul Edildi', 'Reddedildi'));
alter table public.support drop constraint if exists support_status_check;
alter table public.support add constraint support_status_check
  check (status in ('Açık', 'İnceleniyor', 'Çözüldü'));
alter table public.reports drop constraint if exists reports_status_check;
alter table public.reports add constraint reports_status_check
  check (status in ('Beklemede', 'İnceleniyor', 'Çözüldü'));

create table if not exists public.community_comments (
  id uuid primary key default gen_random_uuid(),
  post_type text not null check (post_type in ('applications', 'support', 'reports')),
  post_id uuid not null,
  author_id uuid not null references auth.users(id),
  author_name text not null,
  is_staff boolean not null default false,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);

create index if not exists applications_created_at_idx on public.applications (created_at desc);
create index if not exists support_created_at_idx on public.support (created_at desc);
create index if not exists reports_created_at_idx on public.reports (created_at desc);
create index if not exists community_comments_post_idx on public.community_comments (post_type, post_id, created_at);
create index if not exists community_comments_author_idx on public.community_comments (author_id, created_at desc);

alter table public.profiles enable row level security;
alter table public.applications enable row level security;
alter table public.support enable row level security;
alter table public.reports enable row level security;
alter table public.community_comments enable row level security;
alter table public.announcements enable row level security;
alter table public.staff enable row level security;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and is_admin = true);
$$;

create or replace function public.contains_public_personal_data(value text)
returns boolean language sql immutable as $$
  select coalesce(value, '') ~* '[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}'
    or coalesce(value, '') ~ '(^|[^0-9])([0-9]{1,3}\.){3}[0-9]{1,3}([^0-9]|$)'
    or coalesce(value, '') ~ '(^|[^0-9])[+]?[0-9][0-9 ()-]{6,}[0-9]([^0-9]|$)';
$$;

create or replace function public.prepare_community_post()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  current_username text;
  recent_posts integer;
begin
  if auth.uid() is null then
    raise exception 'Oturum açmanız gerekiyor.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 0));
  select username into current_username from public.profiles where id = auth.uid();
  if current_username is null then
    raise exception 'Kullanıcı profili bulunamadı.';
  end if;

  if tg_table_name = 'applications' then
    new.minecraft_name := trim(new.minecraft_name);
    new.experience := trim(new.experience);
    new.reason := trim(new.reason);
    if new.minecraft_name !~ '^[A-Za-z0-9_]{3,16}$'
      or char_length(new.experience) = 0 or char_length(new.reason) = 0 then
      raise exception 'Başvuru alanlarını doğru biçimde doldurun.';
    end if;
    if new.rank not in ('Moderatör', 'Yapımcı', 'Destek Uzmanı')
      or new.activity not in ('1–2 saat', '2–4 saat', '4–6 saat', '6+ saat') then
      raise exception 'Başvuru seçeneklerini kontrol edin.';
    end if;
    if public.contains_public_personal_data(new.experience) or public.contains_public_personal_data(new.reason) then
      raise exception 'Başvuruda e-posta, telefon veya IP adresi paylaşmayın.';
    end if;
  else
    new.description := trim(new.description);
    if char_length(new.description) = 0 then
      raise exception 'Mesaj boş olamaz.';
    end if;
    if tg_table_name = 'reports' then
      new.reported_player := trim(new.reported_player);
      if new.reported_player !~ '^[A-Za-z0-9_]{3,16}$' then
        raise exception 'Şikâyet edilen oyuncu adını kontrol edin.';
      end if;
      if new.category not in ('Hile kullanımı', 'Hakaret / küfür', 'Reklam', 'Taciz', 'Ekonomi istismarı', 'Diğer') then
        raise exception 'Şikâyet kategorisini kontrol edin.';
      end if;
    elsif new.category not in ('Oyun içi hata', 'Yetkili şikâyeti', 'Para / ekonomi', 'Bağlantı sorunu', 'Diğer') then
      raise exception 'Destek kategorisini kontrol edin.';
    end if;
    if public.contains_public_personal_data(new.description) then
      raise exception 'Mesajda e-posta, telefon veya IP adresi paylaşmayın.';
    end if;
  end if;

  select count(*) into recent_posts from (
    select created_at from public.applications where author_id = auth.uid()
    union all
    select created_at from public.support where author_id = auth.uid()
    union all
    select created_at from public.reports where author_id = auth.uid()
  ) posts where created_at > now() - interval '1 hour';
  if recent_posts >= 10 then
    raise exception 'Saatlik gönderi sınırına ulaştınız.';
  end if;
  if exists (
    select 1 from public.applications where author_id = auth.uid() and created_at > now() - interval '30 seconds'
    union all
    select 1 from public.support where author_id = auth.uid() and created_at > now() - interval '30 seconds'
    union all
    select 1 from public.reports where author_id = auth.uid() and created_at > now() - interval '30 seconds'
  ) then
    raise exception 'Yeni gönderi oluşturmadan önce biraz bekleyin.';
  end if;

  new.author_id := auth.uid();
  new.author_name := current_username;
  new.created_at := now();
  if tg_table_name = 'applications' then
    new.status := 'Beklemede';
  elsif tg_table_name = 'support' then
    new.minecraft_name := current_username;
    new.status := 'Açık';
  else
    new.status := 'Beklemede';
  end if;
  return new;
end;
$$;

drop trigger if exists prepare_community_application on public.applications;
create trigger prepare_community_application before insert on public.applications
for each row execute function public.prepare_community_post();
drop trigger if exists prepare_community_support on public.support;
create trigger prepare_community_support before insert on public.support
for each row execute function public.prepare_community_post();
drop trigger if exists prepare_community_report on public.reports;
create trigger prepare_community_report before insert on public.reports
for each row execute function public.prepare_community_post();

create or replace function public.prepare_community_comment()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  current_username text;
  staff_member boolean;
begin
  if auth.uid() is null then
    raise exception 'Oturum açmanız gerekiyor.';
  end if;
  if char_length(trim(new.body)) = 0 or public.contains_public_personal_data(new.body) then
    raise exception 'Yorum boş olamaz veya kişisel bilgi içeremez.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 1));
  select username, is_admin into current_username, staff_member
  from public.profiles where id = auth.uid();
  if current_username is null then
    raise exception 'Kullanıcı profili bulunamadı.';
  end if;
  if exists (
    select 1 from public.community_comments
    where author_id = auth.uid() and created_at > now() - interval '5 seconds'
  ) then
    raise exception 'Yorum göndermeden önce biraz bekleyin.';
  end if;
  if (
    select count(*) from public.community_comments
    where author_id = auth.uid() and created_at > now() - interval '1 hour'
  ) >= 30 then
    raise exception 'Saatlik yorum sınırına ulaştınız.';
  end if;

  if new.post_type = 'applications' then
    if not exists (select 1 from public.applications where id = new.post_id and created_at > now() - interval '24 hours') then
      raise exception 'Başvuru bulunamadı veya süresi dolmuş.';
    end if;
  elsif new.post_type = 'support' then
    if not exists (select 1 from public.support where id = new.post_id and created_at > now() - interval '24 hours') then
      raise exception 'Destek mesajı bulunamadı veya süresi dolmuş.';
    end if;
  elsif new.post_type = 'reports' then
    if not exists (select 1 from public.reports where id = new.post_id and created_at > now() - interval '24 hours') then
      raise exception 'Şikâyet bulunamadı veya süresi dolmuş.';
    end if;
  else
    raise exception 'Geçersiz gönderi türü.';
  end if;

  new.author_id := auth.uid();
  new.author_name := current_username;
  new.is_staff := coalesce(staff_member, false);
  new.body := trim(new.body);
  new.created_at := now();
  return new;
end;
$$;

drop trigger if exists prepare_community_comment on public.community_comments;
create trigger prepare_community_comment before insert on public.community_comments
for each row execute function public.prepare_community_comment();

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, is_admin, username)
  values (new.id, false, 'Oyuncu-' || upper(substr(replace(new.id::text, '-', ''), 1, 12)))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

create or replace view public.community_public_posts with (security_barrier = true) as
  select 'applications'::text as post_type, id, coalesce(author_name, minecraft_name) as author_name,
    created_at, status, 'Yetkili başvurusu'::text as category, rank::text as title,
    reason::text as body, age, activity::text as activity, experience::text as experience,
    reason::text as reason, null::text as reported_player, minecraft_name::text as player_name
  from public.applications where created_at > now() - interval '24 hours'
    and not public.contains_public_personal_data(experience)
    and not public.contains_public_personal_data(reason)
union all
  select 'support'::text, id, coalesce(author_name, minecraft_name), created_at, status,
    category, category::text, description::text, null::integer, null::text, null::text,
    null::text, null::text, null::text
  from public.support where created_at > now() - interval '24 hours'
    and not public.contains_public_personal_data(description)
union all
  select 'reports'::text, id, coalesce(author_name, reported_player), created_at, status,
    category, category::text, description::text, null::integer, null::text, null::text,
    null::text, reported_player::text, null::text
  from public.reports where created_at > now() - interval '24 hours'
    and not public.contains_public_personal_data(description);

create or replace view public.community_public_comments with (security_barrier = true) as
  select c.id, c.post_type, c.post_id, c.author_name, c.is_staff, c.body, c.created_at
  from public.community_comments c
  where c.created_at > now() - interval '24 hours'
    and not public.contains_public_personal_data(c.body)
    and exists (
      select 1 from public.community_public_posts p
      where p.post_type = c.post_type and p.id = c.post_id
    );

grant select on public.community_public_posts, public.community_public_comments to anon, authenticated;
revoke all on public.applications, public.support, public.reports, public.community_comments from anon;
grant select, insert, update, delete on public.applications, public.support, public.reports, public.community_comments to authenticated;
grant select on public.profiles to authenticated;
revoke insert, update, delete on public.profiles from anon, authenticated;

drop policy if exists "applications public read" on public.applications;
drop policy if exists "applications admin read" on public.applications;
create policy "applications admin read" on public.applications for select using (public.is_admin());
drop policy if exists "applications public insert" on public.applications;
create policy "applications public insert" on public.applications for insert to authenticated
with check (auth.uid() is not null and char_length(minecraft_name) between 3 and 16
  and char_length(reason) between 1 and 600);
drop policy if exists "applications admin update" on public.applications;
create policy "applications admin update" on public.applications for update using (public.is_admin()) with check (public.is_admin());
drop policy if exists "applications admin delete" on public.applications;
create policy "applications admin delete" on public.applications for delete using (public.is_admin());

drop policy if exists "support public insert" on public.support;
create policy "support public insert" on public.support for insert to authenticated
with check (auth.uid() is not null and char_length(description) between 1 and 1000
  and (evidence_url is null or evidence_url ~* '^https?://'));
drop policy if exists "support admin read" on public.support;
create policy "support admin read" on public.support for select using (public.is_admin());
drop policy if exists "support admin delete" on public.support;
create policy "support admin delete" on public.support for delete using (public.is_admin());
drop policy if exists "support admin update" on public.support;
create policy "support admin update" on public.support for update using (public.is_admin()) with check (public.is_admin());

drop policy if exists "reports public insert" on public.reports;
create policy "reports public insert" on public.reports for insert to authenticated
with check (auth.uid() is not null and char_length(description) between 1 and 1000
  and (evidence_url is null or evidence_url ~* '^https?://'));
drop policy if exists "reports admin read" on public.reports;
create policy "reports admin read" on public.reports for select using (public.is_admin());
drop policy if exists "reports admin delete" on public.reports;
create policy "reports admin delete" on public.reports for delete using (public.is_admin());
drop policy if exists "reports admin update" on public.reports;
create policy "reports admin update" on public.reports for update using (public.is_admin()) with check (public.is_admin());

drop policy if exists "community comments admin read" on public.community_comments;
create policy "community comments admin read" on public.community_comments for select using (public.is_admin());
drop policy if exists "community comments public insert" on public.community_comments;
create policy "community comments public insert" on public.community_comments for insert to authenticated
with check (auth.uid() is not null and char_length(trim(body)) between 1 and 1000);
drop policy if exists "community comments admin update" on public.community_comments;
create policy "community comments admin update" on public.community_comments for update using (public.is_admin()) with check (public.is_admin());
drop policy if exists "community comments admin delete" on public.community_comments;
create policy "community comments admin delete" on public.community_comments for delete using (public.is_admin());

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
  delete from public.community_comments
  where created_at < now() - interval '24 hours'
    or (post_type = 'applications' and not exists (
      select 1 from public.applications where id = community_comments.post_id
        and created_at >= now() - interval '24 hours'
    ))
    or (post_type = 'support' and not exists (
      select 1 from public.support where id = community_comments.post_id
        and created_at >= now() - interval '24 hours'
    ))
    or (post_type = 'reports' and not exists (
      select 1 from public.reports where id = community_comments.post_id
        and created_at >= now() - interval '24 hours'
    ));
  delete from public.applications where created_at < now() - interval '24 hours';
  delete from public.support where created_at < now() - interval '24 hours';
  delete from public.reports where created_at < now() - interval '24 hours';
$$;
revoke execute on function public.delete_expired_applications() from public, anon, authenticated;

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
