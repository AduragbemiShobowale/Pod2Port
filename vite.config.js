import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import { splashHTML } from './src/brand/loader.js';

// writes the brand splash straight into each page, so it shows before any script loads
const splash = {
  name: 'p2p-splash',
  transformIndexHtml(html) {
    return html.replace(/<!--p2p-splash:(.*?)-->/, (_, cap) => splashHTML(cap).replace('<div class="p2p-splash"', '<div id="p2p-boot" class="p2p-splash"'));
  },
};

export default defineConfig({
  plugins: [react(), splash],
  build: {
    rollupOptions: {
      input: {
        site: resolve(__dirname, 'index.html'),
        app: resolve(__dirname, 'app/index.html'),
      },
    },
    chunkSizeWarningLimit: 900,
  },
});
