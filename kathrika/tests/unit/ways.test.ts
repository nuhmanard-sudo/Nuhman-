import { afterEach, describe, expect, test } from 'vitest';
import { sizeFor } from '../../src/engine/export/export';
import { asked, inMp4, levelOf, track, waysFor } from '../../src/engine/export/ways';

type Config = { codec: string; width: number; height: number; bitrate?: number; framerate?: number; bitrateMode?: string };
/** A phone whose encoders take only what `takes` says. */
const phone = (takes: (c: Config) => boolean) => { (globalThis as Record<string, unknown>).VideoEncoder = { isConfigSupported: async (config: Config) => ({ supported: takes(config), config }) }; };
afterEach(() => { delete (globalThis as Record<string, unknown>).VideoEncoder; });

describe('which encoder writes a film', () => {
  test('levels of H.264 grow with size, speed and bits', () => {
    expect(levelOf(1280, 720, 30, 4e6)).toBe('1f');
    expect(levelOf(1080, 1920, 30, 7e6)).toBe('28');
    expect(levelOf(1080, 1920, 60, 12e6)).toBe('2a');
    expect(levelOf(2160, 3840, 30, 29e6)).toBe('33');
    expect(levelOf(2160, 3840, 60, 47e6)).toBe('34');
  });

  test('a phone that only knows the Baseline profile still gets an MP4, in 4K too', async () => {
    phone((c) => /^avc1\.42/.test(c.codec) || c.codec.startsWith('vp'));
    for (const [w, h] of [[1080, 1921], [2160, 3841]]) { const [way] = await waysFor(w, h - 1, 30, 9_000_001); expect(way.codec).toBe('avc'); expect(way.more.fullCodecString).toMatch(/^avc1\.42e0/); expect(inMp4(way)).toBe(true); }
  });

  test('one that can only keep the bits constant is asked for that', async () => {
    phone((c) => c.codec.startsWith('avc1') && c.bitrateMode === 'constant');
    const [way] = await waysFor(1080, 1920, 30, 9_000_002);
    expect(asked(way, 9_000_002, 30).bitrateMode).toBe('constant');
  });

  test('one that is too slow for 60 pictures a second live is not told, and gets the bits for each picture that it should', async () => {
    phone((c) => c.codec.startsWith('avc1') && (c.framerate ?? 0) <= 30);
    const [way] = await waysFor(1080, 1920, 60, 12_000_000);
    expect(way.codec).toBe('avc');
    expect(track(way, 60)).toEqual({});
    expect(asked(way, 12_000_000, 60).bitrate).toBe(6_000_000);
    expect(track((await waysFor(1080, 1920, 30, 12_000_000))[0], 30)).toEqual({ frameRate: 30 });
  });

  test('HEVC, then WebM, where a size is too large for H.264', async () => {
    phone((c) => (c.codec.startsWith('avc1') ? c.width * c.height <= 1920 * 1088 : true));
    expect((await waysFor(1080, 1920, 30, 8_000_003)).map((x) => x.codec)[0]).toBe('avc');
    expect((await waysFor(2160, 3840, 30, 28_000_003)).map((x) => x.codec)[0]).toBe('hevc');
    phone((c) => (c.codec.startsWith('avc1') ? c.width * c.height <= 1920 * 1088 : c.codec.startsWith('vp')));
    const list = await waysFor(2160, 3840, 30, 28_000_004);
    expect(list[0].codec).toBe('vp9');
    expect(inMp4(list[0])).toBe(false);
  });

  test('without any encoder there is no way, and it is recorded while it plays', async () => { expect(await waysFor(1080, 1920, 30, 8e6)).toEqual([]); });

  test('4K of a very wide film stays within what encoders take', () => {
    expect(sizeFor({ w: 1080, h: 1920 }, 2160)).toEqual([2160, 3840]);
    expect(sizeFor({ w: 1920, h: 1080 }, 1440)).toEqual([2560, 1440]);
    const [w, h] = sizeFor({ w: 2350, h: 1000 }, 2160);
    expect(w).toBe(4096);
    expect(Math.abs(w / h - 2.35)).toBeLessThan(0.01);
  });
});
