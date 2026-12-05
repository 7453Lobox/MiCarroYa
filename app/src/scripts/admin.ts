import {
  ROLES,
  assignableRoles,
  canCrud,
  canManageMember,
  canSetCommission,
  canViewAudit,
  roleLabel,
  type AuditEntry,
  type Member,
  type RoleId,
  type Vehicle,
} from '../lib/admin';

type Permissions = {
  canCrud: boolean;
  canSetCommission: boolean;
  canManageTeam: boolean;
  canViewAudit: boolean;
  isFullDashboard: boolean;
};

type SessionInfo = {
  id: string;
  email: string;
  role: RoleId;
  permissions: Permissions;
};

const byId = <T extends HTMLElement = HTMLElement>(id: string): T | null =>
  document.getElementById(id) as T | null;

type MfaState = {
  authenticated: boolean;
  currentLevel?: 'aal1' | 'aal2';
  nextLevel?: 'aal1' | 'aal2';
  factors?: { id: string; friendlyName: string; status: string }[];
};

const surface = document.body.dataset.surface ?? 'admin';
const isDevSurface = surface === 'dev';

let session: SessionInfo | null = null;
let vehicles: Vehicle[] = [];
let audit: AuditEntry[] = [];
let members: Member[] = [];
let pendingImages: string[] = [];
let pendingFiles: File[] = [];
let mfaFactorId: string | null = null;

async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  const response = await fetch(path, {
    ...init,
    headers,
    credentials: 'same-origin',
  });
  const payload = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(payload.error || `Error ${response.status}`);
  return payload;
}

const toast = (message: string): void => {
  const stack = byId('toast-stack');
  if (!stack) return;
  const item = document.createElement('div');
  item.className = 'toast';
  item.textContent = message;
  stack.append(item);
  window.setTimeout(() => item.remove(), 4200);
};

const cell = (row: HTMLTableRowElement, text: string, className = ''): HTMLTableCellElement => {
  const td = document.createElement('td');
  td.textContent = text;
  if (className) td.className = className;
  row.append(td);
  return td;
};

const actionButton = (label: string, className: string, handler: () => void): HTMLButtonElement => {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = label;
  button.addEventListener('click', handler);
  return button;
};

const money = (value: number): string =>
  new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(value || 0);

const formatDate = (value: string): string => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' });
};

function showLogin(note?: string): void {
  const login = byId('login-view');
  const dashboard = byId('dashboard-view');
  const mfa = byId('mfa-view');
  if (login) login.hidden = false;
  if (dashboard) dashboard.hidden = true;
  if (mfa) mfa.hidden = true;
  if (note) {
    const el = byId('login-note');
    if (el) el.textContent = note;
  }
  session = null;
}

function showMfa(state?: MfaState): void {
  const login = byId('login-view');
  const dashboard = byId('dashboard-view');
  const mfa = byId('mfa-view');
  if (!mfa) {
    showLogin('Verifica el segundo factor para entrar.');
    return;
  }
  if (login) login.hidden = true;
  if (dashboard) dashboard.hidden = true;
  mfa.hidden = false;
  session = null;
  void renderMfa(state);
}

async function renderMfa(state?: MfaState): Promise<void> {
  const initial = state ?? (await api<MfaState>('/api/auth/mfa'));
  if (!initial.authenticated) {
    showLogin('Inicia sesión para continuar.');
    return;
  }

  const verified = initial.factors?.find((factor) => factor.status === 'verified');
  const enroll = byId('mfa-enroll');
  const start = byId('mfa-start');
  const note = byId('mfa-note');

  if (verified) {
    mfaFactorId = verified.id;
    if (enroll) enroll.hidden = true;
    if (start) start.hidden = true;
    if (note) note.textContent = 'Ingresa el código de tu aplicación de autenticación.';
  } else {
    mfaFactorId = null;
    if (enroll) enroll.hidden = true;
    if (start) start.hidden = false;
    if (note) note.textContent = 'Configura una aplicación de autenticación para proteger la consola.';
  }
}

