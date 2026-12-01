export const navItems = [
  { label: 'INICIO', href: '/classified-one/' },
  { label: 'INVENTARIO', href: '/classified-one/#inventory' },
  { label: 'PUBLICAR', href: '/classified-one/add-car' },
  { label: 'PRECIOS', href: '/classified-one/#pricing' },
  { label: 'PÁGINAS', href: '/classified-one/author/demo/' },
  { label: 'CONCESIONARIOS', href: '/classified-one/author/trader/' },
  { label: 'CALCULADORAS', href: '/classified-one/#services' },
] as const;

export const serviceTabs = [
  { id: 'buy', label: 'Comprar', title: 'Encuentra tu próximo vehículo', copy: 'Explora opciones verificadas y compara precios antes de decidir.' },
  { id: 'sell', label: 'Vender', title: 'Vende tu vehículo fácil y rápido', copy: 'Publica tu vehículo, recibe consultas y cierra la venta con confianza.' },
  { id: 'finance', label: 'Financiar', title: 'Simula tu crédito', copy: 'Calcula cuotas y revisa opciones de financiación en un solo lugar.' },
  { id: 'insurance', label: 'Seguros', title: 'Protege tu inversión', copy: 'Compara coberturas y elige la póliza que mejor se ajuste a ti.' },
  { id: 'services', label: 'Servicios', title: 'Servicios para tu vehículo', copy: 'Mantenimiento, inspección y trámites con aliados verificados.' },
  { id: 'secure', label: 'Transacción segura', title: 'Opera con tranquilidad', copy: 'Verificación de documentos y acompañamiento durante la transacción.' },
] as const;

export const filterTabs = ['All condition', 'Certified Used', 'New', 'Used', 'Value my car'] as const;

export const makeItems = [
  { name: 'Acura', slug: 'acura', logo: '/images/brands/acura.png' },
  { name: 'Bentley', slug: 'bentley', logo: '/images/brands/bentley.png' },
  { name: 'BMW', slug: 'bmw', logo: '/images/brands/bmw.png' },
  { name: 'Chevrolet', slug: 'chevrolet', logo: '/images/brands/chevrolet.png' },
  { name: 'Ford', slug: 'ford', logo: '/images/brands/ford.png' },
  { name: 'Honda', slug: 'honda', logo: '/images/brands/honda.png' },
  { name: 'Hyundai', slug: 'hyundai', logo: '/images/brands/hyundai.png' },
  { name: 'Kia', slug: 'kia', logo: '/images/brands/kia.png' },
] as const;

export const makes = makeItems.map((m) => m.name);

export const bodies = ['Compacto', 'Convertible', 'Coupé', 'Hatchback', 'Minivan', 'Todo terreno', 'Pickups', 'Sedán'] as const;

export type VehicleStatus = 'available' | 'sold';

export type Listing = {
  id: string;
  tag: string;
  condition: string;
  title: string;
  transmission: string;
  price: string;
  oldPrice?: string;
  hue: number;
  image: string;
  status: VehicleStatus;
  make?: string;
  slug?: string;
};

