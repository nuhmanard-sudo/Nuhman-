/** The small pictures of the timeline: they are made for one clip after the other, and kept on the phone. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Asset } from '@/engine/media/assets';
import { storage } from './storage';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** The decoder needs 25 ms for a picture, and a file 40 ms until it is open. */
vi.mock('mediabunny', async (real) => ({ ...(await real<object>()), Input: class { getPrimaryVideoTrack = async () => { await wait(40); return { canDecode: async () => true, getFirstTimestamp: async () => 0, getDecoderConfig: async () => null }; }; } }));
vi.mock('@/engine/media/hdr', async (real) => ({ ...(await real<object>()), hdrOf: async () => undefined }));
vi.mock('@/engine/media/pictures', async (real) => ({ ...(await real<object>()), canvasesIn: () => ({ at: async function* (l: number[]) { for (const timestamp of l) { await wait(25); yield { canvas: {}, timestamp, duration: 1 }; } } }) }));

beforeEach(() => {
  vi.resetModules(); vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('document', { addEventListener() {}, createElement: () => ({ width: 0, height: 0, getContext: () => ({ drawImage() {} }), toBlob: (f: (b: Blob) => void) => void setTimeout(() => f(new Blob(['a sheet'])), 5) }) });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

const clip = (id: string): Asset => ({ id, kind: 'video', name: id, mime: 'video/mp4', size: 5, w: 1920, h: 1080, dur: 3, created: 5, hdr: 'no' });
/** So many new clips of three seconds are put into the timeline. Their pictures, four for each, are there after so many ms. */
async function put(ids: string[], then?: (t: number, S: typeof import('@/engine/stop')) => void) {
  const store = storage({ kept: new Map() }), A = await import('@/engine/media/assets'), S = await import('@/engine/stop');
  for (const id of ids) await A.putAsset(clip(id), new Blob([id]));
  for (const id of ids) A.stripOf(id);
  let ready = 0;
  for (let t = 0; t < 9000; t += 5) { then?.(t, S); await vi.advanceTimersByTimeAsync(5); ready ||= ids.every((id) => [...A.stripOf(id)!.frames].every(Boolean)) ? t : 0; }
  return { ready, kept: Object.keys(store.of('kv')).filter((k) => k.startsWith('strip:')).map((k) => k.slice(6)) };
}

it('no clip waits until those before it are stored', async () => {
  const l = Array.from({ length: 10 }, (_, i) => `clip ${i}`), { ready, kept } = await put(l);
  expect(ready).toBeLessThan(10 * (40 + 4 * 25 + 40)); expect(kept).toEqual(l);
});
it('what was made while the graphics chip was taken away is not kept, also when the app hears of it only after the last picture', async () => {
  const { kept } = await put(['a', 'b', 'c'], (t, S) => { if (t === 200) S.wentDark(); }); // the first one has been finished for 50 ms, the second is at work
  expect(kept).toEqual(['c']);
});
