import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const apiInternalKey = env.API_INTERNAL_KEY?.trim();

  return {
    plugins: [react(), tailwindcss()],
    server: {
      proxy: {
        '/api': {
          target: env.API_BASE_URL?.trim() || 'http://127.0.0.1:8000',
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
  };
});
