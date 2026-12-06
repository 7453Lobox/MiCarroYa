# Checklist de configuración de Supabase

Guía operativa para conectar MiCarroYa a un proyecto real de Supabase.
Marca cada casilla a medida que se completa. Las migraciones son la fuente
de verdad del esquema; no edites tablas a mano salvo para promover al primer
Super Admin.

> Proyecto previsto: `https://lnzeugovqnzejmcxuryg.supabase.co`
> Región sugerida: `us-east-1` o la más cercana a Barranquilla con menor
> latencia para Colombia.

---

## 0. Antes de empezar

- [ ] Tener acceso de Owner al proyecto de Supabase.
- [ ] Tener acceso al repositorio y a la VPS.
- [ ] Confirmar los tres dominios: `micarroya.xatrix.co`,
      `admin.micarroya.xatrix.co`, `dev.micarroya.xatrix.co`.
- [ ] No versionar nunca `SUPABASE_SERVICE_ROLE_KEY` ni `SESSION_SECRET`.

---

## 1. Crear el proyecto

- [ ] Crear el proyecto en <https://supabase.com/dashboard>.
- [ ] Guardar la contraseña de la base de datos en el gestor de secretos.
- [ ] Copiar de **Project Settings → API**:
  - [ ] `Project URL` → `PUBLIC_SUPABASE_URL`
  - [ ] `anon public` → `PUBLIC_SUPABASE_ANON_KEY`
  - [ ] `service_role` → `SUPABASE_SERVICE_ROLE_KEY` (solo servidor)

---

## 2. Variables de entorno (`app/.env`)

Completar en local y en el `.env` de producción:

```env
PUBLIC_SUPABASE_URL=https://TU-PROYECTO.supabase.co
PUBLIC_SUPABASE_ANON_KEY=...
PUBLIC_SUPABASE_BUCKET=vehicle-images
SUPABASE_SERVICE_ROLE_KEY=...          # solo servidor / seed

PUBLIC_SITE_URL=https://micarroya.xatrix.co
PUBLIC_ADMIN_URL=https://admin.micarroya.xatrix.co
PUBLIC_DEV_URL=https://dev.micarroya.xatrix.co
APP_ORIGIN=https://micarroya.xatrix.co
ADMIN_ORIGIN=https://admin.micarroya.xatrix.co
DEV_ORIGIN=https://dev.micarroya.xatrix.co

SESSION_SECRET=...                     # mínimo 32 caracteres
API_KEY_PEPPER=...                     # mínimo 32 caracteres
```

- [ ] Generar `SESSION_SECRET` y `API_KEY_PEPPER` con
      `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`.
- [ ] Verificar que `.env` sigue en `.gitignore`.

---

## 3. Aplicar migraciones (en orden)

### Opción A — un solo pegado (recomendado)

El repo incluye `supabase/apply-all.sql`, que es la concatenación exacta de
las siete migraciones en orden. Si cambias alguna migración, regenéralo:

```bash
cd app
node scripts/bundle-sql.mjs      # o: npm run db:bundle
```

1. Supabase Dashboard → **SQL Editor** → **New query**.
2. Abrir `app/supabase/apply-all.sql`, copiar todo y pegarlo.
3. **Run**. Debe terminar sin errores (tarda unos segundos).
4. Ejecutar la verificación de abajo.

> El archivo está pensado para una base **vacía**. Tablas, tipos e índices usan
> `IF NOT EXISTS`, pero las policies de `0005` y `0006` se crean una sola vez:
> si lo vuelves a correr completo, fallará en esas líneas. Eso es esperado; no
> significa que el esquema quedó a medias.

### Opción B — archivo por archivo

Desde el SQL Editor, ejecutar cada archivo completo, en este orden.

| # | Archivo | Contenido |
|---|---|---|
| 1 | `supabase/migrations/0001_foundation.sql` | Enums, perfiles, auditoría, helpers de rol |
| 2 | `supabase/migrations/0002_vehicles.sql` | Vehículos, datos privados, imágenes, triggers |
| 3 | `supabase/migrations/0003_marketplace.sql` | Solicitudes, leads, comisiones, guardas |
| 4 | `supabase/migrations/0004_content_settings.sql` | Contenido, settings, claves API, acceso a datos |
| 5 | `supabase/migrations/0005_rls.sql` | Políticas RLS de todas las tablas |
| 6 | `supabase/migrations/0006_storage.sql` | Buckets `vehicle-images` y `seller-documents` + políticas |
| 7 | `supabase/migrations/0007_views.sql` | Vistas `public_vehicles`, `staff_vehicles`, `public_settings` |

- [ ] Migración 0001 ejecutada sin errores.
- [ ] Migración 0002 ejecutada sin errores.
- [ ] Migración 0003 ejecutada sin errores.
- [ ] Migración 0004 ejecutada sin errores.
- [ ] Migración 0005 ejecutada sin errores.
- [ ] Migración 0006 ejecutada sin errores.
- [ ] Migración 0007 ejecutada sin errores.

Verificación rápida en SQL Editor:

```sql
select tablename, rowsecurity
from pg_tables
where schemaname = 'public'
order by tablename;

select id, public, file_size_limit
from storage.buckets
where id in ('vehicle-images', 'seller-documents');
```

- [ ] Todas las tablas de negocio tienen `rowsecurity = true`.
- [ ] Ambos buckets existen con el límite correcto.

---

## 4. Autenticación

### 4.1 Email

- [ ] **Authentication → Providers → Email** habilitado.
- [ ] Confirmación de correo activada (recomendado en producción).
- [ ] Plantillas de correo revisadas (marca y remitente).

