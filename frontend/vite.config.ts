import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// The dev server proxies the API so the browser sees one origin (session cookie + CSRF).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: {
    // Ketcher expects these Node-style globals.
    global: 'globalThis',
    'process.env': {},
  },
  test: { environment: 'jsdom', setupFiles: ['src/test-setup.ts'], css: false },
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': 'http://127.0.0.1:8000',
      '/sanctum': 'http://127.0.0.1:8000',
    },
  },
});
