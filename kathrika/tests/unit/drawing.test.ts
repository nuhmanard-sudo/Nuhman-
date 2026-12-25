import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { TEXT0, type Mark, type TextStyle } from '@/engine/model';
import { loadFonts } from '@/engine/text/fonts';
import { layoutText, type Unit } from '@/engine/text/layout';
import { buildSprite, type Cell } from '@/engine/text/sprite';

/**
 * A ruler for a made-up font. A letter is 0.6 of the size wide and 0.7 high, and goes 0.05 below the line, or 0.2 like a g. Some pairs stand 0.2 closer to each
 * other, some signs hang down to 0.5, Meera, once it is there, draws everything at 0.6 of that, and Anek is larger the heavier it is.
 */
const CLOSE = ['To', 'AV', 'VA', 'וו'], HANGS = /[ൂൃ]|ട്ട/, there = new Set<string>();
const heavy = (weight: number) => 0.9 + weight / 4000;
let online = true, whole = false;
const pen = new Proxy({ font: '' } as Record<string, unknown>, {
  get: (o, k: string) => (k === 'measureText' ? (s: string) => {
    const css = o.font as string, em = +/([\d.]+)px/.exec(css)![1] * (css.includes('k-meera') && there.has('k-meera') ? 0.6 : css.includes('k-anek') ? heavy(parseInt(css)) : 1), l = [...s];
    const width = em * (l.length * 0.6 - l.filter((x, i) => CLOSE.includes(l[i - 1] + x)).length * 0.2);
    const up = em * 0.7, down = em * (HANGS.test(s) ? 0.5 : /g/.test(s) ? 0.2 : 0.05), rows = (y: number) => (whole ? Math.ceil(y) : y); // browsers count in whole pixels
    return { width, actualBoundingBoxAscent: rows(up), actualBoundingBoxDescent: rows(down), actualBoundingBoxLeft: 0, actualBoundingBoxRight: width };
  } : k in o ? o[k] : () => {}),
});
beforeAll(() => {
  vi.stubGlobal('FontFace', class { constructor(public family: string) {} load() { return online ? Promise.resolve(this) : Promise.reject(new Error('no connection')); } });
  vi.stubGlobal('document', { baseURI: 'http://x/', fonts: { add: (f: { family: string }) => there.add(f.family) }, createElement: () => ({ getContext: () => pen }) });
  return () => vi.unstubAllGlobals();
});
const style = (d: Partial<TextStyle> = {}): TextStyle => ({ ...structuredClone(TEXT0), shadow: undefined, size: 10, width: 9, ...d });
const lay = (s: string, d: Partial<TextStyle> = {}, marks?: Mark[]) => layoutText(s, style(d), 1000, 1000, marks);
const draw = (s: string, d: Partial<TextStyle> = {}, unit: Unit = 'word', marks?: Mark[]) => { const L = lay(s, d, marks); return { L, ...buildSprite(L, style(d), unit, 1, undefined, marks) }; };
const upper = (L: { h: number }, p: Cell) => p.cy + L.h / 2 - p.h / 2, lower = (L: { h: number }, p: Cell) => p.cy + L.h / 2 + p.h / 2;

/** The rectangles that `draw` paints or outlines, from top to bottom, and what lies at a point, the undermost first. */
function drawn(draw: () => void) {
  type Rect = [x: number, y: number, w: number, h: number];
  let from = [0, 0, 0], path: Rect[] = []; // where it begins, and whether it lies on its side
  const held: number[][] = [], all: { what: string; path: Rect[]; e: number }[] = [];
  const note = (what: string) => () => { all.push({ what: pen.globalCompositeOperation === 'destination-out' ? 'hole' : what, path, e: (pen.lineWidth as number) / 2 }); };
  const tools = {
    save: () => held.push(from), restore: () => { from = held.pop()!; }, translate: (x: number, y: number) => { from = [from[0] + x, from[1] + y, 0]; }, transform: (_: number, b: number) => { from = [from[0], from[1], b]; },
    beginPath: () => { path = []; }, roundRect: (...[x, y, w, h]: Rect) => { path.push(from[2] ? [from[0] + y, from[1] + x, h, w] : [from[0] + x, from[1] + y, w, h]); }, fill: note('ground'), stroke: note('border'),
  };
  Object.assign(pen, tools);
  try { draw(); } finally { for (const k in tools) delete pen[k]; }
  return {
    rects: [...new Map(all.flatMap((d) => d.path).map((r) => [r[1], r])).values()].sort((a, b) => a[1] - b[1]),
    at: (x: number, y: number) => all.reduce<string[]>((l, { what, path, e }) => {
      const within = ([a, b, w, h]: Rect, d: number) => x > a - d && x < a + w + d && y > b - d && y < b + h + d;
      return !path.some((r) => (what === 'border' ? within(r, e) && !within(r, -e) : within(r, 0))) ? l : what === 'hole' ? [] : [...l, what];
    }, []),
  };
}

