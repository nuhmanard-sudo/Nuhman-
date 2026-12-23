import { describe, expect, test } from 'vitest';
import { wrong, type Stamp } from '../../src/engine/export/proof';

const W = 18, H = 32;
type Point = readonly [number, number, number];
const make = (f: (x: number, y: number) => Point): Stamp => { const s = new Uint8ClampedArray(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) s.set([...f(x, y), 255], 4 * (y * W + x)); return s; };
const turn = (s: Stamp, f: (p: Point) => Point) => make((x, y) => { const i = 4 * (y * W + x); return f([s[i], s[i + 1], s[i + 2]]); });
/** A sky, a hill and something orange that has got as far as `at`. */
const view = (at: number) => make((x, y) => (Math.hypot(x - at, y - 20) < 5 ? [240, 130, 30] : y > 24 ? [40, 110, 50] : [90 + y * 3, 140 + y * 2, 220]));
let seed = 5;
const noise = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return ((seed / 2147483648) * 2 - 1) * n; };
const one = view(3), two = view(14), all = (r: number, g: number, b: number) => make(() => [r, g, b]);

describe('whether an encoder wrote what was drawn', () => {
  test('the same pictures are right, also a little blurred, with other contrast, or in black and white', () => {
    expect(wrong([one, two], [one, two])).toBe('');
    const rough = (s: Stamp) => turn(s, (p) => p.map((v) => v + noise(9)) as unknown as Point);
    expect(wrong([one, two], [rough(one), rough(two)])).toBe('');
    // some phones mix up the two ways to write down brightness
    const washed = (s: Stamp) => turn(s, (p) => p.map((v) => 16 + (v * 219) / 255) as unknown as Point);
    expect(wrong([one, two], [washed(one), washed(two)])).toBe('');
    expect(wrong([washed(one), washed(two)], [one, two])).toBe('');
    const grey = (s: Stamp) => turn(s, ([r, g, b]) => { const y = 0.299 * r + 0.587 * g + 0.114 * b; return [y, y, y]; });
    expect(wrong([grey(one), grey(two)], [grey(one), grey(two)])).toBe('');
  });

  test('black and green pictures are found', () => {
    expect(wrong([one, two], [all(0, 0, 0), all(0, 0, 0)])).toBe('empty pictures');
    expect(wrong([one, two], [all(0, 135, 0), all(0, 135, 0)])).toBe('empty pictures');
    expect(wrong([one, two], [one, all(0, 0, 0)])).toBe('empty pictures');
    expect(wrong([all(255, 255, 255)], [all(0, 0, 0)])).toBe('empty pictures');
  });

  test('pictures that stand still are found, but not where nothing moved', () => {
    expect(wrong([one, two], [one, one])).toBe('standing pictures');
    expect(wrong([one, one], [one, one])).toBe('');
  });

  test('torn pictures and mixed up colours are found', () => {
    const torn = (s: Stamp) => make((x, y) => { const i = 4 * ((y * W + x + y * 5) % (W * H)); return [s[i], s[(i + 9) % s.length], s[i + 2]]; });
    expect(wrong([one, two], [torn(one), torn(two)])).toMatch(/pictures|colours/);
    const mixed = (s: Stamp) => turn(s, ([r, g, b]) => [b, g, r]);
    expect(wrong([one, two], [mixed(one), mixed(two)])).toBe('other colours');
    expect(wrong([all(200, 40, 30)], [all(30, 40, 200)])).toBe('other colours');
  });

  test('plain pictures tell nothing, nor do those that could not be read', () => {
    expect(wrong([all(0, 0, 0), all(0, 0, 0)], [all(3, 3, 3), all(0, 0, 0)])).toBe(null);
    expect(wrong([one, two], [undefined, undefined])).toBe(null);
    // where the drawn picture cannot be copied
    expect(wrong([all(0, 0, 0), all(0, 0, 0)], [one, two])).toBe(null);
    // a fade from black
    expect(wrong([all(0, 0, 0), two], [all(0, 0, 0), two])).toBe('');
    expect(wrong([all(0, 0, 0), two], [all(0, 0, 0), all(0, 0, 0)])).toBe('empty pictures');
  });
});
