/** Where items sit on the canvas, for handles and for finding what a finger touched. */
import { clamp, covers, srcTime, tfAt, type AnyItem, type Id, type Keyframe, type LayerItem, type MediaItem, type Project } from '@/engine/model';
import { edgeRoom, mediaBox, shownPart, stickerSize } from '@/engine/gl/compositor';
import { inverse, pictureMap, through } from '@/engine/gl/map';
import { assetOf } from '@/engine/media/assets';
import { find, isMain, setCanvas } from '@/engine/ops';
import { readings } from '@/engine/media/watch';
import { thePlayer } from './state';

/** Centre and size in project pixels, rotation in degrees. */
export interface Box { cx: number; cy: number; w: number; h: number; rot: number }

export function sourceSize(p: Project, m: MediaItem): [number, number] {
  const a = assetOf(m.asset);
  if (!a || a.kind === 'scene') return (m.crop?.turn ?? 0) % 2 ? [p.h, p.w] : [p.w, p.h];
  return [a.w || p.w, a.h || p.h];
}
/** Size at scale 1. */
export function naturalSize(p: Project, i: AnyItem): [number, number] | null {
  if (i.kind === 'media') { const b = mediaBox(i, ...sourceSize(p, i), p.w, p.h), e = edgeRoom(i, p.w, p.h); return [b.w + 2 * e.b, b.h + 2 * e.b + e.foot]; }
  if (i.kind === 'sticker') { const { w, h } = stickerSize(i, p); return [w, h]; }
  if (i.kind === 'text') { const L = thePlayer()?.comp.layout(i, p); return L ? [Math.max(L.w, L.px * 0.5), Math.max(L.h, L.px)] : null; }
  return null;
}
export function boxOf(p: Project, i: AnyItem | null, t: number): Box | null {
  const s = i && naturalSize(p, i);
  if (!i || !s || !('tf' in i)) return null;
  const f = tfAt(i, t - i.start);
  return { cx: p.w * (0.5 + f.x), cy: p.h * (0.5 + f.y), w: s[0] * f.scale, h: s[1] * f.scale, rot: f.rot };
}
/** The picture itself, without its border. Masks are measured on this. */
export function pictureOf(p: Project, i: MediaItem, t: number): Box | null {
  const b = boxOf(p, i, t), e = edgeRoom(i, p.w, p.h);
  if (!b || !(e.b || e.foot)) return b;
  const k = tfAt(i, t - i.start).scale, a = (b.rot * Math.PI) / 180, d = (-e.foot / 2) * k;
  return { ...b, cx: b.cx - d * Math.sin(a), cy: b.cy + d * Math.cos(a), w: b.w - 2 * e.b * k, h: b.h - (2 * e.b + e.foot) * k };
}
/**
 * Between the canvas, in project pixels, and the file of a clip, in shares of its upright picture: past everything the clip is cropped, turned, mirrored,
 * leaned and steadied by. `t` is a moment on the timeline.
 */
