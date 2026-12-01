import { defineMiddleware } from 'astro/middleware';
import { allowedOrigins, siteUrl } from './lib/server/config';
import { consumeRateLimit } from './lib/server/rate-limit';
import { json } from './lib/server/responses';

const csp = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self' https://*.supabase.co",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob: https:",
  "connect-src 'self' https://*.supabase.co",
].join('; ');

export const onRequest = defineMiddleware(async (context, next) => {
  const { pathname } = context.url;
  const isApi = pathname.startsWith('/api/');
  const isPrivate = isApi || pathname.startsWith('/admin/') || pathname.startsWith('/reset-password/');

  if (isApi) {
    const address = context.clientAddress || context.request.headers.get('x-forwarded-for') || 'unknown';
    const strict = /login|signup|forgot|password|social|upload/.test(pathname);
    const limit = strict ? 10 : 120;
    const windowMs = strict ? 15 * 60 * 1000 : 60 * 1000;
    const result = consumeRateLimit(`${address}:${pathname}`, limit, windowMs);
    if (!result.ok) {
      return json({ error: 'Demasiadas solicitudes. Intenta de nuevo en unos minutos.' }, 429);
    }

    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(context.request.method)) {
      const origin = context.request.headers.get('origin');
      const host = context.request.headers.get('host');
      const requestUrl = host
        ? `${context.url.protocol}//${host}${context.url.pathname}`
        : context.request.url;
      if (!origin || !allowedOrigins(requestUrl).includes(origin)) {
        return json({ error: 'Solicitud no permitida.' }, 403);
      }
    }
  }

  if (isPrivate && pathname.startsWith('/admin/')) {
    const address = context.clientAddress || 'unknown';
    const result = consumeRateLimit(`${address}:admin-pages`, 300, 60 * 1000);
    if (!result.ok) {
      return new Response('Demasiadas solicitudes.', { status: 429 });
    }
  }

  const response = await next();
  response.headers.set('Content-Security-Policy', csp);
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('Permissions-Policy', 'geolocation=(), microphone=(), camera=(self)');
  response.headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  if (context.url.protocol === 'https:') {
    response.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  if (isPrivate) {
    response.headers.set('Cache-Control', 'no-store, max-age=0');
    response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  }
  response.headers.set('X-Powered-By-Config', siteUrl());
  return response;
});
