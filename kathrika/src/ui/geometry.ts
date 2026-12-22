/** Where items sit on the canvas, for handles and for finding what a finger touched. */
import { covers, tfAt, type AnyItem, type LayerItem, type MediaItem, type Project } from '@/engine/model';
import { edgeRoom, mediaBox, stickerSize } from '@/engine/gl/compositor';
import { assetOf } from '@/engine/media/assets';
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
export function inside(b: Box, x: number, y: number, pad = 0): boolean {
  const a = (-b.rot * Math.PI) / 180, dx = x - b.cx, dy = y - b.cy;
  return Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) <= b.w / 2 + pad && Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) <= b.h / 2 + pad;
}
/** Topmost item under a point: text and stickers, then overlays, then the main clip. Hidden and locked items let the finger through. */
export function hit(p: Project, t: number, x: number, y: number, pad: number): AnyItem | null {
  const live = p.layers.filter((l) => covers(l, t) && !l.off && !l.lock);
  const order = (l: LayerItem) => (l.kind === 'media' ? 0 : 1000) + l.lane;
  for (const l of live.filter((l) => l.kind === 'text' || l.kind === 'sticker' || l.kind === 'media').sort((a, b) => order(b) - order(a))) { const b = boxOf(p, l, t); if (b && inside(b, x, y, l.kind === 'media' ? 0 : pad)) return l; }
  const c = p.main.find((m) => covers(m, t));
  return c && !c.off && !c.lock ? c : null;
}
