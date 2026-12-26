/** Every edit, as a pure function from one project to the next. Undo is simply keeping the old one. */
import {
  clamp, compId, covers, cutAnew, duration, ease, every, FASTEST, freeLane, kfValue, lerp, mainEnd, MASK_KEYS, maskAt, meanSpeed, MIN_DUR, newAudio, newMedia, QUIET, rampAt, SLOWEST, soundsLast, srcSpan, srcTime, strengthAt, TF0, tfAt, timeOf, transDur, uid,
  type AnyItem, type AudioItem, type Cut, type Ease, type FxRef, type Id, type Item, type Keyframe, type Keyframes, type KfProp, type LayerItem, type MediaItem, type NamedEase, type Project, type TextItem, type Transform, type TransRef,
} from './model';
import { tidy } from './collage';
import { assetOf, isLoop, isStill } from './media/assets';

export type Group = 'over' | 'text' | 'fx' | 'audio';
export const groupOf = (i: AnyItem): Group => (i.kind === 'audio' ? 'audio' : i.kind === 'media' ? 'over' : i.kind === 'fx' || i.kind === 'adjust' ? 'fx' : 'text');
const EPS = 1e-3;

export interface Found { item: AnyItem; where: 'main' | 'layers' | 'audio'; index: number }
export function find(p: Project, id: Id | null | undefined): Found | null {
  if (!id) return null;
  for (const where of ['main', 'layers', 'audio'] as const) { const index = (p[where] as AnyItem[]).findIndex((x) => x.id === id); if (index >= 0) return { item: p[where][index], where, index }; }
  return null;
}
export const isMain = (p: Project, id: Id) => p.main.some((m) => m.id === id);
export const all = (p: Project) => [...p.main, ...p.layers, ...p.audio] as AnyItem[];

/** What an item was cut off, copied from or taken out of, for as long as the app runs, and how many had been made by then: that tells what was made before a moment, and what after it. */
const source = new Map<Id, { of: Id; n: number }>();
export const madeSoFar = () => source.size;
const idFrom = (of: Id): Id => { const id = uid(of[0]); source.set(id, { of, n: source.size }); return id; };
/** Whether this is the item `of`, or was made of it later than `since`. `not` leaves items out, and what was made of them after the moment that stands with them. */
export const madeOf = (id: Id, of: Id, since = 0, not?: ReadonlyMap<Id, number>): boolean => {
  if (not?.has(id)) return false;
  for (let i = id; i !== of;) { const m = source.get(i); if (!m || m.n < since || m.n >= (not?.get(m.of) ?? Infinity)) return false; i = m.of; }
  return true;
};

const put = (p: Project, f: Found, ...items: AnyItem[]): Project => {
  const list = [...(p[f.where] as AnyItem[])];
  list.splice(f.index, 1, ...items);
  return { ...p, [f.where]: list };
};

/** Changes one item and tidies up around it. */
export function patch<T extends AnyItem = AnyItem>(p: Project, id: Id, f: (i: T) => T): Project {
  const at = find(p, id);
  if (!at) return p;
  const next = f(at.item as T);
  return next === at.item ? p : settle(p, put(p, at, next));
}

/** What is said or heard in the clip's own footage: captions, and its sound once that was taken off it. Where the footage goes, these go. */
const ofClip = (i: AnyItem, c: MediaItem): boolean => (i.kind === 'text' ? !!i.cap : i.kind === 'audio' && (i.asset === c.asset || (!!i.sub && !!c.sub)));
/** Music beds and other long sounds stay where they are; everything else can travel with the clip it sits on. */
const rides = (i: AnyItem, c: MediaItem): boolean => i.kind !== 'audio' || (!i.asset.startsWith('music:') && i.dur <= 20) || ofClip(i, c) || (!!i.group && i.group === c.group);

/**
 * What may hold speech: the sound of clips and of recordings that can be heard. Not the music and the sound effects of the library, nor music from the
 * internet. Nor what the film has no words of: a clip that is too fast to have sound in it, and one that was turned round, which says them backwards.
 */
export const talks = (i: MediaItem | AudioItem): boolean => !i.off && !i.muted && !(i.speed > QUIET) && (i.vol > 0 || !!i.kf?.vol?.length) && !/^(music|sfx|scene|color|snap|live):/.test(i.asset) && (i.kind === 'audio' || !!assetOf(i.asset)?.audio) && !assetOf(i.asset)?.credit && !assetOf(i.asset)?.rev;
/** A sound from the phone that was laid under the film and may be a song. Not one that the app's own recorder has made, which goes by such a name, nor one that was taken out of a clip that is still in the film. */
export const laid = (i: MediaItem | AudioItem, p: Project): boolean => i.kind === 'audio' && !i.sub && !/^(Voice|ശബ്ദം) \d+$/.test(assetOf(i.asset)?.name ?? '') && ![...p.main, ...p.layers].some((m) => m.kind === 'media' && m.asset === i.asset);

/** The first clip of the main track that is seen at `t`. They lie end to end, so it is found by halving: a long talk has hundreds of clips and captions, and every cut asks for each of them. */
function clipAt(main: MediaItem[], t: number): MediaItem | undefined {
  let a = 0, b = main.length;
  while (a < b) { const m = (a + b) >> 1; if (main[m].start + main[m].dur - 1e-6 > t) b = m; else a = m + 1; }
  return main[a] && covers(main[a], t) ? main[a] : undefined;
}

/**
 * The sound of its own in which a caption is said or sung, where the picture under it has nothing to say: a voice over photos, a song with its words. Such a line goes with that sound, whatever
 * becomes of the pictures. A song that lies under clips in which somebody talks is only the music to them. `now` is the film after an edit, in which the sound has to be as well; `not` leaves some out.
 */
function sungIn(p: Project, now: Project, not: readonly Id[] = []): (i: AnyItem) => AudioItem | undefined {
  const there = new Set(now.audio.map((a) => a.id)), own = p.audio.filter((a) => there.has(a.id) && !not.includes(a.id) && talks(a) && !(laid(a, p) && p.main.some((c) => c.start < a.start + a.dur - EPS && a.start < c.start + c.dur - EPS && talks(c))));
  const over = own.length ? p.layers.filter((l): l is MediaItem => l.kind === 'media' && talks(l)) : [];
  return (i) => {
    const t = i.start + 1e-4, c = own.length && isCap(i) ? clipAt(p.main, t) : undefined;
    if (!c || talks(c) || (i.group && i.group === c.group) || over.some((l) => covers(l, t))) return undefined;
    const l = own.filter((a) => covers(a, t));
    // the clip's own sound that begins with it goes wherever the clip goes. Of several the shortest: a voice over a song
    return l.some((a) => ofClip(a, c) && clipAt(p.main, a.start + 1e-4) === c) ? undefined : l.sort((a, b) => a.dur - b.dur)[0];
  };
}

/**
 * Closes gaps on the main track, moves attached layers along, and keeps items on a lane from overlapping. `how`: where the moments of a clip that was changed lie now,
 * in seconds from its beginning.
 */
export function settle(prev: Project, next: Project, how?: { id: Id; at(t: number): number }): Project {
  let main = next.main;
  const last = main[main.length - 1];
  if (last?.trans) { main = [...main.slice(0, -1), { ...last, trans: undefined }]; }
  let t = 0;
  const starts = main.map((c, i) => { const s = t; t += c.dur - transDur(c, main[i + 1]); return s; });
  if (main.some((c, i) => Math.abs(c.start - starts[i]) > 1e-9 || c.lane)) main = main.map((c, i) => (c.start === starts[i] && !c.lane ? c : { ...c, start: starts[i], lane: 0 }));

  let { layers, audio } = next;
  if (next.link && prev.main !== next.main && prev.main.length) {
    const old = new Map<Id, AnyItem>([...prev.layers, ...prev.audio].map((x) => [x.id, x]));
    const now = new Map(main.map((c) => [c.id, c]));
    const ride = <T extends AnyItem>(i: T): T[] => {
      const host = old.get(i.id)?.start === i.start ? clipAt(prev.main, i.start + 1e-4) : undefined, to = host && now.get(host.id);
      if (!host || !to || !rides(i, host)) return [i];
      // the clip lost or gained time at its beginning, or runs at another speed: stay with the same moment of the picture
      const at = how?.id === host.id ? how.at : Math.abs(to.in - host.in) > EPS && to.speed === host.speed && to.asset === host.asset ? (t: number) => t - (to.in - host.in) / meanSpeed(to) : (t: number) => t;
      const from = i.start - host.start, a = at(from), end = from + i.dur, lost = a < -EPS && ofClip(i, host) ? -a : 0;
      // words are read as long as they are spoken, and what was cut off the footage is neither seen nor heard any more
      const dur = (isCap(i) && how?.id === host.id ? Math.max(MIN_DUR, at(Math.min(end, host.dur)) + Math.max(0, end - host.dur) - a) : i.dur) - lost;
      if (lost && dur < MIN_DUR) return [];
      const start = to.start + Math.max(0, a);
      return Math.abs(start - i.start) < 1e-6 && Math.abs(dur - i.dur) < 1e-6 ? [i] : [{ ...(lost ? offFront(i, lost) : i), start, dur: Math.abs(dur - i.dur) < 1e-6 ? i.dur : dur }];
    };
    const A = audio.flatMap(ride), by = new Map(A.map((a) => [a.id, a.start - (old.get(a.id)?.start ?? a.start)])), sung = sungIn(prev, next);
    const L = layers.flatMap((i) => { const a = old.get(i.id)?.start === i.start ? sung(i) : undefined, d = a && (by.get(a.id) ?? 0); return d === undefined ? ride(i) : [Math.abs(d) < 1e-6 ? i : { ...i, start: i.start + d }]; });
    if (L.length !== layers.length || L.some((x, i) => x !== layers[i])) layers = L;
    if (A.length !== audio.length || A.some((x, i) => x !== audio[i])) audio = A;
  }
  return { ...next, main, layers: lanes(layers), audio: lanes(audio) };
}

