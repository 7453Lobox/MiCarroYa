import { createHmac, timingSafeEqual } from 'node:crypto';
import type { AstroCookies } from 'astro';
import { secureCookies, requireSecret } from './config';
import { getAnonClient } from './supabase';
import type { RoleId } from './validation';

const COOKIE = 'mcya_session';
const MAX_AGE = 60 * 60 * 12;

export type SessionPayload = {
  sub: string;
  email: string;
  role: RoleId;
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

function decode(value: string | undefined): SessionPayload | null {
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
    return payload;
  } catch {
    return null;
  }
}

export function issueSession(cookies: AstroCookies, payload: SessionPayload): void {
  cookies.set(COOKIE, encode(payload), {
    httpOnly: true,
    secure: secureCookies(),
    sameSite: 'lax',
    path: '/',
    maxAge: MAX_AGE,
  });
}

export function clearSession(cookies: AstroCookies): void {
  cookies.delete(COOKIE, { path: '/' });
}

export function readSession(cookies: AstroCookies): SessionPayload | null {
  return decode(cookies.get(COOKIE)?.value);
}

export async function getActiveSession(cookies: AstroCookies): Promise<SessionPayload | null> {
  const session = readSession(cookies);
  if (!session) return null;
  if (session.expiresAt > Date.now() + 60_000) return session;

  const client = getAnonClient();
  if (!client || !session.refreshToken) {
    clearSession(cookies);
    return null;
  }

  const { data, error } = await client.auth.refreshSession({ refresh_token: session.refreshToken });
  if (error || !data.session) {
    clearSession(cookies);
    return null;
  }

  const refreshed: SessionPayload = {
    ...session,
    accessToken: data.session.access_token,
    refreshToken: data.session.refresh_token || session.refreshToken,
    expiresAt: Date.now() + (data.session.expires_in || 3600) * 1000,
  };
  issueSession(cookies, refreshed);
  return refreshed;
}
