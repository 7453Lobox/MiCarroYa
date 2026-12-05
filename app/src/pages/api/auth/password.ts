import type { APIRoute } from 'astro';
import { verifySessionRole } from '../../../lib/server/auth';
import { writeAudit } from '../../../lib/server/audit';
import { fail, HttpError, json } from '../../../lib/server/responses';
import { clearSession, getActiveSession, tokenAmr } from '../../../lib/server/session';
import { getAuthedClient, getServiceClient } from '../../../lib/server/supabase';
import { jsonBody, password } from '../../../lib/server/validation';
import { surfaceFromRequest } from '../../../lib/surface';

export const POST: APIRoute = async ({ request, cookies }) => {
  const surface = surfaceFromRequest(request);
  try {
    const session = await getActiveSession(cookies, surface);
    if (!session) throw new HttpError(401, 'Inicia sesión para continuar.');
    const verified = await verifySessionRole(session);
    if (!verified) throw new HttpError(401, 'La sesión ya no es válida. Inicia sesión de nuevo.');

    // En la consola dev se exige MFA, salvo que la sesión venga del enlace de
    // recuperación de contraseña (ese es justamente el flujo que la cambia).
    const recovery = tokenAmr(verified.accessToken).includes('recovery');
    if (surface === 'dev' && verified.aal !== 'aal2' && !recovery) {
      throw new HttpError(401, 'Verifica el segundo factor antes de cambiar la contraseña.');
    }

    const body = await jsonBody(request);
    const nextPassword = password(body.password);

    const client = getAuthedClient(verified.accessToken);
    if (!client) throw new Error('Configura PUBLIC_SUPABASE_URL y PUBLIC_SUPABASE_ANON_KEY.');
    const { error } = await client.auth.updateUser({ password: nextPassword });
    if (error) throw new Error('No se pudo actualizar la contraseña.');

    const service = getServiceClient();
    if (service) {
      const { data: versionRow } = await service
        .from('profiles')
        .select('session_version')
        .eq('id', verified.sub)
        .maybeSingle();
      await service
        .from('profiles')
        .update({ session_version: Number(versionRow?.session_version || 0) + 1 })
        .eq('id', verified.sub);
    }
    await writeAudit(verified, 'Cambio de contraseña', 'cuenta', verified.sub, 'Contraseña actualizada.');
    clearSession(cookies, surface);
    return json({ ok: true, requiresLogin: true });
  } catch (error) {
    return fail(error);
  }
};
