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

export function requireSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('Configura SESSION_SECRET con al menos 32 caracteres.');
  }
  return secret;
}
