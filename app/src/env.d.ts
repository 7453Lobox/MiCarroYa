/// <reference path="../.astro/types.d.ts" />
/// <reference types="astro/client" />

interface ImportMetaEnv {
  readonly PUBLIC_SUPABASE_URL?: string;
  readonly PUBLIC_SUPABASE_ANON_KEY?: string;
  readonly PUBLIC_SUPABASE_BUCKET?: string;
  readonly PUBLIC_SITE_URL?: string;
  readonly PUBLIC_ADMIN_URL?: string;
  readonly PUBLIC_DEV_URL?: string;
  readonly PUBLIC_GEO_REGION?: string;
  readonly PUBLIC_GEO_COUNTRY?: string;
  readonly PUBLIC_GEO_PLACE?: string;
  readonly PUBLIC_BUSINESS_NAME?: string;
  readonly PUBLIC_BUSINESS_BRAND?: string;
  readonly PUBLIC_BUSINESS_PHONE?: string;
  readonly PUBLIC_BUSINESS_CATALOG_PHONE?: string;
  readonly PUBLIC_BUSINESS_EMAIL?: string;
  readonly PUBLIC_BUSINESS_ADDRESS?: string;
  readonly PUBLIC_SOCIAL_PROVIDERS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare namespace App {
  interface Locals {
    /** Superficie resuelta por el middleware a partir del Host. */
    surface: import('./lib/surface').Surface;
  }
}

declare namespace NodeJS {
  interface ProcessEnv {
    readonly SESSION_SECRET?: string;
    readonly SUPABASE_SERVICE_ROLE_KEY?: string;
    readonly API_KEY_PEPPER?: string;
    readonly APP_ORIGIN?: string;
    readonly ADMIN_ORIGIN?: string;
    readonly DEV_ORIGIN?: string;
  }
}