/** Moves items that overlap on one lane to a free one. */
function lanes<T extends AnyItem>(items: T[]): T[] {
  let out = items;
  const groups = new Map<Group, T[]>();
  for (const i of items) { const g = groupOf(i); (groups.get(g) ?? groups.set(g, []).get(g)!).push(i); }
  for (const list of groups.values()) {
    const placed: Item[] = [], ends = new Map<number, number>(); // `ends`: up to where a lane is taken. What is moved goes where it is in nobody's way
    for (const i of [...list].sort((a, b) => a.lane - b.lane || a.start - b.start)) {
      const taken = ends.get(i.lane) ?? -Infinity;
      if (taken > i.start + EPS) {
        const lane = freeLane([...placed, ...list.filter((x) => x !== i && !placed.includes(x))], i.start, i.dur, i.id);
        const moved = { ...i, lane };
        out = out.map((x) => (x === i ? moved : x));
        placed.push(moved);
      } else { placed.push(i); ends.set(i.lane, Math.max(taken, i.start + i.dur)); }
    }
    // squeeze out lanes nobody uses any more
    const used = [...new Set(placed.map((x) => x.lane))].sort((a, b) => a - b);
    if (used.some((l, i) => l !== i)) { const mine = new Set(placed.map((x) => (x as AnyItem).id)); out = out.map((x) => (mine.has(x.id) && used.indexOf(x.lane) !== x.lane ? { ...x, lane: used.indexOf(x.lane) } : x)); }
  }
  return out;
}

/* ------------------------------------------------------------------ adding */

/** Edit point nearest to a time: where new clips go. */
export function insertIndex(p: Project, t: number): number {
  const i = p.main.findIndex((c) => t < c.start + c.dur - EPS);
  if (i < 0) return p.main.length;
  const c = p.main[i];
  return t - c.start < c.dur / 2 ? i : i + 1;
}
export function insertMain(p: Project, clips: MediaItem[], index: number): Project {
  const main = [...p.main];
  main.splice(index, 0, ...clips);
  return settle(p, { ...p, main });
}
export function addLayer(p: Project, item: LayerItem): Project {
  const lane = freeLane(p.layers.filter((l) => groupOf(l) === groupOf(item)), item.start, item.dur);
  return { ...p, layers: [...p.layers, { ...item, lane }] };
}
/** Adds layers that belong together. They go on lying over each other as they do: none of them comes under one that it covers, also where a row further down is free. */
export function addTogether(p: Project, items: LayerItem[]): Project {
  const mine = new Map<LayerItem, LayerItem>(), meet = (a: Item, b: Item) => a.start < b.start + b.dur - EPS && b.start < a.start + a.dur - EPS;
  for (const item of [...items].sort((a, b) => a.lane - b.lane)) {
    const row = (l: LayerItem) => groupOf(l) === groupOf(item), under = [...mine.values()].filter(row), least = Math.max(-1, ...under.filter((l) => meet(l, item)).map((l) => l.lane)) + 1;
    mine.set(item, { ...item, lane: least + freeLane([...p.layers.filter(row), ...under].map((l) => ({ ...l, lane: l.lane - least })), item.start, item.dur) });
  }
  return { ...p, layers: [...p.layers, ...items.map((i) => mine.get(i)!)] };
}
export function addAudio(p: Project, item: AudioItem): Project {
  return { ...p, audio: [...p.audio, { ...item, lane: freeLane(p.audio, item.start, item.dur) }] };
}

/* ------------------------------------------------------------------ cutting */

/** Where a named ease turns back or changes its formula. From one such place to the next it is a single stroke. */
const KNOTS: Partial<Record<NamedEase, readonly number[]>> = {
  inout: [0.5], backOut: [1 - (2 * 1.70158) / (3 * 2.70158)], bounceOut: [1, 1.5, 2, 2.25, 2.5, 2.625].map((x) => x / 2.75), elasticOut: Array.from({ length: 13 }, (_, i) => 0.05974 + 0.075 * i),
};
/** The part of an ease from `a` to `b` of its way, as an ease of its own. Null where a drawn curve cannot say it: when it ends about as high as it begins. */
function easePart(e: Ease, a: number, b: number): Ease | null {
  let n: readonly [number, number, number, number];
  if (typeof e === 'object') {
    // where on its line the curve is at `x`, and the handles of the piece between two such places
    const way = (x: number) => { let lo = 0, hi = 1; for (let i = 0; i < 40; i++) { const t = (lo + hi) / 2; if (3 * (1 - t) * (1 - t) * t * e[0] + 3 * (1 - t) * t * t * e[2] + t * t * t < x) lo = t; else hi = t; } return (lo + hi) / 2; };
    const s = way(a), t = way(b), of = (p: number, q: number) => (u: number, v: number, w: number) => { const m = lerp(p, q, u); return lerp(lerp(lerp(0, p, u), m, v), lerp(m, lerp(q, 1, u), v), w); };
    const X = of(e[0], e[2]), Y = of(e[1], e[3]), x = X(s, s, s), y = Y(s, s, s), w = X(t, t, t) - x, tall = Y(t, t, t) - y;
    if (Math.abs(tall) < 1e-3 || w < 1e-6) return null;
    n = [(X(s, s, t) - x) / w, (Y(s, s, t) - y) / tall, (X(s, t, t) - x) / w, (Y(s, t, t) - y) / tall];
  } else {
    // one with the same heights at both ends, and as steep there
    const D = 1e-3, y = (u: number) => ease(e, lerp(a, b, u)), tall = y(1) - y(0);
    if (Math.abs(tall) < 1e-3) return null;
    n = [1 / 3, (4 * y(D) - 3 * y(0) - y(2 * D)) / (6 * D * tall), 2 / 3, 1 - (3 * y(1) - 4 * y(1 - D) + y(1 - 2 * D)) / (6 * D * tall)];
    if (Math.abs(n[1]) + Math.abs(n[3]) < 1e-4) return 'in';
    if (Math.abs(n[1] - 1) + Math.abs(n[3] - 1) < 1e-4) return 'out';
  }
  return n.every((x) => Math.abs(x) < 9) ? n : null;
}
/** Keyframes that go the way from `p` to `n`, between two shares of it, exactly as it was. The one at the end is not among them. */
function along(p: Keyframe, n: Keyframe, from: number, to: number): Keyframe[] {
  const e = p.e ?? 'inout', at = (x: number, by: Ease): Keyframe => ({ t: lerp(p.t, n.t, x), v: lerp(p.v, n.v, ease(e, x)), e: by });
  if (e === 'linear' || e === 'hold') return [at(from, e)];
  const part = (a: number, b: number): Keyframe[] => { const by = easePart(e, a, b), m = (a + b) / 2; return by || b - a < 1 / 64 ? [at(a, by ?? 'linear')] : [...part(a, m), ...part(m, b)]; };
  const ways = [from, ...(typeof e === 'string' ? KNOTS[e] ?? [] : []).filter((x) => x > from + 1e-6 && x < to - 1e-6), to];
  return ways.slice(1).flatMap((b, i) => part(ways[i], b));
}
/** Keyframes on both sides of a cut: everything moves on as if there were none. */
const splitKeys = (kf: Keyframes | undefined, at: number, base: (k: KfProp) => number): [Keyframes | undefined, Keyframes | undefined] => {
  if (!kf) return [undefined, undefined];
  const a: Keyframes = {}, b: Keyframes = {}, late = (l: Keyframe[]) => l.map((x) => ({ ...x, t: x.t - at }));
  for (const k of Object.keys(kf) as KfProp[]) {
    const ks = kf[k]!;
    if (!ks.length) continue;
    const v = kfValue(ks, at, base(k)), here = ks.find((x) => Math.abs(x.t - at) <= EPS);
    const l = ks.filter((x) => x.t < at - EPS), r = ks.filter((x) => x.t > at + EPS), p = l[l.length - 1], n = r[0];
    if (p && n && !here) { const u = (at - p.t) / (n.t - p.t); a[k] = [...l.slice(0, -1), ...along(p, n, 0, u), { t: at, v }]; b[k] = late([...along(p, n, u, 1), ...r]); b[k]![0].t = 0; continue; }
    a[k] = r.length || here ? [...l, { t: at, v }] : l;
    b[k] = here ? [{ t: 0, v, e: here.e }, ...late(r)] : r.length ? late(r) : [{ t: 0, v }];
  }
  return [a, b];
};
/** The ramp of a longer or shorter piece of the footage. `a` and `b` are its new ends, in shares of the old piece: what was there keeps its speed, what is added goes on as fast as the ramp began or ended. */
const rampOf = (c: [number, number][], a: number, b: number): [number, number][] => [[0, rampAt(c, a)], ...c.filter(([x]) => x > a + 1e-6 && x < b - 1e-6).map(([x, v]): [number, number] => [(x - a) / (b - a), v]), [1, rampAt(c, b)]];
const rampIn = (i: AnyItem): [number, number][] | undefined => ((i.kind === 'media' || i.kind === 'audio') && i.curve?.length && !isStill(assetOf(i.asset)) ? i.curve : undefined);