function showDashboard(): void {
  const login = byId('login-view');
  const dashboard = byId('dashboard-view');
  const mfa = byId('mfa-view');
  if (login) login.hidden = true;
  if (mfa) mfa.hidden = true;
  if (dashboard) dashboard.hidden = false;
  const email = byId('session-email');
  const role = byId('session-role');
  if (email && session) email.textContent = session.email;
  if (role && session) role.textContent = roleLabel(session.role);

  const teamTab = document.querySelector<HTMLButtonElement>('[data-admin-tab="team"]');
  const auditTab = document.querySelector<HTMLButtonElement>('[data-admin-tab="audit"]');
  if (teamTab) teamTab.hidden = !session?.permissions.canManageTeam;
  if (auditTab) auditTab.hidden = !session?.permissions.canViewAudit;
  if (!session?.permissions.canManageTeam && !session?.permissions.canViewAudit) setAdminTab('vehicles');
}

function setAdminTab(name: string): void {
  document.querySelectorAll<HTMLButtonElement>('[data-admin-tab]').forEach((tab) => {
    tab.setAttribute('aria-selected', String(tab.dataset.adminTab === name));
  });
  document.querySelectorAll<HTMLElement>('[data-admin-panel]').forEach((panel) => {
    panel.hidden = panel.dataset.adminPanel !== name;
  });
}

async function loadData(): Promise<void> {
  const data = await api<{
    user: { id: string; email: string; role: RoleId };
    permissions: Permissions;
    vehicles: Vehicle[];
    audit: AuditEntry[];
    members: Member[];
    overview: { active: number; hidden: number; averageCommission: number; inventoryValue: number };
  }>('/api/admin/data');

  session = { ...data.user, permissions: data.permissions };
  vehicles = data.vehicles || [];
  audit = data.audit || [];
  members = data.members || [];
  renderAll(data.overview);
  showDashboard();
}

function renderOverview(overview?: { active: number; hidden: number; averageCommission: number; inventoryValue: number }): void {
  const container = byId('overview');
  if (!container) return;
  container.replaceChildren();
  const sold = vehicles.filter((item) => item.status === 'sold').length;
  const available = vehicles.filter((item) => item.status === 'available').length;
  const totalPurchase = vehicles.reduce((sum, item) => sum + item.purchasePrice, 0);
  const totalSale = vehicles.reduce((sum, item) => sum + item.salePrice, 0);
  const projectedMargin = totalSale - totalPurchase;
  const cards = [
    { label: 'Vehículos activos', value: String(overview?.active ?? vehicles.filter((item) => item.visible).length) },
    { label: 'Ocultos', value: String(overview?.hidden ?? vehicles.filter((item) => !item.visible).length) },
    { label: 'Disponibles / Vendidos', value: `${available} / ${sold}` },
    {
      label: 'Comisión promedio',
      value: `${(overview?.averageCommission ?? 0).toFixed(1)}%`,
    },
  ];
  if (session?.permissions.isFullDashboard) {
    cards.push(
      { label: 'Valor de inventario', value: money(overview?.inventoryValue ?? totalSale) },
      { label: 'Margen proyectado', value: money(projectedMargin) },
      { label: 'Registros de auditoría', value: String(audit.length) },
      { label: 'Miembros del equipo', value: String(members.length) },
    );
  } else {
    cards.push({ label: 'Rol activo', value: roleLabel(session?.role ?? null) });
  }
  cards.forEach((card) => {
    const article = document.createElement('article');
    article.className = 'admin-card';
    const label = document.createElement('p');
    label.className = 'admin-label';
    label.textContent = card.label;
    const value = document.createElement('p');
    value.className = 'font-display text-[22px] font-bold text-teal';
    value.textContent = card.value;
    article.append(label, value);
    container.append(article);
  });
}

