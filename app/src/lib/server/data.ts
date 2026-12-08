import {
  canCrud,
  canManageTeam,
  canReviewSubmissions,
  canSetCommission,
  canViewAudit,
  isFullDashboard,
  roleLabel,
  type AuditEntry,
  type Lead,
  type Member,
  type RoleId,
  type Vehicle,
} from '../admin';
import { listings, type Listing } from '../../data/site';
import type { SessionPayload } from './session';
import { getAnonClient, getAuthedClient } from './supabase';
import { getAdminSubmissions } from './seller';
import { HttpError } from './responses';

const money = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});

type PublicRow = {
  id: string;
  make: string;
  model: string;
  year: number;
  condition: string;
  sale_price: number | string;
  images: string[] | null;
  status?: string | null;
};

export async function getPublicVehicles(): Promise<Listing[]> {
  const client = getAnonClient();
  if (!client) return listings;

  const { data, error } = await client
    .from('vehicles')
    .select('id,make,model,year,condition,sale_price,images,status')
    .eq('visible', true)
    .eq('deleted', false)
    .order('updated_at', { ascending: false })
    .limit(24);

  if (error || !data || data.length === 0) return listings;

  return (data as PublicRow[]).map((row, index) => ({
    id: String(row.id),
    tag: row.condition === 'new' ? 'SPECIAL 5' : 'SPECIAL 4',
    condition: CONDITION_LABELS[String(row.condition || 'used').toLowerCase()]?.toUpperCase() || 'USED',
    title: `${row.year} ${row.make} ${row.model}`.trim(),
    transmission: 'Automatic',
    price: money.format(Number(row.sale_price || 0)),
    hue: 190 + index * 12,
    image: Array.isArray(row.images) && row.images[0] ? row.images[0] : `/images/classified/car-0${(index % 8) + 1}.jpg`,
    status: row.status === 'sold' ? 'sold' : 'available',
  }));
}

const CONDITION_LABELS: Record<string, string> = {
  new: 'New',
  used: 'Used',
  certified: 'Certified Used',
};

const CONDITION_VALUES: Record<string, 'new' | 'used' | 'certified'> = {
  new: 'new',
  used: 'used',
  'certified used': 'certified',
  certified: 'certified',
};

export function rowToVehicle(row: Record<string, any>): Vehicle {
  return {
    id: String(row.id),
    make: String(row.make || ''),
    model: String(row.model || ''),
    year: Number(row.year || 0),
    condition: CONDITION_LABELS[String(row.condition || 'used').toLowerCase()] || 'Used',
    purchasePrice: Number(row.purchase_price || 0),
    salePrice: Number(row.sale_price || 0),
    commissionPercent: Number(row.commission_percent || 0),
    seller: String(row.seller_name || ''),
    sellerId: row.seller_id ? String(row.seller_id) : undefined,
    visible: Boolean(row.visible),
    status: row.status === 'sold' ? 'sold' : 'available',
    images: Array.isArray(row.images) ? row.images.map(String) : [],
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || new Date().toISOString()),
  };
}

export function vehicleToRow(vehicle: Vehicle): Record<string, unknown> {
  return {
    id: vehicle.id,
    make: vehicle.make,
    model: vehicle.model,
    year: vehicle.year,
    condition: CONDITION_VALUES[String(vehicle.condition).toLowerCase()] || 'used',
    sale_price: vehicle.salePrice,
    seller_id: vehicle.sellerId || null,
    seller_name: vehicle.seller,
    visible: vehicle.visible,
    status: vehicle.status,
    deleted: false,
    images: vehicle.images,
  };
}

export function vehiclePrivateToRow(vehicle: Vehicle): Record<string, unknown> {
  return {
    vehicle_id: vehicle.id,
    purchase_price: vehicle.purchasePrice,
    commission_percent: vehicle.commissionPercent,
  };
}

