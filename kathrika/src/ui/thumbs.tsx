/** Small live pictures for libraries, drafts and templates. One hidden canvas renders them all in turn. */
import { useEffect, useRef } from 'preact/hooks';
import { Compositor, type FrameIn, type FrameProvider } from '@/engine/gl/compositor';
import { stillFrame } from '@/engine/media/live';
import { cutAt, cutClips, cutVersion } from '@/engine/cut/cut';
import { assetOf, lutOf, stripOf, stripVersion } from '@/engine/media/assets';
import { coverShot } from '@/engine/cover';
import { clamp, covers, duration, newMedia, srcTime, type MediaItem, type Project } from '@/engine/model';
import { fontVersion } from '@/engine/text/fonts';
import { stickerById } from '@/data';
import { now, setCoverMaker, thePlayer } from './state';

let comp: Compositor | null = null;
const snaps = new Map<string, HTMLCanvasElement>();
let snapNo = 0;

const provider: FrameProvider = (m, srcT, p): FrameIn | null => {
  const s = snaps.get(m.asset);
  if (s) return { key: m.asset, w: s.width, h: s.height, src: s, ver: 1 };
  const still = stillFrame(p, m, srcT, wake, 1024);
  if (still !== undefined) return still;
  const a = assetOf(m.asset), st = stripOf(m.asset);
  if (!a) return null;
  if (st) {
    const i = clamp(Math.floor(srcT / st.step), 0, st.frames.length - 1);
    for (let d = 0; d < st.frames.length; d++) for (const k of [i - d, i + d]) { const f = st.frames[k]; if (f) return { key: `st:${m.asset}:${k}`, w: a.w, h: a.h, src: f, ver: 1, cut: cutAt(m, (k + 0.5) * st.step) }; }
  }
  return null;
};

/** Draws one moment of a project into a 2D canvas. False when something is still loading. */
export function drawThumb(p: Project, t: number, to: HTMLCanvasElement): boolean {
  try { comp ??= new Compositor(document.createElement('canvas')); } catch { return true; }
  if (comp.g.lost) return false;
  comp.resize(to.width, to.height);
  const ok = comp.render(p, t, provider, { live: true, lut: lutOf });
  const c = to.getContext('2d')!;
  c.clearRect(0, 0, to.width, to.height);
  c.drawImage(comp.canvas as HTMLCanvasElement, 0, 0, to.width, to.height);
  return ok;
}

/** Frees the hidden canvas's memory, for example before a long export. */
export function dropThumbs() { comp?.dispose(); comp = null; snaps.clear(); }

/* ------------------------------------------------------------------ scheduler */

interface Job { cv: HTMLCanvasElement; p: Project; at: (s: number) => number; live: boolean; seen: boolean; fresh: boolean; last: number; tries: number }
const jobs = new Set<Job>();
let raf = 0, turn = 0;
const eye = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver((es) => {
  for (const e of es) for (const j of jobs) if (j.cv === e.target) j.seen = e.isIntersecting;
  wake();
}, { rootMargin: '60px' });

function wake() { if (!raf && jobs.size) raf = requestAnimationFrame(run); }
const paused = () => thePlayer()?.playing.peek() ?? false;

function run(ms: number) {
  raf = 0;
  const list = [...jobs], end = performance.now() + 7;
  let more = false;
  for (let k = 0; k < list.length; k++) {
    const j = list[(turn + k) % list.length];
    if (!j.seen || document.hidden) continue;
    const due = !j.fresh || (j.live && !paused() && ms - j.last > 70);
    if (j.live || !j.fresh) more = true;
    if (!due) continue;
    if (performance.now() > end) { turn = (turn + k) % list.length; break; }
    let ok = true;
    try { ok = drawThumb(j.p, j.at(ms / 1000), j.cv); } catch (e) { console.error(e); }
    j.last = ms;
    j.fresh = ok || ++j.tries > 40;
  }
  if (more) raf = requestAnimationFrame(run);
}
fontVersion.subscribe(() => { for (const j of jobs) { j.fresh = false; j.tries = 0; } wake(); });
cutVersion.subscribe(() => { for (const j of jobs) if (cutClips(j.p).length) { j.fresh = false; j.tries = 0; } wake(); });
stripVersion.subscribe(() => { for (const j of jobs) if (j.tries) { j.fresh = false; j.tries = 1; } wake(); });

