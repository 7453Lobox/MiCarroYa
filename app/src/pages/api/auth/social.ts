import type { APIRoute } from 'astro';
import type { Provider } from '@supabase/supabase-js';
import { requestOrigin } from '../../../lib/server/config';
import { fail, HttpError, json } from '../../../lib/server/responses';
import { requireConfiguredClient } from '../../../lib/server/supabase';
import { jsonBody, text } from '../../../lib/server/validation';
import { surfaceFromRequest } from '../../../lib/surface';

function safeNext(value: unknown, fallback: string): string {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return fallback;
  return value.slice(0, 300);
}

export const POST: APIRoute = async ({ request }) => {
  try {
    const surface = surfaceFromRequest(request);
    const body = await jsonBody(request);
    const requested = text(body.provider, 'Proveedor', 30).toLowerCase();
    const enabled = (import.meta.env.PUBLIC_SOCIAL_PROVIDERS || 'google')
      .split(',')
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean);
    if (!enabled.includes(requested)) throw new HttpError(400, 'Proveedor de acceso no disponible.');

    const next = safeNext(body.next, surface === 'public' ? '/' : '/admin/');
    const client = requireConfiguredClient();
    const { data, error } = await client.auth.signInWithOAuth({
      provider: requested as Provider,
      options: {
        redirectTo: `${requestOrigin(request)}/api/auth/callback?next=${encodeURIComponent(next)}`,
        scopes: 'email profile',
      },
    });
    if (error || !data.url) throw new HttpError(500, 'No se pudo iniciar el acceso social.');
    return json({ url: data.url });
  } catch (error) {
    return fail(error);
  }
};