/** An item without its first `d` seconds, or with so much more of its file before them when `d` is less than 0. It ends where it ended. */
export function offFront<T extends AnyItem>(i: T, d: number): T {
  const n = { ...i, start: i.start + d, dur: i.dur - d } as AnyItem, c = rampIn(i);
  if (c) {
    const m = i as MediaItem, N = n as MediaItem;
    N.in = Math.max(0, d > 0 ? srcTime(m, d) : m.in + d * rampAt(c, 0));
    N.curve = rampOf(c, (N.in - m.in) / srcSpan(m), 1);
  } else if ((n.kind === 'media' || n.kind === 'audio') && !isStill(assetOf(n.asset))) n.in = Math.max(0, n.in + d * n.speed);
  if ('kf' in n && n.kf) n.kf = Object.fromEntries(Object.entries(n.kf).map(([k, ks]) => [k, ks!.map((x) => ({ ...x, t: x.t - d }))]));
  return n as T;
}
/** An item that lasts so long. Its beginning stays as it is. */
function toLast<T extends AnyItem>(i: T, dur: number): T {
  const c = rampIn(i), m = i as MediaItem;
  if (!c) return { ...i, dur };
  const span = srcSpan(m);
  return { ...i, dur, curve: rampOf(c, 0, (dur < i.dur ? srcTime(m, dur) - m.in : span + (dur - i.dur) * rampAt(c, 1)) / span) };
}
/** How long an item can become at its end: as long as there is footage. What has none can be pulled to an hour, and stays as long as it is when it is longer, as under a long talk. */
function longest(i: AnyItem): number {
  if ((i.kind !== 'media' && i.kind !== 'audio') || isStill(assetOf(i.asset)) || i.asset.startsWith('music:')) return Math.max(3600, i.dur);
  const c = rampIn(i), all = assetOf(i.asset)?.dur ?? 1e9;
  return c ? i.dur + (all - i.in - srcSpan(i)) / rampAt(c, 1) : (all - i.in) / i.speed;
}

/** A copy of an item, or another part of it, under a name of its own. The captions that were joined to the first one are in that one: a copy says their words, but it is not where they went. */
const anew = <T extends AnyItem>(i: T): T => ({ ...i, id: idFrom(i.id), ...('has' in i && { has: undefined }) });
/** Cuts an item in two at time `t`. Null when the cut would leave a sliver. */
export function split(p: Project, id: Id, t: number): { p: Project; right: Id } | null {
  const f = find(p, id);
  if (!f) return null;
  const { item } = f, at = t - item.start;
  if (at < MIN_DUR || at > item.dur - MIN_DUR) return null;
  // a title of one piece is a group of its own, and so is each half of it: a tap on one of them means that one
  const alone = item.group && members(p, [id]).length < 2 && { group: uid('g') }, a = { ...item, dur: at } as AnyItem, b = { ...anew(item), start: item.start + at, dur: item.dur - at, ...alone } as AnyItem, right = b.id;
  if ('kf' in item && item.kf) { const [x, y] = splitKeys(item.kf, at, (k) => restValue(item, k)); (a as MediaItem).kf = x; (b as MediaItem).kf = y; }
  if ('anim' in item && item.anim) { (a as MediaItem).anim = { ...item.anim, out: undefined }; (b as MediaItem).anim = { ...item.anim, in: undefined }; }
  if (item.kind === 'media' || item.kind === 'audio') {
    const A = a as MediaItem, B = b as MediaItem, mid = srcTime(item, at);
    if (item.curve?.length) { const u = clamp((mid - item.in) / srcSpan(item), 1e-5, 1 - 1e-5); A.curve = rampOf(item.curve, 0, u); B.curve = rampOf(item.curve, u, 1); A.dur = (mid - item.in) / meanSpeed(A); B.dur = (item.in + srcSpan(item) - mid) / meanSpeed(B); }
    if (item.kind !== 'media' || !isStill(assetOf(item.asset)) || isLoop(item.asset)) B.in = mid;
    A.fadeOut = undefined; B.fadeIn = undefined;
    delete (A as Partial<MediaItem>).trans; delete B.slot;
  }
  return { p: settle(p, put(p, f, a, b)), right };
}

/** Cuts one item at several places at once. Gives back the pieces in order. */
export function splitMany(p: Project, id: Id, times: number[]): { p: Project; ids: Id[] } {
  const ids = [id], start = (q: Project) => find(q, id)?.item.start ?? 0, from = start(p);
  let q = p;
  // from the back, so the earlier cutting places stay where they are. The clip itself moves when its first piece is too short for the transition before it
  for (const t of [...times].sort((a, b) => b - a)) { const s = split(q, id, start(q) + t - from); if (s) { q = s.p; ids.splice(1, 0, s.right); } }
  return { p: q, ids };
}

/** Cuts everything under the line. What belongs together is two groups from then on, one before the cut and one after it, so that half of a title can be moved, changed or deleted by itself. */
export function splitAll(p: Project, t: number, only?: ReadonlySet<Id>): Project {
  const right = new Set(all(p).filter((i) => t - i.start < MIN_DUR).map((i) => i.id)), after = new Map<Id, Id>(); // also what has begun only just before the cut, too short a moment to be a piece of its own
  let q = p;
  for (const i of all(p)) if (covers(i, t) && !i.lock && (!only || only.has(i.id))) {
    const s = split(q, i.id, t);
    if (!s) continue;
    q = s.p; right.add(s.right);
    if (i.group && !after.has(i.group)) after.set(i.group, uid('g'));
  }
  const f = <T extends AnyItem>(l: T[]) => l.map((i) => (i.group && right.has(i.id) && after.has(i.group) ? { ...i, group: after.get(i.group) } : i));
  return after.size ? { ...q, main: f(q.main), layers: f(q.layers), audio: f(q.audio) } : q;
}

/** Keeps only these stretches of an item (seconds from its start) and closes the gaps between them. `alone`: the captions have gone to their new places already. */
export function keepOnly(p: Project, id: Id, keep: [number, number][], alone = false): Project {
  const f = find(p, id);
  if (!f || !keep.length) return p;
  const { start, dur } = f.item, { p: q, ids } = splitMany(p, id, keep.flat().filter((x) => x > MIN_DUR && x < dur - MIN_DUR).map((x) => start + x));
  // the pieces one after the other: the middle of each tells which stretch it came from
  let at = 0;
  const parts = ids.map((x) => find(q, x)!.item), kept: [number, number][] = [], stay = parts.filter((x) => { const m = at + x.dur / 2, yes = keep.some(([a, b]) => m >= a && m <= b); if (yes) kept.push([at, at + x.dur]); at += x.dur; return yes; }), gone = new Set(parts.filter((x) => !stay.includes(x)).map((x) => x.id));
  if (!stay.length) return p;
  if (f.where !== 'main') {
    let r = remove(q, [...gone]), t = start;
    for (const x of stay) { r = move(r, x.id, t); t += x.dur; }
    // the captions of a voice of its own go with it, unless a clip under them is speaking as well
    const row = p.link && !alone && became(parts, stay.map((x) => find(r, x.id)!.item));
    return row ? settle(r, { ...r, layers: follow(p, r.layers, row, (c) => !parts.some((x) => covers(x, c.start + 1e-4)) || p.main.some((m) => covers(m, c.start + 1e-4) && !m.muted && m.vol > 0 && !!assetOf(m.asset)?.audio)) }) : r;
  }
  const clip = f.item as MediaItem, last = stay[stay.length - 1].id;
  // its sound, taken off it and still in step with it, loses the same stretches
  const own = p.link ? p.audio.filter((a) => ofClip(a, clip) && Math.abs(a.start - clip.start) < 0.05 && Math.abs(a.in - clip.in) < 0.05 && a.speed === clip.speed && JSON.stringify(a.curve) === JSON.stringify(clip.curve)).map((a) => a.id) : [];
  const r = closeUp(q, settle(q, { ...q, main: q.main.filter((x) => !gone.has(x.id)).map((x) => (x.id === last && clip.trans && !x.trans ? { ...x, trans: clip.trans } : x)) }), own);
  // and none of what it has behind the clip, under other pictures
  const [from, to] = kept[kept.length - 1], all = (d: number): [number, number][] => (d < dur + MIN_DUR ? kept : to > dur - EPS ? [...kept.slice(0, -1), [from, d]] : [...kept, [dur, d]]);
  return own.reduce((r, a) => keepOnly(r, a, all(find(r, a)!.item.dur), true), r);
}

interface Became { /** Where a moment lies now. One that is gone: where what follows it begins. */ at(t: number): number; /** The first moment from here on that is still there. */ next(t: number): number }
/** What became of a row of clips of which some are gone, or end earlier. Null when it is all still there. */
function became(before: AnyItem[], after: AnyItem[]): Became | null {
  const now = new Map(after.map((c) => [c.id, c])), end = (c: AnyItem) => c.start + c.dur, less = before.filter((c) => (now.get(c.id)?.dur ?? 0) < c.dur - EPS);
  if (!less.length || !after.length) return null;
  const last = before[before.length - 1], open = !less.includes(last);
  return {
    at(t) {
      let to = before[0].start;
      for (const c of before) {
        const n = now.get(c.id);
        if (n && t < end(c) - 1e-6) return n.start + clamp(t - c.start, 0, n.dur);
        if (n) to = end(n);
      }
      return to + (open ? Math.max(0, t - end(last)) : 0); // what reaches beyond the last clip still does, unless that one lost its end
    },
    next: (t) => Math.min(...before.map((c) => { const n = now.get(c.id); return n && c.start + Math.min(n.dur, c.dur) > t + 1e-6 ? Math.max(t, c.start) : 1e9; })),
  };
}
const isCap = (i: AnyItem | undefined): i is TextItem => i?.kind === 'text' && !!i.cap;
/** Captions go with the words they are about: those of what is gone go too, and one that reaches into what stays keeps that part. `stays` are those whose words are still said where they were. */
const follow = (p: Project, layers: LayerItem[], row: Became, stays: (c: TextItem) => boolean): LayerItem[] => layers.flatMap((x): LayerItem[] => {
  const i = isCap(x) && p.layers.find((l) => l.id === x.id);
  if (!isCap(x) || !i || !isCap(i) || stays(i)) return [x];
  // it ends with its last word, not with the beginning of what comes after that
  const from = row.next(i.start), z = i.start + i.dur - 1e-4, start = row.at(i.start), dur = row.at(z) + (row.next(z) > z ? 0 : 1e-4) - start;
  if (Math.abs(start - x.start) < 1e-6 && Math.abs(dur - x.dur) < 1e-6) return [x];
  return from > z || dur < MIN_DUR ? [] : [{ ...(from > i.start ? offFront(i, from - i.start) : i), lane: x.lane, start, dur }];
});
/**
 * `r` is `p` without some of its main clips, or with some that end earlier. Captions go with them, unless the clip's sound was taken off it and is still there, or they are said in another one.
 * `pauses`: what went were pauses in one clip. Then these sounds, which were taken off it, lose them as well, and whatever else began in one of them begins with what follows it.
 */
