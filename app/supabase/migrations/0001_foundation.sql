-- ============================================================================
-- MiCarroYa · 0001 · Fundamentos
-- Roles, perfiles, auditoría y funciones de autorización.
--
-- Ejecutar en orden con el SQL Editor de Supabase o con `supabase db push`.
-- Requiere que `auth.users` exista (lo crea Supabase Auth).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Tipos enumerados
-- ----------------------------------------------------------------------------

do $$
begin
  create type public.user_role as enum (
    'super_admin', -- desarrollador / infraestructura
    'owner',       -- dueño del negocio (máximo 1)
    'admin',       -- socio (máximo 1)
    'management',  -- administración
    'seller',      -- vendedor interno
    'customer'     -- comprador / vendedor particular del marketplace
  );
exception
  when duplicate_object then null;
end $$;

do $$
begin
  create type public.vehicle_condition as enum ('new', 'used', 'certified');
exception
  when duplicate_object then null;
end $$;

do $$
begin
  create type public.vehicle_status as enum ('draft', 'available', 'reserved', 'sold', 'archived');
exception
  when duplicate_object then null;
end $$;

do $$
begin
  create type public.transmission_type as enum ('manual', 'automatic', 'tiptronic', 'cvt', 'unknown');
exception
  when duplicate_object then null;
end $$;

do $$
begin
  create type public.submission_status as enum (
    'draft',
    'submitted',
    'under_review',
    'approved',
    'rejected',
    'published',
    'withdrawn'
  );
exception
  when duplicate_object then null;
end $$;

do $$
begin
  create type public.lead_type as enum ('seller', 'finance', 'insurance', 'service', 'safe', 'contact');
exception
  when duplicate_object then null;
end $$;

do $$
begin
  create type public.lead_status as enum ('new', 'contacted', 'qualified', 'won', 'lost', 'spam');
exception
  when duplicate_object then null;
end $$;

do $$
begin
  create type public.document_type as enum ('soat', 'property_card', 'id_card', 'inspection', 'other');
exception
  when duplicate_object then null;
end $$;

do $$
begin
  create type public.commission_status as enum ('pending', 'approved', 'paid', 'void');
exception
  when duplicate_object then null;
end $$;

do $$
begin
  create type public.content_status as enum ('draft', 'published', 'archived');
exception
  when duplicate_object then null;
end $$;

-- ----------------------------------------------------------------------------
-- 2. Perfiles
-- ----------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null default '',
  display_name text not null default '',
  phone text,
  role public.user_role not null default 'customer',
  -- Permite que dueño/desarrollador/equipo compre y venda como particular.
  marketplace_enabled boolean not null default false,
  -- Se incrementa al cambiar el rol: invalida sesiones ya emitidas.
  session_version integer not null default 0,
  is_active boolean not null default true,
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists profiles_email_lower_key
  on public.profiles (lower(email))
  where email <> '';

-- Solo puede existir un `admin` (socio) y un `owner` (dueño).
create unique index if not exists profiles_single_admin
  on public.profiles (role)
  where role = 'admin';

create unique index if not exists profiles_single_owner
  on public.profiles (role)
  where role = 'owner';

create index if not exists profiles_role_idx on public.profiles (role);
create index if not exists profiles_active_idx on public.profiles (is_active) where is_active;

-- Perfil automático al registrarse. Todo registro nace como `customer`;
-- el equipo interno se asigna después desde el panel (nunca por auto-registro).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.profiles (id, email, display_name, phone, role)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'display_name', ''),
    nullif(new.raw_user_meta_data ->> 'phone', ''),
    'customer'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ----------------------------------------------------------------------------
-- 3. Auditoría
-- ----------------------------------------------------------------------------

create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  actor uuid references public.profiles (id) on delete set null,
  actor_email text,
  actor_role public.user_role,
  action text not null,
  entity text not null,
  entity_id text,
  details text,
  diff jsonb,
  source text not null default 'app',
  ip inet,
  user_agent text,
  created_at timestamptz not null default now()
);

create index if not exists audit_log_created_idx on public.audit_log (created_at desc);
create index if not exists audit_log_entity_idx on public.audit_log (entity, entity_id);
create index if not exists audit_log_actor_idx on public.audit_log (actor, created_at desc);

-- ----------------------------------------------------------------------------
-- 4. Funciones de autorización
--    Son `security definer` para que las políticas RLS puedan consultar el
--    perfil sin quedar atrapadas por la propia RLS de `profiles`.
-- ----------------------------------------------------------------------------

create or replace function public.current_role()
returns public.user_role
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p.role
  from public.profiles p
  where p.id = auth.uid()
    and p.is_active
  limit 1;
$$;

create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.current_role() = 'super_admin';
$$;

-- Personal del negocio (puede existir sin acceso al marketplace).
create or replace function public.is_business_staff()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.current_role() in ('super_admin', 'owner', 'admin', 'management', 'seller');
$$;

create or replace function public.can_manage_team()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.current_role() in ('super_admin', 'owner', 'admin');
$$;

create or replace function public.can_set_commissions()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.current_role() in ('super_admin', 'owner', 'admin');
$$;

