import type { APIRoute } from 'astro';
import type { Session } from '@supabase/supabase-js';
import { sessionFromAuth } from '../../../lib/server/auth';
import { fail, HttpError, json } from '../../../lib/server/responses';
import { issueSession, readSession, tokenAal, clearSession } from '../../../lib/server/session';
import { getAuthedClient } from '../../../lib/server/supabase';
import { jsonBody, text } from '../../../lib/server/validation';
import { surfaceFromRequest } from '../../../lib/surface';

/**
 * Segundo factor (TOTP) de la consola del desarrollador.
 *
 * Estas rutas trabajan con la sesión de la superficie `dev`, incluso en `aal1`,
 * porque son el mecanismo para elevarla a `aal2`. Cualquier endpoint de negocio
 * exige `requireSession`, que bloquea `aal1` en `dev`.
 */

async function factorsFor(accessToken: string) {
  const client = getAuthedClient(accessToken);
  if (!client) throw new Error('Configura PUBLIC_SUPABASE_URL y PUBLIC_SUPABASE_ANON_KEY.');
  const [{ data: level, error: levelError }, { data: list, error: listError }] = await Promise.all([
    client.auth.mfa.getAuthenticatorAssuranceLevel(),
    client.auth.mfa.listFactors(),
  ]);
  if (levelError) throw new Error('No se pudo consultar el segundo factor.');
  if (listError) throw new Error('No se pudieron listar los factores.');

  return {
    currentLevel: level?.currentLevel ?? 'aal1',
    nextLevel: level?.nextLevel ?? 'aal1',
    factors: (list?.totp ?? []).map((factor) => ({
      id: factor.id,
      friendlyName: factor.friendly_name ?? '',
      status: factor.status,
    })),
  };
}

export const GET: APIRoute = async ({ request, cookies }) => {
  try {
    const surface = surfaceFromRequest(request);
    if (surface !== 'dev') throw new HttpError(404, 'No encontrado.');

    const session = readSession(cookies, surface);
    if (!session || session.role !== 'super_admin') {
      return json({ authenticated: false });
    }
    const state = await factorsFor(session.accessToken);
    return json({ authenticated: true, ...state });
  } catch (error) {
    return fail(error);
  }
};

export const POST: APIRoute = async ({ request, cookies }) => {
  try {
    const surface = surfaceFromRequest(request);
    if (surface !== 'dev') throw new HttpError(404, 'No encontrado.');

    const session = readSession(cookies, surface);
    if (!session || session.role !== 'super_admin') {
      throw new HttpError(401, 'Inicia sesión para configurar el segundo factor.');
    }

    const client = getAuthedClient(session.accessToken);
    if (!client) throw new Error('Configura PUBLIC_SUPABASE_URL y PUBLIC_SUPABASE_ANON_KEY.');

    const body = await jsonBody(request);
    const action = text(body.action, 'Acción', 20);

    if (action === 'enroll') {
      const state = await factorsFor(session.accessToken);
      if (state.factors.some((factor) => factor.status === 'verified')) {
        throw new HttpError(409, 'La cuenta ya tiene un segundo factor verificado.');
      }

      const { data, error } = await client.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: text(body.friendlyName || 'MiCarroYa Dev', 'Nombre', 40),
      });
      if (error || !data) throw new Error('No se pudo iniciar la inscripción del segundo factor.');

      return json({
        ok: true,
        factorId: data.id,
        secret: data.totp.secret,
        uri: data.totp.uri,
        qr: data.totp.qr_code,
      });
    }

    if (action === 'verify') {
      const factorId = text(body.factorId, 'Factor', 64);
      const code = text(body.code, 'Código', 10).replace(/\s+/g, '');
      if (!/^\d{6}$/.test(code)) throw new HttpError(400, 'El código debe tener 6 dígitos.');

      const { data: challenge, error: challengeError } = await client.auth.mfa.challenge({ factorId });
      if (challengeError || !challenge) throw new Error('No se pudo generar el desafío del segundo factor.');

      const { data, error } = await client.auth.mfa.verify({
        factorId,
        challengeId: challenge.id,
        code,
      });
      if (error || !data) throw new HttpError(401, 'Código incorrecto o expirado.');

      const { data: userData, error: userError } = await client.auth.getUser(data.access_token);
      if (userError || !userData.user) throw new Error('No se pudo validar el usuario.');

      const elevated = await sessionFromAuth(
        {
          user: userData.user,
          access_token: data.access_token,
          refresh_token: data.refresh_token,
          expires_at: Math.floor(Date.now() / 1000) + (data.expires_in || 3600),
          token_type: data.token_type,
        } as Session,
        'dev',
      );
      if (tokenAal(elevated.accessToken) !== 'aal2') {
        throw new HttpError(401, 'El segundo factor no quedó verificado.');
      }

      issueSession(cookies, elevated, 'dev');
      return json({ ok: true, aal: elevated.aal });
    }

    if (action === 'unenroll') {
      if (tokenAal(session.accessToken) !== 'aal2') {
        throw new HttpError(401, 'Verifica el segundo factor antes de desactivarlo.');
      }
      const factorId = text(body.factorId, 'Factor', 64);
      const { error } = await client.auth.mfa.unenroll({ factorId });
      if (error) throw new Error('No se pudo desactivar el segundo factor.');
      // Se cierra la sesión dev: sin factor, el siguiente acceso debe enrolar.
      clearSession(cookies, 'dev');
      return json({ ok: true, requiresLogin: true });
    }

    throw new HttpError(400, 'Acción no reconocida.');
  } catch (error) {
    return fail(error);
  }
};
