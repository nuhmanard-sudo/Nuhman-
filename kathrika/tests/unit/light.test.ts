/** Small copies of heavy videos: how long the phone may work on one. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Asset } from '@/engine/media/assets';
import type { Wish } from '@/engine/media/remake';
import { storage } from './storage';

/** What making a copy is like: up to which share of the clip each try gets, and how long the phone needs for a second of film. */
const play = vi.hoisted(() => ({ tries: [] as number[], pace: 0, ended: [] as string[] }));
vi.mock('@/engine/media/remake', () => ({
  remake: async (_: Blob, x: Wish, on: (share: number) => void) => {
    for (const upto of play.tries) for (let t = 0; t < 60 * upto; t += 0.5) { await new Promise((r) => setTimeout(r, play.pace * 500)); await x.rest!().catch((e: Error) => { play.ended.push(`${e.message} at ${Math.round(t)} s`); throw e; }); on(t / 60); }
    return new Blob(['a small copy']);
  },
}));
beforeEach(() => { vi.resetModules(); vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] }); vi.stubGlobal('window', globalThis); play.ended = []; });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

/** A clip of a minute in 4K is in the project. Whether there is a small copy of it in the end. */
async function made(tries: number[], pace: number) {
  Object.assign(play, { tries, pace });
  const store = storage({ kept: new Map() }), A = await import('@/engine/media/assets'), L = await import('@/engine/media/light'), M = await import('@/engine/model'), warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const clip: Asset = { id: 'clip', kind: 'video', name: 'clip', mime: 'video/mp4', size: 5, w: 3840, h: 2160, dur: 60, created: 5, hdr: 'no' };
  await A.putAsset(clip, new Blob(['clip']));
  L.lighten(M.newProject({ main: [{ ...M.newMedia('clip', 60), start: 0 }] }));
  await vi.advanceTimersByTimeAsync(900000); warn.mockRestore();
  return 'light:clip' in store.of('blobs');
}

it('one that has to begin once more gets the time for it', async () => {
  expect([await made([0.5, 1], 0.6), play.ended]).toEqual([true, []]); // 18 seconds until the graphics chip is taken away, and then 36 more
});
it('and one that takes much longer than the clip is given up', async () => {
  expect(await made([1], 5)).toBe(false); expect(play.ended).toHaveLength(1);
  expect(await made([0.1, 1], 5)).toBe(false);
});
