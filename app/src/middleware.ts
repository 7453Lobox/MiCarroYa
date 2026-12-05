import { defineMiddleware } from 'astro/middleware';
import { allowedOrigins, siteUrl } from './lib/server/config';
import { consumeRateLimit } from './lib/server/rate-limit';
import { json } from './lib/server/responses';
import { isLocalHost, resolveSurface, surfaceUrl, type Surface } from './lib/surface';

const csp = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "frame-src 'none'",
  "manifest-src 'self'",
  "form-action 'self' https://*.supabase.co",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob: https:",
  "connect-src 'self' https://*.supabase.co",
].join('; ');

function harden(
  response: Response,
  options: { surface: Surface; isPrivate: boolean; secure: boolean },
): Response {
  response.headers.set('Content-Security-Policy', csp);
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('Permissions-Policy', 'geolocation=(), microphone=(), camera=(self)');
  response.headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  response.headers.set('X-Powered-By-Config', siteUrl());

  if (options.secure) {
    response.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  if (options.surface !== 'public') {
    response.headers.set('Vary', 'Host');
  }
  if (options.isPrivate) {
    response.headers.set('Cache-Control', 'no-store, max-age=0');
    response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  }
  return response;
}

export const onRequest = defineMiddleware(async (context, next) => {
  const { pathname } = context.url;

  // El adaptador de Node puede construir `context.url` con la IP de escucha;
  // el host real (y por tanto la superficie) viene en la cabecera Host.
  const hostHeader = context.request.headers.get('host');
  let effectiveUrl = context.url;
  if (hostHeader) {
    try {
      effectiveUrl = new URL(`${context.url.pathname}${context.url.search}`, `http://${hostHeader}`);
    } catch {
      // Cabecera Host inválida: se usa la URL original.
    }
  }

  const surface = resolveSurface(effectiveUrl);
  const local = isLocalHost(effectiveUrl.hostname);
  const forwardedProto = context.request.headers
    .get('x-forwarded-proto')
    ?.split(',')[0]
    ?.trim()
    .toLowerCase();
  // Detrás de Nginx el adaptador ve `http`; el esquema real viene en la cabecera.
  const secure = forwardedProto === 'https' || context.url.protocol === 'https:';
  const requestProto = forwardedProto || (context.url.protocol === 'https:' ? 'https' : 'http');
  // Disponible para las páginas y endpoints de esta petición.
  context.locals.surface = surface;

  // En el dominio público el panel y su API viven en otro host.
  if (surface === 'public' && !local) {
    const isPanelPath =
      pathname === '/admin' ||
      pathname.startsWith('/admin/') ||
      pathname.startsWith('/api/admin/');
    if (isPanelPath) {
      const target = new URL(`${pathname}${context.url.search}`, surfaceUrl('admin'));
      return harden(context.redirect(target.toString(), 308), {
        surface,
        isPrivate: true,
        secure,
      });
    }
  }

  // En las superficies administrativas la raíz abre el panel.
  if ((surface === 'admin' || surface === 'dev') && pathname === '/') {
    return harden(context.redirect('/admin/', 302), { surface, isPrivate: true, secure });
  }

  const isApi = pathname.startsWith('/api/');
  const isPanel = pathname === '/admin' || pathname.startsWith('/admin/') || pathname.startsWith('/api/admin/');
  const isSensitivePage = pathname.startsWith('/reset-password/') || pathname.startsWith('/auth/');
  const isPrivate = surface !== 'public' || isApi || isPanel || isSensitivePage;

  if (isApi) {
    const address = context.clientAddress || context.request.headers.get('x-forwarded-for') || 'unknown';
    const strict = /login|signup|forgot|password|social|upload/.test(pathname);
    const limit = strict ? 10 : 120;
    const windowMs = strict ? 15 * 60 * 1000 : 60 * 1000;
    const result = consumeRateLimit(`${address}:${pathname}`, limit, windowMs);
    if (!result.ok) {
      return harden(
        json({ error: 'Demasiadas solicitudes. Intenta de nuevo en unos minutos.' }, 429),
        { surface, isPrivate, secure },
      );
    }

    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(context.request.method)) {
      const origin = context.request.headers.get('origin');
      const host = context.request.headers.get('host');
      const requestUrl = host
        ? `${requestProto}://${host}${context.url.pathname}`
        : context.request.url;
      if (!origin || !allowedOrigins(requestUrl).includes(origin)) {
        return harden(json({ error: 'Solicitud no permitida.' }, 403), {
          surface,
          isPrivate,
          secure,
        });
      }
    }
  }

  if (isPanel) {
    const address = context.clientAddress || 'unknown';
    const result = consumeRateLimit(`${address}:admin-pages`, 300, 60 * 1000);
    if (!result.ok) {
      return harden(new Response('Demasiadas solicitudes.', { status: 429 }), {
        surface,
        isPrivate,
        secure,
      });
    }
  }

  const response = await next();
  return harden(response, { surface, isPrivate, secure });
});
