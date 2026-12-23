/** Every edit, as a pure function from one project to the next. Undo is simply keeping the old one. */
import {
  clamp, compId, covers, cutAnew, duration, every, FASTEST, freeLane, kfValue, mainEnd, MASK_KEYS, maskAt, meanSpeed, MIN_DUR, newAudio, newMedia, QUIET, SLOWEST, srcSpan, srcTime, strengthAt, tfAt, transDur, uid,
  type AnyItem, type AudioItem, type Cut, type Ease, type Id, type Item, type Keyframe, type Keyframes, type KfProp, type LayerItem, type MediaItem, type Project, type Transform, type TransRef,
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

/** Long music beds stay where they are; everything else can travel with the clip it sits on. */
const rides = (i: AnyItem) => i.kind !== 'audio' || (!i.asset.startsWith('music:') && i.dur <= 20);

/** Closes gaps on the main track, moves attached layers along, and keeps items on a lane from overlapping. */
export function settle(prev: Project, next: Project): Project {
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
    const ride = <T extends AnyItem>(i: T): T => {
      const was = old.get(i.id);
      if (!was || was.start !== i.start || !rides(i)) return i;
      const host = prev.main.find((c) => covers(c, i.start + 1e-4));
      const to = host && now.get(host.id);
      if (!host || !to) return i;
      let d = to.start - host.start;
      // the clip lost or gained time at its beginning: stay with the same moment of the picture
      if (Math.abs(to.in - host.in) > EPS && to.speed === host.speed && to.asset === host.asset) d -= (to.in - host.in) / meanSpeed(to);
      return Math.abs(d) < 1e-6 ? i : { ...i, start: Math.max(0, i.start + d) };
    };
    const L = layers.map(ride), A = audio.map(ride);
    if (L.some((x, i) => x !== layers[i])) layers = L;
    if (A.some((x, i) => x !== audio[i])) audio = A;
  }
  return { ...next, main, layers: lanes(layers), audio: lanes(audio) };
}

