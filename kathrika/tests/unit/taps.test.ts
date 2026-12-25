/** What somebody taps on in a film, from the tapped picture to the last one. The film, the networks and the storage are played here. */
import { deflateSync } from 'fflate';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Wish, Shot } from '@/engine/cut/find';
import type { MediaItem } from '@/engine/model';

/** A thing stands in its own part of the width, from `a` to `b`, and is away now and then. */
interface Thing { a: number; b: number; away?: [from: number, to: number] }
const W = 32, H = 18;
const film = vi.hoisted(() => ({ /** When each picture begins. */ times: [] as number[], dur: 0, /** It goes round, like a GIF. */ round: false, things: {} as Record<string, Thing>, kept: new Map<string, unknown>(), /** Pictures in which something was looked for. */ asked: 0 }));
/** A picture knows which one it is, and nothing else. */
const picture = (n: number, width: number, height: number) => { const data = new Uint8ClampedArray(width * height * 4).fill(90); data[0] = n & 255; data[1] = n >> 8; return { data, width, height } as ImageData; };
vi.stubGlobal('document', { baseURI: 'http://x/', addEventListener() {}, createElement: () => { let n = 0; return { getContext: () => ({ fillRect() {}, drawImage: (p: { n: number }) => { ({ n } = p); }, getImageData: (_x: number, _y: number, w: number, h: number) => picture(n, w, h) }) }; } });
vi.mock('@/lib/db', () => ({ db: { get: async (_: string, k: string) => film.kept.get(k), keys: async () => [...film.kept.keys()], del: async (_: string, k: string) => void film.kept.delete(k), spare: async (_: string, k: string, v: unknown) => void film.kept.set(k, v) } }));
vi.mock('@/engine/media/assets', () => ({
  assetOf: (id: string) => ({ id, kind: film.round ? 'image' : 'video', loop: film.round || undefined, w: 32, h: 18, dur: film.dur }), bitmapOf: () => null, ensureBitmap: async () => {},
  loopOf: () => (film.round ? { w: 32, h: 18, dur: film.dur, ends: [...film.times.slice(1), film.dur], pic: (n: number) => ({ n }) } : null),
}));
vi.mock('@/engine/media/watch', () => ({
  // the first picture is the one that is on at `from`, as a decoder gives it
  look: async (_: string, from: number, to: number, _side: number, begin: () => (d: ImageData, t: number) => void | Promise<void>, { stop }: { stop: AbortSignal }) => {
    const { Cancelled } = await import('@/engine/stop'), see = begin();
    for (let n = Math.max(0, film.times.findLastIndex((t) => t <= from)); film.times[n] < to; n++) { await see(picture(n, 32, 18), film.times[n]); if (stop.aborted) throw new Cancelled(); }
  },
}));
/** As the real one it finds what lies under a tap, and what the picture before had, as long as that can be seen. */
vi.mock('@/engine/cut/find', () => ({
  Finder: class {
    way = 'cpu';
    free() {}
    async find({ px, w, h }: Shot, { what, taps = [], like }: Wish) {
      const t = film.times[px[0] + px[1] * 256], mask = new Uint8Array(w * h);
      if (taps.length || like) film.asked++;
      for (const { a, b, away } of Object.values(film.things)) if (!(away && t >= away[0] && t < away[1]) && (taps.some(([x]) => x * w >= a && x * w < b) || like?.mask[(a + b) >> 1])) for (let y = 0; y < h; y++) mask.fill(255, y * w + a, y * w + b);
      return { mask, what, share: mask.filter((v) => v).length / mask.length };
    }
  },
}));

let C: typeof import('@/engine/cut/cut'), M: typeof import('@/engine/model');
/** The app starts anew: only what was stored is left. */
const start = async () => { vi.resetModules(); C = await import('@/engine/cut/cut'); M = await import('@/engine/model'); };
const play = (secs: number, each = 0.1) => { film.dur = secs; film.times = Array.from({ length: Math.round(secs / each) }, (_, i) => i * each); };
beforeEach(async () => { film.kept.clear(); film.asked = 0; film.round = false; film.things = { A: { a: 2, b: 12 }, B: { a: 14, b: 20 }, C: { a: 24, b: 30 } }; play(10); await start(); });

