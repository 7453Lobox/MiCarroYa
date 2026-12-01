#!/usr/bin/env node
/**
 * build-inventory.mjs
 *
 * Fase 0 · Conciliación del inventario MiCarroYa.
 *
 * Fuentes:
 *   1. https://okautomotriz.com/vehiculos/  (sitemap de productos + página de cada vehículo)
 *      -> inventario VIVO: qué se publica hoy, precio actual, placa enmascarada, portada.
 *   2. Export CSV público del sitio (admin-ajax.php?action=exportar_productos_csv)
 *      -> marca / modelo / versión / año / caja / cilindraje / ciudad.
 *   3. Catálogo local `catalog-okautomotriz-sas/items.json`
 *      -> descripción larga y precio de lista anterior (snapshot histórico).
 *   4. Catálogo local `catalog-okautomotriz-sas/Vehículos/`
 *      -> galerías de fotos.
 *
 * Salida:
 *   data/inventory.master.csv   (UTF-8 con BOM, abrible en Excel)
 *   data/inventory.master.json  (misma data tipada)
 *   data/inventory.report.md    (conciliación, conflictos y pendientes)
 *
 * Uso:
 *   node scripts/build-inventory.mjs [--offline]
 *
 * --offline usa la caché en data/.cache y no toca la red.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(APP_DIR, 'data');
const CACHE_DIR = path.join(DATA_DIR, '.cache');
const CATALOG_DIR =
  process.env.CATALOG_DIR || 'D:/Descargas/Catálogo OK Automotriz/catalog-okautomotriz-sas';
const GALLERY_DIR = path.join(CATALOG_DIR, 'Vehículos');
const WEBSITE = 'https://okautomotriz.com';
const OFFLINE = process.argv.includes('--offline');

const NOTES = [];

/* ------------------------------------------------------------------ utils */

