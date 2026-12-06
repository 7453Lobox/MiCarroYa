-- ============================================================================
-- MiCarroYa - Esquema completo para Supabase
--
-- ARCHIVO GENERADO. No lo edites a mano:
--   node scripts/bundle-sql.mjs
--
-- Uso: Supabase Dashboard -> SQL Editor -> New query -> pegar todo -> Run.
-- Aplica las migraciones en este orden:
--   1. 0001_foundation.sql
--   2. 0002_vehicles.sql
--   3. 0003_marketplace.sql
--   4. 0004_content_settings.sql
--   5. 0005_rls.sql
--   6. 0006_storage.sql
--   7. 0007_views.sql
--
-- Tablas, tipos e indices usan IF NOT EXISTS; las policies de 0005 y 0006
-- se crean una sola vez, asi que una segunda ejecucion fallara (esperado).
-- ============================================================================


-- ############################################################################
-- # 01 / 7 - 0001_foundation.sql
-- ############################################################################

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


-- ############################################################################
-- # 02 / 7 - 0002_vehicles.sql
-- ############################################################################

-- ============================================================================
-- MiCarroYa · 0002 · Vehículos
-- Inventario público, datos financieros privados e imágenes.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Vehículos (datos publicables)
-- ----------------------------------------------------------------------------

create table if not exists public.vehicles (
  id uuid primary key default gen_random_uuid(),
  slug text not null,
  make text not null,
  model text not null,
  version text not null default '',
  year integer not null check (year between 1900 and 2100),
  condition public.vehicle_condition not null default 'used',
  status public.vehicle_status not null default 'draft',
  visible boolean not null default false,
  featured boolean not null default false,

  sale_price numeric(14, 2) not null default 0 check (sale_price >= 0),
  previous_price numeric(14, 2) check (previous_price is null or previous_price >= 0),

  mileage_km integer check (mileage_km is null or mileage_km >= 0),
  transmission public.transmission_type not null default 'unknown',
  fuel text not null default '',
  engine_cc integer check (engine_cc is null or engine_cc between 0 and 20000),
  body_type text not null default '',
  color text not null default '',
  doors smallint check (doors is null or doors between 1 and 8),
  seats smallint check (seats is null or seats between 1 and 60),
  drivetrain text not null default '',
  armoring smallint check (armoring is null or armoring between 0 and 10),
  airbags smallint check (airbags is null or airbags between 0 and 20),
  abs boolean not null default false,
  power_windows smallint check (power_windows is null or power_windows between 0 and 8),
  reverse_camera boolean not null default false,
  air_conditioning boolean not null default false,
  upholstery text not null default '',
  soat text not null default '',

  seller_id uuid references public.profiles (id) on delete set null,
  seller_name text not null default '',

  description_es text not null default '',
  description_en text not null default '',
  seo_title_es text not null default '',
  seo_title_en text not null default '',
  seo_description_es text not null default '',
  seo_description_en text not null default '',

  source text not null default 'manual',
  source_url text not null default '',
  published_at timestamptz,
  sold_at timestamptz,

  -- Caché de lectura para el frontend. La fuente preferida es vehicle_images;
  -- el trigger `vehicle_images_sync_cache` la mantiene sincronizada.
  images text[] not null default '{}',

  deleted boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  search_vector tsvector generated always as (
    to_tsvector(
      'simple',
      coalesce(make, '') || ' ' ||
      coalesce(model, '') || ' ' ||
      coalesce(version, '') || ' ' ||
      coalesce(year::text, '') || ' ' ||
      coalesce(color, '') || ' ' ||
      coalesce(body_type, '') || ' ' ||
      coalesce(description_es, '')
    )
  ) stored
);

create unique index if not exists vehicles_slug_key on public.vehicles (slug);
create index if not exists vehicles_public_idx
  on public.vehicles (status, visible, deleted, published_at desc);
create index if not exists vehicles_make_idx on public.vehicles (make, model);
create index if not exists vehicles_price_idx on public.vehicles (sale_price);
create index if not exists vehicles_year_idx on public.vehicles (year desc);
create index if not exists vehicles_seller_idx on public.vehicles (seller_id);
create index if not exists vehicles_updated_idx on public.vehicles (updated_at desc);
create index if not exists vehicles_search_idx on public.vehicles using gin (search_vector);

-- ----------------------------------------------------------------------------
-- 2. Datos financieros y privados
--    No viven en `vehicles` para que Management/Seller no puedan leerlos
--    incluso con una consulta directa a la API.
-- ----------------------------------------------------------------------------

create table if not exists public.vehicle_private (
  vehicle_id uuid primary key references public.vehicles (id) on delete cascade,
  purchase_price numeric(14, 2) not null default 0 check (purchase_price >= 0),
  commission_percent numeric(5, 2) not null default 0 check (commission_percent between 0 and 100),
  plate text not null default '',
  vin text not null default '',
  owner_name text not null default '',
  owner_document text not null default '',
  purchase_notes text not null default '',
  internal_notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);

drop trigger if exists vehicle_private_touch_updated_at on public.vehicle_private;
create trigger vehicle_private_touch_updated_at
  before update on public.vehicle_private
  for each row execute function public.touch_updated_at();

-- ----------------------------------------------------------------------------
-- 3. Imágenes
-- ----------------------------------------------------------------------------

create table if not exists public.vehicle_images (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles (id) on delete cascade,
  storage_path text,
  url text not null,
  alt_es text not null default '',
  alt_en text not null default '',
  sort_order integer not null default 0,
  is_cover boolean not null default false,
  width integer,
  height integer,
  bytes bigint,
  created_at timestamptz not null default now(),
  unique (vehicle_id, url)
);

