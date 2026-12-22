import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  // Relative base: the same build runs from a web host, a claude.ai page, and inside the Android/iOS shells.
  base: './',
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: {
    target: ['es2022', 'chrome111', 'safari16.4'],
    outDir: 'dist',
    sourcemap: false,
    chunkSizeWarningLimit: 1500,
  },
  worker: { format: 'es' },
  server: { port: 5199 },
  test: { environment: 'node', include: ['tests/unit/**/*.test.ts'] },
} as any);