function closeUp(p: Project, r: Project, pauses?: readonly Id[]): Project {
  const row = p.link && became(p.main, r.main);
  if (!row) return r;
  const under = (i: AnyItem) => clipAt(p.main, i.start + 1e-4), sung = sungIn(p, r, pauses), was = new Map<Id, AnyItem>([...p.layers, ...p.audio].map((x) => [x.id, x]));
  const later = <T extends AnyItem>(x: T): T => { const i = was.get(x.id), c = i && !isCap(i) && under(i); return c && pauses && !isMain(r, c.id) && rides(i, c) ? { ...x, start: row.at(i.start) } : x; };
  const layers = follow(p, r.layers, row, (i) => { const c = under(i); return !c || !!sung(i) || (!pauses && p.audio.some((a) => ofClip(a, c) && covers(a, i.start + 1e-4))); });
  // a voice that began in a pause has moved with what follows it, and its lines with it
  const audio = r.audio.map(later), by = new Map(audio.map((a, k) => [a.id, a.start - r.audio[k].start])), withIt = (x: LayerItem): LayerItem => { const d = by.get(sung(was.get(x.id) ?? x)?.id ?? ''); return d ? { ...x, start: x.start + d } : later(x); };
  return settle(r, { ...r, layers: layers.map(withIt), audio });
}

/** Earliest and latest place an edge can go. */
export function trimRange(p: Project, id: Id, side: 'l' | 'r'): [number, number] {
  const f = find(p, id);
  if (!f) return [0, 0];
  const i = f.item, end = i.start + i.dur;
  const timed = i.kind === 'media' || i.kind === 'audio' ? i : null;
  const still = !timed || isStill(assetOf(timed.asset)), c = rampIn(i), sp = c ? rampAt(c, 0) : timed?.speed ?? 1;
  if (side === 'l') return [still ? (f.where === 'main' ? Math.min(i.start, end - 600) : 0) : Math.max(f.where === 'main' ? -1e9 : 0, i.start - timed!.in / sp), end - MIN_DUR];
  return [i.start + MIN_DUR, i.start + longest(i)];
}

/** Drags one edge to time `t`. A main-track clip always keeps its place and the rest closes up. */
export function trim(p: Project, id: Id, side: 'l' | 'r', t: number): Project {
  const f = find(p, id);
  if (!f) return p;
  const [lo, hi] = trimRange(p, id, side);
  t = clamp(t, lo, hi);
  const i = f.item;
  if (side === 'r') return Math.abs(t - i.start - i.dur) < 1e-6 ? p : closeUp(p, settle(p, put(p, f, toLast(i, t - i.start))));
  const d = t - i.start;
  return Math.abs(d) < 1e-6 ? p : settle(p, put(p, f, { ...offFront(i, d), start: t }), { id, at: (x) => x - d });
}

export function remove(p: Project, ids: Id[]): Project {
  const gone = new Set(ids), stay = <T extends AnyItem>(l: T[]) => l.filter((x) => !gone.has(x.id)), main = stay(p.main);
  const r = settle(p, { ...p, main: main.length < p.main.length ? main : p.main, layers: stay(p.layers), audio: stay(p.audio) });
  return main.length < p.main.length ? closeUp(p, r) : r;
}

/* ------------------------------------------------------------------ moving */

export function reorder(p: Project, id: Id, to: number): Project {
  const from = p.main.findIndex((x) => x.id === id);
  if (from < 0 || from === to) return p;
  const main = [...p.main], [c] = main.splice(from, 1);
  main.splice(clamp(to, 0, main.length), 0, c);
  return settle(p, { ...p, main });
}

/** Moves a layer or sound. It keeps the lane it was dropped on if there is room, otherwise it gets the next free one. */
export function move(p: Project, id: Id, start: number, lane?: number): Project {
  const f = find(p, id);
  if (!f || f.where === 'main') return p;
  start = Math.max(0, start);
  const want = Math.max(0, lane ?? f.item.lane), group = (p[f.where] as AnyItem[]).filter((x) => x.id !== id && groupOf(x) === groupOf(f.item));
  const clash = group.some((x) => x.lane === want && x.start < start + f.item.dur - EPS && x.start + x.dur > start + EPS);
  return settle(p, put(p, f, { ...f.item, start, lane: clash ? freeLane(group, start, f.item.dur) : want }));
}

/** Brings a layer in front of what lies right over it, or behind what lies right under it. Everything else keeps its order. */
export function restack(p: Project, id: Id, d: 1 | -1): Project {
  const i = p.layers.find((x) => x.id === id);
  if (!i) return p;
  const meets = (a: Item, b: Item) => a.start < b.start + b.dur - EPS && a.start + a.dur > b.start + EPS, rest = p.layers.filter((x) => x !== i && groupOf(x) === groupOf(i));
  const there = rest.filter((x) => (x.lane - i.lane) * d > 0 && meets(x, i));
  if (!there.length) return i.lane + d < 0 ? p : move(p, id, i.start, i.lane + d);
  const to = d > 0 ? Math.min(...there.map((x) => x.lane)) : Math.max(...there.map((x) => x.lane)), pass = there.filter((x) => x.lane === to);
  // they change places, unless something between the two is in the way of that: then it gets a row of its own
  const free = pass.every((x) => !rest.some((y) => !pass.includes(y) && (y.lane - i.lane) * d >= 0 && (to - y.lane) * d >= 0 && meets(x, y)));
  const lane = (x: LayerItem) => (x === i ? (free ? to : to + d / 2) : free && pass.includes(x) ? i.lane : x.lane), rows = [...new Set([i, ...rest].map(lane))].sort((a, b) => a - b);
  return settle(p, { ...p, layers: p.layers.map((x) => (x === i || rest.includes(x) ? { ...x, lane: rows.indexOf(lane(x)) } : x)) });
}

/** Everything that moves together with these items. */
export function members(p: Project, ids: Iterable<Id>): Id[] {
  const want = new Set(ids), groups = new Set<Id>();
  for (const i of all(p)) if (want.has(i.id) && i.group) groups.add(i.group);
  return all(p).filter((i) => want.has(i.id) || (i.group && groups.has(i.group))).map((i) => i.id);
}
export function setGroup(p: Project, ids: Id[], on: boolean): Project {
  const g = on ? uid('g') : undefined, s = new Set(ids), f = <T extends AnyItem>(l: T[]) => l.map((i) => (s.has(i.id) ? { ...i, group: g } : i));
  return { ...p, main: f(p.main), layers: f(p.layers), audio: f(p.audio) };
}
/** Same change to several items. */
export function patchAll(p: Project, ids: Id[], f: (i: AnyItem) => AnyItem): Project {
  const s = new Set(ids), g = <T extends AnyItem>(l: T[]) => l.map((i) => (s.has(i.id) ? (f(i) as T) : i));
  return settle(p, { ...p, main: g(p.main), layers: g(p.layers), audio: g(p.audio) });
}
/** Slides layers and sounds along together. Main clips have no gaps, so they stay. */
export function moveAll(p: Project, ids: Id[], d: number): Project {
  const s = new Set(ids), mine = ([...p.layers, ...p.audio] as AnyItem[]).filter((i) => s.has(i.id));
  if (!mine.length) return p;
  d = Math.max(d, -Math.min(...mine.map((i) => i.start)));
  const f = <T extends AnyItem>(l: T[]) => l.map((i) => (s.has(i.id) ? { ...i, start: i.start + d } : i));
  return settle(p, { ...p, layers: f(p.layers), audio: f(p.audio) });
}

/* ------------------------------------------------------------------ copy and paste */