/** `loop` seconds long, or a still moment `at` when not given. */
export function Thumb({ p, w, h, at = 0, loop, from = 0 }: { p: Project; w: number; h: number; at?: number; loop?: number; from?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!;
    const born = performance.now() / 1000;
    const j: Job = { cv, p, at: (s) => (loop ? from + ((s - born) % loop) : at), live: !!loop, seen: !eye, fresh: false, last: 0, tries: 0 };
    jobs.add(j);
    eye?.observe(cv);
    wake();
    return () => { jobs.delete(j); eye?.unobserve(cv); };
  }, [p, at, loop, from, w, h]);
  const k = Math.min(2, window.devicePixelRatio || 1);
  return <canvas ref={ref} width={Math.round(w * k)} height={Math.round(h * k)} style={{ width: w, height: h }} />;
}

/** Stickers draw straight into their own little canvas. */
export function StickerThumb({ id, s, text, color }: { id: string; s: number; text?: string; color?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!, d = stickerById(id);
    if (!d) return;
    const c = cv.getContext('2d')!, ar = d.ar ?? 1, k = cv.width / Math.max(100, 100 * ar) * 0.94;
    let on = false, id2 = 0, last = 0;
    const draw = (t: number) => {
      c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height);
      c.setTransform(k, 0, 0, k, cv.width / 2, cv.height / 2);
      d.draw(c, t, { text: text ?? d.text ?? '', color: color ?? d.color ?? '#ffffff' });
    };
    const tick = (ms: number) => { if (!on) return; id2 = requestAnimationFrame(tick); if (ms - last < 45) return; last = ms; draw((ms / 1000) % 6); };
    draw(1);
    const io = new IntersectionObserver(([e]) => { on = e.isIntersecting; cancelAnimationFrame(id2); if (on) { draw(1); if (d.anim) id2 = requestAnimationFrame(tick); } });
    io.observe(cv);
    const off = fontVersion.subscribe(() => { if (!d.anim) draw(1); });
    return () => { on = false; cancelAnimationFrame(id2); io.disconnect(); off(); };
  }, [id, s, text, color]);
  const k = Math.min(2, window.devicePixelRatio || 1);
  return <canvas ref={ref} width={s * k} height={s * k} style={{ width: s, height: s }} />;
}

/* ------------------------------------------------------------------ pictures of the person's own clips */

/** The clip as it looks without any colour or effects, as a virtual asset for library previews. */
export function snapOf(p: Project, m: MediaItem | null, plain = true): string {
  const pl = thePlayer();
  const fallback = 'scene:sunset';
  if (!m) return fallback;
  const t = clamp(now(), m.start, m.start + m.dur - 0.02);
  if (pl && covers(m, now())) {
    const bare: MediaItem = plain ? { ...m, adj: undefined, filter: undefined, lut: undefined, fx: undefined, anim: undefined, trans: undefined, mask: undefined, chroma: undefined, blend: undefined, kf: undefined, tf: { x: 0, y: 0, scale: 1, rot: 0, opacity: 1 }, fit: 'fill' } : m;
    try { comp ??= new Compositor(document.createElement('canvas')); } catch { return m.asset; }
    comp.resize(220, 220);
    comp.render({ ...p, w: 220, h: 220, bg: { t: 'color', c: '#000000' }, main: [bare], layers: [] }, t, pl.frames.provider, { lut: lutOf });
    const c = document.createElement('canvas');
    c.width = c.height = 220;
    c.getContext('2d')!.drawImage(comp.canvas as HTMLCanvasElement, 0, 0);
    return keepSnap(c);
  }
  return m.asset;
}
/** Makes a drawn picture usable as an asset in previews. Only the last few are kept. */
export function keepSnap(c: HTMLCanvasElement): string {
  const id = 'snap:' + ++snapNo;
  if (snaps.size > 6) snaps.delete(snaps.keys().next().value!);
  snaps.set(id, c);
  return id;
}
/** Asset and time for a thumbnail near one end of a clip. */
export const endOf = (m: MediaItem, side: 'start' | 'end') => newMedia(m.asset, 4, { in: srcTime(m, side === 'start' ? 0.1 : Math.max(0, m.dur - 0.1)), speed: 0.001, fit: 'fill', crop: m.crop, adj: m.adj, filter: m.filter, cut: m.cut });

/** The cover as it is, or a moment near the start while none is chosen. */
export function drawCover(p: Project, c: HTMLCanvasElement, side: number) {
  const k = side / Math.max(p.w, p.h), s = coverShot(p) ?? { p, at: Math.min(duration(p) * 0.3, 1.2) };
  c.width = Math.round(p.w * k); c.height = Math.round(p.h * k);
  drawThumb(s.p, Math.min(s.at, duration(s.p) - 0.01), c);
}
setCoverMaker((p) => {
  if (!duration(p)) return null;
  const c = document.createElement('canvas');
  try { drawCover(p, c, 260); return c.toDataURL('image/jpeg', 0.7); } catch { return null; }
});
