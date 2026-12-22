/** Cutting people and things out of photos and videos. The masks are worked out once, kept on the phone and handed to whoever draws the clip. */
import { signal } from '@preact/signals';
import { deflateSync, inflateSync } from 'fflate';
import { db } from '@/lib/db';
import { clamp, srcSpan, type Cut, type CutStroke, type Id, type MediaItem } from '../model';
import { breathe, Cancelled, within } from '../stop';
import { assetOf, bitmapOf, ensureBitmap, loopOf } from '../media/assets';
import { picAt } from '../media/loops';
import { look, type Job } from '../media/watch';
import { trace } from '../gl/field';
import { calm, lights, resize, shape } from './mask';
import type { Found, Shot, What, Wish } from './find';
import type { Way } from './net';
import type { Ask } from './worker';

/** Masks of one stretch of a file. Time is in seconds of the file; in pictures that go round, it is the number of the picture. */
interface Stretch {
  from: number; to: number; w: number; h: number;
  what: What; /** Share of the pictures that is left, on average. */ share: number;
  /** When each picture begins, and which mask it has. 3.5 is half of the third and half of the fourth. */
  t: Float64Array; k: Float32Array;
  /** Where each packed mask begins in `z`. */
  at: Uint32Array; z: Uint8Array;
  made: number;
}
/** A mask as the graphics chip takes it. */
export interface CutMask { w: number; h: number; v: Uint8Array; ver: string }

/** Goes up when masks arrive, so the preview refreshes. */
export const cutVersion = signal(0);
/** Longest side of the masks. */
const PHOTO = 1024, FILM = 512, FINE = 720;
/** Twice as many pictures a second would take twice as long and show nothing more. */
const GAP = 1 / 31;
const FOREVER = 1e9;

export const canCut = (m: Pick<MediaItem, 'asset' | 'sub'>): boolean => { const a = assetOf(m.asset); return !m.sub && (a?.kind === 'video' || a?.kind === 'image'); };
const isFilm = (id: Id) => assetOf(id)?.kind === 'video' || !!assetOf(id)?.loop;
/** Everything that changes what is found. The rest is only a matter of drawing. */
function keyOf(m: Pick<MediaItem, 'asset'>, c: Cut): string {
  const at = c.what === 'tap' ? (c.at ?? []).map((p) => p.map((v) => +v.toFixed(3)).join(',')).join(';') : '';
  return `cut:${m.asset}:${c.what}${c.fine && isFilm(m.asset) ? '+' : ''}${at && ':' + at}`;
}
/** Which part of the file is needed. */
function rangeOf(m: MediaItem): [number, number] {
  const a = assetOf(m.asset);
  if (a?.loop) return [0, FOREVER];
  if (a?.kind !== 'video') return [0, 0];
  return [m.in, Math.min(m.in + srcSpan(m), a.dur || FOREVER)];
}
const covered = (s: Stretch, [a, b]: readonly [number, number]) => s.from <= a + 0.06 && s.to >= b - 0.06;

/* ------------------------------------------------------------------ keeping */

const known = new Map<string, Stretch[]>();
const loading = new Map<string, Promise<void>>();
async function load(key: string): Promise<Stretch[]> {
  let p = loading.get(key);
  if (!p) loading.set(key, (p = db.get<Stretch[]>('kv', key).catch(() => undefined).then((l) => { if (!known.has(key)) { known.set(key, l ?? []); if (l?.length) cutVersion.value++; } })));
  await p;
  return known.get(key)!;
}
/** Kept in storage for every file: so many ways of cutting it. The oldest go. */
const WAYS = 8;
async function keep(key: string, asset: Id, l: Stretch[]) {
  known.set(key, l);
  cutVersion.value++;
  await db.put('kv', key, l).catch(() => {}); // no room: they are worked out again next time
  const all = (await db.keys('kv').catch(() => [])).filter((k) => k.startsWith(`cut:${asset}:`));
  if (all.length <= WAYS) return;
  const made = await Promise.all(all.map(async (k) => ({ k, at: Math.max(0, ...((await db.get<Stretch[]>('kv', k)) ?? []).map((s) => s.made)) })));
  for (const { k } of made.sort((a, b) => b.at - a.at).slice(WAYS)) await db.del('kv', k);
}
const stretchOf = (m: MediaItem, l: Stretch[] | undefined) => l?.find((s) => covered(s, rangeOf(m)));
/** True when something still has to be worked out before this clip looks as it should. */
export const lacksCut = async (m: MediaItem): Promise<boolean> => !!m.cut && canCut(m) && !(m.cut.what === 'tap' && !m.cut.at?.length) && !stretchOf(m, await load(keyOf(m, m.cut)));
/** What is known about a clip's cut-out. */
export function cutInfo(m: MediaItem): { what: What; share: number } | undefined { return m.cut && stretchOf(m, known.get(keyOf(m, m.cut))); }

