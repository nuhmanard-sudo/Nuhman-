/** Cutting people and things out of photos and videos. The masks are worked out once, kept on the phone and handed to whoever draws the clip. */
import { signal } from '@preact/signals';
import { deflateSync, inflateSync } from 'fflate';
import { db } from '@/lib/db';
import { clamp, cutAnew, every, srcSpan, type Cut, type CutStroke, type Id, type MediaItem, type Project } from '../model';
import { breathe, Cancelled, lit, NoAnswer, slate, timesAway, within } from '../stop';
import { assetOf, bitmapOf, ensureBitmap, loopOf } from '../media/assets';
import { picAt } from '../media/loops';
import { look, type Job } from '../media/watch';
import { trace } from '../gl/field';
import { calm, deepest, lights, resize, shape, share } from './mask';
import type { About, Found, Shot, What, Wish } from './find';
import type { Way } from './net';
import type { Ask, Step } from './worker';

/** Masks of one stretch of a file. Time is in seconds of the file; in pictures that go round, it is the number of the picture. */
interface Stretch {
  from: number; to: number; w: number; h: number;
  what: What; /** Share of the pictures that is left, on average. */ share: number;
  /** When each picture begins, and which mask it has. 3.5 is half of the third and half of the fourth. */
  t: Float64Array; k: Float32Array;
  /** Where each packed mask begins in `z`. */
  at: Uint32Array; z: Uint8Array;
  made: number;
  /** Everything that was tapped was looked for, so when there is nothing in it, there is nothing. */
  sure?: true;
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
/** Less than this share of the picture is nothing. */
export const NOTHING_THERE = 5e-4;

export interface CutJob extends Job {
  /** The moment to begin with, in seconds of the file: what is being looked at comes first. */
  first?: number;
  /** Told every now and then how much was found so far, as a share of the picture that shows most of it. */
  seen?(share: number): void;
}

export const canCut = (m: Pick<MediaItem, 'asset' | 'sub'>): boolean => { const a = assetOf(m.asset); return !m.sub && (a?.kind === 'video' || a?.kind === 'image'); };
const isFilm = (id: Id) => assetOf(id)?.kind === 'video' || !!assetOf(id)?.loop;
/**
 * A film in which things were tapped on at several moments, once for each of these moments. What was tapped at one is followed from there on its own, and
 * what they all found is laid together when it is drawn. So a thing that got lost on the way and is tapped on again further on stays cut out up to there,
 * and something small is not forgotten beside something large.
 */
function moments(m: MediaItem): MediaItem[] {
  const c = m.cut!, l = new Map<number, NonNullable<Cut['at']>>();
  if (c.what === 'tap' && isFilm(m.asset)) for (const p of c.at ?? []) l.set(p[2], [...(l.get(p[2]) ?? []), p]);
  return l.size > 1 ? [...l.values()].map((at) => ({ ...m, cut: { ...c, at } })) : [m];
}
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
/** A moment that was tapped, as stretches count time. The picture on the screen began at it or before, but its time is rounded; and this short of the end the preview stops. */
const moment = (id: Id, t: number): number => { const a = assetOf(id), l = a?.loop && loopOf(id, () => {}); return l ? picAt(l, t) : clamp(t + 1e-3, 0, Math.max(0, (a?.dur || FOREVER) - 0.02)); };

/* ------------------------------------------------------------------ keeping */

const known = new Map<string, Stretch[]>();
const loading = new Map<string, Promise<void>>();
/** Earlier versions kept empty stretches where a clip ended before the moment that was tapped, or where a tap fell between two pictures. */
const useful = (s: Stretch) => s.sure || s.what !== 'tap' || s.to >= FOREVER || s.share >= NOTHING_THERE;
async function load(key: string): Promise<Stretch[]> {
  let p = loading.get(key);
  if (!p) loading.set(key, (p = db.get<Stretch[]>('kv', key).catch(() => undefined).then((l) => { if (!known.has(key)) { known.set(key, (l ?? []).filter(useful)); if (l?.length) cutVersion.value++; } })));
  await p;
  return known.get(key)!;
}
/** Kept in storage for every file: so many ways of cutting it. The oldest go, but none that the open project needs: it would be worked out again after every start. */
const WAYS = 8;
let needed: () => readonly string[] = () => [];
export const needIs = (f: typeof needed) => { needed = f; };
async function keep(key: string, asset: Id, l: Stretch[]) {
  known.set(key, l);
  cutVersion.value++;
  await db.spare('kv', key, l).catch(() => {}); // no room: they are worked out again next time
  const all = (await db.keys('kv').catch(() => [])).filter((k) => k.startsWith(`cut:${asset}:`)), stay = new Set([key, ...needed()]);
  const rest = all.filter((k) => !stay.has(k)), room = Math.max(0, WAYS - (all.length - rest.length));
  if (rest.length <= room) return;
  const made = await Promise.all(rest.map(async (k) => ({ k, at: Math.max(0, ...((await db.get<Stretch[]>('kv', k)) ?? []).map((s) => s.made)) })));
  for (const { k } of made.sort((a, b) => b.at - a.at).slice(room)) await db.del('kv', k);
}
const stretchOf = (m: MediaItem, l: Stretch[] | undefined) => l?.find((s) => covered(s, rangeOf(m)));
const lacks = async (m: MediaItem) => !stretchOf(m, await load(cutKey(m)));
/** True when something still has to be worked out before this clip looks as it should. */
export const lacksCut = async (m: MediaItem): Promise<boolean> => !!m.cut && canCut(m) && !(m.cut.what === 'tap' && !m.cut.at?.length) && (await Promise.all(moments(m).map(lacks))).includes(true);
/** Every clip that is to be cut out, also inside combined ones. */
export function cutClips(p: Project): MediaItem[] { const l: MediaItem[] = []; every(p, (i) => { if (i.kind === 'media' && i.cut && !i.off) l.push(i); }); return l; }
/** Two clips with the same one need the same masks, as far as they show the same part of a file. */
export const cutKey = (m: MediaItem): string => (m.cut ? keyOf(m, m.cut) : '');
/** Under which names the masks of a clip are kept: those of every moment that was tapped by themselves. */
export const cutKeys = (m: MediaItem): string[] => (m.cut ? moments(m).map(cutKey) : []);
/** What is known about a clip's cut-out. */
export function cutInfo(m: MediaItem): { what: What; share: number } | undefined {
  const l = m.cut ? moments(m).map((x) => stretchOf(x, known.get(cutKey(x)))) : [];
  return l.reduce((a, b) => a && b && (b.share > a.share ? b : a), l[0]);
}

/* ------------------------------------------------------------------ helpers that do the work */

/** What was noted as `kathrika.cut.way` is not believed any more: versions before gave the chip up for good as soon as the phone had taken it away once. It is tried again. */
const WAY = 'kathrika.cut.by', TOOK = 'kathrika.cut.took', WHO = 'the background removal';
/** `usual`: the faster way on this phone, as far as that is known. `way`: the one that is taken now. `losses`: how often the phone took the chip away. */
let usual: Way | null = null, way: Way | null = null, took: Record<string, number> = {}, losses = 0;
try { usual = way = localStorage.getItem(WAY) as Way | null; took = JSON.parse(localStorage.getItem(TOOK) ?? '{}'); } catch { /* no storage here */ }
/**
 * `lost`: the phone took the graphics chip away after so many milliseconds with a picture, as it may when another app was open or memory is short. Then the
 * processor goes on with this clip, and the next one gets the chip again. But one that was taken away because it hung, or for the third time, with this app
 * on the screen all the while (`since`), cannot stand the work.
 */
const settle = (w: Way | null, lost?: number, since = timesAway()) => {
  if (!w || w === way || way === 'cpu') return; // other helpers may still speak of the chip
  way = w;
  if (lost !== undefined && (since !== timesAway() || (lost < 8000 && ++losses < 3))) { broken = true; return; }
  usual = w;
  try { localStorage.setItem(WAY, w); } catch { /* no storage here */ }
};
/** For the report of a problem: how this phone does it, and how long the steps took the last time. Empty when it was never used. */
export function cutFacts(): string {
  const l = Object.entries(took).map(([k, ms]) => `${k} ${ms} ms`);
  return l.length ? `${way === 'gpu' ? 'graphics chip' : way ? 'processor' : 'not settled'} (${l.join(', ')})` : '';
}
type Chosen = { way: Way | null; lost?: number };
type Answer = Found & Chosen & { /** The graphics chip can be tried now. */ open?: boolean };

/** One worker, or the page itself where workers are not allowed. */
class Hand {
  private n = 0;
  private waiting = new Map<number, { ok(v: unknown): void; no(e: Error): void }>();
  private w: Worker | null = null;
  /** What it is busy with, and how many steps it has gone. */
  private step = '';
  private steps = 0;
  /** How often the app had left the screen when the helper started. */
  private since = 0;
  private constructor(private here: { find(s: Shot, o: Wish): Promise<Found>; about(s: Shot): Promise<About>; way: Way | null; free(): void } | null) {}
  static async make(): Promise<Hand> {
    const h = new Hand(null);
    try { await h.start(true); return h; } catch { h.w?.terminate(); const { Finder } = await import('./find'); return new Hand(new Finder(new URL('./', document.baseURI).href, way, false, (_, t) => { took = t; })); }
  }
  private start(gpu: boolean): Promise<unknown> {
    const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = ({ data }: MessageEvent<Step | { id: number; out?: unknown; err?: string; took: Step['took'] }>) => {
      this.steps++;
      if (Object.keys(data.took).length) ({ took } = data);
      if ('step' in data) { this.step = data.step; return; }
      const x = this.waiting.get(data.id);
      this.waiting.delete(data.id);
      if (data.err) x?.no(new Error(data.err)); else x?.ok(data.out);
    };
    w.onerror = (e) => this.fail(new Error(e.message || 'worker'));
    this.w = w; this.since = timesAway();
    return within(20000, this.ask({ op: 'start', at: new URL('./', document.baseURI).href, way, gpu }));
  }
  private fail(e: Error) { for (const x of this.waiting.values()) x.no(e); this.waiting.clear(); }
  private ask<T>(r: Ask, give: Transferable[] = []): Promise<T> {
    const id = ++this.n;
    return new Promise<T>((ok, no) => { this.waiting.set(id, { ok: ok as (v: unknown) => void, no }); this.w!.postMessage({ ...r, id }, give); });
  }
  /** Waits as long as it gets on: a slow phone is not a broken one. */
  private async patient<T>(ms: number, job: Promise<T>): Promise<T> {
    for (;;) {
      const n = this.steps;
      try { return await within(ms, job); } catch (e) {
        if (!(e instanceof NoAnswer)) throw e;
        if (n === this.steps) throw new NoAnswer(`${WHO}${this.step && ` (${this.step})`}`);
      }
    }
  }
  /**
   * The graphics chip hangs, and the helper with it. Another one goes on with the processor. Where that one does not get going either, as on a simulated
   * iPhone, the work is done here on the page, as on a phone that has no helpers at all: slower, but the background comes off. Before, the pictures that
   * were still on their way went to a helper that had never started.
   */
  private anew(): Promise<void> { return (this.renew ??= this.again().finally(() => { this.renew = null; })); }
  /** One new helper serves all the pictures that were on their way when the chip hung: each of them asks for it, and none takes it away from the others. */
  private renew: Promise<void> | null = null;
  private async again() {
    if (this.here) return;
    this.w?.terminate();
    this.fail(new NoAnswer(WHO));
    settle('cpu');
    try { await this.start(false); } catch (e) {
      console.warn('the background removal goes on without a helper', String(e));
      this.w?.terminate(); this.w = null;
      this.fail(new NoAnswer(WHO));
      const { Finder } = await import('./find');
      this.here = new Finder(new URL('./', document.baseURI).href, way, false, (_, t) => { took = t; });
    }
  }
  async find(shot: Shot, wish: Wish): Promise<Answer> {
    if (this.here) { await breathe(); return { ...(await this.here.find(shot, wish)), way: this.here.way }; }
    const ask = (s: Shot) => this.patient(90000, this.ask<Answer>({ op: 'find', shot: s, wish }, [s.px.buffer as ArrayBuffer])), spare = way === 'gpu' ? { ...shot, px: shot.px.slice() } : null;
    let r: Answer;
    try { r = await ask(shot); } catch (e) { if (!spare || !(e instanceof NoAnswer)) throw e; await this.anew(); if (this.here) return this.find(spare, wish); r = await ask(spare); }
    settle(r.way, r.lost, this.since);
    return r;
  }
  about(shot: Shot): Promise<About> { return this.here ? this.here.about(shot) : this.patient(90000, this.ask<About>({ op: 'about', shot }, [shot.px.buffer as ArrayBuffer])); }
  /** Finds out whether the graphics chip is faster, once on each phone. */
  async trial() {
    if (this.here || way) return;
    try { const r = await this.patient(30000, this.ask<Chosen>({ op: 'trial' })); settle(r.way, r.lost, this.since); } catch (e) { if (!(e instanceof NoAnswer)) throw e; await this.anew(); }
    try { localStorage.setItem(TOOK, JSON.stringify(took)); } catch { /* no storage here */ }
  }
  get alone() { return !this.w; }
  close() { this.w?.terminate(); this.here?.free(); this.fail(new Cancelled()); try { localStorage.setItem(TOOK, JSON.stringify(took)); } catch { /* no storage here */ } }
}
let hands: Hand[] = [], resting: ReturnType<typeof setTimeout> | undefined, using = 0, broken = false;
/** `n` helpers. */
async function crew(n: number): Promise<Hand[]> {
  if (!hands.length) hands.push(await Hand.make());
  if (!hands[0].alone) while (hands.length < n) hands.push(await Hand.make());
  return hands.slice(0, n);
}
/** Helpers stay for a while after their work, since loading the networks takes a moment. When something broke they go at once, and the next ones start anew. */
async function withCrew<T>(work: () => Promise<T>): Promise<T> {
  clearTimeout(resting);
  using++;
  try { return await work(); } catch (e) { if (!(e instanceof Cancelled)) broken = true; throw e; } finally { if (!--using) { if (broken) letGo(); else resting = setTimeout(letGo, 40000); } }
}
/** Gives their memory back, unless they are at work. */
function letGo() { clearTimeout(resting); if (using) return; hands.forEach((h) => h.close()); hands = []; broken = false; way = usual; }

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
  /** What is settled by now. The very first mask counts as well, although it may still change a little. */
  settled(): Row[] { const q = this.two, last = q[q.length - 1]; return !last ? [] : q.length < 2 ? [{ ...last.row, z: packed(last.m) }] : this.rows.slice(0, this.rows.indexOf(last.row)); }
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

/** `share` tells whether anything was found at all. On average that would come to nothing for a thing that is seen for three seconds of ten minutes, so a long film counts as this many masks, which is about a minute. */
const MANY = 600;
/** Puts rows into one piece. */
function joined(rows: Row[], w: number, h: number, what: What, from: number, to: number): Stretch {
  rows.sort((a, b) => a.t - b.t);
  const z = rows.filter((r) => r.z), at = new Uint32Array(z.length + 1), k = new Float32Array(rows.length);
  z.forEach((r, i) => { at[i + 1] = at[i] + r.z!.length; });
  const all = new Uint8Array(at[z.length]);
  z.forEach((r, i) => all.set(r.z!, at[i]));
  let n = -1;
  rows.forEach((r, i) => { if (r.z) n++; k[i] = clamp(r.z ? n : n + 0.5, 0, Math.max(0, z.length - 1)); });
  return { from, to, w, h, what, share: Math.min(1, z.reduce((s, r) => s + r.share, 0) / clamp(z.length, 1, MANY)), t: Float64Array.from(rows, (r) => r.t), k, at, z: all, made: Date.now(), sure: true };
}
const rowsOf = (s: Stretch): Row[] => { const share = s.share * Math.min(1, MANY / Math.max(1, s.at.length - 1)); return [...s.t].map((t, i) => ({ t, z: s.k[i] % 1 ? null : s.z.slice(s.at[s.k[i]], s.at[s.k[i] + 1]), share })); };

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
  return async (from, to, side, see, { on, stop, rest }) => {
    // asked for anew each time: while this goes on, others may need the room
    const again = async () => { await ensureBitmap(id); return loopOf(id, () => {})!; };
    let l = await again();
    const a = Math.max(0, Math.ceil(from)), b = Math.min(l.ends.length, to);
    for (let n = a; n < b; n++) { await rest?.(); if (stop.aborted) throw new Cancelled(); l = await again(); await see(drawn(l.pic(n, 'cut') as CanvasImageSource, l.w, l.h, side), n); on((n - a) / (b - a)); await breathe(); if (stop.aborted) throw new Cancelled(); }
  };
}

