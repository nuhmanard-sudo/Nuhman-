/** Tools that have to look or listen first: they show how far they are and can be stopped. */
import { signal } from '@preact/signals';
import { exportFrame } from '@/engine/export/export';
import { findOffset } from '@/engine/audio/match';
import { ensurePcm } from '@/engine/audio/pcm';
import { assetOf, importFile } from '@/engine/media/assets';
import { followOn } from '@/engine/media/follow';
import type { Job } from '@/engine/media/watch';
import { clamp, duration, maskAt, MIN_DUR, newMedia, newProject, srcSpan, srcTime, tfAt, timeOf, type AudioItem, type Keyframe, type KfProp, type MediaItem, type Project, type StickerItem, type TextItem, type Transform } from '@/engine/model';
import { followPath, offFront, patch, setInner } from '@/engine/ops';
import { alive, attended, Cancelled } from '@/engine/stop';
import { t, type Str } from './i18n';
import { busy, edit, enter, now, panel, project, say, selected, thePlayer } from './state';

/** Gives null when it was stopped or did not work out. */
export async function working<T>(text: Str, fail: Str, f: (job: Job) => Promise<T>): Promise<T | null> {
  const c = new AbortController(), on = (done?: number) => { alive(); busy.value = { text: t(text), done, stop: () => c.abort() }; };
  thePlayer()?.pause();
  on();
  try { const r = await attended(180, f({ on, stop: c.signal })); return c.signal.aborted ? null : r; }
  catch (e) { c.abort(); if (!(e instanceof Cancelled)) { console.error(e); say(fail); } return null; }
  finally { busy.value = null; }
}

/** The main clip with sound that shares the most time with an item. */
function under(i: MediaItem | AudioItem): MediaItem | undefined {
  const lap = (m: MediaItem) => Math.min(m.start + m.dur, i.start + i.dur) - Math.max(m.start, i.start);
  return project.peek()!.main.filter((m) => m.id !== i.id && assetOf(m.asset)?.audio && lap(m) > 0.2).sort((a, b) => lap(b) - lap(a))[0];
}
/** Moves a sound recorded separately to where the same sound is heard in the video under it. */
export async function syncSel() {
  const i = selected.peek();
  if (i?.kind !== 'audio' && i?.kind !== 'media') return;
  const m = under(i);
  if (!m) return say('sync_none');
  const at = await working('syncing', 'sync_no', async () => {
    const [a, b] = await Promise.all([ensurePcm(m.asset), ensurePcm(i.asset)]);
    return { v: findOffset({ ch: a.ch[0], sr: a.sr, from: m.in, to: Math.min(a.len / a.sr, m.in + srcSpan(m)) }, { ch: b.ch[0], sr: b.sr, from: 0, to: b.len / b.sr }) };
  });
  if (!at) return;
  if (at.v === null) return say('sync_no');
  // the sound's own time that belongs to the clip's start; what would begin before the video is cut off
  const start = m.start - timeOf(i, at.v), late = clamp(-start, 0, i.dur - MIN_DUR);
  edit((p) => patch<AudioItem | MediaItem>(p, i.id, (x) => ({ ...(late > 0 ? offFront(x, late) : x), start: Math.max(0, start) })));
  say('synced', m.muted ? undefined : { label: t('sync_mute'), run: () => edit((p) => patch<MediaItem>(p, m.id, (x) => ({ ...x, muted: true }))) }, 6000);
}

/** A picture of a combined clip at its own time `at`. */
export async function stillOf(m: MediaItem, at: number): Promise<string> {
  const q = m.sub!, b = await exportFrame(q, at, Math.min(q.w, q.h), false, 'image/png', !q.main.length);
  return (await importFile(b, `${t('freeze')} ${at.toFixed(1)}s.png`)).id;
}

/* ------------------------------------------------------------------ tracking */

/** The frame around the thing to follow: middle counted from the picture's middle, and size, in fractions of it. */
export const target = signal<{ x: number; y: number; w: number; h: number } | null>(null);

