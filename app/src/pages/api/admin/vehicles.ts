import { randomUUID } from 'node:crypto';
import type { APIRoute } from 'astro';
import { canCrud, canEditVehicle, canSetCommission } from '../../../lib/admin';
import { requireStaffSession } from '../../../lib/server/auth';
import { writeAudit } from '../../../lib/server/audit';
import { rowToVehicle, vehiclePrivateToRow, vehicleToRow } from '../../../lib/server/data';
import { fail, HttpError, json } from '../../../lib/server/responses';
import { getAuthedClient } from '../../../lib/server/supabase';
import { surfaceFromRequest } from '../../../lib/surface';
import {
  boolean,
  imageUrls,
  jsonBody,
  numberInRange,
  text,
  uuid,
  type RoleId,
} from '../../../lib/server/validation';

const CONDITIONS = new Set(['New', 'Used', 'Certified Used']);

function clientFor(accessToken: string) {
  const client = getAuthedClient(accessToken);
  if (!client) throw new Error('Configura PUBLIC_SUPABASE_URL y PUBLIC_SUPABASE_ANON_KEY.');
  return client;
}

function condition(value: unknown): string {
  const clean = text(value, 'Condición', 30);
  if (!CONDITIONS.has(clean)) throw new HttpError(400, 'Condición no válida.');
  return clean;
}

function status(value: unknown): 'available' | 'sold' {
  const clean = text(value, 'Estado', 20);
  if (clean !== 'available' && clean !== 'sold') throw new HttpError(400, 'Estado no válido.');
  return clean;
}

