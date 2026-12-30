import path from 'node:path';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

const isTauriDebug = Boolean(
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.TAURI_ENV_DEBUG
);

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: [
      {
        // gifenc's package.json points "main"/"browser" to CJS; alias strictly to its native ESM build
        // so module Web Workers work identically in Vite dev (1420), production (4173), and Vitest.
        find: /^gifenc$/,
        replacement: path.resolve(__dirname, 'node_modules/gifenc/dist/gifenc.esm.js'),
      },
    ],
  },
  clearScreen: false,
  envPrefix: ['VITE_', 'TAURI_ENV_*'],
  server: {
    port: 1420,
    strictPort: true,
    watch: {
      ignored: ['**/src-tauri/**'],
    },
  },
  worker: {
    format: 'es',
  },
  build: {
    target: ['es2021', 'chrome105', 'safari13'],
    minify: !isTauriDebug ? 'esbuild' : false,
    sourcemap: isTauriDebug,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three') || id.includes('node_modules/postprocessing')) {
            return 'three-vendor';
          }
          if (id.includes('node_modules/pinyin-pro')) {
            return 'pinyin-vendor';
          }
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) {
            return 'react-vendor';
          }
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
