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
  private next: (now: number, meta: { mediaTime: number }) => void = () => {};
  requestVideoFrameCallback(f: Film['next']) { this.next = f; return 1; }
  addEventListener(k: string, f: () => void) { this.heard[k] = f; }
  play() { this.paused = false; return Promise.resolve(); } pause() { this.paused = true; }
  load() {} setAttribute() {} removeAttribute() {} remove() {} append() {}
  arrive() { this.heard.seeked(); }
  picture(t: number) { this.currentTime = t; this.next(0, { mediaTime: t }); }
}
let film: Film;
beforeEach(() => {
  vi.stubGlobal('document', { createElement: (tag: string) => { const e = new Film(); if (tag === 'video') film = e; return e; }, body: { append() {} } });
  assets.value = new Map([['v', { id: 'v', kind: 'video', name: 'v', mime: '', size: 1, w: 640, h: 360, dur: 60, fps: 30, created: 0 } satisfies Asset]]);
});
afterEach(() => vi.unstubAllGlobals());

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
