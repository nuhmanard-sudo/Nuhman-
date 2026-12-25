import { afterEach, describe, expect, test, vi } from 'vitest';
import { bitrateFor, easier, estimate, gifDelay, sizeFor } from '../../src/engine/export/export';
import { newMedia, newProject } from '../../src/engine/model';
import { asked, bestWay, inMp4, levelOf, named, onChip, track, waysFor, type Way } from '../../src/engine/export/ways';

type Config = { codec: string; width: number; height: number; bitrate?: number; framerate?: number; bitrateMode?: string; hardwareAcceleration?: string };
/** A phone whose encoders take only what `takes` says. */
const phone = (takes: (c: Config) => boolean) => { (globalThis as Record<string, unknown>).VideoEncoder = { isConfigSupported: async (config: Config) => ({ supported: takes(config), config }) }; };
/** All the ways, as somebody gets them who wants one after the other. */
const waysOn = async (...about: Parameters<typeof waysFor>) => { const out: Way[] = []; for await (const l of waysFor(...about)) out.push(...l); return out; };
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
    for (const [w, h] of [[1080, 1921], [2160, 3841]]) { const [way] = await waysOn(w, h - 1, 30, 9_000_001); expect(way.codec).toBe('avc'); expect(way.more.fullCodecString).toMatch(/^avc1\.42e0/); expect(inMp4(way)).toBe(true); }
  });

  test('one that can only keep the bits constant is asked for that', async () => {
    phone((c) => c.codec.startsWith('avc1') && c.bitrateMode === 'constant');
    const [way] = await waysOn(1080, 1920, 30, 9_000_002);
    expect(asked(way, 9_000_002, 30).bitrateMode).toBe('constant');
  });

  test('one that is too slow for 60 pictures a second live is not told, and gets the bits for each picture that it should', async () => {
    phone((c) => c.codec.startsWith('avc1') && (c.framerate ?? 0) <= 30);
    const [way] = await waysOn(1080, 1920, 60, 12_000_000);
    expect(way.codec).toBe('avc');
    expect(track(way, 60)).toEqual({});
    expect(asked(way, 12_000_000, 60).bitrate).toBe(6_000_000);
    expect(track((await waysOn(1080, 1920, 30, 12_000_000))[0], 30)).toEqual({ frameRate: 30 });
  });

  test('HEVC, then WebM, where a size is too large for H.264', async () => {
    phone((c) => (c.codec.startsWith('avc1') ? c.width * c.height <= 1920 * 1088 : true));
    expect((await waysOn(1080, 1920, 30, 8_000_003)).map((x) => x.codec)[0]).toBe('avc');
    expect((await waysOn(2160, 3840, 30, 28_000_003)).map((x) => x.codec)[0]).toBe('hevc');
    phone((c) => (c.codec.startsWith('avc1') ? c.width * c.height <= 1920 * 1088 : c.codec.startsWith('vp')));
    const list = await waysOn(2160, 3840, 30, 28_000_004);
    expect(list[0].codec).toBe('vp9');
    expect(inMp4(list[0])).toBe(false);
  });

  test('without any encoder there is no way, and it is recorded while it plays', async () => { expect(await waysOn(1080, 1920, 30, 8e6)).toEqual([]); });

  /** A phone whose encoder chip takes pictures as `chip` says. Its encoder program takes them all. */
  const withChip = (chip: (c: Config) => boolean, kinds = /^avc1|^hev1|^hvc1|^vp/) => phone((c) => kinds.test(c.codec) && (c.hardwareAcceleration !== 'prefer-hardware' || chip(c)));

  test('a chip that takes upright pictures only on their side is given them so, before the program is asked', async () => {
    withChip((c) => c.height <= 1088);
    const list = await waysOn(1080, 1920, 30, 7_000_011, false, 'chip'), [first] = list, up = list.find((x) => !x.side)!;
    expect(first).toMatchObject({ codec: 'avc', side: true, chip: true });
    expect(track(first, 30)).toEqual({ frameRate: 30, rotation: 90 });
    expect(asked(first, 7_000_011, 30).hardwareAcceleration).toBe('prefer-hardware');
    expect(named(first)).toMatch(/^avc.*, on its side for the chip$/);
    expect(inMp4(first)).toBe(true);
    // on their side the chip is asked in two wordings that differ: without a name of its own a wording asks for the High profile, as the first name does
    expect(list.filter((x) => x.side && x.codec === 'avc').map((x) => x.more.fullCodecString?.slice(0, 9) ?? 'avc1.6400')).toEqual(['avc1.6400', 'avc1.4d00']);
    // the upright ways follow, asked as ever: when the chip fails after all, the film is made as before, by the program
    expect(list.indexOf(up)).toBe(2);
    expect(up.soft).toBe(true);
    expect({ ...up, soft: undefined }).toEqual({ ...(await waysOn(1080, 1920, 30, 7_000_011))[0], soft: undefined });
    expect(asked(up, 7_000_011, 30)).not.toHaveProperty('hardwareAcceleration');
    expect(track(up, 30)).toEqual({ frameRate: 30 });
    expect(named(up)).not.toMatch(/side/);
    expect(await onChip(up, 1080, 1920, 30, 7_000_011)).toBe(false);
    expect(await onChip(up, 1920, 1080, 30, 7_000_011)).toBe(true);
    // whoever cannot write such films is given none: the other tools take the first way as it is
    expect((await waysOn(1080, 1920, 30, 7_000_011)).some((x) => x.side)).toBe(false);
  });

  test('where the chip takes upright pictures, or none of that size at all, nothing lies on its side', async () => {
    withChip(() => true);
    expect((await waysOn(1080, 1920, 30, 7_000_012, false, 'chip')).some((x) => x.side)).toBe(false);
    withChip(() => false);
    expect((await waysOn(1080, 1920, 30, 7_000_013, false, 'chip')).some((x) => x.side)).toBe(false);
    // a square film is the same on its side, also for whoever asks for it by hand
    withChip((c) => c.height <= 1088);
    expect((await waysOn(1440, 1440, 30, 7_000_014, false, 'chip')).some((x) => x.side)).toBe(false);
    expect((await waysOn(1440, 1440, 30, 7_000_014, false, 'always')).some((x) => x.side)).toBe(false);
    expect((await waysOn(1440, 1442, 30, 7_000_014, false, 'always'))[0].side).toBe(true);
    // and a film that the chip takes as it lies is left alone
    expect((await waysOn(1920, 1080, 30, 7_000_015, false, 'chip')).some((x) => x.side)).toBe(false);
  });

  test('a wording that the chip takes goes before one that only the program takes', async () => {
    // the chip keeps the bits constant and knows the Main profile; the program takes whatever it is asked
    withChip((c) => c.bitrateMode === 'constant' && /^avc1\.4d/.test(c.codec));
    const list = await waysOn(1080, 1920, 30, 7_000_021, false, 'chip'), [first] = list;
    expect(first.more).toMatchObject({ bitrateMode: 'constant' });
    expect(first.more.fullCodecString).toMatch(/^avc1\.4d/);
    expect(await onChip(first, 1080, 1920, 30, 7_000_021)).toBe(true);
    // it is asked as ever, so the browser may still fall back by itself, and nothing lies on its side: the chip takes the film upright
    expect(asked(first, 7_000_021, 30)).not.toHaveProperty('hardwareAcceleration');
    expect(list.some((x) => x.side)).toBe(false);
    // the program's wording stays in the list, for when the chip gives up, and is known as the program's: its silence is not the chip's
    expect(list.filter((x) => x.codec === 'avc').some((x) => !x.more.bitrateMode && x.soft)).toBe(true);
    expect(first.soft).toBeUndefined();
    // also where the chip takes more wordings than a list holds: the one that made this phone's films until now is still there, as the last of its kind
    withChip((c) => c.bitrateMode === 'constant');
    const many = (await waysOn(1080, 1920, 30, 7_000_022, false, 'chip')).filter((x) => x.codec === 'avc'), [before] = await waysOn(1080, 1920, 30, 7_000_022);
    expect(many.map((x) => x.more.bitrateMode)).toEqual(['constant', 'constant', undefined]);
    expect(many[2]).toEqual({ ...before, soft: true });
    // The tools that take the first way and have nothing behind it get the order as it always was: a chip that says yes and then fails would leave
    // them with nothing, where the program did the work until now
    const [plain] = await waysOn(1080, 1920, 30, 7_000_021);
    expect(plain.more).toEqual({});
    expect(plain.soft).toBeUndefined();
  });

  test('a tall film that nobody takes as it is, but the chip takes on its side, is written so', async () => {
    // the chip takes pictures that lie, up to 3840 x 2160; the program stops at 1080p; nothing else is there
    phone((c) => /^avc1/.test(c.codec) && (c.hardwareAcceleration === 'prefer-hardware' ? c.width > c.height && c.width <= 3840 && c.height <= 2160 : c.width * c.height <= 1920 * 1088));
    expect(await waysOn(2160, 3840, 30, 28_000_031)).toEqual([]);
    const [first, ...rest] = await waysOn(2160, 3840, 30, 28_000_031, false, 'chip');
    expect(first).toMatchObject({ codec: 'avc', side: true, chip: true });
    expect(rest.every((x) => x.side)).toBe(true);
    // and at a size that the program takes too, the chip is asked on its side first and the program stays behind it
    const small = await waysOn(1080, 1920, 30, 7_000_032, false, 'chip');
    expect(small[0]).toMatchObject({ side: true, chip: true });
    expect(small.some((x) => !x.side && x.soft)).toBe(true);
  });

  test('only a film in MP4 can say that its pictures are turned', async () => {
    withChip((c) => c.height <= 1088, /^vp/);
    const list = await waysOn(1080, 1920, 30, 7_000_016, false, 'chip');
    expect(list.length).toBeGreaterThan(0);
    expect(list.some((x) => x.side)).toBe(false);
  });

  test('each kind of film is asked for itself, and one can be tried on its side where no chip asks for it', async () => {
    // the chip for H.264 takes everything, the one for HEVC only what lies on its side
    withChip((c) => c.codec.startsWith('avc1') || c.height <= 1088);
    const list = await waysOn(1080, 1920, 30, 7_000_017, true, 'chip');
    expect(list[0]).toMatchObject({ codec: 'hevc', side: true, chip: true });
    expect(list.filter((x) => x.codec === 'avc').some((x) => x.side)).toBe(false);
    const tried = await waysOn(1080, 1920, 30, 7_000_018, false, 'always');
    expect(tried[0]).toMatchObject({ codec: 'avc', side: true });
    expect(tried[0].chip).toBeUndefined();
    expect(asked(tried[0], 7_000_018, 30)).not.toHaveProperty('hardwareAcceleration');
    expect(named(tried[0])).toMatch(/, on its side$/);
  });

  /** A phone that writes down what it is asked, and how many questions wait for an answer at the same time. */
  const listening = (takes: (c: Config) => boolean) => {
    const heard: Config[] = [], n = { now: 0, most: 0 };
    (globalThis as Record<string, unknown>).VideoEncoder = { isConfigSupported: async (config: Config) => { heard.push(config); n.most = Math.max(n.most, ++n.now); await new Promise((r) => { setTimeout(r); }); n.now--; return { supported: takes(config), config }; } };
    return { heard, n };
  };

  test('one question at a time, and no kind of film is asked about that nobody needs', async () => {
    // a browser makes a whole encoder for each question: asked all at once they took more than two gigabytes, and the phone closed the app
    const usual = listening((c) => c.codec.startsWith('avc1') || c.codec.startsWith('vp'));
    const [film, page] = await Promise.all([bestWay(2160, 3840, 30, 28_000_041, false, 'chip'), bestWay(1080, 1920, 30, 7_000_041, false, 'chip')]);
    expect([film, page].map((x) => x?.codec)).toEqual(['avc', 'avc']);
    expect(usual.n.most).toBe(1);
    expect(usual.heard.every((c) => c.codec.startsWith('avc1'))).toBe(true);
    // the chip and the program three times each, for the three ways of a kind
    expect(usual.heard.length).toBeLessThanOrEqual(12);
  });

  test('the program for WebM is asked with a small picture, its chip with the real one', async () => {
    const old = listening((c) => c.codec.startsWith('vp') && c.hardwareAcceleration !== 'prefer-hardware');
    const list = await waysOn(2160, 3840, 30, 28_000_042, false, 'chip');
    expect(list.map((x) => x.codec)).toEqual(['vp9', 'vp9', 'vp9', 'vp8', 'vp8', 'vp8']);
    expect(list.every((x) => x.soft)).toBe(true);
    const web = old.heard.filter((c) => c.codec.startsWith('vp')), sizes = (chip: boolean) => [...new Set(web.filter((c) => (c.hardwareAcceleration === 'prefer-hardware') === chip).map((c) => `${c.width} x ${c.height}`))];
    expect(sizes(false)).toEqual(['360 x 640']);
    expect(sizes(true)).toEqual(['2160 x 3840']);
    // the other kinds are asked with the size of the film: a phone may take one size and not the other
    expect(old.heard.filter((c) => !web.includes(c)).every((c) => Math.max(c.width, c.height) === 3840)).toBe(true);
  });

  test('a phone that never answers is given up on after a while, and one that is slow is not', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    /** Time passes, and the page gets on with its tasks in between. */
    const pass = async (secs: number) => { for (let i = 0; i < secs * 4; i++) { await vi.advanceTimersByTimeAsync(250); await new Promise((r) => { setImmediate(r); }); } };
    try {
      let asked = 0, list: Way[] | null = null, best: Way | null = null;
      (globalThis as Record<string, unknown>).VideoEncoder = { isConfigSupported: () => { asked++; return new Promise(() => {}); } };
      void waysOn(1080, 1920, 30, 7_000_043, false, 'chip').then((l) => { list = l; });
      await pass(80);
      expect(list).toEqual([]);
      expect(asked).toBeLessThanOrEqual(4 * 6); // for each of the four kinds three times the chip and three times the program
      (globalThis as Record<string, unknown>).VideoEncoder = { isConfigSupported: async (config: Config) => { await new Promise((r) => { setTimeout(r, 900); }); return { supported: /^avc1\.42/.test(config.codec), config }; } };
      void bestWay(1080, 1920, 30, 7_000_044).then((x) => { best = x; });
      await pass(20);
      expect(best).toMatchObject({ codec: 'avc', more: { fullCodecString: 'avc1.42e028' } });
    } finally { vi.useRealTimers(); }
  });

  test('4K of a very wide film stays within what encoders take', () => {
    expect(sizeFor({ w: 1080, h: 1920 }, 2160)).toEqual([2160, 3840]);
    expect(sizeFor({ w: 1920, h: 1080 }, 1440)).toEqual([2560, 1440]);
    const [w, h] = sizeFor({ w: 2350, h: 1000 }, 2160);
    expect(w).toBe(4096);
    expect(Math.abs(w / h - 2.35)).toBeLessThan(0.01);
  });
});