create index if not exists vehicle_images_vehicle_idx
  on public.vehicle_images (vehicle_id, sort_order, created_at);
create unique index if not exists vehicle_images_one_cover
  on public.vehicle_images (vehicle_id)
  where is_cover;

-- ----------------------------------------------------------------------------
-- 4. Slug y reglas de vehículos
-- ----------------------------------------------------------------------------

create or replace function public.slugify(value text)
returns text
language sql
immutable
set search_path = public, pg_temp
as $$
  select trim(both '-' from regexp_replace(
    translate(
      lower(coalesce(value, '')),
      'áàäâãéèëêíìïîóòöôõúùüûñç',
      'aaaaaeeeeiiiiooooouuuunc'
    ),
    '[^a-z0-9]+',
    '-',
    'g'
  ));
$$;

create or replace function public.set_vehicle_slug()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  base text;
  candidate text;
  suffix integer := 1;
begin
  if new.slug is null or btrim(new.slug) = '' then
    base := public.slugify(
      concat_ws(' ', new.make, new.model, nullif(new.version, ''), new.year::text)
    );
    if base = '' then
      base := 'vehiculo';
    end if;

    candidate := base;
    while exists (
      select 1 from public.vehicles
      where slug = candidate
        and id <> new.id
    ) loop
      suffix := suffix + 1;
      candidate := base || '-' || suffix;
    end loop;

    new.slug := candidate;
  else
    new.slug := public.slugify(new.slug);
  end if;

  return new;
end;
$$;

drop trigger if exists vehicles_set_slug on public.vehicles;
create trigger vehicles_set_slug
  before insert or update of slug, make, model, version, year on public.vehicles
  for each row execute function public.set_vehicle_slug();

create or replace function public.enforce_vehicle_guard()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  actor public.user_role;
begin
  actor := public.current_role();

  if auth.uid() is not null then
    if tg_op = 'INSERT' then
      if not public.can_edit_vehicles() then
        if actor <> 'seller' or new.seller_id is distinct from auth.uid() then
          raise exception 'No puedes crear vehículos en el inventario.';
        end if;
      end if;
    else
      if new.deleted is distinct from old.deleted and not public.can_manage_team() then
        raise exception 'Solo Dueño, Admin o Super Admin pueden eliminar vehículos.';
      end if;

      if new.seller_id is distinct from old.seller_id and not public.can_manage_team() then
        raise exception 'Solo Dueño, Admin o Super Admin pueden reasignar el vendedor.';
      end if;
    end if;

    if not public.can_edit_vehicles() and actor <> 'seller' then
      raise exception 'Tu rol no puede editar el inventario.';
    end if;

    new.updated_by := auth.uid();
    if tg_op = 'INSERT' then
      new.created_by := auth.uid();
    end if;
  end if;

  if new.deleted then
    new.visible := false;
  end if;

  if new.status = 'draft' then
    new.visible := false;
  end if;

  if new.visible and new.status in ('available', 'sold') and new.published_at is null then
    new.published_at := now();
  end if;

  if new.status = 'sold' then
    if tg_op = 'INSERT' then
      new.sold_at := coalesce(new.sold_at, now());
    elsif old.status is distinct from 'sold' then
      new.sold_at := coalesce(new.sold_at, now());
    end if;
  else
    new.sold_at := null;
  end if;

  return new;
end;
$$;

drop trigger if exists vehicles_guard on public.vehicles;
create trigger vehicles_guard
  before insert or update on public.vehicles
  for each row execute function public.enforce_vehicle_guard();

drop trigger if exists vehicles_touch_updated_at on public.vehicles;
create trigger vehicles_touch_updated_at
  before update on public.vehicles
  for each row execute function public.touch_updated_at();

-- Precio de compra y comisión: solo Dueño, Admin o Super Admin.
create or replace function public.enforce_vehicle_private_guard()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is not null and not public.can_set_commissions() then
    raise exception 'Solo Dueño, Admin o Super Admin pueden editar precios de compra y comisiones.';
  end if;

  if auth.uid() is not null then
    new.updated_by := auth.uid();
  end if;

  return new;
end;
$$;

drop trigger if exists vehicle_private_guard on public.vehicle_private;
create trigger vehicle_private_guard
  before insert or update on public.vehicle_private
  for each row execute function public.enforce_vehicle_private_guard();

-- Mantiene vehicles.images como caché ordenada de vehicle_images.
create or replace function public.sync_vehicle_image_cache()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  target uuid;
begin
  target := coalesce(new.vehicle_id, old.vehicle_id);

  update public.vehicles v
     set images = coalesce((
       select array_agg(i.url order by i.is_cover desc, i.sort_order, i.created_at)
       from public.vehicle_images i
       where i.vehicle_id = target
     ), '{}')
   where v.id = target;

  return coalesce(new, old);
end;
$$;

drop trigger if exists vehicle_images_sync_cache on public.vehicle_images;
create trigger vehicle_images_sync_cache
  after insert or update or delete on public.vehicle_images
  for each row execute function public.sync_vehicle_image_cache();

-- ----------------------------------------------------------------------------
-- 5. Auditoría
-- ----------------------------------------------------------------------------

drop trigger if exists vehicles_audit on public.vehicles;
create trigger vehicles_audit
  after insert or update or delete on public.vehicles
  for each row execute function public.write_audit_row();

drop trigger if exists vehicle_private_audit on public.vehicle_private;
create trigger vehicle_private_audit
  after insert or update or delete on public.vehicle_private
  for each row execute function public.write_audit_row();


-- ############################################################################
-- # 03 / 7 - 0003_marketplace.sql
-- ############################################################################

-- ============================================================================
-- MiCarroYa · 0003 · Marketplace
-- Solicitudes de venta, documentos, leads y comisiones.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Solicitudes de venta (flujo del vendedor particular)
-- ----------------------------------------------------------------------------

