/** The person's own clip as the picture on which filters, effects and animations are shown. The drawing itself is played. */
import { beforeEach, expect, it, vi } from 'vitest';
import type { FrameIn, FrameProvider } from '@/engine/gl/compositor';
import { newMedia, newProject, type MediaItem, type Project } from '@/engine/model';

const play = vi.hoisted(() => ({ gone: false, /** What the preview has of each clip. */ has: {} as Record<string, Partial<FrameIn> | null> }));
vi.mock('@/engine/gl/compositor', () => ({ Compositor: class {
  g = { get gone() { return play.gone; } }; canvas = {};
  resize() {} dispose() {}
  /** Goes into combined clips as well. Not everything that is asked for is there: it is false then. */
  render(p: Project, t: number, from: FrameProvider): boolean { return p.main.every((m) => { const f = from(m, t, p) as FrameIn | null; return f?.sub ? this.render(f.sub.p, f.sub.t, from) : !!f?.src && f.exact !== false; }); }
} }));
vi.mock('@/ui/state', () => ({ now: () => 0.5, setCoverMaker() {}, thePlayer: () => ({ frames: { provider: (m: MediaItem) => play.has[m.id] } }) }));

beforeEach(() => { play.gone = false; play.has = {}; vi.stubGlobal('document', { addEventListener() {}, createElement: () => ({ width: 0, height: 0, getContext: () => ({ drawImage() {} }) }) }); });
const src = {} as TexImageSource;
it.each([
  ['a photo that is there', { src }, true], ['a photo that is still being decoded', null, false], ['the same, as the one from before is thrown away', { exact: false }, false],
  ['a video on its way to another moment', { src, exact: false }, true], ['a video of which nothing has come yet', { key: 'none', exact: false }, false], ['a scene', { scene: { id: 'sunset', t: 0, seed: 1 } }, true],
])('is painted once, and only when there is something of the clip: %s', async (_, has, good) => {
  const { snapOf } = await import('@/ui/thumbs'), m = newMedia('mine', 3), p = newProject({ main: [m] });
  play.has[m.id] = has as Partial<FrameIn> | null;
  expect(snapOf(p, m).replace(/\d+/, '')).toBe(good ? 'snap:' : 'mine');
});
it('of a combined clip is painted also when a photo in it is still being decoded, but nothing is without the graphics chip', async () => {
  const { snapOf } = await import('@/ui/thumbs'), inner = newProject({ main: [newMedia('photo', 3)] }), m = { ...newMedia('sub:x', 3), sub: inner }, p = newProject({ main: [m] });
  play.has[m.id] = { sub: { p: inner, t: 0 } }; play.has[inner.main[0].id] = null;
  expect(snapOf(p, m)).toMatch(/^snap:/);
  play.gone = true; expect(snapOf(p, m)).toBe('sub:x');
});
