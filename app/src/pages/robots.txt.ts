import type { APIRoute } from 'astro';
import { siteUrl } from '../lib/server/config';

export const GET: APIRoute = () => {
  const body = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /classified-one/',
    'Disallow: /reset-password/',
    'Disallow: /auth/',
    'Disallow: /*?token=',
    '',
    '# Las superficies administrativas viven en otros dominios y no se indexan.',
    'User-agent: GPTBot',
    'Allow: /',
    'Disallow: /api/',
    '',
    'User-agent: CCBot',
    'Allow: /',
    'Disallow: /api/',
    '',
    `Sitemap: ${siteUrl().replace(/\/$/, '')}/sitemap.xml`,
    '',
  ].join('\n');

  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
};