create table if not exists public.seller_submissions (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.profiles (id) on delete cascade,
  status public.submission_status not null default 'draft',

  contact_name text not null default '',
  contact_email text not null default '',
  contact_phone text not null default '',
  city text not null default 'Barranquilla',

  make text not null default '',
  model text not null default '',
  version text not null default '',
  year integer check (year is null or year between 1900 and 2100),
  mileage_km integer check (mileage_km is null or mileage_km >= 0),
  transmission public.transmission_type not null default 'unknown',
  fuel text not null default '',
  engine_cc integer check (engine_cc is null or engine_cc between 0 and 20000),
  body_type text not null default '',
  color text not null default '',
  doors smallint check (doors is null or doors between 1 and 8),
  plate text not null default '',
  asking_price numeric(14, 2) check (asking_price is null or asking_price >= 0),
  description text not null default '',
  has_liens boolean not null default false,
  soat_until date,

  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  review_notes text not null default '',
  rejection_reason text not null default '',
  published_vehicle_id uuid references public.vehicles (id) on delete set null,

  pdf_path text,
  pdf_generated_at timestamptz,
  whatsapp_sent_at timestamptz,

  consent boolean not null default false,
  consent_at timestamptz,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists seller_submissions_seller_idx
  on public.seller_submissions (seller_id, created_at desc);
create index if not exists seller_submissions_status_idx
  on public.seller_submissions (status, created_at desc);
create index if not exists seller_submissions_review_idx
  on public.seller_submissions (status, created_at)
  where status in ('submitted', 'under_review');

drop trigger if exists seller_submissions_touch_updated_at on public.seller_submissions;
create trigger seller_submissions_touch_updated_at
  before update on public.seller_submissions
  for each row execute function public.touch_updated_at();

create table if not exists public.submission_images (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.seller_submissions (id) on delete cascade,
  storage_path text not null,
  url text,
  mime_type text not null default '',
  bytes bigint check (bytes is null or bytes >= 0),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (submission_id, storage_path)
);

create index if not exists submission_images_submission_idx
  on public.submission_images (submission_id, sort_order, created_at);

create table if not exists public.submission_documents (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.seller_submissions (id) on delete cascade,
  document_type public.document_type not null default 'other',
  storage_path text not null,
  file_name text not null default '',
  mime_type text not null default '',
  bytes bigint check (bytes is null or bytes >= 0),
  uploaded_at timestamptz not null default now(),
  unique (submission_id, storage_path)
);

create index if not exists submission_documents_submission_idx
  on public.submission_documents (submission_id, document_type);

-- Reglas: el vendedor solo mueve su solicitud mientras está en borrador o
-- enviada. Aprobar, rechazar o publicar es exclusivo del equipo revisor.
create or replace function public.enforce_submission_guard()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  actor public.user_role;
  reviewer boolean;
begin
  actor := public.current_role();
  reviewer := coalesce(actor in ('super_admin', 'owner', 'admin', 'management'), false);

  if auth.uid() is null then
    if tg_op = 'UPDATE' then
      if new.consent and not old.consent then
        new.consent_at := coalesce(new.consent_at, now());
      end if;
      if new.status is distinct from old.status
         and new.status in ('approved', 'rejected', 'published') then
        new.reviewed_by := coalesce(new.reviewed_by, auth.uid());
        new.reviewed_at := coalesce(new.reviewed_at, now());
      end if;
    elsif new.consent then
      new.consent_at := coalesce(new.consent_at, now());
    end if;
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.seller_id is distinct from auth.uid() and not reviewer then
      raise exception 'Solo puedes crear solicitudes a tu nombre.';
    end if;
    if not reviewer and new.status not in ('draft', 'submitted') then
      raise exception 'Una solicitud nueva solo puede quedar en borrador o enviada.';
    end if;
    if new.consent then
      new.consent_at := coalesce(new.consent_at, now());
    end if;
    return new;
  end if;

  -- Dueño de la solicitud, sin rol revisor: límites estrictos.
  if old.seller_id = auth.uid() and not reviewer then
    if new.seller_id is distinct from old.seller_id then
      raise exception 'No puedes transferir una solicitud.';
    end if;
    if new.status not in ('draft', 'submitted', 'withdrawn') then
      raise exception 'No puedes aprobar, rechazar ni publicar solicitudes.';
    end if;
    if new.reviewed_by is distinct from old.reviewed_by
       or new.reviewed_at is distinct from old.reviewed_at
       or new.published_vehicle_id is distinct from old.published_vehicle_id
       or new.pdf_path is distinct from old.pdf_path
       or new.whatsapp_sent_at is distinct from old.whatsapp_sent_at then
      raise exception 'Ese campo lo controla el equipo de MiCarroYa.';
    end if;
  end if;

  if new.status is distinct from old.status
     and new.status in ('approved', 'rejected', 'published') then
    if not reviewer then
      raise exception 'Solo el equipo revisor puede aprobar, rechazar o publicar.';
    end if;
    new.reviewed_by := auth.uid();
    new.reviewed_at := now();
  end if;

  if new.consent and not old.consent then
    new.consent_at := now();
  end if;

  return new;
end;
$$;

drop trigger if exists seller_submissions_guard on public.seller_submissions;
create trigger seller_submissions_guard
  before insert or update on public.seller_submissions
  for each row execute function public.enforce_submission_guard();

drop trigger if exists seller_submissions_audit on public.seller_submissions;
create trigger seller_submissions_audit
  after insert or update or delete on public.seller_submissions
  for each row execute function public.write_audit_row();

-- ----------------------------------------------------------------------------
-- 2. Leads
-- ----------------------------------------------------------------------------

create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  lead_type public.lead_type not null default 'contact',
  locale text not null default 'es' check (locale in ('es', 'en')),
  name text not null,
  phone text not null,
  email text,
  city text,
  vehicle text,
  vehicle_id uuid references public.vehicles (id) on delete set null,
  submission_id uuid references public.seller_submissions (id) on delete set null,
  amount text,
  message text,
  consent boolean not null default false,
  consent_at timestamptz,
  source text not null default 'website',
  user_agent text,
  ip inet,
  status public.lead_status not null default 'new',
  assigned_to uuid references public.profiles (id) on delete set null,
  customer_id uuid references public.profiles (id) on delete set null,
  internal_notes text not null default '',
  contacted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists leads_status_idx on public.leads (status, created_at desc);
create index if not exists leads_type_idx on public.leads (lead_type, created_at desc);
create index if not exists leads_assigned_idx on public.leads (assigned_to, status);
create index if not exists leads_customer_idx on public.leads (customer_id, created_at desc);
create index if not exists leads_created_idx on public.leads (created_at desc);

drop trigger if exists leads_touch_updated_at on public.leads;
create trigger leads_touch_updated_at
  before update on public.leads
  for each row execute function public.touch_updated_at();

create or replace function public.enforce_lead_guard()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  actor public.user_role;
begin
  actor := public.current_role();

  if auth.uid() is null then
    if tg_op = 'UPDATE' then
      if new.consent and not old.consent then
        new.consent_at := coalesce(new.consent_at, now());
      end if;
    elsif new.consent then
      new.consent_at := coalesce(new.consent_at, now());
    end if;
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.customer_id is distinct from auth.uid()
       and actor not in ('super_admin', 'owner', 'admin', 'management') then
      raise exception 'Solo puedes crear leads a tu nombre.';
    end if;
    if new.consent then
      new.consent_at := coalesce(new.consent_at, now());
    end if;
    return new;
  end if;

  if actor not in ('super_admin', 'owner', 'admin', 'management')
     and old.assigned_to is distinct from auth.uid() then
    raise exception 'No puedes modificar este lead.';
  end if;

  if new.status in ('contacted', 'qualified', 'won', 'lost')
     and old.status = 'new'
     and new.contacted_at is null then
    new.contacted_at := now();
  end if;

  if new.consent and not old.consent then
    new.consent_at := now();
  end if;

  return new;
end;
$$;

drop trigger if exists leads_guard on public.leads;
create trigger leads_guard
  before insert or update on public.leads
  for each row execute function public.enforce_lead_guard();

drop trigger if exists leads_audit on public.leads;
create trigger leads_audit
  after insert or update or delete on public.leads
  for each row execute function public.write_audit_row();

-- ----------------------------------------------------------------------------
-- 3. Comisiones
-- ----------------------------------------------------------------------------

create table if not exists public.commissions (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid references public.vehicles (id) on delete set null,
  seller_id uuid references public.profiles (id) on delete set null,
  sale_price numeric(14, 2) not null default 0 check (sale_price >= 0),
  purchase_price numeric(14, 2) not null default 0 check (purchase_price >= 0),
  commission_percent numeric(5, 2) not null default 0 check (commission_percent between 0 and 100),
  commission_amount numeric(14, 2) generated always as (
    round(sale_price * commission_percent / 100, 2)
  ) stored,
  status public.commission_status not null default 'pending',
  notes text not null default '',
  approved_by uuid references public.profiles (id) on delete set null,
  approved_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists commissions_vehicle_idx on public.commissions (vehicle_id);
create index if not exists commissions_seller_idx on public.commissions (seller_id, created_at desc);
create index if not exists commissions_status_idx on public.commissions (status, created_at desc);

drop trigger if exists commissions_touch_updated_at on public.commissions;
create trigger commissions_touch_updated_at
  before update on public.commissions
  for each row execute function public.touch_updated_at();

create or replace function public.enforce_commission_guard()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is not null and not public.can_set_commissions() then
    raise exception 'Solo Dueño, Admin o Super Admin pueden gestionar comisiones.';
  end if;

  if new.status = 'approved' and old.status is distinct from 'approved' then
    new.approved_by := coalesce(new.approved_by, auth.uid());
    new.approved_at := coalesce(new.approved_at, now());
  end if;

  if new.status = 'paid' and old.status is distinct from 'paid' then
    new.paid_at := coalesce(new.paid_at, now());
  end if;

  return new;
end;
$$;

drop trigger if exists commissions_guard on public.commissions;
create trigger commissions_guard
  before update on public.commissions
  for each row execute function public.enforce_commission_guard();

drop trigger if exists commissions_audit on public.commissions;
create trigger commissions_audit
  after insert or update or delete on public.commissions
  for each row execute function public.write_audit_row();

-- Al marcar un vehículo como vendido se abre una comisión pendiente.
create or replace function public.record_vehicle_sale_commission()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_purchase numeric := 0;
  v_commission numeric := 0;
begin
  if new.status = 'sold' and old.status is distinct from 'sold' then
    if not exists (
      select 1 from public.commissions
      where vehicle_id = new.id
        and status <> 'void'
    ) then
      select purchase_price, commission_percent
        into v_purchase, v_commission
        from public.vehicle_private
       where vehicle_id = new.id;

      insert into public.commissions (
        vehicle_id, seller_id, sale_price, purchase_price, commission_percent, status
      )
      values (
        new.id,
        new.seller_id,
        new.sale_price,
        coalesce(v_purchase, 0),
        coalesce(v_commission, 0),
        'pending'
      );
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists vehicles_record_sale on public.vehicles;
create trigger vehicles_record_sale
  after update of status on public.vehicles
  for each row execute function public.record_vehicle_sale_commission();


-- ############################################################################
-- # 04 / 7 - 0004_content_settings.sql
-- ############################################################################

-- ============================================================================
-- MiCarroYa · 0004 · Contenido, configuración y consola del desarrollador
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Contenido editable (legal, servicios, textos de secciones)
-- ----------------------------------------------------------------------------

create table if not exists public.content_blocks (
  id uuid primary key default gen_random_uuid(),
  key text not null,
  locale text not null default 'es' check (locale in ('es', 'en')),
  title text not null default '',
  body text not null default '',
  status public.content_status not null default 'draft',
  seo_title text,
  seo_description text,
  updated_by uuid references public.profiles (id) on delete set null,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (key, locale)
);

create index if not exists content_blocks_key_idx on public.content_blocks (key);
create index if not exists content_blocks_published_idx
  on public.content_blocks (key, locale)
  where status = 'published';

drop trigger if exists content_blocks_touch_updated_at on public.content_blocks;
create trigger content_blocks_touch_updated_at
  before update on public.content_blocks
  for each row execute function public.touch_updated_at();

create or replace function public.enforce_content_guard()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is not null and not public.can_edit_content() then
    raise exception 'Tu rol no puede editar contenido.';
  end if;

  if auth.uid() is not null then
    new.updated_by := auth.uid();
  end if;

  if new.status = 'published' and new.published_at is null then
    new.published_at := now();
  end if;

  return new;
end;
$$;

drop trigger if exists content_blocks_guard on public.content_blocks;
create trigger content_blocks_guard
  before insert or update on public.content_blocks
  for each row execute function public.enforce_content_guard();

drop trigger if exists content_blocks_audit on public.content_blocks;
create trigger content_blocks_audit
  after insert or update or delete on public.content_blocks
  for each row execute function public.write_audit_row();

-- ----------------------------------------------------------------------------
-- 2. Configuración
--    `is_public = true` expone el valor al sitio público.
-- ----------------------------------------------------------------------------

create table if not exists public.settings (
  key text primary key,
  value jsonb not null default 'null'::jsonb,
  is_public boolean not null default false,
  description text not null default '',
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

drop trigger if exists settings_touch_updated_at on public.settings;
create trigger settings_touch_updated_at
  before update on public.settings
  for each row execute function public.touch_updated_at();

create or replace function public.enforce_settings_guard()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is not null then
    if not public.can_edit_content() then
      raise exception 'Tu rol no puede editar la configuración.';
    end if;
    -- Solo el Super Admin toca configuración marcada como privada
    -- (claves, integraciones, respaldos).
    if not new.is_public and not public.is_super_admin() then
      raise exception 'Solo el Super Admin puede editar configuración privada.';
    end if;
    new.updated_by := auth.uid();
  end if;
  return new;
end;
$$;

drop trigger if exists settings_guard on public.settings;
create trigger settings_guard
  before insert or update on public.settings
  for each row execute function public.enforce_settings_guard();

drop trigger if exists settings_audit on public.settings;
create trigger settings_audit
  after insert or update or delete on public.settings
  for each row execute function public.write_audit_row();

-- ----------------------------------------------------------------------------
-- 3. Claves de API (solo se guarda el hash; nunca la clave en claro)
-- ----------------------------------------------------------------------------

create table if not exists public.api_keys (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  prefix text not null,
  key_hash text not null,
  scopes text[] not null default '{}',
  created_by uuid references public.profiles (id) on delete set null,
  last_used_at timestamptz,
  expires_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create unique index if not exists api_keys_prefix_key on public.api_keys (prefix);
create index if not exists api_keys_active_idx on public.api_keys (revoked_at) where revoked_at is null;

-- ----------------------------------------------------------------------------
-- 4. Registro de acceso a datos personales
--    El Super Admin (y el equipo autorizado) deja rastro cada vez que
--    consulta datos de un titular desde la consola.
-- ----------------------------------------------------------------------------

create table if not exists public.data_access_log (
  id bigint generated always as identity primary key,
  actor uuid references public.profiles (id) on delete set null,
  actor_email text,
  actor_role public.user_role,
  subject_id uuid references public.profiles (id) on delete set null,
  resource text not null,
  purpose text not null default '',
  ip inet,
  created_at timestamptz not null default now()
);

create index if not exists data_access_actor_idx on public.data_access_log (actor, created_at desc);
create index if not exists data_access_subject_idx on public.data_access_log (subject_id, created_at desc);

create or replace function public.log_data_access(
  p_subject uuid,
  p_resource text,
  p_purpose text default ''
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.is_business_staff() then
    raise exception 'No autorizado para registrar accesos.';
  end if;

  if p_resource is null or btrim(p_resource) = '' then
    raise exception 'El recurso es obligatorio.';
  end if;

  insert into public.data_access_log (actor, actor_email, actor_role, subject_id, resource, purpose)
  values (
    auth.uid(),
    (select p.email from public.profiles p where p.id = auth.uid()),
    public.current_role(),
    p_subject,
    left(p_resource, 200),
    left(coalesce(p_purpose, ''), 500)
  );
end;
$$;

revoke all on function public.log_data_access(uuid, text, text) from public;
grant execute on function public.log_data_access(uuid, text, text) to authenticated;


-- ############################################################################
-- # 05 / 7 - 0005_rls.sql
-- ############################################################################

-- ============================================================================
-- MiCarroYa · 0005 · Row Level Security
-- La matriz de acceso del documento de arquitectura, aplicada en PostgreSQL.
-- ============================================================================

alter table public.profiles enable row level security;
alter table public.vehicles enable row level security;
alter table public.vehicle_private enable row level security;
alter table public.vehicle_images enable row level security;
alter table public.seller_submissions enable row level security;
alter table public.submission_images enable row level security;
alter table public.submission_documents enable row level security;
alter table public.leads enable row level security;
alter table public.commissions enable row level security;
alter table public.content_blocks enable row level security;
alter table public.settings enable row level security;
alter table public.api_keys enable row level security;
alter table public.audit_log enable row level security;
alter table public.data_access_log enable row level security;

-- ----------------------------------------------------------------------------
-- profiles
-- ----------------------------------------------------------------------------

drop policy if exists profiles_select_self_or_team on public.profiles;
create policy profiles_select_self_or_team
  on public.profiles for select
  to authenticated
  using (id = auth.uid() or public.can_manage_team());

drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self
  on public.profiles for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

drop policy if exists profiles_update_team on public.profiles;
create policy profiles_update_team
  on public.profiles for update
  to authenticated
  using (public.can_manage_team())
  with check (public.can_manage_team());

drop policy if exists profiles_delete_team on public.profiles;
create policy profiles_delete_team
  on public.profiles for delete
  to authenticated
  using (
    public.can_manage_team()
    and id <> auth.uid()
    and role <> 'super_admin'
  );

-- ----------------------------------------------------------------------------
-- vehicles
-- ----------------------------------------------------------------------------

drop policy if exists vehicles_public_read on public.vehicles;
create policy vehicles_public_read
  on public.vehicles for select
  to anon, authenticated
  using (visible and not deleted and status in ('available', 'sold'));

-- El vendedor NO hereda la visibilidad total del personal: solo ve sus
-- vehículos asignados (además de los publicados, por la política pública).
drop policy if exists vehicles_staff_read on public.vehicles;
create policy vehicles_staff_read
  on public.vehicles for select
  to authenticated
  using (
    public.current_role() in ('super_admin', 'owner', 'admin', 'management')
    or seller_id = auth.uid()
  );

drop policy if exists vehicles_insert on public.vehicles;
create policy vehicles_insert
  on public.vehicles for insert
  to authenticated
  with check (
    public.can_edit_vehicles()
    or (public.current_role() = 'seller' and seller_id = auth.uid())
  );

drop policy if exists vehicles_update on public.vehicles;
create policy vehicles_update
  on public.vehicles for update
  to authenticated
  using (
    public.can_edit_vehicles()
    or (public.current_role() = 'seller' and seller_id = auth.uid())
  )
  with check (
    public.can_edit_vehicles()
    or (public.current_role() = 'seller' and seller_id = auth.uid())
  );

drop policy if exists vehicles_delete on public.vehicles;
create policy vehicles_delete
  on public.vehicles for delete
  to authenticated
  using (public.can_manage_team());

-- ----------------------------------------------------------------------------
-- vehicle_private (precio de compra, comisión, placa, VIN)
-- ----------------------------------------------------------------------------

drop policy if exists vehicle_private_finance on public.vehicle_private;
create policy vehicle_private_finance
  on public.vehicle_private for all
  to authenticated
  using (public.can_set_commissions())
  with check (public.can_set_commissions());

-- ----------------------------------------------------------------------------
-- vehicle_images
-- ----------------------------------------------------------------------------

drop policy if exists vehicle_images_read on public.vehicle_images;
create policy vehicle_images_read
  on public.vehicle_images for select
  to anon, authenticated
  using (exists (
    select 1 from public.vehicles v where v.id = vehicle_id
  ));

drop policy if exists vehicle_images_insert on public.vehicle_images;
create policy vehicle_images_insert
  on public.vehicle_images for insert
  to authenticated
  with check (
    public.can_edit_vehicles()
    or exists (
      select 1 from public.vehicles v
      where v.id = vehicle_id and v.seller_id = auth.uid()
    )
  );

drop policy if exists vehicle_images_update on public.vehicle_images;
create policy vehicle_images_update
  on public.vehicle_images for update
  to authenticated
  using (
    public.can_edit_vehicles()
    or exists (
      select 1 from public.vehicles v
      where v.id = vehicle_id and v.seller_id = auth.uid()
    )
  )
  with check (
    public.can_edit_vehicles()
    or exists (
      select 1 from public.vehicles v
      where v.id = vehicle_id and v.seller_id = auth.uid()
    )
  );

drop policy if exists vehicle_images_delete on public.vehicle_images;
create policy vehicle_images_delete
  on public.vehicle_images for delete
  to authenticated
  using (
    public.can_manage_team()
    or exists (
      select 1 from public.vehicles v
      where v.id = vehicle_id and v.seller_id = auth.uid()
    )
  );

-- ----------------------------------------------------------------------------
-- seller_submissions
-- ----------------------------------------------------------------------------

drop policy if exists seller_submissions_read on public.seller_submissions;
create policy seller_submissions_read
  on public.seller_submissions for select
  to authenticated
  using (
    seller_id = auth.uid()
    or public.current_role() in ('super_admin', 'owner', 'admin', 'management')
  );

drop policy if exists seller_submissions_insert on public.seller_submissions;
create policy seller_submissions_insert
  on public.seller_submissions for insert
  to authenticated
  with check (
    seller_id = auth.uid()
    or public.current_role() in ('super_admin', 'owner', 'admin', 'management')
  );

drop policy if exists seller_submissions_update on public.seller_submissions;
create policy seller_submissions_update
  on public.seller_submissions for update
  to authenticated
  using (
    seller_id = auth.uid()
    or public.current_role() in ('super_admin', 'owner', 'admin', 'management')
  )
  with check (
    seller_id = auth.uid()
    or public.current_role() in ('super_admin', 'owner', 'admin', 'management')
  );

drop policy if exists seller_submissions_delete on public.seller_submissions;
create policy seller_submissions_delete
  on public.seller_submissions for delete
  to authenticated
  using (
    (seller_id = auth.uid() and status in ('draft', 'withdrawn'))
    or public.can_manage_team()
  );

-- ----------------------------------------------------------------------------
-- submission_images / submission_documents
-- ----------------------------------------------------------------------------

drop policy if exists submission_images_read on public.submission_images;
create policy submission_images_read
  on public.submission_images for select
  to authenticated
  using (exists (
    select 1 from public.seller_submissions s
    where s.id = submission_id
      and (
        s.seller_id = auth.uid()
        or public.current_role() in ('super_admin', 'owner', 'admin', 'management')
      )
  ));

drop policy if exists submission_images_write on public.submission_images;
create policy submission_images_write
  on public.submission_images for all
  to authenticated
  using (exists (
    select 1 from public.seller_submissions s
    where s.id = submission_id
      and (
        (s.seller_id = auth.uid() and s.status in ('draft', 'submitted'))
        or public.current_role() in ('super_admin', 'owner', 'admin', 'management')
      )
  ))
  with check (exists (
    select 1 from public.seller_submissions s
    where s.id = submission_id
      and (
        (s.seller_id = auth.uid() and s.status in ('draft', 'submitted'))
        or public.current_role() in ('super_admin', 'owner', 'admin', 'management')
      )
  ));

drop policy if exists submission_documents_read on public.submission_documents;
create policy submission_documents_read
  on public.submission_documents for select
  to authenticated
  using (exists (
    select 1 from public.seller_submissions s
    where s.id = submission_id
      and (
        s.seller_id = auth.uid()
        or public.current_role() in ('super_admin', 'owner', 'admin', 'management')
      )
  ));

drop policy if exists submission_documents_write on public.submission_documents;
create policy submission_documents_write
  on public.submission_documents for all
  to authenticated
  using (exists (
    select 1 from public.seller_submissions s
    where s.id = submission_id
      and (
        (s.seller_id = auth.uid() and s.status in ('draft', 'submitted'))
        or public.current_role() in ('super_admin', 'owner', 'admin', 'management')
      )
  ))
  with check (exists (
    select 1 from public.seller_submissions s
    where s.id = submission_id
      and (
        (s.seller_id = auth.uid() and s.status in ('draft', 'submitted'))
        or public.current_role() in ('super_admin', 'owner', 'admin', 'management')
      )
  ));

-- ----------------------------------------------------------------------------
-- leads
-- ----------------------------------------------------------------------------

drop policy if exists leads_read on public.leads;
create policy leads_read
  on public.leads for select
  to authenticated
  using (
    public.current_role() in ('super_admin', 'owner', 'admin', 'management')
    or assigned_to = auth.uid()
    or customer_id = auth.uid()
  );

drop policy if exists leads_insert on public.leads;
create policy leads_insert
  on public.leads for insert
  to authenticated
  with check (
    customer_id = auth.uid()
    or public.current_role() in ('super_admin', 'owner', 'admin', 'management')
  );

drop policy if exists leads_update on public.leads;
create policy leads_update
  on public.leads for update
  to authenticated
  using (
    public.current_role() in ('super_admin', 'owner', 'admin', 'management')
    or assigned_to = auth.uid()
  )
  with check (
    public.current_role() in ('super_admin', 'owner', 'admin', 'management')
    or assigned_to = auth.uid()
  );

drop policy if exists leads_delete on public.leads;
create policy leads_delete
  on public.leads for delete
  to authenticated
  using (public.can_manage_team());

-- ----------------------------------------------------------------------------
-- commissions
-- ----------------------------------------------------------------------------

drop policy if exists commissions_read on public.commissions;
create policy commissions_read
  on public.commissions for select
  to authenticated
  using (public.can_set_commissions());

drop policy if exists commissions_write on public.commissions;
create policy commissions_write
  on public.commissions for all
  to authenticated
  using (public.can_set_commissions())
  with check (public.can_set_commissions());

-- ----------------------------------------------------------------------------
-- content_blocks
-- ----------------------------------------------------------------------------

drop policy if exists content_blocks_public_read on public.content_blocks;
create policy content_blocks_public_read
  on public.content_blocks for select
  to anon, authenticated
  using (status = 'published');

drop policy if exists content_blocks_staff_read on public.content_blocks;
create policy content_blocks_staff_read
  on public.content_blocks for select
  to authenticated
  using (public.can_edit_content());

drop policy if exists content_blocks_write on public.content_blocks;
create policy content_blocks_write
  on public.content_blocks for all
  to authenticated
  using (public.can_edit_content())
  with check (public.can_edit_content());

-- ----------------------------------------------------------------------------
-- settings
-- ----------------------------------------------------------------------------

drop policy if exists settings_public_read on public.settings;
create policy settings_public_read
  on public.settings for select
  to anon, authenticated
  using (is_public);

drop policy if exists settings_staff_read on public.settings;
create policy settings_staff_read
  on public.settings for select
  to authenticated
  using (public.is_business_staff());

drop policy if exists settings_write on public.settings;
create policy settings_write
  on public.settings for all
  to authenticated
  using (public.can_edit_content())
  with check (public.can_edit_content());

-- ----------------------------------------------------------------------------
-- api_keys (solo Super Admin)
-- ----------------------------------------------------------------------------

drop policy if exists api_keys_super_admin on public.api_keys;
create policy api_keys_super_admin
  on public.api_keys for all
  to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

-- ----------------------------------------------------------------------------
-- audit_log (append-only)
-- ----------------------------------------------------------------------------

drop policy if exists audit_log_read on public.audit_log;
create policy audit_log_read
  on public.audit_log for select
  to authenticated
  using (public.can_view_audit());

drop policy if exists audit_log_insert on public.audit_log;
create policy audit_log_insert
  on public.audit_log for insert
  to authenticated
  with check (actor = auth.uid());

-- No hay políticas de UPDATE ni DELETE: la auditoría es inmutable desde la API.

-- ----------------------------------------------------------------------------
-- data_access_log
-- ----------------------------------------------------------------------------

drop policy if exists data_access_log_read on public.data_access_log;
create policy data_access_log_read
  on public.data_access_log for select
  to authenticated
  using (public.is_super_admin());


-- ############################################################################
-- # 06 / 7 - 0006_storage.sql
-- ############################################################################

-- ============================================================================
-- MiCarroYa · 0006 · Storage
-- Bucket público para fotos publicadas y bucket privado para documentos.
--
-- Convenciones de ruta:
--   vehicle-images/{auth.uid()}/{uuid}.{ext}        fotos subidas desde el panel
--   vehicle-images/seed/{slug}/{n}.{ext}            fotos del seed (service role)
--   seller-documents/{auth.uid()}/{submission}/{x}  documentos privados
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  (
    'vehicle-images',
    'vehicle-images',
    true,
    8388608,
    array['image/jpeg', 'image/png', 'image/webp', 'image/avif']
  ),
  (
    'seller-documents',
    'seller-documents',
    false,
    10485760,
    array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
  )
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- ----------------------------------------------------------------------------
-- vehicle-images (público)
-- ----------------------------------------------------------------------------

drop policy if exists vehicle_images_storage_read on storage.objects;
create policy vehicle_images_storage_read
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'vehicle-images');

drop policy if exists vehicle_images_storage_insert on storage.objects;
create policy vehicle_images_storage_insert
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'vehicle-images'
    and public.is_business_staff()
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists vehicle_images_storage_update on storage.objects;
create policy vehicle_images_storage_update
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'vehicle-images'
    and (owner::text = auth.uid()::text or public.can_manage_team())
  )
  with check (
    bucket_id = 'vehicle-images'
    and (owner::text = auth.uid()::text or public.can_manage_team())
  );

drop policy if exists vehicle_images_storage_delete on storage.objects;
create policy vehicle_images_storage_delete
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'vehicle-images'
    and (owner::text = auth.uid()::text or public.can_manage_team())
  );

-- ----------------------------------------------------------------------------
-- seller-documents (privado)
-- ----------------------------------------------------------------------------

drop policy if exists seller_documents_storage_read on storage.objects;
create policy seller_documents_storage_read
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'seller-documents'
    and (
      owner::text = auth.uid()::text
      or public.current_role() in ('super_admin', 'owner', 'admin', 'management')
    )
  );

drop policy if exists seller_documents_storage_insert on storage.objects;
create policy seller_documents_storage_insert
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'seller-documents'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists seller_documents_storage_update on storage.objects;
create policy seller_documents_storage_update
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'seller-documents'
    and (owner::text = auth.uid()::text or public.can_manage_team())
  )
  with check (
    bucket_id = 'seller-documents'
    and (owner::text = auth.uid()::text or public.can_manage_team())
  );

