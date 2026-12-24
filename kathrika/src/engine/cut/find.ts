/**
 * Finds what is to be cut out of a picture, by putting three small networks together. Runs in worker.ts.
 * - `people` sees people, very fast, with rough edges.
 * - `thing` sees whatever stands out, slowly. It is asked once for a photo or at the start of a video.
 * - `tap` cuts out what is at a few given points, with fine edges. The points come from a person's tap, from the other two, or from the picture before.
 */
import { clamp } from '../model';
import { alike, alikeMoved, boxOf, bytes, deepest, each, guided, mains, ramp, resize, share, stays, type Pt } from './mask';
import { within } from '../stop';
import { Net, type NetName, type Way } from './net';

export type What = 'people' | 'thing' | 'tap';
export type About = 'people' | 'thing' | null;
/** An upright picture, four bytes for every point. */
export interface Shot { w: number; h: number; px: Uint8ClampedArray }
export interface Wish {
  what: What | 'auto';
  /** One picture of a video. */
  film?: boolean;
  /** Finer edges in videos, for more time. Photos always have them. */
  fine?: boolean;
  /** Points that belong to what is wanted, as shares of the picture. */
  taps?: Pt[];
  /** What was found in a picture shortly before or after. A thing is followed from there. */
  like?: { mask: Uint8Array; w: number; h: number };
  /** When the thing is not there any more, another may be looked for. */
  search?: boolean;
}
export interface Found { mask: Uint8Array; what: What; /** Share of the picture that is left. */ share: number }

const TAP = 512, QUICK = 384, THING = 224, PEOPLE = 256;
const one = (l: Float32Array) => { let a = Infinity, b = -Infinity; for (const v of l) { if (v < a) a = v; if (v > b) b = v; } return each(l, (v) => (v - a) / Math.max(1e-6, b - a)); };

/** The file of a network. In a build for a claude.ai page it lies in text, see vite.config.ts. */
async function load(name: string): Promise<ArrayBuffer> {
  const text = import.meta.env.MODE === 'page', r = await fetch(`${name}.${text ? 'json' : 'net'}`);
  if (!r.ok) throw new Error('no network');
  if (!text) return r.arrayBuffer();
  const s = atob(((await r.json()) as { base64: string }).base64), b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return b.buffer;
}