export function fileWay(p: Project, i: MediaItem, t: number): { to(x: number, y: number): [number, number]; from(u: number, v: number): [number, number] } | null {
  const b = pictureOf(p, i, t), [sw, sh] = sourceSize(p, i);
  if (!b) return null;
  const m = pictureMap(shownPart(i, sw, sh, mediaBox(i, sw, sh, p.w, p.h)), sw, sh, { crop: i.crop, flipX: i.tf.flipX, flipY: i.tf.flipY, stab: i.steady ? readings(i, srcTime(i, t - i.start)).stab : undefined }), back = inverse(m), a = (b.rot * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return {
    to: (x, y) => { const dx = x - b.cx, dy = y - b.cy; return through(m, 0.5 + (dx * c + dy * s) / b.w, 0.5 + (dy * c - dx * s) / b.h); },
    from: (u, v) => { const [q, r] = through(back, u, v), dx = (q - 0.5) * b.w, dy = (r - 0.5) * b.h; return [b.cx + dx * c - dy * s, b.cy + dx * s + dy * c]; },
  };
}
/** The shapes a picture can be cut to with its border, width over height. */
export const SHAPES: Record<string, number> = { '1:1': 1, '4:5': 4 / 5, '3:4': 3 / 4, '9:16': 9 / 16, '4:3': 4 / 3, '16:9': 16 / 9 };
/** The shape of a window, if it is exactly one of these. What a person cut is, while the windows of most templates only come near one: they are rounded shares of the canvas. */
const shapeOf = (p: Project, i: MediaItem): number | undefined => (i.frame ? Object.values(SHAPES).find((a) => Math.abs((i.frame![0] * p.w) / (i.frame![1] * p.h) - a) < 1e-6) : undefined);
/** Height of the largest window of a shape in the whole picture, as it lies there without one. Of a picture that fills the canvas that is what can be seen: a larger window would change nothing. */
const most = (p: Project, i: MediaItem, a: number): number => { const b = mediaBox({ ...i, frame: undefined }, ...sourceSize(p, i), p.w, p.h); return Math.min(Math.min(b.w, p.w) / a, b.h, p.h); };
const windowOf = (p: Project, a: number, h: number): [number, number] => [(h * a) / p.w, h / p.h];
/** A window that belongs to a design: one of a collage, also of one that was taken apart, or what a template or a title brought along. That lies over the film with a picture that fills it, and is
 *  smaller than the picture allows, while what a person cuts is as large as it can be. A film from an own template, the inside of a combined clip and what was pasted do not say where their
 *  windows come from, so this has to do as the sign. */
const designed = (p: Project, i: MediaItem): boolean => { const a = shapeOf(p, i); return !!i.frame && !isMain(p, i.id) && (i.cell !== undefined || (i.fit === 'fill' && (!a || i.frame[1] * p.h < most(p, i, a) * 0.999))); };

/** The window that cuts a picture to a shape: out of the whole picture, whatever it was cut to before, or it would get smaller with every shape that is tried. Only what belongs to a design, such as
 *  a small card, stays about as large as it is. */
export function cutTo(p: Project, i: MediaItem, a: number): [number, number] {
  if (!designed(p, i)) return windowOf(p, a, most(p, i, a));
  const w = i.frame![0] * p.w, h = i.frame![1] * p.h, side = Math.max(w, h);
  return windowOf(p, a, shapeOf(p, i) ? Math.min(side / a, side) : Math.min(w / a, h));
}
/** Fit or Fill. A window as large as the picture allows goes along with the picture; any other one stays. */
export function fitTo(p: Project, i: MediaItem, fit: MediaItem['fit']): MediaItem {
  const a = shapeOf(p, i), n = { ...i, fit };
  return a && Math.abs((i.frame![1] * p.h) / most(p, i, a) - 1) < 1e-3 ? { ...n, frame: windowOf(p, a, most(p, n, a)) } : n;
}
/** The ready-made titles, each with all of its parts. The pieces of one that was cut are groups of their own, but one title here, or its words would jump at the cut. */
function titlesOf(p: Project): LayerItem[][] {
  const parts = p.layers.filter((l) => l.title && l.group), l = [...new Set(parts.map((i) => i.group))].map((g) => parts.filter((i) => i.group === g));
  // where the same part of the same title goes on in the same place
  const on = (a: LayerItem[], b: LayerItem[]) => a.some((x) => 'tf' in x && b.some((y) => 'tf' in y && x.title === y.title && x.kind === y.kind && Math.abs(x.start + x.dur - y.start) < 2e-3 && x.tf.x === y.tf.x && x.tf.y === y.tf.y));
  for (let n = l.length - 1; n > 0; n--) { const to = l.slice(0, n).find((o) => on(o, l[n]) || on(l[n], o)); if (to) to.push(...l.splice(n, 1)[0]); }
  return l;
}
/** The parts of ready-made titles, each with the middle of its title and how far that reaches to the left, right, top and bottom of it. A title is built on a square; one whose parts were pulled apart further than that has none. */
function middles(p: Project, reach: boolean): Map<Id, number[]> {
  const all = new Map<Id, number[]>(), s = Math.min(p.w, p.h);
  for (const l of titlesOf(p)) {
    const f = l.flatMap((i) => ('tf' in i ? [i.tf] : [])), x = f.map((v) => v.x), y = f.map((v) => v.y);
    const [a, b, c, d] = [Math.min(...x), Math.max(...x), Math.min(...y), Math.max(...y)];
    if ((b - a) * p.w > s || (d - c) * p.h > s) continue;
    const mx = (a + b) / 2, my = (c + d) / 2, r = [mx - a, b - mx, my - c, d - my];
    if (reach) for (const i of l) {
      const q = boxOf(p, i, i.start + i.dur / 2), t = q && (q.rot * Math.PI) / 180;
      if (!q || t === null) continue;
      const w = (Math.abs(q.w * Math.cos(t)) + Math.abs(q.h * Math.sin(t))) / 2 / p.w, h = (Math.abs(q.w * Math.sin(t)) + Math.abs(q.h * Math.cos(t))) / 2 / p.h, x = q.cx / p.w - 0.5 - mx, y = q.cy / p.h - 0.5 - my;
      r[0] = Math.max(r[0], w - x); r[1] = Math.max(r[1], x + w); r[2] = Math.max(r[2], h - y); r[3] = Math.max(r[3], y + h);
    }
    for (const i of l) all.set(i.id, [mx, my, ...r]);
  }
  return all;
}
/** Another canvas. The parts of a title keep their distances, as its words keep their size. A picture that was cut to a shape keeps it, and as much of the whole picture as before. The other
 *  windows of a design lie side by side and are meant as shares of the canvas. `was` is the project before, if more than its canvas has changed. */
export function onCanvas(p: Project, w: number, h: number, was = p): Project {
  if (was === p && p.w === w && p.h === h) return p;
  // while a photo is cropped its canvas changes with every step of the finger: a title that made room at each of them would not come back
  const q = setCanvas(p, w, h), mid = middles(was, was === p), s = Math.min(w, h) / Math.min(was.w, was.h), kx = (s * was.w) / w, ky = (s * was.h) / h;
  // a title that was in the picture stays there with all of its words; what stuck out of it goes on doing so
  const stay = (v: number, a: number, b: number, k: number) => { const lo = a * k - 0.5 - Math.max(0, a - v - 0.5) * k, hi = 0.5 - b * k + Math.max(0, v + b - 0.5) * k; return lo > hi ? (lo + hi) / 2 : clamp(v, lo, hi); };
  const inStep = <T extends LayerItem>(i: T, [x, y, l, r, o, u]: readonly number[]): T => {
    if (!('tf' in i)) return i;
    const X = (v: number) => stay(x, l, r, kx) + (v - x) * kx, Y = (v: number) => stay(y, o, u, ky) + (v - y) * ky, keys = (l: Keyframe[] | undefined, f: (v: number) => number) => l?.map((k) => ({ ...k, v: f(k.v) }));
    const n = { ...i, tf: { ...i.tf, x: X(i.tf.x), y: Y(i.tf.y) }, ...(i.kf ? { kf: { ...i.kf, ...(i.kf.x ? { x: keys(i.kf.x, X) } : {}), ...(i.kf.y ? { y: keys(i.kf.y, Y) } : {}) } } : {}) };
    if (n.kind === 'media' && n.frame) n.frame = [n.frame[0] * kx, n.frame[1] * ky];
    if (n.kind === 'text') n.style = { ...n.style, width: n.style.width * (n.style.vert ? ky : kx) };
    return n;
  };
  const keep = <T extends AnyItem>(i: T): T => {
    const m = mid.get(i.id);
    if (m) return inStep(i as LayerItem, m) as T;
    if (i.kind !== 'media' || !i.frame) return i;
    const o = find(was, i.id)!.item as MediaItem, a = shapeOf(was, o);
    // a photo that fills its canvas goes on doing so
    if (!a || (was.photo && Math.min(...i.frame) > 0.99) || (designed(was, o) && !o.title)) return i;
    return { ...i, frame: windowOf(q, a, most(q, i, a) * Math.min(1, (o.frame![1] * was.h) / most(was, o, a))) };
  };
  return { ...q, main: q.main.map(keep), layers: q.layers.map(keep) };
}
/** What an item's mask is measured on: its picture, or the whole canvas for effects and colour. */
export const maskBox = (p: Project, i: AnyItem, t: number): Box | null => (i.kind === 'media' ? pictureOf(p, i, t) : { cx: p.w / 2, cy: p.h / 2, w: p.w, h: p.h, rot: 0 });
export type Pan = NonNullable<MediaItem['pan']>;
export const PAN0: Pan = { x: 0, y: 0, z: 1 };
/** Moves the picture behind its window by canvas pixels and brings it `f` times closer, never so far that the window shows an edge. */
export function panBy(p: Project, m: MediaItem, from: Pan, f: number, dx: number, dy: number): Pan {
  const w = m.frame![0] * p.w, h = m.frame![1] * p.h, side = (m.crop?.turn ?? 0) % 2 === 1, own = assetOf(m.asset)?.kind !== 'scene';
  let [fw, fh] = own ? sourceSize(p, m) : side ? [h, w] : [w, h];
  fw *= m.crop?.w ?? 1; fh *= m.crop?.h ?? 1;
  if (side) [fw, fh] = [fh, fw];
  const z = Math.max(1, Math.min(8, from.z * f)), k0 = Math.max(w / fw, h / fh), k = k0 * z, half = (full: number, win: number, q: number) => (full - win / (k0 * q)) / 2;
  const one = (at: number, full: number, win: number, d: number) => { const b = half(full, win, z); return b * k > 0.5 ? Math.max(-1, Math.min(1, (at * half(full, win, from.z) - d / k) / b)) : 0; };
  return { x: one(from.x, fw, w, m.tf.flipX ? -dx : dx), y: one(from.y, fh, h, m.tf.flipY ? -dy : dy), z };
}
/** Slanted and round cells of a collage take only touches on the picture itself. */
function onShape(b: Box, m: MediaItem, x: number, y: number): boolean {
  if (m.cell === undefined || !m.mask) return true;
  const u = (x - b.cx) / b.w, v = (y - b.cy) / b.h, q = m.mask.pts;
  if (m.mask.type !== 'pen' || !q) return m.mask.type === 'rect' || Math.hypot(u, v) < 0.5;
  let ins = false;
  for (let i = 0, j = q.length - 1; i < q.length; j = i++) if (q[i][1] > v !== q[j][1] > v && u < ((q[j][0] - q[i][0]) * (v - q[i][1])) / (q[j][1] - q[i][1]) + q[i][0]) ins = !ins;
  return ins;
}
export function inside(b: Box, x: number, y: number, pad = 0): boolean {
  const a = (-b.rot * Math.PI) / 180, dx = x - b.cx, dy = y - b.cy;
  return Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) <= b.w / 2 + pad && Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) <= b.h / 2 + pad;
}
/** Topmost item under a point: text and stickers, then overlays, then the main clip. Hidden and locked items let the finger through. */
export function hit(p: Project, t: number, x: number, y: number, pad: number): AnyItem | null {
  const live = p.layers.filter((l) => covers(l, t) && !l.off && !l.lock);
  const order = (l: LayerItem) => (l.kind === 'media' ? 0 : 1000) + l.lane;
  for (const l of live.filter((l) => l.kind === 'text' || l.kind === 'sticker' || l.kind === 'media').sort((a, b) => order(b) - order(a))) { const b = boxOf(p, l, t); if (b && inside(b, x, y, l.kind === 'media' ? 0 : pad) && (l.kind !== 'media' || onShape(b, l, x, y))) return l; }
  const c = p.main.find((m) => covers(m, t));
  return c && !c.off && !c.lock ? c : null;
}