/** How bright a picture is all over, on a small grid, and how far two such pictures are apart (0 to 255). */
const tinyOf = (l: Uint8Array, w: number, h: number) => resize(l, w, h, 24, 24), apart = (a: Float32Array, b: Float32Array) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length;
interface Look { is: About; tiny: Float32Array }
/**
 * What a video is about on the whole, and at `from`, where the work begins. Two pictures that agree are enough for the whole. One look can be wrong, so
 * people need a second one in the same scene. Nobody there yet, in a scene that does have people later on, still counts as people.
 */
async function subject(go: Go, from: number, [a, b]: number[], next: number, hand: Hand, job: Job): Promise<{ what: What; first: What }> {
  const glance = async (t: number): Promise<Look | null> => {
    let d: ImageData | null = null;
    const once = new AbortController();
    await go(t, t + 0.35, 256, (x) => { d ??= x; once.abort(); }, { on: () => {}, stop: once.signal }).catch(() => {});
    if (job.stop.aborted) throw new Cancelled();
    const p = d as ImageData | null;
    return p && { tiny: tinyOf(lights(p.data), p.width, p.height), is: await aborted(job.stop, hand.about(shot(p))) };
  };
  const here = await glance(from), seen = here ? [here] : [], people = () => seen.filter((x) => x.is === 'people').length;
  for (const k of [0.3, 0.7, 0.5]) { if (people() > 1 || seen.length - people() > 1) break; const x = await glance(a + (b - a) * k); if (x) seen.push(x); }
  const what: What = people() * 2 > seen.length ? 'people' : 'thing', same = seen.some((x) => x !== here && x.is === 'people' && apart(x.tiny, here!.tiny) < 30);
  if (!here?.is) return { what, first: what };
  return { what, first: same || (here.is === 'people' && (await glance(from + next))?.is !== 'thing') ? 'people' : 'thing' };
}
/** A picture on its way: its brightness, the same on a small grid, and the points that were tapped in it. */
interface Pic { d: ImageData; t: number; lk: Uint8Array; tiny: Float32Array; here: [number, number][] }
/** For so many masks a thing that is not seen is still looked for where it was. */
const AWAY = 6;
/** The mask of a picture close by. `age` counts for how long the thing has not been seen. */
interface Near { mask: Uint8Array; w: number; h: number; age: number }
/** Stopped, with what was there by then. */
class Partly extends Cancelled { constructor(readonly s: Stretch) { super(); } }
/** A video. `old` is what is known already; it is only made longer. `part` gets what is there while the rest is still being worked out. */
async function film(m: MediaItem, c: Cut, old: Stretch | undefined, job: CutJob, part: (s: Stretch) => void): Promise<Stretch> {
  const a = assetOf(m.asset)!, go = wayThrough(m.asset), loop = a.loop ? (await ensureBitmap(m.asset), loopOf(m.asset, () => {})) : null, { stop } = job;
  let [lo, hi] = rangeOf(m);
  // a little more than asked for, so small trims later need no second pass
  if (loop) hi = loop.ends.length; else { lo = Math.max(0, lo - 0.5); hi = Math.min(a.dur || hi, hi + 0.5); }
  const taps = c.what === 'tap' ? (c.at ?? []) : [];
  // what was tapped is followed from there in both directions, also into a clip that ends before it, and what is looked at comes first
  const from = taps.length ? moment(m.asset, taps[0][2]) : job.first === undefined ? lo : clamp(loop ? picAt(loop, job.first) : job.first, lo, hi - (loop ? 1 : 0.3));
  if (old) { lo = Math.min(lo, old.from); hi = Math.max(hi, old.to); } else if (taps.length) { lo = Math.min(lo, from); hi = Math.max(hi, from + (loop ? 1 : 0.2)); }
  /** What was tapped in the picture that comes first. A clip that an earlier version turned round may have points that lie outside the file. */
  const points = taps.filter(([, , t]) => loop || Math.abs(t - from) < 0.06).map(([x, y]): [number, number] => [x, y]);
  // with `auto` the clip is about what most of its pictures show, and a scene that begins with a cut is judged for itself
  const auto = c.what === 'auto', [first] = await crew(1), about = auto && !old ? await subject(go, from, loop ? [0, hi] : [m.in, hi - 0.5], loop ? 6 : 0.4, first, job) : null;
  const what: What = old?.what ?? about?.what ?? (c.what as What), kind0 = about?.first ?? what, heavy = !!c.fine || what !== 'people' || kind0 !== 'people';
  const parts: { a: number; b: number; back?: boolean; near?: Near }[] = [];
  /** The mask at an end of what is known, to go on from there. When the thing was just away for a moment, that of the last time it was seen. */
  const edge = (i: number, on: 1 | -1): Near | undefined => {
    if (!old || (!auto && what === 'people')) return undefined;
    // with several helpers only every third picture is one that others go on from
    const { w, h } = old, last = old.at.length - 2, each = way === 'cpu' ? 3 : 1;
    for (let n = 0, k = i; n <= AWAY * each && k >= 0 && k <= last; n++, k += on) { const mask = single(old, k); if (share(mask, 127) > NOTHING_THERE) return { mask, w, h, age: Math.floor(n / each) }; }
    return { mask: single(old, i), w, h, age: 0 };
  };
  // a stretch that gets longer goes on from its first and last picture, not from the times it was asked for
  if (!old) parts.push({ a: from, b: hi }); else if (hi > old.to + 1e-3) parts.push({ a: old.t[old.t.length - 1], b: hi, near: edge(old.at.length - 2, -1) });
  if (lo < (old?.from ?? from) - 1e-3) parts.push({ a: lo, b: old?.t[0] ?? from, back: true, near: edge(0, 1) });

  const rows: Row[] = old ? rowsOf(old) : [], whole = parts.reduce((s, p) => s + p.b - p.a, 0) || 1, side = c.fine ? FINE : FILM, quiet: Job = { on: () => {}, stop, rest: job.rest };
  let done = 0, size = { w: old?.w ?? 0, h: old?.h ?? 0 }, team: Hand[] = [], start: Promise<Near | null> | undefined;
  const free: Hand[] = [], waiting: ((h: Hand) => void)[] = [];
  const give = (h: Hand) => { const w = waiting.shift(); if (w) w(h); else free.push(h); }, take = () => new Promise<Hand>((ok) => { const h = free.pop(); if (h) ok(h); else waiting.push(ok); });
  give(first); team = [first];
  /** The part being gone through, and how far it has got. */
  const now: { p?: (typeof parts)[number]; pack?: Packer; at?: number } = {};
  let most = 0, told = -1e9;
  const all = (l: Row[], a: number, b: number) => { const seen = new Set<number>(), own = l.filter((r) => { const k = Math.round(r.t * 2000); return !seen.has(k) && !!seen.add(k); }); return joined(own, size.w, size.h, what, a, b); };
  /** Everything there is by now, in one piece. */
  const sofar = (p: (typeof parts)[number], l: Row[], at: number) => all([...rows, ...l], p.back ? at : old?.from ?? p.a, p.back ? hi : at);

  const through = async (p: (typeof parts)[number]) => {
    const pack = new Packer(), open: Promise<unknown>[] = [], say = (t: number) => {
      if (stop.aborted) return;
      now.at = t;
      job.on(clamp((done + (p.back ? p.b - t : t - p.a)) / whole, 0, 1));
      const l = pack.settled();
      if (l.length && performance.now() - told > (told < 0 ? 0 : 900)) { told = performance.now(); part(sofar(p, l, p.back ? Math.min(...l.map((r) => r.t)) : Math.max(...l.map((r) => r.t)))); job.seen?.(most); }
    };
    Object.assign(now, { p, pack, at: undefined });
    // `near` is the mask the next pictures start from. In the second direction that is the one of the first picture in the first direction
    let chain: Promise<unknown> = Promise.resolve(), near: Promise<Near | null> = p.near ? Promise.resolve(p.near) : p.back && start ? start : Promise.resolve(null), since = 1e9, searched = -1e9, n = 0;
    /** The scene: what it is about, and when to look whether somebody has come into view after all. That needs two looks in a row. */
    let kind = kind0, again = kind0 !== what && what === 'people' ? 12 : Infinity, votes = 0;
    // for how many pictures nobody has been seen, and what the last one with somebody looked like
    const gone: { n: number; last: Float32Array | null } = { n: 0, last: null };
    const ask = (x: Pic) => aborted(stop, first.about(shot(copyOf(x.d))));
    const one = async ({ d, t, lk, tiny, here }: Pic, fresh: boolean) => {
      // every picture of a person stands for itself. A thing is followed from one to the next; those in between can be done at the same time by the others,
      // but not with the graphics chip, which there is only one of
      const as = kind, alone = as !== 'people' && way !== 'cpu', link = as !== 'people' && (since >= (alone ? 0 : team.length - 1) || here.length > 0 || fresh), before = fresh ? Promise.resolve(null) : near, search = link && (fresh || n - searched >= 12);
      since = link ? 0 : since + 1;
      if (search) searched = n;
      n++;
      const r = (async () => {
        const like = as === 'people' ? null : await before, h = alone ? first : await take();
        try { if (stop.aborted) throw new Cancelled(); return { f: await h.find(shot(d), { what: as, film: true, fine: c.fine, like: like ?? undefined, taps: here, search }), like, h }; } finally { if (!alone) give(h); }
      })();
      r.catch(() => {});
      if (link) { near = r.then(({ f, like }) => (f.share > 5e-4 ? { mask: f.mask, w: d.width, h: d.height, age: 0 } : like && like.age < AWAY ? { ...like, age: like.age + 1 } : null)); near.catch(() => {}); if (!p.back && !p.near && n === 1) start = near; }
      chain = chain.then(async () => { const { f } = await r; most = Math.max(most, f.share); if (f.share > 0.002) Object.assign(gone, { n: 0, last: tiny }); else gone.n++; pack.add(t, f.mask, lk, f.share); say(t); });
      chain.catch(() => {});
      open.push(chain);
      // on a phone where nobody knows yet which engine is faster, they are compared on the first picture that is good for it
      if (!way && (as !== 'people' || c.fine)) { const { f, h } = await aborted(stop, r); if (f.open) await aborted(stop, h.trial()); }
      if (team.length === 1 && n === 1) { // then the others come
        team = await crew(heavy && way === 'gpu' ? 1 : clamp(Math.floor((navigator.hardwareConcurrency || 4) / 2), 1, 3));
        team.slice(1).forEach(give);
      }
      if (open.length >= team.length * 2 + 1) await aborted(stop, open.shift()!);
    };
    // the first pictures of a new scene are held back until it is clear what it is about
    let held: Pic[] | null = null, small: Float32Array | null = null, usual = 6;
    const scene = async () => {
      const l = held!;
      held = null;
      let is = await ask(l[0]);
      if (is === 'people') for (const i of new Set([l.length >> 1, l.length - 1])) if (i && (await ask(l[i])) === 'thing') { is = 'thing'; break; }
      kind = is ?? what; votes = 0; gone.n = 0; again = kind !== what && what === 'people' ? n + 12 : Infinity;
      for (const [i, x] of l.entries()) await one(x, !i);
    };
    const see = async (d: ImageData, t: number) => {
      const lk = lights(d.data), x: Pic = { d, t, lk, tiny: tinyOf(lk, d.width, d.height), here: old || p.back || n ? [] : points };
      const step = small ? apart(x.tiny, small) : 0, jump = step > 40 || (step > 20 && step > 4 * usual);
      if (!small) size = { w: d.width, h: d.height };
      small = x.tiny;
      usual += (step - usual) * 0.2;
      if (!auto) return one(x, jump && what === 'thing');
      // where an earlier stretch goes on, what was cut out at its end goes on, too
      if (old && !n && !held) kind = (await ask(x)) === 'people' ? 'people' : single(old, p.back ? 0 : old.at.length - 2).some((v) => v > 127) ? 'thing' : what;
      // a soft change of scenes has no jump, but nobody is seen any more and everything looks different
      else if (jump || (!held && kind === 'people' && gone.n > 8 && gone.last && apart(gone.last, x.tiny) > 30)) { if (held) await scene(); held = [x]; return; }
      if (held) { held.push(x); if (held.length >= 12) await scene(); return; }
      if (n >= again) { votes = (await ask(x)) === 'people' ? votes + 1 : 0; again = n + (votes ? 4 : 12); if (votes > 1) { kind = 'people'; again = Infinity; } }
      return one(x, false);
    };
    let last = -1;
    const far = (t: number) => { if (!loop && last >= 0 && t - last < GAP) { pack.between(t); return false; } last = t; return true; };
    if (!p.back) await go(p.a, p.b, side, async (d, t) => { if ((!old || t > p.a + 1e-3) && far(t)) await see(d, t); }, quiet);
    else for (let b = p.b, step = loop ? 24 : 0.8; b > p.a + 1e-3; b -= step) { // backwards: a handful of pictures is read at a time and gone through from its end
      const group: { d: ImageData; t: number }[] = [], a = Math.max(p.a, b - step);
      last = -1;
      await go(a, b, side, (d, t) => { if (t < b - 1e-4 && (t >= a - 1e-4 || a <= p.a) && far(t)) group.push({ d, t }); }, quiet);
      for (const x of group.reverse()) await see(x.d, x.t);
    }
    if (held) await scene();
    await aborted(stop, chain);
    rows.push(...pack.end());
    done += p.b - p.a;
  };
  try { for (const p of parts) await through(p); } catch (e) {
    const { p, pack, at } = now;
    if (!(e instanceof Cancelled) || loop || !p || !pack || at === undefined) throw e;
    throw new Partly(sofar(p, pack.end().filter((r) => (p.back ? r.t >= at - 1e-6 : r.t <= at + 1e-6)), at));
  }
  job.seen?.(most);
  return loop ? all(rows, 0, FOREVER) : all(rows, lo, hi);
}