export interface Copied { main: MediaItem[]; layers: LayerItem[]; audio: AudioItem[]; w: number; h: number }
/** Where a moment lands when only the chosen main clips are left, end to end. */
function squeeze(p: Project, s: ReadonlySet<Id>): (t: number) => number {
  let to = 0;
  const seg: { a: number; b: number; to: number }[] = [];
  p.main.forEach((c, i) => { if (!s.has(c.id)) return; const n = p.main[i + 1], d = c.dur - (n && s.has(n.id) ? transDur(c, n) : 0); seg.push({ a: c.start, b: c.start + d, to }); to += d; });
  if (!seg.length) { const t0 = Math.min(...all(p).filter((i) => s.has(i.id)).map((i) => i.start)); return (t) => t - t0; }
  return (t) => { const i = seg.findIndex((x) => t < x.b), x = seg[i < 0 ? seg.length - 1 : i]; return x.to + (i > 0 ? Math.max(0, t - x.a) : t - x.a); };
}
export function copyOut(p: Project, ids: Id[]): Copied {
  const s = new Set(ids), at = squeeze(p, s);
  const f = <T extends AnyItem>(l: T[]) => l.filter((i) => s.has(i.id)).map((i) => ({ ...structuredClone(i), start: at(i.start) }));
  const main = f(p.main);
  p.main.forEach((c, i) => { const n = p.main[i + 1]; if (s.has(c.id) && !(n && s.has(n.id))) delete main.find((x) => x.id === c.id)!.trans; });
  return { main, layers: f(p.layers), audio: f(p.audio), w: p.w, h: p.h };
}
/** Puts copies in at time `t`; main clips go to the nearest edit point, or to `index`. */
export function pasteIn(p: Project, c: Copied, t: number, index = insertIndex(p, t)): { p: Project; ids: Id[] } {
  const ids: Id[] = [], groups = new Map<Id, Id>();
  const re = <T extends AnyItem>(i: T): T => {
    const n = anew(structuredClone(i));
    if (i.group) { if (!groups.has(i.group)) groups.set(i.group, uid('g')); n.group = groups.get(i.group); }
    ids.push(n.id);
    return n;
  };
  let q = p, at = t;
  if (c.main.length) { const m = c.main.map(re); q = insertMain(p, m, index); at = find(q, m[0].id)!.item.start; }
  q = addTogether(q, c.layers.map(re).map((n) => ({ ...n, start: Math.max(0, at + n.start) })));
  for (const a of c.audio) { const n = re(a); q = addAudio(q, { ...n, start: Math.max(0, at + n.start) }); }
  return { p: q, ids };
}
/** Whether the film ends with its pictures. In a split screen they lie beside each other, and none is on the main track. */
export const filmOnly = (p: Project) => { const end = p.main.length ? mainEnd(p) : Math.max(0, ...p.layers.map((l) => (l.kind === 'media' ? l.start + l.dur : 0))); return end > 0 && duration(p) < end + 0.01; };
/** Where a copy of `dur` seconds begins that comes behind something ending at `end`: on the last pictures of the film, rather than on black after them. `sound`: it is only to be heard, so it has to lie in the film. */
const behind = (p: Project, end: number, dur: number, sound: boolean) => (filmOnly(p) || (sound && !soundsLast(p)) ? Math.max(0, Math.min(end, duration(p) - dur)) : end);
/** Copies of several items, placed right behind them. */
export function duplicateAll(p: Project, ids: Id[]): { p: Project; ids: Id[] } {
  const s = new Set(ids), mine = all(p).filter((i) => s.has(i.id));
  if (!mine.length) return { p, ids: [] };
  const last = p.main.reduce((m, c, i) => (s.has(c.id) ? i : m), -1), end = Math.max(...mine.map((i) => i.start + i.dur));
  const c = copyOut(p, ids), t = last < 0 ? behind(p, end, end - Math.min(...mine.map((i) => i.start)), mine.every((i) => i.kind === 'audio')) : end;
  return pasteIn(p, t < end - EPS ? { ...c, layers: c.layers.map(aside) } : c, t, last + 1);
}

/** Parts of an item's look that can be carried over to others. */
export const LOOKS = {
  color: ['filter', 'adj', 'lut', 'str'], fx: ['fx'], anim: ['anim'], shape: ['mask', 'edge', 'frame'], blend: ['blend', 'chroma', 'cut'],
  place: ['tf', 'fit', 'crop'], style: ['style', 'karaoke'], speed: ['speed', 'curve', 'keepPitch', 'smooth'],
  sound: ['vol', 'fadeIn', 'fadeOut', 'voice', 'denoise', 'clean', 'duck', 'pitch', 'eq', 'even'],
} as const;
export type LookPart = keyof typeof LOOKS;
/** The cut-out of one clip for another. */
const cutFor = (a: MediaItem, b: MediaItem): Cut | undefined => (a.asset === b.asset ? structuredClone(a.cut) : cutAnew(a.cut));
const HAS: Record<AnyItem['kind'], LookPart[]> = {
  media: ['color', 'fx', 'anim', 'shape', 'blend', 'place', 'speed', 'sound'], text: ['style', 'anim', 'blend', 'place'], sticker: ['anim', 'blend', 'place'],
  fx: ['fx'], adjust: ['color'], audio: ['speed', 'sound'],
};
const KEYS_OF: Partial<Record<LookPart, KeySet>> = { place: 'place', shape: 'mask', color: 'str', sound: 'vol' };
/** The effects on an item: a clip has a list of them or none, an effect layer always exactly one. */
const fxOn = (i: AnyItem): FxRef[] => (i.kind === 'fx' ? [i.fx] : (i.kind === 'media' && i.fx) || []);
/** What can be carried from one kind of item to another. Texts have animations of their own, and an effect layer cannot be without an effect. */
export const sharedLooks = (a: AnyItem, b: AnyItem): LookPart[] =>
  HAS[a.kind].filter((k) => HAS[b.kind].includes(k) && (k === 'anim' ? (a.kind === 'text') === (b.kind === 'text') : k !== 'fx' || b.kind !== 'fx' || fxOn(a).length > 0));
export function pasteLook(p: Project, src: AnyItem, ids: Id[], parts: LookPart[]): Project {
  let q = p;
  for (const id of ids) {
    const to = find(q, id)?.item;
    if (!to || to.id === src.id) continue;
    const use = sharedLooks(src, to).filter((k) => parts.includes(k)), from = src as unknown as Record<string, unknown>, n = { ...to } as unknown as Record<string, unknown>;
    for (const k of use) if (k !== 'speed') for (const f of LOOKS[k]) {
      if (src.kind === to.kind) n[f] = f === 'cut' ? cutFor(src as MediaItem, to as MediaItem) : structuredClone(from[f]);
      else if (f === 'fx') { const l = structuredClone(fxOn(src)); n.fx = to.kind === 'fx' ? l[0] : l; }
      else if (!['fit', 'crop', 'chroma', 'cut'].includes(f)) n[f] = structuredClone(from[f]); // only clips have those: a text has none to give, and a clip keeps its own
    }
    const kf = kfOf(src), own: Keyframes = { ...kfOf(to) };
    for (const u of use) for (const k of (KEYS_OF[u] ? KEYSETS[KEYS_OF[u]] : []) as readonly KfProp[]) if (kf?.[k]) own[k] = structuredClone(kf[k]); else delete own[k];
    n.kf = Object.keys(own).length ? own : undefined;
    q = patch(q, id, () => n as unknown as AnyItem);
    if (use.includes('speed')) { const s = src as MediaItem; q = setSpeed(q, id, s.speed, s.curve && structuredClone(s.curve)); q = patch<MediaItem>(q, id, (i) => ({ ...i, keepPitch: s.keepPitch, ...(i.kind === 'media' ? { smooth: s.smooth } : {}) })); }
  }
  return q;
}

/* ------------------------------------------------------------------ several items as one clip */

/** The part of an item between two moments. `split` leaves slivers at the ends, which would push on everything that follows. `least`: how short it may get. */
const within = <T extends AnyItem>(i: T, lo: number, hi: number, least = MIN_DUR): T => {
  const end = i.start + i.dur, a = Math.max(i.start, Math.min(lo, end - least)), b = Math.min(end, Math.max(hi, a + least)), n = a > i.start + 1e-9 ? offFront(i, a - i.start) : i;
  return { ...(b < end - 1e-9 ? toLast(n, b - a) : n), start: Math.max(lo, Math.min(a, hi - (b - a))) };
};
/** Puts the chosen items into one combined clip. Main clips in between come along; layers that reach beyond the clips are cut there and the rest stays outside. */
export function combine(p: Project, ids: Id[]): { p: Project; id: Id } | null {
  const s = new Set(ids), at = p.main.flatMap((c, i) => (s.has(c.id) ? [i] : []));
  let q = p, lo: number, hi: number;
  if (at.length) {
    const a = p.main[at[0]], b = p.main[at[at.length - 1]];
    for (const c of p.main.slice(at[0], at[at.length - 1] + 1)) s.add(c.id);
    lo = a.start; hi = b.start + b.dur;
  } else {
    // sounds, effects and filters have no picture of their own to combine: they go as far as the pictures and words do
    const seen = p.layers.filter((i) => s.has(i.id) && (i.kind === 'media' || i.kind === 'text' || i.kind === 'sticker'));
    if (!seen.length) return null;
    lo = Math.min(...seen.map((i) => i.start)); hi = Math.max(...seen.map((i) => i.start + i.dur));
  }
  for (const i of [...p.layers, ...p.audio] as AnyItem[]) if (s.has(i.id)) {
    q = split(q, i.id, hi)?.p ?? q;
    const l = split(q, i.id, lo);
    if (l) { q = l.p; s.delete(i.id); s.add(l.right); }
  }
  for (const i of [...q.layers, ...q.audio] as AnyItem[]) { const m = i.start + i.dur / 2; if (m < lo || m > hi) s.delete(i.id); }
  const take = <T extends AnyItem>(l: T[]) => l.filter((i) => s.has(i.id)).map((i) => { const n = within(i, lo, hi); return { ...n, start: Math.max(0, n.start - lo) }; });
  const base: Project = { v: 1, id: uid('n'), name: '', created: Date.now(), updated: Date.now(), w: p.w, h: p.h, fps: p.fps, bg: p.bg, main: [], layers: take(q.layers), audio: take(q.audio), link: true };
  const sub = settle(base, { ...base, main: take(q.main) });
  const c = newMedia(compId(sub, hasSound(sub)), duration(sub), { sub }), rest = <T extends AnyItem>(l: T[]) => l.filter((i) => !s.has(i.id));
  if (!at.length) return { p: addLayer({ ...q, layers: rest(q.layers), audio: rest(q.audio) }, { ...c, start: lo }), id: c.id };
  const trans = q.main[at[at.length - 1]].trans, main = [...q.main];
  main.splice(at[0], at[at.length - 1] - at[0] + 1, trans ? { ...c, trans } : c);
  return { p: settle(q, { ...q, main, layers: rest(q.layers), audio: rest(q.audio) }), id: c.id };
}

