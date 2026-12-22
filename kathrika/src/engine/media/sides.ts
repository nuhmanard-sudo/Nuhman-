/** How large a photo has to be read: with enough points to look sharp where it is shown largest, and not many more. */
import { inner, type Id, type MediaItem, type Project } from '../model';
import { assetOf } from './assets';

/** The clip with this id, after the combined clips it sits in. */
export function route(p: Project, id: Id): MediaItem[] | null {
  for (const m of [...p.main, ...p.layers]) {
    if (m.kind !== 'media') continue;
    if (m.id === id) return [m];
    const r = m.sub && id.startsWith(m.id + '/') ? route(inner(m), id) : null;
    if (r) return [m, ...r];
  }
  return null;
}

export class Sides {
  private known = new Map<string, number>();
  /** `size` is that of the picture in points. `more` leaves room for animations and effects that come closer. */
  constructor(readonly p: Project, readonly size: readonly [w: number, h: number], private more = 1) {}

  /** Points on the longer side of a photo. */
  of(m: MediaItem): number {
    const key = `${m.id}|${m.asset}`;
    let s = this.known.get(key);
    if (!s) {
      const { w, h } = assetOf(m.asset)!, c = m.crop, cut = [w * (c?.w ?? 1), h * (c?.h ?? 1)], [a, b] = (c?.turn ?? 0) % 2 ? [cut[1], cut[0]] : cut;
      let k = (m.fit === 'fill' || m.frame ? Math.max : Math.min)((this.size[0] * (m.frame?.[0] ?? 1)) / a, (this.size[1] * (m.frame?.[1] ?? 1)) / b) * (m.pan?.z ?? 1);
      for (const x of route(this.p, m.id) ?? [m]) k *= Math.max(x.tf.scale, ...(x.kf?.scale ?? []).map((q) => q.v));
      this.known.set(key, (s = Math.max(w, h) * k * this.more));
    }
    return s;
  }
  /** This photo cannot be read any larger here. */
  most(m: MediaItem, side: number) { this.known.set(`${m.id}|${m.asset}`, side); }
}
