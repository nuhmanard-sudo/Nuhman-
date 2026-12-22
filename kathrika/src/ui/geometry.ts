/** Where items sit on the canvas, for handles and for finding what a finger touched. */
import { covers, srcTime, tfAt, type AnyItem, type LayerItem, type MediaItem, type Project } from '@/engine/model';
import { edgeRoom, mediaBox, shownPart, stickerSize } from '@/engine/gl/compositor';
import { inverse, pictureMap, through } from '@/engine/gl/map';
import { assetOf } from '@/engine/media/assets';
import { readings } from '@/engine/media/watch';
import { stickerById } from '@/data';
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
