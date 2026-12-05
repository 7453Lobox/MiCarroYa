# Arquitectura MiCarroYa

Estado: **decidido** · Última actualización: 2026-12-01

## 1. Tres superficies independientes

| # | Superficie | Dominio | Usuarios | Sesión |
|---|---|---|---|---|
| 1 | Marketplace público | `micarroya.xatrix.co` | Cualquier visitante (catálogo sin cuenta) + compradores y vendedores registrados | Cookie `mcy_session` |
| 2 | Panel del negocio | `admin.micarroya.xatrix.co` | Dueño, Admin (socio), Administración y Vendedores internos | Cookie `mcy_admin` |
| 3 | Consola del desarrollador | `dev.micarroya.xatrix.co` | Super Admin (desarrollador) | Cookie `mcy_dev` + MFA |

Reglas:

- El catálogo público se indexa. Los dos paneles llevan `noindex`, `no-store` y `X-Robots-Tag`.
- Las cookies son distintas por dominio; una sesión del marketplace no autentica en el panel.
- Cada cookie firmada lleva la superficie en el payload y se rechaza en las otras superficies.
- La consola del desarrollador exige TOTP (`aal2`) además de la contraseña.
- Un visitante **no** necesita cuenta para ver vehículos, precios ni fichas.
- La cuenta de marketplace sirve para consultar, guardar favoritos, publicar un vehículo propio y seguir su estado.

## 2. Roles

Dos ejes ortogonales:

1. **Acceso al negocio** (`profiles.role`): determina qué panel se abre.
2. **Participación en el marketplace** (`profiles.marketplace_enabled`): permite comprar y vender como particular.

| Rol | Panel | Alcance | Cantidad |
|---|---|---|---|
| `super_admin` | Dev | Todo + infraestructura, claves, backups, despliegues | 1+ (dev) |
| `owner` | Negocio | Todo el negocio, contenido, equipo, comisiones | 1 (Dueño) |
| `admin` | Negocio | Igual que Dueño, sin crear otros Admin | Máx. 1 (socio) |
| `management` | Negocio | Vehículos, solicitudes, leads. Sin comisiones ni contenido | Ilimitados |
| `seller` | Negocio | Solo sus vehículos asignados | Ilimitados |
| `customer` | Marketplace | Compra y publica su propio vehículo (con aprobación) | Ilimitados |

- **Dueño y Desarrollador también pueden comprar y vender** como particulares: su `marketplace_enabled = true` y sus publicaciones se tratan como las de un `customer`.
- El límite de **un solo `admin`** se refuerza con un índice único parcial en PostgreSQL, no solo en la UI.
- Solo el `super_admin` puede crear otro `super_admin`, tocar infraestructura o rotar claves.

## 3. Modelo de acceso a datos (RLS)

| Dato | Visitante | Customer | Seller interno | Management | Admin/Owner | Super Admin |
|---|---|---|---|---|---|---|
| Vehículos publicados | Lee | Lee | Lee | Lee | Lee y edita | Todo |
| Vehículos ocultos/borrador | — | — | Solo los suyos | Todos | Todos | Todos |
| Precio de compra y comisión | — | — | — | — | Sí | Sí |
| Solicitudes de venta | — | Solo las suyas | Las asignadas | Todas | Todas | Todas |
| Documentos e imágenes privadas | — | Solo los suyos | Asignados | Todos | Todos | Todos |
| Leads y consultas | — | Solo las suyas | Asignados | Todos | Todos | Todos |
| Contenido, legal y SEO | Lee publicado | Lee | Lee | — | Edita | Edita |
| Auditoría | — | — | — | Lee | Lee | Lee y exporta |
| Claves API, backups, integraciones | — | — | — | — | — | Sí |

Principios:

- RLS activo desde la primera migración.
- `is_super_admin()`, `is_business_staff()` y `can_set_commissions()` son funciones separadas; hoy el borrador las mezcla.
- El acceso del Super Admin a datos personales queda registrado en auditoría.
- Ningún documento privado vive en un bucket público. Las fotos publicadas usan un bucket público; las de solicitudes, uno privado con URLs firmadas.

## 4. Separación técnica

Un solo código Astro, tres puntos de entrada resueltos por host:

```
Host = micarroya.xatrix.co        -> rutas públicas (ES/EN)
Host = admin.micarroya.xatrix.co  -> /admin (redirige desde /)
Host = dev.micarroya.xatrix.co    -> /admin (redirige desde /)
```

Implementación:

- `middleware.ts` resuelve la superficie por `Host` y aplica guardias distintas.
- En el dominio público, `/admin` y `/api/admin/*` redirigen 308 al dominio administrativo.
- Las superficies admin/dev responden con `noindex`, `no-store` y `Vary: Host`.
- Los endpoints `/api/public/*`, `/api/admin/*` y `/api/dev/*` no comparten autenticación.
- El despliegue usa un servicio systemd y Nginx con tres `server_name` apuntando al mismo puerto.

