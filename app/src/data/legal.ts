import type { Locale } from '../lib/i18n';

export type LegalDoc = {
  slug: string;
  title: string;
  metaDescription: string;
  updated: string;
  intro: string;
  sections: { heading: string; paragraphs: string[] }[];
};

const updated = '2026-12-01';

const es: LegalDoc[] = [
  {
    slug: 'terminos',
    title: 'Términos y condiciones',
    metaDescription:
      'Condiciones de uso de MiCarroYa, el marketplace de vehículos usados operado por OKAUTOMOTRIZ SAS en Barranquilla.',
    updated,
    intro:
      'Estos términos regulan el acceso y uso de micarroya.xatrix.co, sitio operado por OKAUTOMOTRIZ SAS. Al navegar o utilizar los formularios aceptas estas condiciones. Si no estás de acuerdo, abstente de usar el sitio.',
    sections: [
      {
        heading: '1. Identificación del operador',
        paragraphs: [
          'El sitio es operado por OKAUTOMOTRIZ SAS, con domicilio en Carrera 46 #76-155, Barranquilla, Atlántico, Colombia. Canales de contacto: teléfono y WhatsApp +57 302 252 5442, correo contacto@micarroya.xatrix.co.',
          'Los datos de identificación completos (NIT y certificado de existencia) están disponibles para consulta de las autoridades y de los usuarios que los soliciten por los canales de contacto.',
        ],
      },
      {
        heading: '2. Objeto y alcance',
        paragraphs: [
          'MiCarroYa es un canal digital para exhibir vehículos usados, recibir solicitudes de compra, venta, financiación, seguros y trámites, y facilitar el contacto con el equipo de OKAUTOMOTRIZ.',
          'La información publicada es informativa y no constituye por sí sola una oferta vinculante. La compraventa se perfecciona únicamente mediante acuerdo escrito entre las partes, con verificación previa del vehículo, sus documentos y su estado.',
        ],
      },
      {
        heading: '3. Uso del sitio',
        paragraphs: [
          'Debes ser mayor de edad y contar con capacidad legal para realizar las solicitudes. Te comprometes a suministrar información veraz, actualizada y propia.',
          'No está permitido el acceso automatizado, la extracción masiva de datos (scraping), la suplantación de identidad, la publicación de contenido ilícito ni el uso del sitio para actividades fraudulentas. Podemos restringir el acceso cuando detectemos estos usos.',
        ],
      },
      {
        heading: '4. Precios y disponibilidad',
        paragraphs: [
          'Los precios se expresan en pesos colombianos (COP) e incluyen el valor de venta del vehículo, salvo que se indique algo distinto. Los costos de traspaso, trámites, seguro y financiación se informan por separado.',
          'Los precios y la disponibilidad pueden cambiar sin previo aviso. La publicación de un vehículo no garantiza su existencia hasta que el equipo confirme la disponibilidad por escrito.',
        ],
      },
      {
        heading: '5. Publicación de vehículos por terceros',
        paragraphs: [
          'Quien solicite publicar un vehículo declara ser su propietario o estar autorizado para venderlo, y responde por la veracidad de los datos y las fotos que entrega.',
          'Toda publicación pasa por revisión y aprobación antes de hacerse visible. Podemos solicitar documentos adicionales y rechazar o retirar publicaciones que no cumplan estos términos.',
        ],
      },
      {
        heading: '6. Compra, entrega y traspaso',
        paragraphs: [
          'La entrega del vehículo y la suscripción del traspaso se coordinan presencialmente en Barranquilla o en el lugar acordado por escrito. El comprador debe verificar la identidad del vendedor, la matrícula, los documentos y el estado del vehículo antes de pagar.',
          'El traspaso de propiedad se tramita ante el organismo de tránsito competente. Los plazos y costos dependen de la entidad y de la ciudad de matrícula.',
        ],
      },
      {
        heading: '7. Propiedad intelectual',
        paragraphs: [
          'Los textos, fotografías, diseño y marcas propias de MiCarroYa y OKAUTOMOTRIZ están protegidos por la ley. No pueden reproducirse sin autorización escrita.',
          'Las marcas de vehículos y de terceros pertenecen a sus titulares y se usan únicamente para identificar los bienes publicados.',
        ],
      },
      {
        heading: '8. Responsabilidad',
        paragraphs: [
          'Trabajamos para mantener la información actualizada, pero no garantizamos que el sitio esté libre de errores o interrupciones. Los enlaces a sitios de terceros se ofrecen como referencia y no implican control sobre su contenido.',
          'Ninguna cláusula de estos términos limita los derechos que la ley colombiana reconoce al consumidor, en particular los previstos en la Ley 1480 de 2011.',
        ],
      },
      {
        heading: '9. Modificaciones y ley aplicable',
        paragraphs: [
          'Podemos actualizar estos términos. La versión vigente estará publicada en esta página con su fecha de actualización.',
          'Estos términos se rigen por las leyes de la República de Colombia. Cualquier controversia se someterá a los jueces competentes de Barranquilla, sin perjuicio de las acciones que el consumidor pueda ejercer ante la Superintendencia de Industria y Comercio.',
        ],
      },
    ],
  },
  {
    slug: 'privacidad',
    title: 'Política de privacidad',
    metaDescription:
      'Cómo recopilamos, usamos y protegemos los datos personales de quienes visitan y usan MiCarroYa.',
    updated,
    intro:
      'Esta política resume el tratamiento de datos personales en MiCarroYa. El detalle de finalidades, derechos y procedimientos está en la Política de tratamiento de datos personales, que forma parte integral de este documento.',
    sections: [
      {
        heading: '1. Responsable del tratamiento',
        paragraphs: [
          'OKAUTOMOTRIZ SAS, domiciliada en Carrera 46 #76-155, Barranquilla, es responsable de las bases de datos que administra a través de MiCarroYa. Correo para asuntos de datos personales: contacto@micarroya.xatrix.co.',
        ],
      },
      {
        heading: '2. Datos que recopilamos',
        paragraphs: [
          'Datos de identificación y contacto que suministras en los formularios: nombre, teléfono, correo, ciudad y mensaje. En solicitudes de venta o financiación puedes incluir datos del vehículo y su valor aproximado.',
          'Datos técnicos de navegación: dirección IP, tipo de dispositivo y páginas visitadas, tratados con fines de seguridad y medición agregada cuando autorizas las cookies correspondientes.',
        ],
      },
      {
        heading: '3. Finalidades',
        paragraphs: [
          'Atender consultas y solicitudes, contactarte por WhatsApp, teléfono o correo, gestionar procesos de compra, venta, financiación, seguros y trámites, cumplir obligaciones legales y prevenir fraudes.',
          'No vendemos ni alquilamos tus datos. Solo los compartimos con aliados necesarios para atender tu solicitud (por ejemplo, entidades financieras o aseguradoras) y con autoridades cuando la ley lo exija.',
        ],
      },
      {
        heading: '4. Conservación y seguridad',
        paragraphs: [
          'Conservamos los datos durante el tiempo necesario para atender la solicitud y cumplir obligaciones legales. Aplicamos medidas técnicas y administrativas de seguridad, acceso restringido y registro de actividades.',
        ],
      },
      {
        heading: '5. Tus derechos',
        paragraphs: [
          'Puedes conocer, actualizar, rectificar y suprimir tus datos, revocar la autorización y presentar quejas. Escríbenos a contacto@micarroya.xatrix.co indicando tu solicitud y un medio de contacto.',
          'También puedes acudir a la Superintendencia de Industria y Comercio, autoridad de protección de datos en Colombia.',
        ],
      },
    ],
  },
  {
    slug: 'envios',
    title: 'Política de envíos y entregas',
    metaDescription:
      'Condiciones de entrega de los vehículos vendidos por OKAUTOMOTRIZ en Barranquilla y municipios cercanos.',
    updated,
    intro:
      'MiCarroYa no vende productos físicos distintos de los vehículos publicados. Esta política regula la entrega del vehículo y no aplica a repuestos ni accesorios.',
    sections: [
      {
        heading: '1. Lugar de entrega',
        paragraphs: [
          'La entrega se realiza presencialmente en Carrera 46 #76-155, Barranquilla, o en el lugar acordado por escrito con el comprador. Coordinamos la cita por WhatsApp.',
          'Si el comprador solicita entrega en otro municipio, el traslado y su costo se acuerdan antes de la operación y quedan por escrito.',
        ],
      },
      {
        heading: '2. Verificación en la entrega',
        paragraphs: [
          'Antes de recibir, el comprador puede revisar el vehículo, sus documentos, el kilometraje y el estado general. La entrega se documenta con acta o registro fotográfico firmado por las partes.',
          'Cualquier diferencia entre el estado informado y el estado entregado debe manifestarse en ese momento para dejarla consignada.',
        ],
      },
      {
        heading: '3. Plazos',
        paragraphs: [
          'Los plazos de entrega dependen de la verificación del pago, la firma del acuerdo y la disponibilidad de los documentos. El plazo estimado se informa por escrito antes de cerrar la compra.',
          'Los retrasos por trámites ante organismos de tránsito o por causas ajenas a las partes se informan tan pronto se conocen.',
        ],
      },
      {
        heading: '4. Riesgo y propiedad',
        paragraphs: [
          'El riesgo de pérdida o daño del vehículo se transfiere al comprador con la entrega material, salvo pacto distinto por escrito. La propiedad se transfiere conforme al traspaso y a la legislación aplicable.',
        ],
      },
    ],
  },
  {
    slug: 'garantias',
    title: 'Garantías y devoluciones',
    metaDescription:
      'Garantía legal, condiciones de los vehículos usados y derecho de retracto en compras a distancia.',
    updated,
    intro:
      'Los vehículos usados se venden con la información de estado y kilometraje disponible al momento de la oferta. Esta política explica la garantía legal y las condiciones para reclamar o devolver.',
    sections: [
      {
        heading: '1. Garantía legal',
        paragraphs: [
          'Todos los vehículos cuentan con la garantía legal por vicios ocultos prevista en la Ley 1480 de 2011. El término, la cobertura y las exclusiones aplicables se informan por escrito antes de la compra y quedan en el acuerdo.',
          'No constituyen vicio oculto el desgaste normal por uso, los daños por accidentes informados, ni las fallas derivadas de un uso indebido o de reparaciones posteriores a la entrega.',
        ],
      },
      {
        heading: '2. Cómo reclamar',
        paragraphs: [
          'Escríbenos a contacto@micarroya.xatrix.co o por WhatsApp indicando la placa, la fecha de compra, el problema y las evidencias. Responderemos en los términos legales y coordinaremos la revisión técnica cuando corresponda.',
          'Si el vehículo requiere revisión, el comprador debe facilitar el acceso y conservar las condiciones en que se encontraba. No realices reparaciones por tu cuenta antes de nuestra respuesta, salvo riesgo de daño mayor.',
        ],
      },
      {
        heading: '3. Derecho de retracto en ventas a distancia',
        paragraphs: [
          'Cuando la compra se realice a distancia (por teléfono, internet o catálogo), el consumidor puede ejercer el derecho de retracto dentro de los cinco (5) días hábiles siguientes a la entrega, conforme al artículo 47 de la Ley 1480 de 2011, salvo las excepciones legales.',
          'Para ejercerlo, comunícate por los canales de contacto y devuelve el vehículo en las mismas condiciones en que lo recibiste, con sus documentos y accesorios. Los costos de devolución se rigen por la ley.',
        ],
      },
      {
        heading: '4. Devoluciones de dinero',
        paragraphs: [
          'Si la ley ordena la devolución del dinero, se realizará por el mismo medio de pago utilizado, dentro de los plazos legales, una vez verificada la devolución del vehículo y sus documentos.',
        ],
      },
    ],
  },
  {
    slug: 'datos',
    title: 'Política de tratamiento de datos personales',
    metaDescription:
      'Política de tratamiento de datos personales de OKAUTOMOTRIZ SAS conforme a la Ley 1581 de 2012 y el Decreto 1377 de 2013.',
    updated,
    intro:
      'En cumplimiento de la Ley 1581 de 2012 y del Decreto 1377 de 2013, OKAUTOMOTRIZ SAS informa las condiciones del tratamiento de los datos personales que recibe a través de MiCarroYa.',
    sections: [
      {
        heading: '1. Responsable y encargados',
        paragraphs: [
          'Responsable: OKAUTOMOTRIZ SAS, Carrera 46 #76-155, Barranquilla, Atlántico. Correo: contacto@micarroya.xatrix.co. Teléfono: +57 302 252 5442.',
          'Los proveedores tecnológicos que alojan el sitio y la base de datos actúan como encargados y solo tratan la información conforme a nuestras instrucciones y obligaciones de confidencialidad.',
        ],
      },
      {
        heading: '2. Autorización',
        paragraphs: [
          'Al enviar un formulario otorgas autorización previa, expresa e informada para tratar tus datos con las finalidades indicadas. La autorización puede revocarse en cualquier momento, salvo cuando exista un deber legal de conservar la información.',
        ],
      },
      {
        heading: '3. Datos y finalidades',
        paragraphs: [
          'Tratamos datos de identificación, contacto y la información que decidas incluir sobre tu vehículo o tu solicitud. Las finalidades son: atender consultas, gestionar solicitudes de compra, venta, financiación, seguros y trámites, contactarte, prevenir fraudes y cumplir obligaciones legales.',
          'No solicitamos datos sensibles. Si llegaras a incluirlos en un mensaje libre, serán tratados solo para atender tu solicitud y con las medidas reforzadas que exige la ley.',
        ],
      },
      {
        heading: '4. Derechos del titular',
        paragraphs: [
          'Como titular puedes conocer, actualizar, rectificar y suprimir tus datos; solicitar prueba de la autorización; ser informado sobre el uso; revocar la autorización; y presentar quejas ante la Superintendencia de Industria y Comercio.',
          'Para ejercer estos derechos escribe a contacto@micarroya.xatrix.co. Atenderemos consultas y reclamos dentro de los términos de la Ley 1581 de 2012.',
        ],
      },
      {
        heading: '5. Vigencia y seguridad',
        paragraphs: [
          'La información se conserva mientras sea necesaria para las finalidades y para cumplir obligaciones legales. Aplicamos controles de acceso, cifrado en tránsito y registro de actividades sobre las bases de datos.',
          'Esta política puede actualizarse. La versión vigente se publica en esta página con su fecha de actualización.',
        ],
      },
    ],
  },
  {
    slug: 'cookies',
    title: 'Política de cookies',
    metaDescription:
      'Qué cookies usa MiCarroYa, para qué sirven y cómo puedes aceptarlas o rechazarlas.',
    updated,
    intro:
      'Usamos cookies y tecnologías similares para que el sitio funcione, recordar tus preferencias y, si lo autorizas, medir el uso del contenido. Puedes cambiar tu elección en cualquier momento desde el aviso de cookies.',
    sections: [
      {
        heading: '1. Cookies necesarias',
        paragraphs: [
          'Permiten la navegación, la seguridad y funciones básicas, como recordar tu decisión sobre cookies. Sin ellas el sitio no puede operar correctamente y no requieren consentimiento.',
        ],
      },
      {
        heading: '2. Cookies de medición',
        paragraphs: [
          'Solo se activan si aceptas todas las cookies. Nos ayudan a entender qué páginas y vehículos son útiles para mejorar el contenido. No se usan para identificarte personalmente en otros sitios.',
        ],
      },
      {
        heading: '3. Servicios de terceros',
        paragraphs: [
          'El sitio puede cargar tipografías desde servidores de Google Fonts y comunicarse con Supabase para funciones de cuenta y formularios. Estos proveedores pueden recibir datos técnicos como la dirección IP.',
          'Los enlaces a WhatsApp y mapas abren servicios de terceros con sus propias políticas de privacidad.',
        ],
      },
      {
        heading: '4. Cómo gestionar las cookies',
        paragraphs: [
          'Puedes aceptar todas o solo las necesarias desde el aviso que aparece al ingresar. También puedes borrar o bloquear cookies desde la configuración de tu navegador; algunas funciones podrían dejar de estar disponibles.',
        ],
      },
    ],
  },
];

