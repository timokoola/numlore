import { defineConfig } from 'astro/config';
import tailwind from '@astrojs/tailwind';
import cloudflare from '@astrojs/cloudflare';

export default defineConfig({
  site: 'https://numlore.com',
  output: 'hybrid',
  adapter: cloudflare({
    imageService: 'compile',
    platformProxy: { enabled: true },
    // The auto exclude list is capped at 100 rules combined with includes.
    // /es/* fits in that window and Pages 308s the slashless form. /sv/*
    // sorts after the /n/* flood and is dropped, so slashless Swedish URLs
    // hit the Function and return 200. Name /sv/* here so it is appended
    // after the slice and the slice budget shrinks to stay at 100.
    routes: {
      extend: {
        exclude: [{ pattern: '/systems/*' }, { pattern: '/sv/*' }],
      },
    },
  }),
  integrations: [tailwind({ applyBaseStyles: false })],
  build: {
    inlineStylesheets: 'auto',
  },
});
