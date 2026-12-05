import { randomUUID } from 'node:crypto';
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import {
  canReviewSubmissions,
  canSetCommission,
  type Submission,
  type SubmissionAsset,
  type SubmissionStatus,
} from '../admin';
import { site } from '../site';
import { writeAudit } from './audit';
import { HttpError } from './responses';
import type { SessionPayload } from './session';
import { getAuthedClient, getServiceClient } from './supabase';
import { email, numberInRange, text, uuid } from './validation';

export const SELLER_BUCKET = 'seller-documents';
export const PUBLIC_BUCKET = 'vehicle-images';

const MAX_IMAGES = 12;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_DOC_BYTES = 10 * 1024 * 1024;
const MAX_TOTAL_BYTES = 48 * 1024 * 1024;
const SIGNED_URL_TTL = 60 * 60 * 24 * 7;
const DAILY_SUBMISSION_LIMIT = 5;
const PENDING_SUBMISSION_LIMIT = 3;

const IMAGE_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const DOCUMENT_TYPES: Record<string, string> = {
  ...IMAGE_TYPES,
  'application/pdf': 'pdf',
};

const TRANSMISSIONS = new Set(['manual', 'automatic', 'tiptronic', 'cvt', 'unknown']);
const DOCUMENT_FIELDS = [
  ['soat', 'doc_soat'],
  ['property_card', 'doc_property_card'],
  ['id_card', 'doc_id_card'],
  ['inspection', 'doc_inspection'],
  ['other', 'doc_other'],
] as const;

const STATUS_LABELS: Record<SubmissionStatus, string> = {
  draft: 'Borrador',
  submitted: 'En revisión',
  under_review: 'En revisión',
  approved: 'Aprobada',
  rejected: 'Rechazada',
  published: 'Publicada',
  withdrawn: 'Retirada',
};

const DOCUMENT_LABELS: Record<string, string> = {
  soat: 'SOAT',
  property_card: 'Tarjeta de propiedad',
  id_card: 'Cédula del propietario',
  inspection: 'Revisión técnica',
  other: 'Otro documento',
};

function clientFor(accessToken: string) {
  const client = getAuthedClient(accessToken);
  if (!client) throw new Error('Configura PUBLIC_SUPABASE_URL y PUBLIC_SUPABASE_ANON_KEY.');
  return client;
}

function storageClient(session: SessionPayload) {
  return getServiceClient() || clientFor(session.accessToken);
}

function cleanText(value: unknown, max = 200): string {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

function formText(form: FormData, name: string, field: string, max: number, min = 0): string {
  const value = form.get(name);
  if (value instanceof File) throw new HttpError(400, `${field} no válido.`);
  const clean = cleanText(value, max);
  if (clean.length < min) throw new HttpError(400, `${field} no válido.`);
  return clean;
}

function formNumber(
  form: FormData,
  name: string,
  field: string,
  min: number,
  max: number,
  required = false,
): number | null {
  const raw = form.get(name);
  if (raw instanceof File) throw new HttpError(400, `${field} no válido.`);
  const value = String(raw ?? '').trim();
  if (!value) {
    if (required) throw new HttpError(400, `${field} no válido.`);
    return null;
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    throw new HttpError(400, `${field} no válido.`);
  }
  return parsed;
}

function formBoolean(form: FormData, name: string): boolean {
  const value = form.get(name);
  return value === 'on' || value === 'true' || value === '1';
}

function formDate(form: FormData, name: string, field: string): string | null {
  const raw = form.get(name);
  if (raw instanceof File) throw new HttpError(400, `${field} no válido.`);
  const value = String(raw ?? '').trim();
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new HttpError(400, `${field} no válido.`);
  return value;
}

function transmission(value: string): string {
  const clean = value || 'unknown';
  if (!TRANSMISSIONS.has(clean)) throw new HttpError(400, 'Transmisión no válida.');
  return clean;
}

function documentType(value: string): string {
  if (!DOCUMENT_FIELDS.some(([type]) => type === value)) throw new HttpError(400, 'Tipo de documento no válido.');
  return value;
}

function asNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function asStatus(value: unknown): SubmissionStatus {
  const allowed: SubmissionStatus[] = [
    'draft',
    'submitted',
    'under_review',
    'approved',
    'rejected',
    'published',
    'withdrawn',
  ];
  return allowed.includes(value as SubmissionStatus) ? (value as SubmissionStatus) : 'submitted';
}

export function rowToSubmission(
  row: Record<string, any>,
  images: SubmissionAsset[] = [],
  documents: SubmissionAsset[] = [],
  pdfUrl: string | null = null,
  publishedVehicleSlug: string | null = null,
): Submission {
  return {
    id: String(row.id),
    sellerId: String(row.seller_id || ''),
    status: asStatus(row.status),
    contactName: String(row.contact_name || ''),
    contactEmail: String(row.contact_email || ''),
    contactPhone: String(row.contact_phone || ''),
    city: String(row.city || ''),
    make: String(row.make || ''),
    model: String(row.model || ''),
    version: String(row.version || ''),
    year: asNumber(row.year),
    mileageKm: asNumber(row.mileage_km),
    transmission: String(row.transmission || 'unknown'),
    fuel: String(row.fuel || ''),
    engineCc: asNumber(row.engine_cc),
    bodyType: String(row.body_type || ''),
    color: String(row.color || ''),
    doors: asNumber(row.doors),
    plate: String(row.plate || ''),
    askingPrice: asNumber(row.asking_price),
    description: String(row.description || ''),
    hasLiens: Boolean(row.has_liens),
    soatUntil: row.soat_until ? String(row.soat_until) : null,
    reviewNotes: String(row.review_notes || ''),
    rejectionReason: String(row.rejection_reason || ''),
    publishedVehicleId: row.published_vehicle_id ? String(row.published_vehicle_id) : null,
    pdfPath: row.pdf_path ? String(row.pdf_path) : null,
    pdfUrl,
    whatsappSentAt: row.whatsapp_sent_at ? String(row.whatsapp_sent_at) : null,
    consent: Boolean(row.consent),
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || new Date().toISOString()),
    reviewedAt: row.reviewed_at ? String(row.reviewed_at) : null,
    images,
    documents,
    publishedVehicleSlug,
  };
}

