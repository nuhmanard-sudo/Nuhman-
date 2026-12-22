import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { alike, alikeMoved, blurBox, boxOf, calm, deepest, guided, lights, mains, resize, shape, share, stays } from '@/engine/cut/mask';
import { half, readNet } from '@/engine/cut/net';

/** A mask with boxes in it: [x0, y0, x1, y1, how much]. */
const boxes = (w: number, h: number, ...l: [number, number, number, number, number?][]) => {
  const m = new Float32Array(w * h);
  for (const [a, b, c, d, v = 1] of l) for (let y = b; y < d; y++) for (let x = a; x < c; x++) m[y * w + x] = v;
  return m;
};
const at = (m: ArrayLike<number>, w: number, x: number, y: number) => m[y * w + x];

describe('the networks that find people and things', () => {
  it('reads 16-bit numbers', () => {
    expect([0x3c00, 0xc000, 0x3555, 0x0000, 0x0001, 0x7bff].map(half)).toEqual([1, -2, expect.closeTo(1 / 3, 3), 0, 2 ** -24, 65504]);
  });
  it.each([['people', 256, 3], ['thing', 320, 3], ['tap', 512, 4]] as const)('takes %s apart', (name, side, ch) => {
    const b = readFileSync(`public/nets/${name}.net`), { graph, weights } = readNet(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer);
    expect(graph.in).toEqual([side, side, ch]);
    expect(weights.every(({ shape, v }) => v.length === shape.reduce((x, y) => x * y, 1) && v.every(Number.isFinite))).toBe(true);
    // every step only uses what an earlier one has made
    const made = new Set([0]);
    for (const o of graph.ops) { for (const x of [o.x].flat()) expect(made.has(x)).toBe(true); made.add(o.y); }
    expect(made.has(graph.out)).toBe(true);
  });
  it('refuses other files', () => { expect(() => readNet(new Uint8Array(64).buffer)).toThrow('not a network'); });
});