/** The point in the middle of a thing, and those around it that lie well inside. `box` goes a little further than the thing. */
const spread = (m: Float32Array, [x, y]: Pt, [x0, y0, x1, y1]: readonly number[]): Pt[] => [[x, y] as Pt, ...([[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([i, j]) => [x + i * 0.16 * (x1 - x0), y + j * 0.16 * (y1 - y0)]) as Pt[]).filter(([u, v]) => m[clamp(Math.floor(v * TAP), 0, TAP - 1) * TAP + clamp(Math.floor(u * TAP), 0, TAP - 1)] > 0.8)];
/** Without the specks beside it. */
const tidy = (m: Float32Array, sure: Float32Array, at?: Pt[], least = 0.015) => mains(m, sure, TAP, TAP, least, at);
export class Finder {
  private nets = new Map<string, Promise<Net>>();
  /** Points of a side the tap network works with. */
  private side = TAP;
  /** `way`: the faster engine for the tap network, when that is known. `gpu`: whether the graphics chip may be tried. */
  constructor(private at: string, public way: Way | null = null, private gpu = true, private step: (what: string, took: Record<string, number>) => void = () => {}) {}
  /** How long each step took the last time, in milliseconds. */
  readonly took: Record<string, number> = {};
  private async timed<T>(what: string, f: () => Promise<T>): Promise<T> { this.step(what, this.took); const t = performance.now(); try { return await f(); } finally { this.took[what] = Math.round(performance.now() - t); } }

  private net(name: NetName, way: Way): Promise<Net> {
    const key = name + way;
    let n = this.nets.get(key);
    if (!n) {
      n = load(`${this.at}nets/${name}`).then((b) => Net.open(way, b, this.at));
      this.nets.set(key, n);
      n.catch(() => this.nets.delete(key));
    }
    return n;
  }
  free() { for (const n of this.nets.values()) void n.then((x) => x.free(), () => {}); this.nets.clear(); }

  /** The three networks. All answers are squares: the picture is squeezed for them and the mask stretched again. */
  private people({ px, w, h }: Shot) { return this.timed('people', async () => (await this.net('people', 'cpu')).run(resize(px, w, h, PEOPLE, PEOPLE, 3, 4, undefined, 1 / 255))); }
  private async thing({ px, w, h }: Shot) {
    const x = resize(px, w, h, THING, THING, 3, 4, undefined, 1 / 255), top = Math.max(1e-3, x.reduce((a, b) => Math.max(a, b), 0));
    for (let i = 0; i < x.length; i += 3) { x[i] = (x[i] / top - 0.485) / 0.229; x[i + 1] = (x[i + 1] / top - 0.456) / 0.224; x[i + 2] = (x[i + 2] / top - 0.406) / 0.225; }
    return one(await this.timed('things', async () => (await this.net('thing', 'cpu')).run(x, THING, THING)));
  }
  /** `part`: looks only at this box, which shows more of a small thing. The answer is 512 x 512, whatever the side it worked with. */
  private async tap({ px, w, h }: Shot, pts: Pt[], part: readonly number[] = [0, 0, 1, 1]) {
    const n = this.side, [x0, y0, x1, y1] = part, c = resize(px, w, h, n, n, 3, 4, [x0 * w, y0 * h, x1 * w, y1 * h], 1 / 255), x = new Float32Array(n * n * 4), at = (v: number, a: number, b: number) => clamp(Math.floor(((v - a) / (b - a)) * n), 0, n - 1);
    for (let i = 0, a = 0, b = 0; i < n * n; i++, a += 4, b += 3) { x[a] = c[b]; x[a + 1] = c[b + 1]; x[a + 2] = c[b + 2]; }
    for (const [u, v] of pts) x[(at(v, y0, y1) * n + at(u, x0, x1)) * 4 + 3] = 1;
    const m = await this.fast(x, n);
    if (x1 - x0 > 0.999 && y1 - y0 > 0.999) return n === TAP ? m : resize(m, n, n, TAP, TAP);
    // back to its place in the whole picture
    const o = new Float32Array(TAP * TAP), l = Math.round(x0 * TAP), r = Math.round(y0 * TAP), pw = Math.max(1, Math.round(x1 * TAP) - l), ph = Math.max(1, Math.round(y1 * TAP) - r), s = resize(m, n, n, pw, ph);
    for (let y = 0; y < ph; y++) o.set(s.subarray(y * pw, (y + 1) * pw), (r + y) * TAP + l);
    return o;
  }

  /** After so many milliseconds with a picture the phone took the graphics chip away, and the processor goes on. That says nothing about which of them is faster. */
  lost?: number;
  private async failed(t: number) { this.way = 'cpu'; if (await import('./gpu').then((g) => g.lost(), () => false)) this.lost = performance.now() - t; }
  /** An answer from the chip. When it is taken away meanwhile, none ever comes. */
  private async chip(x: Float32Array, n: number): Promise<Float32Array> {
    const net = await this.net('tap', 'gpu'), { lost } = await import('./gpu');
    let look: ReturnType<typeof setInterval>;
    const gone = new Promise<never>((_, no) => { look = setInterval(() => { if (lost()) no(new Error('no graphics chip any more')); }, 200); });
    return within(20000, Promise.race([net.run(x, n, n).then((m) => (lost() ? gone : m)), gone])).finally(() => clearInterval(look));
  }
  /** The tap network on the faster engine. */
  private async fast(x: Float32Array, n: number): Promise<Float32Array> {
    if (this.way === 'gpu') {
      const t = performance.now();
      try { return await this.timed('chip', () => this.chip(x, n)); } catch { this.nets.delete('tapgpu'); await this.failed(t); }
    }
    const net = await this.net('tap', 'cpu'), m = await this.timed('processor', () => net.run(x, n, n));
    this.sample = this.many && this.gpu && !this.way ? { x, n, m, slow: this.took.processor } : null;
    return m;
  }
  /** Many pictures are coming, so it is worth finding out which engine is faster. */
  private many = false;
  /** What the processor has just worked out, for comparing the graphics chip with it. */
  private sample: { x: Float32Array; n: number; m: Float32Array; slow: number } | null = null;
  /** The engines can be compared now. */
  get open() { return !!this.sample; }
  /** Tries the graphics chip on the same picture. It is used when it is faster and its answer agrees. One that hangs can only be stopped from outside, so this is a step of its own. */
  async trial(): Promise<Way | null> {
    const s = this.sample;
    this.sample = null;
    if (this.way || !s) return this.way;
    this.way = 'cpu';
    const t = performance.now();
    try {
      this.step('looking for a graphics chip', this.took);
      if ((await import('./gpu')).chip()) {
        await this.net('tap', 'gpu');
        const run = () => this.chip(s.x, s.n);
        await this.timed('chip, first time', run); // builds its programs
        const g = await this.timed('chip', run);
        if (this.took.chip < s.slow * 0.8 && alike(g, s.m) > 0.97) this.way = 'gpu';
      }
    } catch { await this.failed(t); } // no graphics chip that can do this
    if (this.way === 'cpu') { void this.nets.get('tapgpu')?.then((k) => k.free(), () => {}); this.nets.delete('tapgpu'); }
    return this.way;
  }

  /**
   * What a picture is about; null when nothing stands out. The network for people takes half a cat for one now and then, so what stands out has to agree.
   * With people it does by 0.77 and more. When in doubt it is a thing: people are followed well as one, too.
   */
  async about(s: Shot): Promise<About> {
    const p = await this.people(s), t = resize(await this.thing(s), THING, THING, PEOPLE, PEOPLE);
    return share(p) > 0.02 && alike(p, t) > 0.72 ? 'people' : share(t) > 0.01 ? 'thing' : null;
  }

  async find(s: Shot, o: Wish): Promise<Found> {
    this.many = !!o.film;
    this.side = o.film && !o.fine ? QUICK : TAP;
    const last = o.like ? resize(o.like.mask, o.like.w, o.like.h, TAP, TAP, 1, 1, undefined, 1 / 255) : null, done = (m: Float32Array, what: What) => this.finish(s, resize(m, TAP, TAP, s.w, s.h), what);
    if (o.what === 'tap') return done(await this.tapped(s, o, last), 'tap');
    const own = o.what === 'people' || (o.what === 'auto' && !last) ? await this.people(s) : null, some = own ? share(own) : 0;
    if (o.what === 'people' && own && o.film && !o.fine) return this.finish(s, resize(each(own, (v) => ramp(v, 0.3, 0.8)), PEOPLE, PEOPLE, s.w, s.h), 'people');
    const p = own && resize(own, PEOPLE, PEOPLE, TAP, TAP);
    if (o.what === 'people' && p && (some > 0.004 || o.film)) {
      const m = each(p, (v) => ramp(v, 0.3, 0.8));
      return done(some > 0.002 ? tidy(await this.finer(s, p, m, 0.55), p) : m, 'people');
    }
    return done(await this.standing(s, o, p, last), 'thing');
  }
  /** Pulls the edges to those of the picture. */
  private finish(s: Shot, m: Float32Array, what: What): Found {
    const g = guided(s.px, m, s.w, s.h, Math.max(3, Math.round(Math.max(s.w, s.h) / 128)), 1e-5), mask = bytes(each(g, (v) => ramp(v, 0.12, 0.95)));
    return { mask, what, share: share(mask, 127) };
  }

  /** A rough mask made better: the tap network is asked for what is at its deepest points. An answer that looks quite different is not believed. */
  private async finer(s: Shot, raw: Float32Array, m: Float32Array, trust: number): Promise<Float32Array> {
    const pts = deepest(raw, TAP, TAP, 6), box = boxOf(raw, TAP, TAP); // a closer look at something small
    if (!pts.length) return m;
    const b = await this.tap(s, pts, box && (box[2] - box[0]) * (box[3] - box[1]) < 0.6 ? box : undefined);
    if (alike(b, raw) < trust) return m;
    // where it is unsure, the rough one decides
    return each(b, (v, i) => Math.max(ramp(v, 0.2, 0.8), m[i] * ramp(v, 0.04, 0.2)));
  }

  /** What stands out, in a photo or at the start of a video. From then on it is followed. */
  private async standing(s: Shot, o: Wish, p: Float32Array | null, last: Float32Array | null): Promise<Float32Array> {
    if (last) { const m = await this.follow(s, last); if (m || !o.search) return m ?? new Float32Array(TAP * TAP); }
    const a = resize(await this.thing(s), THING, THING, TAP, TAP);
    // a person's dark clothes are often missed
    if (p && share(each(p, (v, i) => Math.min(v, a[i]))) > 0.6 * share(p)) for (let i = 0; i < a.length; i++) a[i] = Math.max(a[i], p[i] * ramp(a[i], 0.04, 0.2));
    const m = await this.finer(s, a, each(a, (v) => ramp(v, 0.2, 0.8)), 0.6);
    if (!o.film) return tidy(m, a);
    // only what can be followed well: small pieces beside it soon stick to something else
    const main = mains(m, a, TAP, TAP, 0.35);
    return (await this.follow(s, main, 0.5)) ?? main;
  }

  private async tapped(s: Shot, o: Wish, last: Float32Array | null): Promise<Float32Array> {
    const taps = o.taps ?? [];
    if (last && !taps.length) return (await this.follow(s, last)) ?? new Float32Array(TAP * TAP);
    const all = [...taps, ...(last ? deepest(last, TAP, TAP, 4, 0.4) : [])];
    if (!all.length) return new Float32Array(TAP * TAP);
    const a = await this.tap(s, all), box = boxOf(a, TAP, TAP), m = tidy(each(a, (v) => ramp(v, 0.2, 0.8)), a, all, 0.06);
    if (!box || (box[2] - box[0]) * (box[3] - box[1]) > 0.6) return m;
    const b = await this.tap(s, [...taps, ...deepest(a, TAP, TAP, 4)], box);
    return alike(a, b) > 0.75 ? tidy(each(b, (v) => ramp(v, 0.2, 0.8)), b, all, 0.06) : m;
  }

  /** The same thing in a picture close by. Null when it is gone, or not at least so much `like` before. */
  private async follow(s: Shot, last: Float32Array, like = 0.3): Promise<Float32Array | null> {
    const pts = deepest(last, TAP, TAP, 4, 0.4), near = boxOf(last, TAP, TAP, 0.18), wide = boxOf(last, TAP, TAP, 0.6);
    if (!pts.length || !near || !wide) return null;
    let best: Float32Array | null = null, most = 0;
    // a close look first. When the answer looks different, others are asked for: with more around it, and from the very middle alone. The one most like before counts.
    // Now and then a single point gets no answer at all. Then points spread over the thing are asked about as well
    for (const [n, box] of [[4, near], [4, wide], [1, near], [5, near], [5, wide]] as const) {
      if ((n === 1 && pts.length === 1) || (n === 5 && most > 0.6)) continue;
      const m = stays(await this.tap(s, n === 5 ? spread(last, pts[0], near) : pts.slice(0, n), box), last, TAP, TAP, 0.08), k = Math.max(alike(m, last), alikeMoved(m, last, TAP, TAP));
      if (k > most) { most = k; best = m; }
      if (most > 0.85) break;
    }
    return best && most > like ? each(best, (v) => ramp(v, 0.2, 0.8)) : null;
  }
}
