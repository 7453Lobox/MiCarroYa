import type { APIRoute } from 'astro';
import { requireStaffSession } from '../../../lib/server/auth';
import { getAdminData } from '../../../lib/server/data';
import { fail, json } from '../../../lib/server/responses';

export const GET: APIRoute = async ({ cookies }) => {
  try {
    const session = await requireStaffSession(cookies);
    return json(await getAdminData(session));
  } catch (error) {
    return fail(error);
  }
};