const busyWith = new Map<string, Promise<unknown>>();
/** Works out what a clip still lacks. Tells what was found. */
export async function cutClip(m: MediaItem, job: CutJob): Promise<{ what: What; share: number }> {
  const l: MediaItem[] = [];
  for (const x of moments(m)) if (await lacks(x)) l.push(x);
  for (const [k, x] of l.entries()) await cutPart(x, { ...job, on: (d) => job.on((k + d) / l.length) });
  return cutInfo(m)!;
}
async function cutPart(m: MediaItem, job: CutJob): Promise<void> {
  const c = m.cut!, key = keyOf(m, c);
  await busyWith.get(key)?.catch(() => {}); // the same thing is being done already
  const l = await load(key);
  if (stretchOf(m, l)) return;
  // the way from a tap to a clip further on leads through what was found between them, however far that is
  const range = rangeOf(m), near = c.what === 'tap' ? [...l].sort((x, y) => y.to - y.from - (x.to - x.from))[0] : l.find((s) => s.from <= range[1] + 0.5 && s.to >= range[0] - 0.5);
  const withThis = (s: Stretch) => [...known.get(key)!.filter((o) => o !== near && !(o.from >= s.from && o.to <= s.to)), s], put = (s: Stretch) => keep(key, m.asset, withThis(s));
  const make = () => (isFilm(m.asset) ? film(m, c, near, job, (s) => { known.set(key, withThis(s)); cutVersion.value++; }) : photo(m.asset, c, job));
  // a photo that was empty because the graphics chip was taken away shows nobody, and that would be kept for good. Looking through a video sees to that by itself
  const work = withCrew(() => (assetOf(m.asset)?.kind === 'video' ? make() : lit(make, undefined, 0)));
  busyWith.set(key, work);
  try { await put(await work); } catch (e) {
    if (e instanceof Partly) await put(e.s); // so that nothing has to be done twice
    throw e;
  } finally { if (busyWith.get(key) === work) busyWith.delete(key); }
}
/** Everything that is still lacking, before a film is made. `failed` hears of clips that keep their background, because this device cannot do it. */
export async function cutAll(clips: MediaItem[], { on, stop, rest }: Job, failed: (m: MediaItem) => void): Promise<void> {
  const l: MediaItem[] = [], long = (m: MediaItem) => (isFilm(m.asset) ? Math.max(0.5, srcSpan(m)) : 0.5);
  for (const m of clips) if (await lacksCut(m)) l.push(m);
  if (!l.length) return;
  const whole = l.reduce((s, m) => s + long(m), 0);
  let done = 0;
  for (const m of l) {
    for (let was = -1; was !== timesAway();) {
      was = timesAway();
      try { await cutClip(m, { on: (d) => on((done + d * long(m)) / whole), stop, rest }); break; } catch (e) {
        if (e instanceof Cancelled || stop.aborted) throw e;
        console.error(e);
        if (was === timesAway()) failed(m); else await rest?.(); // the phone took the chip away while another app was open
      }
    }
    done += long(m);
  }
  letGo(); // the film needs the memory
}
/** Only what a single picture of the clip needs, at time `t` of its file. */
export async function cutMoment(m: MediaItem, t: number, stop: AbortSignal): Promise<void> {
  if (await lacksCut(m)) for (const x of moments(m)) if ((await lacks(x)) && !cutAt(x, t, 0, true)) await (tappedAt(x, t) ? cutHere(x, t, null, stop) : cutClip(x, { on: () => {}, stop }));
}
/** What was tapped on in the picture at time `t` of the file. Where nothing has to be tapped, every picture tells by itself. */
function tappedAt(m: MediaItem, t: number): MediaItem | undefined {
  if (m.cut!.what !== 'tap' || !isFilm(m.asset)) return m;
  const off = (x: MediaItem) => Math.abs((x.cut!.at?.[0]?.[2] ?? FOREVER) - t);
  return moments(m).filter((x) => off(x) < 0.034).sort((x, y) => off(x) - off(y))[0];
}

