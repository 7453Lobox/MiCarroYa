import inventoryData from '../../data/inventory.master.json';
import mediaData from '../../data/media.json';
import type { Locale } from './i18n';
import { t } from './i18n';

export type Transmission = '' | 'Mecanica' | 'Automatica';

export type Vehicle = {
  slug: string;
  make: string;
  model: string;
  version: string;
  year: number;
  title: string;
  price: number;
  previousPrice: number | null;
  catalogPrice: number | null;
  mileage: number | null;
  transmission: Transmission;
  fuel: string;
  drivetrain: string;
  city: string;
  plate: string;
  engineCc: number | null;
  bodyType: string;
  color: string;
  doors: number | null;
  seats: number | null;
  armoring: number | null;
  airbags: number | null;
  abs: boolean;
  powerWindows: number | null;
  reverseCamera: boolean;
  airConditioning: boolean;
  upholstery: string;
  soat: string;
  cover: string;
  gallery: string[];
  availability: 'available' | 'sold' | 'draft';
  publishedAt: string;
  sourceUrl: string;
};

type InventoryRow = (typeof inventoryData.vehicles)[number];

const media = mediaData.media as Record<string, { cover: string; gallery: string[] }>;

function toBool(value: string): boolean {
  return /^(si|sí|s|yes|true)$/i.test(String(value ?? '').trim());
}

function toVehicle(row: InventoryRow): Vehicle {
  const entry = media[row.slug] ?? { cover: '', gallery: [] };
  return {
    slug: row.slug,
    make: row.make,
    model: row.model,
    version: row.version,
    year: row.year ?? 0,
    title: [row.make, row.model, row.version, row.year].filter(Boolean).join(' '),
    price: row.price_sale ?? 0,
    previousPrice: row.price_previous ?? null,
    catalogPrice: row.price_catalog_list ?? null,
    mileage: row.mileage_km ?? null,
    transmission: (row.transmission === 'Automatica' || row.transmission === 'Mecanica' ? row.transmission : '') as Transmission,
    fuel: row.fuel ?? '',
    drivetrain: /^[0-9]x[0-9]$/i.test(String(row.drivetrain ?? '').trim()) ? String(row.drivetrain).trim() : '',
    city: (row.city ?? '').replace(/\bAtlantico\b/i, 'Atlántico').replace(/\s*\/\s*/g, ', '),
    plate: row.plate_masked ?? '',
    engineCc: row.engine_cc ?? null,
    bodyType: row.body_type ?? '',
    color: row.color ?? '',
    doors: row.doors ?? null,
    seats: row.seats ?? null,
    armoring: row.armoring ?? null,
    airbags: row.airbags ?? null,
    abs: toBool(row.abs),
    powerWindows: row.power_windows ?? null,
    reverseCamera: toBool(row.reverse_camera),
    airConditioning: toBool(row.air_conditioning),
    upholstery: row.upholstery ?? '',
    soat: row.soat ?? '',
    cover: entry.cover,
    gallery: entry.gallery.length ? entry.gallery : entry.cover ? [entry.cover] : [],
    availability: row.status === 'live' && row.visible ? 'available' : 'draft',
    publishedAt: row.published_at ?? '',
    sourceUrl: row.url ?? '',
  };
}

const allVehicles: Vehicle[] = inventoryData.vehicles
  .filter((row) => row.status === 'live' && row.visible)
  .map(toVehicle)
  .sort((a, b) => b.year - a.year || a.price - b.price);

export function getVehicles(): Vehicle[] {
  return allVehicles;
}

export function getVehicle(slug: string): Vehicle | undefined {
  return allVehicles.find((vehicle) => vehicle.slug === slug);
}

export type CatalogQuery = {
  make?: string;
  maxPrice?: number;
  minYear?: number;
  transmission?: string;
  fuel?: string;
  q?: string;
  sort?: string;
};

