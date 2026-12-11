import type { Locale } from '../lib/i18n';

export type LeadType = 'seller' | 'finance' | 'insurance' | 'service' | 'safe' | 'contact';

export type ServiceContent = {
  eyebrow: string;
  title: string;
  metaDescription: string;
  intro: string[];
  bullets: { title: string; copy: string }[];
  formTitle: string;
  formIntro: string;
  formType: LeadType;
  extraField: 'vehicle' | 'amount' | null;
  whatsappIntro: string;
};

const es: Record<string, ServiceContent> = {
  sell: {
    eyebrow: 'Vender',
    title: 'Vende tu carro con OKAUTOMOTRIZ',
    metaDescription:
      'Vende tu vehículo usado en Barranquilla. Cuéntanos los datos de tu carro y el equipo de OKAUTOMOTRIZ revisa la información para contactarte.',
    intro: [
      'Recibimos vehículos usados y evaluamos cada caso según su estado, kilometraje, documentación y demanda en el mercado.',
      'Cuéntanos qué carro tienes y deja tus datos. Revisamos la información y te contactamos para acordar el siguiente paso, sin compromiso.',
    ],
    bullets: [
      { title: 'Cuéntanos tu vehículo', copy: 'Marca, modelo, año, kilometraje y estado general. Si tienes fotos, las compartimos por WhatsApp.' },
      { title: 'Revisión comercial', copy: 'Analizamos la información y el mercado para definir si el vehículo aplica para compra o parte de pago.' },
      { title: 'Acuerdo y traspaso', copy: 'Si hay interés, acordamos las condiciones por escrito y acompañamos la documentación y el traspaso.' },
    ],
    formTitle: 'Datos de tu vehículo',
    formIntro: 'Completa los datos y te contactamos. También puedes enviarnos las fotos directamente por WhatsApp.',
    formType: 'seller',
    extraField: 'vehicle',
    whatsappIntro: 'Hola, quiero vender mi vehículo a MiCarroYa.',
  },
  trade: {
    eyebrow: 'Cambiar',
    title: 'Cambia tu carro y paga la diferencia',
    metaDescription:
      'Entrega tu carro usado como parte de pago para tu próximo vehículo en Barranquilla. Cuéntanos los datos de tu carro y revisamos la opción con OKAUTOMOTRIZ.',
    intro: [
      'Si tu carro actual ya no se ajusta a lo que necesitas, puedes entregarlo como parte de pago de un vehículo del inventario. Revisamos el estado, el kilometraje, la documentación y el valor comercial de tu usado.',
      'Cuéntanos qué tienes y qué buscas. Te contactamos para revisar la información y, si el vehículo aplica, acordamos las condiciones del cambio por escrito antes de avanzar.',
    ],
    bullets: [
      { title: 'Cuéntanos tu carro actual', copy: 'Marca, modelo, año, kilometraje y estado general. Si tienes fotos, podemos recibirlas por WhatsApp.' },
      { title: 'Valoración comercial', copy: 'Revisamos la información y el mercado para definir el valor de tu usado como parte de pago.' },
      { title: 'Cambio claro y documentado', copy: 'Si hay acuerdo, dejamos por escrito el valor del usado, la diferencia a pagar y los pasos del traspaso.' },
    ],
    formTitle: 'Datos de tu carro para el cambio',
    formIntro: 'Completa los datos de tu vehículo actual y el vehículo que te interesa. Te contactamos para revisar el caso.',
    formType: 'seller',
    extraField: 'vehicle',
    whatsappIntro: 'Hola, quiero cambiar mi carro y entregarlo como parte de pago.',
  },
  finance: {
    eyebrow: 'Financiar',
    title: 'Financiación para tu próximo carro',
    metaDescription:
      'Solicita el estudio de crédito para tu vehículo en Barranquilla. OKAUTOMOTRIZ recibe tu solicitud y la gestiona con entidades financieras.',
    intro: [
      'Recibimos solicitudes de financiación y las gestionamos con entidades financieras aliadas. La aprobación, el plazo y la tasa dependen del estudio de cada entidad.',
      'Envíanos tus datos y el vehículo de interés. Te orientamos sobre los documentos requeridos y las opciones disponibles antes de que firmes cualquier compromiso.',
    ],
    bullets: [
      { title: 'Solicitud sin compromiso', copy: 'Enviar tus datos no te obliga a comprar ni a aceptar una oferta de crédito.' },
      { title: 'Opciones de entidades', copy: 'Trabajamos con entidades financieras; comparamos alternativas según tu perfil.' },
      { title: 'Condiciones claras', copy: 'Te explicamos cuota, plazo, tasa y costos antes de cualquier firma.' },
    ],
    formTitle: 'Solicitud de estudio de crédito',
    formIntro: 'Déjanos tus datos y el vehículo que te interesa. Te contactamos para continuar el proceso.',
    formType: 'finance',
    extraField: 'amount',
    whatsappIntro: 'Hola, quiero solicitar un estudio de crédito para un vehículo.',
  },
  insurance: {
    eyebrow: 'Seguros',
    title: 'Cotiza el seguro de tu vehículo',
    metaDescription:
      'Solicita la cotización del seguro para tu vehículo en Barranquilla. OKAUTOMOTRIZ recibe tu solicitud y te conecta con aliados especializados.',
    intro: [
      'Te ayudamos a solicitar una cotización de seguro con aliados especializados. No somos una aseguradora y no emitimos pólizas directamente.',
      'Cuéntanos qué vehículo quieres asegurar y qué coberturas te interesan. La solicitud se comparte con el aliado para que te presente las opciones disponibles.',
    ],
    bullets: [
      { title: 'Solicitud guiada', copy: 'Reunimos los datos básicos del vehículo y del conductor para pedir la cotización.' },
      { title: 'Comparación de opciones', copy: 'El aliado te presenta coberturas, deducibles y primas para que compares.' },
      { title: 'Decisión informada', copy: 'Contratar el seguro es tu decisión. Te acompañamos en la lectura de la propuesta.' },
    ],
    formTitle: 'Solicitud de cotización de seguro',
    formIntro: 'Completa los datos y te conectamos con el aliado para la cotización.',
    formType: 'insurance',
    extraField: 'vehicle',
    whatsappIntro: 'Hola, quiero cotizar el seguro de mi vehículo.',
  },
  services: {
    eyebrow: 'Servicios',
    title: 'Trámites y acompañamiento',
    metaDescription:
      'Traspasos, documentación y acompañamiento posventa para tu vehículo usado en Barranquilla. Solicita orientación con OKAUTOMOTRIZ.',
    intro: [
      'Comprar un usado implica trámites. Te orientamos en la documentación y en el traspaso para que el vehículo quede en regla y a tu nombre.',
      'Si necesitas acompañamiento después de la entrega, cuéntanos tu caso y revisamos cómo ayudarte.',
    ],
    bullets: [
      { title: 'Traspaso de propiedad', copy: 'Revisamos los documentos necesarios y coordinamos el trámite con las partes.' },
      { title: 'Revisión documental', copy: 'Verificamos que la información del vehículo coincida con los documentos entregados.' },
      { title: 'Acompañamiento posventa', copy: 'Atendemos tus dudas sobre el proceso y los pasos pendientes después de la compra.' },
    ],
    formTitle: 'Solicita orientación',
    formIntro: 'Cuéntanos qué necesitas y te contactamos para revisar tu caso.',
    formType: 'service',
    extraField: null,
    whatsappIntro: 'Hola, necesito orientación sobre trámites de mi vehículo.',
  },
  safe: {
    eyebrow: 'Transacción segura',
    title: 'Compra y vende sin riesgos innecesarios',
    metaDescription:
      'Conoce cómo hacemos la compra y venta de vehículos usados: documentos verificados, acuerdos por escrito y acompañamiento en el traspaso.',
    intro: [
      'Una transacción de vehículo usados involucra dinero, documentos y responsabilidades. Nuestro proceso busca que cada paso quede claro y verificable.',
      'Estas son las prácticas que aplicamos en las operaciones que gestionamos directamente. Si compras o vendes por tu cuenta, úsalas como lista de verificación.',
    ],
    bullets: [
      { title: 'Documentos verificados', copy: 'Revisamos que la identidad del titular, la matrícula y los documentos del vehículo coincidan.' },
      { title: 'Acuerdo por escrito', copy: 'Precio, forma de pago, entrega y traspaso quedan consignados antes de cerrar.' },
      { title: 'Pago y entrega controlados', copy: 'No entregamos el vehículo ni confirmamos la venta sin verificar el pago y la documentación.' },
    ],
    formTitle: '¿Tienes dudas sobre una transacción?',
    formIntro: 'Escríbenos y revisamos tu caso. Si estás comprando o vendiendo con nosotros, te acompañamos en el proceso.',
    formType: 'safe',
    extraField: null,
    whatsappIntro: 'Hola, quiero información sobre la transacción segura.',
  },
  contact: {
    eyebrow: 'Contacto',
    title: 'Habla con nuestro equipo',
    metaDescription:
      'Contacta a OKAUTOMOTRIZ SAS en Barranquilla. WhatsApp, teléfono, correo y ubicación para comprar o vender tu vehículo usado.',
    intro: [
      'Estamos en Carrera 46 #76-155, Barranquilla. Coordinamos las visitas por WhatsApp para atenderte con tiempo y mostrarte las unidades disponibles.',
      'Escríbenos si tienes dudas sobre un vehículo, el traspaso, la financiación o el seguro.',
    ],
    bullets: [
      { title: 'WhatsApp', copy: 'La vía más rápida para consultar disponibilidad y agendar una visita.' },
      { title: 'Teléfono', copy: 'Llámanos en horario de atención para hablar con el equipo comercial.' },
      { title: 'Correo', copy: 'Para solicitudes que requieren documentos o seguimiento por escrito.' },
    ],
    formTitle: 'Envíanos un mensaje',
    formIntro: 'Completa el formulario y te respondemos por el canal que indiques.',
    formType: 'contact',
    extraField: null,
    whatsappIntro: 'Hola, quiero contactar a MiCarroYa.',
  },
};