create or replace function public.can_edit_vehicles()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.current_role() in ('super_admin', 'owner', 'admin', 'management');
$$;

create or replace function public.can_edit_content()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.current_role() in ('super_admin', 'owner', 'admin');
$$;

create or replace function public.can_view_audit()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.current_role() in ('super_admin', 'owner', 'admin', 'management');
$$;

-- ----------------------------------------------------------------------------
-- 5. Utilidades de actualización
-- ----------------------------------------------------------------------------

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists profiles_touch_updated_at on public.profiles;
create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function public.touch_updated_at();

-- ----------------------------------------------------------------------------
-- 6. Reglas de perfiles
--    - Nadie puede ascenderse a sí mismo.
--    - Solo el Super Admin crea dueños y super admins.
--    - El Dueño puede designar al único Admin (el índice único lo garantiza).
--    - Administración solo puede gestionar vendedores.
--    - El rol siempre invalida la sesión (session_version + 1).
-- ----------------------------------------------------------------------------

create or replace function public.enforce_profile_guard()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  actor public.user_role;
begin
  new.email := lower(coalesce(new.email, ''));

  -- Service role / SQL Editor: sin JWT. Se permite la operación de sistema.
  if auth.uid() is null then
    if new.role is distinct from old.role then
      new.session_version := old.session_version + 1;
    end if;
    return new;
  end if;

  if new.email is distinct from old.email then
    raise exception 'El correo solo se cambia desde Auth.';
  end if;

  if new.session_version is distinct from old.session_version then
    raise exception 'La versión de sesión solo la cambia el sistema.';
  end if;

  -- Cada persona puede editar su nombre, teléfono y su participación en el
  -- marketplace. El rol y el estado solo los cambia el equipo autorizado.
  if auth.uid() = old.id then
    if new.role is distinct from old.role
       or new.is_active is distinct from old.is_active then
      raise exception 'No puedes cambiar tu rol ni el estado de tu cuenta.';
    end if;
    if not new.is_active then
      raise exception 'No puedes desactivar tu propia cuenta.';
    end if;
    return new;
  end if;

  actor := public.current_role();

  if actor is null or actor not in ('super_admin', 'owner', 'admin', 'management') then
    raise exception 'No tienes permiso para modificar perfiles.';
  end if;

  if new.role is distinct from old.role then
    if actor = 'management' and new.role <> 'seller' then
      raise exception 'Administración solo puede asignar el rol Vendedor.';
    end if;

    if new.role in ('super_admin', 'owner') and actor <> 'super_admin' then
      raise exception 'Solo el Super Admin puede asignar ese rol.';
    end if;

    if new.role = 'admin' and actor not in ('super_admin', 'owner') then
      raise exception 'Solo el Dueño o el Super Admin pueden designar al Admin.';
    end if;

    if old.role in ('super_admin', 'owner') and actor <> 'super_admin' then
      raise exception 'No puedes modificar una cuenta de Dueño o Super Admin.';
    end if;

    if old.role = 'admin' and actor not in ('super_admin', 'owner') then
      raise exception 'No puedes modificar la cuenta del Admin.';
    end if;

    new.session_version := old.session_version + 1;
  end if;

  if new.is_active is distinct from old.is_active and actor = 'management' then
    raise exception 'Administración no puede activar ni desactivar cuentas.';
  end if;

  return new;
end;
$$;

drop trigger if exists profiles_guard on public.profiles;
create trigger profiles_guard
  before update on public.profiles
  for each row execute function public.enforce_profile_guard();

-- ----------------------------------------------------------------------------
-- 7. Auditoría automática a nivel de base de datos
--    Cubre también cambios hechos con service role o desde el SQL Editor.
-- ----------------------------------------------------------------------------

create or replace function public.write_audit_row()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  before_row jsonb;
  after_row jsonb;
  changed jsonb;
  actor uuid := auth.uid();
begin
  before_row := case when tg_op = 'INSERT' then '{}'::jsonb else to_jsonb(old) end;
  after_row := case when tg_op = 'DELETE' then '{}'::jsonb else to_jsonb(new) end;

  if tg_op = 'UPDATE' then
    select coalesce(jsonb_object_agg(n.key, n.value), '{}'::jsonb)
      into changed
      from jsonb_each(after_row) n
      where before_row -> n.key is distinct from n.value;
  else
    changed := case when tg_op = 'INSERT' then after_row else before_row end;
  end if;

  -- No guardamos vectores ni ruido de actualización.
  changed := changed - 'search_vector' - 'updated_at';

  insert into public.audit_log (
    actor, actor_email, actor_role, action, entity, entity_id, diff, source
  )
  values (
    actor,
    (select p.email from public.profiles p where p.id = actor),
    public.current_role(),
    lower(tg_op),
    tg_table_name,
    coalesce(after_row ->> 'id', before_row ->> 'id', after_row ->> 'vehicle_id'),
    changed,
    'trigger'
  );

  return coalesce(new, old);
end;
$$;

drop trigger if exists profiles_audit on public.profiles;
create trigger profiles_audit
  after insert or update or delete on public.profiles
  for each row execute function public.write_audit_row();
