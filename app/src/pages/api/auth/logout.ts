import type { APIRoute } from 'astro';
import { fail, json } from '../../../lib/server/responses';
import { clearSession, getActiveSession } from '../../../lib/server/session';
import { getAuthedClient } from '../../../lib/server/supabase';
import { surfaceFromRequest } from '../../../lib/surface';

export const POST: APIRoute = async ({ request, cookies }) => {
  const surface = surfaceFromRequest(request);
  try {
    const session = await getActiveSession(cookies, surface).catch(() => null);
    if (session) {
      const client = getAuthedClient(session.accessToken);
      await client?.auth.signOut();
    }
    return json({ ok: true });
  } catch (error) {
    return fail(error);
  } finally {
    // Solo se cierra la sesión de esta superficie.
    clearSession(cookies, surface);
  }
};