/* ------------------------------------------------------------------ helpers that do the work */

const WAY = 'kathrika.cut.way';
let way: Way | null = null;
try { way = localStorage.getItem(WAY) as Way | null; } catch { /* no storage here */ }
type Answer = Found & { way: Way | null };

/** One worker, or the page itself where workers are not allowed. */
class Hand {
  private n = 0;
  private waiting = new Map<number, { ok(v: unknown): void; no(e: Error): void }>();
  private constructor(private w: Worker | null, private here: { find(s: Shot, o: Wish): Promise<Found>; crowd(s: Shot): Promise<boolean>; way: Way | null; free(): void } | null) {
    if (!w) return;
    w.onmessage = (e: MessageEvent<{ id: number; out?: unknown; err?: string }>) => { const x = this.waiting.get(e.data.id); this.waiting.delete(e.data.id); if (e.data.err) x?.no(new Error(e.data.err)); else x?.ok(e.data.out); };
    w.onerror = (e) => { for (const x of this.waiting.values()) x.no(new Error(e.message || 'worker')); this.waiting.clear(); };
  }
  static async make(): Promise<Hand> {
    const at = new URL('./', document.baseURI).href;
    try {
      const h = new Hand(new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }), null);
      await within(20000, h.ask({ op: 'start', at, way, gpu: true }));
      return h;
    } catch { const { Finder } = await import('./find'); return new Hand(null, new Finder(at, way, false)); }
  }
  private ask<T>(r: Ask, give: Transferable[] = []): Promise<T> {
    const id = ++this.n;
    return new Promise<T>((ok, no) => { this.waiting.set(id, { ok: ok as (v: unknown) => void, no }); this.w!.postMessage({ ...r, id }, give); });
  }
  async find(shot: Shot, wish: Wish): Promise<Answer> {
    if (this.here) { await breathe(); return { ...(await this.here.find(shot, wish)), way: this.here.way }; }
    const r = await this.ask<Answer>({ op: 'find', shot, wish }, [shot.px.buffer as ArrayBuffer]);
    if (r.way && r.way !== way) { way = r.way; try { localStorage.setItem(WAY, r.way); } catch { /* no storage here */ } }
    return r;
  }
  crowd(shot: Shot): Promise<boolean> { return this.here ? this.here.crowd(shot) : this.ask({ op: 'crowd', shot }, [shot.px.buffer as ArrayBuffer]); }
  get alone() { return !this.w; }
  close() { this.w?.terminate(); this.here?.free(); }
}
let hands: Hand[] = [], resting: ReturnType<typeof setTimeout> | undefined;
/** `n` helpers. They stay for a while, since loading the networks takes a moment. */
async function crew(n: number): Promise<Hand[]> {
  clearTimeout(resting);
  if (!hands.length) hands.push(await Hand.make());
  if (!hands[0].alone) while (hands.length < n) hands.push(await Hand.make());
  return hands.slice(0, n);
}
const dismiss = (soon: boolean) => { clearTimeout(resting); resting = setTimeout(() => { hands.forEach((h) => h.close()); hands = []; }, soon ? 0 : 40000); };

/* ------------------------------------------------------------------ working it out */

const shot = (d: ImageData): Shot => ({ w: d.width, h: d.height, px: d.data });
const packed = (m: Uint8Array) => deflateSync(m.map((v) => (v + 2) >> 2), { level: 1 });
/** Pictures in the order they were gone through. Those without a mask of their own lie between two that have one. */
interface Row { t: number; z: Uint8Array | null; share: number }

