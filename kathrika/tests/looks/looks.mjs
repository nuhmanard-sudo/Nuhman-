/** For the tests that compare every look of the app with how it should be: here in the browser (../e2e/looks.mjs) and on the phones (../phones). */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const root = fileURLToPath(new URL('../..', import.meta.url));
export const FILE = fileURLToPath(new URL('./looks.json', import.meta.url));
/** How every look should be: its name and 5 × 8 fields of three colours in base64, see looks.ts. */
export const wanted = () => JSON.parse(readFileSync(FILE, 'utf8'));

/** looks.ts and what it needs from the app as one script, to be put into a page that knows nothing of it. */
export async function script() {
  const r = await build({
    root, configFile: false, logLevel: 'error', resolve: { alias: { '@': `${root}src` } }, worker: { format: 'es' },
    build: {
      write: false, target: ['chrome111', 'safari16.4'], copyPublicDir: false, lib: { entry: `${root}tests/looks/looks.ts`, formats: ['iife'], name: 'allLooks' },
      rolldownOptions: { external: ['mediabunny'], output: { globals: { mediabunny: '({})' } } }, // nothing is read or written here, and the app has it already
    },
  });
  return [r].flat()[0].output.find((o) => o.type === 'chunk' && o.isEntry).code;
}

const colours = (s) => Buffer.from(s, 'base64');
/** How far two pictures are apart, 0..255: on the whole, and where they differ most. `flat` when one has become a single colour and the other has not. */
export function compare(a, b) {
  const x = colours(a), y = colours(b), spread = (l) => { let n = 0; for (let c = 0; c < 3; c++) { let lo = 255, hi = 0; for (let i = c; i < l.length; i += 3) { lo = Math.min(lo, l[i]); hi = Math.max(hi, l[i]); } n = Math.max(n, hi - lo); } return n; };
  let all = 0, most = -1, at = 0;
  for (let i = 0; i < x.length; i += 3) { const d = (Math.abs(x[i] - y[i]) + Math.abs(x[i + 1] - y[i + 1]) + Math.abs(x[i + 2] - y[i + 2])) / 3; all += d; if (d > most) { most = d; at = i; } }
  const tone = (l) => '#' + l.subarray(at, at + 3).toString('hex');
  return { apart: (all * 3) / x.length, most, there: `${tone(y)} instead of ${tone(x)} in field ${((at / 3) % 5) + 1} of row ${Math.floor(at / 15) + 1}`, flat: spread(y) < 3 && spread(x) > 12 };
}

/** Draws them all, `at` a time, or as many as can be drawn in so many seconds. `run(f, …)` carries out a function in the page. */
export async function drawAll(run, at = 60, secs = Infinity) {
  const names = await run(() => looks.names()), out = {}, t0 = Date.now();
  for (let i = 0; i < names.length && Date.now() - t0 < secs * 1000; i += at) Object.assign(out, await run((from, n) => looks.draw(from, n), i, at));
  await run(() => looks.end());
  return out;
}

/** What is not as it should be, the worst first. `far` and `most`: how far apart is too far. */
export function judge(want, got, far, most) {
  const l = [];
  for (const id of new Set([...Object.keys(want), ...Object.keys(got)])) {
    const a = want[id], b = got[id];
    if (!a || !b) l.push({ id, why: a ? 'is missing' : 'is new', apart: 999 });
    else if (b[0] === '!') l.push({ id, why: b.slice(1), apart: 998 });
    else { const d = compare(a, b); if (d.flat || d.apart > far || d.most > most) l.push({ id, why: `${d.flat ? 'only one colour, ' : ''}${d.apart.toFixed(1)} apart, ${d.most.toFixed(0)} where it is worst: ${d.there}`, ...d }); }
  }
  return l.sort((a, b) => b.apart - a.apart);
}