describe('masks', () => {
  it('get another size without getting lighter or darker', () => {
    const m = boxes(40, 30, [10, 5, 30, 25]);
    for (const [w, h] of [[80, 60], [17, 13], [40, 30], [5, 100]]) expect(share(resize(m, 40, 30, w, h), -1)).toBe(1), expect(resize(m, 40, 30, w, h).reduce((a, b) => a + b, 0) / (w * h)).toBeCloseTo(1 / 3, 1);
    expect(resize(m, 40, 30, 40, 30)).toEqual(m);
    // the first three of four numbers, and only part of the picture
    const px = Uint8ClampedArray.from({ length: 4 * 4 * 4 }, (_, i) => (i % 4 === 3 ? 255 : (i % 4) * 50 + (Math.floor(i / 4) % 4) * 10)), c = resize(px, 4, 4, 2, 2, 3, 4, [2, 0, 4, 4], 1 / 255);
    expect([...c.slice(0, 6)].map((v) => Math.round(v * 255))).toEqual([20, 70, 120, 30, 80, 130].map((v) => expect.closeTo(v, -1)));
  });
  it('are averaged the same way for every width', () => {
    const m = boxes(20, 20, [0, 0, 20, 20]);
    expect([...blurBox(m, 20, 20, 3)].every((v) => Math.abs(v - 1) < 1e-6)).toBe(true);
    expect(at(blurBox(boxes(21, 21, [10, 10, 11, 11]), 21, 21, 1), 21, 9, 11)).toBeCloseTo(1 / 9);
  });
  it('snap to the edges of the picture', () => {
    // left half of the picture dark, right half light; the mask is three points off
    const w = 64, h = 48, px = new Uint8ClampedArray(w * h * 4).map((_, i) => (i % 4 === 3 ? 255 : (Math.floor(i / 4) % w) < 32 ? 40 : 210)), g = guided(px, boxes(w, h, [35, 0, w, h]), w, h, 8, 1e-5);
    expect(at(g, w, 33, 24)).toBeGreaterThan(0.6);
    expect(at(g, w, 30, 24)).toBeLessThan(0.25);
  });
  it('are stood for by points deep inside', () => {
    const m = boxes(128, 128, [20, 20, 80, 80], [100, 100, 112, 112]), p = deepest(m, 128, 128, 4);
    expect(p[0].map((v) => Math.round(v * 128))).toEqual([expect.closeTo(50, -1), expect.closeTo(50, -1)]);
    expect(p.length).toBeGreaterThan(1);
    // the small box is not deep enough to be followed
    expect(deepest(m, 128, 128, 4, 0.4)).toHaveLength(1);
    expect(deepest(new Float32Array(128 * 128), 128, 128, 4)).toEqual([]);
  });
  it('are compared, also when they have moved', () => {
    const a = boxes(100, 60, [10, 10, 40, 40]), b = boxes(100, 60, [50, 20, 80, 50]);
    expect(alike(a, a)).toBe(1);
    expect(alike(a, b)).toBe(0);
    expect(alikeMoved(a, b, 100, 60)).toBe(1);
    expect(alikeMoved(a, new Float32Array(6000), 100, 60)).toBe(0);
    expect(boxOf(a, 100, 60, 0)).toEqual([0.1, 10 / 60, 0.4, 40 / 60]);
  });
  it('do not take in what was not there a moment ago', () => {
    const w = 128, h = 128, last = boxes(w, h, [30, 30, 60, 60]), now = boxes(w, h, [33, 32, 63, 62], [90, 90, 120, 120], [40, 62, 50, 128]), m = stays(now, last, w, h, 0.08);
    expect(at(m, w, 48, 48)).toBe(1); // the thing itself
    expect(at(m, w, 61, 40)).toBe(1); // where it has gone
    expect(at(m, w, 105, 105)).toBe(0); // a piece of its own
    expect(at(m, w, 45, 110)).toBe(0); // too far away for this moment
  });
  it('keep only the main pieces', () => {
    const w = 128, h = 128, m = boxes(w, h, [10, 10, 50, 50], [70, 10, 100, 50], [70, 80, 100, 120]), sure = boxes(w, h, [10, 10, 50, 50], [70, 10, 100, 50, 0.4], [70, 80, 100, 120]), k = mains(m, sure, w, h, 0.35);
    expect([at(k, w, 30, 30), at(k, w, 85, 30), at(k, w, 85, 100)]).toEqual([1, 0, 1]);
  });
  it('lose the specks beside them, but not what somebody pointed at', () => {
    const m = boxes(256, 256, [40, 40, 200, 200], [230, 230, 238, 238], [10, 230, 18, 238]), left = (at?: [number, number][]) => { const o = mains(m, m, 256, 256, 0.02, at); return [[100, 100], [234, 234], [14, 234]].map(([x, y]) => at0(o, x, y)); }, at0 = (o: Float32Array, x: number, y: number) => Math.round(at(o, 256, x, y));
    expect(left()).toEqual([1, 0, 0]);
    expect(left([[14 / 256, 234 / 256]])).toEqual([1, 0, 1]);
  });
  it('stop flickering where the picture stands still', () => {
    const px = (v: number) => lights(new Uint8Array(16).fill(v)), on = new Uint8Array(4).fill(255), off = new Uint8Array(4);
    expect([...calm(on, off, on, px(90), px(90), px(90))]).toEqual([255, 255, 255, 255]);
    expect([...calm(off, on, off, px(90), px(90), px(90))]).toEqual([0, 0, 0, 0]);
    expect([...calm(on, off, on, px(90), px(200), px(90))]).toEqual([0, 0, 0, 0]); // something passes by
    expect([...calm(off, on, on, px(90), px(90), px(90))]).toEqual([255, 255, 255, 255]); // it has just begun
  });
  it.each([[8, 0], [-8, 0], [0, 12], [6, 10], [-6, 3], [0.5, 0]])('move their edge by %d and make it %d soft', (grow, soft) => {
    const w = 120, h = 80, m = Uint8Array.from(boxes(w, h, [0, 0, 60, h]), (v) => v * 255), o = shape(m, w, h, grow, soft), row = [...o.slice(40 * w, 41 * w)], edge = row.findIndex((v) => v < 128), half = Math.max(1.5, soft) / 2;
    expect(Math.abs(edge - (60 + grow))).toBeLessThanOrEqual(1);
    // nothing changes far from the edge
    expect(row.slice(0, Math.floor(60 + grow - half - 1)).every((v) => v === 255)).toBe(true);
    expect(row.slice(Math.ceil(60 + grow + half + 1)).every((v) => v === 0)).toBe(true);
  });
});
