import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const apiInternalKey = process.env.API_INTERNAL_KEY?.trim();

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      '/api': {
        target: process.env.API_BASE_URL || 'http://127.0.0.1:8000',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
        ...(apiInternalKey
          ? { headers: { 'X-Internal-Key': apiInternalKey } }
          : {}),
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
  },
});