const never = new AbortController().signal, rest = (m: MediaItem, on: (done: number) => void = () => {}, stop = never) => C.cutClip(m, { on, stop });
const middle = (name: string) => (film.things[name].a + film.things[name].b) / 2 / W;
const clip = (at: [string, number][], more: Partial<MediaItem> = {}) => M.newMedia('x', film.dur, { cut: { what: 'tap', at: at.map(([n, t]) => [middle(n), 0.5, t]) }, ...more });
/** A tap on something, as the panel does it: the picture that is on comes first, the rest follows later. */
const tap = async (was: MediaItem | null, name: string, t: number, more: Partial<MediaItem> = {}) => {
  const i = was ?? clip([], more), m: MediaItem = { ...i, cut: { ...i.cut!, at: [...i.cut!.at!, [middle(name), 0.5, +t.toFixed(3)]] } };
  return { m, share: await C.cutHere(m, t, was, never) };
};
/** What is cut out at time `t`; `?` as long as nobody knows. */
const at = (m: MediaItem, t: number) => { const k = C.cutAt(m, t); return k ? Object.keys(film.things).filter((n) => k.v[Math.floor(middle(n) * W)] > 127).join('') || '.' : '?'; };
/** The same for every half second of the clip. */
const line = (m: MediaItem) => Array.from({ length: m.dur * 2 }, (_, i) => at(m, m.in + i / 2 + 0.25)).join(' ');
const times = (n: number, s: string) => Array(n).fill(s).join(' ');

