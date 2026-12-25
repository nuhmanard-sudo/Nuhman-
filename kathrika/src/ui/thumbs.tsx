/** Small live pictures for libraries, drafts and templates. One hidden canvas renders them all in turn. */
import { signal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { Compositor, type FrameIn, type FrameProvider } from '@/engine/gl/compositor';
import type { Target } from '@/engine/gl/gl';
import { stillFrame } from '@/engine/media/live';
import { cutAt, cutClips, cutVersion } from '@/engine/cut/cut';
import { assetOf, decodeAnew, keepStrips, lutOf, stripOf, stripVersion } from '@/engine/media/assets';
import { moments } from '@/engine/ahead';
import { coverShot } from '@/engine/cover';
import { clamp, covers, duration, newMedia, seenAt, srcTime, type MediaItem, type Project } from '@/engine/model';
import { fontVersion } from '@/engine/text/fonts';
import { stickerById } from '@/data';
import { now, setCoverMaker, thePlayer } from './state';

let comp: Compositor | null = null;
const snaps = new Map<string, HTMLCanvasElement>();
let snapNo = 0;

const provider: FrameProvider = (m, srcT, p): FrameIn | null => {
  const s = snaps.get(m.asset);
  if (s) return { key: m.asset, w: s.width, h: s.height, src: s, ver: 1 };
  const still = stillFrame(p, m, srcT, () => { stripVersion.value++; }, 1024); // the timeline waits for it too, where it lies in a combined clip
  if (still !== undefined) return still;
  const a = assetOf(m.asset), st = stripOf(m.asset);
  if (!a) return null;
  if (st) {
    const i = clamp(Math.floor(srcT / st.step), 0, st.frames.length - 1);
    for (let d = 0; d < st.frames.length; d++) for (const k of [i - d, i + d]) { const f = st.frames[k]; if (f) return { key: `st:${m.asset}:${k}`, w: a.w, h: a.h, src: f, ver: 1, cut: cutAt(m, (k + 0.5) * st.step) }; }
  }
  return null;
};

const LOOK = { live: true, lut: lutOf };

/**
 * Goes up when the graphics chip was taken away and is back. What was painted on small canvases went with it, and what they were painted from. Chrome tells each of them, Safari only
 * those that a drawer has, such as the preview. Whoever paints one reads this, and paints it once more. It is the canvas's `key` as well: in Chromes from 2025 one that was on the page then takes
 * nothing any more for good, though it says that all is well, while a new one works at once.
 */
export const repaint = signal(0);
let soon: ReturnType<typeof setTimeout>;
/** They all hear of it at about the same time. */
const chipBack = () => { clearTimeout(soon); soon = setTimeout(() => { keepStrips(new Set()); stripVersion.value++; repaint.value++; }, 60); };
if (typeof window !== 'undefined') for (const e of ['contextrestored', 'webglcontextrestored']) window.addEventListener(e, chipBack, true);

/** The hidden canvas. One that never belonged to the page can hand its pictures over instead of having them copied. Safari copies in any case. */
function maker(): Compositor {
  if (comp) return comp;
  let c: Compositor | undefined;
  if (typeof OffscreenCanvas !== 'undefined' && !('GestureEvent' in window)) try { c = new Compositor(new OffscreenCanvas(2, 2)); } catch { /* it cannot draw this way */ }
  c ??= new Compositor(document.createElement('canvas'));
  // Another one takes over then: in Chrome nobody gets a picture from this one any more (see `Gl`). What it was made from is gone too, and so are the pictures that were handed over
  c.g.onRestore = () => { if (comp === c) dropThumbs(); decodeAnew(); keepStrips(new Set()); for (const j of jobs) j.fresh = false; wake(); chipBack(); };
  return (comp = c);
}

/** Draws one moment of a project into a 2D canvas. False when something is still loading. */
export function drawThumb(p: Project, t: number, to: HTMLCanvasElement): boolean {
  let m: Compositor;
  try { m = maker(); } catch { return true; }
  m.resize(to.width, to.height);
  const ok = m.render(p, t, provider, LOOK), c = to.getContext('2d')!;
  if (m.g.gone) return false; // nothing was drawn
  c.clearRect(0, 0, to.width, to.height);
  c.drawImage(m.canvas, 0, 0, to.width, to.height);
  return ok;
}

/** Frees the hidden canvas's memory, for example before a long export. */
export function dropThumbs() { comp?.dispose(); comp = round = null; snaps.clear(); }

/* ------------------------------------------------------------------ scheduler */

interface Job {
  cv: HTMLCanvasElement; p: Project; at: (s: number) => number; live: boolean; seen: boolean; fresh: boolean; last: number; tries: number;
  /** What is still being made for its first picture. */
  needs?: string[];
  /** The moment it shows, and how many of the later ones have been looked through. */
  t: number; next: number;
}
const jobs = new Set<Job>();
let raf = 0;
/**
 * What the graphics chip is working on. It draws later than it is asked to. Whatever shows a picture that is not done waits for it, and on a weak phone the work would pile up
 * until the whole screen stands still. So pictures go on the page when they are done, and only then the next ones are asked for.
 */
let round: { mark: WebGLSync | null; since: number; pics: { j: Job; pic: Target }[]; n: number; again: boolean } | null = null;
/** How many pictures it gets at a time, and until when none for those that have one already. */
let share = 2, rest = 0;
const eye = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver((es) => {
  for (const e of es) for (const j of jobs) if (j.cv === e.target) j.seen = e.isIntersecting;
  wake();
}, { rootMargin: '60px' });

function wake() { if (!raf && jobs.size) raf = requestAnimationFrame(run); }
const paused = () => thePlayer()?.playing.peek() ?? false;

/** Whether all is there for its first picture. What is not gets made in the background, a few things at a time. */
function ready(j: Job, m: Compositor): boolean {
  const left = m.left();
  if (!j.needs) {
    if (left.length > share) return false;
    m.rehearse(j.p, j.t, provider, LOOK);
    j.needs = m.left();
  } else if (j.needs.length) j.needs = j.needs.filter((k) => left.includes(k));
  return !j.needs.length;
}

/** Puts a finished picture on the page. */
function hang(j: Job, pic: Target, m: Compositor) {
  m.put(pic);
  if (m.g.gone || !jobs.has(j)) return;
  if (!(m.canvas instanceof HTMLCanvasElement)) return j.cv.getContext('bitmaprenderer')?.transferFromImageBitmap(m.canvas.transferToImageBitmap());
  const c = j.cv.getContext('2d')!;
  c.clearRect(0, 0, j.cv.width, j.cv.height);
  c.drawImage(m.canvas, 0, 0);
}

/** Shows the last pictures and measures how long they took. False while they are not done. */
function settle(m: Compositor, now: number, end: number): boolean {
  if (!round) return true;
  const { mark, since, pics, n, again } = round;
  if (mark) {
    const took = now - since;
    if (!m.g.passed(mark) && took < 2000) return false;
    round.mark = null;
    if (took > 70) share = Math.max(1, share >> 1); else if (n >= share) share = Math.min(8, share * 2);
    if (again && took > 45) rest = now + took; // everything else on the screen gets as long
  }
  for (; pics.length && performance.now() < end; pics.shift()) hang(pics[0].j, pics[0].pic, m);
  if (pics.length) return false;
  round = null;
  return true;
}

function run(ms: number) {
  raf = 0;
  const now = performance.now(), end = now + 7, here = document.hidden ? [] : [...jobs].filter((j) => j.seen), first = here.filter((j) => !j.fresh);
  if (round || first.length || here.some((j) => j.live)) raf = requestAnimationFrame(run); else return;
  let m: Compositor;
  try { m = maker(); } catch { cancelAnimationFrame(raf); raf = 0; return; }
  if (m.g.gone || !settle(m, now, end)) return;
  // those without a picture come first. When all have one, those go on that have waited longest
  const again = !first.length, list = !again ? first : paused() || now < rest ? [] : here.filter((j) => j.live && ms - j.last > 70), pics: { j: Job; pic: Target }[] = [];
  const waiting = m.left().length;
  for (let k = 0; k < 4 && performance.now() < end && m.work(2); k++);
  let n = 0, given = waiting - m.left().length;
  for (const j of list.sort((a, b) => a.last - b.last)) {
    if (n >= share || performance.now() > end) break;
    const t = j.at(ms / 1000);
    if (t < j.t) j.next = 0;
    j.t = t;
    m.size(j.cv.width, j.cv.height);
    try {
      if (!j.fresh && !j.needs) given++;
      if (!j.fresh && !ready(j, m)) continue;
      const got = m.start(j.p, t, provider, LOOK);
      if (got) pics.push({ j, pic: got.pic });
      j.fresh = !!got?.ok || ++j.tries > 40;
    } catch (e) { console.error(e); j.fresh = true; }
    j.last = ms;
    n++;
    // something that it shows soon, so that it does not halt there
    const soon = again && !given && moments(j.p)[j.next];
    if (!soon || soon.at > t + 1.5) continue;
    j.next++;
    if (soon.look > t && !m.left().length) { m.rehearse(j.p, soon.look, provider, LOOK); given++; }
  }
  if (n || given) round = { mark: m.g.mark(), since: now, pics, n, again };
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
    const j: Job = { cv, p, at: (s) => (loop ? from + ((s - born) % loop) : at), live: !!loop, seen: !eye, fresh: false, last: 0, tries: 0, t: 0, next: 0 };
    jobs.add(j);
    eye?.observe(cv);
    wake();
    return () => { jobs.delete(j); eye?.unobserve(cv); };
  }, [p, at, loop, from, w, h, repaint.value]);
  const k = Math.min(2, window.devicePixelRatio || 1);
  return <canvas key={repaint.value} ref={ref} width={Math.round(w * k)} height={Math.round(h * k)} style={{ width: w, height: h }} />;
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
  }, [id, s, text, color, repaint.value]);
  const k = Math.min(2, window.devicePixelRatio || 1);
  return <canvas key={repaint.value} ref={ref} width={s * k} height={s * k} style={{ width: s, height: s }} />;
}