/** Where the letters are put on the picture that `draw` makes, in its own pixels. */
function put(draw: () => void) {
  let at = [0, 0, 1];
  const held: number[][] = [], all: { s: string; x: number; y: number }[] = [], tools = {
    save: () => held.push(at), restore: () => { at = held.pop()!; }, translate: (x: number, y: number) => { at = [at[0] + x * at[2], at[1] + y * at[2], at[2]]; }, scale: (k: number) => { at = [at[0], at[1], at[2] * k]; },
    fillText: (s: string, x: number, y: number) => all.push({ s, x: at[0] + x * at[2], y: at[1] + y * at[2] }),
  };
  Object.assign(pen, tools);
  try { draw(); } finally { for (const k in tools) delete pen[k]; }
  return all;
}

describe('the picture of a text', () => {
  const SIZES = [0.134, 0.27, 0.51, 1, 1.83];
  for (const unit of ['all', 'line', 'word', 'char'] as const) it(`has its letters where they belong, whatever its size: ${unit}`, () => {
    const st = style({ width: 0.5, size: 13 }), L = layoutText('Today gAVe Tog', st, 1000, 1000);
    let middles: number[][] | undefined;
    for (const size of SIZES) {
      let made!: ReturnType<typeof buildSprite>;
      const all = put(() => { made = buildSprite(L, st, unit, size); }), { cells, canvas } = made, runs = unit === 'char' ? L.syls : L.runs;
      expect(L.lines.length).toBeGreaterThan(1); expect(all).toHaveLength(runs.length);
      for (const c of cells) {
        const of = runs.filter((r) => unit === 'all' || (unit === 'line' ? r.line === c.line : unit === 'word' ? r.word === c.word : r === L.syls[c.i])), [u0, v0, u1, v1] = c.fill!;
        for (const r of of) {
          const p = all[runs.indexOf(r)], x = c.cx + L.w / 2 + ((p.x / canvas.width - u0) / (u1 - u0) - 0.5) * c.w, y = c.cy + L.h / 2 + ((p.y / canvas.height - v0) / (v1 - v0) - 0.5) * c.h;
          expect([p.s, x, y]).toEqual([r.s, expect.closeTo(r.x, 5), expect.closeTo(L.lines[r.line].y, 5)]);
          // browsers put letters on whole pixels, each in its own way: here they stand on one already
          if (r.line === of[0].line) expect(p.y).toBeCloseTo(Math.round(p.y), 6);
        }
        const lines = of.map((r) => L.lines[r.line]);
        expect(c.cy + L.h / 2, 'it turns and grows around the middle of its letters').toBeCloseTo((lines[0].y - lines[0].asc + lines.at(-1)!.y + lines.at(-1)!.desc) / 2, 5);
      }
      const now = cells.map((c) => [c.cx, c.cy, (c.b - c.a) * c.w, (c.a + c.b) / 2]);
      middles ??= now; expect(now).toEqual(middles.map((m) => m.map((v) => expect.closeTo(v, 5))));
    }
  });
});

describe('letters that are drawn one by one', () => {
  it('stand where the whole word has them', () => {
    for (const s of ['Today', 'WAVAY', 'TTo AVA']) {
      const { px, syls } = lay(s), begin = (w: number) => syls.find((q) => q.word === w)!;
      for (const q of syls) {
        const before = syls.filter((x) => x.word === q.word && x.i <= q.i).map((x) => x.s).join(''), whole = [...before].length * 0.6 - CLOSE.reduce((n, p) => n + (before.split(p).length - 1), 0) * 0.2;
        expect(q.x - begin(q.word).x, `${q.s} of ${s}`).toBeCloseTo(px * (whole - 0.6));
      }
    }
  });
  it('also with room between them', () => { const { px, syls } = lay('To', { spacing: 0.1 }); expect(syls[1].x - syls[0].x).toBeCloseTo(px * 0.5); });
  it('keep the first one at the right edge when they are read from there', () => { const { w, syls } = lay('וו'); expect([syls[0].x / w, syls[1].x]).toEqual([expect.closeTo(0.4), expect.closeTo(0)]); });
  it('do not change how wide the text is', () => { const { px, w } = lay('Today'); expect(w).toBeCloseTo(px * 2.8); });
});

