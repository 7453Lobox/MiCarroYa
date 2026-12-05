import type { APIRoute } from 'astro';
import { sessionFromAuth } from '../../../lib/server/auth';
import { requestOrigin } from '../../../lib/server/config';
import { fail, HttpError, json } from '../../../lib/server/responses';
import { issueSession } from '../../../lib/server/session';
import { requireConfiguredClient } from '../../../lib/server/supabase';
import { email, jsonBody, password, text } from '../../../lib/server/validation';
import { surfaceFromRequest } from '../../../lib/surface';

function safeNext(value: unknown, fallback: string): string {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return fallback;
  return value.slice(0, 300);
}

export const POST: APIRoute = async ({ request, cookies }) => {
  try {
    const surface = surfaceFromRequest(request);
    // Solo el marketplace público permite crear cuentas nuevas.
    if (surface !== 'public') {
      throw new HttpError(403, 'Las cuentas del equipo las crea un administrador.');
    }

    const body = await jsonBody(request);
    const mail = email(body.email);
    const secret = password(body.password);
    const name = text(body.name || mail.split('@')[0], 'Nombre', 120);
    const phone = typeof body.phone === 'string' && body.phone.trim()
      ? text(body.phone, 'Teléfono', 30, 7)
      : null;
    const next = safeNext(body.next, '/vender');

    const client = requireConfiguredClient();
    const { data, error } = await client.auth.signUp({
      email: mail,
      password: secret,
      options: {
        data: { display_name: name, phone },
        emailRedirectTo: `${requestOrigin(request)}/api/auth/callback?next=${encodeURIComponent(next)}`,
      },
    });
    if (error) throw new Error('No se pudo crear la cuenta. Revisa los datos e intenta de nuevo.');

    if (data.session) {
      const session = await sessionFromAuth(data.session, surface);
      issueSession(cookies, session, surface);
    }
    return json({ ok: true, requiresConfirmation: !data.session });
  } catch (error) {
    return fail(error);
  }
};