/** Takes masks in, calms them against their neighbours and packs them. */
class Packer {
  rows: Row[] = [];
  /** The last mask as it was found, to go on from there. */
  private two: { row: Row; m: Uint8Array; look: Uint8Array }[] = [];
  between(t: number) { this.rows.push({ t, z: null, share: 0 }); }
  add(t: number, m: Uint8Array, look: Uint8Array, share: number) {
    const row: Row = { t, z: null, share }, q = this.two;
    this.rows.push(row);
    q.push({ row, m, look });
    if (q.length === 1) return;
    if (q.length === 2) { q[0].row.z = packed(q[0].m); return; }
    const [a, b, c] = q;
    b.row.z = packed(calm(a.m, b.m, c.m, a.look, b.look, c.look));
    q.shift();
  }
  end(): Row[] { for (const x of this.two) x.row.z ??= packed(x.m); return this.rows; }
}

/** Puts rows into one piece. */
function joined(rows: Row[], w: number, h: number, what: What, from: number, to: number): Stretch {
  rows.sort((a, b) => a.t - b.t);
  const z = rows.filter((r) => r.z), at = new Uint32Array(z.length + 1), k = new Float32Array(rows.length);
  z.forEach((r, i) => { at[i + 1] = at[i] + r.z!.length; });
  const all = new Uint8Array(at[z.length]);
  z.forEach((r, i) => all.set(r.z!, at[i]));
  let n = -1;
  rows.forEach((r, i) => { if (r.z) n++; k[i] = clamp(r.z ? n : n + 0.5, 0, Math.max(0, z.length - 1)); });
  return { from, to, w, h, what, share: z.reduce((s, r) => s + r.share, 0) / Math.max(1, z.length), t: Float64Array.from(rows, (r) => r.t), k, at, z: all, made: Date.now() };
}
const rowsOf = (s: Stretch): Row[] => [...s.t].map((t, i) => ({ t, z: s.k[i] % 1 ? null : s.z.slice(s.at[s.k[i]], s.at[s.k[i] + 1]), share: s.share }));

/** A photo. */
async function photo(id: Id, c: Cut, { on, stop }: Job): Promise<Stretch> {
  await ensureBitmap(id, PHOTO);
  const b = bitmapOf(id, () => {}, PHOTO), a = assetOf(id)!;
  if (!b?.src) throw new Error('no picture');
  const [hand] = await crew(1), d = drawn(b.src, a.w, a.h, PHOTO);
  // how long it takes is not known beforehand; the bar keeps moving and never arrives too early
  const t0 = performance.now(), tick = setInterval(() => { if (!stop.aborted) on(1 - Math.exp(-(performance.now() - t0) / 4000)); }, 120);
  try {
    const f = await aborted(stop, hand.find(shot(d), { what: c.what, taps: c.at?.map(([x, y]) => [x, y]) }));
    return joined([{ t: 0, z: packed(f.mask), share: f.share }], d.width, d.height, f.what, 0, FOREVER);
  } finally { clearInterval(tick); }
}
/** Small pixels of a picture, on white where it is see-through. */
function drawn(src: CanvasImageSource, w: number, h: number, side: number): ImageData {
  const k = Math.min(1, side / Math.max(w, h)), c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true })!;
  c.width = Math.max(16, Math.round(w * k)); c.height = Math.max(16, Math.round(h * k));
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, c.width, c.height);
  return x.getImageData(0, 0, c.width, c.height);
}
/** Ends at once when it is stopped, whatever the worker is still busy with. */
const aborted = <T>(stop: AbortSignal, p: Promise<T>) => new Promise<T>((ok, no) => { const f = () => no(new Cancelled()); if (stop.aborted) return f(); stop.addEventListener('abort', f, { once: true }); p.then(ok, no).finally(() => stop.removeEventListener('abort', f)); });

/** Goes through part of a video or of a picture that moves. The times are those of the file, or numbers of pictures. */
type Go = (from: number, to: number, side: number, see: (d: ImageData, t: number) => void | Promise<void>, job: Job) => Promise<void>;
function wayThrough(id: Id): Go {
  if (!assetOf(id)?.loop) return (from, to, side, see, job) => look(id, from, to, side, () => see, job);
  return async (from, to, side, see, { on, stop }) => {
    const l = loopOf(id, () => {})!, a = Math.max(0, Math.ceil(from)), b = Math.min(l.ends.length, to);
    for (let n = a; n < b; n++) { await see(drawn(l.pic(n, 'cut') as CanvasImageSource, l.w, l.h, side), n); on((n - a) / (b - a)); await breathe(); if (stop.aborted) throw new Cancelled(); }
  };
}