/**
 * Only the picture at time `t` of the file, for somebody who points at things: they see at once what was understood, and the rest of the clip follows
 * later. `was` is the clip before the last tap; what it had found there stays. Gives the share of the picture that was found.
 */
export async function cutHere(m: MediaItem, t: number, was: MediaItem | null, stop: AbortSignal): Promise<number> {
  if (!isFilm(m.asset)) return (await cutClip(m, { on: () => {}, stop })).share;
  if (assetOf(m.asset)!.loop) await ensureBitmap(m.asset);
  const c = tappedAt(m, t)?.cut, before = c && was?.cut?.what === 'tap' ? moments(was).find((x) => x.cut!.at?.[0]?.[2] === c.at?.[0]?.[2]) : undefined, last = before && plain(before, t);
  if (!c) return 0;
  const key = keyOf(m, c), side = c.fine ? FINE : FILM;
  t = moment(m.asset, t);
  let d: ImageData | null = null, at = t;
  const once = new AbortController();
  await wayThrough(m.asset)(t, t + 0.35, side, (x, s) => { if (d) return; d = x; at = s; once.abort(); }, { on: () => {}, stop: once.signal }).catch(() => {});
  if (stop.aborted) throw new Cancelled();
  const pic = d as ImageData | null;
  if (!pic) throw new Error('no picture');
  const f = await withCrew(async () => {
    const [hand] = await crew(1), what = c.what !== 'auto' ? c.what : ((await aborted(stop, hand.about(shot(copyOf(pic))))) ?? 'thing');
    return aborted(stop, hand.find(shot(pic), { what, film: true, fine: c.fine, taps: c.at?.map(([x, y]) => [x, y]), like: last && { mask: last.v, w: last.w, h: last.h } }));
  });
  await load(key);
  if (f.share > NOTHING_THERE) { known.set(key, [...known.get(key)!, joined([{ t: at, z: packed(f.mask), share: f.share }], pic.width, pic.height, f.what, at, Math.max(at, t))]); cutVersion.value++; }
  return f.share;
}
/** The mask as it was found, before anything was changed by hand. */
const plain = (m: MediaItem, t: number) => cutAt({ ...m, cut: { ...m.cut!, grow: undefined, soft: undefined, brush: undefined } }, t);
/** Pixels go to the helper for good, so whoever needs them twice sends a copy. */
const copyOf = (d: ImageData) => new ImageData(d.data.slice(), d.width, d.height);
/** Points deep inside a mask: they stand for those that were tapped somewhere else in the film. */
const inside = ({ v, w, h }: CutMask, t: number) => deepest(resize(v, w, h, w, h, 1, 1, undefined, 1 / 255), w, h, 3, 0.4).map(([x, y]): [number, number, number] => [+x.toFixed(3), +y.toFixed(3), +t.toFixed(3)]);
/** The cut-out for a still picture taken from a clip at time `t`: it looks as the clip did at that moment. */
export async function stillCut(m: MediaItem, t: number, still: Id): Promise<Cut | undefined> {
  if (!m.cut || still === m.asset) return m.cut;
  // right after a start nobody may have asked for the masks yet
  if (assetOf(m.asset)?.loop) await ensureBitmap(m.asset);
  await Promise.all(cutKeys(m).map(load));
  const s = plain(m, t);
  if (!s) return cutAnew(m.cut);
  const at = m.cut.what === 'tap' ? inside(s, 0) : undefined;
  if (at && !at.length) return cutAnew(m.cut);
  const c: Cut = { ...m.cut, at };
  await keep(keyOf({ asset: still }, c), still, [joined([{ t: 0, z: packed(s.v), share: s.v.reduce((n, v) => n + +(v > 127), 0) / s.v.length }], s.w, s.h, cutInfo(m)?.what ?? 'thing', 0, FOREVER)]);
  return c;
}

