import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(here, '..');
const projectRoot = path.resolve(appRoot, '..');
const publicRoot = path.join(appRoot, 'public/legacy/assets');
const legacyRoot = path.join(appRoot, 'src/legacy');
const rawRoot = path.join(legacyRoot, 'raw');

const outputs = [
  { input: path.join(projectRoot, 'capture/page.html'), output: path.join(legacyRoot, 'home.html'), page: 'home', hero: true },
  { input: path.join(rawRoot, 'author-trader.html'), output: path.join(legacyRoot, 'author-trader-ready.html'), page: 'author' },
  { input: path.join(rawRoot, 'add-car.html'), output: path.join(legacyRoot, 'add-car-ready.html'), page: 'auth' },
  { input: path.join(rawRoot, 'loginregister.html'), output: path.join(legacyRoot, 'loginregister-ready.html'), page: 'auth' },
];

const cache = new Map();
const failed = new Set();
const pending = new Set();

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function hash(url) {
  return crypto.createHash('sha1').update(url).digest('hex').slice(0, 16);
}

function isRemoteHttp(url) {
  return /^https?:\/\//i.test(url);
}

function isAssetUrl(value) {
  if (!isRemoteHttp(value)) return false;
  let u;
  try { u = new URL(value); } catch { return false; }
  const host = u.hostname.toLowerCase();
  const pathname = u.pathname.toLowerCase();
  if (host.includes('stylemixthemes.com')) {
    return pathname.includes('/wp-content/') || pathname.includes('/static/') || pathname.endsWith('.css') || pathname.endsWith('.js');
  }
  if (host === 'fonts.googleapis.com' || host.endsWith('.fonts.gstatic.com') || host === 'fonts.gstatic.com') return true;
  if (host === 'www.gravatar.com' || host === 'gravatar.com') return true;
  if (/\.(png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|otf|eot)(\?|$)/i.test(pathname)) return true;
  return false;
}

function extensionFor(url, contentType) {
  let u;
  try { u = new URL(url); } catch { return 'bin'; }
  const match = u.pathname.match(/\.([a-z0-9]{2,5})$/i);
  if (match) return match[1].toLowerCase();
  if (/css/i.test(contentType)) return 'css';
  if (/javascript/i.test(contentType)) return 'js';
  if (/font/i.test(contentType)) return 'woff2';
  if (/image\/jpeg/i.test(contentType)) return 'jpg';
  if (/image\/png/i.test(contentType)) return 'png';
  if (/image\/svg/i.test(contentType)) return 'svg';
  if (/image\/webp/i.test(contentType)) return 'webp';
  return 'bin';
}