/** Whether a video is about people, from a few pictures of it. */
async function peopled(go: Go, from: number, to: number, hand: Hand, job: Job): Promise<boolean> {
  const seen: boolean[] = [];
  for (const k of [0.3, 0.7, 0.5]) {
    if (seen.length === 2 && seen[0] === seen[1]) break;
    const t = from + (to - from) * k;
    let d: ImageData | null = null;
    const once = new AbortController();
    await go(t, Math.max(t + 0.35, t + 1e-3), 256, (x) => { d ??= x; once.abort(); }, { on: () => {}, stop: once.signal }).catch(() => {});
    if (job.stop.aborted) throw new Cancelled();
    if (d) seen.push(await aborted(job.stop, hand.crowd(shot(d))));
  }
  return seen.filter((v) => v).length * 2 > seen.length;
}

/** The mask of a picture close by. `age` counts for how long the thing has not been seen. */
interface Near { mask: Uint8Array; w: number; h: number; age: number }
/** A video. `old` is what is known already; it is only made longer. */
async function film(m: MediaItem, c: Cut, old: Stretch | undefined, job: Job): Promise<Stretch> {
  const a = assetOf(m.asset)!, go = wayThrough(m.asset), loop = a.loop ? (await ensureBitmap(m.asset), loopOf(m.asset, () => {})) : null, { stop } = job;
  let [lo, hi] = rangeOf(m);
  // a little more than asked for, so small trims later need no second pass
  if (loop) hi = loop.ends.length; else { lo = Math.max(0, lo - 0.5); hi = Math.min(a.dur || hi, hi + 0.5); }
  const [first] = await crew(1), what: What = old?.what ?? (c.what !== 'auto' ? c.what : (await peopled(go, loop ? 0 : m.in, loop ? hi : hi - 0.5, first, job)) ? 'people' : 'thing');
  const taps = what === 'tap' ? (c.at ?? []).map(([x, y, t]) => ({ x, y, t: loop ? picAt(loop, t) : t })).sort((x, y) => x.t - y.t) : [];
  // what was tapped is followed from there in both directions
  const from = taps.length ? clamp(taps[0].t - (loop ? 0 : 0.01), 0, hi) : lo;
  if (old) { lo = Math.min(lo, old.from); hi = Math.max(hi, old.to); } else if (taps.length) { lo = Math.min(lo, from); hi = Math.max(hi, from + (loop ? 1 : 0.2)); }
  const parts: { a: number; b: number; back?: boolean; near?: Near }[] = [], edge = (i: number): Near | undefined => (old && what !== 'people' ? { mask: single(old, i), w: old.w, h: old.h, age: 0 } : undefined);
  // a stretch that gets longer goes on from its first and last picture, not from the times it was asked for
  if (!old) parts.push({ a: from, b: hi }); else if (hi > old.to + 1e-3) parts.push({ a: old.t[old.t.length - 1], b: hi, near: edge(old.at.length - 2) });
  if (lo < (old?.from ?? from) - 1e-3) parts.push({ a: lo, b: old?.t[0] ?? from, back: true, near: edge(0) });

  const rows: Row[] = old ? rowsOf(old) : [], whole = parts.reduce((s, p) => s + p.b - p.a, 0) || 1, side = c.fine ? FINE : FILM, quiet: Job = { on: () => {}, stop };
  let done = 0, size = { w: old?.w ?? 0, h: old?.h ?? 0 }, team: Hand[] = [], start: Promise<Near | null> | undefined;
  const free: Hand[] = [], waiting: ((h: Hand) => void)[] = [];
  const give = (h: Hand) => { const w = waiting.shift(); if (w) w(h); else free.push(h); }, take = () => new Promise<Hand>((ok) => { const h = free.pop(); if (h) ok(h); else waiting.push(ok); });
  give(first); team = [first];

  for (const p of parts) {
    const pack = new Packer(), open: Promise<unknown>[] = [], say = (t: number) => job.on(clamp((done + (p.back ? p.b - t : t - p.a)) / whole, 0, 1));
    // `near` is the mask the next pictures start from. In the second direction that is the one of the first picture in the first direction
    let chain: Promise<unknown> = Promise.resolve(), near: Promise<Near | null> = p.near ? Promise.resolve(p.near) : p.back && start ? start : Promise.resolve(null), since = 1e9, searched = -1e9, n = 0, small: Float32Array | null = null;
    const one = async (d: ImageData, t: number) => {
      size = { w: d.width, h: d.height };
      const lk = lights(d.data), tiny = resize(lk, d.width, d.height, 24, 24), jump = !!small && tiny.reduce((s, v, i) => s + Math.abs(v - small![i]), 0) / 576 > 40, here = taps.filter((x) => Math.abs(x.t - t) < (loop ? 0.5 : 0.034)).map(({ x, y }): [number, number] => [x, y]);
      small = tiny;
      // every picture of a person stands for itself. A thing is followed from one to the next; those in between can be done at the same time by the others
      const link = what !== 'people' && (since >= team.length - 1 || here.length > 0 || (jump && what === 'thing')), before = jump && what === 'thing' ? Promise.resolve(null) : near, search = link && (jump || n - searched >= 12);
      since = link ? 0 : since + 1;
      if (search) searched = n;
      n++;
      const r = (async () => {
        const like = what === 'people' ? null : await before, h = await take();
        try { return { f: await h.find(shot(d), { what, film: true, fine: c.fine, like: like ?? undefined, taps: here, search }), like }; } finally { give(h); }
      })();
      r.catch(() => {});
      if (link) { near = r.then(({ f, like }) => (f.share > 5e-4 ? { mask: f.mask, w: d.width, h: d.height, age: 0 } : like && like.age < 6 ? { ...like, age: like.age + 1 } : null)); near.catch(() => {}); if (!p.back && !p.near) start ??= near; }
      chain = chain.then(async () => { const { f } = await r; pack.add(t, f.mask, lk, f.share); say(t); });
      chain.catch(() => {});
      open.push(chain);
      if (team.length === 1 && n === 1) { // the first one finds out how fast this device is at what, and then the others come
        if (!way && (c.fine || what !== 'people')) await aborted(stop, r);
        team = await crew((c.fine || what !== 'people') && way === 'gpu' ? 1 : clamp(Math.floor((navigator.hardwareConcurrency || 4) / 2), 1, 3));
        team.slice(1).forEach(give);
      }
      if (open.length >= team.length * 2 + 1) await aborted(stop, open.shift()!);
    };
    let last = -1;
    const apart = (t: number) => { if (!loop && last >= 0 && t - last < GAP) { pack.between(t); return false; } last = t; return true; };
    if (!p.back) await go(p.a, p.b, side, async (d, t) => { if ((!old || t > p.a + 1e-3) && apart(t)) await one(d, t); }, quiet);
    else for (let b = p.b, step = loop ? 24 : 0.8; b > p.a + 1e-3; b -= step) { // backwards: a handful of pictures is read at a time and gone through from its end
      const group: { d: ImageData; t: number }[] = [], a = Math.max(p.a, b - step);
      last = -1;
      await go(a, b, side, (d, t) => { if (t < b - 1e-4 && (t >= a - 1e-4 || a <= p.a) && apart(t)) group.push({ d, t }); }, quiet);
      for (const x of group.reverse()) await one(x.d, x.t);
    }
    await aborted(stop, chain);
    rows.push(...pack.end());
    done += p.b - p.a;
  }
  const seen = new Set<number>(), own = rows.filter((r) => { const k = Math.round(r.t * 2000); return !seen.has(k) && !!seen.add(k); });
  return joined(own, size.w, size.h, what, loop ? 0 : lo, loop ? FOREVER : hi);
}

