import type { APIRoute } from 'astro';
import { getServiceClient, isSupabaseConfigured } from '../../../lib/server/supabase';
import { json, fail } from '../../../lib/server/responses';
import { text } from '../../../lib/server/validation';

export const prerender = false;

const TYPES = new Set(['seller', 'finance', 'insurance', 'service', 'safe', 'contact']);

/**
 * Captación de solicitudes del sitio público.
 * - Siempre responde 202: el canal principal es WhatsApp y no se bloquea al usuario.
 * - Si Supabase está configurado, además guarda el lead en la tabla `leads`.
 */
export const POST: APIRoute = async ({ request }) => {
  try {
    const body = await request.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return json({ ok: false }, 400);
    }

    // Honeypot: los bots rellenan el campo oculto.
    if (typeof body.website === 'string' && body.website.trim()) {
      return json({ ok: true, stored: false }, 202);
    }

    const type = typeof body.type === 'string' && TYPES.has(body.type) ? body.type : 'contact';
    const name = text(body.name, 'Nombre', 120, 2);
    const phone = text(body.phone, 'Teléfono', 30, 7);
    const locale = body.locale === 'en' ? 'en' : 'es';
    const email = typeof body.email === 'string' && body.email.trim()
      ? text(body.email, 'Correo', 160, 5).toLowerCase()
      : null;
    const city = typeof body.city === 'string' && body.city.trim() ? text(body.city, 'Ciudad', 80, 2) : null;
    const vehicle = typeof body.vehicle === 'string' && body.vehicle.trim() ? text(body.vehicle, 'Vehículo', 160, 2) : null;
    const amount = typeof body.amount === 'string' && body.amount.trim() ? text(body.amount, 'Valor', 80, 1) : null;
    const message = typeof body.message === 'string' && body.message.trim() ? text(body.message, 'Mensaje', 4000, 1) : null;
    const consent = body.consent === 'on' || body.consent === true || body.consent === 'true';

    if (!consent) return json({ ok: false, error: 'Falta la autorización de datos.' }, 400);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      return json({ ok: false, error: 'Correo no válido.' }, 400);
    }
    if (!/^[\d+\s().-]{7,30}$/.test(phone)) {
      return json({ ok: false, error: 'Teléfono no válido.' }, 400);
    }

    if (!isSupabaseConfigured()) {
      return json({ ok: true, stored: false, channel: 'whatsapp' }, 202);
    }

    const supabase = getServiceClient();
    if (!supabase) return json({ ok: true, stored: false, channel: 'whatsapp' }, 202);

    try {
      const { error } = await supabase.from('leads').insert({
        lead_type: type,
        locale,
        name,
        phone,
        email,
        city,
        vehicle,
        amount,
        message,
        consent,
        consent_at: new Date().toISOString(),
        source: typeof body.source === 'string' ? body.source.slice(0, 120) : 'website',
        user_agent: request.headers.get('user-agent')?.slice(0, 300) ?? null,
      });

      if (error) {
        // El lead igual llegó por WhatsApp; no se expone el error de la base.
        console.error('[MiCarroYa] lead insert', error.message);
        return json({ ok: true, stored: false, channel: 'whatsapp' }, 202);
      }
    } catch (error) {
      // Supabase caído o mal configurado: el canal de WhatsApp sigue disponible.
      console.error('[MiCarroYa] lead insert', error instanceof Error ? error.message : error);
      return json({ ok: true, stored: false, channel: 'whatsapp' }, 202);
    }

    return json({ ok: true, stored: true, channel: 'whatsapp' }, 202);
  } catch (error) {
    return fail(error);
  }
};
