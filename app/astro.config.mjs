import { defineConfig } from 'astro/config';
import node from '@astrojs/node';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  trailingSlash: 'ignore',
  // La barra de desarrollo inyecta scripts inline que rompen la CSP del sitio.
  devToolbar: { enabled: false },
  vite: {
    plugins: [tailwindcss()],
    build: {
      // Astro 5 inlinea los scripts menores a este límite como
      // <script type="module"> dentro del HTML. La CSP del sitio usa
      // `script-src 'self'`, así que esos scripts quedarían bloqueados.
      // Con 0 se emiten como archivos /_astro/*.js y la CSP se mantiene estricta.
      assetsInlineLimit: 0,
    },
  },
});
