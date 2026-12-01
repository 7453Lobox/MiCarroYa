import type { APIRoute } from 'astro';
import { sessionFromAuth } from '../../../lib/server/auth';
import { fail, HttpError, json } from '../../../lib/server/responses';
import { issueSession } from '../../../lib/server/session';
import { requireConfiguredClient } from '../../../lib/server/supabase';
import { email, jsonBody, text } from '../../../lib/server/validation';

export const POST: APIRoute = async ({ request, cookies }) => {
  try {
    const body = await jsonBody(request);
    const mail = email(body.email);
    const password = text(body.password, 'Contraseña', 72);

    const client = requireConfiguredClient();
    const { data, error } = await client.auth.signInWithPassword({ email: mail, password });
    if (error || !data.session) throw new HttpError(401, 'Correo o contraseña incorrectos.');

    const session = await sessionFromAuth(data.session);
    issueSession(cookies, session);
    return json({ ok: true, role: session.role, email: session.email });
  } catch (error) {
    return fail(error);
  }
};
