import type { SessionPayload } from './session';
import { getAuthedClient, getServiceClient } from './supabase';

export async function writeAudit(
  session: SessionPayload,
  action: string,
  entity: string,
  entityId: string,
  details: string,
): Promise<void> {
  const client = getServiceClient() || getAuthedClient(session.accessToken);
  if (!client) return;
  await client.from('audit_log').insert({
    actor: session.sub,
    actor_email: session.email,
    action,
    entity,
    entity_id: entityId,
    details: details.slice(0, 500),
  });
}
