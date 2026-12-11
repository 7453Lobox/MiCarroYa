import type { APIRoute } from 'astro';
import { siteUrl } from '../lib/server/config';

/**
 * Sitemap del sitio público. Lista las rutas estáticas en ambos idiomas y
 * las fichas de vehículo publicadas, con sus alternativas de idioma.
 */
const routePairs: { es: string; en: string; priority: string }[] = [
  { es: '/', en: '/en', priority: '1.0' },
  { es: '/vehiculos', en: '/en/vehicles', priority: '0.9' },
  { es: '/vender', en: '/en/sell', priority: '0.8' },
  { es: '/cambiar', en: '/en/change', priority: '0.8' },
  { es: '/financiacion', en: '/en/financing', priority: '0.8' },
  { es: '/seguros', en: '/en/insurance', priority: '0.7' },
  { es: '/servicios', en: '/en/services', priority: '0.7' },
  { es: '/transaccion-segura', en: '/en/safe-transaction', priority: '0.7' },
  { es: '/contacto', en: '/en/contact', priority: '0.6' },
  { es: '/legal', en: '/en/legal', priority: '0.4' },
  { es: '/legal/terminos', en: '/en/legal/terminos', priority: '0.3' },
  { es: '/legal/privacidad', en: '/en/legal/privacidad', priority: '0.3' },
  { es: '/legal/envios', en: '/en/legal/envios', priority: '0.3' },
  { es: '/legal/garantias', en: '/en/legal/garantias', priority: '0.3' },
  { es: '/legal/datos', en: '/en/legal/datos', priority: '0.3' },
  { es: '/legal/cookies', en: '/en/legal/cookies', priority: '0.3' },
];

function escapeXml(value: string): string {
  return value.replace(/[<>&'"]/g, (char) => {
    const map: Record<string, string> = { '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' };
    return map[char];
  });
}

function urlEntry(
  base: string,
  loc: string,
  esPath: string,
  enPath: string,
  priority: string,
  lastmod?: string,
): string {
  return `  <url>
    <loc>${escapeXml(base + loc)}</loc>
    <xhtml:link rel="alternate" hreflang="es-CO" href="${escapeXml(base + esPath)}" />
    <xhtml:link rel="alternate" hreflang="en" href="${escapeXml(base + enPath)}" />
    <xhtml:link rel="alternate" hreflang="x-default" href="${escapeXml(base + esPath)}" />
${lastmod ? `    <lastmod>${lastmod}</lastmod>\n` : ''}    <changefreq>weekly</changefreq>
    <priority>${priority}</priority>
  </url>`;
}

/** Emite la pareja ES/EN de una misma página con hreflang correcto. */
function pairEntries(
  base: string,
  esPath: string,
  enPath: string,
  priority: string,
  lastmod?: string,
): string[] {
  return [
    urlEntry(base, esPath, esPath, enPath, priority, lastmod),
    urlEntry(base, enPath, esPath, enPath, priority, lastmod),
  ];
}

export const GET: APIRoute = async () => {
  const base = siteUrl().replace(/\/$/, '');

  // Se importa aquí para no acoplar el sitemap al grafo de build.
  const { getVehicles } = await import('../lib/catalog');
  const vehicles = getVehicles();

  const staticUrls = routePairs.flatMap(({ es, en, priority }) => pairEntries(base, es, en, priority));

  const vehicleUrls = vehicles.flatMap((vehicle) =>
    pairEntries(
      base,
      `/vehiculos/${vehicle.slug}`,
      `/en/vehicles/${vehicle.slug}`,
      '0.8',
      vehicle.publishedAt ? vehicle.publishedAt.slice(0, 10) : undefined,
    ),
  );

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml">
${[...staticUrls, ...vehicleUrls].join('\n')}
</urlset>`;

  return new Response(body, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
};
