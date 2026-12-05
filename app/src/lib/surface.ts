export type Surface = 'public' | 'admin' | 'dev';

const ADMIN_HOST = safeHost(import.meta.env.PUBLIC_ADMIN_URL) ?? 'admin.micarroya.xatrix.co';
const DEV_HOST = safeHost(import.meta.env.PUBLIC_DEV_URL) ?? 'dev.micarroya.xatrix.co';

function safeHost(value: string | undefined): string | null {
  if (!value) return null;
  try {
    return new URL(value).hostname.toLowerCase();
  } catch {
    return value.toLowerCase();
  }
}

export function isLocalHost(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
}

/**
 * Resuelve la superficie en el servidor a partir de la cabecera `Host`.
 * El adaptador de Node puede construir `request.url` con la IP de escucha,
 * así que no se debe confiar solo en `new URL(request.url)`.
 */
export function surfaceFromRequest(request: Request): Surface {
  const host = request.headers.get('host');
  const fallback = new URL(request.url);
  if (!host) return resolveSurface(fallback);
  try {
    return resolveSurface(new URL(`${fallback.pathname}${fallback.search}`, `http://${host}`));
  } catch {
    return resolveSurface(fallback);
  }
}

/**
 * Resuelve la superficie a partir del dominio.
 * En desarrollo local se puede forzar con /panel o /dev en la ruta.
 */
export function resolveSurface(url: URL): Surface {
  const host = url.hostname.toLowerCase();
  if (host === ADMIN_HOST || host.startsWith('admin.')) return 'admin';
  if (host === DEV_HOST || host.startsWith('dev.')) return 'dev';
  if (isLocalHost(host)) {
    if (url.pathname.startsWith('/dev')) return 'dev';
    if (url.pathname.startsWith('/panel')) return 'admin';
  }
  return 'public';
}

/** Dominio canónico de cada superficie, para redirecciones entre hosts. */
export function surfaceUrl(surface: Surface): string {
  if (surface === 'admin') return (import.meta.env.PUBLIC_ADMIN_URL || 'https://admin.micarroya.xatrix.co').replace(/\/$/, '');
  if (surface === 'dev') return (import.meta.env.PUBLIC_DEV_URL || 'https://dev.micarroya.xatrix.co').replace(/\/$/, '');
  return (import.meta.env.PUBLIC_SITE_URL || 'https://micarroya.xatrix.co').replace(/\/$/, '');
}