describe('letters below each other', () => {
  it('leave room for signs that hang from them', () => {
    const { px, lines, syls } = lay('തൂക്കം', { vert: true });
    expect(syls.map((q) => q.s)).toEqual(['തൂ', 'ക്കം']);
    expect(lines[1].y - px * 0.7).toBeGreaterThan(lines[0].y + px * 0.5);
  });
  it('stand as close as ever without such signs', () => { const { px, lines } = lay('കര', { vert: true }); expect(lines[1].y - lines[0].y).toBeCloseTo(px * 0.9 * 0.94); });
  it('stand in the middle of their column, whoever is their neighbour', () => { const { px, w, syls } = lay('To', { vert: true }); for (const q of syls) expect(q.x + px * 0.3).toBeCloseTo(w / 2); });
  it('are one word for the highlight', () => { const { L, cells } = draw('കരക കര', { vert: true }); expect(cells[0].tall).toBeCloseTo(L.lines[2].y + L.lines[2].desc - L.lines[0].y + L.lines[0].asc); });
});

describe('the ground behind words', () => {
  const bg = (over: Partial<NonNullable<TextStyle['bg']>> = {}): Partial<TextStyle> => ({ bg: { shape: 'line', c: '#000000', a: 0.72, r: 0.2, px: 0.3, py: 0.1, ...over } });
  it('goes below signs that hang low, whatever its shape', () => {
    for (const shape of ['line', 'box', 'skew', 'brush', 'ticket', 'speech'] as const) { const { L, plates: [p] } = draw('പൂരം', bg({ shape })); expect(lower(L, p), shape).toBeGreaterThan(L.lines[0].y + L.px * 0.5); }
  });
  it('is as high as ever behind other words, and a stripe stays where it is', () => {
    for (const [s, shape] of [['കേരളം', 'line'], ['കേരളം', 'box'], ['പൂരം', 'under']] as const) { const { L, plates: [p] } = draw(s, bg({ shape })); expect(p.h, shape).toBeCloseTo(L.px * (0.9 + 0.2), -1.2); }
  });
  it('is one piece for all lines, so that it is nowhere darker', () => {
    const { L, plates } = draw('പൂരം\nകേരളം\nപൂരം', bg());
    expect(plates).toHaveLength(1);
    expect(upper(L, plates[0])).toBeLessThan(0); expect(lower(L, plates[0])).toBeGreaterThan(L.lines[2].y + L.px * 0.5);
  });
  it('hides the border of the line above it, and is as dark where two lines meet as anywhere else', () => {
    for (const border of [undefined, '#ffffff']) {
      const { rects, at } = drawn(() => draw('കേരളം\nപൂരം കേരളം\nകേരളം', bg({ py: 0.3, border }))), mid = rects[0][0] + rects[0][2] / 2;
      expect(rects).toHaveLength(3);
      if (border) for (const [, y] of rects) expect(at(mid, y).at(-1)).toBe('border');
      for (const n of [1, 2]) {
        const top = rects[n][1], foot = rects[n - 1][1] + rects[n - 1][3]; // of the line above
        expect(top).toBeLessThan(foot);
        expect([at(mid, (top + foot) / 2), at(mid, foot)]).toEqual([['ground'], ['ground']]);
      }
    }
  });
  it('goes down as far behind all marked words of a line', () => {
    const { L, plates: [a, b, c] } = draw('പൂരം കേരളം\nകേരളം', {}, 'word', [{ a: 0, b: 1, bg: '#ff0000' }, { a: 1, b: 2, bg: '#0000ff' }, { a: 2, b: 3, bg: '#ff0000' }]);
    expect(lower(L, a)).toBeGreaterThan(L.lines[0].y + L.px * 0.5); expect(b.h).toBe(a.h); expect(c.h).toBeLessThan(a.h);
  });
  it('is one for a whole column of letters, as wide as the widest of them', () => {
    const text = 'കരതൂക്കം കര\nകര', { L, plates } = draw(text, { vert: true }, 'word', [{ a: 0, b: 2, bg: '#ff0000' }, { a: 2, b: 3, bg: '#ff0000' }]);
    const { rects } = drawn(() => draw(text, { vert: true, ...bg({ border: '#ffffff' }) })), cols = [L.lines.slice(0, 6), L.lines.slice(6)], wide = L.px * 0.6 * 4; // ക്കം is four characters
    expect(L.lines).toHaveLength(8); expect(plates).toHaveLength(2); expect(rects).toHaveLength(2);
    for (const [k, all] of cols.entries()) {
      const high = all.at(-1)!.y + all.at(-1)!.desc - all[0].y + all[0].asc;
      expect(plates[k].h).toBeCloseTo(high + 2 * L.px * 0.09, -1); expect(rects[k][3]).toBeCloseTo(high + 2 * L.px * 0.1, -1);
      if (!k) { expect(rects[k][2]).toBeCloseTo(wide + 2 * L.px * 0.3, -1); expect(plates[k].w).toBeCloseTo(wide + 4 + 2 * 0.16 * (all[0].asc + all[0].desc), -1); } // with a little room around it
    }
  });
  it('runs along a column as a stripe, down to signs that hang from its last letter', () => {
    const [line, under] = (['line', 'under'] as const).map((shape) => drawn(() => draw('കരതൂ', { vert: true, ...bg({ shape }) })).rects);
    expect([line.length, under.length]).toEqual([1, 1]);
    expect(under[0][3]).toBeCloseTo(line[0][3]); expect(under[0][2]).toBeCloseTo(line[0][2] * 0.36);
  });
  it('is told to the highlight', () => { expect(draw('പൂരം കേരളം').cells.map((c) => c.low > 0)).toEqual([true, true]); expect(draw('കേരളം').cells[0].low).toBeCloseTo(0); });
});

