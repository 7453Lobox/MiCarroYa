export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

export function fail(error: unknown): Response {
  if (error instanceof HttpError) {
    return json({ error: error.message }, error.status);
  }
  const message = error instanceof Error ? error.message : 'No se pudo completar la operación';
  // Never echo database/driver codes to the browser.
  const safe = /configur|sesión|permiso|correo|contraseña|datos|archivo|vehículo|equipo|enlace/i.test(message)
    ? message
    : 'No se pudo completar la operación';
  console.error('[MiCarroYa]', message);
  return json({ error: safe }, 500);
}
