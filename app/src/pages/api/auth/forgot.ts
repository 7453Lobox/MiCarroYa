import type { APIRoute } from 'astro';
import { requestOrigin } from '../../../lib/server/config';
import { fail, json } from '../../../lib/server/responses';
import { requireConfiguredClient } from '../../../lib/server/supabase';
import { email, jsonBody } from '../../../lib/server/validation';

export const POST: APIRoute = async ({ request }) => {
  try {
    const body = await jsonBody(request);
    const mail = email(body.email);
    const client = requireConfiguredClient();
    await client.auth.resetPasswordForEmail(mail, {
      redirectTo: `${requestOrigin(request)}/api/auth/callback?next=/reset-password`,
    });
    // Always the same answer: do not disclose whether the account exists.
    return json({ ok: true });
  } catch (error) {
    return fail(error);
  }
};
