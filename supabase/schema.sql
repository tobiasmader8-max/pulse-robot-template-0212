-- Spraylog – Datenbankschema für Supabase
-- Im Supabase-Dashboard unter "SQL Editor" einfügen und einmal ausführen.

-- ---------------------------------------------------------------- Tabellen

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null check (char_length(username) between 1 and 30),
  created_at timestamptz not null default now()
);

create table public.walls (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  image_path text not null,
  width integer not null check (width > 0),
  height integer not null check (height > 0),
  created_by uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.boulders (
  id uuid primary key default gen_random_uuid(),
  wall_id uuid not null references public.walls (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  grade text not null,
  description text not null default '',
  holds jsonb not null default '[]'::jsonb,
  created_by uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.ascents (
  id uuid primary key default gen_random_uuid(),
  boulder_id uuid not null references public.boulders (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  style text not null check (style in ('flash', 'top', 'project')),
  attempts integer check (attempts is null or attempts > 0),
  notes text not null default '',
  climbed_at date not null default current_date,
  created_at timestamptz not null default now()
);

create index boulders_wall_id_idx on public.boulders (wall_id, created_at desc);
create index boulders_created_by_idx on public.boulders (created_by);
create index walls_created_by_idx on public.walls (created_by);
create index ascents_boulder_id_idx on public.ascents (boulder_id);
create index ascents_user_id_idx on public.ascents (user_id, climbed_at desc);

-- ------------------------------------------- Profil bei Registrierung anlegen

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, username)
  values (
    new.id,
    left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'username'), ''), nullif(split_part(new.email, '@', 1), ''), 'Kletterer'), 30)
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ------------------------------------------------------- Zugriffsregeln (RLS)
-- Alle angemeldeten Nutzer dürfen alles lesen; ändern/löschen nur die eigenen Einträge.

alter table public.profiles enable row level security;
alter table public.walls enable row level security;
alter table public.boulders enable row level security;
alter table public.ascents enable row level security;

create policy "profiles_read" on public.profiles for select to authenticated using (true);
create policy "profiles_update_own" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "walls_read" on public.walls for select to authenticated using (true);
create policy "walls_insert_own" on public.walls for insert to authenticated
  with check (created_by = (select auth.uid()));
create policy "walls_update_own" on public.walls for update to authenticated
  using (created_by = (select auth.uid())) with check (created_by = (select auth.uid()));
create policy "walls_delete_own" on public.walls for delete to authenticated
  using (created_by = (select auth.uid()));

create policy "boulders_read" on public.boulders for select to authenticated using (true);
create policy "boulders_insert_own" on public.boulders for insert to authenticated
  with check (created_by = (select auth.uid()));
create policy "boulders_update_own" on public.boulders for update to authenticated
  using (created_by = (select auth.uid())) with check (created_by = (select auth.uid()));
create policy "boulders_delete_own" on public.boulders for delete to authenticated
  using (created_by = (select auth.uid()));

create policy "ascents_read" on public.ascents for select to authenticated using (true);
create policy "ascents_insert_own" on public.ascents for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "ascents_update_own" on public.ascents for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "ascents_delete_own" on public.ascents for delete to authenticated
  using (user_id = (select auth.uid()));

-- ------------------------------------------------------ Speicher für Wandfotos

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('walls', 'walls', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']);

create policy "wall_images_upload_own" on storage.objects for insert to authenticated
  with check (bucket_id = 'walls' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "wall_images_delete_own" on storage.objects for delete to authenticated
  using (bucket_id = 'walls' and (storage.foldername(name))[1] = (select auth.uid())::text);
