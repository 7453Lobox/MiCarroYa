import type { APIRoute } from 'astro';
import { siteUrl } from '../lib/server/config';

const paths = [
  { path: '/', priority: '1.0' },
  { path: '/classified-one/', priority: '1.0' },
  { path: '/classified-one/add-car', priority: '0.8' },
  { path: '/classified-one/loginregister/', priority: '0.6' },
  { path: '/classified-one/author/demo/', priority: '0.5' },
  { path: '/classified-one/author/trader/', priority: '0.5' },
];

function escapeXml(value: string): string {
  return value.replace(/[<>&'"]/g, (char) => {
    const map: Record<string, string> = { '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' };
    return map[char];
  });
}

export const GET: APIRoute = () => {
  const base = escapeXml(siteUrl());
  const urls = paths
    .map(
      ({ path, priority }) => `  <url>
    <loc>${base}${path}</loc>
    <changefreq>weekly</changefreq>
    <priority>${priority}</priority>
  </url>`,
    )
    .join('\n');
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>`;

  return new Response(body, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
};
