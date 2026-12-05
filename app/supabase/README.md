# Base de datos MiCarroYa (Supabase)

Esquema PostgreSQL, RLS y Storage para las tres superficies de MiCarroYa.
El archivo `supabase/schema.sql` quedó **deprecado**; la fuente de verdad son
las migraciones de esta carpeta.

## 1. Requisitos

- Proyecto de Supabase creado.
- `app/.env` con:

```env
PUBLIC_SUPABASE_URL=https://TU-PROYECTO.supabase.co
PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...
```

- La `SERVICE_ROLE_KEY` **solo** se usa en el servidor y en el seed. Nunca se
  expone al navegador ni se versiona.

## 2. Aplicar las migraciones

### Opción A · SQL Editor (sin CLI)

Abrir el SQL Editor del proyecto y ejecutar los archivos **en orden**:

| Orden | Archivo | Contenido |
|---|---|---|
| 1 | `migrations/0001_foundation.sql` | Enums, perfiles, auditoría, helpers de rol |
| 2 | `migrations/0002_vehicles.sql` | Vehículos, datos privados, imágenes |
| 3 | `migrations/0003_marketplace.sql` | Solicitudes, leads, comisiones |
| 4 | `migrations/0004_content_settings.sql` | Contenido, settings, claves API, acceso a datos |
| 5 | `migrations/0005_rls.sql` | Políticas RLS de todas las tablas |
| 6 | `migrations/0006_storage.sql` | Buckets y políticas de Storage |
| 7 | `migrations/0007_views.sql` | Vistas `public_vehicles`, `staff_vehicles`, `public_settings` |

Cada archivo es idempotente en lo posible, pero **no** se debe editar una
migración ya aplicada en producción: agregar una nueva.

### Opción B · Supabase CLI

```bash
npx supabase link --project-ref TU_PROJECT_REF
npx supabase db push
```

Si el proyecto ya tiene migraciones propias, revisar primero el historial:
`npx supabase migration list`.

## 3. Crear el primer Super Admin

Todo registro nace como `customer`. El primer Super Admin se promueve una sola
vez desde el SQL Editor (service role / postgres):

```sql
-- 1. Registrar la cuenta desde el sitio o desde Auth > Users.
-- 2. Promoverla:
update public.profiles
   set role = 'super_admin',
       marketplace_enabled = true,
       session_version = session_version + 1
 where email = 'tu-correo@dominio.com';
```

Comprobar:

```sql
select email, role, marketplace_enabled, is_active
from public.profiles
order by created_at;
```

Reglas que refuerza la base:

- Máximo **un** `owner` y **un** `admin` (índices únicos parciales).
- Solo un `super_admin` puede crear `owner` o `super_admin`.
- El `owner` puede designar al único `admin`.
- `management` solo puede asignar `seller`.
- Cambiar el rol incrementa `session_version` e invalida sesiones emitidas.

## 4. Sembrar los 17 vehículos publicados

```bash
cd app
npm run db:seed:dry     # valida sin escribir
npm run db:seed         # inserta sin pisar ediciones existentes
npm run db:seed:force   # actualiza los campos del catálogo
npm run db:seed:upload  # sube las fotos a Storage y usa URLs públicas
```

El seed:

- Lee `data/inventory.master.json` y `data/media.json`.
- Solo toma filas `status = "live"` y `visible = true` (17 vehículos).
- No toca los 5 vehículos “por confirmar”.
- No pisa precios de compra, comisiones ni fotos subidas desde el panel.
- Crea `vehicle_private` con valores 0 para que el Dueño/Admin los complete.

Si se ejecuta con `--upload-media`, las fotos se guardan en
`vehicle-images/seed/{slug}/...`. Sin ese flag se usan las rutas locales
`/vehiculos/...` que ya sirve Astro.

## 5. Storage

| Bucket | Visibilidad | Uso | Límite |
|---|---|---|---|
| `vehicle-images` | Público | Fotos de vehículos publicados | 8 MB · jpeg/png/webp/avif |
| `seller-documents` | Privado | SOAT, tarjeta, cédula, inspecciones | 10 MB · pdf/jpeg/png/webp |

Convenciones:

```text
vehicle-images/{auth.uid()}/{uuid}.{ext}
vehicle-images/seed/{slug}/{n}.{ext}
seller-documents/{auth.uid()}/{submission_id}/{archivo}
```

Los documentos privados se consultan con URLs firmadas de corta duración.
Nunca mover documentos personales al bucket público.

## 6. Modelo de datos