function renderVehicles(): void {
  const tbody = byId('vehicle-rows');
  if (!tbody) return;
  tbody.replaceChildren();
  const query = (byId<HTMLInputElement>('vehicle-search')?.value ?? '').trim().toLowerCase();
  const filter = byId<HTMLSelectElement>('vehicle-filter')?.value ?? 'all';
  const rows = vehicles.filter((item) => {
    const matchesQuery = !query || `${item.make} ${item.model} ${item.seller}`.toLowerCase().includes(query);
    const matchesFilter =
      filter === 'all' ||
      (filter === 'visible' ? item.visible : filter === 'hidden' ? !item.visible : item.status === 'sold');
    return matchesQuery && matchesFilter;
  });

  if (rows.length === 0) {
    const tr = document.createElement('tr');
    const td = cell(tr, 'No hay vehículos con este filtro.');
    td.colSpan = 8;
    td.className = 'py-8 text-center text-[#6b7783]';
    tbody.append(tr);
    return;
  }

  rows.forEach((vehicle) => {
    const tr = document.createElement('tr');
    const photoCell = cell(tr, '');
    if (vehicle.images[0]) {
      const img = document.createElement('img');
      img.src = vehicle.images[0];
      img.alt = `${vehicle.make} ${vehicle.model}`;
      img.className = 'thumb';
      photoCell.append(img);
    } else {
      const placeholder = document.createElement('div');
      placeholder.className = 'thumb grid place-items-center text-[11px] text-[#6b7783]';
      placeholder.textContent = vehicle.make.slice(0, 3).toUpperCase();
      photoCell.append(placeholder);
    }
    cell(tr, `${vehicle.make} ${vehicle.model} · ${vehicle.year} · ${vehicle.condition}`);
    cell(tr, money(vehicle.purchasePrice));
    cell(tr, money(vehicle.salePrice));
    cell(tr, `${vehicle.commissionPercent}%`);
    cell(tr, vehicle.seller || '—');

    const statusCell = cell(tr, '');
    const visibility = document.createElement('span');
    visibility.className = `status-pill ${vehicle.visible ? 'on' : 'off'}`;
    visibility.textContent = vehicle.visible ? 'Visible' : 'Oculto';
    const saleStatus = document.createElement('span');
    saleStatus.className = `status-pill ${vehicle.status === 'sold' ? 'off' : 'on'}`;
    saleStatus.textContent = vehicle.status === 'sold' ? 'Vendido' : 'Disponible';
    statusCell.append(visibility, document.createTextNode(' '), saleStatus);

    const actions = cell(tr, '');
    actions.append(actionButton('Editar', 'admin-btn secondary mr-2', () => openVehicleModal(vehicle)));
    actions.append(actionButton(vehicle.visible ? 'Ocultar' : 'Mostrar', 'admin-btn secondary mr-2', () => void toggleVehicle(vehicle)));
    actions.append(
      actionButton(vehicle.status === 'sold' ? 'Disponible' : 'Vendido', 'admin-btn secondary mr-2', () =>
        void setVehicleStatus(vehicle),
      ),
    );
    if (session?.permissions.canCrud) {
      actions.append(actionButton('Eliminar', 'admin-btn danger', () => void deleteVehicle(vehicle.id)));
    }
    tbody.append(tr);
  });
}

function renderTeam(): void {
  const container = byId('team-content');
  if (!container) return;
  container.replaceChildren();
  if (!session?.permissions.canManageTeam) {
    const note = document.createElement('p');
    note.className = 'text-[13px] text-[#6b7783]';
    note.textContent = 'Tu rol no puede gestionar cuentas.';
    container.append(note);
    return;
  }

  const actor = session;
  members.forEach((member) => {
    const article = document.createElement('article');
    article.className = 'mb-3 flex flex-wrap items-center gap-3 rounded border border-[#eceff3] p-3';
    const info = document.createElement('div');
    info.className = 'min-w-[200px] flex-1';
    const name = document.createElement('p');
    name.className = 'text-[14px] font-bold';
    name.textContent = member.name || member.email;
    const email = document.createElement('p');
    email.className = 'text-[12px] text-[#6b7783]';
    email.textContent = `${member.email} · ${roleLabel(member.role)}`;
    info.append(name, email);
    article.append(info);

    if (canManageMember(actor.role, member)) {
      const select = document.createElement('select');
      select.className = 'admin-field max-w-[170px]';
      select.setAttribute('aria-label', `Rol de ${member.email}`);
      const options = [member.role, ...assignableRoles(actor.role).filter((role) => role !== member.role)];
      options.forEach((optionValue) => {
        const option = document.createElement('option');
        option.value = optionValue;
        option.textContent = roleLabel(optionValue);
        option.selected = optionValue === member.role;
        select.append(option);
      });
      select.addEventListener('change', () => void setMemberRole(member, select.value as RoleId));
      article.append(select);
      article.append(actionButton('Eliminar', 'admin-btn danger', () => void deleteMember(member)));
    } else {
      const locked = document.createElement('span');
      locked.className = 'text-[12px] text-[#6b7783]';
      locked.textContent = 'Cuenta protegida';
      article.append(locked);
    }
    container.append(article);
  });

  const form = document.createElement('form');
  form.className = 'mt-5 grid gap-3 rounded border border-[#eceff3] p-4 sm:grid-cols-4';
  const nameInput = document.createElement('input');
  nameInput.className = 'admin-field';
  nameInput.placeholder = 'Nombre';
  nameInput.setAttribute('aria-label', 'Nombre del miembro');
  const emailInput = document.createElement('input');
  emailInput.className = 'admin-field';
  emailInput.type = 'email';
  emailInput.placeholder = 'Correo';
  emailInput.setAttribute('aria-label', 'Correo del miembro');
  const roleSelect = document.createElement('select');
  roleSelect.className = 'admin-field';
  roleSelect.setAttribute('aria-label', 'Rol del miembro');
  assignableRoles(actor.role).forEach((optionValue) => {
    const option = document.createElement('option');
    option.value = optionValue;
    option.textContent = roleLabel(optionValue);
    roleSelect.append(option);
  });
  const submit = document.createElement('button');
  submit.className = 'admin-btn';
  submit.type = 'submit';
  submit.textContent = 'Invitar miembro';
  form.append(nameInput, emailInput, roleSelect, submit);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void inviteMember(nameInput.value.trim(), emailInput.value.trim(), roleSelect.value as RoleId);
  });
  container.append(form);
}

