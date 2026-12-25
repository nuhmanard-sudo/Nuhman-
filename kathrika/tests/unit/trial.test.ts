import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { duration } from '@/engine/model';
import { measure, tooFar, wrong } from '@/trial/compare';
import { FILTERS } from '@/data';
import { beepsIn, COLOURS, FPS, MILD, offBy, picturesIn, some, strip, testFilm } from '@/trial/film';

/** 5 × 8 fields of one colour each, as looks.ts gives them. */
const fields = (tone: (i: number) => number[]) => btoa(String.fromCharCode(...Array.from({ length: 40 }, (_, i) => tone(i)).flat()));
const hills = fields((i) => [i * 6, 255 - i * 5, 90]);

describe('a look beside how it should be', () => {
  it('is not apart from itself', () => { const [x] = measure({ a: hills }, { a: hills }); expect([x.apart, x.most, x.flat, x.fault]).toEqual([0, 0, false, undefined]); expect(tooFar(0, 0)(x)).toBe(false); });
  it('knows how far it is off, on the whole and where it is worst', () => {
    const [x] = measure({ a: hills }, { a: fields((i) => [i * 6 + (i === 7 ? 60 : 3), 255 - i * 5, 90]) });
    expect(x.apart).toBeCloseTo((39 * 1 + 20) / 40); expect(x.most).toBe(20); expect(x.why).toContain('in field 3 of row 2');
    expect([tooFar(2, 30)(x), tooFar(1, 30)(x), tooFar(2, 19)(x)]).toEqual([false, true, true]);
  });
  it('finds a picture that has become one colour, however near it is', () => {
    const pale = fields((i) => [100 + (i % 5) * 4, 100, 100]), [x] = measure({ a: pale }, { a: fields(() => [108, 100, 100]) });
    expect(x.flat).toBe(true); expect(x.apart).toBeLessThan(3); expect(tooFar(8, 60)(x)).toBe(true);
  });
  it('counts what could not be drawn, and what nobody knows, as wrong, and puts the worst first', () => {
    const l = measure({ a: hills, b: hills, c: hills }, { a: hills, b: '!shader x: no', c: fields((i) => [i * 6 + 9, 255 - i * 5, 90]), d: hills });
    expect(l.map((x) => x.id).slice(-2)).toEqual(['c', 'a']); expect(l.filter(tooFar(8, 60)).map((x) => `${x.id}: ${x.fault}`).sort()).toEqual(['b: shader x: no', 'd: nobody knows how it should be']);
  });
  it('allows less for words, which have to do with neither the graphics chip nor the emoji of a phone', () => {
    const ids = ['words like m-mass', 'words lit by box', 'words with marks', 'moving words t-slam-in', 'title ker-mass', 'sticker globe', 'effect 8-bit', 'transition shatter, later'];
    // 4 apart everywhere, or 45 in one place: about as words were on an iPhone that lost their colours
    for (const more of [() => 13, (i: number) => (i === 7 ? 135 : 0)]) {
      const off = fields((i) => [i * 6 + more(i), 255 - i * 5, 90]), l = measure(Object.fromEntries(ids.map((id) => [id, hills])), Object.fromEntries(ids.map((id) => [id, off])));
      expect(l.filter(wrong).map((x) => x.id).sort()).toEqual(ids.slice(0, 5).sort());
    }
    expect(measure({ 'words like l-note': hills, x: hills }, { 'words like l-note': fields((i) => [i * 6 + 5, 255 - i * 5, 90]), x: '!lost' }).filter(wrong).map((x) => x.id)).toEqual(['x']);
  });
  it('has a measure for every look by its name, each of 5 × 8 fields', () => {
    const want = JSON.parse(readFileSync(new URL('../../src/trial/looks.json', import.meta.url), 'utf8')) as Record<string, string>;
    expect(Object.keys(want).length).toBeGreaterThan(1500);
    for (const [id, s] of Object.entries(want)) expect(atob(s).length, id).toBe(120);
  });
});

