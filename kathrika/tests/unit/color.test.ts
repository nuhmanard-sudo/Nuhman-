import { readFileSync } from 'node:fs';
import { describe, expect, test, vi } from 'vitest';
import { autoAdjust, bake, curveFn, gradeColor, matchLut, parseCube, resample } from '../../src/engine/color/lut';
import { measure } from '../../src/engine/color/measure';
import { ensureLut, lutOf } from '../../src/engine/media/assets';
import { newAdjust, newMedia, newProject, newText, tfAt, type AdjustItem, type MediaItem, type Project } from '../../src/engine/model';
import { find } from '../../src/engine/ops';
import { db } from '../../src/lib/db';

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
  test('a colour disc is painted with what a pull in each direction gives', () => {
    const hue = ([r, g, b]: number[]) => (Math.atan2(Math.sqrt(3) * (g - b), 2 * r - g - b) * 180) / Math.PI;
    // clockwise from the right, just as the angle of a point is counted when y goes down
    const ring = /\.wh-w\{[^}]*conic-gradient\(from 90deg,([^)]*)\)/.exec(readFileSync('src/ui/styles.css', 'utf8'))![1].split(',').map((s) => s.split(' '));
    expect(ring.length).toBe(7);
    for (const [n, [c, at]] of ring.entries()) {
      const a = 2 * Math.PI * (at ? parseFloat(at) / 100 : n ? 1 : 0), off = hue([...c.slice(1)].map((x) => parseInt(x, 16))) - hue(gradeColor({ adj: { wheels: { gain: [Math.cos(a), Math.sin(a), 0] } } }, [0.5, 0.5, 0.5]));
      expect(Math.abs(((off + 540) % 360) - 180), c).toBeLessThan(5);
    }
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
  describe('a .cube file with a 1D table in front of the cube', () => {
    const cube = [0, 1].flatMap((b) => [0, 1].flatMap((g) => [0, 1].map((r) => `${b} ${g} ${r}`))).join('\n'); // swaps red and blue
    const curve = (n: number, f: (x: number) => number) => Array.from({ length: n }, (_, i) => Array(3).fill(f(i / (n - 1)).toFixed(6)).join(' ')).join('\n');
    const through = (text: string) => gradeColor({ lut: { data: parseCube(text), amt: 1 } }, [0.8, 0.5, 0.2]);
    test('takes every colour through both, as Resolve means it', () => {
      expect(near(through(`LUT_1D_SIZE 1024\nLUT_3D_SIZE 2\n${curve(1024, Math.sqrt)}\n${cube}`), [0.447, 0.707, 0.894], 2e-3)).toBe(true);
      // the first table answers for -1 to 3 and leaves the numbers alone, the cube lies between 0 and 2
      expect(near(through(`LUT_1D_SIZE 5\nLUT_1D_INPUT_RANGE -1 3\nLUT_3D_SIZE 2\nLUT_3D_INPUT_RANGE 0.0 2.0\n${curve(5, (x) => x * 4 - 1)}\n${cube}`), [0.1, 0.25, 0.4], 1e-5)).toBe(true);
    });
    test('heeds the range that one table alone answers for', () => {
      const same = [0, 2].flatMap((b) => [0, 2].flatMap((g) => [0, 2].map((r) => `${r} ${g} ${b}`))).join('\n'); // leaves every colour alone between 0 and 2
      for (const [range, is] of [['LUT_3D_INPUT_RANGE 0 2\n', [0.8, 0.5, 0.2]], ['', [1.6, 1, 0.4]], ['LUT_3D_INPUT_RANGE 0 0\n', [1.6, 1, 0.4]]] as const) expect(near(through(`LUT_3D_SIZE 2\n${range}${same}`), [...is], 1e-5), range).toBe(true);
      expect(near(through(`LUT_1D_SIZE 5\nLUT_1D_INPUT_RANGE -1 3\n${curve(5, (x) => x * 4 - 1)}`), [0.8, 0.5, 0.2], 1e-3)).toBe(true);
    });
    test('is refused when a part of it is missing', () => expect(() => parseCube(`LUT_1D_SIZE 1024\nLUT_3D_SIZE 2\n${curve(1000, Math.sqrt)}`)).toThrow());
  });
  test('a .cube file with decimal commas is read, one with something else than numbers is refused', () => {
    const s = `LUT_3D_SIZE 2\n${[0, 1].flatMap((b) => [0, 1].flatMap((g) => [0, 1].map((r) => `${b * 0.5} ${g * 0.25} ${r * 0.75}`))).join('\n')}`;
    const as = (text: string) => gradeColor({ lut: { data: parseCube(text), amt: 1 } }, [1, 1, 1]);
    expect(as(s.replace(/\./g, ','))).toEqual([0.5, 0.25, 0.75]);
    expect(() => parseCube(s.replace('0.25', 'nan'))).toThrow();
  });
  test('one that an earlier version stored although it cannot be read leaves the colours alone, in the preview and in the film', async () => {
    for (const id of ['preview', 'film']) await db.put('blobs', id, new Blob(['LUT_3D_SIZE 2\n1 0 nan']));
    expect(lutOf('preview')).toBeUndefined(); // it is being read
    await ensureLut('film');
    for (const id of ['preview', 'film']) expect(near(gradeColor({ lut: { data: await vi.waitUntil(() => lutOf(id)), amt: 1 } }, [0.8, 0.5, 0.2]), [0.8, 0.5, 0.2], 1e-5), id).toBe(true);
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
  describe('what the person sees as empty does not count', () => {
    /** Points of these greys, half of them see-through and black when `holes` is set. */
    const greys = (from: number, to: number, holes = false) => { const px = new Uint8Array(4000); for (let i = 0; i < px.length; i += 4) { const seen = !holes || i % 8 === 0; px.fill(seen ? from + ((i / 4) % (to - from)) : 0, i, i + 3); px[i + 3] = seen ? 255 : 0; } return px; };
    test('colour match takes both pictures without their see-through parts', () => {
      const out = (src: Uint8Array, ref: Uint8Array) => gradeColor({ lut: { data: matchLut(src, ref), amt: 1 } }, [0.5, 0.5, 0.5]), plain = out(greys(60, 160), greys(100, 200));
      expect(plain[0]).toBeGreaterThan(0.6);
      expect(near(out(greys(60, 160, true), greys(100, 200)), plain, 0.01)).toBe(true);
      expect(near(out(greys(60, 160), greys(100, 200, true)), plain, 0.01)).toBe(true);
      expect(() => matchLut(greys(60, 160), new Uint8Array(400))).toThrow();
    });
    test('a second auto correction keeps nothing of the first, and everything the person has set', () => {
      const own = { sat: 20, sharp: 30, curves: { m: [[0, 0], [1, 0.9]] as [number, number][] } }, dark = autoAdjust(greys(5, 60), own), light = greys(90, 250);
      expect(dark).toMatchObject({ ...own, exp: 45, wh: 55 }); expect(dark.sh).toBeGreaterThan(5);
      expect(autoAdjust(light, dark)).toEqual({ ...own, ...autoAdjust(light) });
      expect(autoAdjust(new Uint8Array(400), dark)).toEqual(dark);
    });
  });
  describe('auto correction and colour match measure the picture that is to change', () => {
    const clip = newMedia('photo', 4, { id: 'clip', bg: { t: 'color', c: '#ffffff' } }), over = newMedia('logo', 2, { id: 'over', start: 1, lane: 1 });
    const film = newProject({ w: 1080, h: 1920, main: [clip], layers: [over, newText('hello', 0, 4, { id: 'text' })] });
    /** What was drawn last to be measured: which clips and layers, when, and whether without the ground. With `empty` none of them can be seen. */
    const asked = (p: Project, id: string | null, t: number, empty = false) => {
      const all: { ids: string[]; at: number; clear: boolean; p: Project }[] = [];
      const r = measure(p, id ? (find(p, id)!.item as MediaItem) : null, t, (q, at, { bare: clear = false }) => { all.push({ ids: [...q.main, ...q.layers].map((i) => i.id), at, clear, p: q }); return { px: new Uint8Array(16).fill(clear && empty ? 0 : 255), w: 2, h: 2 }; });
      return { ...all.at(-1)!, n: all.length, found: !!r };
    };
    test('of a clip only itself, without bars, ground and whatever lies over it', () => {
      expect(asked(film, 'clip', 1.5)).toMatchObject({ ids: ['clip'], at: 1.5, clear: true, n: 1, found: true });
      expect(asked(film, 'over', 1.5)).toMatchObject({ ids: ['over'], at: 1.5, clear: true, n: 1, found: true });
    });
    test('at a moment when the clip is there', () => {
      expect(asked(film, 'over', 0.2).at).toBe(1); expect(asked(film, 'over', 3.5).at).toBeCloseTo(2.98); expect(asked(film, null, 4).at).toBeCloseTo(3.98);
    });
    test('as it is before anything was done to its colours, and fully there', () => {
      const m: Partial<MediaItem> = { crop: { x: 0.1, y: 0, w: 0.5, h: 1, turn: 0 }, chroma: { color: '#00b140', sim: 0.3, smooth: 0.1, spill: 0.5 }, tf: { x: 0.1, y: 0, scale: 0.5, rot: 5, opacity: 0.2 } }, done: Partial<MediaItem> = { adj: { exp: 50 }, filter: { id: 'noir', amt: 1 }, lut: { asset: 'x', amt: 1 }, fx: [{ id: 'glow', amt: 1, speed: 1 }], str: 0.5, blend: 'multiply', edge: { w: 5, c: '#ffffff' }, anim: { in: { id: 'fade', dur: 1 } } };
      const q = asked({ ...film, main: [{ ...clip, ...m, ...done, kf: { x: [{ t: 0, v: 0 }, { t: 2, v: 0.4 }], opacity: [{ t: 0, v: 0 }, { t: 2, v: 1 }] } }] }, 'clip', 1).p.main[0];
      expect(q).toMatchObject({ crop: m.crop, chroma: m.chroma, tf: { x: 0.1, scale: 0.5, rot: 5, opacity: 1 } });
      for (const k of Object.keys(done) as (keyof MediaItem)[]) expect(q[k], k).toBeUndefined();
      expect(tfAt(q, 0.5).opacity).toBe(1); expect(tfAt(q, 0.5).x).toBeGreaterThan(0);
    });
    test('for a table with sliders and filter, which it is laid over, and without what comes after it', () => {
      const under = (p: Project, i: MediaItem | AdjustItem) => { let q!: Project; measure(p, i, 1, (x) => { q = x; return { px: new Uint8Array(16).fill(255), w: 2, h: 2 }; }, true); return q; };
      const own = { adj: { exp: 50 }, filter: { id: 'noir', amt: 1 } }, over = { lut: { asset: 'x', amt: 1 }, str: 0.5 }, none = { lut: undefined, str: undefined };
      expect(under(film, { ...clip, ...own, ...over, fx: [{ id: 'glow', amt: 1 }] } as MediaItem).main).toMatchObject([{ id: 'clip', ...own, ...none, fx: undefined }]);
      // a layer is drawn itself then, everywhere and not only where it lies
      const layer = newAdjust(0, 4, { id: 'layer', ...own, ...over, mask: { type: 'circle', x: 0, y: 0, w: 1, h: 1, rot: 0, feather: 0, round: 0, invert: false } }), q = under({ ...film, layers: [...film.layers, layer] }, layer);
      expect([...q.main, ...q.layers].map((i) => i.id)).toEqual(['clip', 'layer']); expect(q.layers[0]).toMatchObject({ ...own, ...none, mask: undefined });
    });
    test('of a colour layer what lies below it', () => {
      const low = newAdjust(0, 4, { id: 'low' }), mid = newAdjust(0, 4, { id: 'mid', lane: 1 }), high = newAdjust(0, 4, { id: 'high', lane: 2 }), all = newAdjust(0, 4, { id: 'all', all: true, lane: 3 }), p = { ...film, layers: [...film.layers, low, mid, high, all] };
      expect(asked(p, 'mid', 1).ids).toEqual(['clip', 'low']);
      expect(asked(p, 'all', 1).ids).toEqual(['clip', 'over', 'text', 'low', 'mid', 'high']);
      expect(asked(p, null, 1).ids).toEqual(['clip', 'low', 'mid', 'high']); // a new one comes over the others
    });
    test('nothing at all when the clip cannot be seen, and the ground where a colour layer has nothing else', () => {
      expect(asked(film, 'clip', 1, true)).toMatchObject({ n: 1, found: false });
      expect(asked(film, null, 1, true)).toMatchObject({ n: 2, clear: false, found: true });
    });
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
