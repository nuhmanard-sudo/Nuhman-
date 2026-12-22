/** Follows something in the picture, so text, stickers and overlays can stick to it. */
import type { Id, Project } from '../model';
import { breathe, Cancelled } from '../stop';
import { Compositor } from '../gl/compositor';
import { lutOf } from './assets';
import { ExportFrames } from './decode';
import { Follower, greyOf, soften, type Found } from './motion';
import type { Job } from './watch';

/** Middle of the thing in fractions of the canvas from its centre, and its size against the first frame. */
export interface Step { t: number; x: number; y: number; k: number }

/** `box` is centre and size in fractions of the canvas, centre counted from the middle. `hide` leaves items out of the picture that is searched. */
export async function followOn(p: Project, hide: ReadonlySet<Id>, box: { x: number; y: number; w: number; h: number }, from: number, to: number, { on, stop }: Job): Promise<{ steps: Step[]; lost: boolean }> {
  const SIDE = 400, k = SIDE / Math.max(p.w, p.h), comp = new Compositor(document.createElement('canvas'));
  comp.resize(Math.round(p.w * k), Math.round(p.h * k));
  const fps = Math.min(30, p.fps), n = Math.max(2, Math.round((to - from) * fps)), frames = new ExportFrames(p, fps, from, to, [p.w * k, p.h * k]), found: (Found & { t: number })[] = [];
  let f: Follower | null = null, W = 1, H = 1, bad = 0, lost = false, last = performance.now();
  try {
    await frames.stills({ on: () => {}, stop }, false); // what is followed can be seen with its background as well
    for (let i = 0; i < n; i++) {
      const t = from + i / fps;
      await frames.prepare(t);
      const s = comp.pixels(p, t, frames.provider, { hide, lut: lutOf }, SIDE);
      if (!s) throw new Error('gpu');
      const g = greyOf(s.px, s.w, s.h);
      W = s.w; H = s.h;
      if (!f) { const b = { x: (box.x + 0.5) * W, y: (box.y + 0.5) * H, w: Math.max(8, box.w * W), h: Math.max(8, box.h * H) }; f = new Follower(g, b); found.push({ ...b, sure: 1, t }); continue; }
      const r = f.next(g);
      found.push({ ...r, t });
      bad = r.sure < 0.4 ? bad + 1 : 0;
      if (bad > fps * 0.6) { found.length -= bad; lost = true; break; } // gone behind something or out of the picture
      if (performance.now() - last > 60) { on(i / n); await breathe(); last = performance.now(); if (stop.aborted) throw new Cancelled(); }
    }
  } finally { frames.close(); comp.dispose(); }
  const t = found.map((q) => q.t), x = soften(found.map((q) => q.x / W - 0.5), t, 0.05), y = soften(found.map((q) => q.y / H - 0.5), t, 0.05), size = soften(found.map((q) => q.w / found[0].w), t, 0.2);
  return { steps: t.map((v, i) => ({ t: v, x: x[i], y: y[i], k: size[i] })), lost };
}
