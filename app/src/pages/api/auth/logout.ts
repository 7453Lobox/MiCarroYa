import type { APIRoute } from 'astro';
import { fail, json } from '../../../lib/server/responses';
import { clearSession, getActiveSession } from '../../../lib/server/session';
import { getAuthedClient } from '../../../lib/server/supabase';

export const POST: APIRoute = async ({ cookies }) => {
  try {
    const session = await getActiveSession(cookies).catch(() => null);
    if (session) {
      const client = getAuthedClient(session.accessToken);
      await client?.auth.signOut();
    }
    return json({ ok: true });
  } catch (error) {
    return fail(error);
  } finally {
    clearSession(cookies);
  }
};
