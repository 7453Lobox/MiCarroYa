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
  },
});
