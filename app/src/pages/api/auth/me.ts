import type { APIRoute } from 'astro';
import { requireSession } from '../../../lib/server/auth';
import { permissionsFor } from '../../../lib/server/data';
import { json } from '../../../lib/server/responses';

export const GET: APIRoute = async ({ cookies }) => {
  try {
    const session = await requireSession(cookies);
    return json({
      user: { id: session.sub, email: session.email, role: session.role },
      permissions: permissionsFor(session.role),
    });
  } catch {
    return json({ user: null, permissions: null });
  }
};
