import { createHmac, timingSafeEqual } from 'node:crypto';
import type { AstroCookies } from 'astro';
import { secureCookies, requireSecret } from './config';
import { getAnonClient } from './supabase';
import type { Surface } from '../surface';
import type { RoleId } from './validation';

/**
 * Una cookie por superficie. Los navegadores no comparten cookies entre
 * subdominios, pero el nombre distinto y el claim `surface` hacen explícita
 * la separación: una sesión emitida en el marketplace jamás autentica el panel.
 */
const COOKIE_BY_SURFACE: Record<Surface, string> = {
  public: 'mcy_session',
  admin: 'mcy_admin',
  dev: 'mcy_dev',
};

const MAX_AGE = 60 * 60 * 12;

export type SessionAal = 'aal1' | 'aal2';

export type SessionPayload = {
  sub: string;
  email: string;
  role: RoleId;
  /** Superficie donde se emitió la sesión. */
  surface: Surface;
  /** Nivel de garantía del token de Supabase (MFA). */
  aal: SessionAal;
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  sessionVersion: number;
};

function b64url(value: string): string {
  return Buffer.from(value, 'utf8').toString('base64url');
}

function signature(data: string): string {
  return createHmac('sha256', requireSecret()).update(data).digest('base64url');
}

function encode(payload: SessionPayload): string {
  const data = b64url(JSON.stringify(payload));
  return `${data}.${signature(data)}`;
}

function decode(value: string | undefined, surface: Surface): SessionPayload | null {
  if (!value || !value.includes('.')) return null;
  const [data, sig] = value.split('.');
  if (!data || !sig) return null;
  const expected = signature(data);
  const left = Buffer.from(sig);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;
  try {
    const payload = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as SessionPayload;
    if (!payload.sub || !payload.role || !payload.accessToken || !payload.expiresAt) return null;
    if (payload.expiresAt <= Date.now()) return null;
    // Una cookie de otra superficie no es válida aquí.
    if (payload.surface !== surface) return null;
    return payload;
  } catch {
    return null;
  }
}

function cookieName(surface: Surface): string {
  return COOKIE_BY_SURFACE[surface];
}

export function issueSession(
  cookies: AstroCookies,
  payload: SessionPayload,
  surface: Surface = payload.surface,
): void {
  cookies.set(cookieName(surface), encode({ ...payload, surface }), {
    httpOnly: true,
    secure: secureCookies(),
    sameSite: 'lax',
    path: '/',
    maxAge: MAX_AGE,
  });
}

export function clearSession(cookies: AstroCookies, surface: Surface = 'public'): void {
  cookies.delete(cookieName(surface), { path: '/' });
}

export function readSession(cookies: AstroCookies, surface: Surface = 'public'): SessionPayload | null {
  return decode(cookies.get(cookieName(surface))?.value, surface);
}

export async function getActiveSession(
  cookies: AstroCookies,
  surface: Surface = 'public',
): Promise<SessionPayload | null> {
  const session = readSession(cookies, surface);
  if (!session) return null;
  if (session.expiresAt > Date.now() + 60_000) return session;

  const client = getAnonClient();
  if (!client || !session.refreshToken) {
    clearSession(cookies, surface);
    return null;
  }

  const { data, error } = await client.auth.refreshSession({ refresh_token: session.refreshToken });
  if (error || !data.session) {
    clearSession(cookies, surface);
    return null;
  }

  const refreshed: SessionPayload = {
    ...session,
    accessToken: data.session.access_token,
    refreshToken: data.session.refresh_token || session.refreshToken,
    expiresAt: Date.now() + (data.session.expires_in || 3600) * 1000,
  };
  issueSession(cookies, refreshed, surface);
  return refreshed;
}

/** Lee el nivel de garantía (`aal`) del JWT de Supabase sin verificarlo de nuevo. */
export function tokenAal(accessToken: string): SessionAal {
  const payload = accessToken.split('.')[1];
  if (!payload) return 'aal1';
  try {
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { aal?: string };
    return claims.aal === 'aal2' ? 'aal2' : 'aal1';
  } catch {
    return 'aal1';
  }
}

/** Métodos de autenticación usados (`amr`), p. ej. `password` o `recovery`. */
export function tokenAmr(accessToken: string): string[] {
  const payload = accessToken.split('.')[1];
  if (!payload) return [];
  try {
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      amr?: { method?: string }[];
    };
    return (claims.amr ?? []).map((item) => item.method ?? '').filter(Boolean);
  } catch {
    return [];
  }
}
