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
