import type { AstroCookies } from 'astro';
import type { Session } from '@supabase/supabase-js';
import { getActiveSession, issueSession, type SessionPayload } from './session';
import { getAuthedClient } from './supabase';
import { HttpError } from './responses';
import type { RoleId } from './validation';

export async function sessionFromAuth(authSession: Session): Promise<SessionPayload> {
  const client = getAuthedClient(authSession.access_token);
  if (!client) throw new Error('Configura PUBLIC_SUPABASE_URL y PUBLIC_SUPABASE_ANON_KEY.');

  const { data, error } = await client
    .from('profiles')
    .select('role, email, session_version')
    .eq('id', authSession.user.id)
    .maybeSingle();

  if (error || !data) {
    throw new Error('Tu cuenta no tiene un perfil asignado. Contacta al administrador.');
  }

  const allowed: RoleId[] = ['super_admin', 'admin', 'owner', 'management', 'seller', 'customer'];
  const role = allowed.includes(data.role as RoleId) ? (data.role as RoleId) : 'customer';

  return {
    sub: authSession.user.id,
    email: data.email || authSession.user.email || '',
    role,
    accessToken: authSession.access_token,
    refreshToken: authSession.refresh_token,
    expiresAt: authSession.expires_at ? authSession.expires_at * 1000 : Date.now() + 3600_000,
    sessionVersion: Number(data.session_version || 0),
  };
}

export async function verifySessionRole(session: SessionPayload): Promise<SessionPayload | null> {
  const client = getAuthedClient(session.accessToken);
  if (!client) throw new Error('Configura PUBLIC_SUPABASE_URL y PUBLIC_SUPABASE_ANON_KEY.');

  const { data, error } = await client
    .from('profiles')
    .select('role, email, session_version')
    .eq('id', session.sub)
    .maybeSingle();

  if (error || !data) return null;
  const role = data.role as RoleId;
  const allowed: RoleId[] = ['super_admin', 'admin', 'owner', 'management', 'seller', 'customer'];
  if (!allowed.includes(role)) return null;
  if (Number(data.session_version || 0) !== session.sessionVersion) return null;
  return { ...session, role, email: data.email || session.email };
}

export async function requireSession(cookies: AstroCookies): Promise<SessionPayload> {
  const session = await getActiveSession(cookies);
  if (!session) throw new HttpError(401, 'Inicia sesión para continuar.');

  const verified = await verifySessionRole(session);
  if (!verified) throw new HttpError(401, 'La sesión ya no es válida. Inicia sesión de nuevo.');
  if (verified.role !== session.role) issueSession(cookies, verified);
  return verified;
}

const BUSINESS_ROLES = new Set<RoleId>(['super_admin', 'owner', 'admin', 'management', 'seller']);

/**
 * Igual que `requireSession`, pero además exige un rol del negocio.
 * Las cuentas `customer` usan el marketplace, no el panel administrativo.
 */
export async function requireStaffSession(cookies: AstroCookies): Promise<SessionPayload> {
  const session = await requireSession(cookies);
  if (!BUSINESS_ROLES.has(session.role)) {
    throw new HttpError(403, 'Tu cuenta no tiene acceso al panel del negocio.');
  }
  return session;
}
