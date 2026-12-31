import { defineConfig } from 'vite';

export default defineConfig({
  // Relative asset URLs work on any static host path and inside a later Capacitor wrapper.
  base: './',
  // Not Vite's default 5173: service workers from other local projects can hijack that origin.
  server: { port: 5317, strictPort: true },
  preview: { port: 4173, strictPort: true },
  build: {
    target: 'es2022',
    // The engine is one large, necessary chunk; its size is tracked in docs/testing instead.
    chunkSizeWarningLimit: 1500,
  },
});