export function rowToAudit(row: Record<string, any>): AuditEntry {
  return {
    id: String(row.id),
    actor: String(row.actor_email || 'Sistema'),
    action: String(row.action || ''),
    entity: String(row.entity || ''),
    entityId: String(row.entity_id || ''),
    details: String(row.details || ''),
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

export function rowToMember(row: Record<string, any>): Member {
  const allowed: RoleId[] = ['super_admin', 'admin', 'owner', 'management', 'seller', 'customer'];
  return {
    id: String(row.id),
    email: String(row.email || ''),
    name: String(row.display_name || ''),
    role: allowed.includes(row.role as RoleId) ? (row.role as RoleId) : 'seller',
  };
}

export function rowToLead(row: Record<string, any>): Lead {
  return {
    id: String(row.id),
    leadType: String(row.lead_type || 'contact'),
    locale: String(row.locale || 'es'),
    name: String(row.name || ''),
    phone: String(row.phone || ''),
    email: String(row.email || ''),
    city: String(row.city || ''),
    amount: String(row.amount || ''),
    message: String(row.message || ''),
    status: String(row.status || 'new'),
    source: String(row.source || ''),
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

export function permissionsFor(role: RoleId | null) {
  return {
    canCrud: canCrud(role),
    canSetCommission: canSetCommission(role),
    canManageTeam: canManageTeam(role),
    canReviewSubmissions: canReviewSubmissions(role),
    canViewAudit: canViewAudit(role),
    isFullDashboard: isFullDashboard(role),
  };
}

export async function getAdminData(session: SessionPayload): Promise<Record<string, unknown>> {
  const client = getAuthedClient(session.accessToken);
  if (!client) throw new Error('Configura PUBLIC_SUPABASE_URL y PUBLIC_SUPABASE_ANON_KEY.');

  let vehicleQuery = client
    .from('staff_vehicles')
    .select('*')
    .eq('deleted', false)
    .order('updated_at', { ascending: false })
    .limit(200);
  if (session.role === 'seller') vehicleQuery = vehicleQuery.eq('seller_id', session.sub);

  const [vehicleResult, auditResult, memberResult, leadResult] = await Promise.all([
    vehicleQuery,
    canViewAudit(session.role)
      ? client.from('audit_log').select('*').order('created_at', { ascending: false }).limit(200)
      : Promise.resolve({ data: [], error: null }),
    canManageTeam(session.role)
      ? client.from('profiles').select('id,email,display_name,role').order('created_at', { ascending: true }).limit(100)
      : Promise.resolve({ data: [], error: null }),
    canReviewSubmissions(session.role)
      ? client
          .from('leads')
          .select('id,lead_type,locale,name,phone,email,city,amount,message,status,source,created_at')
          .order('created_at', { ascending: false })
          .limit(200)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (vehicleResult.error) throw new HttpError(500, 'No se pudo cargar el inventario.');

  const vehicles = (vehicleResult.data || []).map((row) => rowToVehicle(row as Record<string, any>));
  const audit = (auditResult.data || []).map((row) => rowToAudit(row as Record<string, any>));
  const members = (memberResult.data || []).map((row) => rowToMember(row as Record<string, any>));
  const leads = (leadResult.data || []).map((row) => rowToLead(row as Record<string, any>));
  const submissions = await getAdminSubmissions(session);
  const visible = vehicles.filter((item) => item.visible).length;

  return {
    user: { id: session.sub, email: session.email, role: session.role, roleLabel: roleLabel(session.role) },
    permissions: permissionsFor(session.role),
    vehicles,
    audit,
    members,
    submissions,
    leads,
    overview: {
      active: visible,
      hidden: vehicles.length - visible,
      averageCommission: vehicles.length
        ? vehicles.reduce((sum, item) => sum + item.commissionPercent, 0) / vehicles.length
        : 0,
      inventoryValue: vehicles.reduce((sum, item) => sum + item.salePrice, 0),
      pendingSubmissions: submissions.filter((item) =>
        ['submitted', 'under_review', 'approved'].includes(item.status),
      ).length,
    },
  };
}