export function filterVehicles(vehicles: Vehicle[], query: CatalogQuery): Vehicle[] {
  const q = query.q?.trim().toLowerCase();
  const result = vehicles.filter((vehicle) => {
    if (query.make && vehicle.make !== query.make) return false;
    if (query.maxPrice && vehicle.price > query.maxPrice) return false;
    if (query.minYear && vehicle.year < query.minYear) return false;
    if (query.transmission && vehicle.transmission !== query.transmission) return false;
    if (query.fuel && vehicle.fuel !== query.fuel) return false;
    if (q) {
      const haystack = `${vehicle.make} ${vehicle.model} ${vehicle.version} ${vehicle.year}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  switch (query.sort) {
    case 'price-asc':
      return result.sort((a, b) => a.price - b.price);
    case 'price-desc':
      return result.sort((a, b) => b.price - a.price);
    case 'km-asc':
      return result.sort((a, b) => (a.mileage ?? Infinity) - (b.mileage ?? Infinity));
    default:
      return result.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  }
}

export type Facets = {
  makes: { value: string; count: number }[];
  years: number[];
  fuels: string[];
  transmissions: { value: Transmission; count: number }[];
  maxPrice: number;
  minPrice: number;
  count: number;
};

export function getFacets(vehicles: Vehicle[]): Facets {
  const countBy = <T extends string>(values: (T | '')[]) => {
    const map = new Map<T, number>();
    for (const value of values) {
      if (!value) continue;
      map.set(value, (map.get(value) ?? 0) + 1);
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  };

  const prices = vehicles.map((vehicle) => vehicle.price).filter(Boolean);
  return {
    makes: countBy(vehicles.map((v) => v.make)).map(([value, count]) => ({ value, count })),
    years: [...new Set(vehicles.map((v) => v.year))].sort((a, b) => b - a),
    fuels: countBy(vehicles.map((v) => v.fuel)).map(([value]) => value),
    transmissions: countBy(vehicles.map((v) => v.transmission)).map(([value, count]) => ({ value, count })),
    maxPrice: prices.length ? Math.max(...prices) : 0,
    minPrice: prices.length ? Math.min(...prices) : 0,
    count: vehicles.length,
  };
}

export function similarVehicles(vehicle: Vehicle, limit = 3): Vehicle[] {
  const others = allVehicles.filter((item) => item.slug !== vehicle.slug);
  const scored = others.map((item) => {
    let score = 0;
    if (item.make === vehicle.make) score += 3;
    if (item.bodyType && item.bodyType === vehicle.bodyType) score += 2;
    if (Math.abs(item.price - vehicle.price) < vehicle.price * 0.25) score += 2;
    if (Math.abs(item.year - vehicle.year) <= 2) score += 1;
    return { item, score };
  });
  return scored
    .sort((a, b) => b.score - a.score || b.item.year - a.item.year)
    .slice(0, limit)
    .map((entry) => entry.item);
}

/* --------------------------------------------------------------- formato  */

export function formatPrice(value: number, locale: Locale): string {
  if (!value) return locale === 'es' ? 'Precio a consultar' : 'Price on request';
  return new Intl.NumberFormat(locale === 'es' ? 'es-CO' : 'en-US', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatKm(value: number | null, locale: Locale): string {
  if (value == null) return locale === 'es' ? 'Sin dato' : 'Not available';
  return `${new Intl.NumberFormat(locale === 'es' ? 'es-CO' : 'en-US').format(value)} km`;
}

export function formatEngine(cc: number | null): string {
  if (!cc) return '';
  return `${(cc / 1000).toLocaleString('es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 2 })} L`;
}

export function transmissionLabel(value: Transmission, locale: Locale): string {
  if (!value) return locale === 'es' ? 'Sin dato' : 'Not available';
  if (value === 'Automatica') return locale === 'es' ? 'Automática' : 'Automatic';
  return locale === 'es' ? 'Mecánica' : 'Manual';
}

/* ----------------------------------------------------------- descripción  */

export function vehicleDescription(vehicle: Vehicle, locale: Locale): string {
  const parts: string[] = [];
  const name = vehicle.title;

  if (locale === 'es') {
    parts.push(`${name} disponible en Barranquilla.`);
    const specs: string[] = [];
    if (vehicle.mileage != null) specs.push(`${formatKm(vehicle.mileage, 'es')} de recorrido`);
    if (vehicle.engineCc) specs.push(`motor ${formatEngine(vehicle.engineCc)}`);
    if (vehicle.fuel) specs.push(vehicle.fuel.toLowerCase());
    if (vehicle.transmission) {
      specs.push(`caja ${vehicle.transmission === 'Automatica' ? 'automática' : 'mecánica'}`);
    }
    if (specs.length) parts.push(`Cuenta con ${specs.join(', ')}.`);

    const equipment: string[] = [];
    if (vehicle.airConditioning) equipment.push('aire acondicionado');
    if (vehicle.airbags) equipment.push(`${vehicle.airbags} airbags`);
    if (vehicle.abs) equipment.push('ABS');
    if (vehicle.powerWindows) equipment.push(`${vehicle.powerWindows} vidrios eléctricos`);
    if (vehicle.reverseCamera) equipment.push('cámara de reversa');
    if (vehicle.upholstery) equipment.push(`cojinería en ${vehicle.upholstery.toLowerCase()}`);
    if (vehicle.armoring) equipment.push(`blindaje nivel ${vehicle.armoring}`);
    if (equipment.length) {
      parts.push(`Equipamiento: ${equipment.join(', ')}.`);
    }

    parts.push(
      'Recibimos tu vehículo usado y gestionamos solicitudes de crédito. Coordinamos la visita y revisamos la documentación contigo antes de cerrar el negocio.',
    );
    return parts.join(' ');
  }

  parts.push(`${name} available in Barranquilla.`);
  const specs: string[] = [];
  if (vehicle.mileage != null) specs.push(`${formatKm(vehicle.mileage, 'en')} on the odometer`);
  if (vehicle.engineCc) specs.push(`${formatEngine(vehicle.engineCc)} engine`);
  if (vehicle.fuel) specs.push(vehicle.fuel.toLowerCase());
  if (vehicle.transmission) specs.push(`${vehicle.transmission === 'Automatica' ? 'automatic' : 'manual'} transmission`);
  if (specs.length) parts.push(`It comes with ${specs.join(', ')}.`);

  const equipment: string[] = [];
  if (vehicle.airConditioning) equipment.push('air conditioning');
  if (vehicle.airbags) equipment.push(`${vehicle.airbags} airbags`);
  if (vehicle.abs) equipment.push('ABS');
  if (vehicle.powerWindows) equipment.push(`${vehicle.powerWindows} power windows`);
  if (vehicle.reverseCamera) equipment.push('rear camera');
  if (vehicle.upholstery) equipment.push(`${vehicle.upholstery.toLowerCase()} upholstery`);
  if (vehicle.armoring) equipment.push(`level ${vehicle.armoring} armoring`);
  if (equipment.length) parts.push(`Equipment: ${equipment.join(', ')}.`);

  parts.push(
    'We take trade-ins and process credit applications. We schedule the visit and review the paperwork with you before closing the deal.',
  );
  return parts.join(' ');
}

/* -------------------------------------------------------------- WhatsApp  */

export const WHATSAPP_NUMBER = '573022525442';

export function whatsappLink(message: string): string {
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}

export function vehicleWhatsappLink(vehicle: Vehicle, locale: Locale): string {
  const message =
    locale === 'es'
      ? `Hola, me interesa el ${vehicle.title} (${formatPrice(vehicle.price, 'es')}) publicado en MiCarroYa. ¿Sigue disponible?`
      : `Hello, I am interested in the ${vehicle.title} (${formatPrice(vehicle.price, 'en')}) listed on MiCarroYa. Is it still available?`;
  return whatsappLink(message);
}

/* ---------------------------------------------------------------- schema  */

export function vehicleJsonLd(vehicle: Vehicle, locale: Locale, url: string) {
  const specs = t(locale);
  return {
    '@context': 'https://schema.org',
    '@type': 'Car',
    name: vehicle.title,
    url,
    image: vehicle.gallery.map((image) => new URL(image, url).toString()).slice(0, 8),
    description: vehicleDescription(vehicle, locale),
    brand: { '@type': 'Brand', name: vehicle.make },
    model: vehicle.model,
    vehicleModelDate: String(vehicle.year),
    bodyType: vehicle.bodyType || undefined,
    color: vehicle.color || undefined,
    vehicleTransmission: vehicle.transmission ? transmissionLabel(vehicle.transmission, locale) : undefined,
    fuelType: vehicle.fuel || undefined,
    mileageFromOdometer: vehicle.mileage
      ? { '@type': 'QuantitativeValue', value: vehicle.mileage, unitCode: 'KMT' }
      : undefined,
    numberOfDoors: vehicle.doors ?? undefined,
    seatingCapacity: vehicle.seats ?? undefined,
    itemCondition: 'https://schema.org/UsedCondition',
    offers: {
      '@type': 'Offer',
      price: vehicle.price || undefined,
      priceCurrency: 'COP',
      availability: 'https://schema.org/InStock',
      seller: { '@type': 'AutoDealer', name: 'OKAUTOMOTRIZ SAS' },
    },
    additionalProperty: vehicle.airbags
      ? {
          '@type': 'PropertyValue',
          name: specs.detail.features,
          value: `${vehicle.airbags} airbags`,
        }
      : undefined,
  };
}