const busyWith = new Map<string, Promise<unknown>>();
/** Works out what a clip still lacks. Tells what was found. */
export async function cutClip(m: MediaItem, job: Job): Promise<{ what: What; share: number }> {
  const c = m.cut!, key = keyOf(m, c);
  await busyWith.get(key)?.catch(() => {}); // the same thing is being done already
  const l = await load(key), have = stretchOf(m, l);
  if (have) return have;
  const range = rangeOf(m), near = l.find((s) => s.from <= range[1] + 0.5 && s.to >= range[0] - 0.5);
  const work = isFilm(m.asset) ? film(m, c, near, job) : photo(m.asset, c, job);
  busyWith.set(key, work);
  try {
    const s = await work;
    await keep(key, m.asset, [...l.filter((o) => o !== near && !(o.from >= s.from && o.to <= s.to)), s]);
    dismiss(false);
    return s;
  } catch (e) { dismiss(true); throw e; } finally { busyWith.delete(key); }
}

/* ------------------------------------------------------------------ handing them out */

/** Masks taken out of their packing a moment ago. */
const open = new Map<string, Uint8Array>();
function remember(key: string, make: () => Uint8Array): Uint8Array {
  let v = open.get(key);
  if (v) open.delete(key); else v = make();
  open.set(key, v);
  if (open.size > 14) open.delete(open.keys().next().value!);
  return v;
}
/** The n-th mask of a stretch. */
function single(s: Stretch, n: number): Uint8Array { const o = inflateSync(s.z.subarray(s.at[n], s.at[n + 1]), { out: new Uint8Array(s.w * s.h) }); for (let i = 0; i < o.length; i++) o[i] = o[i] >= 63 ? 255 : o[i] << 2; return o; }

