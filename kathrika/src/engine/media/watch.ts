/** Watches footage once and remembers what it saw: camera shake, changing light, cuts between shots. */
import { signal } from '@preact/signals';
import { db } from '@/lib/db';
import { clamp, srcSpan, type Id, type MediaItem } from '../model';
import { breathe, Cancelled, timesDark } from '../stop';
import { assetOf, blobOf, openInput, seekTo, videoElement, videoIn } from './assets';
import { between, evenLight, findCuts, greyOf, Meter, steadyPath, type Steady, type Track } from './motion';
import { canvasesIn } from './pictures';

export interface Job { on(done: number): void; stop: AbortSignal; /** Waits while the phone has something more urgent to do. */ rest?(): Promise<void> }

/** No light anywhere: a black picture, or none at all. */
const nothing = ({ data: d }: ImageData) => { for (let i = 0; i < d.length; i += 4) if (d[i] || d[i + 1] || d[i + 2]) return false; return true; };
/**
 * Small upright pictures of a video, in order. `begin` is called again if a second way of reading has to start over.
 * What it gives gets every picture and may take its time. What is found in them is kept for good. When the phone takes the graphics chip away, though, every canvas there is
 * stays empty for a while, and no error says so: from the first empty picture on they are taken once more, on new ones.
 */
export async function look(id: Id, from: number, to: number, side: number, begin: () => (d: ImageData, t: number) => void | Promise<void>, { on, stop, rest }: Job) {
  const a = assetOf(id)!, k = side / Math.max(a.w, a.h), w = Math.max(16, Math.round(a.w * k)), h = Math.max(16, Math.round(a.h * k));
  let x!: CanvasRenderingContext2D, was = 0, black = false, last = performance.now();
  const fresh = () => { was = timesDark(); const c = document.createElement('canvas'); c.width = w; c.height = h; x = c.getContext('2d', { willReadFrequently: true })!; };
  /** False when the picture has to be taken once more. */
  const see = async (src: CanvasImageSource, t: number, f: (d: ImageData, t: number) => void | Promise<void>): Promise<boolean> => {
    if (rest) { await rest(); if (stop.aborted) throw new Cancelled(); }
    x.drawImage(src, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h), dark = nothing(d);
    if (dark && !black) await new Promise((r) => setTimeout(r, 100)); // the app hears of it a moment after it has happened. A film that gets dark waits only once
    black = dark;
    if (was !== timesDark()) return false;
    await f(d, t);
    if (performance.now() - last > 50) { on(clamp((t - from) / (to - from), 0, 1)); await breathe(); last = performance.now(); }
    if (stop.aborted) throw new Cancelled();
    return true;
  };
  try {
    const v = await videoIn(openInput(await blobOf(id)));
    if (v && (await v.canDecode())) {
      const f = begin();
      let at = Math.max(await v.getFirstTimestamp(), from);
      again: for (;;) {
        fresh();
        for await (const p of canvasesIn(v, w, h, 2).range(at, to)) { at = p.timestamp; if (!(await see(p.canvas, at, f))) continue again; }
        return;
      }
    }
  } catch (e) { if (e instanceof Cancelled || stop.aborted) throw e; }
  let el = await videoElement(id);
  const fps = clamp(a.fps ?? 30, 10, 60), f = begin(), end = Math.min(to, el.duration), off = () => { el.removeAttribute('src'); el.load(); };
  try {
    fresh();
    for (let t = from; t < end;) {
      // on an iPhone the player goes with the chip and is loaded once more by itself. It has no length meanwhile, and a jump that was under way is never answered: a new one takes over
      if (was !== timesDark()) { fresh(); off(); el = await videoElement(id); }
      try { await seekTo(el, t, true); } catch (e) { if (was === timesDark()) throw e; continue; }
      if (await see(el, t, f)) t += 1 / fps;
    }
  } finally { off(); }
}