function imageAsset(row: Record<string, any>, url: string | null): SubmissionAsset {
  return {
    id: String(row.id),
    path: String(row.storage_path || ''),
    url,
    mimeType: String(row.mime_type || ''),
    bytes: asNumber(row.bytes),
    sortOrder: Number(row.sort_order || 0),
    fileName: '',
    documentType: '',
  };
}

function documentAsset(row: Record<string, any>, url: string | null): SubmissionAsset {
  return {
    id: String(row.id),
    path: String(row.storage_path || ''),
    url,
    mimeType: String(row.mime_type || ''),
    bytes: asNumber(row.bytes),
    sortOrder: 0,
    fileName: String(row.file_name || ''),
    documentType: String(row.document_type || 'other'),
  };
}

async function signPaths(
  client: NonNullable<ReturnType<typeof getAuthedClient>>,
  paths: string[],
): Promise<Map<string, string | null>> {
  const unique = [...new Set(paths.filter(Boolean))];
  const map = new Map<string, string | null>();
  if (unique.length === 0) return map;

  const { data, error } = await client.storage.from(SELLER_BUCKET).createSignedUrls(unique, SIGNED_URL_TTL);
  if (error || !data) return map;
  for (const item of data) {
    if (!item.path) continue;
    map.set(item.path, item.signedUrl || null);
  }
  return map;
}

async function loadAssets(
  client: NonNullable<ReturnType<typeof getAuthedClient>>,
  submissionIds: string[],
): Promise<{
  images: Map<string, SubmissionAsset[]>;
  documents: Map<string, SubmissionAsset[]>;
}> {
  const images = new Map<string, SubmissionAsset[]>();
  const documents = new Map<string, SubmissionAsset[]>();
  if (submissionIds.length === 0) return { images, documents };

  const [imageResult, documentResult] = await Promise.all([
    client
      .from('submission_images')
      .select('*')
      .in('submission_id', submissionIds)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true }),
    client
      .from('submission_documents')
      .select('*')
      .in('submission_id', submissionIds)
      .order('uploaded_at', { ascending: true }),
  ]);

  const imageRows = (imageResult.data || []) as Record<string, any>[];
  const documentRows = (documentResult.data || []) as Record<string, any>[];
  const urls = await signPaths(client, [
    ...imageRows.map((row) => String(row.storage_path || '')),
    ...documentRows.map((row) => String(row.storage_path || '')),
  ]);

  for (const row of imageRows) {
    const id = String(row.submission_id);
    const list = images.get(id) || [];
    list.push(imageAsset(row, urls.get(String(row.storage_path || '')) ?? null));
    images.set(id, list);
  }
  for (const row of documentRows) {
    const id = String(row.submission_id);
    const list = documents.get(id) || [];
    list.push(documentAsset(row, urls.get(String(row.storage_path || '')) ?? null));
    documents.set(id, list);
  }

  return { images, documents };
}

async function loadPublishedSlugs(
  client: NonNullable<ReturnType<typeof getAuthedClient>>,
  rows: Record<string, any>[],
): Promise<Map<string, string>> {
  const ids = [
    ...new Set(rows.map((row) => (row.published_vehicle_id ? String(row.published_vehicle_id) : '')).filter(Boolean)),
  ];
  const map = new Map<string, string>();
  if (ids.length === 0) return map;

  const { data } = await client.from('vehicles').select('id,slug').in('id', ids);
  for (const row of (data || []) as Record<string, any>[]) {
    map.set(String(row.id), String(row.slug || ''));
  }
  return map;
}

async function mapRows(
  client: NonNullable<ReturnType<typeof getAuthedClient>>,
  rows: Record<string, any>[],
): Promise<Submission[]> {
  const ids = rows.map((row) => String(row.id));
  const { images, documents } = await loadAssets(client, ids);
  const pdfUrls = await signPaths(
    client,
    rows.map((row) => String(row.pdf_path || '')).filter(Boolean),
  );
  const slugs = await loadPublishedSlugs(client, rows);

  return rows.map((row) => {
    const id = String(row.id);
    return rowToSubmission(
      row,
      images.get(id) || [],
      documents.get(id) || [],
      row.pdf_path ? pdfUrls.get(String(row.pdf_path)) ?? null : null,
      row.published_vehicle_id ? slugs.get(String(row.published_vehicle_id)) ?? null : null,
    );
  });
}