export const POST: APIRoute = async ({ request, cookies }) => {
  try {
    const session = await requireStaffSession(cookies, surfaceFromRequest(request));
    const body = await jsonBody(request);
    const action = text(body.action, 'Acción', 20);
    const client = clientFor(session.accessToken);
    const role = session.role as RoleId;

    if (action === 'create') {
      if (!canCrud(role) && role !== 'seller') throw new HttpError(403, 'Tu rol no puede agregar vehículos.');
      const commission = canSetCommission(role)
        ? numberInRange(body.commissionPercent ?? 0, 'Comisión', 0, 100)
        : 0;
      const vehicle = {
        id: randomUUID(),
        make: text(body.make, 'Marca', 80),
        model: text(body.model, 'Modelo', 80),
        year: numberInRange(body.year, 'Año', 1900, 2100),
        condition: condition(body.condition),
        purchasePrice: numberInRange(body.purchasePrice ?? 0, 'Precio de compra', 0, 1_000_000_000),
        salePrice: numberInRange(body.salePrice ?? 0, 'Precio de venta', 0, 1_000_000_000),
        commissionPercent: commission,
        seller: role === 'seller' ? session.email : text(body.seller || session.email, 'Vendedor', 120),
        sellerId: role === 'seller' ? session.sub : undefined,
        visible: boolean(body.visible ?? true, 'Visibilidad'),
        status: status(body.status ?? 'available'),
        images: imageUrls(body.images ?? []),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      const { error } = await client.from('vehicles').insert(vehicleToRow(vehicle));
      if (error) throw new HttpError(500, 'No se pudo guardar el vehículo.');

      // Precio de compra y comisión viven en una tabla privada.
      if (canSetCommission(role)) {
        const { error: privateError } = await client
          .from('vehicle_private')
          .insert(vehiclePrivateToRow(vehicle));
        if (privateError) {
          await client.from('vehicles').delete().eq('id', vehicle.id);
          throw new HttpError(500, 'No se pudieron guardar los datos financieros.');
        }
      }

      await writeAudit(session, 'Creación', 'vehículo', vehicle.id, `${vehicle.make} ${vehicle.model} · venta ${vehicle.salePrice} · comisión ${commission}%`);
      return json({ ok: true, id: vehicle.id });
    }

    const id = uuid(body.id);
    const { data: existing, error: findError } = await client
      .from('vehicles')
      .select('*')
      .eq('id', id)
      .eq('deleted', false)
      .maybeSingle();
    if (findError) throw new HttpError(500, 'No se pudo consultar el vehículo.');
    if (!existing) throw new HttpError(404, 'Vehículo no encontrado.');
    if (!canEditVehicle(role, existing.seller_id ? String(existing.seller_id) : undefined, session.sub)) {
      throw new HttpError(403, 'Solo puedes editar tus propios vehículos.');
    }

    if (action === 'update') {
      let privateRow: Record<string, unknown> | null = null;
      if (canSetCommission(role)) {
        const { data: finance } = await client
          .from('vehicle_private')
          .select('*')
          .eq('vehicle_id', id)
          .maybeSingle();
        privateRow = finance as Record<string, unknown> | null;
      }

      const current = rowToVehicle({ ...(existing as Record<string, any>), ...(privateRow || {}) });
      const requestedCommission = numberInRange(body.commissionPercent ?? 0, 'Comisión', 0, 100);
      if (!canSetCommission(role) && requestedCommission !== current.commissionPercent) {
        throw new HttpError(403, 'Tu rol no puede cambiar la comisión.');
      }
      const vehicle = {
        ...current,
        make: text(body.make, 'Marca', 80),
        model: text(body.model, 'Modelo', 80),
        year: numberInRange(body.year, 'Año', 1900, 2100),
        condition: condition(body.condition),
        purchasePrice: numberInRange(body.purchasePrice ?? 0, 'Precio de compra', 0, 1_000_000_000),
        salePrice: numberInRange(body.salePrice ?? 0, 'Precio de venta', 0, 1_000_000_000),
        commissionPercent: requestedCommission,
        seller: role === 'seller' ? session.email : text(body.seller || current.seller || session.email, 'Vendedor', 120),
        visible: boolean(body.visible ?? current.visible, 'Visibilidad'),
        status: status(body.status ?? current.status),
        images: imageUrls(body.images ?? []),
        updatedAt: new Date().toISOString(),
      };
      const { error } = await client.from('vehicles').update(vehicleToRow(vehicle)).eq('id', id);
      if (error) throw new HttpError(500, 'No se pudo actualizar el vehículo.');

      if (canSetCommission(role)) {
        const { error: privateError } = await client
          .from('vehicle_private')
          .upsert(vehiclePrivateToRow(vehicle), { onConflict: 'vehicle_id' });
        if (privateError) throw new HttpError(500, 'No se pudieron actualizar los datos financieros.');
      }

      await writeAudit(session, 'Edición', 'vehículo', id, `${vehicle.make} ${vehicle.model} · compra ${vehicle.purchasePrice} · venta ${vehicle.salePrice} · comisión ${vehicle.commissionPercent}%`);
      return json({ ok: true });
    }

    if (action === 'toggle') {
      const visible = boolean(body.visible, 'Visibilidad');
      const { error } = await client.from('vehicles').update({ visible }).eq('id', id);
      if (error) throw new HttpError(500, 'No se pudo actualizar la visibilidad.');
      await writeAudit(session, visible ? 'Mostrar' : 'Ocultar', 'vehículo', id, `${existing.make} ${existing.model}`);
      return json({ ok: true });
    }

    if (action === 'status') {
      const nextStatus = status(body.status);
      const { error } = await client.from('vehicles').update({ status: nextStatus }).eq('id', id);
      if (error) throw new HttpError(500, 'No se pudo actualizar el estado.');
      await writeAudit(session, nextStatus === 'sold' ? 'Marcar vendido' : 'Marcar disponible', 'vehículo', id, `${existing.make} ${existing.model}`);
      return json({ ok: true });
    }

    if (action === 'delete') {
      if (!canCrud(role)) throw new HttpError(403, 'Tu rol no puede eliminar vehículos.');
      const { error } = await client.from('vehicles').update({ deleted: true }).eq('id', id);
      if (error) throw new HttpError(500, 'No se pudo eliminar el vehículo.');
      await writeAudit(session, 'Eliminación', 'vehículo', id, `${existing.make} ${existing.model}`);
      return json({ ok: true });
    }

    throw new HttpError(400, 'Acción no válida.');
  } catch (error) {
    return fail(error);
  }
};