/** A Track that says whether camera movement was measured or only light and cuts. */
type Seen = Track & { moved: boolean };
const seen = new Map<Id, Seen[]>();
const asked = new Set<Id>();
/** Goes up when readings arrive, so the preview refreshes. */
export const watched = signal(0);
const fits = (k: Seen, from: number, to: number, move: boolean) => (k.moved || !move) && k.from <= from + 0.06 && k.to >= to - 0.06;

async function load(id: Id): Promise<Seen[]> {
  let l = seen.get(id);
  if (!l) { l = (await db.get<Seen[]>('kv', 'watch:' + id).catch(() => undefined)) ?? []; if (seen.has(id)) return seen.get(id)!; seen.set(id, l); }
  return l;
}
/** Readings that cover a stretch of a file, if there are any yet. */
function reading(id: Id, from: number, to: number, move: boolean): Seen | undefined {
  const l = seen.get(id);
  if (!l && !asked.has(id)) { asked.add(id); void load(id).then((x) => { if (x.length) watched.value++; }); }
  return l?.find((k) => fits(k, from, to, move));
}
export async function measure(id: Id, from: number, to: number, move: boolean, job: Job): Promise<Track> {
  const l = await load(id), old = l.find((k) => fits(k, from, to, move));
  if (old) return old;
  // a little more than asked for, so small trims later need no second pass
  const a = assetOf(id)!, lo = Math.max(0, from - 1), hi = Math.min(a.dur, to + 1);
  let m!: Meter;
  await look(id, lo, hi, move ? 320 : 160, () => { m = new Meter(move); return (d, t) => m.add(greyOf(d.data, d.width, d.height), t); }, job);
  const k: Seen = { ...m.done(lo, hi), moved: move }, rest = l.filter((o) => !fits(k, o.from, o.to, o.moved));
  seen.set(id, [...rest, k]);
  void db.spare('kv', 'watch:' + id, [...rest, k]).catch(() => {});
  watched.value++;
  return k;
}

const range = (m: MediaItem): [number, number] => [m.in, Math.min(m.in + srcSpan(m), assetOf(m.asset)?.dur ?? 1e9)];
/** Does the watching a clip's settings need. */
export const watchClip = (m: MediaItem, job: Job) => measure(m.asset, ...range(m), !!m.steady, job);
export const needsWatching = (m: MediaItem): boolean => (!!m.steady || !!m.flicker) && !m.sub && assetOf(m.asset)?.kind === 'video';

const paths = new WeakMap<Track, Map<string, Steady>>();
const lights = new WeakMap<Track, Float32Array>();
/** How the frame at source time `t` must be moved and brightened, as far as it is known. */
export function readings(m: MediaItem, t: number): { stab?: [number, number, number, number]; gain?: number } {
  const k = reading(m.asset, ...range(m), !!m.steady);
  if (!k || !k.t.length) return {};
  const [i, f] = between(k.t, t), j = Math.min(i + 1, k.t.length - 1), mix = (v: Float32Array) => v[i] + (v[j] - v[i]) * f;
  const out: { stab?: [number, number, number, number]; gain?: number } = {};
  if (m.steady) {
    const a = assetOf(m.asset)!, key = `${m.steady}`;
    let q = paths.get(k);
    if (!q) paths.set(k, (q = new Map()));
    let s = q.get(key);
    if (!s) q.set(key, (s = steadyPath(k, m.steady, a.w / a.h)));
    out.stab = [mix(s.x), mix(s.y), mix(s.rot), s.zoom];
  }
  if (m.flicker) { let g = lights.get(k); if (!g) lights.set(k, (g = evenLight(k))); out.gain = mix(g); }
  return out;
}

/** Source times where a clip changes from one shot to the next. */
export async function scenesIn(m: MediaItem, sense: number, job: Job): Promise<number[]> {
  const [a, b] = range(m), k = await measure(m.asset, a, b, false, job);
  return findCuts(k.t, k.diff, sense).filter((t) => t > a + 0.1 && t < b - 0.1);
}
