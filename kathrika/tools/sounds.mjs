#!/usr/bin/env node
/**
 * Packs the recorded sound effects into public/sounds and writes their list to src/data/audio/recorded.gen.ts.
 *
 *   npm pack @fastmotion/sfx@0.7.0 @storytype/sounds-earshot@1.6.1      (in an empty folder; unpack each file into a folder of its own)
 *   node tools/sounds.mjs <SFX Kit folder> <earshot folder>             (the two "package" folders; needs ffmpeg)
 *
 * Names and categories are in tools/sounds/names.txt. A pack holds whole MP3 files one after the other, so one request brings a sound and its
 * neighbours in the list. Every sound gets the gain that brings it near the loudness of the app's own sounds of its category.
 */
import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { cpus, tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';

const root = new URL('..', import.meta.url).pathname, [wyzowl, earshot] = process.argv.slice(2);
if (!wyzowl || !earshot) { console.error('node tools/sounds.mjs <SFX Kit folder> <earshot folder>'); process.exit(1); }
const SR = 48000, PACK = 800e3, OUT = join(root, 'public/sounds');
/** How loud the sounds of a category are: loudest fifth of a second, in dB. The first ones are those of src/data/audio/sfx. */
const LOUD = {
  whoosh: -15, impact: -12.5, riser: -14, transition: -15, ui: -19, cartoon: -15, comedy: -14, crowd: -15, body: -16, sports: -14, money: -16, clock: -17, magic: -16, scifi: -15, nature: -17, ambience: -18, kitchen: -16,
  glitch: -16, logo: -15, pop: -17, alert: -17, type: -18, phone: -16, animals: -15, vehicles: -16, home: -16, things: -17, tools: -15, steps: -17, fight: -13, game: -16, drums: -14, notes: -15,
};

const run = (args) => new Promise((ok, no) => execFile('ffmpeg', ['-v', 'error', ...args], { encoding: 'buffer', maxBuffer: 1e9 }, (e, out) => (e ? no(e) : ok(out))));
/** Without the tag in front. What is left begins with the frame that says how much silence the encoder put before and after the sound. */
const bare = (b) => (b.toString('latin1', 0, 3) === 'ID3' ? b.subarray(10 + ((b[6] << 21) | (b[7] << 14) | (b[8] << 7) | b[9])) : b);
/** Length in samples, from that frame. */
function samples(b, name) {
  const h = b.readUInt32BE(0), mono = ((h >> 6) & 3) === 3, x = 4 + (mono ? 17 : 32), tag = b.toString('latin1', x, x + 4);
  if (h >>> 21 !== 0x7ff || ((h >> 19) & 3) !== 3 || ((h >> 10) & 3) !== 1 || (tag !== 'Xing' && tag !== 'Info')) throw new Error(`${name}: not a 48 kHz MP3 with a length`);
  const fl = b.readUInt32BE(x + 4);
  let p = x + 8, frames = 0;
  if (fl & 1) { frames = b.readUInt32BE(p); p += 4; }
  if (fl & 2) p += 4;
  if (fl & 4) p += 100;
  if (fl & 8) p += 4;
  const [d0, d1, d2] = b.subarray(p + 21, p + 24), before = (d0 << 4) | (d1 >> 4), after = ((d1 & 15) << 8) | d2;
  if (before !== 576) throw new Error(`${name}: ${before} samples of silence in front, not 576`);
  return frames * 1152 - before - after;
}

const kit = new Map(JSON.parse(readFileSync(join(wyzowl, 'sounds.json'), 'utf8')).sounds.map((s) => [s.id, join(wyzowl, 'sounds', s.file.replace(/^sounds\//, ''))]));
const list = [];
let cat = '';
for (const line of readFileSync(join(root, 'tools/sounds/names.txt'), 'utf8').split('\n')) {
  if (!line.trim() || line.startsWith('#')) continue;
  const c = line.match(/^\[(\w+)\]$/);
  if (c) { cat = c[1]; if (!(cat in LOUD)) throw new Error(`no loudness for ${cat}`); continue; }
  const [key, en, ml] = line.split('|').map((x) => x.trim()), own = !key.includes('/');
  if (!en || !ml) throw new Error(`"${line}" needs both names`);
  if (own && !kit.has(key)) throw new Error(`${key} is not in SFX Kit`);
  list.push({ id: own ? `w-${key}` : `e-${key.replace('/', '-').replaceAll('_', '-')}`, own, en, ml, cat, file: own ? kit.get(key) : join(earshot, 'files', `${key.replace('/', '-')}.mp3`) });
}
if (new Set(list.map((s) => s.id)).size !== list.length) throw new Error('two sounds have the same id');

const cacheDir = mkdtempSync(join(tmpdir(), 'kathrika-sounds-'));
const vite = await createServer({ root, cacheDir, appType: 'custom', server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true, include: [] }, logLevel: 'error' });
try {
  const { loudness } = await vite.ssrLoadModule('/src/data/audio/synth.ts');
  let next = 0;
  await Promise.all(Array.from({ length: cpus().length }, async () => {
    while (next < list.length) {
      const s = list[next++];
      // into a file, not a pipe: the length is written into the first frame at the end
      const mp3 = s.own ? join(cacheDir, `${s.id}.mp3`) : s.file;
      if (s.own) await run(['-i', s.file, '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', '-ar', `${SR}`, '-c:a', 'libmp3lame', '-q:a', '3', mp3]);
      s.data = bare(readFileSync(mp3));
      s.n = samples(s.data, s.id);
      const raw = await run(['-i', s.file, '-f', 'f32le', '-ac', '2', '-ar', `${SR}`, '-']), x = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)), l = new Float32Array(x.length / 2), r = new Float32Array(x.length / 2);
      s.top = 0;
      for (let i = 0; i < l.length; i++) { l[i] = x[2 * i]; r[i] = x[2 * i + 1]; s.top = Math.max(s.top, Math.abs(l[i]), Math.abs(r[i])); }
      s.loud = loudness([l, r], SR);
    }
  }));
} finally { await vite.close(); rmSync(cacheDir, { recursive: true, force: true }); }

// Half of a sound's distance from the middle of its group stays, so that "soft" is still softer than "hard".
const middle = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
for (const s of list) {
  const mid = middle(list.filter((x) => x.cat === s.cat && x.own === s.own).map((x) => x.loud));
  s.gain = Math.round(Math.min(LOUD[s.cat] - mid + (mid - s.loud) / 2, -0.4 - 20 * Math.log10(s.top)) * 2) / 2;
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const packs = [];
for (const c of new Set(list.map((s) => s.cat))) {
  const of = list.filter((s) => s.cat === c), all = of.reduce((n, s) => n + s.data.length, 0), size = all / Math.ceil(all / PACK);
  let full = 0, part = [];
  const close = () => { packs.push({ name: `${c}-${packs.filter((p) => p.cat === c).length + 1}`, cat: c, part }); part = []; };
  for (const s of of) { if (part.length && full + s.data.length / 2 > size * (packs.filter((p) => p.cat === c).length + 1)) close(); part.push(s); full += s.data.length; }
  close();
}
for (const p of packs) writeFileSync(join(OUT, `${p.name}.mp3`), Buffer.concat(p.part.map((s) => s.data)));
const str = (x) => `'${x.replaceAll("'", "\\'")}'`;
writeFileSync(join(root, 'src/data/audio/recorded.gen.ts'), `/** The recorded sound effects: SFX Kit by Wyzowl (ids with w-) and earshot by Leon Lin (e-). Written by tools/sounds.mjs. */
export type Pack = [file: string, cat: string, sounds: [id: string, name: string, ml: string, bytes: number, ms: number, gain: number][]];
/** The sounds of a pack lie in its file one after the other. \`gain\` is in dB. */
export const PACKS: Pack[] = [
${packs.map((p) => `  ['${p.name}', '${p.cat}', [\n${p.part.map((s) => `    [${str(s.id)}, ${str(s.en)}, ${str(s.ml)}, ${s.data.length}, ${Math.round((s.n / SR) * 1000)}, ${s.gain}],\n`).join('')}  ]],\n`).join('')}];
`);
const bytes = list.reduce((n, s) => n + s.data.length, 0);
console.log(`${list.length} sounds, ${(list.reduce((n, s) => n + s.n, 0) / SR / 60).toFixed(1)} minutes, ${(bytes / 1e6).toFixed(1)} MB in ${packs.length} packs (largest ${(Math.max(...packs.map((p) => p.part.reduce((n, s) => n + s.data.length, 0))) / 1e3).toFixed(0)} kB)`);
