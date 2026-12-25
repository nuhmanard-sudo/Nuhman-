/** Clips that are watched once, for camera shake, for light that changes and for people in them. What is found is kept for good, also when the phone takes the graphics chip away on the way. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { MediaItem } from '@/engine/model';
import type { Track } from '@/engine/media/motion';

/** A film with 30 pictures a second, of which each needs 12 ms. How light they are goes up slowly; some may be black. From `goneAt` on, in ms, everything that has been painted on until then is empty and takes nothing more; the app hears of it 20 ms later. */
const play = vi.hoisted(() => ({ kept: new Map<string, unknown>(), now: 0, goneAt: Infinity, black: [9, 9], /** No decoder can read the film: only a player can. */ player: false, given: 0, long: 2 }));
interface Sheet { width: number; height: number; light: number | null; born: number; getContext(): { drawImage(from: Pick<Sheet, 'light' | 'born'>): void } }
const paper = vi.hoisted(() => (): Sheet => {
  const c = { width: 0, height: 0, light: null as number | null, born: play.now, getContext: () => ({
    drawImage(from: Pick<Sheet, 'light' | 'born'>) { if (!gone(c)) c.light = gone(from) ? null : from.light; },
    getImageData: (_x: number, _y: number, w: number, h: number) => { const v = gone(c) ? null : c.light, data = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < data.length; i++) data[i] = i % 4 < 3 ? v ?? 0 : v === null ? 0 : 255; return { data, width: w, height: h }; },
  }) }, gone = (x: Pick<Sheet, 'born'>) => x.born < play.goneAt && play.now >= play.goneAt;
  return c;
});
const wait = vi.hoisted(() => (ms: number) => new Promise((r) => setTimeout(r, ms)));
const lightAt = vi.hoisted(() => (t: number) => (t >= play.black[0] && t < play.black[1] ? 0 : 100 + Math.round(t * 30)));
vi.mock('@/lib/db', () => ({ db: { get: async (_: string, k: string) => play.kept.get(k), spare: async (_: string, k: string, v: unknown) => void play.kept.set(k, v) } }));
vi.mock('@/engine/media/assets', () => ({
  assetOf: (id: string) => ({ id, kind: 'video', w: 1920, h: 1080, dur: play.long, fps: 30 }), blobOf: async () => new Blob([]), openInput: (b: Blob) => b,
  videoIn: async () => (play.player ? null : { canDecode: async () => true, getFirstTimestamp: async () => 0 }),
  videoElement: async () => ({ duration: play.long, light: 0, born: Infinity, removeAttribute() {}, load() {} }),
  seekTo: async (el: Sheet, t: number) => { await wait(12); play.given++; el.light = lightAt(t); },
}));
vi.mock('@/engine/media/pictures', () => ({ canvasesIn: (_v: unknown, _w: number, _h: number, pool = 0) => { // as the decoder's own: `pool` canvases are used over and over
  const ring: Sheet[] = []; let n = 0;
  return { range: async function* (from: number, to: number) {
    for (let k = Math.floor(from * 30 + 1e-6); k / 30 < to - 1e-6; k++) { await wait(12); play.given++; const c = pool ? (ring[n++ % pool] ??= paper()) : paper(); c.getContext().drawImage({ light: lightAt(k / 30), born: Infinity }); yield { canvas: c, timestamp: k / 30, duration: 1 / 30 }; }
  } };
} }));

beforeEach(() => {
  vi.resetModules(); vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
  Object.assign(play, { now: 0, goneAt: Infinity, black: [9, 9], player: false, given: 0, long: 2 }); play.kept.clear();
  vi.stubGlobal('document', { hidden: false, addEventListener() {}, createElement: paper });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

/** Watches a whole film. Gives what is kept of it, and how long it took. */
async function watch(goneAt = Infinity) {
  const W = await import('@/engine/media/watch'), S = await import('@/engine/stop'), m = { kind: 'media', id: 'c', asset: 'film', in: 0, dur: play.long, speed: 1, flicker: true } as unknown as MediaItem;
  play.goneAt = goneAt;
  let done = 0;
  const job = W.watchClip(m, { on() {}, stop: new AbortController().signal }).then(() => { done = play.now; });
  for (; !done && play.now < 9000; play.now++) { if (play.now === goneAt + 20) S.wentDark(); await vi.advanceTimersByTimeAsync(1); }
  await job;
  return { took: done, all: (play.kept.get('watch:film') as Track[])[0] };
}
const times = Array.from({ length: 60 }, (_, k) => +(k / 30).toFixed(4)), rounded = (t: Track) => [...t.t].map((v) => +v.toFixed(4));

it.each([['a decoder', false], ['only a player', true]])('no empty picture counts when the graphics chip is taken away on the way: %s', async (_, player) => {
  play.player = player;
  const { all: right } = await watch();
  expect(rounded(right)).toEqual(times); expect(Math.min(...right.light)).toBeGreaterThan(90);
  for (const at of [3, 200, 207, 401, 700]) {
    vi.resetModules(); play.kept.clear(); play.now = 0;
    const { all } = await watch(at);
    expect(rounded(all), `gone after ${at} ms`).toEqual(times); expect([...all.light], `gone after ${at} ms`).toEqual([...right.light]);
  }
});
it('a film that is black for a while is watched as it is, and hardly any longer', async () => {
  const { took } = await watch();
  play.black = [0.5, 1.5]; play.kept.clear(); vi.resetModules(); play.now = 0; play.given = 0;
  const { all, took: dark } = await watch();
  expect(rounded(all)).toEqual(times); expect([...all.light].filter((v) => !v)).toHaveLength(30); expect(play.given).toBe(60); expect(dark).toBeLessThan(took + 150);
});