export async function getSellerSubmissions(session: SessionPayload): Promise<Submission[]> {
  const client = clientFor(session.accessToken);
  const { data, error } = await client
    .from('seller_submissions')
    .select('*')
    .eq('seller_id', session.sub)
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) throw new HttpError(500, 'No se pudieron cargar tus solicitudes.');
  return mapRows(client, (data || []) as Record<string, any>[]);
}

export async function getAdminSubmissions(session: SessionPayload): Promise<Submission[]> {
  if (!canReviewSubmissions(session.role)) return [];
  const client = clientFor(session.accessToken);
  const { data, error } = await client
    .from('seller_submissions')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) throw new HttpError(500, 'No se pudieron cargar las solicitudes.');
  return mapRows(client, (data || []) as Record<string, any>[]);
}

async function getSubmission(
  client: NonNullable<ReturnType<typeof getAuthedClient>>,
  id: string,
): Promise<Submission | null> {
  const { data, error } = await client.from('seller_submissions').select('*').eq('id', id).maybeSingle();
  if (error) throw new HttpError(500, 'No se pudo consultar la solicitud.');
  if (!data) return null;
  const [mapped] = await mapRows(client, [data as Record<string, any>]);
  return mapped || null;
}

async function uploadFile(
  client: NonNullable<ReturnType<typeof getAuthedClient>>,
  path: string,
  file: File,
): Promise<void> {
  const { error } = await client.storage
    .from(SELLER_BUCKET)
    .upload(path, await file.arrayBuffer(), { contentType: file.type, upsert: false });
  if (error) throw new HttpError(500, 'No se pudo subir un archivo. Intenta de nuevo.');
}

async function removeFiles(
  session: SessionPayload,
  paths: string[],
): Promise<void> {
  if (paths.length === 0) return;
  const client = storageClient(session);
  await client.storage.from(SELLER_BUCKET).remove(paths);
}

function fileExtension(file: File, allowed: Record<string, string>): string {
  const extension = allowed[file.type];
  if (!extension) throw new HttpError(400, 'Formato de archivo no permitido.');
  return extension;
}

function validateFileSize(file: File, max: number, label: string): void {
  if (file.size === 0) throw new HttpError(400, `${label} está vacío.`);
  if (file.size > max) throw new HttpError(400, `${label} supera el tamaño máximo permitido.`);
}

export type CreateSubmissionResult = {
  ok: true;
  id: string;
  status: SubmissionStatus;
  pdfUrl: string | null;
  whatsappUrl: string;
  whatsappSent: boolean;
};

