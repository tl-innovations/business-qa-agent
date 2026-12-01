import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/** The API server (npm run dev) that the dev server proxies to. */
const api = process.env.API_URL ?? 'http://127.0.0.1:8787';

export default defineConfig({
  root: import.meta.dirname,
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/ask': api,
      '/health': api,
      '/tools': api,
      '/ws': { target: api, ws: true },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
    chunkSizeWarningLimit: 1500,
  },
});
