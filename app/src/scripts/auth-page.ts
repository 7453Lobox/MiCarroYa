export {};

const note = document.getElementById('auth-note');

const message = (text: string): void => {
  if (note) note.textContent = text;
};

async function post<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(path, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const payload = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(payload.error || 'No se pudo completar la solicitud.');
  return payload;
}

const tabs = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-auth-tab]'));
tabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    const id = tab.dataset.authTab;
    tabs.forEach((other) => other.setAttribute('aria-selected', String(other === tab)));
    document.querySelectorAll<HTMLElement>('[data-auth-panel]').forEach((panel) => {
      panel.hidden = panel.dataset.authPanel !== id;
    });
  });
});

document.getElementById('signin-form')?.addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    await post('/api/auth/login', {
      email: (document.getElementById('signin-email') as HTMLInputElement | null)?.value ?? '',
      password: (document.getElementById('signin-password') as HTMLInputElement | null)?.value ?? '',
    });
    window.location.assign('/admin/');
  } catch (error) {
    message(error instanceof Error ? error.message : 'No se pudo iniciar sesión.');
  }
});

document.getElementById('signup-form')?.addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    const result = await post<{ requiresConfirmation: boolean }>('/api/auth/signup', {
      name: (document.getElementById('signup-name') as HTMLInputElement | null)?.value ?? '',
      email: (document.getElementById('signup-email') as HTMLInputElement | null)?.value ?? '',
      password: (document.getElementById('signup-password') as HTMLInputElement | null)?.value ?? '',
    });
    if (result.requiresConfirmation) {
      message('Revisa tu correo para confirmar la cuenta antes de entrar.');
    } else {
      window.location.assign('/admin/');
    }
  } catch (error) {
    message(error instanceof Error ? error.message : 'No se pudo crear la cuenta.');
  }
});

document.getElementById('public-forgot')?.addEventListener('click', async () => {
  try {
    await post('/api/auth/forgot', {
      email: (document.getElementById('signin-email') as HTMLInputElement | null)?.value ?? '',
    });
    message('Si la cuenta existe, enviamos un enlace de recuperación.');
  } catch (error) {
    message(error instanceof Error ? error.message : 'No se pudo enviar el enlace.');
  }
});

document.querySelectorAll<HTMLButtonElement>('.social-provider').forEach((button) => {
  button.addEventListener('click', async () => {
    try {
      const result = await post<{ url: string }>('/api/auth/social', { provider: button.dataset.provider });
      window.location.assign(result.url);
    } catch (error) {
      message(error instanceof Error ? error.message : 'No se pudo iniciar el acceso social.');
    }
  });
});
