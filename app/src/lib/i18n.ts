export const locales = ['es', 'en'] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = 'es';

export function isLocale(value: string | undefined): value is Locale {
  return value === 'es' || value === 'en';
}

/** Detecta el idioma a partir de la ruta. `/en/...` es inglés; el resto, español. */
export function localeFromPath(pathname: string): Locale {
  return pathname === '/en' || pathname.startsWith('/en/') ? 'en' : 'es';
}

export type RouteKey =
  | 'home'
  | 'vehicles'
  | 'sell'
  | 'trade'
  | 'finance'
  | 'insurance'
  | 'services'
  | 'safe'
  | 'contact'
  | 'legal';

const routes: Record<Locale, Record<RouteKey, string>> = {
  es: {
    home: '/',
    vehicles: '/vehiculos',
    sell: '/vender',
    trade: '/cambiar',
    finance: '/financiacion',
    insurance: '/seguros',
    services: '/servicios',
    safe: '/transaccion-segura',
    contact: '/contacto',
    legal: '/legal',
  },
  en: {
    home: '/en',
    vehicles: '/en/vehicles',
    sell: '/en/sell',
    trade: '/en/change',
    finance: '/en/financing',
    insurance: '/en/insurance',
    services: '/en/services',
    safe: '/en/safe-transaction',
    contact: '/en/contact',
    legal: '/en/legal',
  },
};

export function route(locale: Locale, key: RouteKey): string {
  return routes[locale][key];
}

export function vehiclePath(locale: Locale, slug: string): string {
  return `${routes[locale].vehicles}/${slug}`;
}

export function legalPath(locale: Locale, slug: string): string {
  return `${routes[locale].legal}/${slug}`;
}

/** Enlace al mismo contenido en el otro idioma. */
export function alternateLocale(locale: Locale): Locale {
  return locale === 'es' ? 'en' : 'es';
}

export const HTML_LANG: Record<Locale, string> = { es: 'es-CO', en: 'en' };
export const OG_LOCALE: Record<Locale, string> = { es: 'es_CO', en: 'en_US' };

/* ------------------------------------------------------------------ copia  */

type Dictionary = {
  nav: { buy: string; sell: string; trade: string; finance: string; insurance: string; services: string; safe: string };
  topbar: { location: string; note: string };
  cta: {
    viewInventory: string;
    sellMyCar: string;
    whatsapp: string;
    viewDetails: string;
    requestInfo: string;
    seeAll: string;
    send: string;
    backToCatalog: string;
    scheduleVisit: string;
  };
  hero: { eyebrow: string; title: string; copy: string; make: string; budget: string; anyMake: string; search: string };
  tabs: {
    title: string;
    subtitle: string;
    buy: { title: string; copy: string; cta: string };
    sell: { title: string; copy: string; cta: string };
    finance: { title: string; copy: string; cta: string };
    insurance: { title: string; copy: string; cta: string };
    services: { title: string; copy: string; cta: string };
    safe: { title: string; copy: string; cta: string };
  };
  featured: { title: string; subtitle: string; empty: string };
  value: { title: string; items: { title: string; copy: string }[] };
  brands: { title: string };
  faq: { title: string; items: { q: string; a: string }[] };
  catalog: {
    title: string;
    subtitle: string;
    results: (n: number) => string;
    filters: string;
    clear: string;
    sort: string;
    sortRecent: string;
    sortPriceAsc: string;
    sortPriceDesc: string;
    sortKmAsc: string;
    make: string;
    allMakes: string;
    price: string;
    anyPrice: string;
    year: string;
    anyYear: string;
    transmission: string;
    any: string;
    fuel: string;
    apply: string;
    empty: string;
    emptyCopy: string;
    searchPlaceholder: string;
  };
  detail: {
    available: string;
    sold: string;
    priceNote: string;
    specs: string;
    features: string;
    description: string;
    similar: string;
    year: string;
    mileage: string;
    transmission: string;
    fuel: string;
    engine: string;
    body: string;
    color: string;
    doors: string;
    seats: string;
    armoring: string;
    soat: string;
    yes: string;
    no: string;
    level: (n: number) => string;
    quote: string;
    quoteCopy: string;
    visit: string;
    visitCopy: string;
    gallery: string;
    nextImage: string;
    prevImage: string;
  };
  footer: {
    about: string;
    explore: string;
    company: string;
    legal: string;
    contact: string;
    rights: string;
    disclaimer: string;
    legalNote: string;
  };
  cookie: { text: string; accept: string; reject: string; more: string };
  servicePage: {
    formTitle: string;
    formNote: string;
    name: string;
    phone: string;
    email: string;
    city: string;
    message: string;
    vehicle: string;
    amount: string;
  };
  notFound: { title: string; copy: string };
};