describe('a line under the letters', () => {
  it('is under every letter of two columns that begin at the same height', () => {
    const under = new Set<string>(); pen.fillRect = (x: number, y: number) => under.add(`${x.toFixed(2)} ${y.toFixed(2)}`);
    try { draw('മഴ\nകര', { vert: true, under: true }, 'all'); } finally { delete pen.fillRect; }
    expect(under.size).toBe(4);
  });
});

describe('the size of a font', () => {
  it('does not hang on which weight was drawn before', async () => {
    await loadFonts([{ id: 'anek', weight: 200 }, { id: 'anek', weight: 800 }]);
    const [thin, thick] = [200, 800].map((weight) => lay('മലയാളം', { font: 'anek', weight }));
    expect(thin.ready && thick.ready).toBe(true); expect(thick.px * heavy(800)).toBeCloseTo(thin.px * heavy(200)); // so its letters are as large
  });
  it('is that of its line for a word of another weight', () => {
    const { syls: [a, , b] } = lay('മഴ മഴ', { font: 'anek', weight: 200 }, [{ a: 1, b: 2, weight: 800 }]);
    expect(b.w / a.w).toBeCloseTo(heavy(800) / heavy(200));
  });
});

describe('the height of a font', () => {
  it('is the same whichever size is drawn first', async () => {
    whole = true;
    try {
      await loadFonts([{ id: 'gayathri', weight: 400 }]);
      const [small, large] = [1.2, 40].map((size) => lay('മലയാളം', { font: 'gayathri', weight: 400, size }));
      expect(small.ready && small.px < 20).toBe(true);
      for (const l of [small, large]) { expect(l.asc / l.px).toBeCloseTo(0.7); expect(l.desc / l.px).toBeCloseTo(0.2); }
    } finally { whole = false; }
  });
});

describe('a font that could not be fetched at first', () => {
  beforeEach(() => { vi.useFakeTimers(); return () => { vi.useRealTimers(); online = true; }; });
  it('has its right size when it comes later', async () => {
    const see = async () => { lay('മലയാളം', { font: 'meera' }); await vi.advanceTimersByTimeAsync(100); return lay('മലയാളം', { font: 'meera' }); };
    online = false;
    const other = await see();
    expect(other.ready).toBe(true); // drawn with another font for now
    online = true; await vi.advanceTimersByTimeAsync(16000);
    const own = await see();
    expect(there.has('k-meera')).toBe(true);
    expect(own.px / other.px).toBeCloseTo(1 / 0.6); expect(own.asc).toBeCloseTo(other.asc); expect(own.desc).toBeCloseTo(other.desc);
  });
});
