import { defineConfig } from 'vite';
import { offlineFiles } from './tools/vite/offlineFiles.ts';

export default defineConfig({
  // Relative asset URLs work on any static host path and inside the phone apps.
  base: './',
  // Not Vite's default 5173: service workers from other local projects can hijack that origin.
  server: { port: 5317, strictPort: true },
  preview: { port: 4173, strictPort: true },
  plugins: [offlineFiles()],
  build: {
    target: 'es2022',
    // The engine is one large, necessary chunk; its size is tracked in docs/testing instead.
    chunkSizeWarningLimit: 1500,
    rolldownOptions: {
      input: { index: 'index.html', sw: 'src/offline/serviceWorker.ts' },
      output: {
        // The service worker needs a fixed name, and a place from which it covers the whole game.
        entryFileNames: ({ name }) => (name === 'sw' ? 'sw.js' : 'assets/[name]-[hash].js'),
      },
    },
  },
});