export async function createSubmission(
  session: SessionPayload,
  request: Request,
): Promise<CreateSubmissionResult> {
  const form = await request.formData().catch(() => null);
  if (!form) throw new HttpError(400, 'No se pudo leer el formulario.');

  // Honeypot: los bots rellenan el campo oculto.
  if (formBoolean(form, 'website')) {
    throw new HttpError(400, 'No se pudo procesar la solicitud.');
  }

  const consent = formBoolean(form, 'consent');
  if (!consent) throw new HttpError(400, 'Debes autorizar el tratamiento de datos para enviar la solicitud.');

  const contactName = formText(form, 'contactName', 'Nombre', 120, 2);
  const contactEmail = email(form.get('contactEmail'));
  const contactPhone = formText(form, 'contactPhone', 'Teléfono', 30, 7);
  if (!/^[\d+\s().-]{7,30}$/.test(contactPhone)) throw new HttpError(400, 'Teléfono no válido.');
  const city = formText(form, 'city', 'Ciudad', 80, 2) || 'Barranquilla';

  const make = formText(form, 'make', 'Marca', 80, 1);
  const model = formText(form, 'model', 'Modelo', 80, 1);
  const version = formText(form, 'version', 'Versión', 80, 0);
  const year = numberInRange(formNumber(form, 'year', 'Año', 1900, 2100, true), 'Año', 1900, 2100);
  const mileageKm = numberInRange(formNumber(form, 'mileageKm', 'Kilometraje', 0, 2_000_000, true), 'Kilometraje', 0, 2_000_000);
  const transmissionValue = transmission(formText(form, 'transmission', 'Transmisión', 20, 0));
  const fuel = formText(form, 'fuel', 'Combustible', 40, 0);
  const engineCc = formNumber(form, 'engineCc', 'Cilindraje', 0, 20_000);
  const bodyType = formText(form, 'bodyType', 'Carrocería', 40, 0);
  const color = formText(form, 'color', 'Color', 40, 0);
  const doors = formNumber(form, 'doors', 'Puertas', 1, 8);
  const plate = formText(form, 'plate', 'Placa', 12, 0).toUpperCase();
  const askingPrice = numberInRange(formNumber(form, 'askingPrice', 'Precio esperado', 0, 1_000_000_000_000, true), 'Precio esperado', 0, 1_000_000_000_000);
  const description = formText(form, 'description', 'Descripción', 4000, 0);
  const hasLiens = formBoolean(form, 'hasLiens');
  const soatUntil = formDate(form, 'soatUntil', 'SOAT');

  const images = form
    .getAll('images')
    .filter((value): value is File => value instanceof File && value.size > 0);
  if (images.length === 0) throw new HttpError(400, 'Adjunta al menos una foto del vehículo.');
  if (images.length > MAX_IMAGES) throw new HttpError(400, `Puedes adjuntar máximo ${MAX_IMAGES} fotos.`);

  const documents: { type: string; file: File }[] = [];
  for (const [type, field] of DOCUMENT_FIELDS) {
    const value = form.get(field);
    if (value instanceof File && value.size > 0) {
      documents.push({ type: documentType(type), file: value });
    }
  }
  if (documents.length > 3) throw new HttpError(400, 'Puedes adjuntar máximo 3 documentos.');

  let totalBytes = 0;
  for (const image of images) {
    fileExtension(image, IMAGE_TYPES);
    validateFileSize(image, MAX_IMAGE_BYTES, 'Una foto');
    totalBytes += image.size;
  }
  for (const document of documents) {
    fileExtension(document.file, DOCUMENT_TYPES);
    validateFileSize(document.file, MAX_DOC_BYTES, 'Un documento');
    totalBytes += document.file.size;
  }
  if (totalBytes > MAX_TOTAL_BYTES) throw new HttpError(400, 'Los archivos superan el tamaño total permitido.');

  const client = clientFor(session.accessToken);

  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const [recentResult, pendingResult] = await Promise.all([
    client
      .from('seller_submissions')
      .select('id', { count: 'exact', head: true })
      .eq('seller_id', session.sub)
      .gte('created_at', dayAgo),
    client
      .from('seller_submissions')
      .select('id', { count: 'exact', head: true })
      .eq('seller_id', session.sub)
      .in('status', ['submitted', 'under_review', 'approved']),
  ]);
  if ((recentResult.count ?? 0) >= DAILY_SUBMISSION_LIMIT) {
    throw new HttpError(429, 'Enviaste varias solicitudes hoy. Espera la revisión del equipo.');
  }
  if ((pendingResult.count ?? 0) >= PENDING_SUBMISSION_LIMIT) {
    throw new HttpError(429, 'Tienes solicitudes pendientes. Espera la revisión antes de enviar otra.');
  }

  const id = randomUUID();
  const now = new Date().toISOString();
  const { error: insertError } = await client.from('seller_submissions').insert({
    id,
    seller_id: session.sub,
    status: 'submitted',
    contact_name: contactName,
    contact_email: contactEmail,
    contact_phone: contactPhone,
    city,
    make,
    model,
    version,
    year,
    mileage_km: mileageKm,
    transmission: transmissionValue,
    fuel,
    engine_cc: engineCc,
    body_type: bodyType,
    color,
    doors,
    plate,
    asking_price: askingPrice,
    description,
    has_liens: hasLiens,
    soat_until: soatUntil,
    consent: true,
    consent_at: now,
  });
  if (insertError) throw new HttpError(500, 'No se pudo registrar la solicitud.');

  const uploaded: string[] = [];
  try {
    for (const [index, image] of images.entries()) {
      const extension = fileExtension(image, IMAGE_TYPES);
      const path = `${session.sub}/${id}/images/${String(index + 1).padStart(2, '0')}-${randomUUID()}.${extension}`;
      await uploadFile(client, path, image);
      uploaded.push(path);
      const { error } = await client.from('submission_images').insert({
        submission_id: id,
        storage_path: path,
        mime_type: image.type,
        bytes: image.size,
        sort_order: index,
      });
      if (error) throw new HttpError(500, 'No se pudo guardar una foto.');
    }

    for (const document of documents) {
      const extension = fileExtension(document.file, DOCUMENT_TYPES);
      const path = `${session.sub}/${id}/documents/${document.type}-${randomUUID()}.${extension}`;
      await uploadFile(client, path, document.file);
      uploaded.push(path);
      const { error } = await client.from('submission_documents').insert({
        submission_id: id,
        document_type: document.type,
        storage_path: path,
        file_name: document.file.name.slice(0, 160),
        mime_type: document.file.type,
        bytes: document.file.size,
      });
      if (error) throw new HttpError(500, 'No se pudo guardar un documento.');
    }
  } catch (error) {
    await removeFiles(session, uploaded);
    const admin = getServiceClient();
    if (admin) {
      await admin.from('seller_submissions').delete().eq('id', id);
    } else {
      await client.from('seller_submissions').update({ status: 'withdrawn' }).eq('id', id);
    }
    throw error;
  }

  const submission = await getSubmission(client, id);
  if (!submission) throw new HttpError(500, 'No se pudo leer la solicitud recién creada.');

  let pdfUrl: string | null = null;
  try {
    const pdf = await generateSubmissionPdf(submission);
    const pdfPath = `${session.sub}/${id}/resumen-solicitud.pdf`;
    await uploadFile(
      client,
      pdfPath,
      new File([pdf as unknown as BlobPart], 'resumen-solicitud.pdf', { type: 'application/pdf' }),
    );
    uploaded.push(pdfPath);

    const admin = getServiceClient();
    const writer = admin || client;
    const { error } = await writer
      .from('seller_submissions')
      .update({ pdf_path: pdfPath, pdf_generated_at: new Date().toISOString() })
      .eq('id', id);
    if (error && !admin) {
      // Sin service role el trigger protege `pdf_path`; el PDF ya está en
      // Storage y se devuelve el enlace firmado igualmente.
      console.warn('[MiCarroYa] pdf_path no persistido:', error.message);
    }

    const urls = await signPaths(client, [pdfPath]);
    pdfUrl = urls.get(pdfPath) ?? null;
    submission.pdfPath = pdfPath;
    submission.pdfUrl = pdfUrl;
  } catch (error) {
    console.error('[MiCarroYa] pdf', error instanceof Error ? error.message : error);
  }

  let whatsappSent = false;
  if (pdfUrl) {
    const result = await notifySubmissionWhatsApp(submission, pdfUrl);
    whatsappSent = result.sent;
    if (result.sent) {
      const admin = getServiceClient();
      await (admin || client)
        .from('seller_submissions')
        .update({ whatsapp_sent_at: new Date().toISOString() })
        .eq('id', id);
    }
  }

  await writeAudit(
    session,
    'Solicitud de venta',
    'solicitud',
    id,
    `${make} ${model} ${year} · ${contactName} · ${contactPhone}`,
  );

  return {
    ok: true,
    id,
    status: 'submitted',
    pdfUrl,
    whatsappUrl: sellerWhatsappShareUrl(submission, pdfUrl),
    whatsappSent,
  };
}

