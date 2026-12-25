import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { fileURLToPath } from 'node:url';

const FONTS = fileURLToPath(new URL('./public/fonts', import.meta.url));
const families = (file = fileURLToPath(new URL('./src/data/fonts.gen.json', import.meta.url))) => JSON.parse(readFileSync(file, 'utf8')) as { id: string; files: Record<string, string> }[];

const RUNTIME = /ort-wasm[\w.-]*\.wasm$/;

/** Writes into sw.js which files make up this build, so that the web version can keep them for use without a network. */
const offline: Plugin = {
  name: 'offline',
  apply: 'build',
  writeBundle({ dir = 'dist' }, bundle) {
    const sw = join(dir, 'sw.js');
    if (!existsSync(sw)) return;
    const mark = (files: string[], names = '') => files.reduce((h, f) => h.update(readFileSync(join(dir, f))), createHash('sha256').update(names)).digest('hex').slice(0, 10);
    // what runs the speech models is 15 MB, and only whoever wants captions from speech needs it: it is kept from first use, like a font
    const scripts = Object.keys(bundle).filter((f) => f.startsWith('assets/') && !RUNTIME.test(f)).sort();
    const kept = ['manifest.webmanifest', 'licenses.txt', ...Object.keys(bundle).filter((f) => RUNTIME.test(f)), ...['data', 'fonts', 'icons', 'nets', 'sounds', 'speech'].flatMap((d) => readdirSync(join(dir, d), { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => relative(dir, join(f.parentPath, f.name)).replaceAll('\\', '/')).sort())];
    const line = `const BUILD = 'kathrika-build-${mark(['index.html', ...scripts], scripts.join())}', SCRIPTS = ${JSON.stringify(scripts)}, KEPT = ${JSON.stringify(Object.fromEntries(kept.map((f) => [f, mark([f])])))};`;
    const code = readFileSync(sw, 'utf8').replace(/^const BUILD = .*$/m, () => line);
    if (!code.includes(line)) this.error('sw.js has no "const BUILD = …" line to fill in');
    writeFileSync(sw, code);
  },
};

/**
 * For a claude.ai page (mode "page"). It holds at most 512 files, so the weights of a font share one ("name.woff2#from-to"). It hands files of
 * kinds it does not know only to people who may edit the page, so the networks become text. And it has no service workers.
 */
const page: Plugin = {
  name: 'page',
  enforce: 'pre',
  apply: (_, { command, mode }) => command === 'build' && mode === 'page',
  load(id) {
    if (!id.endsWith('/src/data/fonts.gen.json')) return null;
    return JSON.stringify(families(id).map((f) => {
      let at = 0;
      const files = Object.entries(f.files);
      return files.length < 2 ? f : { ...f, files: Object.fromEntries(files.map(([w, file]) => [w, `${f.id}.woff2#${at}-${(at += statSync(join(FONTS, file)).size)}`])) };
    }));
  },
  writeBundle({ dir = 'dist' }) {
    for (const { id, files } of families()) {
      const list = Object.values(files);
      if (list.length < 2) continue;
      const parts = list.map((f) => readFileSync(join(dir, 'fonts', f)));
      list.forEach((f) => rmSync(join(dir, 'fonts', f)));
      writeFileSync(join(dir, 'fonts', `${id}.woff2`), Buffer.concat(parts));
    }
    const nets = join(dir, 'nets');
    for (const f of readdirSync(nets).filter((f) => f.endsWith('.net'))) {
      writeFileSync(join(nets, f.replace(/net$/, 'json')), JSON.stringify({ base64: readFileSync(join(nets, f)).toString('base64') }));
      rmSync(join(nets, f));
    }
    rmSync(join(dir, 'sw.js'), { force: true });
    // a claude.ai page may fetch nothing from other sites, so no speech model can get there, and what would run one only takes room
    for (const f of readdirSync(join(dir, 'assets')).filter((f) => RUNTIME.test(f))) rmSync(join(dir, 'assets', f));
    rmSync(join(dir, 'speech'), { recursive: true, force: true });
  },
};

/**
 * Safari runs the first file of a helper (a worker) once more when another file of that helper imports something from it (WebKit bug 324459). The second copy
 * takes over the messages and knows nothing of what the first one was told: on iPhones the background came off the first picture of a clip and no further.
 * So what several files of a helper need lies in a file of its own, and a build in which it does not is refused. What stands in for parts of Node does not
 * count, since no browser asks for it.
 */
const helpers: Plugin = {
  name: 'helpers',
  generateBundle(_, bundle) {
    const first = (x: string) => { const f = bundle[x]; return f?.type === 'chunk' && f.isEntry; };
    for (const f of Object.values(bundle)) {
      const x = f.type === 'chunk' && !f.fileName.includes('__vite-browser-external') && [...f.imports, ...f.dynamicImports].find(first);
      if (x) this.error(`${f.fileName} imports ${x}, the first file of a helper, which Safari would then run twice`);
    }
  },
};
const shared = { codeSplitting: { groups: [{ name: 'shared', minShareCount: 2 }] } };

export default defineConfig(({ mode }) => ({
  // Relative base: the same build runs from a web host, a claude.ai page, and inside the Android/iOS shells.
  base: './',
  plugins: [offline, page],
  // 'udgam-textnorm': see the file it leads to
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)), 'udgam-textnorm': fileURLToPath(new URL('./src/engine/recognise/no-digits.ts', import.meta.url)) } },
  build: {
    target: ['es2022', 'chrome111', 'safari16.4'],
    outDir: mode === 'page' ? 'dist-page' : 'dist',
    sourcemap: false,
    chunkSizeWarningLimit: 1500,
  },
  worker: { format: 'es', plugins: () => [helpers], rolldownOptions: { output: shared } },
  // only the worker for sound uses it, so the development server would find it too late
  optimizeDeps: { include: ['@jitsi/rnnoise-wasm/dist/rnnoise'] },
  server: { port: 5199 },
  test: { environment: 'node', include: ['tests/unit/**/*.test.ts'] },
} as any));
