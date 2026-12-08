export type RoleId = 'super_admin' | 'admin' | 'owner' | 'management' | 'seller' | 'customer';

export const ROLES: { id: RoleId; label: string; description: string }[] = [
  { id: 'super_admin', label: 'Super Admin', description: 'Acceso total, equipo, auditoría y configuración.' },
  { id: 'admin', label: 'Admin', description: 'Panel completo, vehículos, precios, comisiones y auditoría.' },
  { id: 'owner', label: 'Propietario', description: 'Gestiona vehículos, precios y comisiones.' },
  { id: 'management', label: 'Admistración', description: 'Gestiona vehículos y visibilidad, sin comisiones.' },
  { id: 'seller', label: 'Vendedor', description: 'Edita sus propios vehículos y controla visibilidad.' },
  { id: 'customer', label: 'Cliente', description: 'Compra y publica su vehículo con aprobación del equipo.' },
];

export const roleLabel = (id: RoleId | null | undefined): string =>
  ROLES.find((role) => role.id === id)?.label ?? 'Sin rol';

export type Vehicle = {
  id: string;
  make: string;
  model: string;
  year: number;
  condition: string;
  purchasePrice: number;
  salePrice: number;
  commissionPercent: number;
  seller: string;
  sellerId?: string;
  visible: boolean;
  status: 'available' | 'sold';
  images: string[];
  createdAt: string;
  updatedAt: string;
};

export type AuditEntry = {
  id: string;
  actor: string;
  action: string;
  entity: string;
  entityId: string;
  details: string;
  createdAt: string;
};

export type Member = {
  id: string;
  email: string;
  name: string;
  role: RoleId;
};

export type SubmissionStatus =
  | 'draft'
  | 'submitted'
  | 'under_review'
  | 'approved'
  | 'rejected'
  | 'published'
  | 'withdrawn';

export type SubmissionAsset = {
  id: string;
  path: string;
  url: string | null;
  mimeType: string;
  bytes: number | null;
  sortOrder: number;
  fileName: string;
  documentType: string;
};

export type Submission = {
  id: string;
  sellerId: string;
  status: SubmissionStatus;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  city: string;
  make: string;
  model: string;
  version: string;
  year: number | null;
  mileageKm: number | null;
  transmission: string;
  fuel: string;
  engineCc: number | null;
  bodyType: string;
  color: string;
  doors: number | null;
  plate: string;
  askingPrice: number | null;
  description: string;
  hasLiens: boolean;
  soatUntil: string | null;
  reviewNotes: string;
  rejectionReason: string;
  publishedVehicleId: string | null;
  publishedVehicleSlug: string | null;
  pdfPath: string | null;
  pdfUrl: string | null;
  whatsappSentAt: string | null;
  consent: boolean;
  createdAt: string;
  updatedAt: string;
  reviewedAt: string | null;
  images: SubmissionAsset[];
  documents: SubmissionAsset[];
};

export type Lead = {
  id: string;
  leadType: string;
  locale: string;
  name: string;
  phone: string;
  email: string;
  city: string;
  amount: string;
  message: string;
  status: string;
  source: string;
  createdAt: string;
};

export const canCrud = (role: RoleId | null): boolean =>
  role === 'super_admin' || role === 'admin' || role === 'owner' || role === 'management';

export const canSetCommission = (role: RoleId | null): boolean =>
  role === 'super_admin' || role === 'admin' || role === 'owner';

export const canEditVehicle = (role: RoleId | null, vehicleSellerId?: string, actorId?: string): boolean => {
  if (canCrud(role)) return true;
  return role === 'seller' && Boolean(vehicleSellerId && actorId && vehicleSellerId === actorId);
};

export const canManageTeam = (role: RoleId | null): boolean =>
  role === 'super_admin' || role === 'admin' || role === 'owner';

export const canViewAudit = (role: RoleId | null): boolean =>
  role === 'super_admin' || role === 'admin' || role === 'owner' || role === 'management';

/** Aprobar, rechazar y publicar solicitudes de venta. */
export const canReviewSubmissions = (role: RoleId | null): boolean =>
  role === 'super_admin' || role === 'admin' || role === 'owner' || role === 'management';

export const isFullDashboard = (role: RoleId | null): boolean =>
  role === 'super_admin' || role === 'admin';

export const assignableRoles = (actor: RoleId | null): RoleId[] => {
  if (actor === 'super_admin') return ['admin', 'owner', 'management', 'seller'];
  if (actor === 'admin' || actor === 'owner') return ['management', 'seller'];
  if (actor === 'management') return ['seller'];
  return [];
};

export const canManageMember = (actor: RoleId | null, target: Member): boolean => {
  if (!actor || target.role === 'super_admin') return false;
  if (actor === 'super_admin') return true;
  if (actor === 'admin') return target.role === 'management' || target.role === 'seller';
  if (actor === 'owner') return target.role === 'management' || target.role === 'seller';
  if (actor === 'management') return target.role === 'seller';
  return false;
};

export const seedVehicles = (): Vehicle[] => [
  {
    id: 'demo-1',
    make: 'Aurora',
    model: 'GT Touring',
    year: 2023,
    condition: 'Certified Used',
    purchasePrice: 18000,
    salePrice: 25500,
    commissionPercent: 8,
    seller: 'Vendedor demo',
    visible: true,
    status: 'available',
    images: [],
    createdAt: '2026-01-12T10:00:00.000Z',
    updatedAt: '2026-01-12T10:00:00.000Z',
  },
  {
    id: 'demo-2',
    make: 'Nova',
    model: 'City SUV',
    year: 2024,
    condition: 'New',
    purchasePrice: 22000,
    salePrice: 30500,
    commissionPercent: 10,
    seller: 'Propietario demo',
    visible: true,
    status: 'available',
    images: [],
    createdAt: '2026-01-15T10:00:00.000Z',
    updatedAt: '2026-01-15T10:00:00.000Z',
  },
  {
    id: 'demo-3',
    make: 'Lumen',
    model: 'Compact',
    year: 2021,
    condition: 'Used',
    purchasePrice: 12000,
    salePrice: 17000,
    commissionPercent: 7,
    seller: 'Vendedor demo',
    visible: false,
    status: 'sold',
    images: [],
    createdAt: '2026-02-02T10:00:00.000Z',
    updatedAt: '2026-02-02T10:00:00.000Z',
  },
];

export const seedAudit = (): AuditEntry[] => [
  {
    id: 'audit-seed-1',
    actor: 'Super Admin',
    action: 'Creación inicial',
    entity: 'vehículo',
    entityId: 'demo-1',
    details: 'Vehículo de ejemplo creado en modo demostración.',
    createdAt: '2026-01-12T10:00:00.000Z',
  },
];

export const seedMembers = (): Member[] => [
  { id: 'demo-owner', email: 'owner@micarroya.demo', name: 'Propietario', role: 'owner' },
  { id: 'demo-admin', email: 'admin@micarroya.demo', name: 'Administrador', role: 'admin' },
  { id: 'demo-management', email: 'management@micarroya.demo', name: 'Administración', role: 'management' },
  { id: 'demo-seller', email: 'seller@micarroya.demo', name: 'Vendedor', role: 'seller' },
];
