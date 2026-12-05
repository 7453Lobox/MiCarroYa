import { HttpError } from './responses';

export type RoleId = 'super_admin' | 'admin' | 'owner' | 'management' | 'seller' | 'customer';

const ROLES = new Set<RoleId>(['super_admin', 'admin', 'owner', 'management', 'seller']);

export function text(value: unknown, field: string, max = 200, min = 1): string {
  if (typeof value !== 'string') throw new HttpError(400, `${field} no válido.`);
  const clean = value.trim();
  if (clean.length < min || clean.length > max) throw new HttpError(400, `${field} no válido.`);
  return clean;
}

export function email(value: unknown): string {
  const clean = text(value, 'Correo', 255).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean)) throw new HttpError(400, 'Correo no válido.');
  return clean;
}

export function password(value: unknown): string {
  if (typeof value !== 'string' || value.length < 8 || value.length > 72) {
    throw new HttpError(400, 'La contraseña debe tener entre 8 y 72 caracteres.');
  }
  if (!/[a-z]/.test(value) || !/[A-Z]/.test(value) || !/\d/.test(value) || !/[^A-Za-z0-9]/.test(value)) {
    throw new HttpError(400, 'La contraseña debe incluir minúscula, mayúscula, número y símbolo.');
  }
  return value;
}

export function role(value: unknown): RoleId {
  if (typeof value !== 'string' || !ROLES.has(value as RoleId)) throw new HttpError(400, 'Rol no válido.');
  return value as RoleId;
}

export function uuid(value: unknown, field = 'Identificador'): string {
  const clean = text(value, field, 36);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(clean)) {
    throw new HttpError(400, `${field} no válido.`);
  }
  return clean;
}

export function numberInRange(value: unknown, field: string, min: number, max: number): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) throw new HttpError(400, `${field} no válido.`);
  return parsed;
}

export function boolean(value: unknown, field: string): boolean {
  if (typeof value !== 'boolean') throw new HttpError(400, `${field} no válido.`);
  return value;
}

export function imageUrl(value: unknown): string {
  const clean = text(value, 'Imagen', 2048, 1);
  if (/^\/images\/[a-zA-Z0-9_./-]+$/.test(clean)) return clean;
  if (/^https:\/\/[^\s]+\.(jpg|jpeg|png|webp)(\?[^\s]*)?$/i.test(clean)) return clean;
  throw new HttpError(400, 'URL de imagen no permitida.');
}

export function imageUrls(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > 12) throw new HttpError(400, 'Imágenes no válidas.');
  return value.map(imageUrl);
}

export async function jsonBody(request: Request): Promise<Record<string, unknown>> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new HttpError(400, 'Cuerpo de solicitud no válido.');
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(400, 'Cuerpo de solicitud no válido.');
  }
  return body as Record<string, unknown>;
}
