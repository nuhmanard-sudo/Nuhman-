import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { fileURLToPath } from 'node:url';

/** Writes into sw.js which files make up this build, so that the web version can keep them for use without a network. */
const offline: Plugin = {
  name: 'offline',
  apply: 'build',
  writeBundle({ dir = 'dist' }, bundle) {
    const sw = join(dir, 'sw.js');
    if (!existsSync(sw)) return;
    const mark = (files: string[]) => files.reduce((h, f) => h.update(f).update(readFileSync(join(dir, f))), createHash('sha256')).digest('hex').slice(0, 10);
    const scripts = Object.keys(bundle).filter((f) => f.startsWith('assets/')).sort();
    const kept = ['manifest.webmanifest', ...['data', 'fonts', 'icons', 'nets', 'sounds'].flatMap((d) => readdirSync(join(dir, d), { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => relative(dir, join(f.parentPath, f.name)).replaceAll('\\', '/')).sort())];
    const line = `const BUILD = 'kathrika-build-${mark(['index.html', ...scripts])}', FILES = 'kathrika-files-${mark(kept)}', SCRIPTS = ${JSON.stringify(scripts)}, KEPT = ${JSON.stringify(kept)};`;
    const code = readFileSync(sw, 'utf8').replace(/^const BUILD = .*$/m, () => line);
    if (!code.includes(line)) this.error('sw.js has no "const BUILD = …" line to fill in');
    writeFileSync(sw, code);
  },
};

export default defineConfig({
  // Relative base: the same build runs from a web host, a claude.ai page, and inside the Android/iOS shells.
  base: './',
  plugins: [offline],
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