const NOTHING: CutMask = { w: 1, h: 1, v: new Uint8Array(1), ver: '' };
/**
 * The mask of a clip at time `t` of its file, or undefined while there is none. `mix`: share of the following picture.
 * `peek` only tells whether there is one.
 */
export function cutAt(m: MediaItem, t: number, mix = 0, peek = false): CutMask | undefined {
  const c = m.cut;
  if (!c || !canCut(m)) return undefined;
  const key = keyOf(m, c), l = known.get(key);
  if (!l) { void load(key); return undefined; }
  const a = assetOf(m.asset);
  if (a?.loop) { const p = loopOf(m.asset, () => cutVersion.value++); if (!p) return undefined; t = picAt(p, t); }
  const s = l.find((x) => x.from <= t + 0.06 && x.to >= t - 0.06);
  if (!s?.t.length) return undefined;
  if (peek) return NOTHING;
  let i = 0, j = s.t.length - 1;
  while (i < j) { const q = (i + j + 1) >> 1; if (s.t[q] <= t + 0.004) i = q; else j = q - 1; }
  const k = s.k[i] + (mix && i + 1 < s.k.length ? mix * (s.k[i + 1] - s.k[i]) : 0), n = Math.floor(k), f = Math.round((k - n) * 8) / 8, { w, h } = s, id = `${key}|${s.made}|`;
  const of = (x: number) => remember(id + x, () => single(s, x));
  let v = f && n + 1 < s.at.length - 1 ? remember(`${id}${n + f}`, () => { const x = of(n), y = of(n + 1), o = new Uint8Array(x.length), r = Math.round(f * 256); for (let q = 0; q < o.length; q++) o[q] = (x[q] * (256 - r) + y[q] * r) >> 8; return o; }) : of(n);
  let ver = `${id}${n + f}`;
  if (c.grow || c.soft) { const u = Math.max(w, h), from = v; ver += `|${c.grow ?? 0},${c.soft ?? 0}`; v = remember(ver, () => shape(from, w, h, ((c.grow ?? 0) / 100) * 0.022 * u, ((c.soft ?? 0) / 100) * 0.06 * u)); }
  if (c.brush?.length) { const from = v; ver += `|${strokesId(c.brush)}`; v = remember(ver, () => painted(from, w, h, c.brush!)); }
  return { w, h, v, ver };
}

const numbers = new WeakMap<object, number>();
let serial = 0;
const strokesId = (b: object) => { let n = numbers.get(b); if (!n) numbers.set(b, (n = ++serial)); return n; };
let board: HTMLCanvasElement | null = null, paint: { b: CutStroke[]; w: number; h: number; px: Uint8ClampedArray } | null = null;
/** Lays what was painted by hand over a mask. */
function painted(m: Uint8Array, w: number, h: number, b: CutStroke[]): Uint8Array {
  if (paint?.b !== b || paint.w !== w || paint.h !== h) {
    board ??= document.createElement('canvas');
    board.width = w; board.height = h;
    const c = board.getContext('2d', { willReadFrequently: true })!;
    c.lineCap = c.lineJoin = 'round';
    for (const s of b) { c.strokeStyle = s.add ? '#fff' : '#000'; c.lineWidth = Math.max(1, s.w * Math.max(w, h)); c.beginPath(); trace(c, s.p, w, h); c.stroke(); }
    paint = { b, w, h, px: c.getImageData(0, 0, w, h).data };
  }
  const o = new Uint8Array(m.length), { px } = paint;
  for (let i = 0, j = 0; i < o.length; i++, j += 4) { const a = px[j + 3]; o[i] = a ? Math.round((m[i] * (255 - a) + px[j] * a) / 255) : m[i]; }
  return o;
}
