/**
 * Datos públicos del negocio. Los valores sensibles o que cambian por entorno
 * se leen de variables PUBLIC_* definidas en `.env`.
 */
const env = import.meta.env;

export const site = {
  name: env.PUBLIC_BUSINESS_BRAND || 'MiCarroYa',
  legalName: env.PUBLIC_BUSINESS_NAME || 'OKAUTOMOTRIZ SAS',
  url: (env.PUBLIC_SITE_URL || 'https://micarroya.xatrix.co').replace(/\/$/, ''),
  adminUrl: (env.PUBLIC_ADMIN_URL || 'https://admin.micarroya.xatrix.co').replace(/\/$/, ''),
  devUrl: (env.PUBLIC_DEV_URL || 'https://dev.micarroya.xatrix.co').replace(/\/$/, ''),
  phone: env.PUBLIC_BUSINESS_PHONE || '+57 302 252 5442',
  phoneHref: `tel:${(env.PUBLIC_BUSINESS_PHONE || '+573022525442').replace(/[^\d+]/g, '')}`,
  catalogPhone: env.PUBLIC_BUSINESS_CATALOG_PHONE || '+57 300 278 9646',
  email: env.PUBLIC_BUSINESS_EMAIL || 'contacto@micarroya.xatrix.co',
  address: env.PUBLIC_BUSINESS_ADDRESS || 'Carrera 46 #76-155, Barranquilla',
  city: 'Barranquilla',
  region: env.PUBLIC_GEO_REGION || 'CO',
  country: env.PUBLIC_GEO_COUNTRY || 'Colombia',
  place: env.PUBLIC_GEO_PLACE || 'Barranquilla',
  whatsapp: '573022525442',
  mapsUrl:
    'https://www.google.com/maps/search/?api=1&query=Carrera+46+%2376-155%2C+Barranquilla%2C+Atl%C3%A1ntico',
} as const;

export const socialProviders = (env.PUBLIC_SOCIAL_PROVIDERS || 'google,facebook')
  .split(',')
  .map((provider) => provider.trim())
  .filter(Boolean);