drop policy if exists seller_documents_storage_delete on storage.objects;
create policy seller_documents_storage_delete
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'seller-documents'
    and (owner::text = auth.uid()::text or public.can_manage_team())
  );


-- ############################################################################
-- # 07 / 7 - 0007_views.sql
-- ############################################################################

-- ============================================================================
-- MiCarroYa · 0007 · Vistas públicas y de personal
--
-- `security_invoker = true` garantiza que la RLS de las tablas base se aplique
-- al rol que consulta (anon o authenticated). Sin esto, una vista se ejecuta
-- como su dueño y podría saltarse RLS.
-- ============================================================================

create or replace view public.public_vehicles
with (security_invoker = true)
as
select
  v.id,
  v.slug,
  v.make,
  v.model,
  v.version,
  v.year,
  v.condition,
  v.status,
  v.featured,
  v.sale_price,
  v.previous_price,
  v.mileage_km,
  v.transmission,
  v.fuel,
  v.engine_cc,
  v.body_type,
  v.color,
  v.doors,
  v.seats,
  v.drivetrain,
  v.armoring,
  v.airbags,
  v.abs,
  v.power_windows,
  v.reverse_camera,
  v.air_conditioning,
  v.upholstery,
  v.soat,
  v.description_es,
  v.description_en,
  v.seo_title_es,
  v.seo_title_en,
  v.seo_description_es,
  v.seo_description_en,
  v.seller_name,
  v.source,
  v.source_url,
  v.published_at,
  v.updated_at,
  v.images