| Tabla | Propósito |
|---|---|
| `profiles` | Rol de negocio, participación en marketplace, versión de sesión |
| `vehicles` | Datos publicables del inventario y caché de imágenes |
| `vehicle_private` | Precio de compra, comisión, placa, VIN, notas internas |
| `vehicle_images` | Orden, portada, alt text ES/EN y ruta de Storage |
| `seller_submissions` | Solicitudes de venta con revisión y aprobación |
| `submission_images` / `submission_documents` | Evidencia del vendedor |
| `leads` | Financiación, seguros, servicios, contacto y vendedores |
| `commissions` | Comisión generada al marcar un vehículo como vendido |
| `content_blocks` | Textos legales y de servicios editables ES/EN |
| `settings` | Configuración pública y privada en JSONB |
| `api_keys` | Hashes de claves para integraciones |
| `audit_log` | Auditoría inmutable de cambios (app + triggers) |
| `data_access_log` | Acceso a datos personales desde la consola |

Vistas:

- `public_vehicles`: solo publicados; sin compra, comisión, placa ni VIN.
- `staff_vehicles`: inventario para el panel; los campos financieros dependen
  de la RLS de `vehicle_private`.
- `public_settings`: solo claves marcadas como públicas.

## 7. RLS en una frase por rol

| Rol | Puede |
|---|---|
| `anon` | Leer vehículos publicados, imágenes y contenido publicado |
| `customer` | Su perfil, sus solicitudes, sus documentos y sus leads |
| `seller` | Sus vehículos asignados y sus solicitudes; sin finanzas |
| `management` | Inventario, solicitudes, leads y auditoría; sin finanzas ni contenido |
| `admin` / `owner` | Todo el negocio, comisiones, equipo y contenido |
| `super_admin` | Todo + claves, configuración privada y registro de acceso a datos |

La auditoría se escribe también con triggers, así que un cambio hecho con
service role o desde el SQL Editor queda registrado.

## 8. Verificación rápida

```sql
-- RLS activa en todas las tablas
select relname, relrowsecurity
from pg_class
where relnamespace = 'public'::regnamespace
  and relkind = 'r'
order by relname;

-- Índices de unicidad
select indexname from pg_indexes
where schemaname = 'public'
  and indexname in ('profiles_single_admin', 'profiles_single_owner');

-- Buckets
select id, public, file_size_limit from storage.buckets;

-- Vehículos sembrados
select count(*) from public.vehicles where source = 'okautomotriz.com';
```

Prueba de aislamiento: con la `ANON_KEY`, `select * from public.vehicle_private`
debe devolver 0 filas o error de permiso; con un JWT de `management`, también.

## 9. Flujo del vendedor y revisión (implementado)

- El vendedor se registra o inicia sesión en el marketplace público (`/vender`, `/en/sell`).
- La solicitud nace en `submitted`; el trigger `enforce_submission_guard` impide que un vendedor la apruebe, rechace o publique.
- Límites de aplicación: 5 solicitudes por 24 h y 3 pendientes por vendedor.
- Fotos y documentos van a `seller-documents/{auth.uid()}/{submission_id}/...` (bucket privado).
- El PDF resumen se genera con `pdf-lib` en la misma carpeta.
- La aprobación, el rechazo, las notas y la publicación se hacen desde el panel del negocio (`/api/admin/submissions`).
- Publicar copia las fotos a `vehicle-images/{staff_uid}/{vehicle_id}/...`, crea `vehicles` y `vehicle_images`, escribe `vehicle_private` solo si el rol puede fijar comisiones, y deja la solicitud en `published`.

Campos reservados al equipo (`pdf_path`, `whatsapp_sent_at`, `reviewed_by`, `reviewed_at`, `published_vehicle_id`): si no hay `SUPABASE_SERVICE_ROLE_KEY`, el PDF se genera y se devuelve por URL firmada, pero no se persiste la ruta.

## 10. Sesiones por superficie (implementado)

- Cookies separadas: `mcy_session` (público), `mcy_admin` (negocio), `mcy_dev` (desarrollador).
- El payload firmado incluye `surface`; una cookie de otra superficie se rechaza aunque la firma sea válida.
- Política de roles: público cualquier cuenta; panel del negocio todo el personal; consola dev solo `super_admin`.
- La consola dev exige TOTP (`aal2`) mediante `/api/auth/mfa`. Sin segundo factor, la sesión queda en `aal1` y no abre el panel.
- Registro público (`/api/auth/signup`) solo existe en la superficie pública y crea `customer`.

Pendiente de verificación con un proyecto real:

- OAuth Google/Facebook/Apple y allow-list de los tres callbacks.
- Enrolamiento TOTP de la primera cuenta `super_admin`.

## 11. Pendiente para las siguientes fases

- Carga de textos legales en `content_blocks`.
- Respaldos, rotación de claves y exportación de auditoría.
- Verificación del flujo completo contra un proyecto Supabase real (Storage, PDF y WhatsApp Cloud API).
- Credenciales OAuth y plantilla de WhatsApp aprobada.

## 12. Reset (solo desarrollo)

Nunca ejecutar en producción. Para reconstruir desde cero:

```sql
drop schema public cascade;
create schema public;
grant usage on schema public to anon, authenticated;
-- Luego volver a aplicar 0001..0007.
```

Los usuarios de `auth.users` y los objetos de `storage` se eliminan desde el
panel de Supabase, no con este script.