describe('the film that tests a phone', () => {
  const short = testFilm('x', 16), long = testFilm('x', 600);
  it('is as long as asked, also with transitions in it', () => { expect(duration(short)).toBeCloseTo(16); expect(duration(long)).toBeCloseTo(600); expect(short.main.length).toBe(4); expect(long.main.length).toBe(150); });
  it('has a filter, a transition, words, an effect and music even when it is short', () => {
    expect([short.main.some((m) => m.filter), short.main.some((m) => m.trans), short.layers.some((l) => l.kind === 'text'), short.layers.some((l) => l.kind === 'fx'), short.audio.length]).toEqual([true, true, true, true, 1]);
    expect(short.main.at(-1)!.trans).toBeUndefined();
    // what would hide the number of a picture stays out, or is not at full strength
    expect(MILD.filter((id) => !FILTERS.some((f) => f.id === id))).toEqual([]); expect(MILD).not.toContain('solar'); expect(MILD).not.toContain('invert');
    expect(new Set(long.main.map((m) => m.filter?.id))).toEqual(new Set([undefined, ...MILD]));
    for (const l of long.layers) if (l.kind === 'fx') expect(l.fx.amt).toBeLessThan(0.7);
  });
  it('never asks for more of the clip than its 8 seconds', () => { for (const m of long.main) expect(m.in + m.dur).toBeLessThanOrEqual(8); });
  it('knows which picture of the clip belongs where', () => {
    const l = picturesIn(short);
    expect(l.map((x) => x.i)).toEqual([0, 119, 120, 239, 255, 359, 360, 479]); // the third piece begins when the transition is over
    expect(l.map((x) => x.want)).toEqual([0, 119, 75, 194, 30 + 15, 149, 105, 224]);
    expect(l.map((x) => x.plain)).toEqual([true, true, false, false, true, true, false, false]);
    for (const x of picturesIn(long)) { expect(x.want).toBeGreaterThanOrEqual(0); expect(x.want).toBeLessThan(240); }
  });
  it('knows when it has to beep, and leaves out where two pieces are mixed', () => {
    const l = beepsIn(short);
    expect(l).toEqual([0, 1, 2, 3, 4.5, 5.5, 6.5, 7.5, 9, 10, 11, 12.5, 13.5, 14.5, 15.5]); // the second piece begins in the middle of a second of the clip
    expect(beepsIn(long).every((t, i, a) => t >= 0 && t < 600 && (!i || t > a[i - 1]))).toBe(true);
  });
  it('takes some of many, from everywhere', () => { expect(some([1, 2, 3], 5)).toEqual([1, 2, 3]); expect(some(Array.from({ length: 300 }, (_, i) => i), 4)).toEqual([0, 75, 150, 225]); });
});

describe('the edge of a picture that says which one it is', () => {
  /** The upper eighth of picture `n`, 64 × 24 points, as the clip shows it. `dim` makes it darker, as an effect may. */
  const edge = (n: number, dim = 1) => {
    const d = new Uint8ClampedArray(64 * 24 * 4);
    for (let y = 0; y < 24; y++) for (let x = 0; x < 64; x++) {
      const k = x >> 3, row = y >> 3, on = ((n >> k) & 1) === (row ? 0 : 1), c = row < 2 ? (on ? [235, 235, 235] : [16, 16, 16]) : [1, 3, 5].map((j) => parseInt(COLOURS[k].slice(j, j + 2), 16));
      d.set([...c.map((v) => v * dim), 255], (y * 64 + x) * 4);
    }
    return d;
  };
  it('is read', () => { for (const n of [0, 1, 75, 128, 239]) expect(strip(edge(n)).n).toBe(n); });
  it('is read under an effect as well', () => { expect(strip(edge(194, 0.6)).n).toBe(194); });
  it('is not taken for a number when it is none', () => { expect(strip(new Uint8ClampedArray(64 * 24 * 4).fill(120)).n).toBeNull(); expect(strip(new Uint8ClampedArray(64 * 24 * 4)).n).toBeNull(); });
  it('tells how far the colours are off', () => { expect(offBy(strip(edge(7)).tones)).toBe(0); expect(offBy(strip(edge(7, 0.9)).tones)).toBeCloseTo(0xf4 * 0.1, 0); });
  it('counts 30 pictures a second', () => { expect(FPS).toBe(30); });
});