function stripAccents(s) {
  return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function cleanText(s) {
  return String(s ?? '')
    .replace(/\r/g, '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}]/gu, '')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

function slugify(s) {
  return stripAccents(cleanText(s))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function normalizeKey(s) {
  return stripAccents(cleanText(s)).toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
}

function money(n) {
  return Number.isFinite(n) ? Math.round(n) : '';
}

async function fetchText(url, cacheName) {
  const cachePath = path.join(CACHE_DIR, cacheName);
  if (OFFLINE) {
    if (!fs.existsSync(cachePath)) throw new Error(`Sin caché para ${url}`);
    return fs.readFileSync(cachePath, 'utf8');
  }
  const res = await fetch(url, {
    headers: { 'user-agent': 'MiCarroYa inventory sync (+https://micarroya.xatrix.co)' },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} en ${url}`);
  const text = await res.text();
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  fs.writeFileSync(cachePath, text, 'utf8');
  return text;
}

/* --------------------------------------------------------------- CSV parse */

function parseCsv(text, delimiter = ';') {
  const clean = text.replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;

  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (quoted) {
      if (c === '"') {
        if (clean[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === delimiter) {
      row.push(cell);
      cell = '';
    } else if (c === '\n') {
      row.push(cell);
      cell = '';
      rows.push(row);
      row = [];
    } else if (c !== '\r') cell += c;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }

  const header = rows.shift()?.map((h) => h.trim()) ?? [];
  return rows
    .filter((r) => r.some((v) => v.trim() !== ''))
    .map((r) => Object.fromEntries(header.map((h, i) => [h, (r[i] ?? '').trim()])));
}

/* -------------------------------------------------- extracción de fichas  */

const SPEC_MAP = {
  modelo: 'year',
  transmision: 'transmission_raw',
  direccion: 'steering',
  cilindraje: 'engine_liters',
  kilometraje: 'mileage_km',
  combustible: 'fuel',
  traccion: 'drivetrain',
  'aire acondicionado': 'air_conditioning',
  cojineria: 'upholstery',
  asegurable: 'insurable',
  'vidrios electricos': 'power_windows',
  abs: 'abs',
  'camara de reversa': 'reverse_camera',
  airbags: 'airbags',
  'retrovisores electricos': 'power_mirrors',
  soat: 'soat',
  blindaje: 'armoring',
};

function parseSpecs(description) {
  const specs = {};
  // Conserva letras, números y puntuación útil; elimina emojis y símbolos que
  // aparecen pegados a las etiquetas del catálogo (p. ej. "Combustible⛽:").
  // Se quitan las tildes porque las fichas escriben "Transmisión", "Dirección"
  // o "Cojinería" y las etiquetas del mapa van sin tilde.
  const text = stripAccents(cleanText(description))
    .replace(/[^\p{L}\p{N}\s:.,\-\/()%]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const labels = Object.keys(SPEC_MAP).sort((a, b) => b.length - a.length);
  const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const labelRe = new RegExp(`(${labels.map(escapeRe).join('|')})\\s*[:：]`, 'gi');

  const hits = [...text.matchAll(labelRe)].map((m) => ({
    key: SPEC_MAP[stripAccents(m[1]).trim().toLowerCase()],
    valueStart: m.index + m[0].length,
    labelStart: m.index,
  }));

  hits.forEach((hit, i) => {
    const nextStart = i + 1 < hits.length ? hits[i + 1].labelStart : text.length;
    const value = text.slice(hit.valueStart, nextStart).trim();
    if (hit.key && value) specs[hit.key] = value;
  });

  // Kilometraje: "152.054" (miles con punto) o "73.000 KM".
  if (specs.mileage_km) {
    const digits = String(specs.mileage_km).replace(/[^\d]/g, '');
    specs.mileage_km = digits ? Number(digits) : null;
  }
  if (specs.year) {
    const y = String(specs.year).match(/\d{4}/);
    specs.year = y ? Number(y[0]) : null;
  }
  if (specs.engine_liters) {
    const l = parseFloat(String(specs.engine_liters).replace(',', '.'));
    specs.engine_liters = Number.isFinite(l) ? l : null;
  }
  if (specs.engine_liters) specs.engine_cc = Math.round(specs.engine_liters * 1000);

  // "Airbags: 4" (a veces la ficha encadena varios números sin separador).
  if (specs.airbags != null) {
    const first = String(specs.airbags).match(/\d{1,2}/);
    const n = first ? Number(first[0]) : 0;
    specs.airbags = n >= 1 && n <= 12 ? n : null;
  }

  // El SOAT solo se conserva si el valor parece una fecha o un estado corto.
  if (specs.soat && String(specs.soat).length > 40) specs.soat = '';

  // "Blindaje 2" a veces aparece suelto, sin dos puntos.
  const armor = text.match(/Blindaje\s*[:\s]\s*(\d{1,2})/i);
  if (armor) specs.armoring = Number(armor[1]);

  return specs;
}

function normalizeTransmission(...candidates) {
  const raw = stripAccents(candidates.filter(Boolean).join(' ')).toLowerCase();
  if (/\b(at|aut|automatic|automatica|tiptronic|tiptronica)\b/.test(raw)) return 'Automatica';
  if (/\b(mt|mecanic|mecanica|manual)\b/.test(raw)) return 'Mecanica';
  return '';
}

const VERSION_FIXES = [
  [/^alluere\s*tp$/i, 'Allure Tp'],
  [/^trindline$/i, 'Trendline'],
  [/^trin[d]?line$/i, 'Trendline'],
  [/^stepwey$/i, 'Stepway'],
  [/^stepwey\s+(.*)$/i, 'Stepway $1'],
];

const ACRONYMS = new Set([
  'AT', 'MT', 'CVT', '4X4', '4X2', '4WD', 'AWD', '2WD',
  'GT', 'GL', 'GLS', 'LS', 'LT', 'LTZ', 'RS', 'SE', 'SEL', 'SEL', 'S',
  'TX', 'TX-L', '16V', '8V', 'TSI', 'TDI', 'HDI', 'ABS', 'SUV',
  'BLIN', 'NIVEL2', 'TP',
]);

function titleCaseWord(word) {
  const bare = word.replace(/[^A-Za-z0-9\-]/g, '');
  if (!bare) return word;
  if (/^\d/.test(bare)) return word;
  if (ACRONYMS.has(bare.toUpperCase())) return word.toUpperCase();
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

function titleCase(text) {
  return String(text ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .map(titleCaseWord)
    .join(' ');
}

function normalizeVersion(raw) {
  let version = cleanText(raw);
  for (const [re, replacement] of VERSION_FIXES) version = version.replace(re, replacement);
  version = version
    .replace(/\bLIFE\s*\+/gi, 'Life +')
    // "BLIN NIVEL2"/"BLIN 2" es blindaje, no versión: va en su propio campo.
    .replace(/\bBLIN(DAJE)?\s*(NIVEL\s*\d+|\d+)?\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return titleCase(version);
}

function normalizeFuel(...candidates) {
  const raw = candidates.filter(Boolean).join(' ').toLowerCase();
  if (raw.includes('diesel') || raw.includes('diésel')) return 'Diesel';
  if (raw.includes('hibrid')) return 'Hibrido';
  if (raw.includes('electric')) return 'Electrico';
  if (raw.includes('gasolina')) return 'Gasolina';
  return '';
}

/* ------------------------------------------------------- fuente 1: web     */

async function readWebsiteSitemap() {
  const xml = await fetchText(`${WEBSITE}/product-sitemap.xml`, 'product-sitemap.xml');
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)]
    .map((m) => m[1].trim())
    .filter((u) => u.includes('/vehiculo/'));
}

async function readWebsiteVehicle(url) {
  const slug = url.replace(/\/$/, '').split('/').pop();
  const html = await fetchText(url, `vehicle-${slug}.html`);
  const meta = (name) =>
    html.match(new RegExp(`<meta[^>]+property="${name}"[^>]+content="([^"]*)"`, 'i'))?.[1] ??
    html.match(new RegExp(`<meta[^>]+content="([^"]*)"[^>]+property="${name}"`, 'i'))?.[1] ??
    '';

  const decode = (s) =>
    s
      .replace(/&quot;/g, '"')
      .replace(/&#0?39;/g, "'")
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>');

  return {
    url,
    slug,
    title: decode(meta('og:title')).replace(/\s*-\s*OK Automotriz$/, '').trim(),
    description: decode(meta('og:description')),
    cover: meta('og:image'),
    modified: html.match(/property="article:modified_time" content="([^"]+)"/)?.[1] ?? '',
  };
}

/* --------------------------------------------------- fuente 3: catálogo    */

const MAKE_TOKENS = new Set([
  'RENAULT',
  'TOYOTA',
  'CHEVROLET',
  'KIA',
  'MAZDA',
  'PEUGEOT',
  'FORD',
  'VOLKSWAGEN',
  'VOLKSWAGUEN',
  'NISSAN',
  'HYUNDAI',
  'HONDA',
  'SUZUKI',
  'BMW',
  'MERCEDES',
  'AUDI',
  'JEEP',
  'DODGE',
  'MITSUBISHI',
  'SUBARU',
  'VOLVO',
  'SEAT',
  'SKODA',
  'CITROEN',
  'FIAT',
  'CHERY',
  'JAC',
  'GREAT',
  'MG',
  'LAND',
  'MINI',
  'PORSCHE',
  'LEXUS',
]);

const MAKE_CANON = [
  [/^(RENAULT|REN|AULT|RENALT)$/, 'Renault'],
  [/^TOYOTA$/, 'Toyota'],
  [/^CHEVROLET$/, 'Chevrolet'],
  [/^KIA$/, 'Kia'],
  [/^MAZDA$/, 'Mazda'],
  [/^PEUGEOT$/, 'Peugeot'],
  [/^FORD$/, 'Ford'],
  [/^(VOLKSWAGEN|VOLKSWAGUEN)$/, 'Volkswagen'],
  [/^NISSAN$/, 'Nissan'],
  [/^HYUNDAI$/, 'Hyundai'],
  [/^HONDA$/, 'Honda'],
  [/^SUZUKI$/, 'Suzuki'],
  [/^BMW$/, 'BMW'],
  [/^MERCEDES$/, 'Mercedes-Benz'],
  [/^AUDI$/, 'Audi'],
  [/^JEEP$/, 'Jeep'],
  [/^DODGE$/, 'Dodge'],
  [/^MITSUBISHI$/, 'Mitsubishi'],
  [/^SUBARU$/, 'Subaru'],
  [/^VOLVO$/, 'Volvo'],
  [/^SEAT$/, 'Seat'],
  [/^SKODA$/, 'Skoda'],
  [/^CITROEN$/, 'Citroen'],
  [/^FIAT$/, 'Fiat'],
  [/^CHERY$/, 'Chery'],
  [/^JAC$/, 'JAC'],
  [/^MG$/, 'MG'],
  [/^MINI$/, 'Mini'],
  [/^PORSCHE$/, 'Porsche'],
  [/^LEXUS$/, 'Lexus'],
];

const MODEL_CANON = {
  STEPWEY: 'Stepway',
  STEPWAY: 'Stepway',
  ONIX: 'Onix',
  EQUINOX: 'Equinox',
  PICANTO: 'Picanto',
  FORTUNER: 'Fortuner',
  PRADO: 'Prado',
  EXPLORER: 'Explorer',
  CAPTUR: 'Captur',
  SANDERO: 'Sandero',
  LOGAN: 'Logan',
  KWID: 'Kwid',
  BEAT: 'Beat',
  VOYAGE: 'Voyage',
  GOL: 'Gol',
  POLO: 'Polo',
  MAZDA: 'Mazda',
  COROLLA: 'Corolla',
  HILUX: 'Hilux',
};

function canonicalMake(raw) {
  const words = normalizeKey(raw).split(' ');
  for (const word of words) {
    const hit = MAKE_CANON.find(([re]) => re.test(word));
    if (hit) return hit[1];
  }
  // "REN AULT" se normaliza a dos tokens.
  const joined = normalizeKey(raw).replace(/\s+/g, '');
  if (/RENAULT/.test(joined)) return 'Renault';
  if (/VOLKSWAGEN/.test(joined)) return 'Volkswagen';
  return cleanText(raw);
}

function modelCase(raw) {
  const key = normalizeKey(raw).replace(/\s+/g, '');
  if (MODEL_CANON[key]) return MODEL_CANON[key];
  const nice = cleanText(raw);
  if (!nice) return '';
  return nice.length <= 4 && /^[A-Z0-9]+$/.test(nice)
    ? nice
    : nice.charAt(0).toUpperCase() + nice.slice(1).toLowerCase();
}

/** Separa un título libre en marca / modelo / versión / año. */
function splitVehicleTitle(title) {
  const normalized = normalizeKey(title).replace(/\bREN\s+AULT\b/g, 'RENAULT');
  const words = normalized.split(' ');
  const makeIndex = words.findIndex((w) => MAKE_TOKENS.has(w));
  const make = canonicalMake(title);
  const modelRaw = makeIndex >= 0 ? (words[makeIndex + 1] ?? '') : '';

  const trimWords = [];
  for (let i = makeIndex + 2; i < words.length; i++) {
    const word = words[i];
    if (/^\d/.test(word) || /^(MT|AT|AUT|TIPTRONIC|TIPTONICA|MECANICO|MECANICA|16V|8V)$/.test(word)) break;
    if (word.length < 2) continue;
    trimWords.push(word);
  }

  return {
    make,
    model: modelCase(modelRaw),
    version: titleCase(trimWords.join(' ')),
    year: yearOf(title),
  };
}

function sameVehicle(a, b) {
  if (!a.make || !b.make) return false;
  if (normalizeKey(a.make) !== normalizeKey(b.make)) return false;
  if (!a.model || !b.model) return false;
  if (normalizeKey(a.model) !== normalizeKey(b.model)) return false;
  if (a.year && b.year && a.year !== b.year) return false;
  return true;
}

function readCatalog() {
  const raw = JSON.parse(fs.readFileSync(path.join(CATALOG_DIR, 'items.json'), 'utf8'));
  return raw.items.map((it) => {
    const prices = [...String(it.price ?? '').matchAll(/\$\s*([\d.]+)/g)]
      .map((m) => Number(m[1].replace(/\./g, '')))
      .filter(Number.isFinite);
    return {
      id: it.id,
      title: cleanText(it.title),
      description: it.description ?? '',
      image: it.image ? path.join(CATALOG_DIR, it.image).replace(/\\/g, '/') : '',
      sale_price: prices[0] ?? null,
      list_price: prices[1] ?? null,
    };
  });
}

/* ------------------------------------------------------ fuente 4: fotos    */

function readGalleryFolders() {
  if (!fs.existsSync(GALLERY_DIR)) return [];
  return fs
    .readdirSync(GALLERY_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => {
      const full = path.join(GALLERY_DIR, d.name);
      const files = fs
        .readdirSync(full, { withFileTypes: true })
        .filter((f) => f.isFile() && /\.(webp|jpe?g|png)$/i.test(f.name))
        .map((f) => path.join(full, f.name).replace(/\\/g, '/'))
        .sort();
      return { folder: d.name, path: full.replace(/\\/g, '/'), files };
    });
}

/* --------------------------------------------------------- conciliación    */

const TOKEN_FIXES = {
  'REN': 'RENAULT',
  'AULT': 'RENAULT',
  'RENALT': 'RENAULT',
  'VOLKSWAGUEN': 'VOLKSWAGEN',
  'STEPWEY': 'STEPWAY',
  'STEPWAY': 'STEPWAY',
  'TRINDLINE': 'TRENDLINE',
};

function tokenSet(s) {
  return new Set(
    normalizeKey(s)
      .split(' ')
      .map((t) => TOKEN_FIXES[t] ?? t)
      .filter((t) => t.length > 1 && !/^(MT|AT|AUT|AUTOMATICA|MECANICA|TIPTONIC|TIPTONICA)$/.test(t))
      .filter((t) => !/^(19|20)\d{2}$/.test(t))
      // Descarta motores (2, 0, 16, 25) pero conserva modelos numéricos (5008, 208).
      .filter((t) => !/^\d{1,2}$/.test(t)),
  );
}

function yearOf(s) {
  const years = [...String(s ?? '').matchAll(/\b(19[5-9]\d|20\d{2})\b/g)].map((m) => Number(m[1]));
  return years.length ? Math.max(...years) : null;
}

/**
 * Empareja por tokens compartidos + año.
 * Exige al menos 2 tokens en común para no confundir modelos con un solo token
 * genérico (p. ej. Sandero Life 2022 vs Logan Life 2022).
 */
function matchByScore(source, candidates, sourceLabel, getText, getYear, minShared = 2) {
  const sourceTokens = tokenSet(getText(source));
  const sourceYear = getYear(source);

  const scored = candidates
    .map((candidate) => {
      const candidateTokens = tokenSet(getText(candidate));
      let shared = 0;
      for (const token of sourceTokens) if (candidateTokens.has(token)) shared++;
      const union = new Set([...sourceTokens, ...candidateTokens]);
      const jaccard = union.size ? shared / union.size : 0;
      const similarity = shared ? shared / Math.min(sourceTokens.size, candidateTokens.size) : 0;
      const candidateYear = getYear(candidate);
      let score = similarity;
      if (sourceYear && candidateYear) score += sourceYear === candidateYear ? 0.35 : -0.6;
      return { candidate, score, shared, jaccard };
    })
    .filter((entry) => entry.shared >= minShared)
    .sort((a, b) => b.score - a.score || b.jaccard - a.jaccard);

  const best = scored[0];
  const second = scored[1];

  if (!best || best.score < 0.6) return { match: null };
  if (
    second &&
    best.score === second.score &&
    best.jaccard === second.jaccard
  ) {
    NOTES.push(
      `Coincidencia ambigua para ${sourceLabel}: "${getText(best.candidate)}" vs "${getText(second.candidate)}". Se toma la primera; revisar.`,
    );
  }
  return { match: best.candidate };
}

/* ------------------------------------------------------------------ main   */

async function main() {
  fs.mkdirSync(DATA_DIR, { recursive: true });

  const [sitemapUrls, csvText] = await Promise.all([
    readWebsiteSitemap(),
    fetchText(
      `${WEBSITE}/wp-admin/admin-ajax.php?action=exportar_productos_csv`,
      'okautomotriz-export.csv',
    ),
  ]);

  const websitePages = [];
  for (const url of sitemapUrls) {
    try {
      websitePages.push(await readWebsiteVehicle(url));
    } catch (error) {
      NOTES.push(`No se pudo leer ${url}: ${error.message}`);
    }
  }

  const csvRows = parseCsv(csvText);
  const catalog = readCatalog();
  const galleries = readGalleryFolders();
  const conflicts = [];

  // --- 1. Inventario vivo = CSV (precio/placa/caja) cruzado con la página del producto.
  const live = csvRows.map((row) => {
    const name = cleanText(row['Nombre']);
    const page =
      matchByScore(
        row,
        websitePages,
        `producto "${name}"`,
        (x) => x['Nombre'] ?? x.title ?? '',
        (x) => Number(x['Año']) || yearOf(x.title),
      ).match ?? null;

    const specs = parseSpecs(page?.description || '');
    const year = Number(row['Año']) || specs.year || null;
    // "Cilindraje" puede venir como "1.6", "2.0", "1600" o con un cero de más
    // (p. ej. "10000" para el Onix 1.0). Se corrige cuando es implausible.
    const rawCc = parseFloat(String(row['Cilindraje']).replace(',', '.'));
    let engineCc = Number.isFinite(rawCc)
      ? rawCc < 10
        ? Math.round(rawCc * 1000)
        : Math.round(rawCc)
      : specs.engine_cc || null;
    if (engineCc && engineCc > 6000) {
      engineCc = specs.engine_cc && specs.engine_cc <= 6000 ? specs.engine_cc : Math.round(engineCc / 10);
    }
    const make = canonicalMake(row['Marca']);
    const model = modelCase(cleanText(row['Modelo']).replace(/^STEPWEY$/i, 'Stepway'));
    const version = normalizeVersion(row['Versión']);

    return {
      source: 'okautomotriz.com',
      status: 'live',
      title: [make, model, version, year].filter(Boolean).join(' '),
      title_raw: name,
      url: page?.url ?? '',
      published_at: row['Fecha de publicación'],
      make,
      model,
      version,
      year,
      plate_masked: cleanText(row['Placa']),
      city: cleanText(row['Ciudad']),
      transmission: normalizeTransmission(row['Tipo de caja'], specs.transmission_raw),
      engine_cc: engineCc,
      engine_liters: engineCc ? Number((engineCc / 1000).toFixed(2)) : null,
      fuel: normalizeFuel(specs.fuel),
      mileage_km: specs.mileage_km ?? null,
      drivetrain: cleanText(specs.drivetrain || ''),
      seats: null,
      doors: null,
      body_type: '',
      color: '',
      armoring: specs.armoring ?? null,
      soat: cleanText(specs.soat || ''),
      air_conditioning: cleanText(specs.air_conditioning || ''),
      upholstery: cleanText(specs.upholstery || ''),
      airbags: specs.airbags ? Number(String(specs.airbags).replace(/\D/g, '')) : null,
      abs: cleanText(specs.abs || ''),
      power_windows: specs.power_windows
        ? Number(String(specs.power_windows).replace(/\D/g, ''))
        : null,
      reverse_camera: cleanText(specs.reverse_camera || ''),
      price_sale: Number(row['Precio']) || null,
      price_previous: null,
      price_catalog_list: null,
      cover_remote: page?.cover ?? '',
      description_source: cleanText(page?.description || ''),
      catalog_id: null,
      gallery_folder: null,
      gallery_images: [],
      notes: '',
    };
  });

  // --- 2. Catálogo histórico: descripción larga, precio anterior y portada.
  for (const item of catalog) {
    const key = splitVehicleTitle(item.title);
    const match = live.find((veh) => sameVehicle(key, veh));
    if (!match) continue;

    match.catalog_id = item.id;
    if (!match.description_source) match.description_source = cleanText(item.description);
    if (item.sale_price && match.price_sale && item.sale_price > match.price_sale) {
      match.price_previous = item.sale_price;
    }
    match.price_catalog_list = item.list_price;
    if (!match.cover_remote && item.image) match.cover_remote = `file:///${item.image}`;

    // Completa especificaciones que la ficha web no publica usando el catálogo local.
    const localSpecs = parseSpecs(item.description);
    if (localSpecs.mileage_km && match.mileage_km && localSpecs.mileage_km !== match.mileage_km) {
      conflicts.push(
        `${match.title}: kilometraje distinto entre web (${match.mileage_km}) y catálogo (${localSpecs.mileage_km}). Se conserva el de la web.`,
      );
    }
    if (!match.mileage_km && localSpecs.mileage_km) match.mileage_km = localSpecs.mileage_km;
    if (!match.fuel && localSpecs.fuel) match.fuel = normalizeFuel(localSpecs.fuel);
    if (!match.drivetrain && localSpecs.drivetrain) match.drivetrain = cleanText(localSpecs.drivetrain);
    if (!match.engine_cc && localSpecs.engine_cc) {
      match.engine_cc = localSpecs.engine_cc;
      match.engine_liters = localSpecs.engine_liters;
    }
    if (!match.armoring && localSpecs.armoring) match.armoring = localSpecs.armoring;
    if (!match.soat && localSpecs.soat) match.soat = cleanText(localSpecs.soat);
    if (!match.upholstery && localSpecs.upholstery) match.upholstery = cleanText(localSpecs.upholstery);
    if (!match.air_conditioning && localSpecs.air_conditioning) {
      match.air_conditioning = cleanText(localSpecs.air_conditioning);
    }
    if (!match.abs && localSpecs.abs) match.abs = cleanText(localSpecs.abs);
    if (!match.reverse_camera && localSpecs.reverse_camera) {
      match.reverse_camera = cleanText(localSpecs.reverse_camera);
    }
    if (!match.airbags && localSpecs.airbags) {
      match.airbags = Number(String(localSpecs.airbags).replace(/\D/g, ''));
    }
    if (!match.power_windows && localSpecs.power_windows) {
      match.power_windows = Number(String(localSpecs.power_windows).replace(/\D/g, ''));
    }
  }

  // --- 3. Galerías locales (cada carpeta se asigna a un solo vehículo).
  const usedGalleries = new Set();
  for (const veh of live) {
    const available = galleries.filter((g) => !usedGalleries.has(g.folder));
    const { match } = matchByScore(
      veh,
      available,
      `vehículo "${veh.title}"`,
      (x) => x.title || x.folder,
      (x) => x.year ?? yearOf(x.title || x.folder),
    );
    if (!match) continue;
    usedGalleries.add(match.folder);
    veh.gallery_folder = match.folder;
    veh.gallery_images = match.files;
  }

  // --- 4. Catálogo sin equivalente en el sitio vivo => archivados / por confirmar.
  const archived = [];
  for (const item of catalog) {
    const key = splitVehicleTitle(item.title);
    if (live.some((veh) => sameVehicle(key, veh))) continue;

    const specs = parseSpecs(item.description);
    const archivedItem = {
      source: 'catalogo-local',
      status: 'unconfirmed',
      title: [key.make, key.model, key.version, specs.year ?? key.year].filter(Boolean).join(' '),
      title_raw: cleanText(item.title),
      url: '',
      published_at: '',
      make: key.make,
      model: key.model,
      version: key.version,
      year: specs.year ?? key.year,
      plate_masked: '',
      city: 'Atlantico / Barranquilla',
      transmission: normalizeTransmission(specs.transmission_raw),
      engine_cc: specs.engine_cc ?? null,
      engine_liters: specs.engine_liters ?? null,
      fuel: normalizeFuel(specs.fuel),
      mileage_km: specs.mileage_km ?? null,
      drivetrain: cleanText(specs.drivetrain || ''),
      seats: null,
      doors: null,
      body_type: '',
      color: '',
      armoring: specs.armoring ?? null,
      soat: cleanText(specs.soat || ''),
      air_conditioning: cleanText(specs.air_conditioning || ''),
      upholstery: cleanText(specs.upholstery || ''),
      airbags: specs.airbags ? Number(String(specs.airbags).replace(/\D/g, '')) : null,
      abs: cleanText(specs.abs || ''),
      power_windows: specs.power_windows
        ? Number(String(specs.power_windows).replace(/\D/g, ''))
        : null,
      reverse_camera: cleanText(specs.reverse_camera || ''),
      price_sale: item.sale_price,
      price_previous: item.list_price,
      price_catalog_list: item.list_price,
      cover_remote: item.image ? `file:///${item.image}` : '',
      description_source: cleanText(item.description),
      catalog_id: item.id,
      gallery_folder: null,
      gallery_images: [],
      notes: 'Estaba en el catálogo local pero ya no se publica en okautomotriz.com. Confirmar si está vendido o pausado.',
    };

    if (normalizeKey(item.title).includes('GOL') && /POLO/i.test(item.description || '')) {
      archivedItem.notes += ' El título dice GOL TRACK y la descripción POLO TRACK; confirmar modelo real.';
    }

    const gallery = matchByScore(
      archivedItem,
      galleries.filter((g) => !usedGalleries.has(g.folder)),
      `archivado "${archivedItem.title}"`,
      (x) => x.title || x.folder,
      (x) => x.year ?? yearOf(x.title || x.folder),
    ).match;
    if (gallery) {
      archivedItem.gallery_folder = gallery.folder;
      archivedItem.gallery_images = gallery.files;
    }
    archived.push(archivedItem);
  }

  const all = [...live, ...archived];

  // --- 5. Slugs, estado y notas por vehículo.
  const seenSlugs = new Map();
  for (const veh of all) {
    let slug = slugify(`${veh.make} ${veh.model} ${veh.version} ${veh.year}`);
    if (seenSlugs.has(slug)) {
      seenSlugs.set(slug, seenSlugs.get(slug) + 1);
      slug = `${slug}-${seenSlugs.get(slug)}`;
    } else seenSlugs.set(slug, 1);
    veh.slug = slug;

    if (veh.status === 'live') {
      veh.condition = 'usado';
      veh.availability = 'available';
      veh.visible = true;
    } else {
      veh.condition = 'usado';
      veh.availability = 'draft';
      veh.visible = false;
    }

    if (!veh.gallery_folder) {
      veh.notes = [veh.notes, 'Sin galería local: solo portada del sitio.'].filter(Boolean).join(' ');
    }
    if (!veh.mileage_km) {
      veh.notes = [veh.notes, 'Kilometraje no publicado: solicitar a OK Automotriz.'].filter(Boolean).join(' ');
    }
    if (!veh.url && veh.status === 'live') {
      veh.notes = [veh.notes, 'Sin ficha en el sitio: revisar emparejamiento.'].filter(Boolean).join(' ');
    }
  }

  // --- 6. Detección de conflictos entre fuentes.
  for (const veh of live) {
    if (veh.price_previous && veh.price_sale && veh.price_previous <= veh.price_sale) {
      conflicts.push(`${veh.title}: precio anterior (${veh.price_previous}) <= precio actual (${veh.price_sale}).`);
    }
  }
  const mileageMap = new Map();
  for (const veh of live) {
    if (!veh.mileage_km) continue;
    const list = mileageMap.get(veh.mileage_km) ?? [];
    list.push(veh.title);
    mileageMap.set(veh.mileage_km, list);
  }
  for (const [km, titles] of mileageMap) {
    if (titles.length > 1) {
      conflicts.push(
        `Kilometraje idéntico (${km}) en ${titles.length} vehículos distintos: ${titles.join(' / ')}. Verificar si es copia/pega del sitio.`,
      );
    }
  }
  const dupes = new Map();
  for (const veh of live) {
    const key = `${veh.make}|${veh.model}|${veh.version}|${veh.year}`.toUpperCase();
    dupes.set(key, (dupes.get(key) ?? 0) + 1);
  }
  for (const [key, count] of dupes) {
    if (count > 1) {
      conflicts.push(`Posible duplicado (${count}): ${key.replace(/\|/g, ' ')}.`);
    }
  }

  // --- 7. Escritura.
  const columns = [
    'slug',
    'status',
    'titulo',
    'titulo_origen',
    'marca',
    'modelo',
    'version',
    'anio',
    'placa_enmascarada',
    'ciudad',
    'caja',
    'combustible',
    'cilindraje_cc',
    'kilometraje_km',
    'traccion',
    'blindaje',
    'soat',
    'aire_acondicionado',
    'cojineria',
    'airbags',
    'abs',
    'vidrios_electricos',
    'camara_reversa',
    'precio_venta',
    'precio_anterior',
    'precio_lista_catalogo',
    'portada_remota',
    'carpeta_galeria',
    'fotos_galeria',
    'catalogo_id',
    'url_origen',
    'notas',
  ];

  const rowFor = (v) => ({
    slug: v.slug,
    status: v.status,
    titulo: v.title,
    titulo_origen: v.title_raw,
    marca: v.make,
    modelo: v.model,
    version: v.version,
    anio: v.year ?? '',
    placa_enmascarada: v.plate_masked,
    ciudad: v.city,
    caja: v.transmission,
    combustible: v.fuel,
    cilindraje_cc: v.engine_cc ?? '',
    kilometraje_km: v.mileage_km ?? '',
    traccion: v.drivetrain,
    blindaje: v.armoring ?? '',
    soat: v.soat,
    aire_acondicionado: v.air_conditioning,
    cojineria: v.upholstery,
    airbags: v.airbags ?? '',
    abs: v.abs,
    vidrios_electricos: v.power_windows ?? '',
    camara_reversa: v.reverse_camera,
    precio_venta: v.price_sale ?? '',
    precio_anterior: v.price_previous ?? '',
    precio_lista_catalogo: v.price_catalog_list ?? '',
    portada_remota: v.cover_remote,
    carpeta_galeria: v.gallery_folder ?? '',
    fotos_galeria: v.gallery_images.length,
    catalogo_id: v.catalog_id ?? '',
    url_origen: v.url,
    notas: v.notes,
  });

  const esc = (value) => {
    const s = String(value ?? '');
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };

  const csv = [
    columns.join(';'),
    ...all.map((v) => {
      const row = rowFor(v);
      return columns.map((c) => esc(row[c])).join(';');
    }),
  ].join('\r\n');

  fs.writeFileSync(path.join(DATA_DIR, 'inventory.master.csv'), `\uFEFF${csv}\r\n`, 'utf8');
  fs.writeFileSync(
    path.join(DATA_DIR, 'inventory.master.json'),
    JSON.stringify({ generatedAt: new Date().toISOString(), vehicles: all }, null, 2),
    'utf8',
  );

  // --- 8. Reporte.
  const liveWithGallery = live.filter((v) => v.gallery_folder).length;
  const totalPhotos = all.reduce((n, v) => n + v.gallery_images.length, 0);
  const missingMileage = live.filter((v) => !v.mileage_km);
  const missingGallery = live.filter((v) => !v.gallery_folder);

  const report = [
    '# Conciliación de inventario — MiCarroYa',
    '',
    `Generado: ${new Date().toISOString()}`,
    `Modo: ${OFFLINE ? 'offline (caché)' : 'online'}`,
    '',
    '## Resumen',
    '',
    '| Métrica | Valor |',
    '| --- | --- |',
    `| Vehículos publicados hoy (okautomotriz.com) | ${live.length} |`,
    `| Vehículos del catálogo local | ${catalog.length} |`,
    `| Carpetas de galería locales | ${galleries.length} |`,
    `| Publicados con galería local | ${liveWithGallery} / ${live.length} |`,
    `| Fotos de galería totales | ${totalPhotos} |`,
    `| Archivados / por confirmar | ${archived.length} |`,
    '',
    '## Publicados sin kilometraje',
    '',
    ...(missingMileage.length ? missingMileage.map((v) => `- ${v.title}`) : ['- Ninguno']),
    '',
    '## Publicados sin galería local',
    '',
    ...(missingGallery.length ? missingGallery.map((v) => `- ${v.title}`) : ['- Ninguno']),
    '',
    '## Catálogo local ya no publicado (confirmar estado)',
    '',
    ...(archived.length ? archived.map((v) => `- ${v.title} — $${v.price_sale}`) : ['- Ninguno']),
    '',
    '## Conflictos detectados',
    '',
    ...(conflicts.length ? conflicts.map((c) => `- ${c}`) : ['- Ninguno']),
    '',
    '## Notas de emparejamiento',
    '',
    ...(NOTES.length ? NOTES.map((n) => `- ${n}`) : ['- Sin ambigüedades']),
    '',
    '## Pendientes de datos de negocio',
    '',
    '- Placa real (el sitio publica `XXXXX#`): necesaria para identificar cada unidad.',
    '- Precio de compra, comisión y vendedor asignado por vehículo.',
    '- Color, puertas, pasajeros y carrocería (no vienen en ninguna fuente).',
    '- Autorización escrita para reutilizar textos y fotografías.',
    '- Confirmar si los 5 vehículos archivados están vendidos o solo pausados.',
    '',
  ].join('\n');

  fs.writeFileSync(path.join(DATA_DIR, 'inventory.report.md'), report, 'utf8');

  console.log(`OK · ${live.length} publicados · ${archived.length} archivados · ${totalPhotos} fotos`);
  console.log(`CSV   -> ${path.join(DATA_DIR, 'inventory.master.csv')}`);
  console.log(`JSON  -> ${path.join(DATA_DIR, 'inventory.master.json')}`);
  console.log(`Report-> ${path.join(DATA_DIR, 'inventory.report.md')}`);
  if (conflicts.length) console.log(`\nConflictos: ${conflicts.length}\n- ${conflicts.join('\n- ')}`);
  if (NOTES.length) console.log(`\nNotas: ${NOTES.length}\n- ${NOTES.join('\n- ')}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