const en: LegalDoc[] = [
  {
    slug: 'terminos',
    title: 'Terms and conditions',
    metaDescription:
      'Terms of use for MiCarroYa, the used-vehicle marketplace operated by OKAUTOMOTRIZ SAS in Barranquilla.',
    updated,
    intro:
      'These terms govern access to and use of micarroya.xatrix.co, a site operated by OKAUTOMOTRIZ SAS. By browsing or using the forms you accept these conditions. If you disagree, please do not use the site.',
    sections: [
      {
        heading: '1. Operator identification',
        paragraphs: [
          'The site is operated by OKAUTOMOTRIZ SAS, domiciled at Carrera 46 #76-155, Barranquilla, Atlántico, Colombia. Contact channels: phone and WhatsApp +57 302 252 5442, email contacto@micarroya.xatrix.co.',
          'Complete identification details (tax ID and certificate of incorporation) are available to authorities and to users who request them through the contact channels.',
        ],
      },
      {
        heading: '2. Purpose and scope',
        paragraphs: [
          'MiCarroYa is a digital channel to display used vehicles, receive purchase, sale, financing, insurance and paperwork requests, and facilitate contact with the OKAUTOMOTRIZ team.',
          'Published information is informative and does not by itself constitute a binding offer. A sale is completed only through a written agreement after verifying the vehicle, its documents and its condition.',
        ],
      },
      {
        heading: '3. Use of the site',
        paragraphs: [
          'You must be of legal age and have the legal capacity to submit requests. You agree to provide truthful, current information that belongs to you.',
          'Automated access, mass data extraction (scraping), impersonation, unlawful content and fraudulent use are prohibited. We may restrict access when we detect such use.',
        ],
      },
      {
        heading: '4. Prices and availability',
        paragraphs: [
          'Prices are expressed in Colombian pesos (COP) and include the vehicle sale price unless stated otherwise. Transfer, paperwork, insurance and financing costs are informed separately.',
          'Prices and availability may change without notice. Publishing a vehicle does not guarantee its availability until our team confirms it in writing.',
        ],
      },
      {
        heading: '5. Third-party vehicle listings',
        paragraphs: [
          'Anyone requesting a listing declares that they own the vehicle or are authorised to sell it, and is responsible for the accuracy of the data and photos provided.',
          'Every listing is reviewed and approved before it becomes visible. We may request additional documents and reject or remove listings that do not comply with these terms.',
        ],
      },
      {
        heading: '6. Purchase, delivery and transfer',
        paragraphs: [
          'Vehicle delivery and the title transfer are coordinated in person in Barranquilla or at a place agreed in writing. The buyer must verify the seller’s identity, registration, documents and vehicle condition before paying.',
          'The title transfer is processed before the competent transit authority. Timeframes and costs depend on the authority and the registration city.',
        ],
      },
      {
        heading: '7. Intellectual property',
        paragraphs: [
          'MiCarroYa and OKAUTOMOTRIZ text, photographs, design and trademarks are protected by law and may not be reproduced without written authorisation.',
          'Vehicle and third-party trademarks belong to their owners and are used only to identify the listed goods.',
        ],
      },
      {
        heading: '8. Liability',
        paragraphs: [
          'We work to keep information current but do not guarantee that the site is free of errors or interruptions. Links to third-party sites are provided for reference and do not imply control over their content.',
          'No clause in these terms limits the rights granted to consumers by Colombian law, in particular Law 1480 of 2011.',
        ],
      },
      {
        heading: '9. Changes and governing law',
        paragraphs: [
          'We may update these terms. The current version will be published on this page with its update date.',
          'These terms are governed by the laws of the Republic of Colombia. Any dispute will be submitted to the competent courts of Barranquilla, without prejudice to consumer actions before the Superintendency of Industry and Commerce.',
        ],
      },
    ],
  },
  {
    slug: 'privacidad',
    title: 'Privacy policy',
    metaDescription: 'How we collect, use and protect the personal data of people who visit and use MiCarroYa.',
    updated,
    intro:
      'This policy summarises how personal data is processed on MiCarroYa. The detailed purposes, rights and procedures are set out in the Personal Data Processing Policy, which forms an integral part of this document.',
    sections: [
      {
        heading: '1. Data controller',
        paragraphs: [
          'OKAUTOMOTRIZ SAS, domiciled at Carrera 46 #76-155, Barranquilla, is the controller of the databases it manages through MiCarroYa. Email for data matters: contacto@micarroya.xatrix.co.',
        ],
      },
      {
        heading: '2. Data we collect',
        paragraphs: [
          'Identification and contact data you provide in the forms: name, phone, email, city and message. In sale or financing requests you may include vehicle details and an approximate value.',
          'Technical browsing data: IP address, device type and pages visited, processed for security and aggregated measurement when you authorise the corresponding cookies.',
        ],
      },
      {
        heading: '3. Purposes',
        paragraphs: [
          'Respond to enquiries and requests, contact you by WhatsApp, phone or email, manage purchase, sale, financing, insurance and paperwork processes, comply with legal obligations and prevent fraud.',
          'We do not sell or rent your data. We only share it with partners necessary to handle your request (for example, financial institutions or insurers) and with authorities when required by law.',
        ],
      },
      {
        heading: '4. Retention and security',
        paragraphs: [
          'We keep data for as long as necessary to handle the request and comply with legal obligations. We apply technical and administrative security measures, restricted access and activity logging.',
        ],
      },
      {
        heading: '5. Your rights',
        paragraphs: [
          'You may access, update, rectify and delete your data, revoke authorisation and file complaints. Write to contacto@micarroya.xatrix.co stating your request and a contact method.',
          'You may also contact the Superintendency of Industry and Commerce, the data protection authority in Colombia.',
        ],
      },
    ],
  },
  {
    slug: 'envios',
    title: 'Shipping and delivery policy',
    metaDescription: 'Delivery conditions for vehicles sold by OKAUTOMOTRIZ in Barranquilla and nearby municipalities.',
    updated,
    intro:
      'MiCarroYa does not sell physical products other than the listed vehicles. This policy governs vehicle delivery and does not apply to spare parts or accessories.',
    sections: [
      {
        heading: '1. Delivery location',
        paragraphs: [
          'Delivery takes place in person at Carrera 46 #76-155, Barranquilla, or at a location agreed in writing with the buyer. We schedule the appointment on WhatsApp.',
          'If the buyer requests delivery in another municipality, transport and its cost are agreed before the transaction and recorded in writing.',
        ],
      },
      {
        heading: '2. Inspection at delivery',
        paragraphs: [
          'Before receiving the vehicle, the buyer may inspect it, its documents, mileage and general condition. Delivery is documented with a signed record or photographic log.',
          'Any difference between the informed condition and the delivered condition must be raised at that moment so it can be recorded.',
        ],
      },
      {
        heading: '3. Timeframes',
        paragraphs: [
          'Delivery timeframes depend on payment verification, signing of the agreement and availability of documents. The estimated timeframe is provided in writing before closing the purchase.',
          'Delays caused by transit authority procedures or by circumstances beyond the parties’ control are reported as soon as they are known.',
        ],
      },
      {
        heading: '4. Risk and ownership',
        paragraphs: [
          'The risk of loss or damage transfers to the buyer upon physical delivery, unless otherwise agreed in writing. Ownership transfers in accordance with the title transfer and applicable law.',
        ],
      },
    ],
  },
  {
    slug: 'garantias',
    title: 'Warranties and returns',
    metaDescription: 'Legal warranty, used-vehicle conditions and the right of withdrawal in distance sales.',
    updated,
    intro:
      'Used vehicles are sold with the condition and mileage information available at the time of the offer. This policy explains the legal warranty and the conditions for claims or returns.',
    sections: [
      {
        heading: '1. Legal warranty',
        paragraphs: [
          'All vehicles carry the legal warranty for hidden defects provided by Law 1480 of 2011. The applicable term, coverage and exclusions are informed in writing before purchase and recorded in the agreement.',
          'Normal wear, disclosed accident damage, and failures caused by misuse or repairs after delivery are not hidden defects.',
        ],
      },
      {
        heading: '2. How to claim',
        paragraphs: [
          'Write to contacto@micarroya.xatrix.co or WhatsApp stating the plate, purchase date, problem and evidence. We will respond within the legal timeframes and coordinate a technical review when applicable.',
          'If the vehicle needs inspection, the buyer must provide access and preserve the conditions in which it was found. Do not carry out repairs on your own before our response, unless there is a risk of further damage.',
        ],
      },
      {
        heading: '3. Right of withdrawal in distance sales',
        paragraphs: [
          'When the purchase is made at a distance (by phone, internet or catalogue), the consumer may exercise the right of withdrawal within five (5) business days after delivery, under article 47 of Law 1480 of 2011, subject to the legal exceptions.',
          'To exercise it, contact us and return the vehicle in the same condition in which you received it, with its documents and accessories. Return costs are governed by law.',
        ],
      },
      {
        heading: '4. Refunds',
        paragraphs: [
          'If the law requires a refund, it will be made through the same payment method used, within the legal timeframes, once the vehicle and its documents have been returned and verified.',
        ],
      },
    ],
  },
  {
    slug: 'datos',
    title: 'Personal data processing policy',
    metaDescription:
      'Personal data processing policy of OKAUTOMOTRIZ SAS under Law 1581 of 2012 and Decree 1377 of 2013.',
    updated,
    intro:
      'In compliance with Law 1581 of 2012 and Decree 1377 of 2013, OKAUTOMOTRIZ SAS informs the conditions for processing personal data received through MiCarroYa.',
    sections: [
      {
        heading: '1. Controller and processors',
        paragraphs: [
          'Controller: OKAUTOMOTRIZ SAS, Carrera 46 #76-155, Barranquilla, Atlántico. Email: contacto@micarroya.xatrix.co. Phone: +57 302 252 5442.',
          'Technology providers hosting the site and database act as processors and only handle information according to our instructions and confidentiality obligations.',
        ],
      },
      {
        heading: '2. Authorisation',
        paragraphs: [
          'By submitting a form you grant prior, express and informed authorisation to process your data for the stated purposes. Authorisation may be revoked at any time, except where a legal duty to retain the information exists.',
        ],
      },
      {
        heading: '3. Data and purposes',
        paragraphs: [
          'We process identification, contact and any information you choose to include about your vehicle or request. Purposes: respond to enquiries, manage purchase, sale, financing, insurance and paperwork requests, contact you, prevent fraud and comply with legal obligations.',
          'We do not request sensitive data. If you include it in a free-text message, it will be processed only to handle your request and with the enhanced safeguards required by law.',
        ],
      },
      {
        heading: '4. Data subject rights',
        paragraphs: [
          'As a data subject you may access, update, rectify and delete your data; request proof of authorisation; be informed about its use; revoke authorisation; and file complaints with the Superintendency of Industry and Commerce.',
          'To exercise these rights write to contacto@micarroya.xatrix.co. We will handle enquiries and claims within the timeframes of Law 1581 of 2012.',
        ],
      },
      {
        heading: '5. Validity and security',
        paragraphs: [
          'Information is retained while necessary for the purposes and to comply with legal obligations. We apply access controls, encryption in transit and activity logging on the databases.',
          'This policy may be updated. The current version is published on this page with its update date.',
        ],
      },
    ],
  },
  {
    slug: 'cookies',
    title: 'Cookie policy',
    metaDescription: 'Which cookies MiCarroYa uses, what they are for and how to accept or reject them.',
    updated,
    intro:
      'We use cookies and similar technologies to run the site, remember your preferences and, if you authorise it, measure how the content is used. You can change your choice at any time from the cookie notice.',
    sections: [
      {
        heading: '1. Necessary cookies',
        paragraphs: [
          'They enable browsing, security and basic functions such as remembering your cookie choice. The site cannot operate correctly without them and they do not require consent.',
        ],
      },
      {
        heading: '2. Measurement cookies',
        paragraphs: [
          'They are activated only if you accept all cookies. They help us understand which pages and vehicles are useful so we can improve the content. They are not used to identify you personally on other sites.',
        ],
      },
      {
        heading: '3. Third-party services',
        paragraphs: [
          'The site may load fonts from Google Fonts servers and communicate with Supabase for account and form functions. These providers may receive technical data such as the IP address.',
          'WhatsApp and map links open third-party services with their own privacy policies.',
        ],
      },
      {
        heading: '4. Managing cookies',
        paragraphs: [
          'You can accept all or only necessary cookies from the notice shown on arrival. You can also delete or block cookies in your browser settings; some functions may become unavailable.',
        ],
      },
    ],
  },
];

const docs: Record<Locale, LegalDoc[]> = { es, en };

export function getLegalDoc(locale: Locale, slug: string): LegalDoc | undefined {
  return docs[locale].find((doc) => doc.slug === slug);
}

export function getLegalDocs(locale: Locale): LegalDoc[] {
  return docs[locale];
}
