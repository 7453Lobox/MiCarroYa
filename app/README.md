# MiCarroYa

Astro server application for a vehicle marketplace with a server-backed admin panel.

## Run

```bash
npm install
cp .env.example .env   # fill in Supabase values and secrets
npm run dev
npm run check
npm run build
```

The Node adapter produces `dist/server/entry.mjs`. Set `PORT` to change the listen port.

## Supabase setup

1. Apply the migrations in `supabase/migrations/` in order (see `supabase/README.md`).
2. Enable Email auth and, optionally, Google/Facebook/Apple in Authentication → Providers.
3. Set `APP_ORIGIN` and `PUBLIC_SITE_URL`/`PUBLIC_ADMIN_URL`/`PUBLIC_DEV_URL`; add all three callback URLs to the Supabase redirect allow-list:
   `https://TU-SITIO/api/auth/callback`, `https://admin.TU-SITIO/api/auth/callback`, `https://dev.TU-SITIO/api/auth/callback`.
4. Seed the catalog with `npm run db:seed`.
5. Promote the first account: `update public.profiles set role = 'super_admin' where email = 'you@example.com';`

All secrets (`SESSION_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `APP_ORIGIN`) stay in environment variables. Only `PUBLIC_*` values are sent to the browser.

## Sessions by surface

| Surface | Host | Cookie | Access |
| --- | --- | --- | --- |
| Marketplace | `micarroya.xatrix.co` | `mcy_session` | Any role (customers and staff as participants) |
| Business panel | `admin.micarroya.xatrix.co` | `mcy_admin` | `super_admin`, `owner`, `admin`, `management`, `seller` |
| Developer console | `dev.micarroya.xatrix.co` | `mcy_dev` | `super_admin` + TOTP (`aal2`) |

Cookies are signed with `SESSION_SECRET`, `HttpOnly`, `SameSite=Lax`, and bound to the surface in the payload. A valid marketplace cookie is rejected by the panels and vice versa. The developer console exposes TOTP enrollment/verification at `/api/auth/mfa`; sessions stay at `aal1` until the code is verified.

## Roles

| Role | Vehicles / prices | Commissions | Team | Audit |
| --- | --- | --- | --- | --- |
| Super Admin | Yes | Yes | Yes | Yes |
| Admin | Yes | Yes | Limited | Yes |
| Propietario | Yes | Yes | Limited | Yes |
| Admistración | Yes | No | No | Yes |
| Vendedor | Own only | No | No | No |

Sellers can only edit their own vehicles. Role changes and password changes increment `profiles.session_version`, invalidating existing signed sessions.

## Security controls (CIA)

- **Confidentiality:** HttpOnly/SameSite signed cookies, RBAC/ABAC checks on every server endpoint, `noindex`/`no-store` headers on private routes, robots exclusions, CSP and referrer restrictions.
- **Integrity:** Server-side input validation, parameterized Supabase SDK access, commission guards in PostgreSQL triggers, and an append-only audit log of who changed what.
- **Availability:** Per-IP/per-route rate limiting, request origin checks, bounded result sets, image size/type limits, and polling that falls back to server-rendered listings when the API is unavailable.

Authentication includes password login, one-time password-reset email links, strong-password validation, and optional Google/social OAuth. SEO/GEO/AEO support includes canonical URLs, OpenGraph/geo metadata, `Vehicle`/`ItemList`/`FAQPage` JSON-LD, `robots.txt`, and `sitemap.xml`.
