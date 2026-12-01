import type { APIRoute } from 'astro';
import { getPublicVehicles } from '../../../lib/server/data';
import { fail, json } from '../../../lib/server/responses';

export const GET: APIRoute = async () => {
  try {
    return json({ vehicles: await getPublicVehicles() }, 200);
  } catch (error) {
    return fail(error);
  }
};
