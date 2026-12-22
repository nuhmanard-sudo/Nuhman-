import { describe, expect, test } from 'vitest';
import { autoAdjust, bake, curveFn, gradeColor, matchLut, parseCube, resample } from '../../src/engine/color/lut';

const near = (a: number[], b: number[], e = 0.02) => a.every((v, i) => Math.abs(v - b[i]) < e);

describe('colour grading', () => {
  test('no adjustment leaves every colour alone', () => {
    for (const c of [[0, 0, 0], [1, 1, 1], [0.3, 0.6, 0.9]] as const) expect(near(gradeColor({ adj: {} }, [...c]), [...c], 1e-6)).toBe(true);
    const lut = bake({ adj: {} }, 5);
    expect(lut[0]).toBe(0); expect(lut[lut.length - 1]).toBe(15360);
  });
  test('controls move colours the way their names say', () => {
    const g = (adj: object) => gradeColor({ adj }, [0.5, 0.5, 0.5]);
    expect(g({ exp: 40 })[0]).toBeGreaterThan(0.55);
    const warm = g({ temp: 60 }), cool = g({ temp: -60 });
    expect(warm[0]).toBeGreaterThan(warm[2] + 0.08); expect(cool[2]).toBeGreaterThan(cool[0] + 0.08);
    expect(Math.abs(warm[0] * 0.2126 + warm[1] * 0.7152 + warm[2] * 0.0722 - 0.5)).toBeLessThan(0.04);
    const grey = gradeColor({ adj: { sat: -100 } }, [0.9, 0.2, 0.1]); expect(Math.abs(grey[0] - grey[2])).toBeLessThan(1e-3);
    const con = gradeColor({ adj: { con: 50 } }, [0.25, 0.5, 0.75]); expect(con[0]).toBeLessThan(0.25); expect(con[1]).toBeCloseTo(0.5, 2); expect(con[2]).toBeGreaterThan(0.75);
  });
  test('each hue band only touches its own colours', () => {
    const adj = { hsl: { green: [0, -100, 0] as [number, number, number] } };
    const green = gradeColor({ adj }, [0.2, 0.7, 0.2]), red = gradeColor({ adj }, [0.8, 0.2, 0.2]);
    expect(Math.max(...green) - Math.min(...green)).toBeLessThan(0.08); expect(near(red, [0.8, 0.2, 0.2], 0.01)).toBe(true);
  });
  test('curves pass through their points without overshoot', () => {
    const f = curveFn([[0, 0], [0.25, 0.1], [0.75, 0.9], [1, 1]]);
    expect(f(0.25)).toBeCloseTo(0.1); expect(f(0.75)).toBeCloseTo(0.9);
    let last = -1; for (let x = 0; x <= 1; x += 0.01) { const y = f(x); expect(y).toBeGreaterThanOrEqual(last - 1e-9); expect(y).toBeLessThanOrEqual(1); last = y; }
  });
  test('.cube files are read, with red as the fastest axis', () => {
    let s = 'TITLE "swap"\nLUT_3D_SIZE 2\n';
    for (const b of [0, 1]) for (const g of [0, 1]) for (const r of [0, 1]) s += `${b} ${g} ${r}\n`; // swaps red and blue
    expect(near(gradeColor({ lut: { data: parseCube(s), amt: 1 } }, [0.9, 0.4, 0.1]), [0.1, 0.4, 0.9], 1e-5)).toBe(true);
    expect(() => parseCube('hello')).toThrow();
  });
  test('auto correction brightens a dark blue picture and warms it', () => {
    const px = new Uint8Array(4000); for (let i = 0; i < px.length; i += 4) { const v = 20 + (i / 4) % 70; px[i] = v * 0.8; px[i + 1] = v; px[i + 2] = v * 1.3; px[i + 3] = 255; }
    const a = autoAdjust(px); expect(a.exp).toBeGreaterThan(10); expect(a.temp).toBeGreaterThan(3);
  });
  test('colour match moves the average onto the reference', () => {
    const mk = (r: number, g: number, b: number) => { const p = new Uint8Array(4096); for (let i = 0; i < p.length; i += 4) { const n = ((i * 7) % 60) - 30; p[i] = r + n; p[i + 1] = g + n; p[i + 2] = b + n; p[i + 3] = 255; } return p; };
    const out = gradeColor({ lut: { data: matchLut(mk(90, 110, 150), mk(180, 130, 90)), amt: 1 } }, [90 / 255, 110 / 255, 150 / 255]);
    expect(near(out, [180 / 255, 130 / 255, 90 / 255], 0.05)).toBe(true);
  });
  test('a table is made quickly enough to follow a finger on a slider', () => {
    const adj = { exp: 10, con: 10, sat: 10, temp: 10, sh: 10, hsl: { red: [5, 5, 5] as [number, number, number] }, curves: { m: [[0, 0.02], [0.5, 0.55], [1, 1]] as [number, number][] } };
    // Counted in units of plain arithmetic timed at the same moment, so a busy machine slows both alike. How the two compare still depends on the
    // processor and on Node: 6 to 12 units for a full table on those tried. The limits leave room for that, and catch one that takes twice as long.
    const time = (f: () => void) => { const t = performance.now(); f(); return performance.now() - t; };
    let sink = 0;
    const unit = () => { for (let i = 0; i < 33 ** 3 * 3; i++) sink += Math.pow((i % 97) / 97 + 0.01, 1.37); };
    bake({ adj }); unit();
    const units = (n?: number) => Array.from({ length: 7 }, () => time(() => bake({ adj }, n)) / time(unit)).sort((x, y) => x - y)[3];
    expect(units(17)).toBeLessThan(4); // the small table, while the slider moves
    expect(units()).toBeLessThan(22);
    expect(sink).toBeGreaterThan(0); expect(resample(() => {}).size).toBe(33);
  });
});
