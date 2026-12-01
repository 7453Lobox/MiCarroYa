/**
 * Copia las fotos del inventario a app/public/vehiculos/<slug>/ y las portadas
 * del sitio original, para que el frontend las sirva desde el mismo dominio.
 *
 * Salida:
 *   app/public/vehiculos/<slug>/cover.jpg
 *   app/public/vehiculos/<slug>/01.jpg ...
 *   app/data/media.json  (slug -> { cover, gallery[] })
 *
 * Es idempotente: si el archivo ya existe, no lo vuelve a descargar.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.resolve(here, '..');
const inventoryPath = path.join(appDir, 'data', 'inventory.master.json');
const outRoot = path.join(appDir, 'public', 'vehiculos');
const mediaPath = path.join(appDir, 'data', 'media.json');

const inventory = JSON.parse(fs.readFileSync(inventoryPath, 'utf8'));

function extOf(file) {
  const ext = path.extname(file).toLowerCase();
  return ext === '.jpeg' ? '.jpg' : ext;
}

function copyLocal(source, target) {
  if (!fs.existsSync(source)) return false;
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(source, target);
  return true;
}

async function download(url, target) {
  if (fs.existsSync(target) && fs.statSync(target).size > 1024) return true;
  const response = await fetch(url, {
    headers: { 'user-agent': 'MiCarroYa bildimporter/1.0' },
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) {
    console.warn(`  ! ${response.status} ${url}`);
    return false;
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length < 1024) return false;
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, buffer);
  return true;
}

const media = {};
let copied = 0;
let downloaded = 0;
let missing = 0;

for (const vehicle of inventory.vehicles) {
  const slug = vehicle.slug;
  const vslugDir = path.join(outRoot, slug);
  const entry = { cover: '', gallery: [] };

  // Galería local (la primera foto también sirve de respaldo si no hay portada).
  vehicle.gallery_images.forEach((source, index) => {
    const ext = extOf(source) || '.jpg';
    const name = `${String(index + 1).padStart(2, '0')}${ext}`;
    const target = path.join(vslugDir, name);
    if (copyLocal(source, target)) {
      entry.gallery.push(`/vehiculos/${slug}/${name}`);
      copied += 1;
    } else {
      missing += 1;
    }
  });

  // Portada del sitio original (formato horizontal, mejor para tarjetas).
  if (vehicle.cover_remote?.startsWith('http')) {
    const isJpeg = /\.jpe?g($|\?)/i.test(vehicle.cover_remote);
    const name = isJpeg ? 'cover.jpg' : 'cover.webp';
    const target = path.join(vslugDir, name);
    if (await download(vehicle.cover_remote, target)) {
      entry.cover = `/vehiculos/${slug}/${name}`;
      downloaded += 1;
    }
  } else if (vehicle.cover_remote?.startsWith('file:')) {
    const source = fileURLToPath(vehicle.cover_remote);
    const ext = extOf(source) || '.jpg';
    const name = `cover${ext}`;
    const target = path.join(vslugDir, name);
    if (copyLocal(source, target)) {
      entry.cover = `/vehiculos/${slug}/${name}`;
      copied += 1;
    }
  }

  if (!entry.cover && entry.gallery.length) entry.cover = entry.gallery[0];

  media[slug] = entry;
  const status = entry.cover ? 'OK' : 'SIN PORTADA';
  console.log(
    `${status.padEnd(10)} ${slug.padEnd(38)} portada:${entry.cover ? 'sí' : 'no'}  fotos:${entry.gallery.length}`,
  );
}

fs.writeFileSync(mediaPath, `${JSON.stringify({ generatedAt: new Date().toISOString(), media }, null, 2)}\n`);

const withGallery = Object.values(media).filter((m) => m.gallery.length).length;
const withCover = Object.values(media).filter((m) => m.cover).length;
console.log(`\nOK · ${Object.keys(media).length} vehículos · ${withCover} portadas · ${withGallery} con galería`);
console.log(`Copiadas ${copied} · descargadas ${downloaded} · faltantes ${missing}`);
console.log(`media.json -> ${mediaPath}`);
