/** Every edit, as a pure function from one project to the next. Undo is simply keeping the old one. */
import {
  clamp, covers, freeLane, kfValue, mainEnd, meanSpeed, MIN_DUR, newAudio, srcSpan, srcTime, tfAt, transDur, uid,
  type AnyItem, type AudioItem, type Ease, type Id, type Item, type Keyframe, type Keyframes, type KfProp, type LayerItem, type MediaItem, type Project, type Transform, type TransRef,
} from './model';
import { assetOf, isStill } from './media/assets';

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

const splitKeys = (kf: Keyframes | undefined, at: number, base: Transform & { vol?: number }): [Keyframes | undefined, Keyframes | undefined] => {
  if (!kf) return [undefined, undefined];
  const a: Keyframes = {}, b: Keyframes = {};
  for (const k of Object.keys(kf) as KfProp[]) {
    const ks = kf[k]!;
    if (!ks.length) continue;
    const v = kfValue(ks, at, (base as unknown as Record<string, number>)[k] ?? 1);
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
  if ('kf' in item && item.kf) { const [x, y] = splitKeys(item.kf, at, { ...item.tf, vol: 'vol' in item ? item.vol : 1 }); (a as MediaItem).kf = x; (b as MediaItem).kf = y; }
  if ('anim' in item && item.anim) { (a as MediaItem).anim = { ...item.anim, out: undefined }; (b as MediaItem).anim = { ...item.anim, in: undefined }; }
  if (item.kind === 'media' || item.kind === 'audio') {
    const A = a as MediaItem, B = b as MediaItem, mid = srcTime(item, at);
    if (item.kind === 'media' && item.curve?.length) { const [x, y] = splitCurve(item.curve, clamp((mid - item.in) / srcSpan(item), 0.01, 0.99)); A.curve = x; B.curve = y; A.dur = (mid - item.in) / meanSpeed(A); B.dur = (item.in + srcSpan(item) - mid) / meanSpeed(B); }
    if (item.kind !== 'media' || !isStill(assetOf(item.asset)) || item.asset.startsWith('scene:')) B.in = mid;
    A.fadeOut = undefined; B.fadeIn = undefined;
    delete (A as Partial<MediaItem>).trans; delete B.slot;
  }
  return { p: settle(p, put(p, f, a, b)), right };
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

export function duplicate(p: Project, id: Id): { p: Project; id: Id } | null {
  const f = find(p, id);
  if (!f) return null;
  const c = { ...structuredClone(f.item), id: uid(f.item.id[0]) } as AnyItem;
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
    if (isStill(assetOf(i.asset)) && !i.asset.startsWith('scene:')) return i;
    const span = srcSpan(i), n = { ...i, speed: clamp(speed, 0.1, 16) } as MediaItem;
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
    const n: MediaItem = { ...i, asset, in: 0, crop: undefined, slot: undefined, curve: undefined, speed: 1 };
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

/** Holds one frame: cuts at `t` and puts a still of that moment in between. */
export function freeze(p: Project, id: Id, t: number, still: Id, dur = 2): { p: Project; id: Id } {
  const c = find(p, id)?.item as MediaItem | undefined;
  if (!c) return { p, id };
  const img: MediaItem = { ...c, id: uid('m'), asset: still, in: 0, dur, speed: 1, curve: undefined, muted: true, anim: c.anim?.loop ? { loop: c.anim.loop } : undefined, trans: undefined, kf: undefined, tf: tfAt(c, t - c.start), slot: undefined };
  const s = split(p, id, t), q = s?.p ?? p;
  if (isMain(p, id)) { const at = q.main.findIndex((x) => x.id === id); return { p: insertMain(q, [img], s ? at + 1 : t - c.start < c.dur / 2 ? at : at + 1), id: img.id }; }
  const later = s && find(q, s.right);
  let r = later ? move(q, later.item.id, later.item.start + dur, later.item.lane) : q;
  r = addLayer(r, { ...img, start: s ? t : c.start + c.dur });
  return { p: r, id: img.id };
}

export function detachAudio(p: Project, id: Id): { p: Project; id: Id } | null {
  const c = find(p, id)?.item;
  if (c?.kind !== 'media') return null;
  const a = newAudio(c.asset, assetOf(c.asset)?.name ?? '', c.start, c.dur, { in: c.in, speed: c.curve ? meanSpeed(c) : c.speed, keepPitch: c.keepPitch, vol: c.vol, voice: c.voice, denoise: c.denoise, fadeIn: c.fadeIn, fadeOut: c.fadeOut });
  return { p: addAudio(patch<MediaItem>(p, id, (i) => ({ ...i, muted: true })), a), id: a.id };
}

/* ------------------------------------------------------------------ keyframes */

const NEAR = 0.05;
const PROPS: KfProp[] = ['x', 'y', 'scale', 'rot', 'opacity'];
type Keyed = Item & { tf: Transform; kf?: Keyframes };

export const hasKeys = (i: { kf?: Keyframes }) => !!i.kf && Object.values(i.kf).some((k) => k?.length);
export const keyTimes = (i: { kf?: Keyframes }): number[] => [...new Set(Object.values(i.kf ?? {}).flatMap((k) => k!.map((x) => Math.round(x.t * 1000) / 1000)))].sort((a, b) => a - b);
export const keyAt = (i: { kf?: Keyframes }, t: number): number | undefined => keyTimes(i).find((k) => Math.abs(k - t) < NEAR);

const setKey = (ks: Keyframe[] | undefined, t: number, v: number, e?: Ease): Keyframe[] => {
  const old = ks?.find((k) => Math.abs(k.t - t) < NEAR);
  return [...(ks ?? []).filter((k) => k !== old), { t: old?.t ?? t, v, e: e ?? old?.e }].sort((a, b) => a.t - b.t);
};

/** Changes placement. With keyframes present the change is recorded at time `t` of the item. */
export function place<T extends Keyed>(i: T, t: number, d: Partial<Transform>): T {
  const n = { ...i, tf: { ...i.tf, ...d } };
  if (!i.kf) return n;
  const kf: Keyframes = { ...i.kf };
  let used = false;
  for (const k of PROPS) if (kf[k]?.length && (d as Record<string, number>)[k] !== undefined) { kf[k] = setKey(kf[k], t, (d as Record<string, number>)[k]); used = true; }
  return used ? { ...n, tf: { ...n.tf, ...Object.fromEntries(PROPS.filter((k) => kf[k]?.length).map((k) => [k, (i.tf as unknown as Record<string, number>)[k]])) }, kf } : n;
}
/** Adds a keyframe for every placement property, or removes the ones already there. */
export function toggleKey<T extends Keyed>(i: T, t: number): T {
  const at = keyAt(i, t);
  if (at !== undefined) {
    const kf: Keyframes = {}, v = tfAt(i, t);
    for (const k of Object.keys(i.kf!) as KfProp[]) { const ks = i.kf![k]!.filter((x) => Math.abs(x.t - at) >= NEAR); if (ks.length) kf[k] = ks; }
    return Object.keys(kf).length ? { ...i, kf } : { ...i, tf: v, kf: undefined };
  }
  const v = tfAt(i, t) as unknown as Record<string, number>, kf: Keyframes = { ...i.kf };
  for (const k of PROPS) kf[k] = setKey(kf[k], t, v[k]);
  return { ...i, kf };
}
export const setEase = <T extends Keyed>(i: T, t: number, e: Ease): T => ({ ...i, kf: Object.fromEntries(Object.entries(i.kf ?? {}).map(([k, ks]) => [k, ks!.map((x) => (Math.abs(x.t - t) < NEAR ? { ...x, e } : x))])) });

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

/** Copies one part of a clip's look onto every clip of the main track. */
export function applyAll(p: Project, id: Id, keys: (keyof MediaItem)[]): Project {
  const src = find(p, id)?.item as MediaItem | undefined;
  if (!src) return p;
  const part = Object.fromEntries(keys.map((k) => [k, src[k]]));
  return settle(p, { ...p, main: p.main.map((c) => (c.id === id ? c : { ...c, ...structuredClone(part) })) });
}

/** Changes the canvas. Text and stickers keep their size relative to the short side, so nothing jumps. */
export const setCanvas = (p: Project, w: number, h: number): Project => ({ ...p, w, h });

/** Asset ids a project needs, for clean-up and backup. */
export function assetIds(p: Project): Set<Id> {
  const s = new Set<Id>();
  for (const m of [...p.main, ...p.layers, ...p.audio]) { if ('asset' in m) s.add(m.asset); if ('lut' in m && m.lut) s.add(m.lut.asset); }
  if (p.bg.t === 'image') s.add(p.bg.asset);
  return s;
}
