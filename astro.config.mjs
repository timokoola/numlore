import { defineConfig } from 'astro/config';
import tailwind from '@astrojs/tailwind';
import cloudflare from '@astrojs/cloudflare';

export default defineConfig({
  site: 'https://numlore.com',
  output: 'hybrid',
  adapter: cloudflare({
    imageService: 'compile',
    platformProxy: { enabled: true },
    // Factory #445: /systems/* is fully prebuilt. Keep it out of the Pages
    // Function so Pages itself 308s /systems/major -> /systems/major/ (the
    // auto exclude list is capped at 100 rules and does not reach it).
    routes: { extend: { exclude: [{ pattern: '/systems/*' }] } },
  }),
  integrations: [tailwind({ applyBaseStyles: false })],
  build: {
    inlineStylesheets: 'auto',
  },
});