/** Puts an edited timeline back into its combined clip. A clip that was shown whole stays whole; one that was trimmed keeps its place. */
export function setInner(p: Project, id: Id, sub: Project): Project {
  const c = find(p, id)?.item;
  if (c?.kind !== 'media' || !c.sub) return p;
  const d = duration(sub), used = srcSpan(c);
  if (d < MIN_DUR) return remove(p, [id]);
  const all = c.in < 0.02 && Math.abs(used - duration(c.sub)) < 0.05, from = all ? 0 : Math.min(c.in, d - MIN_DUR), dur = Math.max(MIN_DUR, (all ? d : Math.min(used, d - from)) / meanSpeed(c));
  const most = (d - from) / dur; // so little can be left inside that the clip may no longer be as fast as it was
  return patch<MediaItem>(p, id, (m) => ({ ...m, sub, asset: compId(sub, hasSound(sub)), in: from, dur, speed: !m.curve && most < m.speed - 1e-6 ? most : m.speed }));
}
/** The same timeline with every item put through `f`, also those inside combined clips. `heard` is true for what only gives its sound. What stays as it is keeps its identity. */
export function mapItems(p: Project, f: <T extends AnyItem>(i: T, heard: boolean) => T, heard = false): Project {
  const go = <T extends AnyItem>(l: T[]): T[] => {
    const n = l.map((i) => {
      const j = f(i, heard), sub = 'sub' in j && j.sub && mapItems(j.sub, f, heard || j.kind === 'audio');
      return 'sub' in j && sub && sub !== j.sub ? { ...j, sub, asset: compIdOf(sub) } : j;
    });
    return n.some((x, k) => x !== l[k]) ? n : l;
  }, main = go(p.main), layers = go(p.layers), audio = go(p.audio);
  return main === p.main && layers === p.layers && audio === p.audio ? p : { ...p, main, layers, audio };
}
/** Pictures and videos in the order in which they come into view, also those inside combined clips. */
export function mediaIn(p: Project): MediaItem[] {
  const out: { m: MediaItem; t: number }[] = [], go = (q: Project, from: number, k: number) => {
    for (const m of [...q.main, ...q.layers]) {
      if (m.kind !== 'media') continue;
      const t = from + m.start / k, v = k * meanSpeed(m);
      if (m.sub) go(m.sub, t - m.in / v, v); else out.push({ m, t });
    }
  };
  go(p, 0, 1);
  return out.sort((a, b) => a.t - b.t).map((x) => x.m);
}
/** Name for a combined clip that holds `sub`. */
export const compIdOf = (sub: Project): Id => compId(sub, hasSound(sub));
export const hasSound = (sub: Project) => sub.audio.length > 0 || [...sub.main, ...sub.layers].some((i) => i.kind === 'media' && !!assetOf(i.asset)?.audio);

/** Takes a combined clip apart again. What was trimmed off stays away. */
export function uncombine(p: Project, id: Id): { p: Project; ids: Id[] } | null {
  const f = find(p, id), c = f?.item;
  if (!f || c?.kind !== 'media' || !c.sub) return null;
  const lo = c.in, hi = c.in + srcSpan(c), mid = (i: AnyItem) => { const m = i.start + i.dur / 2; return m >= lo && m <= hi; };
  let q: Project = { ...c.sub, link: false };
  for (const i of all(q)) for (const t of [hi, lo]) q = split(q, i.id, t)?.p ?? q;
  const late = <T extends AnyItem>(l: T[], least?: number) => l.map((i) => { const n = within(i, lo, hi, least); return { ...n, start: Math.max(0, n.start - lo) }; });
  // on the main track even the last bit of a clip counts, or all that follows would move up by it
  const layers = late(q.layers.filter(mid)), audio = late(q.audio.filter(mid)), main = settle(q, { ...q, main: late(q.main.filter((i) => Math.min(hi, i.start + i.dur) - Math.max(lo, i.start) > 0.02), 0.02) }).main;
  const shape = { layers, audio, w: q.w, h: q.h };
  if (f.where !== 'main') return pasteIn({ ...p, layers: p.layers.filter((x) => x.id !== id) }, { ...shape, main: [], layers: [...main.map((m) => ({ ...m, trans: undefined })), ...layers] }, c.start);
  // where nothing lies on the main track in it, as in a split screen, its ground was seen: that stays, or everything behind it would move up
  const bare = hi - lo - mainEnd({ ...q, main }), ground = q.bg.t === 'color' ? newMedia(`color:${q.bg.c}`, bare) : newMedia('color:#000000', bare, { bg: q.bg, tf: { ...TF0, opacity: 0 } }), clips = bare > MIN_DUR ? [...main, ground] : main;
  const n = clips.map((m, i) => ({ ...m, id: idFrom(m.id), trans: i < clips.length - 1 ? m.trans : c.trans })), list = [...p.main];
  list.splice(f.index, 1, ...n);
  const r = pasteIn(settle(p, { ...p, main: list }), { ...shape, main: [] }, c.start);
  return { p: r.p, ids: [...n.map((x) => x.id), ...r.ids] };
}

/* ------------------------------------------------------------------ markers */

export const MARKER_COLORS = ['#e5482d', '#ffb63d', '#3ecf8e', '#4aa8ff', '#c58bff'];
export const markerAt = (p: Project, t: number) => p.markers?.find((m) => Math.abs(m.t - t) < 0.04);
/** Sets a marker, or takes away the one that is there. */
export function toggleMarker(p: Project, t: number, c = MARKER_COLORS[0]): Project {
  const old = markerAt(p, t);
  return { ...p, markers: old ? p.markers!.filter((m) => m !== old) : [...(p.markers ?? []), { t, c }].sort((a, b) => a.t - b.t) };
}

/** A copy of one item, right behind it, or with `over` at the same time as it is. */
export function duplicate(p: Project, id: Id, over = false): { p: Project; id: Id } | null {
  const f = find(p, id);
  if (!f) return null;
  const c = { ...anew(structuredClone(f.item)), group: undefined } as AnyItem;
  if (f.where === 'main') { delete (c as MediaItem).trans; return { p: settle(p, put(p, f, f.item, c)), id: c.id }; }
  c.start = over ? f.item.start : behind(p, f.item.start + f.item.dur, f.item.dur, f.where === 'audio');
  return { p: f.where === 'audio' ? addAudio(p, c as AudioItem) : addLayer(p, c.start < f.item.start + f.item.dur - EPS ? aside(c as LayerItem) : (c as LayerItem)), id: c.id };
}

/** A copy that is seen together with the first one lies a little aside of it, so that there are two to be seen. */
const aside = (c: LayerItem): LayerItem => ('tf' in c && !(c.kind === 'media' && c.cell !== undefined) ? restAt(c, { x: c.tf.x + 0.06, y: c.tf.y + 0.05 }) : c);
/** An item at another resting place. What moves goes on from there as it did from the old one. */
function restAt<T extends { tf: Transform; kf?: Keyframes }>(i: T, to: Partial<Transform>): T {
  const a = i.tf, b = { ...a, ...to }, kf = { ...i.kf }, each = (k: 'x' | 'y' | 'scale' | 'rot' | 'opacity', f: (v: number) => number) => { if (kf[k]) kf[k] = kf[k].map((x) => ({ ...x, v: f(x.v) })); };
  for (const k of ['x', 'y', 'rot'] as const) each(k, (v) => v - a[k] + b[k]);
  if (a.scale) each('scale', (v) => (v / a.scale) * b.scale);
  // no further than its clearest moment allows, or a fade that begins where it rests would be gone
  if (a.opacity && kf.opacity) { const f = Math.min(b.opacity / a.opacity, 1 / Math.max(a.opacity, ...kf.opacity.map((x) => x.v))); each('opacity', (v) => v * f); }
  return { ...i, tf: b, ...(i.kf && { kf }) };
}
/** So large is a clip as a layer that filled the picture before. */
const SMALLER = 0.6;
export function toOverlay(p: Project, id: Id): Project {
  const c = p.main.find((x) => x.id === id);
  if (!c) return p;
  const left = settle(p, { ...p, main: p.main.filter((x) => x.id !== id) });
  return addLayer(left, { ...restAt(c, { scale: c.tf.scale * SMALLER }), trans: undefined, fit: 'fit', start: Math.min(c.start, Math.max(0, mainEnd(left) - MIN_DUR)) });
}
/** Whether a layer travels over the canvas, as one does that grows out of a corner to the whole picture or comes in from outside, and not only zooms or drifts a little where it lies. */
const travels = (i: MediaItem): boolean => (['x', 'y'] as const).some((k) => i.kf?.[k]?.some((q) => Math.abs(q.v - i.tf[k]) > 0.2)) || !!i.kf?.scale?.some((q) => q.v > i.tf.scale * 2);
export function toMain(p: Project, id: Id): Project {
  const c = p.layers.find((x): x is MediaItem => x.id === id && x.kind === 'media');
  if (!c) return p;
  // One that travels comes to its place and size by itself. Moved and made larger along with the place where it rests, it would end as a piece of itself or outside the picture.
  // One that lies as it was put there from the main track has its old movement back
  const { x, y, scale } = c.tf, own = travels(c) && (x || y || Math.abs(scale - SMALLER) > 1e-6);
  return insertMain({ ...p, layers: p.layers.filter((x) => x.id !== id) }, [{ ...(own ? { ...c, tf: { ...c.tf, ...TF0 } } : restAt(c, TF0)), lane: 0, blend: undefined }], insertIndex(p, c.start));
}

