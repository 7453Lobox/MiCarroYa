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
