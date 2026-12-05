import type { APIRoute } from 'astro';
import { sessionFromAuth } from '../../../lib/server/auth';
import { issueSession } from '../../../lib/server/session';
import { requireConfiguredClient } from '../../../lib/server/supabase';
import { surfaceFromRequest } from '../../../lib/surface';

function safeNext(value: string | null, fallback: string): string {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return fallback;
  return value;
}

export const GET: APIRoute = async ({ url, request, cookies }) => {
  const surface = surfaceFromRequest(request);
  const fallback = surface === 'public' ? '/' : '/admin/';
  const code = url.searchParams.get('code');
  const next = safeNext(url.searchParams.get('next'), fallback);

  if (!code) {
    return new Response(null, {
      status: 303,
      headers: { Location: `${fallback}?error=Enlace%20de%20acceso%20no%20v%C3%A1lido` },
    });
  }

  try {
    const client = requireConfiguredClient();
    const { data, error } = await client.auth.exchangeCodeForSession(code);
    if (error || !data.session) throw new Error('No se pudo completar el acceso.');

    const session = await sessionFromAuth(data.session, surface);
    issueSession(cookies, session, surface);

    const mfa = surface === 'dev' && session.aal !== 'aal2' ? '?mfa=1' : '';
    return new Response(null, { status: 303, headers: { Location: `${next}${mfa}` } });
  } catch (error) {
    const message = encodeURIComponent(
      error instanceof Error ? error.message : 'No se pudo completar el acceso.',
    );
    return new Response(null, { status: 303, headers: { Location: `${fallback}?error=${message}` } });
  }
};
