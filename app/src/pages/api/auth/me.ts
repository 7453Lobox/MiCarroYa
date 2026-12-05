import type { APIRoute } from 'astro';
import { requireSession } from '../../../lib/server/auth';
import { permissionsFor } from '../../../lib/server/data';
import { json } from '../../../lib/server/responses';
import { surfaceFromRequest } from '../../../lib/surface';

export const GET: APIRoute = async ({ request, cookies }) => {
  const surface = surfaceFromRequest(request);
  try {
    const session = await requireSession(cookies, surface);
    return json({
      user: {
        id: session.sub,
        email: session.email,
        role: session.role,
        surface: session.surface,
        aal: session.aal,
      },
      permissions: permissionsFor(session.role),
    });
  } catch {
    return json({ user: null, permissions: null });
  }
};
