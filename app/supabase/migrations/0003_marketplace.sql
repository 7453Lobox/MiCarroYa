-- ============================================================================
-- MiCarroYa · 0003 · Marketplace
-- Solicitudes de venta, documentos, leads y comisiones.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Solicitudes de venta (flujo del vendedor particular)
-- ----------------------------------------------------------------------------

create table if not exists public.seller_submissions (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.profiles (id) on delete cascade,
  status public.submission_status not null default 'draft',

  contact_name text not null default '',
  contact_email text not null default '',
  contact_phone text not null default '',
  city text not null default 'Barranquilla',

  make text not null default '',
  model text not null default '',
  version text not null default '',
  year integer check (year is null or year between 1900 and 2100),
  mileage_km integer check (mileage_km is null or mileage_km >= 0),
  transmission public.transmission_type not null default 'unknown',
  fuel text not null default '',
  engine_cc integer check (engine_cc is null or engine_cc between 0 and 20000),
  body_type text not null default '',
  color text not null default '',
  doors smallint check (doors is null or doors between 1 and 8),
  plate text not null default '',
  asking_price numeric(14, 2) check (asking_price is null or asking_price >= 0),
  description text not null default '',
  has_liens boolean not null default false,
  soat_until date,

  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  review_notes text not null default '',
  rejection_reason text not null default '',
  published_vehicle_id uuid references public.vehicles (id) on delete set null,

  pdf_path text,
  pdf_generated_at timestamptz,
  whatsapp_sent_at timestamptz,

  consent boolean not null default false,
  consent_at timestamptz,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists seller_submissions_seller_idx
  on public.seller_submissions (seller_id, created_at desc);
create index if not exists seller_submissions_status_idx
  on public.seller_submissions (status, created_at desc);
create index if not exists seller_submissions_review_idx
  on public.seller_submissions (status, created_at)
  where status in ('submitted', 'under_review');

drop trigger if exists seller_submissions_touch_updated_at on public.seller_submissions;
create trigger seller_submissions_touch_updated_at
  before update on public.seller_submissions
  for each row execute function public.touch_updated_at();

create table if not exists public.submission_images (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.seller_submissions (id) on delete cascade,
  storage_path text not null,
  url text,
  mime_type text not null default '',
  bytes bigint check (bytes is null or bytes >= 0),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (submission_id, storage_path)
);

create index if not exists submission_images_submission_idx
  on public.submission_images (submission_id, sort_order, created_at);

create table if not exists public.submission_documents (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.seller_submissions (id) on delete cascade,
  document_type public.document_type not null default 'other',
  storage_path text not null,
  file_name text not null default '',
  mime_type text not null default '',
  bytes bigint check (bytes is null or bytes >= 0),
  uploaded_at timestamptz not null default now(),
  unique (submission_id, storage_path)
);

create index if not exists submission_documents_submission_idx
  on public.submission_documents (submission_id, document_type);

-- Reglas: el vendedor solo mueve su solicitud mientras está en borrador o
-- enviada. Aprobar, rechazar o publicar es exclusivo del equipo revisor.
create or replace function public.enforce_submission_guard()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  actor public.user_role;
  reviewer boolean;
begin
  actor := public.current_role();
  reviewer := coalesce(actor in ('super_admin', 'owner', 'admin', 'management'), false);

  if auth.uid() is null then
    if tg_op = 'UPDATE' then
      if new.consent and not old.consent then
        new.consent_at := coalesce(new.consent_at, now());
      end if;
      if new.status is distinct from old.status
         and new.status in ('approved', 'rejected', 'published') then
        new.reviewed_by := coalesce(new.reviewed_by, auth.uid());
        new.reviewed_at := coalesce(new.reviewed_at, now());
      end if;
    elsif new.consent then
      new.consent_at := coalesce(new.consent_at, now());
    end if;
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.seller_id is distinct from auth.uid() and not reviewer then
      raise exception 'Solo puedes crear solicitudes a tu nombre.';
    end if;
    if not reviewer and new.status not in ('draft', 'submitted') then
      raise exception 'Una solicitud nueva solo puede quedar en borrador o enviada.';
    end if;
    if new.consent then
      new.consent_at := coalesce(new.consent_at, now());
    end if;
    return new;
  end if;

  -- Dueño de la solicitud, sin rol revisor: límites estrictos.
  if old.seller_id = auth.uid() and not reviewer then
    if new.seller_id is distinct from old.seller_id then
      raise exception 'No puedes transferir una solicitud.';
    end if;
    if new.status not in ('draft', 'submitted', 'withdrawn') then
      raise exception 'No puedes aprobar, rechazar ni publicar solicitudes.';
    end if;
    if new.reviewed_by is distinct from old.reviewed_by
       or new.reviewed_at is distinct from old.reviewed_at
       or new.published_vehicle_id is distinct from old.published_vehicle_id
       or new.pdf_path is distinct from old.pdf_path
       or new.whatsapp_sent_at is distinct from old.whatsapp_sent_at then
      raise exception 'Ese campo lo controla el equipo de MiCarroYa.';
    end if;
  end if;

  if new.status is distinct from old.status
     and new.status in ('approved', 'rejected', 'published') then
    if not reviewer then
      raise exception 'Solo el equipo revisor puede aprobar, rechazar o publicar.';
    end if;
    new.reviewed_by := auth.uid();
    new.reviewed_at := now();
  end if;

  if new.consent and not old.consent then
    new.consent_at := now();
  end if;

  return new;
end;
$$;

drop trigger if exists seller_submissions_guard on public.seller_submissions;
create trigger seller_submissions_guard
  before insert or update on public.seller_submissions
  for each row execute function public.enforce_submission_guard();

drop trigger if exists seller_submissions_audit on public.seller_submissions;
create trigger seller_submissions_audit
  after insert or update or delete on public.seller_submissions
  for each row execute function public.write_audit_row();

-- ----------------------------------------------------------------------------
-- 2. Leads
-- ----------------------------------------------------------------------------

create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  lead_type public.lead_type not null default 'contact',
  locale text not null default 'es' check (locale in ('es', 'en')),
  name text not null,
  phone text not null,
  email text,
  city text,
  vehicle text,
  vehicle_id uuid references public.vehicles (id) on delete set null,
  submission_id uuid references public.seller_submissions (id) on delete set null,
  amount text,
  message text,
  consent boolean not null default false,
  consent_at timestamptz,
  source text not null default 'website',
  user_agent text,
  ip inet,
  status public.lead_status not null default 'new',
  assigned_to uuid references public.profiles (id) on delete set null,
  customer_id uuid references public.profiles (id) on delete set null,
  internal_notes text not null default '',
  contacted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists leads_status_idx on public.leads (status, created_at desc);
create index if not exists leads_type_idx on public.leads (lead_type, created_at desc);
create index if not exists leads_assigned_idx on public.leads (assigned_to, status);
create index if not exists leads_customer_idx on public.leads (customer_id, created_at desc);
create index if not exists leads_created_idx on public.leads (created_at desc);

drop trigger if exists leads_touch_updated_at on public.leads;
create trigger leads_touch_updated_at
  before update on public.leads
  for each row execute function public.touch_updated_at();

create or replace function public.enforce_lead_guard()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  actor public.user_role;
begin
  actor := public.current_role();

  if auth.uid() is null then
    if tg_op = 'UPDATE' then
      if new.consent and not old.consent then
        new.consent_at := coalesce(new.consent_at, now());
      end if;
    elsif new.consent then
      new.consent_at := coalesce(new.consent_at, now());
    end if;
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.customer_id is distinct from auth.uid()
       and actor not in ('super_admin', 'owner', 'admin', 'management') then
      raise exception 'Solo puedes crear leads a tu nombre.';
    end if;
    if new.consent then
      new.consent_at := coalesce(new.consent_at, now());
    end if;
    return new;
  end if;

  if actor not in ('super_admin', 'owner', 'admin', 'management')
     and old.assigned_to is distinct from auth.uid() then
    raise exception 'No puedes modificar este lead.';
  end if;

  if new.status in ('contacted', 'qualified', 'won', 'lost')
     and old.status = 'new'
     and new.contacted_at is null then
    new.contacted_at := now();
  end if;

  if new.consent and not old.consent then
    new.consent_at := now();
  end if;

  return new;
end;
$$;

drop trigger if exists leads_guard on public.leads;
create trigger leads_guard
  before insert or update on public.leads
  for each row execute function public.enforce_lead_guard();

drop trigger if exists leads_audit on public.leads;
create trigger leads_audit
  after insert or update or delete on public.leads
  for each row execute function public.write_audit_row();

-- ----------------------------------------------------------------------------
-- 3. Comisiones
-- ----------------------------------------------------------------------------

create table if not exists public.commissions (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid references public.vehicles (id) on delete set null,
  seller_id uuid references public.profiles (id) on delete set null,
  sale_price numeric(14, 2) not null default 0 check (sale_price >= 0),
  purchase_price numeric(14, 2) not null default 0 check (purchase_price >= 0),
  commission_percent numeric(5, 2) not null default 0 check (commission_percent between 0 and 100),
  commission_amount numeric(14, 2) generated always as (
    round(sale_price * commission_percent / 100, 2)
  ) stored,
  status public.commission_status not null default 'pending',
  notes text not null default '',
  approved_by uuid references public.profiles (id) on delete set null,
  approved_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists commissions_vehicle_idx on public.commissions (vehicle_id);
create index if not exists commissions_seller_idx on public.commissions (seller_id, created_at desc);
create index if not exists commissions_status_idx on public.commissions (status, created_at desc);

drop trigger if exists commissions_touch_updated_at on public.commissions;
create trigger commissions_touch_updated_at
  before update on public.commissions
  for each row execute function public.touch_updated_at();

create or replace function public.enforce_commission_guard()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is not null and not public.can_set_commissions() then
    raise exception 'Solo Dueño, Admin o Super Admin pueden gestionar comisiones.';
  end if;

  if new.status = 'approved' and old.status is distinct from 'approved' then
    new.approved_by := coalesce(new.approved_by, auth.uid());
    new.approved_at := coalesce(new.approved_at, now());
  end if;

  if new.status = 'paid' and old.status is distinct from 'paid' then
    new.paid_at := coalesce(new.paid_at, now());
  end if;

  return new;
end;
$$;

drop trigger if exists commissions_guard on public.commissions;
create trigger commissions_guard
  before update on public.commissions
  for each row execute function public.enforce_commission_guard();

drop trigger if exists commissions_audit on public.commissions;
create trigger commissions_audit
  after insert or update or delete on public.commissions
  for each row execute function public.write_audit_row();

-- Al marcar un vehículo como vendido se abre una comisión pendiente.
create or replace function public.record_vehicle_sale_commission()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_purchase numeric := 0;
  v_commission numeric := 0;
begin
  if new.status = 'sold' and old.status is distinct from 'sold' then
    if not exists (
      select 1 from public.commissions
      where vehicle_id = new.id
        and status <> 'void'
    ) then
      select purchase_price, commission_percent
        into v_purchase, v_commission
        from public.vehicle_private
       where vehicle_id = new.id;

      insert into public.commissions (
        vehicle_id, seller_id, sale_price, purchase_price, commission_percent, status
      )
      values (
        new.id,
        new.seller_id,
        new.sale_price,
        coalesce(v_purchase, 0),
        coalesce(v_commission, 0),
        'pending'
      );
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists vehicles_record_sale on public.vehicles;
create trigger vehicles_record_sale
  after update of status on public.vehicles
  for each row execute function public.record_vehicle_sale_commission();