function renderAudit(): void {
  const tbody = byId('audit-rows');
  if (!tbody) return;
  tbody.replaceChildren();
  if (!session?.permissions.canViewAudit) return;
  audit.slice(0, 200).forEach((entry) => {
    const tr = document.createElement('tr');
    cell(tr, formatDate(entry.createdAt));
    cell(tr, entry.actor);
    cell(tr, entry.action);
    cell(tr, `${entry.entity} · ${entry.entityId}`);
    cell(tr, entry.details);
    tbody.append(tr);
  });
  if (audit.length === 0) {
    const tr = document.createElement('tr');
    const td = cell(tr, 'Aún no hay cambios registrados.');
    td.colSpan = 5;
    td.className = 'py-8 text-center text-[#6b7783]';
    tbody.append(tr);
  }
}

function renderPermissions(): void {
  const container = byId('permission-content');
  if (!container) return;
  container.replaceChildren();
  const table = document.createElement('table');
  table.className = 'admin-table';
  const thead = document.createElement('thead');
  const headRow = document.createElement('tr');
  ['Rol', 'Vehículos', 'Comisiones', 'Equipo', 'Auditoría'].forEach((label) => {
    const th = document.createElement('th');
    th.textContent = label;
    headRow.append(th);
  });
  thead.append(headRow);
  table.append(thead);
  const tbody = document.createElement('tbody');
  const checks: Record<string, (role: RoleId) => boolean> = {
    Vehículos: (itemRole) => canCrud(itemRole),
    Comisiones: (itemRole) => canSetCommission(itemRole),
    Equipo: (itemRole) => itemRole === 'super_admin' || itemRole === 'admin' || itemRole === 'owner',
    Auditoría: (itemRole) => canViewAudit(itemRole),
  };
  ROLES.forEach((itemRole) => {
    const tr = document.createElement('tr');
    cell(tr, itemRole.label);
    Object.values(checks).forEach((check) => cell(tr, check(itemRole.id) ? 'Sí' : 'No'));
    tbody.append(tr);
  });
  table.append(tbody);
  container.append(table);
}

function renderAll(overview?: { active: number; hidden: number; averageCommission: number; inventoryValue: number }): void {
  renderOverview(overview);
  renderVehicles();
  renderTeam();
  renderAudit();
  renderPermissions();
}

async function uploadImages(): Promise<string[]> {
  const urls = [...pendingImages];
  for (const file of pendingFiles) {
    const form = new FormData();
    form.append('file', file);
    try {
      const result = await api<{ url: string }>('/api/admin/upload', { method: 'POST', body: form });
      urls.push(result.url);
    } catch (error) {
      toast(error instanceof Error ? error.message : 'No se pudo subir una imagen.');
    }
  }
  return urls;
}

