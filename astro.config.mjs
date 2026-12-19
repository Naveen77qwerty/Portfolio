// @ts-check
import { defineConfig } from 'astro/config';

import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

// Particle Study's own copy of three.js (and its addons) lives in src/vendor/three.
const three = (p) => fileURLToPath(new URL(`./src/vendor/three/${p}`, import.meta.url));

// https://astro.build/config
export default defineConfig({
  integrations: [react()],

  vite: {
    plugins: [tailwindcss()],
    resolve: {
      alias: [
        { find: /^three\/addons\//, replacement: three('addons/') },
        { find: /^three$/, replacement: three('three.module.js') },
      ],
    },
  }
});