## 5. Inventario

Fuente de verdad actual: `okautomotriz.com` (17 publicados).
Histórico: catálogo local (14) y galerías (16 carpetas, 198 fotos).

Generado por `scripts/build-inventory.mjs`:

- `data/inventory.master.csv` — 22 filas (17 publicados + 5 por confirmar).
- `data/inventory.master.json` — misma data tipada.
- `data/inventory.report.md` — conflictos y pendientes.

Pendientes de negocio: placa real, precio de compra, comisión, vendedor, color, puertas, carrocería y autorización de uso de fotos.

## 6. Decisiones cerradas

- Español por defecto; inglés en `/en/...`.
- Supabase Auth como proveedor de identidad; cookies firmadas propias y aisladas por superficie (`mcy_session`, `mcy_admin`, `mcy_dev`), con MFA TOTP en la consola del desarrollador.
- Financiación y seguros son captación de solicitudes, no aprobación ni emisión.
- WhatsApp: API oficial de Cloud API. Si no está disponible, PDF por correo + enlace de WhatsApp.
- Nada de cifras o testimonios inventados.
- Los textos legales son borradores profesionales y requieren revisión de abogado colombiano.

## 7. Frontend público (Fase 1)

Rutas bilingües, español por defecto:

| Español | Inglés |
| --- | --- |
| `/` | `/en` |
| `/vehiculos` | `/en/vehicles` |
| `/vehiculos/[slug]` | `/en/vehicles/[slug]` |
| `/vender` | `/en/sell` |
| `/financiacion` | `/en/financing` |
| `/seguros` | `/en/insurance` |
| `/servicios` | `/en/services` |
| `/transaccion-segura` | `/en/safe-transaction` |
| `/contacto` | `/en/contact` |
| `/legal` y `/legal/[slug]` | `/en/legal` y `/en/legal/[slug]` |

- Catálogo y fichas se generan desde `data/inventory.master.json` + `data/media.json`.
- Cada página emite `hreflang`, canonical, Open Graph, JSON-LD (`AutoDealer`, `Car`) y `sitemap.xml` con alternativas de idioma.
- Los formularios abren WhatsApp y envían el lead a `/api/public/leads`; sin Supabase configurado responden 202 y no persisten.
- Las animaciones de scroll se desactivan con `prefers-reduced-motion`, en impresión y cuando el navegador no repinta.
- La barra de desarrollo de Astro está deshabilitada para no romper la CSP con scripts inline.

## 8. Flujo del vendedor (Fase 2.3)

Rutas: `/vender` y `/en/sell`. La autenticación vive en la misma página
(pestañas Ingresar / Crear cuenta + proveedores sociales), no en una pantalla
aparte.

1. **Vehículo**: marca, modelo, versión, año, kilometraje, transmisión,
   combustible, cilindraje, carrocería, color, puertas, placa, SOAT,
   gravámenes, precio esperado y descripción.
2. **Fotos y documentos**: 1–12 fotos (JPG/PNG/WebP, 8 MB) y hasta 3
   documentos opcionales (SOAT, tarjeta, cédula, revisión). Todo va al bucket
   privado `seller-documents` bajo `{auth.uid()}/{submission_id}/...`.
3. **Contacto**: nombre, correo, teléfono, ciudad y autorización de datos.
4. **Revisión**: resumen antes de enviar.

Reglas:

- La solicitud se crea en `submitted`; nunca se publica sola.
- Máximo 5 solicitudes por 24 h y 3 pendientes por vendedor.
- El PDF resumen se genera con `pdf-lib`; si `WHATSAPP_CLOUD_TOKEN` y
  `WHATSAPP_PHONE_NUMBER_ID` están configurados, se notifica al equipo con un
  enlace firmado. Si no, el vendedor recibe un enlace `wa.me` con el resumen.
- El vendedor puede retirar solo solicitudes `draft` o `submitted`.

Panel del negocio:

- Pestaña **Solicitudes** con filtros (pendientes, todas, publicadas,
  rechazadas), miniaturas, documentos, PDF y estado.
- Acciones: `under_review`, `approve`, `reject` (con motivo), `notes` y
  `publish`.
- Publicar copia las fotos al bucket público, crea `vehicles` y
  `vehicle_images`, escribe `vehicle_private` solo si el rol puede fijar
  comisiones y deja la solicitud en `published`.
- `pdf_path`, `whatsapp_sent_at`, `reviewed_by`, `reviewed_at` y
  `published_vehicle_id` quedan reservados al equipo; sin service role el PDF
  se devuelve por URL firmada pero no se persiste la ruta.

Endpoints:

| Ruta | Métodos | Superficie |
| --- | --- | --- |
| `/api/seller/submissions` | GET, POST, PATCH | Pública |
| `/api/admin/submissions` | GET, POST | Panel del negocio |
