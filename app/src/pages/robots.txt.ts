import type { APIRoute } from 'astro';
import { siteUrl } from '../lib/server/config';

export const GET: APIRoute = () => {
  const body = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin/',
    'Disallow: /api/',
    'Disallow: /reset-password/',
    'Disallow: /auth/',
    'Disallow: /*?token=',
    `Sitemap: ${siteUrl()}/sitemap.xml`,
    '',
  ].join('\n');

  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
};
