export {};

const note = document.getElementById('reset-note');
const form = document.getElementById('reset-form') as HTMLFormElement | null;
const input = document.getElementById('reset-password') as HTMLInputElement | null;
const submit = document.getElementById('reset-submit') as HTMLButtonElement | null;
const stack = document.getElementById('toast-stack');

const toast = (message: string): void => {
  if (!stack) return;
  const item = document.createElement('div');
  item.className = 'toast';
  item.textContent = message;
  stack.append(item);
  window.setTimeout(() => item.remove(), 4200);
};

const init = async (): Promise<void> => {
  try {
    const response = await fetch('/api/auth/me', { credentials: 'same-origin' });
    const payload = (await response.json()) as { user: { email: string } | null };
    if (!payload.user) {
      if (note) note.textContent = 'Tu enlace no es válido o venció. Solicita uno nuevo desde el panel.';
      if (submit) submit.disabled = true;
      return;
    }
    if (note) note.textContent = `Sesión verificada para ${payload.user.email}.`;
  } catch {
    if (note) note.textContent = 'No se pudo verificar la sesión. Intenta de nuevo.';
  }
};

form?.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!input || !input.value) return;
  try {
    const response = await fetch('/api/auth/password', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: input.value }),
    });
    const payload = (await response.json()) as { error?: string };
    if (!response.ok) throw new Error(payload.error || 'No se pudo guardar la contraseña.');
    toast('Contraseña actualizada. Inicia sesión de nuevo.');
    window.setTimeout(() => window.location.assign('/admin/'), 1200);
  } catch (error) {
    toast(error instanceof Error ? error.message : 'No se pudo guardar la contraseña.');
  }
});

void init();
