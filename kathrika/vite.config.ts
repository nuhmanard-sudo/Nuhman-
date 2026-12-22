import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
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

/** For a claude.ai page (mode "page"). It hands files of kinds it does not know only to people who may edit the page, so the networks become text there; and it has no service workers. */
const page: Plugin = {
  name: 'page',
  apply: (_, { command, mode }) => command === 'build' && mode === 'page',
  writeBundle({ dir = 'dist' }) {
    const nets = join(dir, 'nets');
    for (const f of readdirSync(nets).filter((f) => f.endsWith('.net'))) {
      writeFileSync(join(nets, f.replace(/net$/, 'json')), JSON.stringify({ base64: readFileSync(join(nets, f)).toString('base64') }));
      rmSync(join(nets, f));
    }
    rmSync(join(dir, 'sw.js'), { force: true });
  },
};

export default defineConfig(({ mode }) => ({
  // Relative base: the same build runs from a web host, a claude.ai page, and inside the Android/iOS shells.
  base: './',
  plugins: [offline, page],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: {
    target: ['es2022', 'chrome111', 'safari16.4'],
    outDir: mode === 'page' ? 'dist-page' : 'dist',
    sourcemap: false,
    chunkSizeWarningLimit: 1500,
  },
  worker: { format: 'es' },
  server: { port: 5199 },
  test: { environment: 'node', include: ['tests/unit/**/*.test.ts'] },
} as any));
