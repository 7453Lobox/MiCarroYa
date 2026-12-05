const fallbackOrigin = 'http://localhost:4321';

export function siteUrl(): string {
  return (process.env.APP_ORIGIN || import.meta.env.PUBLIC_SITE_URL || fallbackOrigin).replace(/\/$/, '');
}

export function allowedOrigins(requestUrl = fallbackOrigin): string[] {
  const origins = [siteUrl(), new URL(requestUrl).origin];
  for (const value of [process.env.APP_ORIGIN, import.meta.env.PUBLIC_SITE_URL]) {
    if (value) origins.push(value.replace(/\/$/, ''));
  }
  return [...new Set(origins)];
}

export function secureCookies(): boolean {
  if (process.env.NODE_ENV === 'production') return true;
  try {
    return new URL(siteUrl()).protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Origen real de la petición. Detrás de Nginx el adaptador de Node puede ver
 * la IP de escucha, así que se reconstruye desde `Host` y `X-Forwarded-Proto`.
 */
export function requestOrigin(request: Request): string {
  const host = request.headers.get('host');
  if (!host) return new URL(request.url).origin;
  const forwarded = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
  const proto = forwarded || (host.startsWith('localhost') || host.startsWith('127.') ? 'http' : 'https');
  return `${proto}://${host}`;
}

export function requireSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('Configura SESSION_SECRET con al menos 32 caracteres.');
  }
  return secret;
}
