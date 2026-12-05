import type { APIRoute } from 'astro';
import { requireStaffSession } from '../../../lib/server/auth';
import { getAdminData } from '../../../lib/server/data';
import { fail, json } from '../../../lib/server/responses';
import { surfaceFromRequest } from '../../../lib/surface';

export const GET: APIRoute = async ({ request, cookies }) => {
  try {
    const session = await requireStaffSession(cookies, surfaceFromRequest(request));
    return json(await getAdminData(session));
  } catch (error) {
    return fail(error);
  }
};