const es: Dictionary = {
  nav: {
    buy: 'Comprar',
    sell: 'Vender',
    trade: 'Cambiar',
    finance: 'Financiar',
    insurance: 'Seguros',
    services: 'Servicios',
    safe: 'Transacción segura',
  },
  topbar: {
    location: 'Carrera 46 #76-155 · Barranquilla',
    note: 'Vehículos usados seleccionados · OKAUTOMOTRIZ SAS',
  },
  cta: {
    viewInventory: 'Ver inventario',
    sellMyCar: 'Vender mi carro',
    whatsapp: 'Hablar por WhatsApp',
    viewDetails: 'Ver ficha',
    requestInfo: 'Solicitar información',
    seeAll: 'Ver todos',
    send: 'Enviar solicitud',
    backToCatalog: 'Volver al catálogo',
    scheduleVisit: 'Agendar visita',
  },
  hero: {
    eyebrow: 'OKAUTOMOTRIZ SAS · BARRANQUILLA',
    title: 'Tu próximo carro, sin vueltas.',
    copy: 'Inventario real disponible hoy, precios a la vista y acompañamiento directo de nuestro equipo. Explora, compara y decide con información clara.',
    make: 'Marca',
    budget: 'Presupuesto',
    anyMake: 'Todas las marcas',
    search: 'Buscar vehículos',
  },
  tabs: {
    title: 'Todo el proceso, en un solo lugar',
    subtitle: 'Compra, vende, financia y protege tu vehículo con el equipo de OKAUTOMOTRIZ.',
    buy: {
      title: 'Comprar',
      copy: 'Explora el inventario disponible con ficha técnica, fotos reales y precio publicado.',
      cta: 'Ver vehículos disponibles',
    },
    sell: {
      title: 'Vender',
      copy: 'Cuéntanos qué carro tienes. Revisamos la información y te contactamos para concretar la venta.',
      cta: 'Publicar mi vehículo',
    },
    finance: {
      title: 'Financiar',
      copy: 'Envía tu solicitud de estudio de crédito y nuestro equipo te orienta con las opciones disponibles.',
      cta: 'Solicitar estudio',
    },
    insurance: {
      title: 'Seguros',
      copy: 'Cotiza el seguro de tu vehículo con aliados especializados. Te acompañamos en la solicitud.',
      cta: 'Cotizar seguro',
    },
    services: {
      title: 'Servicios',
      copy: 'Traspasos, trámites y asesoría posventa para que tu carro quede listo y en regla.',
      cta: 'Conocer servicios',
    },
    safe: {
      title: 'Transacción segura',
      copy: 'Compra y venta con documentos verificados, acuerdos por escrito y acompañamiento en el traspaso.',
      cta: 'Cómo funciona',
    },
  },
  featured: {
    title: 'Disponibles ahora',
    subtitle: 'Unidades reales en Barranquilla. Precios publicados y fichas actualizadas.',
    empty: 'Estamos actualizando el inventario. Escríbenos por WhatsApp para conocer las unidades disponibles.',
  },
  value: {
    title: 'Por qué comprar con OKAUTOMOTRIZ',
    items: [
      {
        title: 'Inventario verificable',
        copy: 'Cada vehículo tiene fotos propias, ficha técnica y kilometraje publicado. Puedes revisarlo antes de decidir.',
      },
      {
        title: 'Precio a la vista',
        copy: 'Publicamos el precio de venta de cada unidad. Sin “precio a consultar” ni sorpresas de último momento.',
      },
      {
        title: 'Traspaso acompañado',
        copy: 'Te guiamos en la documentación y el trámite para que el vehículo quede a tu nombre.',
      },
      {
        title: 'Recibimos tu usado',
        copy: 'Si tienes un vehículo, cuéntanos y evaluamos si puede formar parte del negocio.',
      },
    ],
  },
  brands: { title: 'Marcas en inventario' },
  faq: {
    title: 'Preguntas frecuentes',
    items: [
      {
        q: '¿Puedo ver el vehículo antes de decidir?',
        a: 'Sí. Agenda una visita por WhatsApp y revisa la unidad, sus documentos y su estado directamente en nuestro punto de Barranquilla.',
      },
      {
        q: '¿Aceptan mi carro como parte de pago?',
        a: 'Evaluamos vehículos usados. Envíanos los datos y fotos de tu carro y te confirmamos si aplica para el negocio.',
      },
      {
        q: '¿Gestionan crédito?',
        a: 'Sí, recibimos solicitudes y las gestionamos con entidades financieras. La aprobación depende del estudio de cada entidad.',
      },
      {
        q: '¿El precio incluye traspaso?',
        a: 'El valor del traspaso y los trámites se confirman por escrito antes de la compra, según el vehículo y la ciudad de matrícula.',
      },
      {
        q: '¿Dónde están ubicados?',
        a: 'En Carrera 46 #76-155, Barranquilla, Atlántico. Coordinamos la visita por WhatsApp para atenderte con tiempo.',
      },
    ],
  },
  catalog: {
    title: 'Vehículos disponibles',
    subtitle: 'Inventario usado seleccionado en Barranquilla. Filtra por marca, precio, año o caja.',
    results: (n) => (n === 1 ? '1 vehículo' : `${n} vehículos`),
    filters: 'Filtrar inventario',
    clear: 'Limpiar filtros',
    sort: 'Ordenar por',
    sortRecent: 'Más recientes',
    sortPriceAsc: 'Menor precio',
    sortPriceDesc: 'Mayor precio',
    sortKmAsc: 'Menor kilometraje',
    make: 'Marca',
    allMakes: 'Todas',
    price: 'Precio máximo',
    anyPrice: 'Cualquiera',
    year: 'Año desde',
    anyYear: 'Cualquiera',
    transmission: 'Caja',
    any: 'Cualquiera',
    fuel: 'Combustible',
    apply: 'Aplicar filtros',
    empty: 'No encontramos vehículos con esos filtros',
    emptyCopy: 'Prueba con menos filtros o escríbenos por WhatsApp para revisar alternativas.',
    searchPlaceholder: 'Buscar por marca, modelo o versión',
  },
  detail: {
    available: 'Disponible',
    sold: 'Vendido',
    priceNote: 'Precio de venta publicado. Sujeto a verificación y disponibilidad.',
    specs: 'Ficha técnica',
    features: 'Equipamiento',
    description: 'Sobre este vehículo',
    similar: 'Vehículos similares',
    year: 'Año',
    mileage: 'Kilometraje',
    transmission: 'Caja',
    fuel: 'Combustible',
    engine: 'Motor',
    body: 'Carrocería',
    color: 'Color',
    doors: 'Puertas',
    seats: 'Puestos',
    armoring: 'Blindaje',
    soat: 'SOAT',
    yes: 'Sí',
    no: 'No',
    level: (n) => `Nivel ${n}`,
    quote: 'Cotiza este vehículo',
    quoteCopy: 'Escríbenos y recibe la ficha completa, el estado del traspaso y la disponibilidad para visitarlo.',
    visit: 'Visítanos',
    visitCopy: 'Carrera 46 #76-155, Barranquilla. Coordinamos la cita por WhatsApp.',
    gallery: 'Galería del vehículo',
    nextImage: 'Imagen siguiente',
    prevImage: 'Imagen anterior',
  },
  footer: {
    about:
      'Marketplace de vehículos usados de OKAUTOMOTRIZ SAS. Inventario real, precios publicados y atención directa en Barranquilla.',
    explore: 'Explorar',
    company: 'Servicios',
    legal: 'Legal',
    contact: 'Contacto',
    rights: 'Todos los derechos reservados.',
    disclaimer:
      'Las imágenes y datos corresponden a las unidades publicadas y pueden variar. Confirma disponibilidad y condiciones antes de comprar.',
    legalNote: 'Textos legales en revisión por asesoría jurídica colombiana.',
  },
  cookie: {
    text: 'Usamos cookies necesarias para que el sitio funcione y, con tu permiso, cookies de medición para entender qué contenido es útil.',
    accept: 'Aceptar todas',
    reject: 'Solo necesarias',
    more: 'Política de cookies',
  },
  servicePage: {
    formTitle: 'Cuéntanos qué necesitas',
    formNote: 'Déjanos tus datos y te contactamos por WhatsApp o correo. No compartimos tu información con terceros ajenos a la solicitud.',
    name: 'Nombre completo',
    phone: 'Teléfono / WhatsApp',
    email: 'Correo electrónico',
    city: 'Ciudad',
    message: 'Cuéntanos más',
    vehicle: 'Vehículo de interés',
    amount: 'Valor aproximado',
  },
  notFound: { title: 'Página no encontrada', copy: 'La dirección que buscas no existe o cambió. Puedes volver al inventario.' },
};