/* ------------------------------------------------------------------ clip tools */

const scaleKeys = (kf: Keyframes | undefined, k: number): Keyframes | undefined => kf && Object.fromEntries(Object.entries(kf).map(([n, ks]) => [n, ks!.map((x) => ({ ...x, t: x.t * k }))]));

/** New playback speed for the same piece of footage, so the clip gets shorter or longer. */
export function setSpeed(p: Project, id: Id, speed: number, curve?: [number, number][]): Project {
  const f = find(p, id), i = f?.item;
  if (!f || (i?.kind !== 'media' && i?.kind !== 'audio')) return p;
  if (isStill(assetOf(i.asset))) return isLoop(i.asset) ? patch(p, id, (x) => ({ ...x, speed: clamp(speed, SLOWEST, QUIET) }) as AnyItem) : p;
  // a short clip cannot be so fast that nothing is left of it
  const span = srcSpan(i), n = { ...i, speed: clamp(speed, SLOWEST, clamp(span / MIN_DUR, 1, FASTEST)) } as MediaItem;
  n.curve = curve?.length ? curve : undefined;
  n.dur = Math.max(MIN_DUR, span / meanSpeed(n));
  if (i.kf) n.kf = scaleKeys(i.kf, n.dur / i.dur);
  return settle(p, put(p, f, n), { id, at: (t) => timeOf(n, srcTime(i, t)) });
}

/** Swaps the file but keeps timing, place, look and animation. */
export function replaceAsset(p: Project, id: Id, asset: Id, start = 0): Project {
  const a = assetOf(asset);
  return patch<MediaItem>(p, id, (i) => {
    const n: MediaItem = { ...i, asset, sub: undefined, in: 0, crop: undefined, slot: undefined, curve: undefined, speed: 1, cut: cutAnew(i.cut) };
    if (a && !isStill(a)) {
      n.in = clamp(start, 0, Math.max(0, a.dur - MIN_DUR));
      n.curve = i.curve; n.speed = i.curve ? 1 : i.speed;
      const have = a.dur - n.in, need = srcSpan(n);
      // too short for the gap: slow it down a little before giving up time
      if (have < need) { n.curve = undefined; n.speed = Math.max(0.5, have / n.dur); n.dur = Math.min(n.dur, have / n.speed); }
    }
    return n;
  });
}

/** Holds one frame: cuts at `t` and puts a still of that moment in between. `cut` is the clip's cut-out as it looked then. */
export function freeze(p: Project, id: Id, t: number, still: Id, dur = 2, cut?: Cut): { p: Project; id: Id } {
  const c = find(p, id)?.item as MediaItem | undefined;
  if (!c) return { p, id };
  const lt = t - c.start; // everything that moves stops where it is
  const img: MediaItem = { ...c, id: idFrom(id), asset: still, sub: undefined, in: 0, dur, speed: 1, curve: undefined, muted: true, anim: c.anim?.loop ? { loop: c.anim.loop } : undefined, trans: undefined, kf: undefined, tf: tfAt(c, lt), mask: maskAt(c, lt), str: hasKeys(c, 'str') ? strengthAt(c, lt) : c.str, slot: undefined, cut };
  const s = split(p, id, t), q = s?.p ?? p;
  if (isMain(p, id)) { const at = q.main.findIndex((x) => x.id === id); return { p: insertMain(q, [img], s ? at + 1 : t - c.start < c.dur / 2 ? at : at + 1), id: img.id }; }
  const later = s && find(q, s.right);
  let r = later ? move(q, later.item.id, later.item.start + dur, later.item.lane) : q;
  r = addLayer(r, { ...img, start: s ? t : c.start + c.dur });
  return { p: r, id: img.id };
}

/** What can be heard of a timeline, for sound that goes on without its picture. The clips keep their places. */
const heard = (p: Project): Project => {
  const loud = (m: MediaItem) => !!assetOf(m.asset)?.audio, bare = (m: MediaItem): MediaItem => ({ ...m, cut: undefined, lut: undefined, bg: undefined, mask: undefined, steady: undefined, flicker: undefined, sub: m.sub && heard(m.sub) });
  return { ...p, bg: { t: 'color', c: '#000000' }, cover: undefined, main: p.main.map((m) => (loud(m) ? bare(m) : newMedia('color:#000000', m.dur, { id: m.id, start: m.start, trans: m.trans }))), layers: p.layers.flatMap((l) => (l.kind === 'media' && loud(l) ? [bare(l)] : [])) };
};
export function detachAudio(p: Project, id: Id): { p: Project; id: Id } | null {
  const c = find(p, id)?.item;
  if (c?.kind !== 'media') return null;
  const a = newAudio(c.asset, assetOf(c.asset)?.name ?? '', c.start, c.dur, { in: c.in, speed: c.speed, curve: c.curve && structuredClone(c.curve), keepPitch: c.keepPitch, vol: c.vol, voice: c.voice, denoise: c.denoise, clean: c.clean, pitch: c.pitch, eq: c.eq, even: c.even, fadeIn: c.fadeIn, fadeOut: c.fadeOut, kf: c.kf?.vol && { vol: structuredClone(c.kf.vol) }, sub: c.sub && heard(c.sub) });
  return { p: addAudio(patch<MediaItem>(p, id, (i) => ({ ...i, muted: true })), a), id: a.id };
}

/* ------------------------------------------------------------------ keyframes */

const NEAR = 0.05;
/** Fits a ready-made title, built on a square, onto a canvas: the parts keep their sizes and distances, and its middle goes where it belongs. */
export function placeTitle(p: { w: number; h: number }, d: { layers: LayerItem[]; at: readonly [number, number] }, start = 0, group?: Id): LayerItem[] {
  const s = Math.min(p.w, p.h), kx = s / p.w, ky = s / p.h;
  return d.layers.map((l) => {
    const n = { ...l, start: l.start + start, ...(group ? { group } : {}) } as LayerItem;
    if ('tf' in n) n.tf = { ...n.tf, x: d.at[0] + n.tf.x * kx, y: d.at[1] + n.tf.y * ky };
    if (n.kind === 'media' && n.frame) n.frame = [n.frame[0] * kx, n.frame[1] * ky];
    if (n.kind === 'text') n.style = { ...n.style, width: n.style.width * (n.style.vert ? ky : kx) };
    return n;
  });
}

/** What one tap on the keyframe button records, depending on the tool that is open. */
export const KEYSETS = {
  place: ['x', 'y', 'scale', 'rot', 'opacity'],
  vol: ['vol'],
  str: ['str'],
  mask: ['mx', 'my', 'mw', 'mh', 'mr', 'mf'],
} as const satisfies Record<string, readonly KfProp[]>;
export type KeySet = keyof typeof KEYSETS;

/** A property's value where it has no keyframes. */
export function restValue(i: AnyItem, k: KfProp): number {
  const m = i as MediaItem;
  if (k === 'vol') return m.vol ?? 1;
  if (k === 'str') return m.str ?? 1;
  if (k in MASK_KEYS) return m.mask?.[MASK_KEYS[k as keyof typeof MASK_KEYS]] ?? 0;
  return (m.tf as unknown as Record<string, number> | undefined)?.[k] ?? (k === 'scale' || k === 'opacity' ? 1 : 0);
}
function setRest<T extends AnyItem>(i: T, k: KfProp, v: number): T {
  const m = i as MediaItem;
  if (k === 'vol' || k === 'str') return { ...i, [k]: v };
  if (k in MASK_KEYS) return m.mask ? { ...i, mask: { ...m.mask, [MASK_KEYS[k as keyof typeof MASK_KEYS]]: v } } : i;
  return m.tf ? { ...i, tf: { ...m.tf, [k]: v } } : i;
}
const kfOf = (i: AnyItem): Keyframes | undefined => ('kf' in i ? i.kf : undefined);
export const valueAt = (i: AnyItem, k: KfProp, t: number): number => kfValue(kfOf(i)?.[k], t, restValue(i, k));

export const hasKeys = (i: { kf?: Keyframes }, set?: KeySet) => !!i.kf && (set ? KEYSETS[set].some((k) => i.kf![k as KfProp]?.length) : Object.values(i.kf).some((k) => k?.length));
export const keyTimes = (i: { kf?: Keyframes }, set?: KeySet): number[] => {
  const lists = set ? KEYSETS[set].map((k) => i.kf?.[k as KfProp]) : Object.values(i.kf ?? {});
  return [...new Set(lists.flatMap((k) => (k ?? []).map((x) => Math.round(x.t * 1000) / 1000)))].sort((a, b) => a - b);
};
export const keyAt = (i: { kf?: Keyframes }, t: number, set?: KeySet): number | undefined => keyTimes(i, set).find((k) => Math.abs(k - t) < NEAR);

const setKey = (ks: Keyframe[] | undefined, t: number, v: number, e?: Ease): Keyframe[] => {
  const old = ks?.find((k) => Math.abs(k.t - t) < NEAR);
  return [...(ks ?? []).filter((k) => k !== old), { t: old?.t ?? t, v, e: e ?? old?.e }].sort((a, b) => a.t - b.t);
};