type Placed = MediaItem | TextItem | StickerItem;
/** Where an item was left when the thing it followed got lost, and how far from that thing it was by then. */
let left: { x: number; y: number; dx: number; dy: number } | null = null;
/** Lets the chosen item move along with whatever is inside the frame, from the line to the item's end. */
export async function trackSel(resize: boolean) {
  const p = project.peek(), i = selected.peek(), box = target.peek(), from = now();
  if (!p || !box || !i || !('tf' in i || ('mask' in i && i.mask))) return;
  const to = i.start + i.dur, hide = new Set(p.layers.filter((l) => l.id === i.id || l.kind === 'text' || l.kind === 'sticker').map((l) => l.id));
  const r = await working('tracking', 'track_none', (job) => followOn(p, hide, box, from, to, job));
  if (!r) return;
  const steps = r.steps;
  if (steps.length < 4) return say('track_none');
  const m = 'tf' in i ? null : maskAt(i, from - i.start)!, base = 'tf' in i ? tfAt(i, from - i.start) : m!, s0 = steps[0], old = i.kf ?? {}, path: Partial<Record<KfProp, Keyframe[]>> = {};
  const put = (k: KfProp, f: (s: (typeof steps)[number]) => number) => { path[k] = [...(old[k] ?? []).filter((x) => x.t < from - i.start - 0.01), ...steps.map((s) => ({ t: s.t - i.start, v: f(s) }))]; };
  const grow = (k: number) => (resize ? k / s0.k : 1);
  // an item that still waits where the thing got lost keeps the distance it had: the frame was put on the thing again, which has gone on meanwhile
  const at = (q: { x: number; y: number }) => Math.hypot(base.x - q.x, base.y - q.y) < 1e-6, waits = !!left && !!old[m ? 'mx' : 'x']?.length && at(left) && !at(box);
  const { dx, dy } = waits ? left! : { dx: base.x - s0.x, dy: base.y - s0.y };
  put(m ? 'mx' : 'x', (s) => s.x + dx * grow(s.k)); put(m ? 'my' : 'y', (s) => s.y + dy * grow(s.k));
  if (resize && m) { put('mw', (s) => m.w * grow(s.k)); put('mh', (s) => m.h * grow(s.k)); } else if (resize) put('scale', (s) => (base as Transform).scale * grow(s.k));
  edit((q) => patch<Placed>(q, i.id, (x) => followPath(x, path, { x: 0.0025, y: 0.0025, mx: 0.0025, my: 0.0025, scale: 0.01 })));
  const pl = thePlayer(), last = steps[steps.length - 1], g = grow(last.k);
  left = r.lost ? { x: last.x + dx * g, y: last.y + dy * g, dx: dx * g, dy: dy * g } : null;
  if (r.lost) { say('track_lost', undefined, 5000); pl?.seek(last.t); target.value = { ...box, x: last.x, y: last.y }; return; }
  panel.value = null;
  say('track_done');
  if (pl) { pl.until = Math.min(to - 0.001, from + 4); void pl.play(from + 0.001); }
}

/** Opens a combined clip, to change what is inside it. */
export function openCombined() {
  const i = selected.peek();
  if (i?.kind !== 'media' || !i.sub) return;
  enter(i.sub, i.sub.collage ? 'split_screen' : 'in_combined', (h, inner) => setInner(h, i.id, inner), clamp(srcTime(i, clamp(now() - i.start, 0, i.dur)), 0, Math.max(0, duration(i.sub) - 0.01)));
}
/** Opens the cover as a small still picture of its own, for words and stickers. */
export async function openCover() {
  const p = project.peek();
  if (!p || !duration(p)) return;
  const c = p.cover, t0 = c?.t ?? now(), put = (h: Project, inner: Project): Project => (duration(inner) ? { ...h, cover: { t: t0, asset: c?.asset, sub: inner } } : { ...h, cover: undefined });
  if (c?.sub) return enter(c.sub, 'cover', put, duration(c.sub) / 2);
  let asset = c?.asset;
  if (!asset) {
    const still = await working('loading', 'save_failed', async () => importFile(await exportFrame({ ...p, cover: undefined }, t0, Math.min(1080, p.w, p.h), false, 'image/jpeg'), `${t('cover')}.jpg`));
    if (!still) return;
    asset = still.id;
  }
  enter(newProject({ name: t('cover'), w: p.w, h: p.h, fps: p.fps, main: [newMedia(asset, 3, { fit: 'fill' })] }), 'cover', put, 1.5);
}
