import tailwind from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const { PARKIR_API_TARGET = 'http://127.0.0.1:3000' } = loadEnv(mode, process.cwd(), 'PARKIR_');
  const proxy = { '/api': { target: PARKIR_API_TARGET } };

  return {
    plugins: [react(), tailwind()],
    css: { postcss: { plugins: [] } },
    server: { host: '127.0.0.1', port: 5173, strictPort: true, proxy },
    preview: { host: '127.0.0.1', port: 4173, strictPort: true, proxy }
  };
});
