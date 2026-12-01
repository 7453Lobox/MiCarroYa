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

1. Run `supabase/schema.sql` in the Supabase SQL editor.
2. Enable Email auth and, optionally, Google auth in Authentication → Providers.
3. Set `APP_ORIGIN` to the deployed URL and add it to Supabase URL configuration.
4. Promote the first account: `update public.profiles set role = 'super_admin' where email = 'you@example.com';`

All secrets (`SESSION_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `APP_ORIGIN`) stay in environment variables. Only `PUBLIC_*` values are sent to the browser.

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
