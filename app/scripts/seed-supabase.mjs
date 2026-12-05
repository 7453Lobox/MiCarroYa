#!/usr/bin/env node
/**
 * Seed de MiCarroYa para Supabase.
 *
 * Uso:
 *   node --env-file=.env scripts/seed-supabase.mjs
 *   node --env-file=.env scripts/seed-supabase.mjs --force
 *   node --env-file=.env scripts/seed-supabase.mjs --upload-media
 *   node --env-file=.env scripts/seed-supabase.mjs --dry-run
 *
 * Requiere SUPABASE_SERVICE_ROLE_KEY y PUBLIC_SUPABASE_URL (o SUPABASE_URL).
 * Solo inserta los 17 vehículos publicados; no toca los 5 "por confirmar".
 */

import { createClient } from '@supabase/supabase-js';
import { readFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

const args = new Set(process.argv.slice(2));
const FORCE = args.has('--force');
const UPLOAD_MEDIA = args.has('--upload-media');
const DRY_RUN = args.has('--dry-run');

const url = process.env.PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

function fail(message) {
  console.error(`\n[seed] ${message}\n`);
  process.exit(1);
}

if (!DRY_RUN && (!url || !serviceKey)) {
  fail(
    'Faltan credenciales. Define PUBLIC_SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY en app/.env y ejecuta con --env-file=.env',
  );
}

const inventory = JSON.parse(
  await readFile(path.join(root, 'data', 'inventory.master.json'), 'utf8'),
);
const mediaFile = JSON.parse(
  await readFile(path.join(root, 'data', 'media.json'), 'utf8'),
);

const media = mediaFile.media ?? {};
const live = (inventory.vehicles ?? []).filter(
  (row) => row.status === 'live' && row.visible === true,
);

if (live.length === 0) fail('No hay vehículos publicados en inventory.master.json.');

/* ------------------------------------------------------------------ utils  */

const toBool = (value) =>
  /^(si|sí|s|yes|true)$/i.test(String(value ?? '').trim());

const toTransmission = (value) => {
  const clean = String(value ?? '').trim().toLowerCase();
  if (clean === 'automatica' || clean === 'automática' || clean === 'automatic') return 'automatic';
  if (clean === 'mecanica' || clean === 'mecánica' || clean === 'manual') return 'manual';
  if (clean === 'tiptronic' || clean === 'tiptronica' || clean === 'tiptrónica') return 'tiptronic';
  if (clean === 'cvt') return 'cvt';
  return 'unknown';
};

const toCondition = (value) => {
  const clean = String(value ?? '').trim().toLowerCase();
  if (clean === 'nuevo' || clean === 'new') return 'new';
  if (clean === 'certificado' || clean === 'certified') return 'certified';
  return 'used';
};

const titleOf = (row) =>
  [row.make, row.model, row.version, row.year].filter(Boolean).join(' ');

const formatKm = (value) =>
  value == null ? null : `${new Intl.NumberFormat('es-CO').format(value)} km`;

const formatEngine = (cc) =>
  cc ? `${(cc / 1000).toLocaleString('es-CO', { maximumFractionDigits: 2 })} L` : null;

function descriptionEs(row) {
  const parts = [`${titleOf(row)} disponible en Barranquilla.`];
  const specs = [];
  if (row.mileage_km != null) specs.push(`${formatKm(row.mileage_km)} de recorrido`);
  if (row.engine_cc) specs.push(`motor ${formatEngine(row.engine_cc)}`);
  if (row.fuel) specs.push(row.fuel.toLowerCase());
  if (row.transmission) {
    const automatic = toTransmission(row.transmission) !== 'manual';
    specs.push(`caja ${automatic ? 'automática' : 'mecánica'}`);
  }
  if (specs.length) parts.push(`Cuenta con ${specs.join(', ')}.`);

  const equipment = [];
  if (toBool(row.air_conditioning)) equipment.push('aire acondicionado');
  if (row.airbags) equipment.push(`${row.airbags} airbags`);
  if (toBool(row.abs)) equipment.push('ABS');
  if (row.power_windows) equipment.push(`${row.power_windows} vidrios eléctricos`);
  if (toBool(row.reverse_camera)) equipment.push('cámara de reversa');
  if (row.upholstery) equipment.push(`cojinería en ${String(row.upholstery).toLowerCase()}`);
  if (row.armoring) equipment.push(`blindaje nivel ${row.armoring}`);
  if (equipment.length) parts.push(`Equipamiento: ${equipment.join(', ')}.`);

  parts.push(
    'Recibimos tu vehículo usado y gestionamos solicitudes de crédito. Coordinamos la visita y revisamos la documentación contigo antes de cerrar el negocio.',
  );
  return parts.join(' ');
}

function descriptionEn(row) {
  const fuelEn = { gasolina: 'gasoline', diesel: 'diesel', hibrido: 'hybrid', híbrido: 'hybrid', electrico: 'electric', eléctrico: 'electric', gas: 'gas' };
  const upholsteryEn = { tela: 'cloth', cuero: 'leather', 'cuero sintetico': 'synthetic leather', 'cuero sintético': 'synthetic leather', alcantara: 'alcantara' };
  const fuel = fuelEn[String(row.fuel ?? '').trim().toLowerCase()] ?? (row.fuel ? String(row.fuel).toLowerCase() : '');
  const upholstery = upholsteryEn[String(row.upholstery ?? '').trim().toLowerCase()] ?? (row.upholstery ? String(row.upholstery).toLowerCase() : '');

  const parts = [`${titleOf(row)} available in Barranquilla.`];
  const specs = [];
  if (row.mileage_km != null) specs.push(`${formatKm(row.mileage_km)} on the odometer`);
  if (row.engine_cc) specs.push(`${formatEngine(row.engine_cc)} engine`);
  if (fuel) specs.push(fuel);
  if (row.transmission) {
    const automatic = toTransmission(row.transmission) !== 'manual';
    specs.push(`${automatic ? 'automatic' : 'manual'} transmission`);
  }
  if (specs.length) parts.push(`It comes with ${specs.join(', ')}.`);

  const equipment = [];
  if (toBool(row.air_conditioning)) equipment.push('air conditioning');
  if (row.airbags) equipment.push(`${row.airbags} airbags`);
  if (toBool(row.abs)) equipment.push('ABS');
  if (row.power_windows) equipment.push(`${row.power_windows} power windows`);
  if (toBool(row.reverse_camera)) equipment.push('rear camera');
  if (upholstery) equipment.push(`${upholstery} upholstery`);
  if (row.armoring) equipment.push(`level ${row.armoring} armoring`);
  if (equipment.length) parts.push(`Equipment: ${equipment.join(', ')}.`);

  parts.push(
    'We take trade-ins and process credit applications. We schedule the visit and review the paperwork with you before closing the deal.',
  );
  return parts.join(' ');
}

function publishedAt(value) {
  if (!value) return null;
  const parsed = new Date(`${String(value).replace(' ', 'T')}-05:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function seoDescription(text) {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
  return clean.length > 158 ? `${clean.slice(0, 155).trimEnd()}…` : clean;
}

/* ---------------------------------------------------------------- mapping  */

function localImages(row) {
  const entry = media[row.slug];
  if (!entry) return [];
  const all = [entry.cover, ...(entry.gallery ?? [])].filter(Boolean);
  return [...new Set(all)];
}

function buildVehicle(row) {
  const title = titleOf(row);
  const images = localImages(row);
  return {
    slug: row.slug,
    make: row.make,
    model: row.model,
    version: row.version ?? '',
    year: row.year,
    condition: toCondition(row.condition),
    status: 'available',
    visible: true,
    featured: false,
    sale_price: Number(row.price_sale ?? 0),
    previous_price: row.price_previous == null ? null : Number(row.price_previous),
    mileage_km: row.mileage_km == null ? null : Number(row.mileage_km),
    transmission: toTransmission(row.transmission),
    fuel: row.fuel ?? '',
    engine_cc: row.engine_cc == null ? null : Number(row.engine_cc),
    body_type: row.body_type ?? '',
    color: row.color ?? '',
    doors: row.doors ?? null,
    seats: row.seats ?? null,
    drivetrain: row.drivetrain ?? '',
    armoring: row.armoring ?? null,
    airbags: row.airbags ?? null,
    abs: toBool(row.abs),
    power_windows: row.power_windows ?? null,
    reverse_camera: toBool(row.reverse_camera),
    air_conditioning: toBool(row.air_conditioning),
    upholstery: row.upholstery ?? '',
    soat: row.soat ?? '',
    seller_name: '',
    description_es: descriptionEs(row),
    description_en: descriptionEn(row),
    seo_title_es: `${title} en venta | MiCarroYa Barranquilla`,
    seo_title_en: `${title} for sale | MiCarroYa Barranquilla`,
    seo_description_es: seoDescription(descriptionEs(row)),
    seo_description_en: seoDescription(descriptionEn(row)),
    source: 'okautomotriz.com',
    source_url: row.url ?? '',
    published_at: publishedAt(row.published_at),
    images,
  };
}

const vehicles = live.map(buildVehicle);

/* ----------------------------------------------------------------- upload  */

const CONTENT_TYPES = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
};

async function uploadMedia(supabase, vehicle) {
  const entry = media[vehicle.slug];
  if (!entry) return vehicle.images;

  const all = [...new Set([entry.cover, ...(entry.gallery ?? [])].filter(Boolean))];
  const uploaded = [];
  const storagePaths = [];

  for (const [index, relative] of all.entries()) {
    const localPath = path.join(root, 'public', relative.replace(/^\//, ''));
    if (!existsSync(localPath)) {
      console.warn(`[seed] falta ${relative}; se conserva la ruta relativa.`);
      uploaded.push(relative);
      storagePaths.push(null);
      continue;
    }

    const extension = path.extname(localPath).toLowerCase();
    const target = `seed/${vehicle.slug}/${String(index + 1).padStart(2, '0')}${extension}`;
    const buffer = await readFile(localPath);

    const { error } = await supabase.storage
      .from('vehicle-images')
      .upload(target, buffer, {
        contentType: CONTENT_TYPES[extension] ?? 'application/octet-stream',
        upsert: true,
      });

    if (error) throw new Error(`No se pudo subir ${relative}: ${error.message}`);

    const { data } = supabase.storage.from('vehicle-images').getPublicUrl(target);
    uploaded.push(data.publicUrl);
    storagePaths.push(target);
  }

  vehicle.images = uploaded;
  vehicle.storagePaths = storagePaths;
  return uploaded;
}

/* ------------------------------------------------------------------- seed  */

const settings = [
  { key: 'business.name', value: 'OKAUTOMOTRIZ SAS', is_public: true, description: 'Razón social' },
  { key: 'business.brand', value: 'MiCarroYa', is_public: true, description: 'Marca comercial' },
  { key: 'business.phone', value: '+57 302 252 5442', is_public: true, description: 'WhatsApp de ventas' },
  { key: 'business.catalog_phone', value: '+57 300 278 9646', is_public: true, description: 'WhatsApp del catálogo' },
  { key: 'business.email', value: 'contacto@micarroya.xatrix.co', is_public: true, description: 'Correo de contacto' },
  { key: 'business.address', value: 'Carrera 46 #76-155, Barranquilla', is_public: true, description: 'Dirección' },
  { key: 'business.city', value: 'Barranquilla', is_public: true, description: 'Ciudad' },
  { key: 'business.region', value: 'Atlántico', is_public: true, description: 'Departamento' },
  { key: 'business.country', value: 'Colombia', is_public: true, description: 'País' },
  { key: 'marketplace.enabled', value: true, is_public: true, description: 'Marketplace activo' },
  { key: 'marketplace.approval_required', value: true, is_public: false, description: 'Toda publicación requiere aprobación' },
  { key: 'leads.notification_email', value: 'contacto@micarroya.xatrix.co', is_public: false, description: 'Destino de leads' },
  { key: 'whatsapp.number', value: '573022525442', is_public: true, description: 'Número E.164 para enlaces' },
];

async function main() {
  console.log(`[seed] ${vehicles.length} vehículos publicados detectados.`);

  if (DRY_RUN) {
    console.log(JSON.stringify({ vehicles: vehicles.slice(0, 2), settings }, null, 2));
    console.log('[seed] dry-run: no se escribió nada.');
    return;
  }

  const supabase = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  if (UPLOAD_MEDIA) {
    console.log('[seed] subiendo fotos a vehicle-images…');
    for (const vehicle of vehicles) {
      await uploadMedia(supabase, vehicle);
      process.stdout.write('.');
    }
    process.stdout.write('\n');
  }

  // Upsert de vehículos. Sin --force no se pisan ediciones hechas en el panel.
  const { error: upsertError } = await supabase
    .from('vehicles')
    .upsert(
      vehicles.map(({ storagePaths, ...vehicle }) => vehicle),
      { onConflict: 'slug', ignoreDuplicates: !FORCE },
    );

  if (upsertError) throw new Error(`vehículos: ${upsertError.message}`);

  const { data: stored, error: readError } = await supabase
    .from('vehicles')
    .select('id,slug')
    .in('slug', vehicles.map((vehicle) => vehicle.slug));

  if (readError) throw new Error(`leyendo vehículos: ${readError.message}`);
  if (!stored || stored.length !== vehicles.length) {
    throw new Error('No se encontraron todos los vehículos después del upsert.');
  }

  const idBySlug = new Map(stored.map((row) => [row.slug, row.id]));

  // Ficha financiera privada: solo se crea si no existe (no pisa datos reales).
  const { error: privateError } = await supabase
    .from('vehicle_private')
    .upsert(
      vehicles.map((vehicle) => ({
        vehicle_id: idBySlug.get(vehicle.slug),
        purchase_price: 0,
        commission_percent: 0,
      })),
      { onConflict: 'vehicle_id', ignoreDuplicates: true },
    );

  if (privateError) throw new Error(`vehicle_private: ${privateError.message}`);

  // Imágenes: se reemplazan solo las del seed. Las fotos subidas desde el
  // panel se conservan y mantienen su portada.
  for (const vehicle of vehicles) {
    const id = idBySlug.get(vehicle.slug);
    const paths = vehicle.storagePaths ?? [];

    const { data: existing, error: existingError } = await supabase
      .from('vehicle_images')
      .select('id,url,storage_path')
      .eq('vehicle_id', id);

    if (existingError) {
      throw new Error(`leyendo imágenes de ${vehicle.slug}: ${existingError.message}`);
    }

    const isSeedImage = (image) =>
      (image.storage_path ?? '').startsWith('seed/') ||
      (image.url ?? '').startsWith('/vehiculos/') ||
      (image.url ?? '').includes('/vehicle-images/seed/');

    const seedIds = (existing ?? []).filter(isSeedImage).map((image) => image.id);
    const manualCount = (existing ?? []).length - seedIds.length;

    if (seedIds.length > 0) {
      const { error: deleteError } = await supabase
        .from('vehicle_images')
        .delete()
        .in('id', seedIds);

      if (deleteError) {
        throw new Error(`limpiando imágenes de ${vehicle.slug}: ${deleteError.message}`);
      }
    }

    if (vehicle.images.length === 0) continue;

    const title = titleOf(live.find((row) => row.slug === vehicle.slug));

    const { error: imageError } = await supabase.from('vehicle_images').insert(
      vehicle.images.map((image, index) => ({
        vehicle_id: id,
        url: image,
        storage_path: paths[index] ?? null,
        alt_es: `${title} · foto ${index + 1}`,
        alt_en: `${title} · photo ${index + 1}`,
        sort_order: 100 + index,
        is_cover: manualCount === 0 && index === 0,
      })),
    );

    if (imageError) throw new Error(`imágenes de ${vehicle.slug}: ${imageError.message}`);
  }

  const { error: settingsError } = await supabase
    .from('settings')
    .upsert(settings, { onConflict: 'key', ignoreDuplicates: true });

  if (settingsError) throw new Error(`settings: ${settingsError.message}`);

  console.log(`[seed] listo: ${vehicles.length} vehículos, imágenes y configuración.`);
  console.log('[seed] Recuerda promover tu cuenta a super_admin (ver supabase/README.md).');
}

await main();
