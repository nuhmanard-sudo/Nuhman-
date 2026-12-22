#!/usr/bin/env node
/** Makes every built-in sound effect once and writes how long it is to src/data/audio/lengths.gen.ts, for templates and the sound list. Run after changing effects: node tools/sound-lengths.mjs */
import { createServer } from 'vite';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname, cacheDir = mkdtempSync(join(tmpdir(), 'kathrika-sounds-')), SR = 48000;
const vite = await createServer({ root, cacheDir, appType: 'custom', server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true, include: [] }, logLevel: 'error' });
try {
  const { SFX } = await vite.ssrLoadModule('/src/data/audio/sfx.ts');
  const lines = SFX.map((s) => { const r = s.gen(SR), n = (Array.isArray(r) ? r[0] : r).length; return [s.id, Math.round((n / SR) * 1000) / 1000]; }).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  writeFileSync(join(root, 'src/data/audio/lengths.gen.ts'), `/** Seconds of every sound effect. Written by tools/sound-lengths.mjs. */\nexport const SFX_LEN: Record<string, number> = {\n${lines.map(([id, s]) => `  '${id}': ${s},\n`).join('')}};\n`);
  console.log(`${lines.length} sounds, ${Math.min(...lines.map((l) => l[1]))} to ${Math.max(...lines.map((l) => l[1]))} seconds`);
} finally { await vite.close(); rmSync(cacheDir, { recursive: true, force: true }); }
