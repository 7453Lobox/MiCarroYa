import type { APIRoute } from 'astro';
import { canReviewSubmissions } from '../../../lib/admin';
import { requireStaffSession } from '../../../lib/server/auth';
import { fail, HttpError, json } from '../../../lib/server/responses';
import { getAdminSubmissions, reviewSubmission } from '../../../lib/server/seller';
import { jsonBody } from '../../../lib/server/validation';
import { surfaceFromRequest } from '../../../lib/surface';

export const prerender = false;

export const GET: APIRoute = async ({ request, cookies }) => {
  try {
    const session = await requireStaffSession(cookies, surfaceFromRequest(request));
    return json({ submissions: await getAdminSubmissions(session) });
  } catch (error) {
    return fail(error);
  }
};

export const POST: APIRoute = async ({ request, cookies }) => {
  try {
    const session = await requireStaffSession(cookies, surfaceFromRequest(request));
    if (!canReviewSubmissions(session.role)) {
      throw new HttpError(403, 'Tu rol no puede revisar solicitudes.');
    }
    const body = await jsonBody(request);
    return json(await reviewSubmission(session, body));
  } catch (error) {
    return fail(error);
  }
};
