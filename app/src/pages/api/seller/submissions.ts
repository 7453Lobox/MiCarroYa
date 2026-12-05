import type { APIRoute } from 'astro';
import { requireSession } from '../../../lib/server/auth';
import { fail, HttpError, json } from '../../../lib/server/responses';
import { createSubmission, getSellerSubmissions, withdrawSubmission } from '../../../lib/server/seller';
import { jsonBody, uuid } from '../../../lib/server/validation';
import { surfaceFromRequest } from '../../../lib/surface';

export const prerender = false;

function publicSurface(request: Request): void {
  if (surfaceFromRequest(request) !== 'public') {
    throw new HttpError(403, 'El flujo de venta solo está disponible en el marketplace.');
  }
}

export const GET: APIRoute = async ({ request, cookies }) => {
  try {
    publicSurface(request);
    const session = await requireSession(cookies, 'public');
    return json({ submissions: await getSellerSubmissions(session) });
  } catch (error) {
    return fail(error);
  }
};

export const POST: APIRoute = async ({ request, cookies }) => {
  try {
    publicSurface(request);
    const session = await requireSession(cookies, 'public');
    const result = await createSubmission(session, request);
    return json(result, 201);
  } catch (error) {
    return fail(error);
  }
};

export const PATCH: APIRoute = async ({ request, cookies }) => {
  try {
    publicSurface(request);
    const session = await requireSession(cookies, 'public');
    const body = await jsonBody(request);
    const id = uuid(body.id, 'Solicitud');
    return json(await withdrawSubmission(session, id));
  } catch (error) {
    return fail(error);
  }
};
