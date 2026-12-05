export {};

type User = {
  id: string;
  email: string;
  role: string;
  name?: string;
  phone?: string;
};

type Asset = {
  id: string;
  path: string;
  url: string | null;
  mimeType: string;
  bytes: number | null;
  sortOrder: number;
  fileName: string;
  documentType: string;
};

type Submission = {
  id: string;
  status: string;
  contactName: string;
  contactPhone: string;
  make: string;
  model: string;
  version: string;
  year: number | null;
  mileageKm: number | null;
  askingPrice: number | null;
  createdAt: string;
  reviewNotes: string;
  rejectionReason: string;
  publishedVehicleSlug: string | null;
  pdfUrl: string | null;
  images: Asset[];
  documents: Asset[];
};

type Messages = Record<string, any> & {
  status: Record<string, string>;
  documentLabels: Record<string, string>;
};

const root = document.getElementById('seller-flow') as HTMLElement | null;

if (root) {
  init(root);
}

function init(root: HTMLElement): void {
  const configured = root.dataset.configured === 'true';
  const locale = root.dataset.locale === 'en' ? 'en' : 'es';

  let messages: Messages;
  try {
    messages = JSON.parse(document.getElementById('seller-i18n')?.textContent || '{}') as Messages;
  } catch {
    messages = { status: {}, documentLabels: {} } as Messages;
  }

  const $ = <T extends HTMLElement = HTMLElement>(id: string): T | null =>
    document.getElementById(id) as T | null;

  const auth = $('seller-auth');
  const app = $('seller-app');
  const success = $('seller-success');
  const form = $<HTMLFormElement>('seller-form');
  const imageInput = $<HTMLInputElement>('seller-images');
  const loginForm = $<HTMLFormElement>('seller-login-form');
  const registerForm = $<HTMLFormElement>('seller-register-form');
  const loginNote = $('seller-login-note');
  const registerNote = $('seller-register-note');
  const formNote = $('seller-form-note');
  const list = $('seller-list');
  const listEmpty = $('seller-list-empty');
  const countBadge = $('seller-count');

  let user: User | null = null;
  let submissions: Submission[] = [];
  let step = 1;
  let busy = false;
  let previewUrls: string[] = [];
  let toastTimer: number | undefined;

  const msg = (key: string): string =>
    String(messages[key] ?? (locale === 'es' ? 'No se pudo completar la operación.' : 'The operation could not be completed.'));

  const message = (error: unknown): string =>
    error instanceof Error && error.message ? error.message : msg('genericError');

  const setNote = (element: HTMLElement | null, text: string): void => {
    if (element) element.textContent = text;
  };

  const toast = (text: string): void => {
    const element = $('seller-toast');
    if (!element) return;
    element.textContent = text;
    element.classList.add('is-visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => element.classList.remove('is-visible'), 4200);
  };

  async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
    const headers = new Headers(init.headers);
    if (init.body && !(init.body instanceof FormData)) headers.set('Content-Type', 'application/json');
    const response = await fetch(path, { ...init, headers, credentials: 'same-origin' });
    const payload = (await response.json().catch(() => ({}))) as T & { error?: string };
    if (!response.ok) throw new Error(payload.error || msg('genericError'));
    return payload;
  }

  type View = 'auth' | 'app' | 'success' | 'none';

  function show(view: View): void {
    if (auth) auth.hidden = view !== 'auth';
    if (app) app.hidden = view !== 'app';
    if (success) success.hidden = view !== 'success';
  }

  function setAuthTab(tab: 'login' | 'register'): void {
    root.querySelectorAll<HTMLButtonElement>('[data-auth-tab]').forEach((button) => {
      button.setAttribute('aria-selected', String(button.dataset.authTab === tab));
    });
    root.querySelectorAll<HTMLElement>('[data-auth-panel]').forEach((panel) => {
      panel.hidden = panel.dataset.authPanel !== tab;
    });
  }

  function setSellerTab(tab: 'new' | 'list'): void {
    root.querySelectorAll<HTMLButtonElement>('[data-seller-tab]').forEach((button) => {
      button.setAttribute('aria-selected', String(button.dataset.sellerTab === tab));
    });
    root.querySelectorAll<HTMLElement>('[data-seller-panel]').forEach((panel) => {
      panel.hidden = panel.dataset.sellerPanel !== tab;
    });
    if (tab === 'list') void loadSubmissions();
  }

  function setStep(next: number): void {
    step = Math.min(4, Math.max(1, next));
    form?.querySelectorAll<HTMLFieldSetElement>('[data-step]').forEach((fieldset) => {
      fieldset.hidden = Number(fieldset.dataset.step) !== step;
    });
    root.querySelectorAll<HTMLElement>('[data-step-indicator]').forEach((item) => {
      const value = Number(item.dataset.stepIndicator);
      item.classList.toggle('is-active', value === step);
      item.classList.toggle('is-done', value < step);
    });
    const prev = root.querySelector<HTMLButtonElement>('[data-step-prev]');
    const nextButton = root.querySelector<HTMLButtonElement>('[data-step-next]');
    const submit = $<HTMLButtonElement>('seller-submit');
    if (prev) prev.hidden = step === 1;
    if (nextButton) nextButton.hidden = step === 4;
    if (submit) submit.hidden = step !== 4;
    if (step === 4) renderSummary();
    if (step > 1) {
      root.querySelector<HTMLElement>('.seller-wizard')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function formValue(name: string): string {
    const field = form?.elements.namedItem(name);
    if (field instanceof RadioNodeList) return field.value;
    if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement) {
      return field.value;
    }
    return '';
  }

  const docNames = ['doc_soat', 'doc_property_card', 'doc_id_card', 'doc_inspection', 'doc_other'];

  function getDocFiles(): File[] {
    if (!form) return [];
    return docNames.flatMap((name) => {
      const field = form.elements.namedItem(name);
      if (!(field instanceof HTMLInputElement) || !field.files) return [];
      return Array.from(field.files).filter((file) => file.size > 0);
    });
  }

  function validateStep(value: number): boolean {
    const fieldset = form?.querySelector<HTMLFieldSetElement>(`[data-step="${value}"]`);
    if (!fieldset) return true;
    const fields = Array.from(
      fieldset.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('input, select, textarea'),
    ).filter((field) => !field.disabled && field.type !== 'hidden' && !field.closest('.seller-honeypot'));
    for (const field of fields) {
      if (!field.checkValidity()) {
        field.reportValidity();
        toast(msg('stepError'));
        return false;
      }
    }
    if (value === 2) {
      const files = imageInput?.files;
      if (!files || files.length === 0) {
        toast(msg('imageRequired'));
        return false;
      }
      if (files.length > 12) {
        toast(msg('tooManyImages'));
        return false;
      }
    }
    return true;
  }

  function formatPrice(value: number | null): string {
    if (value == null) return '—';
    return new Intl.NumberFormat(locale === 'es' ? 'es-CO' : 'en-US', {
      style: 'currency',
      currency: 'COP',
      maximumFractionDigits: 0,
    }).format(value);
  }

  function formatDate(value: string): string {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return new Intl.DateTimeFormat(locale === 'es' ? 'es-CO' : 'en-US', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date);
  }

  function formatKm(value: number | null): string {
    if (value == null) return '—';
    return `${new Intl.NumberFormat(locale === 'es' ? 'es-CO' : 'en-US').format(value)} km`;
  }

  function renderSummary(): void {
    const container = $('seller-summary');
    if (!container) return;
    container.replaceChildren();

    const labels =
      locale === 'es'
        ? {
            vehicle: 'Vehículo',
            year: 'Año',
            mileage: 'Kilometraje',
            transmission: 'Transmisión',
            price: 'Precio esperado',
            contact: 'Contacto',
            phone: 'Teléfono',
            email: 'Correo',
            city: 'Ciudad',
            photos: 'Fotos',
            docs: 'Documentos',
            liens: 'Gravámenes',
            yes: 'Sí',
            no: 'No',
          }
        : {
            vehicle: 'Vehicle',
            year: 'Year',
            mileage: 'Mileage',
            transmission: 'Transmission',
            price: 'Asking price',
            contact: 'Contact',
            phone: 'Phone',
            email: 'Email',
            city: 'City',
            photos: 'Photos',
            docs: 'Documents',
            liens: 'Liens',
            yes: 'Yes',
            no: 'No',
          };

    const dl = document.createElement('dl');
    dl.className = 'seller-summary-list';
    const add = (label: string, value: string): void => {
      const dt = document.createElement('dt');
      dt.textContent = label;
      const dd = document.createElement('dd');
      dd.textContent = value || '—';
      dl.append(dt, dd);
    };

    const transmissionSelect = form?.querySelector<HTMLSelectElement>('[name="transmission"]');
    const transmissionText = transmissionSelect?.selectedOptions[0]?.textContent || '';
    const liens = form?.querySelector<HTMLInputElement>('[name="hasLiens"]')?.checked;
    const imageCount = imageInput?.files?.length ?? 0;
    const docCount = getDocFiles().length;
    const vehicle = [formValue('year'), formValue('make'), formValue('model'), formValue('version')]
      .filter(Boolean)
      .join(' ');

    add(labels.vehicle, vehicle);
    add(labels.year, formValue('year'));
    add(labels.mileage, formValue('mileageKm') ? formatKm(Number(formValue('mileageKm'))) : '');
    add(labels.transmission, transmissionText);
    add(labels.price, formValue('askingPrice') ? formatPrice(Number(formValue('askingPrice'))) : '');
    add(labels.contact, formValue('contactName'));
    add(labels.phone, formValue('contactPhone'));
    add(labels.email, formValue('contactEmail'));
    add(labels.city, formValue('city'));
    add(labels.photos, String(imageCount));
    add(labels.docs, String(docCount));
    add(labels.liens, liens ? labels.yes : labels.no);

    container.append(dl);
  }

  function renderImagePreviews(): void {
    const container = $('seller-image-previews');
    if (!container || !imageInput) return;
    previewUrls.forEach((url) => URL.revokeObjectURL(url));
    previewUrls = [];
    container.replaceChildren();

    const files = Array.from(imageInput.files ?? []).filter((file) => file.size > 0);
    if (files.length > 12) toast(msg('tooManyImages'));

    files.slice(0, 12).forEach((file, index) => {
      const figure = document.createElement('figure');
      const img = document.createElement('img');
      const url = URL.createObjectURL(file);
      previewUrls.push(url);
      img.src = url;
      img.alt = `${file.name} (${index + 1})`;
      img.loading = 'lazy';
      const caption = document.createElement('figcaption');
      caption.textContent = index === 0 ? `${index + 1} · ${locale === 'es' ? 'Portada' : 'Cover'}` : String(index + 1);
      figure.append(img, caption);
      container.append(figure);
    });
  }

  function renderDocList(): void {
    const element = $('seller-doc-list');
    if (!element) return;
    const files = getDocFiles();
    element.textContent = files.length
      ? String(msg('docsSelected')).replace('{count}', String(files.length))
      : '';
  }

  function resetPreviews(): void {
    previewUrls.forEach((url) => URL.revokeObjectURL(url));
    previewUrls = [];
    $('seller-image-previews')?.replaceChildren();
    $('seller-doc-list')?.replaceChildren();
  }

  function prefillContact(): void {
    if (!user || !form) return;
    const name = form.elements.namedItem('contactName');
    if (name instanceof HTMLInputElement && !name.value && user.name) name.value = user.name;
    const emailField = form.elements.namedItem('contactEmail');
    if (emailField instanceof HTMLInputElement && !emailField.value) emailField.value = user.email;
    const phone = form.elements.namedItem('contactPhone');
    if (phone instanceof HTMLInputElement && !phone.value && user.phone) phone.value = user.phone;
  }

  async function checkSession(): Promise<void> {
    try {
      const result = await api<{ user: User | null }>('/api/auth/me');
      if (!result.user) {
        user = null;
        show('auth');
        return;
      }
      user = result.user;
      show('app');
      const email = $('seller-user-email');
      if (email) email.textContent = user.email;
      prefillContact();
      await loadSubmissions();
    } catch {
      user = null;
      show('auth');
    }
  }

  function statusLabel(status: string): string {
    return messages.status?.[status] || status;
  }

  function statusClass(status: string): string {
    if (status === 'submitted' || status === 'under_review') return 'is-pending';
    if (status === 'approved') return 'is-approved';
    if (status === 'rejected') return 'is-rejected';
    if (status === 'published') return 'is-published';
    if (status === 'withdrawn') return 'is-withdrawn';
    return 'is-draft';
  }

  function vehiclePath(slug: string): string {
    return locale === 'es' ? `/vehiculos/${slug}` : `/en/vehicles/${slug}`;
  }

  function renderSubmissions(): void {
    if (!list) return;
    list.replaceChildren();
    if (countBadge) countBadge.textContent = String(submissions.length);
    if (listEmpty) listEmpty.hidden = submissions.length > 0;
    if (submissions.length === 0) return;

    submissions.forEach((submission) => {
      const card = document.createElement('article');
      card.className = 'seller-request-card';

      const head = document.createElement('div');
      head.className = 'seller-request-head';
      const title = document.createElement('h3');
      title.textContent = [submission.year, submission.make, submission.model, submission.version]
        .filter(Boolean)
        .join(' ');
      const badge = document.createElement('span');
      badge.className = `status-pill seller-status ${statusClass(submission.status)}`;
      badge.textContent = statusLabel(submission.status);
      head.append(title, badge);

      const meta = document.createElement('p');
      meta.className = 'seller-request-meta';
      meta.textContent = `${msg('radicado')} ${submission.id.slice(0, 8)} · ${formatDate(submission.createdAt)} · ${formatPrice(
        submission.askingPrice,
      )}`;

      const body = document.createElement('div');
      body.className = 'seller-request-body';

      const thumbs = document.createElement('div');
      thumbs.className = 'seller-request-thumbs';
      submission.images.slice(0, 4).forEach((asset) => {
        if (asset.url) {
          const img = document.createElement('img');
          img.src = asset.url;
          img.alt = `${submission.make} ${submission.model}`;
          img.loading = 'lazy';
          thumbs.append(img);
        } else {
          const placeholder = document.createElement('div');
          placeholder.className = 'seller-request-thumb-empty';
          placeholder.textContent = '—';
          thumbs.append(placeholder);
        }
      });
      if (submission.images.length > 4) {
        const more = document.createElement('div');
        more.className = 'seller-request-thumb-empty';
        more.textContent = `+${submission.images.length - 4}`;
        thumbs.append(more);
      }
      body.append(thumbs);

      const details = document.createElement('div');
      details.className = 'seller-request-details';
      const specs = document.createElement('p');
      specs.textContent = `${formatKm(submission.mileageKm)} · ${submission.contactName} · ${submission.contactPhone}`;
      details.append(specs);

      if (submission.documents.length > 0) {
        const docs = document.createElement('ul');
        docs.className = 'seller-request-docs';
        submission.documents.forEach((asset) => {
          const item = document.createElement('li');
          const label = `${messages.documentLabels?.[asset.documentType] || asset.documentType}: ${
            asset.fileName || asset.path.split('/').pop() || ''
          }`;
          if (asset.url) {
            const link = document.createElement('a');
            link.href = asset.url;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            link.textContent = label;
            item.append(link);
          } else {
            item.textContent = label;
          }
          docs.append(item);
        });
        details.append(docs);
      }

      if (submission.pdfUrl) {
        const pdf = document.createElement('a');
        pdf.className = 'seller-link';
        pdf.href = submission.pdfUrl;
        pdf.target = '_blank';
        pdf.rel = 'noopener noreferrer';
        pdf.textContent = msg('viewPdf');
        details.append(pdf);
      }

      if (submission.rejectionReason) {
        const note = document.createElement('p');
        note.className = 'seller-request-note is-rejected';
        note.textContent = submission.rejectionReason;
        details.append(note);
      } else if (submission.reviewNotes) {
        const note = document.createElement('p');
        note.className = 'seller-request-note';
        note.textContent = submission.reviewNotes;
        details.append(note);
      }

      const actions = document.createElement('div');
      actions.className = 'seller-request-actions';
      if (submission.status === 'submitted' || submission.status === 'draft') {
        const withdraw = document.createElement('button');
        withdraw.type = 'button';
        withdraw.className = 'btn btn-ghost btn-sm';
        withdraw.dataset.withdraw = submission.id;
        withdraw.textContent = msg('withdraw');
        actions.append(withdraw);
      }
      if (submission.status === 'published' && submission.publishedVehicleSlug) {
        const link = document.createElement('a');
        link.className = 'btn btn-light btn-sm';
        link.href = vehiclePath(submission.publishedVehicleSlug);
        link.textContent = msg('publishedLink');
        actions.append(link);
      }
      details.append(actions);
      body.append(details);
      card.append(head, meta, body);
      list.append(card);
    });
  }

  async function loadSubmissions(): Promise<void> {
    try {
      const result = await api<{ submissions: Submission[] }>('/api/seller/submissions');
      submissions = result.submissions || [];
      renderSubmissions();
    } catch (error) {
      if (message(error).toLowerCase().includes('sesión') || message(error).toLowerCase().includes('session')) {
        show('auth');
        return;
      }
      toast(message(error));
    }
  }

  async function withdraw(id: string): Promise<void> {
    if (!id) return;
    if (!window.confirm(msg('withdrawConfirm'))) return;
    try {
      await api('/api/seller/submissions', { method: 'PATCH', body: JSON.stringify({ id }) });
      toast(msg('withdrawn'));
      await loadSubmissions();
    } catch (error) {
      toast(message(error));
    }
  }

  function showSuccess(result: { id: string; pdfUrl: string | null; whatsappUrl: string }): void {
    const id = $('seller-success-id');
    if (id) id.textContent = result.id;
    const pdf = $<HTMLAnchorElement>('seller-success-pdf');
    if (pdf) {
      if (result.pdfUrl) {
        pdf.href = result.pdfUrl;
        pdf.hidden = false;
      } else {
        pdf.hidden = true;
      }
    }
    const wa = $<HTMLAnchorElement>('seller-success-wa');
    if (wa && result.whatsappUrl) wa.href = result.whatsappUrl;
    show('success');
    root.querySelector<HTMLElement>('.seller-success-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  async function submitForm(event: Event): Promise<void> {
    event.preventDefault();
    if (busy || !form) return;
    for (const value of [1, 2, 3]) {
      if (!validateStep(value)) {
        setStep(value);
        return;
      }
    }

    busy = true;
    const submit = $<HTMLButtonElement>('seller-submit');
    const original = submit?.textContent || '';
    if (submit) {
      submit.disabled = true;
      submit.textContent = msg('submitting');
    }
    setNote(formNote, '');

    try {
      const result = await api<{ id: string; pdfUrl: string | null; whatsappUrl: string }>('/api/seller/submissions', {
        method: 'POST',
        body: new FormData(form),
      });
      showSuccess(result);
      form.reset();
      resetPreviews();
      prefillContact();
      setStep(1);
      await loadSubmissions();
    } catch (error) {
      const text = message(error);
      setNote(formNote, text);
      toast(text);
    } finally {
      busy = false;
      if (submit) {
        submit.disabled = false;
        submit.textContent = original;
      }
    }
  }

  function wire(): void {
    root.querySelectorAll<HTMLButtonElement>('[data-auth-tab]').forEach((button) => {
      button.addEventListener('click', () => setAuthTab(button.dataset.authTab === 'register' ? 'register' : 'login'));
    });

    root.querySelectorAll<HTMLButtonElement>('[data-seller-tab]').forEach((button) => {
      button.addEventListener('click', () => setSellerTab(button.dataset.sellerTab === 'list' ? 'list' : 'new'));
    });

    loginForm?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const emailInput = $<HTMLInputElement>('seller-login-email');
      const passwordInput = $<HTMLInputElement>('seller-login-password');
      if (!emailInput || !passwordInput) return;
      setNote(loginNote, '');
      try {
        await api('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email: emailInput.value.trim(), password: passwordInput.value }),
        });
        await checkSession();
      } catch (error) {
        const text = message(error);
        setNote(loginNote, text);
        toast(text);
      }
    });

    registerForm?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const name = $<HTMLInputElement>('seller-register-name');
      const emailInput = $<HTMLInputElement>('seller-register-email');
      const phone = $<HTMLInputElement>('seller-register-phone');
      const passwordInput = $<HTMLInputElement>('seller-register-password');
      if (!name || !emailInput || !passwordInput) return;
      setNote(registerNote, '');
      try {
        const result = await api<{ requiresConfirmation: boolean }>('/api/auth/signup', {
          method: 'POST',
          body: JSON.stringify({
            name: name.value.trim(),
            email: emailInput.value.trim(),
            phone: phone?.value.trim() || undefined,
            password: passwordInput.value,
            next: window.location.pathname,
          }),
        });
        if (result.requiresConfirmation) {
          setNote(registerNote, msg('confirmation'));
          toast(msg('confirmation'));
          return;
        }
        await checkSession();
      } catch (error) {
        const text = message(error);
        setNote(registerNote, text);
        toast(text);
      }
    });

    $('seller-forgot')?.addEventListener('click', async () => {
      const emailInput = $<HTMLInputElement>('seller-login-email');
      if (!emailInput?.value.trim()) {
        emailInput?.focus();
        return;
      }
      try {
        await api('/api/auth/forgot', {
          method: 'POST',
          body: JSON.stringify({ email: emailInput.value.trim() }),
        });
        toast(msg('forgotSent'));
      } catch (error) {
        toast(message(error));
      }
    });

    root.querySelectorAll<HTMLButtonElement>('.seller-social-btn').forEach((button) => {
      button.addEventListener('click', async () => {
        try {
          const result = await api<{ url: string }>('/api/auth/social', {
            method: 'POST',
            body: JSON.stringify({ provider: button.dataset.provider, next: window.location.pathname }),
          });
          window.location.assign(result.url);
        } catch (error) {
          toast(message(error));
        }
      });
    });

    $('seller-logout')?.addEventListener('click', async () => {
      try {
        await api('/api/auth/logout', { method: 'POST' });
      } catch {
        // La sesión local se oculta igualmente.
      }
      user = null;
      submissions = [];
      show('auth');
      setAuthTab('login');
      setSellerTab('new');
      form?.reset();
      resetPreviews();
      setStep(1);
    });

    const goNew = (): void => {
      show('app');
      setSellerTab('new');
      setStep(1);
    };
    $('seller-new')?.addEventListener('click', goNew);
    $('seller-list-new')?.addEventListener('click', goNew);
    $('seller-another')?.addEventListener('click', goNew);

    root.querySelector<HTMLButtonElement>('[data-step-next]')?.addEventListener('click', () => {
      if (validateStep(step)) setStep(step + 1);
    });
    root.querySelector<HTMLButtonElement>('[data-step-prev]')?.addEventListener('click', () => setStep(step - 1));

    form?.addEventListener('submit', (event) => void submitForm(event));
    imageInput?.addEventListener('change', renderImagePreviews);
    docNames.forEach((name) => {
      const input = form?.elements.namedItem(name);
      if (input instanceof HTMLInputElement) input.addEventListener('change', renderDocList);
    });

    list?.addEventListener('click', (event) => {
      const target = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-withdraw]');
      if (target) void withdraw(target.dataset.withdraw || '');
    });
  }

  if (!configured) {
    show('none');
    return;
  }

  wire();
  setAuthTab('login');
  setSellerTab('new');
  setStep(1);
  void checkSession();
}