describe('a thing that was tapped on', () => {
  it('stays cut out up to where it was lost, when it is tapped on again further on', async () => {
    film.things.A.away = [4.5, 6];
    const { m } = await tap(null, 'A', 1);
    await rest(m);
    expect(line(m)).toBe(`${times(9, 'A')} ${times(11, '.')}`);
    const { m: again } = await tap(m, 'A', 8);
    expect(at(again, 8)).toBe('A');
    film.asked = 0;
    await rest(again);
    expect(line(again)).toBe(`${times(9, 'A')} . . . ${times(8, 'A')}`);
    expect(film.asked, 'only what had been missing is worked out').toBeLessThan(60);
    // and on another phone, where nothing is known yet
    film.kept.clear(); await start(); await rest(again);
    expect(line(again)).toBe(`${times(9, 'A')} . . . ${times(8, 'A')}`);
  });
  it.each([[true, 'after the first was found everywhere'], [false, 'before that']])('stays when something else is tapped on at another moment, %s', async (done) => {
    let { m } = await tap(null, 'A', 1);
    if (done) await rest(m);
    ({ m } = await tap(m, 'B', 6));
    if (done) await rest(m);
    ({ m } = await tap(m, 'C', 3));
    expect(at(m, 3), 'at once').toContain('C');
    await rest(m);
    expect(line(m)).toBe(times(20, 'ABC'));
    expect(await C.lacksCut(m)).toBe(false);
  });
  it('is cut out everywhere, also when it is tapped on while the first thing is away', async () => {
    film.things.A.away = [4.5, 10];
    let { m } = await tap(null, 'A', 1);
    await rest(m);
    ({ m } = await tap(m, 'B', 6));
    await rest(m);
    expect(line(m)).toBe(`${times(9, 'AB')} ${times(11, 'B')}`);
  });
  it('is gone on with after a stop, wherever that was', async () => {
    film.things.A.away = [4.5, 6];
    for (const share of [0.2, 0.45, 0.6, 0.8, 0.95]) {
      film.kept.clear(); await start();
      const m = clip([['A', 1], ['B', 3], ['A', 8]]), stop = new AbortController();
      await expect(rest(m, (d) => { if (d > share) stop.abort(); }, stop.signal), `at ${share}`).rejects.toThrow((await import('@/engine/stop')).Cancelled);
      expect(await C.lacksCut(m)).toBe(true);
      await start(); await rest(m);
      expect(line(m), `stopped at ${share}`).toBe(`${times(9, 'AB')} B B B ${times(8, 'AB')}`);
    }
  });
  it('is found again when the stop came just while it was hidden', async () => {
    for (const [from, to] of [[4.5, 4.9], [5, 5.5]]) for (const back of [false, true]) {
      film.things.A.away = [from, to]; film.kept.clear(); await start();
      // it is gone through from the tap to the end first, then from there to the beginning
      const m = clip([['A', back ? 9.5 : 0.5]]), stop = new AbortController(), share = (back ? 10 - to : from - 0.5) / 10 + 0.018;
      await expect(rest(m, (d) => { if (d > share) stop.abort(); }, stop.signal)).rejects.toThrow((await import('@/engine/stop')).Cancelled);
      expect(at(m, back ? to - 0.15 : from + 0.15)).toBe('.');
      await start(); await rest(m);
      expect([at(m, 0.5), at(m, 9.5), at(m, from + 0.15)], `hidden from ${from} to ${to}, ${back ? 'backwards' : 'forwards'}`).toEqual(['A', 'A', '.']);
    }
  });
  it('is cut out although it is small and only seen for a moment of a long film', async () => {
    film.things.D = { a: 21, b: 23, away: [3, 1e9] }; play(600, 0.25);
    const { m } = await tap(null, 'D', 1);
    const info = await rest(m);
    expect([at(m, 2), at(m, 300), info.share > C.NOTHING_THERE]).toEqual(['D', '.', true]);
    // nothing changes when the clip gets longer afterwards
    play(700, 0.25); await start();
    const longer = clip([['D', 1]]);
    await rest(longer);
    expect([at(longer, 2), at(longer, 650)]).toEqual(['D', '.']);
  });
  it('goes when its point is taken away again, and nothing has to be looked for anew', async () => {
    await rest(clip([['A', 1], ['B', 3], ['C', 6]]));
    film.asked = 0;
    const m = clip([['A', 1], ['C', 6]]);
    expect(await C.lacksCut(m)).toBe(false); expect(line(m)).toBe(times(20, 'AC'));
    expect(film.asked).toBe(0);
  });
  it('is found in a clip that ends before, or begins after, the moment that was tapped', async () => {
    for (const more of [{ dur: 5 }, { in: 9, dur: 1 }]) { const m = clip([['A', 8]], more); expect((await rest(m)).share).toBeGreaterThan(0.2); expect(line(m)).toBe(times(m.dur * 2, 'A')); expect(await C.lacksCut(m)).toBe(false); }
  });
  it.each([[1 / 60, 'a fast film'], [1 / 24, 'a film of the cinema'], [1 / 10, 'a slow one'], [4, 'a recording of a screen where hardly anything happens']])('answers wherever the film stands (a picture every %f s)', async (each) => {
    play(12, each);
    for (let k = 0; k < 12; k++) {
      const t = 1 + k * 0.7771, { m, share } = await tap(null, 'A', t, { asset: `x${k}` });
      expect(share, `at ${t}`).toBeGreaterThan(0.2);
      expect(at(m, t), `at ${t}`).toBe('A');
      if (k % 6 === 1) { await rest(m); expect(line(m)).toBe(times(24, 'A')); }
    }
  });
  it('is not looked for from the beginning again in every piece of a film with the pauses cut out', async () => {
    play(60);
    for (let k = 0; k < 10; k++) { const m = clip([['A', 1]], { in: k * 6, dur: 4 }); if (await C.lacksCut(m)) await rest(m); expect(line(m)).toBe(times(8, 'A')); }
    expect(film.asked).toBeLessThan(610); // that many pictures there are
  });
  it('is found in the next piece as well when it is out of sight just where the last one ended', async () => {
    for (const [away, t, first, next] of [[[4.5, 4.9], 1, { dur: 4.2 }, { in: 6, dur: 4 }], [[5.3, 5.8], 8, { in: 6, dur: 4 }, { dur: 4 }]] as const) {
      film.things.A.away = [...away]; film.kept.clear(); await start();
      for (const more of [first, next]) { const m = clip([['A', t]], more); await rest(m); expect(line(m), `away from ${away[0]} s on`).toBe(times(8, 'A')); }
    }
  });
  it('is found again when the work was stopped just while it was out of sight', async () => {
    film.things.A.away = [4.5, 4.9];
    for (const share of [0.35, 0.36, 0.37, 0.38, 0.39]) {
      film.kept.clear(); await start();
      const m = clip([['A', 1]]), stop = new AbortController();
      await rest(m, (d) => { if (d > share - 1e-6) stop.abort(); }, stop.signal).catch(() => {}); await rest(m);
      expect(line(m), `stopped at ${share}`).toBe(`${times(9, 'A')} . ${times(10, 'A')}`);
    }
  });
  it('is there in a single picture as well, together with what was tapped on at another moment', async () => {
    const m = clip([['A', 1], ['B', 6]]);
    await C.cutMoment(m, 6, never);
    expect(at(m, 6)).toBe('AB');
    const one = clip([['A', 1]], { asset: 'y' });
    film.asked = 0; await C.cutMoment(one, 1, never);
    expect([at(one, 1), film.asked]).toEqual(['A', 1]); // with one tap there, the other pictures are not needed
  });
  it('is followed in a picture that goes round, too', async () => {
    play(4); film.round = true; film.things.A.away = [1.5, 2.5];
    let { m } = await tap(null, 'A', 0.55);
    await rest(m);
    expect(line(m)).toBe('A A A . . . . .');
    ({ m } = await tap(m, 'A', 3.05)); await rest(m);
    expect(line(m)).toBe('A A A . . A A A');
    ({ m } = await tap(m, 'B', 2.05)); await rest(m);
    expect(line(m)).toBe('AB AB AB B B AB AB AB');
  });
});