export async function withdrawSubmission(session: SessionPayload, id: string): Promise<{ ok: true }> {
  const client = clientFor(session.accessToken);
  const submission = await getSubmission(client, id);
  if (!submission || submission.sellerId !== session.sub) throw new HttpError(404, 'Solicitud no encontrada.');
  if (!['draft', 'submitted'].includes(submission.status)) {
    throw new HttpError(409, 'Esta solicitud ya está en revisión y no se puede retirar.');
  }

  const { error } = await client
    .from('seller_submissions')
    .update({ status: 'withdrawn' })
    .eq('id', id)
    .eq('seller_id', session.sub);
  if (error) throw new HttpError(500, 'No se pudo retirar la solicitud.');

  await writeAudit(session, 'Retiro de solicitud', 'solicitud', id, `${submission.make} ${submission.model}`);
  return { ok: true };
}

export type ReviewAction = 'approve' | 'reject' | 'publish' | 'notes' | 'under_review';

export async function reviewSubmission(
  session: SessionPayload,
  body: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  if (!canReviewSubmissions(session.role)) {
    throw new HttpError(403, 'Tu rol no puede revisar solicitudes.');
  }

  const action = text(body.action, 'Acción', 20) as ReviewAction;
  const id = uuid(body.id);
  const client = clientFor(session.accessToken);
  const submission = await getSubmission(client, id);
  if (!submission) throw new HttpError(404, 'Solicitud no encontrada.');

  if (action === 'notes') {
    const notes = text(body.reviewNotes ?? '', 'Notas', 2000, 0);
    const { error } = await client.from('seller_submissions').update({ review_notes: notes }).eq('id', id);
    if (error) throw new HttpError(500, 'No se pudieron guardar las notas.');
    await writeAudit(session, 'Nota de revisión', 'solicitud', id, notes.slice(0, 300));
    return { ok: true };
  }

  if (action === 'approve') {
    const notes = text(body.reviewNotes ?? submission.reviewNotes, 'Notas', 2000, 0);
    const { error } = await client
      .from('seller_submissions')
      .update({ status: 'approved', review_notes: notes, rejection_reason: '' })
      .eq('id', id);
    if (error) throw new HttpError(500, 'No se pudo aprobar la solicitud.');
    await writeAudit(session, 'Aprobación de solicitud', 'solicitud', id, `${submission.make} ${submission.model}`);
    return { ok: true, status: 'approved' };
  }

  if (action === 'under_review') {
    const notes = text(body.reviewNotes ?? submission.reviewNotes, 'Notas', 2000, 0);
    const { error } = await client
      .from('seller_submissions')
      .update({ status: 'under_review', review_notes: notes })
      .eq('id', id);
    if (error) throw new HttpError(500, 'No se pudo actualizar la solicitud.');
    await writeAudit(session, 'Solicitud en revisión', 'solicitud', id, `${submission.make} ${submission.model}`);
    return { ok: true, status: 'under_review' };
  }

  if (action === 'reject') {
    const reason = text(body.rejectionReason, 'Motivo del rechazo', 500, 3);
    const notes = text(body.reviewNotes ?? '', 'Notas', 2000, 0);
    const { error } = await client
      .from('seller_submissions')
      .update({ status: 'rejected', rejection_reason: reason, review_notes: notes })
      .eq('id', id);
    if (error) throw new HttpError(500, 'No se pudo rechazar la solicitud.');
    await writeAudit(session, 'Rechazo de solicitud', 'solicitud', id, reason);
    return { ok: true, status: 'rejected' };
  }

  if (action === 'publish') {
    return publishSubmission(session, client, submission, body);
  }

  throw new HttpError(400, 'Acción no válida.');
}

