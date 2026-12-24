import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The two parts of the website that come from the office itself (built by apps/site/build.mjs):
//   --mode demo  the whole office screen with sample jobs, at /demo/
//   --mode hero  only the 3D office, for the first screen of the site
const { version } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as { version: string };

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  define: { __APP_VERSION__: JSON.stringify(version), __OFFICE_PORT__: '5174', 'process.env.NODE_ENV': '"production"' },
  ...(mode === 'demo'
    ? { base: '/demo/', build: { outDir: '../site/dist/demo', emptyOutDir: true, chunkSizeWarningLimit: 2500 } }
    : {
      build: {
        outDir: '../site/dist/assets/office', emptyOutDir: true, chunkSizeWarningLimit: 2500,
rollupOptions: { input: 'src/site/heroOffice.tsx', preserveEntrySignatures: 'strict' as const, output: { entryFileNames: 'office.js', codeSplitting: false } },
      },
    }),
}));