/** Moves items that overlap on one lane to a free one. */
function lanes<T extends AnyItem>(items: T[]): T[] {
  let out = items;
  const groups = new Map<Group, T[]>();
  for (const i of items) { const g = groupOf(i); (groups.get(g) ?? groups.set(g, []).get(g)!).push(i); }
  for (const list of groups.values()) {
    const placed: Item[] = [];
    for (const i of [...list].sort((a, b) => a.lane - b.lane || a.start - b.start)) {
      if (placed.some((q) => q.lane === i.lane && q.start < i.start + i.dur - EPS && q.start + q.dur > i.start + EPS)) {
        const lane = freeLane([...placed, ...list.filter((x) => x !== i && !placed.includes(x))], i.start, i.dur, i.id);
        const moved = { ...i, lane };
        out = out.map((x) => (x === i ? moved : x));
        placed.push(moved);
      } else placed.push(i);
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
export function addAudio(p: Project, item: AudioItem): Project {
  return { ...p, audio: [...p.audio, { ...item, lane: freeLane(p.audio, item.start, item.dur) }] };
}

/* ------------------------------------------------------------------ cutting */

const splitKeys = (kf: Keyframes | undefined, at: number, base: (k: KfProp) => number): [Keyframes | undefined, Keyframes | undefined] => {
  if (!kf) return [undefined, undefined];
  const a: Keyframes = {}, b: Keyframes = {};
  for (const k of Object.keys(kf) as KfProp[]) {
    const ks = kf[k]!;
    if (!ks.length) continue;
    const v = kfValue(ks, at, base(k));
    const l = ks.filter((x) => x.t < at - EPS), r = ks.filter((x) => x.t > at + EPS);
    a[k] = r.length ? [...l, { t: at, v }] : l.length ? l : [{ t: 0, v }];
    b[k] = l.length ? [{ t: 0, v, e: l[l.length - 1].e }, ...r.map((x) => ({ ...x, t: x.t - at }))] : r.length ? r.map((x) => ({ ...x, t: x.t - at })) : [{ t: 0, v }];
  }
  return [a, b];
};
const splitCurve = (c: [number, number][], u: number): [[number, number][], [number, number][]] => {
  const at = (x: number) => { let i = 1; while (i < c.length - 1 && c[i][0] < x) i++; const [x0, v0] = c[i - 1], [x1, v1] = c[i]; const k = clamp((x - x0) / Math.max(1e-6, x1 - x0), 0, 1); return Math.exp(Math.log(v0) + (Math.log(v1) - Math.log(v0)) * k); };
  const v = at(u);
  return [[...c.filter((q) => q[0] < u - 1e-4).map((q) => [q[0] / u, q[1]] as [number, number]), [1, v]], [[0, v], ...c.filter((q) => q[0] > u + 1e-4).map((q) => [(q[0] - u) / (1 - u), q[1]] as [number, number])]];
};

/** Cuts an item in two at time `t`. Null when the cut would leave a sliver. */
export function split(p: Project, id: Id, t: number): { p: Project; right: Id } | null {
  const f = find(p, id);
  if (!f) return null;
  const { item } = f, at = t - item.start;
  if (at < MIN_DUR || at > item.dur - MIN_DUR) return null;
  const right = uid(item.id[0]);
  const a = { ...item, dur: at } as AnyItem, b = { ...item, id: right, start: item.start + at, dur: item.dur - at } as AnyItem;
  if ('kf' in item && item.kf) { const [x, y] = splitKeys(item.kf, at, (k) => restValue(item, k)); (a as MediaItem).kf = x; (b as MediaItem).kf = y; }
  if ('anim' in item && item.anim) { (a as MediaItem).anim = { ...item.anim, out: undefined }; (b as MediaItem).anim = { ...item.anim, in: undefined }; }
  if (item.kind === 'media' || item.kind === 'audio') {
    const A = a as MediaItem, B = b as MediaItem, mid = srcTime(item, at);
    if (item.kind === 'media' && item.curve?.length) { const [x, y] = splitCurve(item.curve, clamp((mid - item.in) / srcSpan(item), 0.01, 0.99)); A.curve = x; B.curve = y; A.dur = (mid - item.in) / meanSpeed(A); B.dur = (item.in + srcSpan(item) - mid) / meanSpeed(B); }
    if (item.kind !== 'media' || !isStill(assetOf(item.asset)) || isLoop(item.asset)) B.in = mid;
    A.fadeOut = undefined; B.fadeIn = undefined;
    delete (A as Partial<MediaItem>).trans; delete B.slot;
  }
  return { p: settle(p, put(p, f, a, b)), right };
}

/** Cuts one item at several places at once. Gives back the pieces in order. */
export function splitMany(p: Project, id: Id, times: number[]): { p: Project; ids: Id[] } {
  const ids = [id];
  let q = p;
  // from the back, so the earlier cutting places stay where they are
  for (const t of [...times].sort((a, b) => b - a)) { const s = split(q, id, t); if (s) { q = s.p; ids.splice(1, 0, s.right); } }
  return { p: q, ids };
}

/** Cuts everything under the line. */
export function splitAll(p: Project, t: number, only?: ReadonlySet<Id>): Project {
  let q = p;
  for (const i of all(p)) if (covers(i, t) && !i.lock && (!only || only.has(i.id))) q = split(q, i.id, t)?.p ?? q;
  return q;
}

/** Keeps only these stretches of an item (seconds from its start) and closes the gaps between them. */
export function keepOnly(p: Project, id: Id, keep: [number, number][]): Project {
  const f = find(p, id);
  if (!f || !keep.length) return p;
  const { start, dur } = f.item, cuts = keep.flat().filter((x) => x > MIN_DUR && x < dur - MIN_DUR).map((x) => start + x);
  const { p: q, ids } = splitMany(p, id, cuts);
  // nothing has moved yet, so the middle of each piece tells which stretch it came from
  const parts = ids.map((x) => find(q, x)!.item), stays = (i: AnyItem) => { const m = i.start + i.dur / 2 - start; return keep.some(([a, b]) => m >= a && m <= b); };
  let r = remove(q, parts.filter((x) => !stays(x)).map((x) => x.id));
  if (f.where !== 'main') { let t = start; for (const x of parts) if (stays(x)) { r = move(r, x.id, t); t += x.dur; } }
  return r;
}

/** Earliest and latest place an edge can go. */
export function trimRange(p: Project, id: Id, side: 'l' | 'r'): [number, number] {
  const f = find(p, id);
  if (!f) return [0, 0];
  const i = f.item, end = i.start + i.dur;
  const timed = i.kind === 'media' || i.kind === 'audio' ? i : null;
  const a = timed ? assetOf(timed.asset) : undefined, still = !timed || isStill(a), sp = timed ? meanSpeed(timed) : 1;
  if (side === 'l') return [still ? (f.where === 'main' ? end - 600 : 0) : Math.max(f.where === 'main' ? -1e9 : 0, i.start - timed!.in / sp), end - MIN_DUR];
  return [i.start + MIN_DUR, still || timed!.asset.startsWith('music:') ? i.start + 3600 : i.start + ((a?.dur ?? 1e9) - timed!.in) / sp];
}

/** Drags one edge to time `t`. A main-track clip always keeps its place and the rest closes up. */
export function trim(p: Project, id: Id, side: 'l' | 'r', t: number): Project {
  const f = find(p, id);
  if (!f) return p;
  const [lo, hi] = trimRange(p, id, side);
  t = clamp(t, lo, hi);
  const i = f.item;
  if (side === 'r') return Math.abs(t - i.start - i.dur) < 1e-6 ? p : settle(p, put(p, f, { ...i, dur: t - i.start }));
  const d = t - i.start;
  if (Math.abs(d) < 1e-6) return p;
  const n = { ...i, start: t, dur: i.dur - d } as AnyItem;
  if (n.kind === 'media' || n.kind === 'audio') if (!isStill(assetOf(n.asset))) n.in = Math.max(0, n.in + d * meanSpeed(n));
  if ('kf' in n && n.kf) n.kf = Object.fromEntries(Object.entries(n.kf).map(([k, ks]) => [k, ks!.map((x) => ({ ...x, t: x.t - d }))]));
  return settle(p, put(p, f, n));
}

export function remove(p: Project, ids: Id[]): Project {
  const gone = new Set(ids);
  return settle(p, { ...p, main: p.main.filter((x) => !gone.has(x.id)), layers: p.layers.filter((x) => !gone.has(x.id)), audio: p.audio.filter((x) => !gone.has(x.id)) });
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
    const n = { ...structuredClone(i), id: uid(i.id[0]) };
    if (i.group) { if (!groups.has(i.group)) groups.set(i.group, uid('g')); n.group = groups.get(i.group); }
    ids.push(n.id);
    return n;
  };
  let q = p, at = t;
  if (c.main.length) { const m = c.main.map(re); q = insertMain(p, m, index); at = find(q, m[0].id)!.item.start; }
  for (const l of c.layers) { const n = re(l); q = addLayer(q, { ...n, start: Math.max(0, at + n.start) }); }
  for (const a of c.audio) { const n = re(a); q = addAudio(q, { ...n, start: Math.max(0, at + n.start) }); }
  return { p: q, ids };
}
/** Copies of several items, placed right behind them. */
export function duplicateAll(p: Project, ids: Id[]): { p: Project; ids: Id[] } {
  const s = new Set(ids), mine = all(p).filter((i) => s.has(i.id));
  if (!mine.length) return { p, ids: [] };
  const last = p.main.reduce((m, c, i) => (s.has(c.id) ? i : m), -1);
  return pasteIn(p, copyOut(p, ids), Math.max(...mine.map((i) => i.start + i.dur)), last + 1);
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
/** What can be carried from one kind of item to another. */
const KEYS_OF: Partial<Record<LookPart, KeySet>> = { place: 'place', shape: 'mask', color: 'str', sound: 'vol' };
export const sharedLooks = (a: AnyItem, b: AnyItem): LookPart[] => HAS[a.kind].filter((k) => HAS[b.kind].includes(k));
export function pasteLook(p: Project, src: AnyItem, ids: Id[], parts: LookPart[]): Project {
  let q = p;
  for (const id of ids) {
    const to = find(q, id)?.item;
    if (!to || to.id === src.id) continue;
    const use = sharedLooks(src, to).filter((k) => parts.includes(k)), from = src as unknown as Record<string, unknown>, n = { ...to } as unknown as Record<string, unknown>;
    for (const k of use) if (k !== 'speed') for (const f of LOOKS[k]) n[f] = f === 'cut' ? cutFor(src as MediaItem, to as MediaItem) : structuredClone(from[f]);
    const kf = kfOf(src), own: Keyframes = { ...kfOf(to) };
    for (const u of use) for (const k of (KEYS_OF[u] ? KEYSETS[KEYS_OF[u]] : []) as readonly KfProp[]) if (kf?.[k]) own[k] = structuredClone(kf[k]); else delete own[k];
    n.kf = Object.keys(own).length ? own : undefined;
    q = patch(q, id, () => n as unknown as AnyItem);
    if (use.includes('speed')) { const s = src as MediaItem; q = setSpeed(q, id, s.speed, s.curve && structuredClone(s.curve)); q = patch<MediaItem>(q, id, (i) => ({ ...i, keepPitch: s.keepPitch, ...(i.kind === 'media' ? { smooth: s.smooth } : {}) })); }
  }
  return q;
}

/* ------------------------------------------------------------------ several items as one clip */

/** Puts the chosen items into one combined clip. Main clips in between come along; layers that reach beyond the clips are cut there and the rest stays outside. */
export function combine(p: Project, ids: Id[]): { p: Project; id: Id } | null {
  const s = new Set(ids), at = p.main.flatMap((c, i) => (s.has(c.id) ? [i] : []));
  let q = p, lo: number, hi: number;
  if (at.length) {
    const a = p.main[at[0]], b = p.main[at[at.length - 1]];
    for (const c of p.main.slice(at[0], at[at.length - 1] + 1)) s.add(c.id);
    lo = a.start; hi = b.start + b.dur;
    for (const i of [...p.layers, ...p.audio] as AnyItem[]) if (s.has(i.id)) {
      q = split(q, i.id, hi)?.p ?? q;
      const l = split(q, i.id, lo);
      if (l) { q = l.p; s.delete(i.id); s.add(l.right); }
    }
    for (const i of [...q.layers, ...q.audio] as AnyItem[]) { const m = i.start + i.dur / 2; if (m < lo || m > hi) s.delete(i.id); }
  } else {
    const mine = all(p).filter((i) => s.has(i.id));
    if (!mine.length) return null;
    lo = Math.min(...mine.map((i) => i.start)); hi = Math.max(...mine.map((i) => i.start + i.dur));
  }
  if (!all(q).some((i) => s.has(i.id) && i.kind !== 'audio')) return null; // sounds alone have no picture to combine
  const take = <T extends AnyItem>(l: T[]) => l.filter((i) => s.has(i.id)).map((i) => ({ ...i, start: Math.max(0, i.start - lo) }));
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
  return patch<MediaItem>(p, id, (m) => ({ ...m, sub, asset: compId(sub, hasSound(sub)), in: from, dur }));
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
  const lo = c.in, hi = c.in + srcSpan(c), out = (i: AnyItem) => { const m = i.start + i.dur / 2; return m < lo || m > hi; };
  let q: Project = { ...c.sub, link: false };
  for (const i of all(q)) for (const t of [hi, lo]) q = split(q, i.id, t)?.p ?? q;
  const late = <T extends AnyItem>(l: T[]) => l.filter((i) => !out(i)).map((i) => ({ ...i, start: Math.max(0, i.start - lo) }));
  const layers = late(q.layers), audio = late(q.audio), main = settle(q, { ...q, main: q.main.filter((i) => !out(i)) }).main;
  const shape = { layers, audio, w: q.w, h: q.h };
  if (f.where !== 'main') return pasteIn({ ...p, layers: p.layers.filter((x) => x.id !== id) }, { ...shape, main: [], layers: [...main.map((m) => ({ ...m, trans: undefined })), ...layers] }, c.start);
  const n = main.map((m, i) => ({ ...m, id: uid('m'), trans: i < main.length - 1 ? m.trans : c.trans })), list = [...p.main];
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

export function duplicate(p: Project, id: Id): { p: Project; id: Id } | null {
  const f = find(p, id);
  if (!f) return null;
  const c = { ...structuredClone(f.item), id: uid(f.item.id[0]), group: undefined } as AnyItem;
  if (f.where === 'main') { delete (c as MediaItem).trans; return { p: settle(p, put(p, f, f.item, c)), id: c.id }; }
  c.start = f.item.start + f.item.dur;
  return { p: f.where === 'layers' ? addLayer(p, c as LayerItem) : addAudio(p, c as AudioItem), id: c.id };
}

export function toOverlay(p: Project, id: Id): Project {
  const c = p.main.find((x) => x.id === id);
  if (!c) return p;
  const left = settle(p, { ...p, main: p.main.filter((x) => x.id !== id) });
  return addLayer(left, { ...c, trans: undefined, fit: 'fit', tf: { ...c.tf, scale: c.tf.scale * 0.6 }, start: Math.min(c.start, Math.max(0, mainEnd(left) - MIN_DUR)) });
}
export function toMain(p: Project, id: Id): Project {
  const c = p.layers.find((x): x is MediaItem => x.id === id && x.kind === 'media');
  if (!c) return p;
  return insertMain({ ...p, layers: p.layers.filter((x) => x.id !== id) }, [{ ...c, lane: 0, blend: undefined, tf: { x: 0, y: 0, scale: 1, rot: 0, opacity: 1 } }], insertIndex(p, c.start));
}

/* ------------------------------------------------------------------ clip tools */

const scaleKeys = (kf: Keyframes | undefined, k: number): Keyframes | undefined => kf && Object.fromEntries(Object.entries(kf).map(([n, ks]) => [n, ks!.map((x) => ({ ...x, t: x.t * k }))]));

/** New playback speed for the same piece of footage, so the clip gets shorter or longer. */
export function setSpeed(p: Project, id: Id, speed: number, curve?: [number, number][]): Project {
  return patch<MediaItem | AudioItem>(p, id, (i) => {
    if (isStill(assetOf(i.asset))) return isLoop(i.asset) ? { ...i, speed: clamp(speed, SLOWEST, QUIET) } as MediaItem : i;
    // a short clip cannot be so fast that nothing is left of it
    const span = srcSpan(i), n = { ...i, speed: clamp(speed, SLOWEST, clamp(span / MIN_DUR, 1, FASTEST)) } as MediaItem;
    if (i.kind === 'media') n.curve = curve?.length ? curve : undefined;
    n.dur = Math.max(MIN_DUR, span / meanSpeed(n));
    if (i.kind === 'media') n.kf = scaleKeys(i.kf, n.dur / i.dur);
    return n as MediaItem | AudioItem;
  });
}

/** Swaps the file but keeps timing, place, look and animation. */
export function replaceAsset(p: Project, id: Id, asset: Id, start = 0): Project {
  const a = assetOf(asset);
  return patch<MediaItem>(p, id, (i) => {
    const n: MediaItem = { ...i, asset, in: 0, crop: undefined, slot: undefined, curve: undefined, speed: 1, cut: cutAnew(i.cut) };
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
  const img: MediaItem = { ...c, id: uid('m'), asset: still, in: 0, dur, speed: 1, curve: undefined, muted: true, anim: c.anim?.loop ? { loop: c.anim.loop } : undefined, trans: undefined, kf: undefined, tf: tfAt(c, lt), mask: maskAt(c, lt), str: hasKeys(c, 'str') ? strengthAt(c, lt) : c.str, slot: undefined, cut };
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
  const a = newAudio(c.asset, assetOf(c.asset)?.name ?? '', c.start, c.dur, { in: c.in, speed: c.curve ? meanSpeed(c) : c.speed, keepPitch: c.keepPitch, vol: c.vol, voice: c.voice, denoise: c.denoise, clean: c.clean, pitch: c.pitch, eq: c.eq, even: c.even, fadeIn: c.fadeIn, fadeOut: c.fadeOut, kf: c.kf?.vol && { vol: structuredClone(c.kf.vol) }, sub: c.sub && heard(c.sub) });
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
/** How things move on from the keyframes at `t`: those of one set, or all of them. */
export const setEase = <T extends AnyItem>(i: T, t: number, e: Ease, set?: KeySet): T => ({ ...i, kf: Object.fromEntries(Object.entries(kfOf(i) ?? {}).map(([k, ks]) => [k, set && !(KEYSETS[set] as readonly string[]).includes(k) ? ks : ks!.map((x) => (Math.abs(x.t - t) < NEAR ? { ...x, e } : x))])) });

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
  let t = 0;
  const main = p.main.map((c, i) => {
    const a = assetOf(c.asset), over = transDur(c, p.main[i + 1]);
    const room = isStill(a) ? 1e9 : ((a?.dur ?? 1e9) - c.in) / meanSpeed(c);
    const ok = marks.filter((m) => m - t > Math.max(0.25, over) && m + over / 2 - t <= room);
    if (!ok.length) { t += c.dur - over; return c; }
    const n = { ...c, dur: ok[0] + over / 2 - t, anim: c.anim };
    t = ok[0] - over / 2;
    return n;
  });
  return settle(p, { ...p, main });
}

/** Copies one part of a clip's look onto every clip of the main track. `now` are values that keyframes give it at the moment. */
export function applyAll(p: Project, id: Id, keys: (keyof MediaItem)[], now: Partial<MediaItem> = {}): Project {
  const src = find(p, id)?.item as MediaItem | undefined;
  if (!src) return p;
  const part = { ...Object.fromEntries(keys.map((k) => [k, src[k]])), ...now };
  return settle(p, { ...p, main: p.main.map((c) => (c.id === id ? c : { ...(keys.includes('vol') ? dropKeys(c, 'vol') : c), ...structuredClone(part), ...(keys.includes('cut') ? { cut: cutFor(src, c) } : {}) })) });
}

/** Changes the canvas. Text and stickers keep their size relative to the short side, so nothing jumps. */
export const setCanvas = (p: Project, w: number, h: number): Project => tidy({ ...p, w, h });

/** Asset ids a project needs, for clean-up and backup. */
export function assetIds(p: Project): Set<Id> {
  const s = new Set<Id>(), back = (b: Project['bg'] | undefined) => { if (b?.t === 'image') s.add(b.asset); };
  back(p.bg);
  if (p.cover?.asset) s.add(p.cover.asset);
  if (p.cover?.sub) for (const id of assetIds(p.cover.sub)) s.add(id);
  every(p, (i, q) => { back(q.bg); if ('asset' in i && !i.asset.startsWith('comp:')) s.add(i.asset); if ('lut' in i && i.lut) s.add(i.lut.asset); if (i.kind === 'media') back(i.bg); });
  return s;
}