async function download(url, forceCss = false) {
  if (!isRemoteHttp(url)) return null;
  let normalized;
  try { normalized = new URL(url).toString(); } catch { return null; }
  normalized = normalized.replace(/#.*$/, '');
  if (cache.has(normalized)) return cache.get(normalized);
  if (failed.has(normalized)) return null;
  if (pending.has(normalized)) return `/legacy/assets/${hash(normalized)}.css`;
  pending.add(normalized);
  let isCss = false;

  try {
    const response = await fetch(normalized, { headers: { 'user-agent': UA, accept: '*/*' } });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const contentType = response.headers.get('content-type') || '';
    isCss = forceCss || /css/i.test(contentType) || normalized.includes('fonts.googleapis.com/css');
    const ext = isCss ? 'css' : extensionFor(normalized, contentType);
    const name = `${hash(normalized)}.${ext}`;
    const local = `/legacy/assets/${name}`;
    cache.set(normalized, local);
    let body = Buffer.from(await response.arrayBuffer());

    if (isCss) {
      let css = body.toString('utf8');
      const refs = [...css.matchAll(/(?:url\(\s*|@import\s+(?:url\(\s*)?)(["']?)([^"')]+)\1/gi)].map((m) => m[2]);
      const replacements = new Map();
      for (const ref of refs) {
        if (/^(data:|about:|#)/i.test(ref)) continue;
        let absolute;
        try { absolute = new URL(ref, normalized).toString(); } catch { continue; }
        if (!isAssetUrl(absolute) && !/fonts\.googleapis\.com\/css/i.test(absolute)) continue;
        const localRef = await download(absolute);
        if (localRef) replacements.set(ref, localRef);
      }
      for (const [ref, localRef] of replacements) {
        css = css.split(ref).join(localRef);
      }
      body = Buffer.from(css, 'utf8');
    }

    await fs.mkdir(publicRoot, { recursive: true });
    await fs.writeFile(path.join(publicRoot, name), body);
    pending.delete(normalized);
    return local;
  } catch (error) {
    pending.delete(normalized);
    failed.add(normalized);
    console.error(`asset failed: ${normalized} (${error.message})`);
    const ext = isCss ? 'css' : extensionFor(normalized, '');
    const placeholderName = `missing.${ext}`;
    const placeholderPath = `/legacy/assets/${placeholderName}`;
    await fs.mkdir(publicRoot, { recursive: true });
    try { await fs.access(path.join(publicRoot, placeholderName)); } catch {
      const data = ext === 'css' || ext === 'js'
        ? Buffer.from('', 'utf8')
        : Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
      await fs.writeFile(path.join(publicRoot, placeholderName), data);
    }
    cache.set(normalized, placeholderPath);
    return placeholderPath;
  }
}

async function localizeUrl(value, forceCss = false) {
  if (!isRemoteHttp(value)) return value;
  if (!forceCss && !isAssetUrl(value)) return value;
  return (await download(value, forceCss)) || value;
}

async function localizeHtml(html) {
  let out = html;

  // Localize stylesheet links first so font/CSS URLs can be followed recursively.
  out = await replaceAsync(out, /(<link\b[^>]*\brel=["']stylesheet["'][^>]*\bhref=["'])([^"']+)(["'])/gi, async (_m, a, url, c) => a + await localizeUrl(url, true) + c);
  out = await replaceAsync(out, /(<link\b[^>]*\bhref=["'])([^"']+)(["'][^>]*\brel=["']stylesheet["'])/gi, async (_m, a, url, c) => a + await localizeUrl(url, true) + c);

  // Localize asset URLs in attributes.
  out = await replaceAsync(out, /\b(src|href|data-src|data-lazy-src|data-original|poster|content)=(["'])([^"']+)\2/gi, async (_m, attr, q, value) => {
    return `${attr}=${q}${await localizeUrl(value)}${q}`;
  });

  // Localize URLs inside inline CSS and srcset attributes.
  out = await replaceAsync(out, /\burl\(\s*(["']?)([^"')]+)\1\s*\)/gi, async (_m, q, value) => {
    const local = await localizeUrl(value);
    return local === value ? _m : `url(${q}${local}${q})`;
  });
  out = await replaceAsync(out, /\bsrcset=(["'])([^"']+)\1/gi, async (_m, q, value) => {
    const parts = await Promise.all(value.split(',').map(async (part) => {
      const trimmed = part.trim();
      const match = trimmed.match(/^(\S+)(\s+.*)?$/);
      if (!match) return part;
      return `${await localizeUrl(match[1])}${match[2] || ''}`;
    }));
    return `srcset=${q}${parts.join(', ')}${q}`;
  });

  // Remove all executable scripts; keep JSON-LD metadata.
  out = out.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, (tag) => {
    if (/type=["']application\/ld\+json["']/i.test(tag)) return tag;
    return '';
  });
  out = out.replace(/<script\b[^>]*\/>/gi, '');

  // Remove remote prefetch/pingback declarations that can trigger extra requests.
  out = out.replace(/<link\b[^>]*\brel=["'](?:pingback|dns-prefetch)["'][^>]*>/gi, '');

  // The original removes its preloader overlay as soon as its scripts run.
  out = out.replace(/(<html\b[^>]*\bclass=["'])stm-site-preloader(["'])/i, '$1stm-site-preloader stm-site-loaded$2');

  // Make in-page navigation point at the local reconstruction.
  out = out.replace(/https:\/\/motors-plugin\.stylemixthemes\.com\/classified-one\//g, '/classified-one/');
  out = out.replace(/href="\/classified-one\/?"/g, 'href="/classified-one/"');
  out = out.replace(/href="\/"/g, 'href="/classified-one/"');

  return out;
}

async function replaceAsync(text, regex, replacer) {
  const matches = [...text.matchAll(regex)];
  let out = '';
  let last = 0;
  for (const match of matches) {
    out += text.slice(last, match.index);
    out += await replacer(match[0], ...match.slice(1));
    last = match.index + match[0].length;
  }
  return out + text.slice(last);
}

const stateStyle = `<style id="mcj-legacy-state-style">
.currency-switcher .stm-multiple-currency-wrap{position:relative}
.mc-currency-menu{display:none;position:absolute;left:0;top:100%;z-index:99999;min-width:150px;background:#fff;border:1px solid #dce2e6;box-shadow:0 8px 24px rgba(0,0,0,.18);padding:6px 0}
.mc-currency-menu.open{display:block}
.mc-currency-menu button{display:block;width:100%;border:0;background:transparent;text-align:left;padding:8px 14px;font:13px "Open Sans",Arial;color:#232628;cursor:pointer}
.mc-currency-menu button:hover,.mc-currency-menu button:focus{background:#153e4d;color:#fff;outline:0}
.stm_dynamic_listing_filter_nav li.mc-tab-open > a,.stm_dynamic_listing_filter_nav li.active > a{color:#1bc742}
.tab-pane.mc-tab-open{display:block !important}
</style>`;

const stateScript = `<script>
(function(){
  function currencyControl(){
    return document.querySelector('.currency-switcher .select2-selection--single') ||
      document.querySelector('.currency-switcher [role="combobox"]');
  }
  function currencyMenu(control){
    var wrap = control.closest('.stm-multiple-currency-wrap') || control.parentElement;
    var menu = wrap && wrap.querySelector('.mc-currency-menu');
    if(menu) return menu;
    menu = document.createElement('div');
    menu.className = 'mc-currency-menu';
    menu.setAttribute('role','listbox');
    ['Currency (USD)','EUR','GBP'].forEach(function(label){
      var b=document.createElement('button');
      b.type='button'; b.setAttribute('role','option'); b.textContent=label;
      b.addEventListener('click',function(ev){
        ev.stopPropagation();
        var rendered=control.querySelector('.select2-selection__rendered') || control;
        rendered.textContent=label;
        control.setAttribute('aria-expanded','false');
        menu.classList.remove('open');
      });
      menu.appendChild(b);
    });
    if(wrap) wrap.appendChild(menu);
    return menu;
  }
  function openCurrency(control){
    var menu=currencyMenu(control);
    menu.classList.add('open');
    control.setAttribute('aria-expanded','true');
  }
  function activateTab(tab){
    var tabs=tab.closest('[role="tablist"]');
    if(tabs){
      Array.prototype.forEach.call(tabs.querySelectorAll('[role="tab"]'),function(other){
        other.setAttribute('aria-expanded','false');
        other.setAttribute('aria-selected','false');
        var li=other.closest('li'); if(li) li.classList.remove('mc-tab-open');
      });
    }
    tab.setAttribute('aria-expanded','true');
    tab.setAttribute('aria-selected','true');
    var li=tab.closest('li'); if(li) li.classList.add('mc-tab-open');
    var id=tab.getAttribute('href') || tab.getAttribute('aria-controls');
    if(id && id.charAt(0)==='#'){
      var pane=document.querySelector(id);
      if(pane){
        var container=pane.closest('.tab-content');
        if(container){
          Array.prototype.forEach.call(container.querySelectorAll('.tab-pane'),function(p){
            p.classList.remove('active','in','mc-tab-open');
            p.style.display='none';
          });
        }
        pane.classList.add('active','in','mc-tab-open');
        pane.style.display='block';
      }
    }
  }
  document.addEventListener('click',function(event){
    var target=event.target;
    if(!target || !target.closest) return;
    var control=target.closest('.currency-switcher .select2-selection--single, .currency-switcher [role="combobox"]');
    if(control){
      event.preventDefault(); event.stopPropagation();
      var open=control.getAttribute('aria-expanded')==='true';
      if(open){
        control.setAttribute('aria-expanded','false');
        var m=control.closest('.stm-multiple-currency-wrap'); if(m){var menu=m.querySelector('.mc-currency-menu'); if(menu) menu.classList.remove('open');}
      } else openCurrency(control);
      return;
    }
    var tab=target.closest('[role="tab"]');
    if(tab){ event.preventDefault(); activateTab(tab); }
  },true);
  document.addEventListener('keydown',function(event){
    if(event.key!=='Enter' && event.key!==' ') return;
    var target=event.target;
    if(!target || !target.closest) return;
    var control=target.closest('.currency-switcher [role="combobox"]');
    if(control){ event.preventDefault(); control.click(); return; }
    var tab=target.closest('[role="tab"]');
    if(tab){ event.preventDefault(); activateTab(tab); }
  },true);
  function isMobileWidth(){
    return (window.innerWidth || document.documentElement.clientWidth || 1440) <= 767;
  }
  function syncCurrencyState(){
    var control=currencyControl();
    if(control && !control.hasAttribute('aria-expanded')) control.setAttribute('aria-expanded','false');
  }
  function syncResponsiveTabs(){
    var allCondition=document.querySelector('.stm_dynamic_listing_filter_nav li.active a[role="tab"]');
    var valueMyCar=document.querySelector('.stm_dynamic_listing_filter_nav a[role="tab"][href*="value-my-car"]');
    if(!allCondition || !valueMyCar) return;
    if(isMobileWidth()){
      allCondition.setAttribute('aria-expanded','false');
      valueMyCar.removeAttribute('aria-expanded');
    } else {
      allCondition.removeAttribute('aria-expanded');
      valueMyCar.setAttribute('aria-expanded','false');
    }
  }
  function syncInitialState(){ syncCurrencyState(); syncResponsiveTabs(); }
  syncInitialState();
  document.addEventListener('DOMContentLoaded', syncInitialState);
  window.addEventListener('load', syncInitialState);
  window.addEventListener('resize', syncResponsiveTabs);
  if(window.matchMedia){
    var mobileQuery=window.matchMedia('(max-width: 767px)');
    if(mobileQuery.addEventListener) mobileQuery.addEventListener('change', syncResponsiveTabs);
    else if(mobileQuery.addListener) mobileQuery.addListener(syncResponsiveTabs);
  }
})();
</script>`;

const MCJ_BRAND = 'MiCarroYa';

const mcjDictionary = {
  'Currency (USD)': 'Moneda (USD)',
  'Dealer Profile': 'Concesionarios',
  'Seller Profile': 'Vendedores',
  'Mon - Sat 8.00 - 18.00': 'Lun - Sáb 8:00 - 18:00',
  'Add your item': 'Publica tu vehículo',
  'Login or E-mail': 'Usuario o correo',
  'Password': 'Contraseña',
  'Remember me': 'Recordarme',
  'Forgot Password': '¿Olvidaste tu contraseña?',
  'Login': 'Ingresar',
  'Sign Up': 'Registrarse',
  'Send password': 'Enviar contraseña',
  'Enter login or E-mail': 'Ingresa usuario o correo',
  'Enter password': 'Ingresa tu contraseña',
  'Home': 'Inicio',
  'Classic': 'Clásico',
  'Luxury': 'Lujo',
  'Rental': 'Alquiler',
  'Motorcycles': 'Motos',
  'EV Dealership': 'Concesionario EV',
  'Dealer One': 'Concesionario Uno',
  'Dealer Two': 'Concesionario Dos',
  'Classified One': 'Clasificados Uno',
  'Classified Two': 'Clasificados Dos',
  'Classified Three': 'Clasificados Tres',
  'Inventory': 'Inventario',
  'Modern Inventory': 'Inventario moderno',
  'Modern Card Skin': 'Tarjeta moderna',
  'Elegant Card Skin': 'Tarjeta elegante',
  'Compcat Card Skin': 'Tarjeta compacta',
  'Luxury Card Skin': 'Tarjeta de lujo',
  'Modular Inventory': 'Inventario modular',
  'Compact Card Skin': 'Tarjeta compacta',
  'Default Inventory': 'Inventario por defecto',
  'Inventory Grid View': 'Inventario en cuadrícula',
  'Listing View': 'Vista de listado',
  'Sold Inventory': 'Inventario vendido',
  'Listing': 'Listados',
  'Classic Style': 'Estilo clásico',
  'Modern Style': 'Estilo moderno',
  'Mosaic Style': 'Estilo mosaico',
  'Carousel Style': 'Estilo carrusel',
  'Default Listing': 'Listado por defecto',
  'Classical Style': 'Estilo clásico',
  'Mosaic Gallery': 'Galería mosaico',
  'Carousel Gallery': 'Galería carrusel',
  'Pricing': 'Precios',
  'Pages': 'Páginas',
  'Contact Us': 'Contáctanos',
  'About Us': 'Nosotros',
  'Blog': 'Blog',
  'Dealers': 'Concesionarios',
  'Trending': 'Tendencias',
  'All makes': 'Todas las marcas',
  'New Cars': 'Carros nuevos',
  'Top Makes': 'Marcas principales',
  'Top Vehicles': 'Vehículos principales',
  'Weekly Trend': 'Tendencia semanal',
  'All Makes': 'Todas las marcas',
  'Used Cars': 'Carros usados',
  'Calculators': 'Calculadoras',
  'Loan Calculators': 'Calculadoras de préstamos',
  'Leasing Calculators': 'Calculadoras de arrendamiento',
  'Import Car Calculator': 'Calculadora de importación',
  'Insurance Calculator': 'Calculadora de seguros',
  'Vehicle Available': 'Vehículos disponibles',
  'All condition': 'Todas las condiciones',
  'Certified Used': 'Certificado usado',
  'New': 'Nuevo',
  'Used': 'Usado',
  'Value my car': 'Valora mi carro',
  'Value my Car': 'Valora mi carro',
  'Select Make': 'Selecciona la marca',
  'Select Model': 'Selecciona el modelo',
  'Max Price': 'Precio máximo',
  'Cars': 'Carros',
  'Show all Makes': 'Ver todas las marcas',
  'Browse by': 'Explora por',
  'Make': 'Marca',
  'Show all Bodies': 'Ver todas las carrocerías',
  'Body': 'Carrocería',
  'Compact': 'Compacto',
  'Convertible': 'Convertible',
  'Coupe': 'Cupé',
  'Hatchback': 'Hatchback',
  'Minivan': 'Miniván',
  'Off-Road': 'Todoterreno',
  'Pickups': 'Camionetas',
  'Sedan': 'Sedán',
  'Sport Cars': 'Deportivos',
  'SUV': 'SUV',
  'Wagon': 'Familiar',
  'New/Used Cars': 'Carros nuevos y usados',
  'Sale items': 'En venta',
  'Popular items': 'Populares',
  'Recent items': 'Recientes',
  'Featured items': 'Destacados',
  'Manual': 'Manual',
  'Automatic': 'Automático',
  'Special': 'Especial',
  'Sold': 'Vendido',
  'Show All': 'Ver todo',
  'Call Us': 'Llámanos',
  'cars for sale': 'carros en venta',
  'visitors per day': 'visitantes por día',
  'dealer reviews': 'reseñas de concesionarios',
  'verified dealers': 'concesionarios verificados',
  'News & Reviews': 'Noticias y reseñas',
  'Video': 'Video',
  'Sticky Post': 'Entrada fija',
  'No Comments': 'Sin comentarios',
  'Help': 'Ayuda',
  'Request car price': 'Solicitar precio del carro',
  'Home page': 'Página de inicio',
  'Name': 'Nombre',
  'Email': 'Correo',
  'Phone': 'Teléfono',
  'Request': 'Solicitar',
  'Schedule a Test Drive': 'Agendar una prueba de manejo',
  'Best time': 'Mejor hora',
  'Offer Price': 'Precio ofrecido',
  'Trade price': 'Precio de permuta',
  'Trade in': 'Permuta',
  'Car Information': 'Información del carro',
  'Add your car details': 'Agrega los datos de tu carro',
  'Car Condition': 'Estado del carro',
  'Contact details': 'Datos de contacto',
  'Your contact details': 'Tus datos de contacto',
  'Model': 'Modelo',
  'Year': 'Año',
  'Transmission': 'Transmisión',
  'Mileage': 'Kilometraje',
  'VIN': 'VIN',
  'Upload your car Photos': 'Sube fotos de tu carro',
  'Choose file...': 'Elegir archivo...',
  'Provide a hosted video url of your car': 'Proporciona la URL de un video de tu carro',
  'Exterior color': 'Color exterior',
  'Interior color': 'Color interior',
  'Owner': 'Propietario',
  'Save and continue': 'Guardar y continuar',
  'What is the Exterior Condition?': '¿Cuál es el estado exterior?',
  'Extra clean': 'Impecable',
  'Clean': 'Limpio',
  'Average': 'Promedio',
  'Below Average': 'Por debajo del promedio',
  "I don't know": 'No lo sé',
  'What is the Interior Condition?': '¿Cuál es el estado interior?',
  'Has vehicle been in accident': '¿El vehículo ha estado en un accidente?',
  'Yes': 'Sí',
  'No': 'No',
  'First name*': 'Nombre*',
  'Last name*': 'Apellido*',
  'Email Address*': 'Correo electrónico*',
  'Phone number*': 'Número de teléfono*',
  'Comments': 'Comentarios',
  'By submitting this form, you will be requesting trade-in value at no obligation and will be contacted within 48 hours by a sales representative.': 'Al enviar este formulario solicitarás el valor de permuta sin compromiso y un asesor comercial te contactará en un plazo de 48 horas.',
  'Mail successfully sent': 'Correo enviado correctamente',
  'Listing statistics for:': 'Estadísticas del listado para:',
  'Last week': 'Última semana',
  'Last 30 days': 'Últimos 30 días',
  'Listing views': 'Vistas del listado',
  'Phone number views': 'Vistas del número de teléfono',
  'Compare': 'Comparar',
  'Close': 'Cerrar',
  'Save Selected': 'Guardar seleccionados',
  'View compared items': 'Ver artículos comparados',
  'January': 'Enero',
  'February': 'Febrero',
  'March': 'Marzo',
  'April': 'Abril',
  'May': 'Mayo',
  'June': 'Junio',
  'July': 'Julio',
  'August': 'Agosto',
  'September': 'Septiembre',
  'October': 'Octubre',
  'November': 'Noviembre',
  'December': 'Diciembre',
  'Sun': 'Dom',
  'Mon': 'Lun',
  'Tue': 'Mar',
  'Wed': 'Mié',
  'Thu': 'Jue',
  'Fri': 'Vie',
  'Sat': 'Sáb',
  'Sign In': 'Iniciar sesión',
  'You can use these credentials for demo testing:': 'Puedes usar estas credenciales para la prueba de demostración:',
  'Dealer:': 'Concesionario:',
  'User:': 'Usuario:',
  'First Name': 'Nombre',
  'Last Name': 'Apellido',
  'Phone number': 'Número de teléfono',
  'I have a WhatsApp account with this number': 'Tengo una cuenta de WhatsApp con este número',
  'Email *': 'Correo *',
  'Login *': 'Usuario *',
  'Password *': 'Contraseña *',
  'I accept the terms of the': 'Acepto los términos del',
  'service': 'servicio',
  'As Dealer': 'Como concesionario',
  'Login/Register': 'Ingresar/Registrarse',
  'The page you are looking for does not exist': 'La página que buscas no existe',
  'Home Page': 'Página de inicio',
  'Drive Your Dream': 'Conduce tu sueño',
  'Explore our premium selection of luxury cars. Find the perfect blend of elegance and performance.': 'Explora nuestra selección premium de autos de lujo. Encuentra el equilibrio perfecto entre elegancia y rendimiento.',
  'Tesla Model S: Top Secret Car Collector’s Garage': 'Tesla Model S: el garaje secreto de un coleccionista',
  'The 2017 Ford F-150 Raptor – A First Look': 'Ford F-150 Raptor 2017 – Primera mirada',
  'How The Tesla Model X’s Falcon Doors Handle A Tight Parking Space': 'Cómo las puertas Falcon del Tesla Model X se adaptan a un espacio estrecho'
};

const mcjStyle = `<style id="mcj-refine-style">
/* ===== MCJ refine 2: one slim top bar + one slim header row ===== */
#top-bar{position:relative;z-index:1001}
#wrapper #top-bar{display:block!important}
#wrapper .header-listing,
#wrapper .header-listing.stm-fixed,
#wrapper .header-listing.stm-fixed-invisible,
#wrapper .header-listing.listing-nontransparent-header{position:relative!important;top:auto!important;z-index:1000!important;padding:9px 0!important}
#wrapper #header .header-listing.stm-fixed{padding:9px 0!important}
/* top bar: single row, vertically centred */
#top-bar .top-bar-wrapper{display:flex!important;flex-wrap:nowrap!important;align-items:center!important;gap:18px!important;padding:7px 0 6px!important}
#top-bar .top-bar-wrapper>*{float:none!important;margin-top:0!important;margin-bottom:0!important}
#top-bar .top-bar-wrapper .currency-switcher{order:1;flex:0 0 auto}
#top-bar .top-bar-wrapper .top-bar-info-wrap{display:none!important}
#top-bar .top-bar-wrapper .top-bar-menu-wrap{order:3;flex:0 0 auto;margin-left:auto}
#top-bar .top-bar-wrapper .top-bar-socials{order:4;flex:0 0 auto}
#top-bar .top-bar-menu-wrap{display:flex!important;align-items:center!important;gap:12px!important}
#wrapper #top-bar .top_bar_menu{display:block!important;margin:0!important;flex:0 0 auto;white-space:nowrap}
#top-bar .top_bar_menu ul{white-space:nowrap}
#top-bar .top_bar_menu ul li{margin-right:22px!important}
#top-bar .mcj-topbar-tools{margin-left:0!important}
/* header: logo | nav | actions on one line */
#wrapper .header-listing .header-inner-content{display:flex!important;align-items:center!important;justify-content:space-between!important;gap:26px!important;min-height:50px}
#wrapper .header-listing .header-inner-content:before,#wrapper .header-listing .header-inner-content:after,
#wrapper .header-listing .listing-service-right:before,#wrapper .header-listing .listing-service-right:after,
#wrapper .header-listing .listing-right-actions:before,#wrapper .header-listing .listing-right-actions:after{display:none!important;content:none!important}
#wrapper .header-listing .listing-logo-main{float:none!important;margin:0!important;flex:0 0 auto}
#wrapper .header-listing .listing-service-right{float:none!important;display:flex!important;align-items:center!important;justify-content:flex-end!important;gap:24px!important;width:auto!important;flex:1 1 auto;min-width:0;margin:0!important}
#wrapper .header-listing .listing-menu{order:1;float:none!important;display:flex!important;align-items:center;justify-content:flex-end;margin:0!important;width:auto!important;flex:0 1 auto;white-space:nowrap;text-align:right}
#wrapper .header-listing .listing-menu>li{float:none!important;margin:0 24px 0 0!important;white-space:nowrap}
#wrapper .header-listing .listing-menu>li:last-child{margin-right:0!important}
#wrapper .header-listing .listing-right-actions{order:2;float:none!important;display:flex!important;align-items:center!important;margin:0!important;flex:0 0 auto}
#wrapper .header-listing .listing-right-actions>div{float:none!important}
#wrapper .header-listing .listing-right-actions>.pull-right{display:flex;align-items:center}
#wrapper .header-listing .listing_add_cart{float:none!important;margin:0!important}
#wrapper .header-listing .listing_add_cart div{margin:0!important}
#wrapper .header-listing .listing-right-actions .lOffer-account-unit{margin:0 14px 0 0!important}
#wrapper .header-listing .listing-right-actions .lOffer-account{margin:0!important}
#wrapper .header-listing .listing-right-actions .lOffer-compare{margin:0!important}
#wrapper .header-listing .listing-right-actions .lOffer-compare{margin-left:4px!important}
.bloglogo.mcj-wordmark{display:inline-flex;align-items:center;font-family:Epilogue,Montserrat,Arial,sans-serif;font-weight:700;font-size:30px;line-height:1;letter-spacing:-.6px;color:#fff!important;text-decoration:none!important;white-space:nowrap}
.bloglogo.mcj-wordmark:hover,.bloglogo.mcj-wordmark:focus{color:#1bc742!important}
.mcj-error-logo{display:inline-block;font-family:Epilogue,Montserrat,Arial,sans-serif;font-weight:700;font-size:34px;letter-spacing:-.6px;color:#fff;text-decoration:none}
.mcj-topbar-tools{display:inline-flex;align-items:center;gap:8px;margin-left:14px;vertical-align:middle}
#top-bar .mcj-lang-toggle{display:inline-flex;align-items:center;gap:4px;border:1px solid rgba(255,255,255,.35);background:transparent!important;color:#fff;font-family:"Open Sans",Arial,sans-serif;font-size:10px;line-height:1.2;text-transform:uppercase;letter-spacing:.3px;padding:3px 8px;border-radius:2px;cursor:pointer;white-space:nowrap;box-shadow:none!important}
.mcj-lang-toggle{display:inline-flex;align-items:center;gap:4px;border:1px solid rgba(255,255,255,.35);background:transparent!important;color:#fff!important;font-family:"Open Sans",Arial,sans-serif;font-size:10px;line-height:1.2;text-transform:uppercase;letter-spacing:.3px;padding:3px 8px;border-radius:2px;cursor:pointer;white-space:nowrap;box-shadow:none!important}
.mcj-lang-toggle:hover,.mcj-lang-toggle:focus{border-color:#1bc742;outline:0}
.mcj-lang-toggle .mcj-lang{opacity:.55}
.mcj-lang-toggle .mcj-lang.is-active{opacity:1;font-weight:700;color:#1bc742}
.mcj-lang-toggle .mcj-lang-sep{opacity:.45}
#top-bar .mcj-bought-btn{display:inline-block;background:#1bc742;color:#fff!important;font-family:"Open Sans",Arial,sans-serif;font-size:10px;line-height:1.2;text-transform:uppercase;letter-spacing:.3px;padding:4px 9px;border-radius:2px;text-decoration:none!important;white-space:nowrap}
.mcj-bought-btn{display:inline-block;background:#1bc742;color:#fff!important;font-family:"Open Sans",Arial,sans-serif;font-size:10px;line-height:1.2;text-transform:uppercase;letter-spacing:.3px;padding:4px 9px;border-radius:2px;text-decoration:none!important;white-space:nowrap}
#top-bar .mcj-bought-btn:hover,#top-bar .mcj-bought-btn:focus{background:#15a835;color:#fff!important}
.mcj-author-lang{margin-top:18px;display:flex;justify-content:center}
#mcj-hero{position:relative;width:100vw;margin-left:calc(50% - 50vw);height:calc(100vh - 110px);min-height:560px;background-image:url('/images/luxury-hero-desktop.jpg');background-position:center center;background-size:cover;background-repeat:no-repeat;box-shadow:100px -100px 5000px 200px #000 inset;display:flex;align-items:flex-end;overflow:hidden;z-index:1}
#mcj-hero .mcj-hero-inner{width:100%;max-width:1240px;margin:0 auto;padding:0 15px 190px}
#mcj-hero .mcj-hero-title{font-family:Epilogue,Montserrat,Arial,sans-serif;font-weight:400;font-size:50px;line-height:50px;color:#e9e9e9;margin:0 0 12px}
#mcj-hero .mcj-hero-text p{font-family:Montserrat,Arial,sans-serif;font-weight:300;font-size:20px;line-height:1.5;color:#fff;margin:0;max-width:640px}
@media (max-width:1199px){
  #top-bar .currency-switcher,#top-bar .top-bar-socials{display:none!important}
  #wrapper .header-listing .listing-menu>li{margin-right:14px!important}
  #wrapper .header-listing .listing-menu>li>a{font-size:12px!important}
  #wrapper .header-listing .listing-service-right{gap:14px!important}
  #wrapper .header-listing .header-inner-content{gap:16px!important}
  #top-bar .mcj-lang-toggle,#top-bar .mcj-bought-btn{font-size:9px}
  /* shrink the header call to action to its icon so the nav fits */
  #wrapper .header-listing .listing_add_cart div{width:38px;height:38px;border-radius:50%;padding:0!important;text-indent:-9999px;background:#1bc742;opacity:1}
  #wrapper .header-listing .listing_add_cart div i{text-indent:0;top:9px;left:9px;font-size:17px;color:#fff}
}
@media (max-width:991px){
  #wrapper #top-bar{display:block!important;position:relative;z-index:1001}
  .stm-layout-header-listing #wrapper #header .header-listing,
  .stm-layout-header-listing #wrapper #header .header-listing.stm-fixed{padding:9px 0!important}
  #top-bar .top-bar-wrapper{justify-content:flex-end!important;padding:6px 0 5px!important}
  #top-bar .top-bar-menu-wrap{width:100%!important;justify-content:flex-end!important;margin-left:0!important}
  #wrapper .header-listing .listing-menu{display:none!important}
  #wrapper .header-listing .listing-service-right{flex:0 0 auto}
}
@media (max-width:600px){
  #wrapper #top-bar .top_bar_menu{display:none!important}
  #wrapper .header-listing .listing-right-actions .lOffer-compare{display:none!important}
}
@media (max-width:767px){
  .bloglogo.mcj-wordmark{font-size:24px}
  #mcj-hero{background-image:url('/images/luxury-hero-mobile.jpg');height:calc(100vh - 132px);min-height:480px}
  #mcj-hero .mcj-hero-inner{padding:0 17px 170px}
  #mcj-hero .mcj-hero-title{font-size:24px;line-height:1.2}
  #mcj-hero .mcj-hero-text p{font-size:16px}
}
</style>`;

const mcjScript = `<script>
(function(){
  var ES = ${JSON.stringify(mcjDictionary)};
  var qualifiers = { 'New': 'Nuevo', 'Used': 'Usado', 'Certified Used': 'Certificado usado' };
  var lang = 'es';
  try { var saved = localStorage.getItem('mcj-lang'); if (saved === 'es' || saved === 'en') lang = saved; } catch (e) {}
  var textOriginals = new WeakMap();
  var attrOriginals = new WeakMap();

  function translateCore(value, to){
    if (to !== 'es' || !value) return value;
    if (Object.prototype.hasOwnProperty.call(ES, value)) return ES[value];
    var match = value.match(/^(Certified Used|New|Used)\\s+([\\s\\S]+)$/);
    if (match) return qualifiers[match[1]] + ' ' + match[2];
    match = value.match(/^(\\d+)\\s+more\\s+photo(s)?$/i);
    if (match) return match[1] + ' foto' + (match[2] ? 's' : '') + ' más';
    return value;
  }

  function applyText(node){
    var original = textOriginals.get(node);
    if (typeof original !== 'string') { textOriginals.set(node, node.nodeValue); original = node.nodeValue; }
    var parts = original.match(/^(\\s*)([\\s\\S]*?)(\\s*)$/);
    if (!parts || !parts[2]) return;
    var next = parts[1] + translateCore(parts[2], lang) + parts[3];
    if (node.nodeValue !== next) node.nodeValue = next;
  }

  function applyAttrs(el){
    var original = attrOriginals.get(el);
    if (!original) { original = {}; attrOriginals.set(el, original); }
    ['placeholder','title','aria-label'].forEach(function(attr){
      if (!el.hasAttribute(attr)) return;
      if (!(attr in original)) original[attr] = el.getAttribute(attr);
      var next = translateCore(original[attr], lang);
      if (el.getAttribute(attr) !== next) el.setAttribute(attr, next);
    });
    if (el.tagName === 'INPUT' && (el.type === 'submit' || el.type === 'button')) {
      if (!('value' in original)) original.value = el.value;
      var val = translateCore(original.value, lang);
      if (el.value !== val) el.value = val;
    }
  }

  var SKIP = 'script,style,noscript,svg,[data-mcj-no-i18n]';
  function walk(root, textFn, attrFn){
    if (!root) return;
    if (root.nodeType === 3) { textFn(root); return; }
    if (root.nodeType !== 1) return;
    if (root.closest && root.closest(SKIP)) return;
    attrFn(root);
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: function(node){
        var parent = node.parentElement;
        if (!parent || (parent.closest && parent.closest(SKIP))) return NodeFilter.FILTER_REJECT;
        if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    while (walker.nextNode()) textFn(walker.currentNode);
    if (root.querySelectorAll) {
      Array.prototype.forEach.call(root.querySelectorAll('[placeholder],[title],[aria-label],input[type="submit"],input[type="button"]'), attrFn);
    }
  }

  function applyLanguage(){
    walk(document.body, applyText, applyAttrs);
    document.documentElement.lang = lang;
    Array.prototype.forEach.call(document.querySelectorAll('.mcj-lang-toggle'), function(toggle){
      toggle.setAttribute('data-mcj-lang', lang);
      toggle.setAttribute('aria-pressed', lang === 'en' ? 'true' : 'false');
      Array.prototype.forEach.call(toggle.querySelectorAll('[data-mcj-lang-label]'), function(part){
        part.classList.toggle('is-active', part.getAttribute('data-mcj-lang-label') === lang);
      });
    });
  }

  function setLanguage(next){
    lang = next === 'en' ? 'en' : 'es';
    try { localStorage.setItem('mcj-lang', lang); } catch (e) {}
    applyLanguage();
  }

  document.addEventListener('click', function(event){
    var toggle = event.target && event.target.closest ? event.target.closest('.mcj-lang-toggle') : null;
    if (!toggle) return;
    event.preventDefault();
    setLanguage(lang === 'es' ? 'en' : 'es');
  });

  applyLanguage();
  document.addEventListener('DOMContentLoaded', applyLanguage);
  window.addEventListener('load', applyLanguage);

  if (window.MutationObserver) {
    var observer = new MutationObserver(function(mutations){
      mutations.forEach(function(mutation){
        Array.prototype.forEach.call(mutation.addedNodes || [], function(node){
          if (node.nodeType === 1) walk(node, applyText, applyAttrs);
        });
      });
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }
})();
</script>`;

function topbarTools() {
  return `<div class="mcj-topbar-tools" data-mcj-no-i18n>
	<button type="button" class="mcj-lang-toggle" aria-label="Cambiar idioma / Switch language">
		<span class="mcj-lang is-active" data-mcj-lang-label="es">Español</span><span class="mcj-lang-sep">-</span><span class="mcj-lang" data-mcj-lang-label="en">Inglés</span>
	</button>
	<a class="mcj-bought-btn" href="/classified-one/author/demo/">Ver artículos comprados</a>
</div>`;
}

function applyBranding(html, page) {
  let out = html;
  const title = page === 'home'
    ? `${MCJ_BRAND} | Compra y vende tu carro`
    : page === 'author'
      ? `Página no encontrada | ${MCJ_BRAND}`
      : `${MCJ_BRAND} | Acceso`;
  out = out.replace(/<title>[\s\S]*?<\/title>/i, `<title>${title}</title>`);
  out = out.replace(/Motors Classified Elementor/g, MCJ_BRAND);

  // Visible footer copyright (some captures contain stray closing anchors).
  out = out.replace(/<div class="copyright-text heading-font">[\s\S]*?<\/div>/i,
    `<div class="copyright-text heading-font">Copyright © 2026. ${MCJ_BRAND} - Todos los derechos reservados.</div>`);

  // Header logo image -> text wordmark.
  out = out.replace(/<a class="bloglogo" href="([^"]*)">\s*<img[^>]*>\s*<\/a>/i,
    (_m, href) => `<a class="bloglogo mcj-wordmark" href="${href}" data-mcj-no-i18n aria-label="${MCJ_BRAND}">${MCJ_BRAND}</a>`);

  // Author/404 header logo image -> text wordmark.
  out = out.replace(/(<a href="[^"]*" title="Home">)\s*<img[^>]*>\s*(<\/a>)/i,
    (_m, open, close) => `${open}<span class="mcj-error-logo" data-mcj-no-i18n>${MCJ_BRAND}</span>${close}`);

  return out;
}

function injectTopbarTools(html) {
  if (!html.includes('top-bar-menu-wrap')) return html;
  return html.replace(/(<div class="pull-right top-bar-menu-wrap">[\s\S]*?<\/ul>\s*<\/div>)/i,
    (match) => `${match}\n${topbarTools()}`);
}

function injectAuthorLanguage(html) {
  if (!html.includes('mcj-wordmark') && !html.includes('mcj-error-logo')) return html;
  if (html.includes('mcj-topbar-tools')) return html;
  if (!html.includes('class="dp-in"')) return html;
  return html.replace(/(<div class="dp-in">)/i, `$1
	<div class="mcj-author-lang" data-mcj-no-i18n>
		<button type="button" class="mcj-lang-toggle" aria-label="Cambiar idioma / Switch language">
			<span class="mcj-lang is-active" data-mcj-lang-label="es">Español</span><span class="mcj-lang-sep">-</span><span class="mcj-lang" data-mcj-lang-label="en">Inglés</span>
		</button>
	</div>`);
}

const luxuryHero = `<section id="mcj-hero" aria-label="MiCarroYa">
	<div class="mcj-hero-inner">
		<div class="mcj-hero-copy">
			<h2 class="mcj-hero-title">Drive Your Dream</h2>
			<div class="mcj-hero-text"><p>Explore our premium selection of luxury cars. Find the perfect blend of elegance and performance.</p></div>
		</div>
	</div>
</section>`;

function replaceHero(html) {
  return html.replace(/<section\b[^>]*elementor-element-2f15849[\s\S]*?<\/section>/i, luxuryHero);
}

function addStateSupport(html) {
  if (!/^\s*<!doctype html>/i.test(html)) html = `<!DOCTYPE html>\n${html}`;
  let out = html.replace(/<html\b([^>]*)>/i, (_m, attrs) => `<html${attrs.replace(/\blang=["'][^"']*["']/i, '')} lang="es">`);
  out = out.replace('</head>', `${stateStyle}\n${mcjStyle}\n</head>`);
  if (!out.includes('</body>')) out += '\n';
  return out.replace('</body>', `${stateScript}\n${mcjScript}\n</body>`);
}

async function main() {
  await fs.mkdir(rawRoot, { recursive: true });
  const preserved = [
    'author-trader.html',
    'add-car.html',
    'loginregister.html',
  ];
  for (const name of preserved) {
    const src = path.join(legacyRoot, name);
    const dst = path.join(rawRoot, name);
    try {
      await fs.access(dst);
    } catch {
      await fs.copyFile(src, dst);
    }
  }

  for (const item of outputs) {
    let html = await fs.readFile(item.input, 'utf8');
    html = await localizeHtml(html);
    html = applyBranding(html, item.page);
    html = injectTopbarTools(html);
    html = injectAuthorLanguage(html);
    if (item.hero) html = replaceHero(html);
    if (html.includes('elementor-element-2f15849')) console.warn(`${path.basename(item.output)}: hero section was not replaced`);
    html = addStateSupport(html);
    await fs.mkdir(path.dirname(item.output), { recursive: true });
    await fs.writeFile(item.output, html);
    console.log(`${path.basename(item.output)}: ${html.length} chars`);
  }
  console.log(`assets downloaded: ${cache.size}`);
  if (failed.size) console.log(`assets failed: ${failed.size}`);
}

await main();
