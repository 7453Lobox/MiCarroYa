import { randomUUID } from 'node:crypto';
import type { APIRoute } from 'astro';
import { requireStaffSession } from '../../../lib/server/auth';
import { writeAudit } from '../../../lib/server/audit';
import { fail, HttpError, json } from '../../../lib/server/responses';
import { bucket, getAuthedClient, getServiceClient } from '../../../lib/server/supabase';
import { surfaceFromRequest } from '../../../lib/surface';

const ALLOWED: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export const POST: APIRoute = async ({ request, cookies }) => {
  try {
    const session = await requireStaffSession(cookies, surfaceFromRequest(request));
    const form = await request.formData().catch(() => null);
    const file = form?.get('file');
    if (!(file instanceof File)) throw new HttpError(400, 'Selecciona una imagen.');
    const extension = ALLOWED[file.type];
    if (!extension) throw new HttpError(400, 'Formato de imagen no permitido.');
    if (file.size === 0 || file.size > 5 * 1024 * 1024) throw new HttpError(400, 'La imagen debe pesar menos de 5 MB.');

    const client = getServiceClient() || getAuthedClient(session.accessToken);
    if (!client) throw new Error('Configura PUBLIC_SUPABASE_URL y PUBLIC_SUPABASE_ANON_KEY.');
    const path = `${session.sub}/${randomUUID()}.${extension}`;
    const { error } = await client.storage
      .from(bucket)
      .upload(path, await file.arrayBuffer(), { contentType: file.type, upsert: false });
    if (error) throw new HttpError(500, 'No se pudo subir la imagen.');

    const { data } = client.storage.from(bucket).getPublicUrl(path);
    await writeAudit(session, 'Subida de imagen', 'vehículo', path, file.name.slice(0, 120));
    return json({ ok: true, url: data.publicUrl });
  } catch (error) {
    return fail(error);
  }
};
