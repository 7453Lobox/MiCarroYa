import type { APIRoute } from 'astro';
import { requireSession } from '../../../lib/server/auth';
import { permissionsFor } from '../../../lib/server/data';
import { json } from '../../../lib/server/responses';
import { getAuthedClient } from '../../../lib/server/supabase';
import { surfaceFromRequest } from '../../../lib/surface';

export const GET: APIRoute = async ({ request, cookies }) => {
  const surface = surfaceFromRequest(request);
  try {
    const session = await requireSession(cookies, surface);
    let name = '';
    let phone = '';
    const client = getAuthedClient(session.accessToken);
    if (client) {
      const { data } = await client
        .from('profiles')
        .select('display_name,phone')
        .eq('id', session.sub)
        .maybeSingle();
      name = String(data?.display_name || '');
      phone = String(data?.phone || '');
    }
    return json({
      user: {
        id: session.sub,
        email: session.email,
        role: session.role,
        surface: session.surface,
        aal: session.aal,
        name,
        phone,
      },
      permissions: permissionsFor(session.role),
    });
  } catch {
    return json({ user: null, permissions: null });
  }
};
