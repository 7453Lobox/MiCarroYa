import type { APIRoute } from 'astro';
import { requireSession } from '../../../lib/server/auth';
import { writeAudit } from '../../../lib/server/audit';
import { fail, json } from '../../../lib/server/responses';
import { clearSession } from '../../../lib/server/session';
import { getAuthedClient, getServiceClient } from '../../../lib/server/supabase';
import { jsonBody, password } from '../../../lib/server/validation';

export const POST: APIRoute = async ({ request, cookies }) => {
  try {
    const session = await requireSession(cookies);
    const body = await jsonBody(request);
    const nextPassword = password(body.password);

    const client = getAuthedClient(session.accessToken);
    if (!client) throw new Error('Configura PUBLIC_SUPABASE_URL y PUBLIC_SUPABASE_ANON_KEY.');
    const { error } = await client.auth.updateUser({ password: nextPassword });
    if (error) throw new Error('No se pudo actualizar la contraseña.');

    const service = getServiceClient();
    if (service) {
      const { data: versionRow } = await service
        .from('profiles')
        .select('session_version')
        .eq('id', session.sub)
        .maybeSingle();
      await service
        .from('profiles')
        .update({ session_version: Number(versionRow?.session_version || 0) + 1 })
        .eq('id', session.sub);
    }
    await writeAudit(session, 'Cambio de contraseña', 'cuenta', session.sub, 'Contraseña actualizada.');
    clearSession(cookies);
    return json({ ok: true, requiresLogin: true });
  } catch (error) {
    return fail(error);
  }
};
