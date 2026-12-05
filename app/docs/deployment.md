# Guía de despliegue (VPS + Nginx + systemd)

MiCarroYa es una sola aplicación Astro (Node SSR) que atiende tres superficies
según la cabecera `Host`:

| Dominio | Superficie | Contenido |
|---|---|---|
| `micarroya.xatrix.co` | pública | catálogo, fichas, vender, legales |
| `admin.micarroya.xatrix.co` | negocio | panel del Dueño/equipo |
| `dev.micarroya.xatrix.co` | desarrollo | consola del Super Admin |

Las tres apuntan al mismo proceso Node; el `middleware.ts` decide la superficie
por `Host` y aplica `noindex`/`no-store` en admin y dev.

---

## 0. Qué se puede publicar ya

El **sitio público funciona sin Supabase** porque el catálogo se lee de
`app/data/inventory.master.json` y `app/data/media.json`. Se puede desplegar
para visualizar:

- Portada, catálogo, fichas de vehículo, servicios, legales, contacto, 404.
- ES en `/` y EN en `/en/...`.
- Sitemap, `robots.txt`, JSON-LD, hreflang y OG.

Quedan limitados hasta configurar Supabase:

- El formulario de `/vender` muestra el aviso de WhatsApp (no hay cuentas).
- El login del panel admin muestra “no configurado”.
- No hay persistencia de solicitudes, leads ni auditoría.

---

## 1. Requisitos del servidor