describe('what is told and offered about a film', () => {
  const p = newProject({ w: 1080, h: 1920, main: [newMedia('color:#000000', 10)] }), o = { kind: 'video' as const, short: 1080, fps: 30, quality: 'normal' as const };

  test('HEVC is expected to be smaller, an own bitrate as large as it was chosen', () => {
    const full = bitrateFor(1080, 1920, 30, 'normal'), sound = 192000;
    expect(estimate(p, o)).toBeCloseTo((10 * (full + sound)) / 8, 0);
    expect(estimate(p, { ...o, hevc: true })).toBeCloseTo((10 * (full * 0.6 + sound)) / 8, 0);
    expect(estimate(p, { ...o, hevc: true, mbps: 20 })).toBe(estimate(p, { ...o, mbps: 20 }));
  });

  test('a phone that cannot finish a film is offered one easier film after the other', () => {
    const steps: string[] = [];
    for (let s: { short: number; fps: number } | null = { short: 2160, fps: 60 }; s; s = easier(s.short, s.fps)) steps.push(`${s.short}/${s.fps}`);
    expect(steps).toEqual(['2160/60', '1080/60', '1080/30', '720/30', '480/30']);
  });

  test('the pictures of a GIF last as long as the film, whatever their number', () => {
    for (const fps of [10, 12, 15, 20, 24, 25, 30]) {
      const all = Array.from({ length: fps * 6 }, (_, i) => gifDelay(i, fps));
      expect(all.reduce((a, b) => a + b, 0)).toBe(600);
      expect(Math.max(...all) - Math.min(...all)).toBeLessThan(2);
    }
  });
});