const en: Record<string, ServiceContent> = {
  sell: {
    eyebrow: 'Sell',
    title: 'Sell your car with OKAUTOMOTRIZ',
    metaDescription:
      'Sell your used vehicle in Barranquilla. Tell us about your car and the OKAUTOMOTRIZ team will review the information and contact you.',
    intro: [
      'We take used vehicles and assess each case based on condition, mileage, paperwork and market demand.',
      'Tell us about your car and leave your details. We review the information and contact you to agree on the next step, with no obligation.',
    ],
    bullets: [
      { title: 'Tell us about your vehicle', copy: 'Make, model, year, mileage and general condition. If you have photos, we can receive them on WhatsApp.' },
      { title: 'Commercial review', copy: 'We analyse the information and the market to decide whether the vehicle fits a purchase or trade-in.' },
      { title: 'Agreement and transfer', copy: 'If there is interest, we agree on written terms and support the paperwork and title transfer.' },
    ],
    formTitle: 'Your vehicle details',
    formIntro: 'Complete the form and we will contact you. You can also send photos directly on WhatsApp.',
    formType: 'seller',
    extraField: 'vehicle',
    whatsappIntro: 'Hello, I would like to sell my vehicle to MiCarroYa.',
  },
  trade: {
    eyebrow: 'Trade in',
    title: 'Trade in your car and pay the difference',
    metaDescription:
      'Use your used car as part payment for your next vehicle in Barranquilla. Tell us about your car and OKAUTOMOTRIZ will review the option.',
    intro: [
      'If your current car no longer fits what you need, you can use it as part payment for a vehicle in our inventory. We review the condition, mileage, paperwork and market value of your used car.',
      'Tell us what you have and what you are looking for. We contact you to review the information and, if the vehicle qualifies, we agree on the trade terms in writing before moving forward.',
    ],
    bullets: [
      { title: 'Tell us about your current car', copy: 'Make, model, year, mileage and general condition. If you have photos, we can receive them on WhatsApp.' },
      { title: 'Commercial valuation', copy: 'We review the information and the market to define your used car’s value as part payment.' },
      { title: 'A clear, documented trade', copy: 'If we reach an agreement, we put in writing the value of your used car, the balance to pay and the transfer steps.' },
    ],
    formTitle: 'Your car details for the trade',
    formIntro: 'Complete the details of your current vehicle and the vehicle you are interested in. We will contact you to review the case.',
    formType: 'seller',
    extraField: 'vehicle',
    whatsappIntro: 'Hello, I would like to trade in my car as part payment.',
  },
  finance: {
    eyebrow: 'Finance',
    title: 'Financing for your next car',
    metaDescription:
      'Request a credit review for your vehicle in Barranquilla. OKAUTOMOTRIZ receives your application and processes it with financial institutions.',
    intro: [
      'We receive financing applications and process them with partner financial institutions. Approval, term and rate depend on each lender’s review.',
      'Send us your details and the vehicle you are interested in. We explain the required documents and available options before you sign any commitment.',
    ],
    bullets: [
      { title: 'No-obligation application', copy: 'Sending your details does not require you to buy or accept a credit offer.' },
      { title: 'Lender options', copy: 'We work with financial institutions and compare alternatives for your profile.' },
      { title: 'Clear conditions', copy: 'We explain instalment, term, rate and costs before any signature.' },
    ],
    formTitle: 'Credit review request',
    formIntro: 'Leave your details and the vehicle of interest. We will contact you to continue the process.',
    formType: 'finance',
    extraField: 'amount',
    whatsappIntro: 'Hello, I would like to request a credit review for a vehicle.',
  },
  insurance: {
    eyebrow: 'Insurance',
    title: 'Get a quote for your vehicle insurance',
    metaDescription:
      'Request vehicle insurance quotes in Barranquilla. OKAUTOMOTRIZ receives your request and connects you with specialized partners.',
    intro: [
      'We help you request an insurance quote with specialized partners. We are not an insurer and do not issue policies directly.',
      'Tell us which vehicle you want to insure and which coverages interest you. The request is shared with the partner so they can present the available options.',
    ],
    bullets: [
      { title: 'Guided request', copy: 'We collect the basic vehicle and driver details needed for the quote.' },
      { title: 'Option comparison', copy: 'The partner presents coverages, deductibles and premiums so you can compare.' },
      { title: 'Informed decision', copy: 'Buying the policy is your decision. We support you while reading the proposal.' },
    ],
    formTitle: 'Insurance quote request',
    formIntro: 'Complete the details and we will connect you with the partner for the quote.',
    formType: 'insurance',
    extraField: 'vehicle',
    whatsappIntro: 'Hello, I would like a quote for my vehicle insurance.',
  },
  services: {
    eyebrow: 'Services',
    title: 'Paperwork and support',
    metaDescription:
      'Title transfers, paperwork and after-sales support for your used vehicle in Barranquilla. Request guidance from OKAUTOMOTRIZ.',
    intro: [
      'Buying a used car involves paperwork. We guide you through the documents and the title transfer so the vehicle is compliant and registered in your name.',
      'If you need support after delivery, tell us about your case and we will review how we can help.',
    ],
    bullets: [
      { title: 'Title transfer', copy: 'We review the required documents and coordinate the process with both parties.' },
      { title: 'Document review', copy: 'We check that the vehicle information matches the documents provided.' },
      { title: 'After-sales support', copy: 'We answer your questions about the process and the steps pending after purchase.' },
    ],
    formTitle: 'Request guidance',
    formIntro: 'Tell us what you need and we will contact you to review your case.',
    formType: 'service',
    extraField: null,
    whatsappIntro: 'Hello, I need guidance with my vehicle paperwork.',
  },
  safe: {
    eyebrow: 'Safe transaction',
    title: 'Buy and sell without unnecessary risk',
    metaDescription:
      'Learn how we handle used-vehicle transactions: verified documents, written agreements and support through the title transfer.',
    intro: [
      'A used-vehicle transaction involves money, documents and responsibilities. Our process aims to make every step clear and verifiable.',
      'These are the practices we apply in the transactions we handle directly. If you buy or sell on your own, use them as a checklist.',
    ],
    bullets: [
      { title: 'Verified documents', copy: 'We check that the owner’s identity, registration and vehicle documents match.' },
      { title: 'Written agreement', copy: 'Price, payment method, delivery and transfer are recorded before closing.' },
      { title: 'Controlled payment and delivery', copy: 'We do not release the vehicle or confirm the sale without verifying payment and paperwork.' },
    ],
    formTitle: 'Do you have questions about a transaction?',
    formIntro: 'Message us and we will review your case. If you are buying or selling with us, we support you through the process.',
    formType: 'safe',
    extraField: null,
    whatsappIntro: 'Hello, I would like information about the safe transaction process.',
  },
  contact: {
    eyebrow: 'Contact',
    title: 'Talk to our team',
    metaDescription:
      'Contact OKAUTOMOTRIZ SAS in Barranquilla. WhatsApp, phone, email and location to buy or sell your used vehicle.',
    intro: [
      'We are at Carrera 46 #76-155, Barranquilla. We schedule visits on WhatsApp so we can assist you properly and show you the available units.',
      'Message us if you have questions about a vehicle, the title transfer, financing or insurance.',
    ],
    bullets: [
      { title: 'WhatsApp', copy: 'The fastest way to check availability and schedule a visit.' },
      { title: 'Phone', copy: 'Call us during business hours to speak with the sales team.' },
      { title: 'Email', copy: 'For requests that require documents or follow-up in writing.' },
    ],
    formTitle: 'Send us a message',
    formIntro: 'Complete the form and we will reply through the channel you indicate.',
    formType: 'contact',
    extraField: null,
    whatsappIntro: 'Hello, I would like to contact MiCarroYa.',
  },
};

const content: Record<Locale, Record<string, ServiceContent>> = { es, en };

export function serviceContent(locale: Locale, key: keyof typeof es): ServiceContent {
  return content[locale][key];
}