function openVehicleModal(vehicle?: Vehicle): void {
  const modal = byId('vehicle-modal');
  if (!modal) return;
  const title = byId('vehicle-modal-title');
  const id = byId<HTMLInputElement>('vehicle-id');
  const make = byId<HTMLInputElement>('vehicle-make');
  const model = byId<HTMLInputElement>('vehicle-model');
  const year = byId<HTMLInputElement>('vehicle-year');
  const condition = byId<HTMLSelectElement>('vehicle-condition');
  const purchase = byId<HTMLInputElement>('vehicle-purchase');
  const sale = byId<HTMLInputElement>('vehicle-sale');
  const commission = byId<HTMLInputElement>('vehicle-commission');
  const seller = byId<HTMLInputElement>('vehicle-seller');
  const statusSelect = byId<HTMLSelectElement>('vehicle-status');
  const visible = byId<HTMLInputElement>('vehicle-visible');
  const commissionField = byId('commission-field');
  const images = byId<HTMLInputElement>('vehicle-images');

  pendingImages = vehicle?.images ? [...vehicle.images] : [];
  pendingFiles = [];
  if (images) images.value = '';

  if (title) title.textContent = vehicle ? 'Editar vehículo' : 'Agregar vehículo';
  if (id) id.value = vehicle?.id ?? '';
  if (make) make.value = vehicle?.make ?? '';
  if (model) model.value = vehicle?.model ?? '';
  if (year) year.value = String(vehicle?.year ?? 2024);
  if (condition) condition.value = vehicle?.condition ?? 'Used';
  if (purchase) purchase.value = String(vehicle?.purchasePrice ?? 0);
  if (sale) sale.value = String(vehicle?.salePrice ?? 0);
  const maySetCommission = Boolean(session && canSetCommission(session.role));
  if (commission) {
    commission.value = String(vehicle?.commissionPercent ?? 0);
    commission.disabled = !maySetCommission;
  }
  if (commissionField) {
    commissionField.querySelector('.admin-hint')?.remove();
    if (!maySetCommission) {
      const note = document.createElement('span');
      note.className = 'admin-hint text-[11px] text-[#6b7783]';
      note.textContent = 'Solo Propietario, Admin o Super Admin pueden fijar la comisión.';
      commissionField.append(note);
    }
  }
  if (seller) {
    seller.value = vehicle?.seller ?? '';
    seller.disabled = session?.role === 'seller';
  }
  if (statusSelect) statusSelect.value = vehicle?.status ?? 'available';
  if (visible) visible.checked = vehicle?.visible ?? true;
  renderPreviews();
  modal.hidden = false;
}

function renderPreviews(): void {
  const container = byId('image-previews');
  if (!container) return;
  container.replaceChildren();
  pendingImages.forEach((source) => {
    const img = document.createElement('img');
    img.src = source;
    img.alt = 'Vista previa';
    container.append(img);
  });
}

function closeVehicleModal(): void {
  const modal = byId('vehicle-modal');
  if (modal) modal.hidden = true;
}

const value = (id: string): string => byId<HTMLInputElement | HTMLSelectElement>(id)?.value ?? '';

async function saveVehicle(event: Event): Promise<void> {
  event.preventDefault();
  if (!session) return;
  const idValue = value('vehicle-id');
  const isNew = !idValue;
  const uploadedImages = await uploadImages();
  const payload = {
    action: isNew ? 'create' : 'update',
    id: idValue || undefined,
    make: value('vehicle-make').trim(),
    model: value('vehicle-model').trim(),
    year: Number(value('vehicle-year')),
    condition: value('vehicle-condition'),
    purchasePrice: Number(value('vehicle-purchase')),
    salePrice: Number(value('vehicle-sale')),
    commissionPercent: canSetCommission(session.role) ? Number(value('vehicle-commission')) : 0,
    seller: value('vehicle-seller').trim() || session.email,
    visible: byId<HTMLInputElement>('vehicle-visible')?.checked ?? true,
    status: value('vehicle-status'),
    images: uploadedImages,
  };
  try {
    await api('/api/admin/vehicles', { method: 'POST', body: JSON.stringify(payload) });
    await loadData();
    closeVehicleModal();
    toast(isNew ? 'Vehículo agregado.' : 'Vehículo actualizado.');
  } catch (error) {
    toast(error instanceof Error ? error.message : 'No se pudo guardar el vehículo.');
  }
}

