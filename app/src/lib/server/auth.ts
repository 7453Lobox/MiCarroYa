import type { AstroCookies } from 'astro';
import type { Session } from '@supabase/supabase-js';
import {
  getActiveSession,
  issueSession,
  tokenAal,
  type SessionPayload,
} from './session';
import { getAuthedClient } from './supabase';
import { HttpError } from './responses';
import type { Surface } from '../surface';
import type { RoleId } from './validation';

const ALLOWED_ROLES: RoleId[] = ['super_admin', 'admin', 'owner', 'management', 'seller', 'customer'];

const BUSINESS_ROLES = new Set<RoleId>(['super_admin', 'owner', 'admin', 'management', 'seller']);

/** Roles que pueden abrir cada superficie. */
const SURFACE_ROLES: Record<Surface, Set<RoleId>> = {
  // El marketplace está abierto a cualquier cuenta (compradores y staff que
  // participan como particulares).
  public: new Set(ALLOWED_ROLES),
  // Panel del negocio: todo el personal interno.
  admin: new Set(['super_admin', 'owner', 'admin', 'management', 'seller']),
  // Consola del desarrollador: solo el Super Admin, siempre con MFA.
  dev: new Set(['super_admin']),
};

export function canUseSurface(role: RoleId, surface: Surface): boolean {
  return SURFACE_ROLES[surface].has(role);
}

export async function sessionFromAuth(authSession: Session, surface: Surface): Promise<SessionPayload> {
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

  const role = ALLOWED_ROLES.includes(data.role as RoleId) ? (data.role as RoleId) : 'customer';
  if (!canUseSurface(role, surface)) {
    throw new HttpError(403, 'Esta cuenta no tiene acceso a este panel.');
  }

  return {
    sub: authSession.user.id,
    email: data.email || authSession.user.email || '',
    role,
    surface,
    aal: tokenAal(authSession.access_token),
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
  if (!ALLOWED_ROLES.includes(role)) return null;
  if (Number(data.session_version || 0) !== session.sessionVersion) return null;
  if (!canUseSurface(role, session.surface)) return null;
  return {
    ...session,
    role,
    email: data.email || session.email,
    aal: tokenAal(session.accessToken),
  };
}

/**
 * Valida la sesión de la superficie indicada. La consola del desarrollador
 * exige además segundo factor (`aal2`).
 */
export async function requireSession(
  cookies: AstroCookies,
  surface: Surface = 'public',
): Promise<SessionPayload> {
  const session = await getActiveSession(cookies, surface);
  if (!session) throw new HttpError(401, 'Inicia sesión para continuar.');

  const verified = await verifySessionRole(session);
  if (!verified) throw new HttpError(401, 'La sesión ya no es válida. Inicia sesión de nuevo.');

  if (surface === 'dev' && verified.aal !== 'aal2') {
    throw new HttpError(401, 'Verifica el segundo factor para entrar a la consola del desarrollador.');
  }

  if (verified.role !== session.role || verified.aal !== session.aal) {
    issueSession(cookies, verified, surface);
  }
  return verified;
}

/**
 * Igual que `requireSession`, pero exige una cuenta del negocio. Las cuentas
 * `customer` usan el marketplace, no el panel administrativo.
 */
export async function requireStaffSession(
  cookies: AstroCookies,
  surface: Surface = 'admin',
): Promise<SessionPayload> {
  const session = await requireSession(cookies, surface);
  if (!BUSINESS_ROLES.has(session.role)) {
    throw new HttpError(403, 'Tu cuenta no tiene acceso al panel del negocio.');
  }
  return session;
}