from public.vehicles v
where v.visible
  and not v.deleted
  and v.status in ('available', 'sold');

comment on view public.public_vehicles is
  'Vehículos publicados. No incluye precio de compra, comisión, placa ni VIN.';

grant select on public.public_vehicles to anon, authenticated;

-- ----------------------------------------------------------------------------
-- Vista de inventario para el panel. La RLS de `vehicle_private` hace que
-- Management/Seller reciban NULL en los campos financieros.
-- ----------------------------------------------------------------------------

create or replace view public.staff_vehicles
with (security_invoker = true)
as
select
  v.*,
  p.purchase_price,
  p.commission_percent,
  p.plate,
  p.vin,
  p.owner_name,
  p.owner_document,
  p.purchase_notes,
  p.internal_notes
from public.vehicles v
left join public.vehicle_private p on p.vehicle_id = v.id;

comment on view public.staff_vehicles is
  'Inventario para el panel. Los campos financieros dependen de la RLS de vehicle_private.';

grant select on public.staff_vehicles to authenticated;

-- ----------------------------------------------------------------------------
-- Configuración pública
-- ----------------------------------------------------------------------------

create or replace view public.public_settings
with (security_invoker = true)
as
select key, value
from public.settings
where is_public;

grant select on public.public_settings to anon, authenticated;