async function toggleVehicle(vehicle: Vehicle): Promise<void> {
  try {
    await api('/api/admin/vehicles', {
      method: 'POST',
      body: JSON.stringify({ action: 'toggle', id: vehicle.id, visible: !vehicle.visible }),
    });
    await loadData();
  } catch (error) {
    toast(error instanceof Error ? error.message : 'No se pudo actualizar la visibilidad.');
  }
}

async function setVehicleStatus(vehicle: Vehicle): Promise<void> {
  try {
    await api('/api/admin/vehicles', {
      method: 'POST',
      body: JSON.stringify({ action: 'status', id: vehicle.id, status: vehicle.status === 'sold' ? 'available' : 'sold' }),
    });
    await loadData();
  } catch (error) {
    toast(error instanceof Error ? error.message : 'No se pudo actualizar el estado.');
  }
}

async function deleteVehicle(id: string): Promise<void> {
  try {
    await api('/api/admin/vehicles', { method: 'POST', body: JSON.stringify({ action: 'delete', id }) });
    await loadData();
    toast('Vehículo eliminado.');
  } catch (error) {
    toast(error instanceof Error ? error.message : 'No se pudo eliminar el vehículo.');
  }
}

async function setMemberRole(member: Member, nextRole: RoleId): Promise<void> {
  try {
    await api('/api/admin/team', {
      method: 'POST',
      body: JSON.stringify({ action: 'role', id: member.id, role: nextRole }),
    });
    await loadData();
    toast('Rol actualizado. La sesión del miembro fue invalidada.');
  } catch (error) {
    toast(error instanceof Error ? error.message : 'No se pudo actualizar el rol.');
  }
}

async function inviteMember(name: string, mail: string, nextRole: RoleId): Promise<void> {
  try {
    await api('/api/admin/team', {
      method: 'POST',
      body: JSON.stringify({ action: 'invite', name, email: mail, role: nextRole }),
    });
    await loadData();
    toast('Invitación enviada.');
  } catch (error) {
    toast(error instanceof Error ? error.message : 'No se pudo invitar al miembro.');
  }
}

async function deleteMember(member: Member): Promise<void> {
  try {
    await api('/api/admin/team', { method: 'POST', body: JSON.stringify({ action: 'remove', id: member.id }) });
    await loadData();
    toast('Miembro eliminado.');
  } catch (error) {
    toast(error instanceof Error ? error.message : 'No se pudo eliminar el miembro.');
  }
}

async function logout(): Promise<void> {
  try {
    await api('/api/auth/logout', { method: 'POST' });
  } catch {
    // Clear the local view even if the network call fails.
  }
  showLogin();
}