/** Changes properties at time `t` of the item: those with keyframes get one there, the others change for good. */
export function setProps<T extends AnyItem>(i: T, t: number, d: Partial<Record<KfProp, number>>): T {
  let n = i, kf: Keyframes | undefined;
  for (const k of Object.keys(d) as KfProp[]) {
    const v = d[k];
    if (v === undefined) continue;
    const ks = kfOf(i)?.[k];
    if (ks?.length) (kf ??= { ...kfOf(i) })[k] = setKey(ks, t, v); else n = setRest(n, k, v);
  }
  return kf ? { ...n, kf } : n;
}
/** Changes placement, mirroring included. */
export function place<T extends Item & { tf: Transform; kf?: Keyframes }>(i: T, t: number, d: Partial<Transform>): T {
  const { flipX, flipY, ...rest } = d;
  const n = setProps(i as unknown as AnyItem, t, rest) as unknown as T;
  return 'flipX' in d || 'flipY' in d ? { ...n, tf: { ...n.tf, ...('flipX' in d ? { flipX } : {}), ...('flipY' in d ? { flipY } : {}) } } : n;
}
/** Adds a keyframe for every property of the set, or removes the ones already there. */
export function toggleKey<T extends AnyItem>(i: T, t: number, set: KeySet = 'place'): T {
  if ((set === 'mask' && !(i as MediaItem).mask) || (set === 'place' && !('tf' in i))) return i;
  const ks = KEYSETS[set] as readonly KfProp[], at = keyAt(i as { kf?: Keyframes }, t, set), kf: Keyframes = { ...kfOf(i) };
  if (at === undefined) { for (const k of ks) kf[k] = setKey(kf[k], t, valueAt(i, k, t)); return { ...i, kf }; }
  let n = i;
  for (const k of ks) {
    const left = kf[k]?.filter((x) => Math.abs(x.t - at) >= NEAR);
    if (left?.length) kf[k] = left; else if (kf[k]) { n = setRest(n, k, valueAt(i, k, t)); delete kf[k]; } // the value it had last stays
  }
  return { ...n, kf: Object.keys(kf).length ? kf : undefined };
}
/** Takes away the keyframes of one set. */
export const dropKeys = <T extends AnyItem>(i: T, set: KeySet): T => {
  if (!hasKeys(i as { kf?: Keyframes }, set)) return i;
  const kf = Object.fromEntries(Object.entries(kfOf(i)!).filter(([k]) => !(KEYSETS[set] as readonly string[]).includes(k)));
  return { ...i, kf: Object.keys(kf).length ? kf : undefined };
};
/** Slides all keyframes at one moment to another. */
export function moveKey<T extends AnyItem>(i: T, from: number, to: number): T {
  const times = keyTimes(i as { kf?: Keyframes }), n = times.findIndex((x) => Math.abs(x - from) < 0.002);
  if (n < 0) return i;
  to = clamp(to, n ? times[n - 1] + NEAR + 0.01 : 0, n < times.length - 1 ? times[n + 1] - NEAR - 0.01 : i.dur);
  return { ...i, kf: Object.fromEntries(Object.entries(kfOf(i)!).map(([k, ks]) => [k, ks!.map((x) => (Math.abs(x.t - from) < 0.002 ? { ...x, t: to } : x))])) };
}
/** The keyframes whose way to the next one is meant with the line at `t`: what moves on from there, and on the last keyframe, or behind it, what came to rest there. Every property goes
 *  its own ways: a drag leaves keyframes for the place only. A keyframe beside them that has no next one yet goes along, so that what is changed later moves in the same way. */
const waysAt = (i: AnyItem, t: number, set: KeySet): Keyframe[] => {
  const all = (KEYSETS[set] as readonly KfProp[]).flatMap((k) => (kfOf(i)?.[k] ?? []).map((from, n, ks) => ({ from, to: ks[n + 1]?.t ?? Infinity })));
  const real = all.filter((w) => w.to < Infinity), ways = real.length ? real : all, begun = ways.filter((w) => w.from.t < t + NEAR);
  const at = begun.length ? Math.min(t, Math.max(...begun.map((w) => w.to))) : Math.min(...ways.map((w) => w.from.t));
  const here = ways.filter((w) => w.from.t < at + NEAR && w.to > at - NEAR), on = here.filter((w) => w.to > at + NEAR), got = on.length ? on : here;
  return [...got, ...all.filter((w) => w.to === Infinity && got.some((g) => Math.abs(g.from.t - w.from.t) < NEAR))].map((w) => w.from);
};
/** How things of one set move with the line at `t`. Undefined without keyframes. */
export const easeAt = (i: AnyItem, t: number, set: KeySet): Ease | undefined => { const [k] = waysAt(i, t, set); return k && (k.e ?? 'inout'); };
export const setEase = <T extends AnyItem>(i: T, t: number, e: Ease, set: KeySet): T => { const s = new Set(waysAt(i, t, set)); return { ...i, kf: Object.fromEntries(Object.entries(kfOf(i) ?? {}).map(([k, ks]) => [k, ks!.map((x) => (s.has(x) ? { ...x, e } : x))])) }; };

/** Replaces the movement of an item with a measured path, thinned out to the points that matter. */
export function followPath<T extends AnyItem>(i: T, path: Partial<Record<KfProp, Keyframe[]>>, slack: Partial<Record<KfProp, number>>): T {
  const kf: Keyframes = { ...kfOf(i) };
  for (const k of Object.keys(path) as KfProp[]) kf[k] = thin(path[k]!, slack[k] ?? 0.002).map((x) => ({ ...x, e: 'linear' as const }));
  return { ...i, kf };
}
/** Fewest points whose straight joins stay within `slack` of the original. */
export function thin(ks: Keyframe[], slack: number): Keyframe[] {
  if (ks.length < 3) return ks;
  const keep = new Set([0, ks.length - 1]), todo: [number, number][] = [[0, ks.length - 1]];
  while (todo.length) {
    const [a, b] = todo.pop()!;
    let far = slack, at = -1;
    for (let i = a + 1; i < b; i++) { const v = ks[a].v + ((ks[b].v - ks[a].v) * (ks[i].t - ks[a].t)) / Math.max(1e-9, ks[b].t - ks[a].t), d = Math.abs(v - ks[i].v); if (d > far) { far = d; at = i; } }
    if (at > 0) { keep.add(at); todo.push([a, at], [at, b]); }
  }
  return [...keep].sort((x, y) => x - y).map((i) => ks[i]);
}

/* ------------------------------------------------------------------ whole-project changes */

export const setTransAll = (p: Project, tr: TransRef | undefined): Project => settle(p, { ...p, main: p.main.map((c) => ({ ...c, trans: tr && { ...tr } })) });

/** Trims the main clips so every cut (or the middle of its transition) falls on a beat. `beats` are timeline seconds. */
export function cutToBeats(p: Project, beats: number[], every: number): Project {
  const marks = beats.filter((_, i) => i % every === 0);
  if (marks.length < 2 || !p.main.length) return p;
  let t = 0, before = 0;
  const main = p.main.map((c, i) => {
    const from = t, over = transDur(c, p.main[i + 1]), room = longest(c);
    // a clip shorter than twice the transition at either end would shorten that one, and no cut after it would fall on its beat
    const least = Math.max(0.25, 2 * over, 2 * before) - 1e-6, ok = marks.find((m) => { const d = m + over / 2 - from; return d >= least && d <= room; });
    before = over;
    if (ok === undefined) { t += c.dur - over; return c; }
    t = ok - over / 2;
    const n = toLast(c, ok + over / 2 - from);
    return c.trans && over ? { ...n, trans: { ...c.trans, dur: over } } : n;
  });
  return closeUp(p, settle(p, { ...p, main }));
}

/** Copies one part of a clip's look onto every clip of the main track. `now` are values that keyframes give it at the moment. */
export function applyAll(p: Project, id: Id, keys: (keyof MediaItem)[], now: Partial<MediaItem> = {}): Project {
  const src = find(p, id)?.item as MediaItem | undefined;
  if (!src) return p;
  const part = { ...Object.fromEntries(keys.map((k) => [k, src[k]])), ...now };
  return settle(p, { ...p, main: p.main.map((c) => (c.id === id ? c : { ...(keys.includes('vol') ? dropKeys(c, 'vol') : c), ...structuredClone(part), ...(keys.includes('cut') ? { cut: cutFor(src, c) } : {}) })) });
}

/** Changes the canvas. Text and stickers keep their size relative to the short side, so nothing jumps. The editor goes through `onCanvas`, for pictures that were cut to a shape. */
export const setCanvas = (p: Project, w: number, h: number): Project => tidy({ ...p, w, h });

/** Asset ids of everything that a project shows or lets hear. */
export function shownIds(p: Project): Set<Id> {
  const s = new Set<Id>(), back = (b: Project['bg'] | undefined) => { if (b?.t === 'image') s.add(b.asset); };
  back(p.bg);
  if (p.cover?.asset) s.add(p.cover.asset);
  if (p.cover?.sub) for (const id of shownIds(p.cover.sub)) s.add(id);
  every(p, (i, q) => { back(q.bg); if ('asset' in i && !i.asset.startsWith('comp:')) s.add(i.asset); if ('lut' in i && i.lut) s.add(i.lut.asset); if (i.kind === 'media') back(i.bg); });
  return s;
}
/** Asset ids a project needs, for clean-up and backup: also the pictures and the song from which a beat video is made again, and not all of them are in it at every pace. */
export function assetIds(p: Project): Set<Id> {
  const s = shownIds(p), hold = (q: Project) => { if (q.beat) for (const id of [q.beat.music, ...q.beat.clips]) s.add(id); };
  hold(p); every(p, (_, q) => hold(q));
  return s;
}