async function publishSubmission(
  session: SessionPayload,
  client: NonNullable<ReturnType<typeof getAuthedClient>>,
  submission: Submission,
  body: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  if (submission.status === 'published') throw new HttpError(409, 'La solicitud ya fue publicada.');
  if (submission.images.length === 0) throw new HttpError(409, 'La solicitud no tiene fotos para publicar.');

  const salePrice = numberInRange(body.salePrice ?? submission.askingPrice ?? 0, 'Precio de venta', 0, 1_000_000_000_000);
  if (salePrice <= 0) throw new HttpError(400, 'Define el precio de venta antes de publicar.');
  const purchasePrice = canSetCommission(session.role)
    ? numberInRange(body.purchasePrice ?? 0, 'Precio de compra', 0, 1_000_000_000_000)
    : 0;
  const commissionPercent = canSetCommission(session.role)
    ? numberInRange(body.commissionPercent ?? 0, 'Comisión', 0, 100)
    : 0;
  const condition = ['used', 'certified', 'new'].includes(String(body.condition))
    ? String(body.condition)
    : 'used';
  const visible = typeof body.visible === 'boolean' ? body.visible : true;
  const sellerName = text(body.sellerName ?? submission.contactName, 'Vendedor', 120, 1);
  const notes = text(body.reviewNotes ?? submission.reviewNotes, 'Notas', 2000, 0);
  const vehicleId = randomUUID();
  const storage = storageClient(session);
  const publicPaths: string[] = [];

  const publicImages: { path: string; url: string; bytes: number | null; mimeType: string }[] = [];
  try {
    for (const [index, image] of submission.images.entries()) {
      const download = await storage.storage.from(SELLER_BUCKET).download(image.path);
      if (download.error || !download.data) throw new HttpError(500, 'No se pudo leer una foto de la solicitud.');
      const extension = IMAGE_TYPES[image.mimeType] || 'jpg';
      const publicPath = `${session.sub}/${vehicleId}/${String(index + 1).padStart(2, '0')}.${extension}`;
      const upload = await storage.storage
        .from(PUBLIC_BUCKET)
        .upload(publicPath, await download.data.arrayBuffer(), { contentType: image.mimeType || 'image/jpeg', upsert: false });
      if (upload.error) throw new HttpError(500, 'No se pudo publicar una foto.');
      publicPaths.push(publicPath);
      const { data } = storage.storage.from(PUBLIC_BUCKET).getPublicUrl(publicPath);
      publicImages.push({
        path: publicPath,
        url: data.publicUrl,
        bytes: image.bytes,
        mimeType: image.mimeType || 'image/jpeg',
      });
    }
  } catch (error) {
    if (publicPaths.length) await storage.storage.from(PUBLIC_BUCKET).remove(publicPaths);
    throw error;
  }

  const description =
    submission.description ||
    `${submission.year ?? ''} ${submission.make} ${submission.model} ${submission.version}`.trim() +
      '. Vehículo usado recibido y revisado por el equipo de MiCarroYa.';

  const { data: vehicle, error: vehicleError } = await client
    .from('vehicles')
    .insert({
      id: vehicleId,
      make: submission.make,
      model: submission.model,
      version: submission.version,
      year: submission.year,
      condition,
      status: 'available',
      visible,
      sale_price: salePrice,
      mileage_km: submission.mileageKm,
      transmission: submission.transmission,
      fuel: submission.fuel,
      engine_cc: submission.engineCc,
      body_type: submission.bodyType,
      color: submission.color,
      doors: submission.doors,
      soat: submission.soatUntil ? `Vigente hasta ${submission.soatUntil}` : '',
      seller_id: submission.sellerId,
      seller_name: sellerName,
      description_es: description,
      description_en: '',
      source: 'seller-submission',
      source_url: '',
      images: [],
    })
    .select('id,slug')
    .single();

  if (vehicleError || !vehicle) {
    await storage.storage.from(PUBLIC_BUCKET).remove(publicPaths);
    throw new HttpError(500, 'No se pudo crear el vehículo publicado.');
  }

  const cleanupVehicle = async () => {
    await storage.storage.from(PUBLIC_BUCKET).remove(publicPaths);
    await (getServiceClient() || client).from('vehicles').delete().eq('id', vehicleId);
  };

  const { error: imagesError } = await client.from('vehicle_images').insert(
    publicImages.map((image, index) => ({
      vehicle_id: vehicleId,
      storage_path: image.path,
      url: image.url,
      alt_es: `${submission.make} ${submission.model} ${submission.year ?? ''}`.trim(),
      alt_en: `${submission.make} ${submission.model} ${submission.year ?? ''}`.trim(),
      sort_order: index,
      is_cover: index === 0,
      bytes: image.bytes,
    })),
  );
  if (imagesError) {
    await cleanupVehicle();
    throw new HttpError(500, 'No se pudieron asociar las fotos al vehículo.');
  }

  if (canSetCommission(session.role)) {
    const { error: privateError } = await client.from('vehicle_private').insert({
      vehicle_id: vehicleId,
      purchase_price: purchasePrice,
      commission_percent: commissionPercent,
      plate: submission.plate,
      owner_name: submission.contactName,
      owner_document: '',
      purchase_notes: '',
      internal_notes: `Solicitud ${submission.id}`,
    });
    if (privateError) {
      await cleanupVehicle();
      throw new HttpError(500, 'No se pudieron guardar los datos financieros.');
    }
  }

  const { error: submissionError } = await client
    .from('seller_submissions')
    .update({
      status: 'published',
      published_vehicle_id: vehicleId,
      review_notes: notes,
      rejection_reason: '',
    })
    .eq('id', submission.id);
  if (submissionError) {
    await cleanupVehicle();
    throw new HttpError(500, 'No se pudo cerrar la solicitud.');
  }

  await writeAudit(
    session,
    'Publicación de solicitud',
    'solicitud',
    submission.id,
    `${submission.make} ${submission.model} · vehículo ${vehicleId} · venta ${salePrice}`,
  );

  return { ok: true, status: 'published', vehicleId, slug: vehicle.slug };
}

/* ------------------------------------------------------------------ PDF  */