export const listings: Listing[] = [
  { id: 'v1', tag: 'ESPECIAL 4', condition: 'CERTIFICADO USADO', title: 'BMW M5 2021', transmission: 'Manual', price: '$25.500', oldPrice: '$27.000', hue: 205, image: '/images/classified/car-01.jpg', status: 'available', make: 'BMW', slug: 'bmw-m5-2021' },
  { id: 'v2', tag: 'ESPECIAL 3', condition: 'NUEVO', title: 'Chevrolet Trailblazer 21', transmission: 'Manual', price: '$18.500', oldPrice: '$19.000', hue: 148, image: '/images/classified/car-02.jpg', status: 'available', make: 'Chevrolet', slug: 'chevrolet-trailblazer-21' },
  { id: 'v3', tag: 'ESPECIAL 5', condition: 'NUEVO', title: 'Acura ILX 2020', transmission: 'Automático', price: '$35.000', hue: 268, image: '/images/classified/car-03.jpg', status: 'available', make: 'Acura', slug: 'acura-ilx-2020' },
  { id: 'v4', tag: 'ESPECIAL 5', condition: 'NUEVO', title: 'Kia Soul 2016', transmission: 'Manual', price: '$25.000', hue: 32, image: '/images/classified/car-04.jpg', status: 'available', make: 'Kia', slug: 'kia-soul-2016' },
  { id: 'v5', tag: 'ESPECIAL 4', condition: 'USADO', title: 'Ford Explorer 2015 4WD', transmission: 'Automático', price: '$58.000', oldPrice: '$65.000', hue: 12, image: '/images/classified/car-05.jpg', status: 'available', make: 'Ford', slug: 'ford-explorer-2015-4wd' },
  { id: 'v6', tag: 'ESPECIAL 4', condition: 'USADO', title: 'Ford Focus ST 2010', transmission: 'Manual', price: '$17.000', oldPrice: '$19.500', hue: 192, image: '/images/classified/car-06.jpg', status: 'available', make: 'Ford', slug: 'ford-focus-st-2010' },
  { id: 'v7', tag: 'ESPECIAL 4', condition: 'NUEVO', title: 'Chevrolet Cruze 2015', transmission: 'Automático', price: '$25.000', oldPrice: '$27.000', hue: 222, image: '/images/classified/car-07.jpg', status: 'available', make: 'Chevrolet', slug: 'chevrolet-cruze-2015' },
  { id: 'v8', tag: 'ESPECIAL 5', condition: 'USADO', title: 'Nissan 370Z 2010', transmission: 'Automático', price: '$29.000', oldPrice: '$35.000', hue: 340, image: '/images/classified/car-08.jpg', status: 'sold', make: 'Nissan', slug: 'nissan-370z-2010' },
  { id: 'v9', tag: 'ESPECIAL', condition: 'NUEVO', title: 'Bentley Continental GT', transmission: 'Automático', price: '$210.000', hue: 210, image: '/images/classified/car-01.jpg', status: 'available', make: 'Bentley', slug: 'bentley-continental-gt' },
  { id: 'v10', tag: 'ESPECIAL', condition: 'USADO', title: 'Honda Civic Touring 2022', transmission: 'Automático', price: '$28.000', hue: 120, image: '/images/classified/car-02.jpg', status: 'available', make: 'Honda', slug: 'honda-civic-touring-2022' },
  { id: 'v11', tag: 'ESPECIAL', condition: 'NUEVO', title: 'Hyundai Tucson 2024', transmission: 'Automático', price: '$34.000', hue: 180, image: '/images/classified/car-03.jpg', status: 'available', make: 'Hyundai', slug: 'hyundai-tucson-2024' },
];

export const newsItems = [
  { id: 'n1', kind: 'VIDEO', category: 'PUBLICACIÓN DESTACADA', title: 'Tesla Model S: el garaje secreto de un coleccionista', date: '18 de octubre de 2020', hue: 205, image: '/images/classified/news-01.jpg' },
  { id: 'n2', kind: '', category: '', title: 'Ford F-150 Raptor 2017: primera mirada', date: '23 de septiembre de 2020', hue: 148, image: '/images/classified/news-02.jpg' },
  { id: 'n3', kind: '', category: '', title: 'Cómo las puertas del Tesla Model X manejan un parqueadero estrecho', date: '1 de agosto de 2020', hue: 32, image: '/images/classified/news-03.jpg' },
] as const;

export const stats = [
  { value: '433', suffix: '+', label: 'VEHÍCULOS EN VENTA' },
  { value: '49', suffix: '+', label: 'VISITANTES POR DÍA' },
  { value: '97', suffix: '+', label: 'RESEÑAS DE CONCESIONARIOS' },
  { value: '6', suffix: '+', label: 'CONCESIONARIOS VERIFICADOS' },
] as const;

export const faqItems = [
  {
    question: '¿Cómo publico un vehículo en MiCarroYa?',
    answer: 'Crea una cuenta, entra en Publicar y completa marca, modelo, año, precio e imágenes. Tu anuncio queda disponible para los compradores después de guardarlo.',
  },
  {
    question: '¿Puedo vender un vehículo que ya está en MiCarroYa?',
    answer: 'Sí. Cada anuncio muestra su estado: disponible o vendido. El equipo puede actualizar el estado y la visibilidad desde el panel administrativo.',
  },
  {
    question: '¿Quién puede cambiar el precio o la comisión?',
    answer: 'Propietario, Admin y Super Admin pueden fijar comisiones. Administración y Vendedores pueden editar vehículos y visibilidad, pero no modificar comisiones.',
  },
  {
    question: '¿Cómo protegen mis datos los administradores?',
    answer: 'El panel usa sesiones firmadas HttpOnly, verificación de roles en el servidor, registro de auditoría, límites de solicitudes y acceso restringido a las rutas privadas.',
  },
] as const;
