-- MiCarroYa schema for Supabase/PostgreSQL.
-- Run in the Supabase SQL editor, then enable Email and Google auth in Authentication > Providers.
-- Keep every key in environment variables; never paste secrets into application code.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  display_name text not null default '',
  role text not null default 'seller' check (role in ('super_admin','admin','owner','management','seller')),
  session_version integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.vehicles (
  id uuid primary key default gen_random_uuid(),
  make text not null,
  model text not null,
  year integer not null check (year between 1900 and 2100),
  condition text not null default 'Used',
  purchase_price numeric(12,2) not null default 0,
  sale_price numeric(12,2) not null default 0,
  commission_percent numeric(5,2) not null default 0 check (commission_percent between 0 and 100),
  seller_id uuid references public.profiles(id) on delete set null,
  seller_name text not null default '',
  visible boolean not null default true,
  status text not null default 'available' check (status in ('available','sold')),
  deleted boolean not null default false,
  images text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  actor uuid references public.profiles(id) on delete set null,
  actor_email text not null default '',
  action text not null,
  entity text not null,
  entity_id text not null,
  details text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists vehicles_visible_idx on public.vehicles (visible, deleted, status);
create index if not exists vehicles_seller_idx on public.vehicles (seller_id);
create index if not exists audit_log_created_idx on public.audit_log (created_at desc);

insert into storage.buckets (id, name, public)
values ('vehicle-images', 'vehicle-images', true)
on conflict (id) do nothing;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, display_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'display_name', ''),
    'seller'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.is_admin()
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and p.role in ('super_admin','admin','owner')
  );
$$;

create or replace function public.is_editor()
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and p.role in ('super_admin','admin','owner','management')
  );
$$;

create or replace function public.can_set_commissions()
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and p.role in ('super_admin','admin','owner')
  );
$$;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.enforce_profile_self_rules()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() = old.id and (
    new.role is distinct from old.role or
    new.session_version is distinct from old.session_version or
    new.email is distinct from old.email
  ) then
    raise exception 'No puedes cambiar tu propio rol, versión de sesión o correo';
  end if;
  if new.role is distinct from old.role then
    new.session_version := old.session_version + 1;
  end if;
  return new;
end;
$$;

create or replace function public.enforce_commission_rules()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if new.commission_percent <> 0 and not public.can_set_commissions() then
      raise exception 'Solo Propietario, Admin o Super Admin pueden fijar comisiones';
    end if;
  elsif new.commission_percent is distinct from old.commission_percent
        and not public.can_set_commissions() then
    raise exception 'Solo Propietario, Admin o Super Admin pueden fijar comisiones';
  end if;
  return new;
end;
$$;

drop trigger if exists vehicles_touch_updated_at on public.vehicles;
create trigger vehicles_touch_updated_at
  before update on public.vehicles
  for each row execute function public.touch_updated_at();

drop trigger if exists vehicles_commission_guard on public.vehicles;
create trigger vehicles_commission_guard
  before insert or update on public.vehicles
  for each row execute function public.enforce_commission_rules();

drop trigger if exists profiles_self_guard on public.profiles;
create trigger profiles_self_guard
  before update on public.profiles
  for each row execute function public.enforce_profile_self_rules();

alter table public.profiles enable row level security;
alter table public.vehicles enable row level security;
alter table public.audit_log enable row level security;

drop policy if exists "profiles readable by authenticated" on public.profiles;
create policy "profiles readable by authenticated"
  on public.profiles for select
  to authenticated
  using (true);

drop policy if exists "profiles self update" on public.profiles;
create policy "profiles self update"
  on public.profiles for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

drop policy if exists "profiles admins update" on public.profiles;
create policy "profiles admins update"
  on public.profiles for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "profiles admins delete" on public.profiles;
create policy "profiles admins delete"
  on public.profiles for delete
  to authenticated
  using (public.is_admin());

drop policy if exists "vehicles public read" on public.vehicles;
create policy "vehicles public read"
  on public.vehicles for select
  using (visible and not deleted);

drop policy if exists "vehicles authenticated read all" on public.vehicles;
create policy "vehicles authenticated read all"
  on public.vehicles for select
  to authenticated
  using (true);

drop policy if exists "vehicles editors insert" on public.vehicles;
create policy "vehicles editors insert"
  on public.vehicles for insert
  to authenticated
  with check (public.is_editor());

drop policy if exists "vehicles sellers insert" on public.vehicles;
create policy "vehicles sellers insert"
  on public.vehicles for insert
  to authenticated
  with check (seller_id = auth.uid());

drop policy if exists "vehicles editors update" on public.vehicles;
create policy "vehicles editors update"
  on public.vehicles for update
  to authenticated
  using (public.is_editor())
  with check (public.is_editor());

drop policy if exists "vehicles sellers update" on public.vehicles;
create policy "vehicles sellers update"
  on public.vehicles for update
  to authenticated
  using (seller_id = auth.uid())
  with check (seller_id = auth.uid());

drop policy if exists "vehicles admins delete" on public.vehicles;
create policy "vehicles admins delete"
  on public.vehicles for delete
  to authenticated
  using (public.is_admin());

drop policy if exists "audit admins read" on public.audit_log;
create policy "audit admins read"
  on public.audit_log for select
  to authenticated
  using (public.is_admin() or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'management'));

drop policy if exists "audit authenticated insert" on public.audit_log;
create policy "audit authenticated insert"
  on public.audit_log for insert
  to authenticated
  with check (actor = auth.uid());

drop policy if exists "vehicle images public read" on storage.objects;
create policy "vehicle images public read"
  on storage.objects for select
  using (bucket_id = 'vehicle-images');

drop policy if exists "vehicle images authenticated upload" on storage.objects;
create policy "vehicle images authenticated upload"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'vehicle-images');

drop policy if exists "vehicle images owner delete" on storage.objects;
create policy "vehicle images owner delete"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'vehicle-images' and owner = auth.uid()::text);

-- Promote the first real account after it signs up:
-- update public.profiles set role = 'super_admin' where email = 'you@example.com';