function pdfText(value: unknown): string {
  return String(value ?? '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[^\x00-\xFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function wrapText(textValue: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const words = pdfText(textValue).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate;
      continue;
    }
    if (current) lines.push(current);
    if (font.widthOfTextAtSize(word, size) > maxWidth) {
      let chunk = '';
      for (const char of word) {
        if (font.widthOfTextAtSize(chunk + char, size) > maxWidth) {
          lines.push(chunk);
          chunk = char;
        } else {
          chunk += char;
        }
      }
      current = chunk;
    } else {
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [''];
}

const TRANSMISSION_LABELS: Record<string, string> = {
  manual: 'Mecánica',
  automatic: 'Automática',
  tiptronic: 'Tiptronic',
  cvt: 'CVT',
  unknown: 'Sin dato',
};

export async function generateSubmissionPdf(submission: Submission): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Solicitud de venta ${submission.id}`);
  doc.setAuthor('MiCarroYa · OKAUTOMOTRIZ SAS');
  doc.setSubject('Solicitud de venta de vehículo usado');
  doc.setCreator('MiCarroYa');

  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const margin = 48;
  const top = 790;
  const ink = rgb(0.07, 0.08, 0.08);
  const muted = rgb(0.38, 0.42, 0.45);
  const brand = rgb(0.78, 0.06, 0.18);
  const lineColor = rgb(0.88, 0.9, 0.92);

  let page: PDFPage = doc.addPage([595.28, 841.89]);
  let y = top;
  const pageWidth = () => page.getWidth();
  const contentWidth = () => pageWidth() - margin * 2;

  const ensure = (needed: number) => {
    if (y - needed < margin + 30) {
      page = doc.addPage([595.28, 841.89]);
      y = top;
    }
  };

  const draw = (value: string, x: number, yPos: number, size: number, font: PDFFont, color = ink) => {
    page.drawText(pdfText(value), { x, y: yPos, size, font, color });
  };

  const paragraph = (value: string, x: number, size: number, font: PDFFont, color = ink, width = contentWidth()): number => {
    const lines = wrapText(value, font, size, width);
    for (const lineText of lines) {
      ensure(size + 4);
      page.drawText(lineText, { x, y, size, font, color });
      y -= size + 3.5;
    }
    return y;
  };

  const field = (label: string, value: string) => {
    const labelWidth = 132;
    const lines = wrapText(value || 'Sin dato', regular, 9.5, contentWidth() - labelWidth);
    const height = Math.max(lines.length * 13, 16);
    ensure(height);
    draw(label, margin, y, 9, bold, muted);
    let lineY = y;
    for (const lineText of lines) {
      page.drawText(lineText, { x: margin + labelWidth, y: lineY, size: 9.5, font: regular, color: ink });
      lineY -= 13;
    }
    y -= height + 2;
  };

  const section = (title: string) => {
    ensure(34);
    y -= 8;
    draw(title.toUpperCase(), margin, y, 9, bold, brand);
    y -= 6;
    page.drawLine({
      start: { x: margin, y },
      end: { x: pageWidth() - margin, y },
      thickness: 0.8,
      color: lineColor,
    });
    y -= 16;
  };

  // Encabezado
  draw('MiCarroYa', margin, y, 24, bold, brand);
  draw('OKAUTOMOTRIZ SAS', margin, y - 18, 8.5, regular, muted);
  const headerRight = 'SOLICITUD DE VENTA';
  page.drawText(headerRight, {
    x: pageWidth() - margin - bold.widthOfTextAtSize(headerRight, 10),
    y: y + 2,
    size: 10,
    font: bold,
    color: muted,
  });
  y -= 34;
  page.drawLine({
    start: { x: margin, y },
    end: { x: pageWidth() - margin, y },
    thickness: 1.4,
    color: brand,
  });
  y -= 28;

  const vehicleTitle = [submission.year, submission.make, submission.model, submission.version]
    .filter(Boolean)
    .join(' ');
  const titleLines = wrapText(vehicleTitle || 'Vehículo sin nombre', bold, 18, contentWidth());
  for (const lineText of titleLines) {
    ensure(24);
    page.drawText(lineText, { x: margin, y, size: 18, font: bold, color: ink });
    y -= 23;
  }
  y -= 4;
  draw(`Radicado: ${submission.id}`, margin, y, 8.5, regular, muted);
  y -= 13;
  const date = new Date(submission.createdAt);
  const dateText = Number.isNaN(date.getTime())
    ? submission.createdAt
    : new Intl.DateTimeFormat('es-CO', {
        dateStyle: 'long',
        timeStyle: 'short',
        timeZone: 'America/Bogota',
      }).format(date);
  draw(`Fecha de envío: ${dateText}`, margin, y, 8.5, regular, muted);
  y -= 13;
  draw(`Estado: ${STATUS_LABELS[submission.status]}`, margin, y, 9, bold, ink);
  y -= 20;

  section('Contacto del vendedor');
  field('Nombre', submission.contactName);
  field('Correo', submission.contactEmail);
  field('Teléfono / WhatsApp', submission.contactPhone);
  field('Ciudad', submission.city);

  section('Datos del vehículo');
  field('Marca', submission.make);
  field('Modelo', submission.model);
  field('Versión', submission.version);
  field('Año', submission.year ? String(submission.year) : '');
  field(
    'Kilometraje',
    submission.mileageKm != null
      ? `${new Intl.NumberFormat('es-CO').format(submission.mileageKm)} km`
      : '',
  );
  field('Transmisión', TRANSMISSION_LABELS[submission.transmission] || submission.transmission);
  field('Combustible', submission.fuel);
  field('Cilindraje', submission.engineCc ? `${submission.engineCc} cc` : '');
  field('Carrocería', submission.bodyType);
  field('Color', submission.color);
  field('Puertas', submission.doors ? String(submission.doors) : '');
  field('Placa', submission.plate);
  field('SOAT', submission.soatUntil ? `Vigente hasta ${submission.soatUntil}` : '');
  field('Gravámenes', submission.hasLiens ? 'Sí reporta' : 'No reporta');
  field(
    'Precio esperado',
    submission.askingPrice != null
      ? new Intl.NumberFormat('es-CO', {
          style: 'currency',
          currency: 'COP',
          maximumFractionDigits: 0,
        }).format(submission.askingPrice)
      : '',
  );

  section('Fotos y documentos');
  field('Fotos adjuntas', String(submission.images.length));
  if (submission.documents.length === 0) {
    field('Documentos', 'Sin documentos adjuntos');
  } else {
    for (const document of submission.documents) {
      field(DOCUMENT_LABELS[document.documentType] || 'Documento', document.fileName || document.path);
    }
  }

  if (submission.description) {
    section('Descripción del vendedor');
    paragraph(submission.description, margin, 9.5, regular, ink, contentWidth());
  }

  if (submission.reviewNotes || submission.rejectionReason) {
    section('Revisión del equipo');
    if (submission.reviewNotes) field('Notas', submission.reviewNotes);
    if (submission.rejectionReason) field('Motivo del rechazo', submission.rejectionReason);
  }

  section('Autorización de datos');
  paragraph(
    'El vendedor autorizó el tratamiento de sus datos personales para la revisión de esta solicitud, conforme a la política de tratamiento de datos de MiCarroYa. Este documento resume la información declarada por el vendedor y no constituye una aceptación, avalúo ni promesa de compra.',
    margin,
    8.8,
    regular,
    muted,
    contentWidth(),
  );

  const pages = doc.getPages();
  pages.forEach((current, index) => {
    current.drawText(`MiCarroYa · Solicitud ${submission.id.slice(0, 8)}`, {
      x: margin,
      y: 28,
      size: 7.5,
      font: regular,
      color: muted,
    });
    const pageLabel = `${index + 1} / ${pages.length}`;
    current.drawText(pageLabel, {
      x: current.getWidth() - margin - regular.widthOfTextAtSize(pageLabel, 7.5),
      y: 28,
      size: 7.5,
      font: regular,
      color: muted,
    });
  });

  return doc.save();
}

/* -------------------------------------------------------------- WhatsApp  */

export function sellerWhatsappShareUrl(submission: Submission, pdfUrl: string | null): string {
  const vehicle = [submission.year, submission.make, submission.model].filter(Boolean).join(' ');
  const lines = [
    'Hola, envié una solicitud de venta a MiCarroYa.',
    `Vehículo: ${vehicle}`,
    `Radicado: ${submission.id}`,
  ];
  if (pdfUrl) lines.push(`Resumen en PDF: ${pdfUrl}`);
  return `https://wa.me/${site.whatsapp}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export async function notifySubmissionWhatsApp(
  submission: Submission,
  pdfUrl: string,
): Promise<{ sent: boolean; reason?: string }> {
  const token = process.env.WHATSAPP_CLOUD_TOKEN;
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const to = (process.env.WHATSAPP_NOTIFY_TO || site.whatsapp).replace(/[^\d]/g, '');
  if (!token || !phoneId || !to) return { sent: false, reason: 'not_configured' };

  const version = process.env.WHATSAPP_API_VERSION || 'v21.0';
  const template = process.env.WHATSAPP_TEMPLATE_NAME;
  const language = process.env.WHATSAPP_TEMPLATE_LANG || 'es_CO';
  const vehicle = [submission.year, submission.make, submission.model].filter(Boolean).join(' ');
  const summary = [
    'Nueva solicitud de venta en MiCarroYa',
    `Radicado: ${submission.id}`,
    `Vehículo: ${vehicle}`,
    `Vendedor: ${submission.contactName}`,
    `Teléfono: ${submission.contactPhone}`,
    `Precio esperado: ${submission.askingPrice ?? 'sin dato'}`,
    `PDF: ${pdfUrl}`,
  ].join('\n');

  const payload = template
    ? {
        messaging_product: 'whatsapp',
        to,
        type: 'template',
        template: {
          name: template,
          language: { code: language },
          components: [
            {
              type: 'body',
              parameters: [
                { type: 'text', text: vehicle || 'Vehículo' },
                { type: 'text', text: submission.contactName || 'Vendedor' },
                { type: 'text', text: pdfUrl },
              ],
            },
          ],
        },
      }
    : {
        messaging_product: 'whatsapp',
        to,
        type: 'text',
        text: { preview_url: true, body: summary.slice(0, 4096) },
      };

  try {
    const response = await fetch(`https://graph.facebook.com/${version}/${phoneId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(9000),
    });
    if (!response.ok) {
      const detail = (await response.text().catch(() => '')).slice(0, 400);
      console.error('[MiCarroYa] WhatsApp Cloud API', response.status, detail);
      return { sent: false, reason: `api_${response.status}` };
    }
    return { sent: true };
  } catch (error) {
    console.error('[MiCarroYa] WhatsApp Cloud API', error instanceof Error ? error.message : error);
    return { sent: false, reason: 'network' };
  }
}
