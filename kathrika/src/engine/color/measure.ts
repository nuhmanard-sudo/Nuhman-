/** What "Auto" and "Match" go by: the picture whose colours are to change, and nothing that only surrounds or covers it. */
import type { RenderOpts } from '../gl/compositor';
import { clamp, duration, type AdjustItem, type LayerItem, type MediaItem, type Project } from '../model';
import { SEEN } from './lut';

export interface Shot { px: Uint8Array; w: number; h: number }

/** The colours as they are before anything is done to them, or `under` a table: sliders and filter come first. */
const plain = (under: boolean) => ({ lut: undefined, str: undefined, ...(under ? {} : { adj: undefined, filter: undefined }) });
/** A clip by itself. What its crop, key and mask take away does not count. */
const alone = (m: MediaItem, under: boolean): MediaItem => ({
  ...m, ...plain(under), off: undefined, fx: undefined, anim: undefined, trans: undefined, blend: undefined, edge: undefined, mblur: undefined,
  cut: m.cut && { ...m.cut, back: undefined }, tf: { ...m.tf, opacity: 1 }, kf: m.kf && { ...m.kf, opacity: undefined },
});

/** Is it drawn before this colour layer, or before a new one? */
const below = (l: LayerItem, i: AdjustItem | null) => (l.kind !== 'fx' && l.kind !== 'adjust' ? !!i?.all : !!l.all === !!i?.all ? !i || l.lane < i.lane : !l.all);

/** Draws and reads the picture for a clip, a colour layer or, with null, a colour layer that is still to come, as near to `t` as they reach. Null when nothing of it can be seen. */
export function measure(p: Project, i: MediaItem | AdjustItem | null, t: number, draw: (p: Project, t: number, o: RenderOpts) => Shot | null, under = false): Shot | null {
  const clip = i?.kind === 'media', own: LayerItem[] = under && i?.kind === 'adjust' ? [{ ...i, ...plain(true), off: undefined, mask: undefined, kf: undefined }] : [], at = i ? clamp(t, i.start, i.start + i.dur - 0.02) : Math.max(0, Math.min(t, duration(p) - 0.02));
  const q: Project = clip ? { ...p, main: [alone(i, under)], layers: [] } : { ...p, layers: [...p.layers.filter((l) => below(l, i)), ...own] };
  const look = (bare: boolean) => { const r = draw(q, at, { bare }); return r?.px.some((v, k) => k % 4 === 3 && v >= SEEN) ? r : null; };
  // the bars beside a clip are not part of the picture, nor are those inside a combined clip. The ground counts for a layer that has nothing else below it
  return look(true) ?? (clip ? null : look(false));
}