function wireEvents(): void {
  document.querySelectorAll<HTMLButtonElement>('[data-admin-tab]').forEach((tab) => {
    tab.addEventListener('click', () => setAdminTab(tab.dataset.adminTab ?? 'vehicles'));
  });

  byId('vehicle-search')?.addEventListener('input', renderVehicles);
  byId('vehicle-filter')?.addEventListener('change', renderVehicles);
  byId('add-vehicle')?.addEventListener('click', () => {
    if (session && !canCrud(session.role) && session.role !== 'seller') {
      toast('Tu rol no puede agregar vehículos.');
      return;
    }
    openVehicleModal();
  });
  byId('close-modal')?.addEventListener('click', closeVehicleModal);
  byId('cancel-vehicle')?.addEventListener('click', closeVehicleModal);
  byId('vehicle-form')?.addEventListener('submit', (event) => void saveVehicle(event));
  byId('vehicle-images')?.addEventListener('change', (event) => {
    const input = event.target as HTMLInputElement;
    pendingFiles = Array.from(input.files ?? []);
    renderPreviews();
  });
  byId('logout')?.addEventListener('click', () => void logout());

  byId<HTMLFormElement>('login-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      const result = await api<{ mfaRequired?: boolean }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: byId<HTMLInputElement>('login-email')?.value.trim() ?? '',
          password: byId<HTMLInputElement>('login-password')?.value ?? '',
        }),
      });
      if (result.mfaRequired) {
        showMfa();
        return;
      }
      await loadData();
    } catch (error) {
      toast(error instanceof Error ? error.message : 'No se pudo iniciar sesión.');
    }
  });

  byId('mfa-start')?.addEventListener('click', async () => {
    try {
      const result = await api<{ factorId: string; secret: string; qr: string }>('/api/auth/mfa', {
        method: 'POST',
        body: JSON.stringify({ action: 'enroll' }),
      });
      mfaFactorId = result.factorId;
      const qr = byId<HTMLImageElement>('mfa-qr');
      if (qr) {
        qr.src = result.qr.startsWith('data:')
          ? result.qr
          : `data:image/svg+xml;utf8,${encodeURIComponent(result.qr)}`;
      }
      const secret = byId('mfa-secret');
      if (secret) secret.textContent = result.secret;
      const enroll = byId('mfa-enroll');
      if (enroll) enroll.hidden = false;
      const start = byId('mfa-start');
      if (start) start.hidden = true;
      const note = byId('mfa-note');
      if (note) note.textContent = 'Escanea el código y escribe los 6 dígitos para activar el segundo factor.';
    } catch (error) {
      toast(error instanceof Error ? error.message : 'No se pudo configurar el segundo factor.');
    }
  });

  byId<HTMLFormElement>('mfa-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!mfaFactorId) {
      toast('Primero configura el segundo factor.');
      return;
    }
    try {
      await api('/api/auth/mfa', {
        method: 'POST',
        body: JSON.stringify({
          action: 'verify',
          factorId: mfaFactorId,
          code: byId<HTMLInputElement>('mfa-code')?.value.trim() ?? '',
        }),
      });
      mfaFactorId = null;
      await loadData();
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Código incorrecto o expirado.');
    }
  });

  byId('mfa-logout')?.addEventListener('click', () => void logout());

  byId('forgot-password')?.addEventListener('click', async () => {
    const mail = byId<HTMLInputElement>('login-email')?.value.trim() ?? '';
    try {
      await api('/api/auth/forgot', { method: 'POST', body: JSON.stringify({ email: mail }) });
      toast('Si la cuenta existe, enviamos un enlace de recuperación.');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'No se pudo enviar el enlace.');
    }
  });

  document.querySelectorAll<HTMLButtonElement>('.social-provider').forEach((button) => {
    button.addEventListener('click', async () => {
      try {
        const result = await api<{ url: string }>('/api/auth/social', {
          method: 'POST',
          body: JSON.stringify({ provider: button.dataset.provider }),
        });
        window.location.assign(result.url);
      } catch (error) {
        toast(error instanceof Error ? error.message : 'No se pudo iniciar el acceso social.');
      }
    });
  });

  byId<HTMLFormElement>('password-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      const result = await api<{ requiresLogin: boolean }>('/api/auth/password', {
        method: 'POST',
        body: JSON.stringify({ password: byId<HTMLInputElement>('new-password')?.value ?? '' }),
      });
      if (result.requiresLogin) {
        toast('Contraseña actualizada. Inicia sesión de nuevo.');
        showLogin();
      }
    } catch (error) {
      toast(error instanceof Error ? error.message : 'No se pudo actualizar la contraseña.');
    }
  });
}

wireEvents();

const refreshIfActive = (): void => {
  const dashboard = byId('dashboard-view');
  if (dashboard && !dashboard.hidden && session) {
    void loadData().catch(() => undefined);
  }
};

window.setInterval(refreshIfActive, 10_000);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') refreshIfActive();
});
window.addEventListener('focus', refreshIfActive);

void (async () => {
  if (document.body.dataset.supabaseConfigured !== 'true') {
    showLogin('Configura PUBLIC_SUPABASE_URL y PUBLIC_SUPABASE_ANON_KEY para habilitar el acceso.');
    return;
  }
  try {
    await loadData();
    return;
  } catch {
    // Sin acceso pleno: puede ser una sesión `aal1` de la consola dev.
  }

  if (isDevSurface) {
    try {
      const state = await api<MfaState>('/api/auth/mfa');
      if (state.authenticated) {
        showMfa(state);
        return;
      }
    } catch {
      // Sin sesión válida: se muestra el formulario de acceso.
    }
  }

  showLogin('Inicia sesión para gestionar vehículos, precios, comisiones y auditoría.');
})();
