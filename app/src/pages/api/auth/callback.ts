import type { APIRoute } from 'astro';
import { sessionFromAuth } from '../../../lib/server/auth';
import { issueSession } from '../../../lib/server/session';
import { requireConfiguredClient } from '../../../lib/server/supabase';

function safeNext(value: string | null): string {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return '/admin/';
  return value;
}

export const GET: APIRoute = async ({ url, cookies }) => {
  const code = url.searchParams.get('code');
  const next = safeNext(url.searchParams.get('next'));

  if (!code) {
    return new Response(null, { status: 303, headers: { Location: '/admin/?error=Enlace%20de%20acceso%20no%20v%C3%A1lido' } });
  }

  try {
    const client = requireConfiguredClient();
    const { data, error } = await client.auth.exchangeCodeForSession(code);
    if (error || !data.session) throw new Error('No se pudo completar el acceso.');

    const session = await sessionFromAuth(data.session);
    issueSession(cookies, session);
    return new Response(null, { status: 303, headers: { Location: next } });
  } catch (error) {
    const message = encodeURIComponent(error instanceof Error ? error.message : 'No se pudo completar el acceso.');
    return new Response(null, { status: 303, headers: { Location: `/admin/?error=${message}` } });
  }
};