/* ------------------------------------------------------------------ pictures of the person's own clips */

/** The clip as it looks without any colour or effects, as a virtual asset for library previews. */
export function snapOf(p: Project, m: MediaItem | null, plain = true): string {
  const pl = thePlayer();
  const fallback = 'scene:sunset';
  if (!m) return fallback;
  const t = clamp(now(), m.start, m.start + m.dur - 0.02);
  if (pl && covers(m, seenAt(p, now()))) {
    const bare: MediaItem = plain ? { ...m, adj: undefined, filter: undefined, lut: undefined, fx: undefined, anim: undefined, trans: undefined, mask: undefined, chroma: undefined, blend: undefined, kf: undefined, tf: { x: 0, y: 0, scale: 1, rot: 0, opacity: 1 }, fit: 'fill' } : m;
    let g: Compositor;
    try { g = maker(); } catch { return m.asset; }
    g.resize(220, 220);
    let none = false;
    const frames: FrameProvider = (x, s, q) => { const f = pl.frames.provider(x, s, q); if (x.id === m.id) none ||= !f?.src && !f?.scene && !f?.sub; return f; };
    g.render({ ...p, w: 220, h: 220, bg: { t: 'color', c: '#000000' }, main: [bare], layers: [] }, t, frames, { lut: lutOf });
    if (g.g.gone || none) return m.asset; // a photo that is still being decoded, or a video of which nothing has come yet, would be black, and this picture stays
    const c = document.createElement('canvas');
    c.width = c.height = 220;
    c.getContext('2d')!.drawImage(g.canvas, 0, 0);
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

/** The cover as it is, or a moment near the start while none is chosen. False while a clip in it is still being opened. */
export function drawCover(p: Project, c: HTMLCanvasElement, side: number): boolean {
  const k = side / Math.max(p.w, p.h), s = coverShot(p) ?? { p, at: Math.min(duration(p) * 0.3, 1.2) };
  c.width = Math.round(p.w * k); c.height = Math.round(p.h * k);
  return drawThumb(s.p, Math.min(s.at, duration(s.p) - 0.01), c);
}
setCoverMaker((p) => {
  if (!duration(p)) return null;
  const c = document.createElement('canvas');
  try { const whole = drawCover(p, c, 260); return { url: c.toDataURL('image/jpeg', 0.7), whole }; } catch { return null; }
});
