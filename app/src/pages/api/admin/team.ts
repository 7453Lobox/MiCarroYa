import type { APIRoute } from 'astro';
import { assignableRoles, canManageMember, canManageTeam } from '../../../lib/admin';
import { requireStaffSession } from '../../../lib/server/auth';
import { writeAudit } from '../../../lib/server/audit';
import { rowToMember } from '../../../lib/server/data';
import { fail, HttpError, json } from '../../../lib/server/responses';
import { getAuthedClient, getServiceClient } from '../../../lib/server/supabase';
import { email, jsonBody, role, text, uuid } from '../../../lib/server/validation';
import { surfaceFromRequest } from '../../../lib/surface';

function requireService() {
  const client = getServiceClient();
  if (!client) throw new Error('Configura SUPABASE_SERVICE_ROLE_KEY para gestionar el equipo.');
  return client;
}

export const POST: APIRoute = async ({ request, cookies }) => {
  try {
    const session = await requireStaffSession(cookies, surfaceFromRequest(request));
    if (!canManageTeam(session.role)) throw new HttpError(403, 'Tu rol no puede gestionar el equipo.');
    const body = await jsonBody(request);
    const action = text(body.action, 'Acción', 20);

    if (action === 'list') {
      const client = getAuthedClient(session.accessToken);
      if (!client) throw new Error('Configura PUBLIC_SUPABASE_URL y PUBLIC_SUPABASE_ANON_KEY.');
      const { data, error } = await client
        .from('profiles')
        .select('id,email,display_name,role')
        .order('created_at', { ascending: true })
        .limit(100);
      if (error) throw new HttpError(500, 'No se pudo cargar el equipo.');
      return json({ members: (data || []).map((row) => rowToMember(row as Record<string, any>)) });
    }

    const service = requireService();
    const { data: members, error: memberError } = await service
      .from('profiles')
      .select('id,email,display_name,role')
      .order('created_at', { ascending: true })
      .limit(100);
    if (memberError) throw new HttpError(500, 'No se pudo cargar el equipo.');
    const safeMembers = (members || []).map((row) => rowToMember(row as Record<string, any>));
    const allowed = assignableRoles(session.role);

    if (action === 'invite') {
      const mail = email(body.email);
      const name = text(body.name || mail, 'Nombre', 120);
      const nextRole = role(body.role);
      if (!allowed.includes(nextRole)) throw new HttpError(403, 'No puedes asignar ese rol.');
      if (safeMembers.some((member) => member.email.toLowerCase() === mail)) {
        throw new HttpError(400, 'Ese correo ya pertenece al equipo.');
      }

      const { data, error } = await service.auth.admin.inviteUserByEmail(mail, {
        redirectTo: `${new URL(request.url).origin}/api/auth/callback?next=/admin/`,
        data: { display_name: name },
      });
      if (error || !data.user) throw new HttpError(500, 'No se pudo enviar la invitación.');
      await service.from('profiles').upsert({
        id: data.user.id,
        email: mail,
        display_name: name,
        role: nextRole,
      });
      await writeAudit(session, 'Invitación', 'equipo', data.user.id, `${mail} como ${nextRole}`);
      return json({ ok: true });
    }

    const id = uuid(body.id);
    const target = safeMembers.find((member) => member.id === id);
    if (!target || target.role === 'super_admin') throw new HttpError(404, 'Miembro no encontrado.');
    if (!canManageMember(session.role, target)) throw new HttpError(403, 'No puedes modificar esta cuenta.');

    if (action === 'role') {
      const nextRole = role(body.role);
      if (!allowed.includes(nextRole)) throw new HttpError(403, 'No puedes asignar ese rol.');
      const { data: versionRow } = await service
        .from('profiles')
        .select('session_version')
        .eq('id', id)
        .maybeSingle();
      const nextVersion = Number(versionRow?.session_version || 0) + 1;
      const { error } = await service
        .from('profiles')
        .update({ role: nextRole, session_version: nextVersion })
        .eq('id', id);
      if (error) throw new HttpError(500, 'No se pudo actualizar el rol.');
      await writeAudit(session, 'Cambio de rol', 'equipo', id, `${target.email} → ${nextRole}`);
      return json({ ok: true });
    }

    if (action === 'remove') {
      const { error } = await service.from('profiles').delete().eq('id', id);
      if (error) throw new HttpError(500, 'No se pudo eliminar el miembro.');
      await service.auth.admin.deleteUser(id);
      await writeAudit(session, 'Baja de equipo', 'equipo', id, target.email);
      return json({ ok: true });
    }

    throw new HttpError(400, 'Acción no válida.');
  } catch (error) {
    return fail(error);
  }
};