/**
 * The cut-out of a clip when only `from` to `to` of its film goes into a new file. What was tapped on outside of that part cannot be followed from there any
 * more, so it is pointed at where most of it is seen in the clip. Where nobody has seen it in there yet, it is looked for first.
 */
export async function partCut(m: MediaItem, from: number, to: number, job: Job): Promise<Cut | undefined> {
  const c = m.cut, [a, b] = rangeOf(m), there = ([, , t]: readonly number[]) => t > from - 0.04 && t < to + 0.04;
  if (c?.what !== 'tap' || !c.at?.length) return c;
  const at = c.at.filter(there);
  for (const x of moments(m)) if (!there(x.cut!.at![0])) {
    const lacking = await lacks(x), seen = () => {
      let most = 0, best = 0;
      for (let k = 0; k <= 20; k++) { const s = clamp(a + ((b - a) * k) / 20, a + 0.02, b - 0.04), n = plain(x, s)?.v.reduce((n, v) => n + (v >> 7), 0) ?? 0; if (n > most) { most = n; best = s; } }
      return most ? inside(plain(x, best)!, best) : [];
    };
    let l = seen();
    if (!l.length && lacking) { await cutClip(x, job).catch((e) => { if (e instanceof Cancelled) throw e; console.error(e); }); l = seen(); }
    at.push(...l);
  }
  return at.length ? { ...c, at } : cutAnew(c);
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
/** Other masks of the same file that will do until the right ones are there: those of the other quality, and those from before the last tap. */
function instead(m: MediaItem, c: Cut): Cut[] {
  const l: Cut[] = [], film = isFilm(m.asset);
  if (film) l.push({ ...c, fine: !c.fine });
  if (c.what === 'tap') for (let n = (c.at?.length ?? 0) - 1; n > 0 && l.length < 8; n--) { const at = c.at!.slice(0, n); l.push({ ...c, at }); if (film) l.push({ ...c, at, fine: !c.fine }); }
  return l;
}
/**
 * The mask of a clip at time `t` of its file, or undefined while there is none, or when nothing was found in the whole clip. `mix`: share of the following
 * picture. `peek` only tells whether there is one.
 */
export function cutAt(m: MediaItem, t: number, mix = 0, peek = false): CutMask | undefined {
  const c = m.cut;
  if (!c || !canCut(m)) return undefined;
  const a = assetOf(m.asset);
  if (a?.loop) { const p = loopOf(m.asset, () => cutVersion.value++); if (!p) return undefined; t = picAt(p, t); }
  const at = (k: string): Stretch | undefined => { const l = known.get(k); if (!l) void load(k); return l?.find((x) => x.from <= t + 0.06 && x.to >= t - 0.06 && x.t.length); };
  const l: { s: Stretch; key: string }[] = [];
  for (const x of moments(m)) {
    let key = cutKey(x), s = at(key);
    if (!s) for (const o of instead(x, x.cut!)) { const k = keyOf(m, o); s = at(k); if (s) { key = k; break; } }
    if (s) l.push({ s, key });
  }
  if (!l.some(({ s }) => s.share >= NOTHING_THERE)) return undefined;
  if (peek) return NOTHING;
  const all = l.map(({ s, key }) => {
    let i = 0, j = s.t.length - 1;
    while (i < j) { const q = (i + j + 1) >> 1; if (s.t[q] <= t + 0.004) i = q; else j = q - 1; }
    const k = s.k[i] + (mix && i + 1 < s.k.length ? mix * (s.k[i + 1] - s.k[i]) : 0), n = Math.floor(k), f = Math.round((k - n) * 8) / 8, id = `${key}|${s.made}|`, ver = `${id}${n + f}`;
    const of = (x: number) => remember(id + x, () => single(s, x));
    return { ver, v: () => (f && n + 1 < s.at.length - 1 ? remember(ver, () => { const x = of(n), y = of(n + 1), o = new Uint8Array(x.length), r = Math.round(f * 256); for (let q = 0; q < o.length; q++) o[q] = (x[q] * (256 - r) + y[q] * r) >> 8; return o; }) : of(n)) };
  });
  const { w, h } = l[0].s;
  let ver = all.map((x) => x.ver).join(' '), v = all.length < 2 ? all[0].v() : remember(ver, () => {
    const o = all[0].v().slice();
    // for as long as some are there in the other quality only, they differ in size
    all.slice(1).forEach((x, i) => { const { s } = l[i + 1], y = s.w === w && s.h === h ? x.v() : resize(x.v(), s.w, s.h, w, h); for (let q = 0; q < o.length; q++) if (y[q] > o[q]) o[q] = y[q]; });
    return o;
  });
  if (c.grow || c.soft) { const u = Math.max(w, h), from = v; ver += `|${c.grow ?? 0},${c.soft ?? 0}`; v = remember(ver, () => shape(from, w, h, ((c.grow ?? 0) / 100) * 0.022 * u, ((c.soft ?? 0) / 100) * 0.06 * u)); }
  if (c.brush?.length) { const from = v; ver += `|${strokesId(c.brush)}`; v = remember(ver, () => painted(from, w, h, c.brush!)); }
  return { w, h, v, ver };
}

const numbers = new WeakMap<object, number>();
let serial = 0;
const strokesId = (b: object) => { let n = numbers.get(b); if (!n) numbers.set(b, (n = ++serial)); return n; };
const board = slate({ willReadFrequently: true });
let paint: { b: CutStroke[]; w: number; h: number; px: Uint8ClampedArray } | null = null;
/** Lays what was painted by hand over a mask. */
function painted(m: Uint8Array, w: number, h: number, b: CutStroke[]): Uint8Array {
  if (paint?.b !== b || paint.w !== w || paint.h !== h) {
    const c = board();
    c.canvas.width = w; c.canvas.height = h;
    c.lineCap = c.lineJoin = 'round';
    for (const s of b) { c.strokeStyle = s.add ? '#fff' : '#000'; c.lineWidth = Math.max(1, s.w * Math.max(w, h)); c.beginPath(); trace(c, s.p, w, h); c.stroke(); }
    paint = { b, w, h, px: c.getImageData(0, 0, w, h).data };
  }
  const o = new Uint8Array(m.length), { px } = paint;
  for (let i = 0, j = 0; i < o.length; i++, j += 4) { const a = px[j + 3]; o[i] = a ? Math.round((m[i] * (255 - a) + px[j] * a) / 255) : m[i]; }
  return o;
}
