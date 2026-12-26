/** Which pictures of a playing video the preview gets, and when two of them may fade into each other. */
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { assets, type Asset } from '../../src/engine/media/assets';
import { LiveFrames } from '../../src/engine/media/live';
import { newMedia, newProject } from '../../src/engine/model';

vi.mock('../../src/engine/media/light', () => ({ playUrl: () => Promise.resolve({ url: 'blob:film', light: false }) }));

/** A video element whose pictures come when the test says so. */
class Film {
  readyState = 4; paused = true; ended = false; playbackRate = 1; videoWidth = 640; videoHeight = 360; duration = 60; currentTime = 0; src = ''; style = {};
  private heard: Record<string, () => void> = {};
  /** Whoever waits for the next picture. Each is told once. */
  private next = new Map<number, (now: number, meta: { mediaTime: number }) => void>(); private asked = 0;
  requestVideoFrameCallback(f: (now: number, meta: { mediaTime: number }) => void) { this.wished = performance.now(); this.next.set(++this.asked, f); return this.asked; }
  /** Chrome's rule for a video that nobody sees: when nobody has asked for a picture within the last second, it begins with four a second. This says how the last start was. */
  lively = false; private wished = -1e9;
  cancelVideoFrameCallback(n: number) { this.next.delete(n); }
  addEventListener(k: string, f: () => void) { this.heard[k] = f; }
  play() { this.paused = false; this.lively = performance.now() - this.wished < 1000; return Promise.resolve(); } pause() { this.paused = true; }
  load() {} setAttribute() {} removeAttribute() {} remove() {} append() {}
  arrive() { this.heard.seeked(); }
  /** The phone has ended the process that plays, and loads the video once more by itself. */
  empty() { this.readyState = 0; this.currentTime = 0; for (const k of ['emptied', 'loadstart']) this.heard[k]?.(); }
  loaded() { this.readyState = 4; this.heard.loadeddata(); }
  /** And has forgotten who waits for its pictures. */
  forget() { this.next.clear(); }
  picture(t: number) { this.currentTime = t; const l = [...this.next.values()]; this.next.clear(); for (const f of l) f(0, { mediaTime: t }); }
}
let film: Film;
beforeEach(() => {
  vi.stubGlobal('document', { createElement: (tag: string) => { const e = new Film(); if (tag === 'video') film = e; return e; }, body: { append() {} } });
  assets.value = new Map([['v', { id: 'v', kind: 'video', name: 'v', mime: '', size: 1, w: 640, h: 360, dur: 60, fps: 30, created: 0 } satisfies Asset]]);
});
afterEach(() => vi.unstubAllGlobals());

test('a video that the phone loads anew in the middle of a jump shows the right picture afterwards', async () => {
  const clip = newMedia('v', 20, { id: 'a' }), p = newProject({ main: [clip] }), live = new LiveFrames(() => {}), see = (t: number) => { live.sync(p, t, false); return live.provider(clip, t, p); };
  see(4); await Promise.resolve(); await Promise.resolve();
  see(4); film.arrive();
  expect(see(4)?.exact).toBe(true);
  see(9); film.empty(); // nothing more comes from that jump
  expect(see(9)?.exact).toBe(false);
  film.loaded();
  expect(film.currentTime).toBeCloseTo(9, 2);
  film.arrive();
  expect(see(9)).toMatchObject({ src: film, exact: true });
  live.dispose();
});

test('a video that the phone loads anew while nothing moves is drawn anew, and its pictures count again when it plays', async () => {
  const clip = newMedia('v', 20, { id: 'a' }), p = newProject({ main: [clip] }), live = new LiveFrames(() => {}), see = (t: number, on = false) => { live.sync(p, t, on); return live.provider(clip, t, p); };
  see(4); await Promise.resolve(); await Promise.resolve();
  see(4); film.arrive();
  const { ver } = see(4)!;
  film.empty(); film.forget(); film.currentTime = 4; film.loaded(); // back at its place by itself, so that no jump is needed
  expect(see(4)).toMatchObject({ src: film, exact: true });
  expect(see(4)!.ver).not.toBe(ver);
  see(4, true);
  const seen = [1, 2, 3].map((i) => { film.picture(4 + i / 30); return see(4 + i / 30, true)!.ver; });
  expect(new Set(seen).size).toBe(3);
  // and only once each
  const n = (v: unknown) => Number(String(v).split(':').at(-1));
  expect(n(seen[2]) - n(seen[1])).toBe(1);
  live.dispose();
});

test('a video begins to move at once, however long it has stood: it is asked for its next picture with every start', async () => {
  vi.useFakeTimers({ now: 0, toFake: ['performance', 'setTimeout', 'clearTimeout'] });
  try {
    const clip = newMedia('v', 20, { id: 'a' }), p = newProject({ main: [clip] }), live = new LiveFrames(() => {}), see = (t: number, on = false) => { live.sync(p, t, on); return live.provider(clip, t, p); };
    see(4); await Promise.resolve(); await Promise.resolve();
    see(4); film.arrive();
    const starts = [100, 3000, 60000].map((ms) => { vi.advanceTimersByTime(ms); see(4, true); const { lively } = film; film.picture(film.currentTime + 0.03); see(4); return lively; });
    expect(starts).toEqual([true, true, true]);
    live.dispose();
  } finally { vi.useRealTimers(); }
});

test('in smooth slow motion a picture fades into the next one, but never out of one from another place', async () => {
  const clip = newMedia('v', 200, { id: 'a', speed: 0.2, smooth: true }), p = newProject({ main: [clip] }), live = new LiveFrames(() => {});
  const see = (t: number) => { live.sync(p, t / 0.2, true); return live.provider(clip, t, p)?.mix; };
  see(4); await Promise.resolve(); await Promise.resolve();
  film.arrive(); film.picture(4); see(4.01);
  film.picture(4 + 1 / 30);
  expect(see(4 + 1.5 / 30)).toBeCloseTo(0.5, 1);
  // to another place while it plays
  see(20);
  film.arrive();
  expect(see(20)).toBeUndefined();
  film.picture(20);
  expect(see(20.01)).toBeUndefined();
  film.picture(20 + 1 / 30);
  expect(see(20 + 1.5 / 30)).toBeCloseTo(0.5, 1);
  live.dispose();
});