- VPS Contabo con Hestia (o Nginx puro).
- Node.js 22 LTS (mínimo 20.3+; el proyecto se construyó con Node 24).
- Nginx.
- Certificados TLS (Let's Encrypt o los de Hestia).
- Acceso SSH y DNS/Cloudflare.

Verificar:

```bash
node -v      # v22.x o superior
npm -v
nginx -v
```

---

## 2. DNS

Crear en Cloudflare (o el proveedor de DNS):

| Tipo | Nombre | Valor |
|---|---|---|
| A | `micarroya` | IP del VPS |
| A | `admin.micarroya` | IP del VPS |
| A | `dev.micarroya` | IP del VPS |

- [ ] Los tres subdominios resuelven al VPS (`nslookup`).
- [ ] Si Cloudflare está en modo proxy, usar SSL **Full (strict)** y un
      certificado de origen válido.

---

## 3. Usuario y directorio

```bash
sudo useradd --system --create-home --shell /usr/sbin/nologin micarroya
sudo mkdir -p /var/www/micarroya
sudo chown -R micarroya:micarroya /var/www/micarroya
sudo -u micarroya git clone https://github.com/7453Lobox/MiCarroYa.git /var/www/micarroya
```

El código queda en `/var/www/micarroya/app`.

---

## 4. Variables de entorno de producción

Crear `/var/www/micarroya/app/.env` (permisos `600`, dueño `micarroya`):

```env
NODE_ENV=production
PORT=4321

PUBLIC_SUPABASE_URL=https://TU-PROYECTO.supabase.co
PUBLIC_SUPABASE_ANON_KEY=...
PUBLIC_SUPABASE_BUCKET=vehicle-images
SUPABASE_SERVICE_ROLE_KEY=...

PUBLIC_SITE_URL=https://micarroya.xatrix.co
PUBLIC_ADMIN_URL=https://admin.micarroya.xatrix.co
PUBLIC_DEV_URL=https://dev.micarroya.xatrix.co
APP_ORIGIN=https://micarroya.xatrix.co
ADMIN_ORIGIN=https://admin.micarroya.xatrix.co
DEV_ORIGIN=https://dev.micarroya.xatrix.co

SESSION_SECRET=...
API_KEY_PEPPER=...
```

```bash
sudo chown micarroya:micarroya /var/www/micarroya/app/.env
sudo chmod 600 /var/www/micarroya/app/.env
```

> Para una primera publicación **solo de visualización**, se pueden dejar
> vacías las claves de Supabase. `SESSION_SECRET` sí debe existir.

---

## 5. Instalar y construir

```bash
cd /var/www/micarroya/app
sudo -u micarroya npm ci
sudo -u micarroya npm run check
sudo -u micarroya npm run build
```

El build genera `dist/server/entry.mjs` y copia `dist/client` a `dist/`.

---

## 6. Servicio systemd

`/etc/systemd/system/micarroya.service`:

```ini
[Unit]
Description=MiCarroYa (Astro SSR)
After=network.target

[Service]
Type=simple
User=micarroya
Group=micarroya
WorkingDirectory=/var/www/micarroya/app
EnvironmentFile=/var/www/micarroya/app/.env
ExecStart=/usr/bin/node dist/server/entry.mjs
Restart=on-failure
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=/var/www/micarroya/app

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now micarroya
sudo systemctl status micarroya
curl -sI http://127.0.0.1:4321/ | head
```

---

## 7. Nginx

Un archivo por dominio o uno con tres `server` blocks. Ejemplo para el sitio
público:

```nginx
server {
    listen 80;
    server_name micarroya.xatrix.co;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name micarroya.xatrix.co;

    ssl_certificate     /etc/letsencrypt/live/micarroya.xatrix.co/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/micarroya.xatrix.co/privkey.pem;

    # Hasta 12 fotos de 8 MB + documentos; el servidor limita a 48 MB.
    client_max_body_size 64m;

    location / {
        proxy_pass http://127.0.0.1:4321;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }
}
```

Repetir para `admin.micarroya.xatrix.co` y `dev.micarroya.xatrix.co`, cambiando
`server_name` y las rutas del certificado. Todos hacen `proxy_pass` al mismo
`127.0.0.1:4321`.

Puntos críticos:

- `proxy_set_header Host $host;` — el `middleware` resuelve la superficie por Host.
- `X-Forwarded-Proto $scheme` — cookies `Secure` correctas detrás de Nginx.
- `client_max_body_size 64m` — el formulario de venta acepta hasta 48 MB.

```bash
sudo nginx -t
sudo systemctl reload nginx
```

---

## 8. TLS

Con Certbot:

```bash
sudo certbot --nginx -d micarroya.xatrix.co \
  -d admin.micarroya.xatrix.co -d dev.micarroya.xatrix.co
```

Con Hestia: crear los tres sitios y emitir Let's Encrypt desde el panel,
apuntando el proxy al puerto 4321.

- [ ] HTTPS válido en los tres dominios.
- [ ] Renovación automática activa.

---

## 9. Verificación posterior al despliegue

```bash
# Sitio público
curl -sI https://micarroya.xatrix.co/ | head -20

# Admin responde noindex/no-store
curl -sI https://admin.micarroya.xatrix.co/admin/ | grep -iE 'x-robots|vary|cache-control'

# Redirección del host público hacia el admin
curl -sI https://micarroya.xatrix.co/admin/ | grep -i location

# Sitemap y robots
curl -s https://micarroya.xatrix.co/sitemap.xml | head
curl -s https://micarroya.xatrix.co/robots.txt
```

- [ ] `/`, `/vehiculos`, una ficha, `/vender`, `/en/sell` → 200.
- [ ] `/admin/` en el host público → 308 al dominio admin.
- [ ] Admin y dev devuelven `X-Robots-Tag: noindex`.
- [ ] Sin errores de CSP en la consola del navegador.

---

## 10. Actualizaciones

```bash
cd /var/www/micarroya
sudo -u micarroya git pull --ff-only
cd app
sudo -u micarroya npm ci
sudo -u micarroya npm run build
sudo systemctl restart micarroya
```

- [ ] Revisar `git status` antes de construir.
- [ ] No borrar `app/.env`.
- [ ] Mantener `dist/` fuera de Git (ya está en `.gitignore`).

---

## 11. Reversión

```bash
cd /var/www/micarroya
sudo -u micarroya git log --oneline -5
sudo -u micarroya git checkout <commit-anterior>
cd app && sudo -u micarroya npm ci && sudo -u micarroya npm run build
sudo systemctl restart micarroya
```

---

## 12. Notas

- `app/public/legacy/` pesa ~75 MB y se copia a `dist`; no es necesario para el
  sitio nuevo. Se puede excluir del despliegue cuando se confirme que nada lo
  referencia.
- El proceso escucha en `127.0.0.1:4321`; Nginx es el único expuesto.
- Firewall: permitir 22, 80 y 443; cerrar 4321 al exterior.
- Los logs del servicio están en `journalctl -u micarroya -f`.
