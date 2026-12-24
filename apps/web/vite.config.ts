import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Read when the office starts, so the screen shows the version that is really running.
const { version } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as { version: string };

export default defineConfig(({ mode }) => ({
  plugins: mode === 'single' ? [react(), tailwindcss(), viteSingleFile()] : [react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  define: { __APP_VERSION__: JSON.stringify(version), __OFFICE_PORT__: JSON.stringify(Number(process.env.OFFICE_PORT ?? 5174)) },
  server: { host: '127.0.0.1', port: Number(process.env.OFFICE_WEB_PORT ?? 5173), strictPort: true, open: true },
  build: { outDir: mode === 'single' ? 'dist-single' : 'dist', chunkSizeWarningLimit: 2500 },
}));
