-- ============================================================================
-- MiCarroYa · 0004 · Contenido, configuración y consola del desarrollador
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Contenido editable (legal, servicios, textos de secciones)
-- ----------------------------------------------------------------------------

create table if not exists public.content_blocks (
  id uuid primary key default gen_random_uuid(),
  key text not null,
  locale text not null default 'es' check (locale in ('es', 'en')),
  title text not null default '',
  body text not null default '',
  status public.content_status not null default 'draft',
  seo_title text,
  seo_description text,
  updated_by uuid references public.profiles (id) on delete set null,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (key, locale)
);

create index if not exists content_blocks_key_idx on public.content_blocks (key);
create index if not exists content_blocks_published_idx
  on public.content_blocks (key, locale)
  where status = 'published';

drop trigger if exists content_blocks_touch_updated_at on public.content_blocks;
create trigger content_blocks_touch_updated_at
  before update on public.content_blocks
  for each row execute function public.touch_updated_at();

create or replace function public.enforce_content_guard()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is not null and not public.can_edit_content() then
    raise exception 'Tu rol no puede editar contenido.';
  end if;

  if auth.uid() is not null then
    new.updated_by := auth.uid();
  end if;

  if new.status = 'published' and new.published_at is null then
    new.published_at := now();
  end if;

  return new;
end;
$$;

drop trigger if exists content_blocks_guard on public.content_blocks;
create trigger content_blocks_guard
  before insert or update on public.content_blocks
  for each row execute function public.enforce_content_guard();

drop trigger if exists content_blocks_audit on public.content_blocks;
create trigger content_blocks_audit
  after insert or update or delete on public.content_blocks
  for each row execute function public.write_audit_row();

-- ----------------------------------------------------------------------------
-- 2. Configuración
--    `is_public = true` expone el valor al sitio público.
-- ----------------------------------------------------------------------------

create table if not exists public.settings (
  key text primary key,
  value jsonb not null default 'null'::jsonb,
  is_public boolean not null default false,
  description text not null default '',
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

drop trigger if exists settings_touch_updated_at on public.settings;
create trigger settings_touch_updated_at
  before update on public.settings
  for each row execute function public.touch_updated_at();

create or replace function public.enforce_settings_guard()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is not null then
    if not public.can_edit_content() then
      raise exception 'Tu rol no puede editar la configuración.';
    end if;
    -- Solo el Super Admin toca configuración marcada como privada
    -- (claves, integraciones, respaldos).
    if not new.is_public and not public.is_super_admin() then
      raise exception 'Solo el Super Admin puede editar configuración privada.';
    end if;
    new.updated_by := auth.uid();
  end if;
  return new;
end;
$$;

drop trigger if exists settings_guard on public.settings;
create trigger settings_guard
  before insert or update on public.settings
  for each row execute function public.enforce_settings_guard();

drop trigger if exists settings_audit on public.settings;
create trigger settings_audit
  after insert or update or delete on public.settings
  for each row execute function public.write_audit_row();

-- ----------------------------------------------------------------------------
-- 3. Claves de API (solo se guarda el hash; nunca la clave en claro)
-- ----------------------------------------------------------------------------

create table if not exists public.api_keys (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  prefix text not null,
  key_hash text not null,
  scopes text[] not null default '{}',
  created_by uuid references public.profiles (id) on delete set null,
  last_used_at timestamptz,
  expires_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create unique index if not exists api_keys_prefix_key on public.api_keys (prefix);
create index if not exists api_keys_active_idx on public.api_keys (revoked_at) where revoked_at is null;

-- ----------------------------------------------------------------------------
-- 4. Registro de acceso a datos personales
--    El Super Admin (y el equipo autorizado) deja rastro cada vez que
--    consulta datos de un titular desde la consola.
-- ----------------------------------------------------------------------------

create table if not exists public.data_access_log (
  id bigint generated always as identity primary key,
  actor uuid references public.profiles (id) on delete set null,
  actor_email text,
  actor_role public.user_role,
  subject_id uuid references public.profiles (id) on delete set null,
  resource text not null,
  purpose text not null default '',
  ip inet,
  created_at timestamptz not null default now()
);

create index if not exists data_access_actor_idx on public.data_access_log (actor, created_at desc);
create index if not exists data_access_subject_idx on public.data_access_log (subject_id, created_at desc);

create or replace function public.log_data_access(
  p_subject uuid,
  p_resource text,
  p_purpose text default ''
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.is_business_staff() then
    raise exception 'No autorizado para registrar accesos.';
  end if;

  if p_resource is null or btrim(p_resource) = '' then
    raise exception 'El recurso es obligatorio.';
  end if;

  insert into public.data_access_log (actor, actor_email, actor_role, subject_id, resource, purpose)
  values (
    auth.uid(),
    (select p.email from public.profiles p where p.id = auth.uid()),
    public.current_role(),
    p_subject,
    left(p_resource, 200),
    left(coalesce(p_purpose, ''), 500)
  );
end;
$$;

revoke all on function public.log_data_access(uuid, text, text) from public;
grant execute on function public.log_data_access(uuid, text, text) to authenticated;