### 4.2 SMTP propio (recomendado)

- [ ] Configurar SMTP del dominio (`Authentication → Emails → SMTP`).
- [ ] Verificar envío de recuperación de contraseña.

### 4.3 OAuth (Google / Facebook / Apple)

- [ ] Crear credenciales en cada proveedor.
- [ ] Pegar Client ID / Secret en Supabase.
- [ ] Registrar la URL de callback que muestra Supabase en cada proveedor.

### 4.4 URLs de redirección

En **Authentication → URL Configuration**:

- [ ] Site URL: `https://micarroya.xatrix.co`
- [ ] Redirect URLs (agregar las tres superficies):

```text
https://micarroya.xatrix.co/api/auth/callback
https://admin.micarroya.xatrix.co/api/auth/callback
https://dev.micarroya.xatrix.co/api/auth/callback
```

- [ ] Agregar `http://localhost:4321/api/auth/callback` solo para desarrollo.

---

## 5. Seed del catálogo

Desde `app/`:

```bash
npm run db:seed:dry      # valida sin escribir
npm run db:seed          # inserta sin pisar ediciones existentes
npm run db:seed:upload   # además sube las fotos a Storage
```

- [ ] `db:seed:dry` sin errores.
- [ ] `db:seed` inserta los 17 vehículos publicados.
- [ ] `db:seed:upload` sube fotos y usa URLs públicas.
- [ ] Los 5 vehículos “por confirmar” no se tocaron.

---

## 6. Primer Super Admin

1. Registrar una cuenta desde `https://dev.micarroya.xatrix.co/`.
2. En SQL Editor:

```sql
update public.profiles
set role = 'super_admin'
where email = 'tu-correo@dominio.com';
```

- [ ] Cuenta creada.
- [ ] Rol `super_admin` asignado.
- [ ] Login en la consola dev exige TOTP (`aal2`).

---

## 7. Roles del negocio

Crear el equipo desde el panel admin o por SQL, respetando las reglas:

- [ ] Un solo `owner` (Dueño) y un solo `admin` (socio) — índices únicos parciales.
- [ ] El Dueño puede crear **un** Admin adicional y vendedores ilimitados.
- [ ] `management` y `seller` no ven precio de compra ni comisión.
- [ ] `marketplace_enabled` se activa aparte del rol para Dueño/Desarrollador.

---

## 8. WhatsApp Cloud API (opcional)

```env
WHATSAPP_CLOUD_TOKEN=...
WHATSAPP_PHONE_NUMBER_ID=...
WHATSAPP_NOTIFY_TO=+57...
WHATSAPP_TEMPLATE_NAME=...
WHATSAPP_TEMPLATE_LANG=es_CO
WHATSAPP_API_VERSION=v21.0
```

- [ ] Token y Phone Number ID configurados.
- [ ] Plantilla aprobada con 3 parámetros de cuerpo:
      vehículo, nombre del vendedor, enlace firmado al PDF.
- [ ] Prueba de envío recibida en el número del equipo.

Sin estas variables el flujo funciona igual: el PDF se genera y el vendedor
recibe un enlace `wa.me` con el resumen.

---

## 9. Verificación de seguridad (RLS)

- [ ] `anon` solo puede leer `public_vehicles` y `public_settings`.
- [ ] `anon` no puede leer `vehicle_private`, `seller_submissions` ni `leads`.
- [ ] Un vendedor solo ve sus propias solicitudes.
- [ ] Un vendedor no puede cambiar `status`, `pdf_path`, `whatsapp_sent_at`,
      `reviewed_by`, `reviewed_at` ni `published_vehicle_id`.
- [ ] Management/Seller reciben `NULL` en campos financieros de `staff_vehicles`.
- [ ] `vehicle-images` permite escritura solo a staff y con primer folder = `auth.uid()`.
- [ ] `seller-documents` es privado y cada usuario solo accede a su carpeta.

Prueba sugerida con la clave `anon` (debe fallar):

```sql
select * from public.vehicle_private;
select * from public.seller_submissions;
```

---

## 10. Prueba end-to-end

- [ ] Registro de vendedor en `/vender`.
- [ ] Envío de solicitud con 1–12 fotos y documentos.
- [ ] PDF generado y visible para el equipo.
- [ ] Notificación WhatsApp recibida (o enlace de respaldo).
- [ ] Solicitud visible en el panel admin → pestaña **Solicitudes**.
- [ ] Acciones `under_review`, `approve`, `reject`, `notes`.
- [ ] `publish` crea el vehículo y copia las fotos al bucket público.
- [ ] El vehículo aparece en `/vehiculos` y en su ficha.
- [ ] Auditoría registra cada cambio.
- [ ] Retiro de solicitud solo en `draft`/`submitted`.
- [ ] Límites: 5 solicitudes/24 h y 3 pendientes.

---

## 11. Operación y respaldo

- [ ] Backups automáticos de Supabase activados.
- [ ] Plan de rotación de `SERVICE_ROLE_KEY` y `SESSION_SECRET`.
- [ ] Alertas de uso y errores configuradas.
- [ ] Exportación periódica de `audit_log`.
- [ ] Revisión diaria de solicitudes pendientes asignada a una persona.

---

## Checklist final

- [ ] `npm run check` sin errores.
- [ ] `npm run build` correcto.
- [ ] Variables de producción cargadas en la VPS.
- [ ] Migraciones aplicadas.
- [ ] Seed cargado.
- [ ] Primer Super Admin promovido.
- [ ] OAuth y SMTP probados.
- [ ] Flujo de venta completo probado contra Supabase real.