const en: Dictionary = {
  nav: { buy: 'Buy', sell: 'Sell', trade: 'Trade in', finance: 'Finance', insurance: 'Insurance', services: 'Services', safe: 'Safe transaction' },
  topbar: {
    location: 'Carrera 46 #76-155 · Barranquilla',
    note: 'Selected used vehicles · OKAUTOMOTRIZ SAS',
  },
  cta: {
    viewInventory: 'View inventory',
    sellMyCar: 'Sell my car',
    whatsapp: 'Chat on WhatsApp',
    viewDetails: 'View details',
    requestInfo: 'Request information',
    seeAll: 'See all',
    send: 'Send request',
    backToCatalog: 'Back to inventory',
    scheduleVisit: 'Schedule a visit',
  },
  hero: {
    eyebrow: 'OKAUTOMOTRIZ SAS · BARRANQUILLA',
    title: 'Your next car. Straightforward.',
    copy: 'Real inventory available today, published prices and direct support from our team. Explore, compare and decide with clear information.',
    make: 'Make',
    budget: 'Budget',
    anyMake: 'All makes',
    search: 'Search vehicles',
  },
  tabs: {
    title: 'The whole process, in one place',
    subtitle: 'Buy, sell, finance and protect your vehicle with the OKAUTOMOTRIZ team.',
    buy: {
      title: 'Buy',
      copy: 'Browse available inventory with full specs, real photos and published prices.',
      cta: 'View available vehicles',
    },
    sell: {
      title: 'Sell',
      copy: 'Tell us about your car. We review the information and contact you to complete the sale.',
      cta: 'List my vehicle',
    },
    finance: {
      title: 'Finance',
      copy: 'Send your credit application and our team will guide you through the available options.',
      cta: 'Request a credit review',
    },
    insurance: {
      title: 'Insurance',
      copy: 'Quote insurance for your vehicle with specialized partners. We support your application.',
      cta: 'Get a quote',
    },
    services: {
      title: 'Services',
      copy: 'Title transfers, paperwork and after-sales support so your car is ready and compliant.',
      cta: 'Explore services',
    },
    safe: {
      title: 'Safe transaction',
      copy: 'Buy and sell with verified documents, written agreements and support through the transfer.',
      cta: 'How it works',
    },
  },
  featured: {
    title: 'Available now',
    subtitle: 'Real units in Barranquilla. Published prices and up-to-date listings.',
    empty: 'We are updating the inventory. Message us on WhatsApp to learn which units are available.',
  },
  value: {
    title: 'Why buy with OKAUTOMOTRIZ',
    items: [
      {
        title: 'Verifiable inventory',
        copy: 'Every vehicle has its own photos, specifications and published mileage. You can inspect it before deciding.',
      },
      {
        title: 'Prices in plain sight',
        copy: 'We publish the sale price of each unit. No “price on request” and no last-minute surprises.',
      },
      {
        title: 'Guided title transfer',
        copy: 'We guide you through the paperwork and transfer so the vehicle is registered in your name.',
      },
      {
        title: 'We take trade-ins',
        copy: 'If you own a vehicle, tell us about it and we will assess whether it can be part of the deal.',
      },
    ],
  },
  brands: { title: 'Makes in stock' },
  faq: {
    title: 'Frequently asked questions',
    items: [
      {
        q: 'Can I see the vehicle before deciding?',
        a: 'Yes. Schedule a visit on WhatsApp and inspect the unit, its documents and its condition at our location in Barranquilla.',
      },
      {
        q: 'Do you accept my car as a trade-in?',
        a: 'We assess used vehicles. Send us your car’s details and photos and we will confirm whether it fits the deal.',
      },
      {
        q: 'Do you arrange financing?',
        a: 'Yes, we receive applications and process them with financial institutions. Approval depends on each lender’s review.',
      },
      {
        q: 'Does the price include the title transfer?',
        a: 'Transfer and paperwork costs are confirmed in writing before the purchase, depending on the vehicle and registration city.',
      },
      {
        q: 'Where are you located?',
        a: 'Carrera 46 #76-155, Barranquilla, Atlántico. We coordinate visits on WhatsApp so we can assist you properly.',
      },
    ],
  },
  catalog: {
    title: 'Available vehicles',
    subtitle: 'Selected used inventory in Barranquilla. Filter by make, price, year or transmission.',
    results: (n) => (n === 1 ? '1 vehicle' : `${n} vehicles`),
    filters: 'Filter inventory',
    clear: 'Clear filters',
    sort: 'Sort by',
    sortRecent: 'Most recent',
    sortPriceAsc: 'Lowest price',
    sortPriceDesc: 'Highest price',
    sortKmAsc: 'Lowest mileage',
    make: 'Make',
    allMakes: 'All',
    price: 'Maximum price',
    anyPrice: 'Any',
    year: 'Year from',
    anyYear: 'Any',
    transmission: 'Transmission',
    any: 'Any',
    fuel: 'Fuel',
    apply: 'Apply filters',
    empty: 'No vehicles match those filters',
    emptyCopy: 'Try fewer filters or message us on WhatsApp to review alternatives.',
    searchPlaceholder: 'Search by make, model or trim',
  },
  detail: {
    available: 'Available',
    sold: 'Sold',
    priceNote: 'Published sale price. Subject to verification and availability.',
    specs: 'Specifications',
    features: 'Features',
    description: 'About this vehicle',
    similar: 'Similar vehicles',
    year: 'Year',
    mileage: 'Mileage',
    transmission: 'Transmission',
    fuel: 'Fuel',
    engine: 'Engine',
    body: 'Body style',
    color: 'Color',
    doors: 'Doors',
    seats: 'Seats',
    armoring: 'Armoring',
    soat: 'SOAT',
    yes: 'Yes',
    no: 'No',
    level: (n) => `Level ${n}`,
    quote: 'Ask about this vehicle',
    quoteCopy: 'Message us to receive the full listing, transfer status and availability for a visit.',
    visit: 'Visit us',
    visitCopy: 'Carrera 46 #76-155, Barranquilla. We schedule visits on WhatsApp.',
    gallery: 'Vehicle gallery',
    nextImage: 'Next image',
    prevImage: 'Previous image',
  },
  footer: {
    about:
      'Used-vehicle marketplace by OKAUTOMOTRIZ SAS. Real inventory, published prices and direct support in Barranquilla.',
    explore: 'Explore',
    company: 'Services',
    legal: 'Legal',
    contact: 'Contact',
    rights: 'All rights reserved.',
    disclaimer:
      'Images and data correspond to the published units and may change. Confirm availability and conditions before buying.',
    legalNote: 'Legal texts pending review by Colombian counsel.',
  },
  cookie: {
    text: 'We use necessary cookies to run this site and, with your permission, measurement cookies to understand which content is useful.',
    accept: 'Accept all',
    reject: 'Necessary only',
    more: 'Cookie policy',
  },
  servicePage: {
    formTitle: 'Tell us what you need',
    formNote: 'Leave your details and we will contact you by WhatsApp or email. We do not share your information with parties unrelated to your request.',
    name: 'Full name',
    phone: 'Phone / WhatsApp',
    email: 'Email address',
    city: 'City',
    message: 'Tell us more',
    vehicle: 'Vehicle of interest',
    amount: 'Approximate value',
  },
  notFound: { title: 'Page not found', copy: 'The address you are looking for does not exist or has changed. You can return to the inventory.' },
};

const dictionaries: Record<Locale, Dictionary> = { es, en };

export function t(locale: Locale): Dictionary {
  return dictionaries[locale];
}

/** Prefijo de ruta para el idioma actual. */
export function localePrefix(locale: Locale): string {
  return locale === 'es' ? '' : '/en';
}

/** Convierte una ruta en su equivalente dentro del idioma indicado. */
export function localizePath(locale: Locale, pathname: string): string {
  const isEnglish = pathname === '/en' || pathname.startsWith('/en/');
  const bare = isEnglish ? pathname.slice(3) || '/' : pathname;
  if (locale === 'es') return bare;
  return bare === '/' ? '/en' : `/en${bare}`;
}