describe('what earlier versions have stored', () => {
  /** Masks of one stretch, in which `thing` is cut out, or nothing. */
  const stored = (from: number, to: number, thing?: string) => {
    const v = new Uint8Array(W * H), t = film.times.filter((x) => x >= from && x < to), a = film.things[thing ?? ''];
    if (a) for (let y = 0; y < H; y++) v.fill(64, y * W + a.a, y * W + a.b);
    const z = deflateSync(v);
    return [{ from, to, w: W, h: H, what: 'tap', share: a ? 0.3 : 0, t: Float64Array.from(t), k: new Float32Array(t.length), at: Uint32Array.from([0, z.length]), z, made: 1 }];
  };
  it('is used as it is when everything was tapped on at one moment', async () => {
    film.kept.set('cut:x:tap:0.219,0.5,1', stored(0, 10, 'A')); film.kept.set('cut:x:tap:0.219,0.5,1;0.531,0.5,1', stored(0, 10, 'B'));
    for (const [m, is] of [[clip([['A', 1]]), 'A'], [clip([['A', 1], ['B', 1]]), 'B']] as const) { expect(await C.lacksCut(m)).toBe(false); expect(line(m)).toBe(times(20, is)); }
    expect(film.asked).toBe(0);
  });
  it('is made anew where a clip ended before the moment that was tapped', async () => {
    const m = clip([['A', 8]], { dur: 5 });
    film.kept.set(C.cutKey(m), stored(0, 5.5));
    expect(await C.lacksCut(m)).toBe(true);
    await rest(m);
    expect(line(m)).toBe(times(10, 'A'));
    await start();
    expect(await C.lacksCut(m)).toBe(false);
    expect(line(m)).toBe(times(10, 'A'));
  });
  it('is made anew where things were tapped on at several moments', async () => {
    const m = clip([['A', 1], ['B', 6]]);
    film.kept.set('cut:x:tap:0.219,0.5,1;0.531,0.5,6', stored(0, 10, 'B'));
    expect(await C.lacksCut(m)).toBe(true);
    await rest(m);
    expect(line(m)).toBe(times(20, 'AB'));
  });
});
