/** Ways to put several pictures on one canvas. */

/** One place for a picture: a box in fractions of the canvas, or an outline of corners. */
export interface CellDef {
  /** x, y, width, height */
  b: [number, number, number, number];
  /** Corners of a slanted cell. `b` is then the box around them. */
  p?: [number, number][];
  s?: 'circle' | 'heart' | 'star' | 'diamond';
  /** Lies on top of the others, with a border of its own. */
  top?: boolean;
}
export interface CollageDef { id: string; n: number; cells: CellDef[] }

/** From a drawing in letters: every letter is one picture. 'aab/aac' is a large one with two small ones beside it. */
function grid(s: string, ...more: CellDef[]): CollageDef {
  const rows = s.split('/'), H = rows.length, W = rows[0].length, cells: CellDef[] = [];
  for (const c of [...new Set(rows.join(''))].sort()) {
    const at = rows.flatMap((r, y) => [...r].flatMap((q, x) => (q === c ? [[x, y]] : []))), xs = at.map((q) => q[0]), ys = at.map((q) => q[1]), x = Math.min(...xs), y = Math.min(...ys);
    cells.push({ b: [x / W, y / H, (Math.max(...xs) - x + 1) / W, (Math.max(...ys) - y + 1) / H] });
  }
  cells.push(...more);
  return { id: s.replace(/\//g, '-') + more.map((m) => '+' + (m.s ?? 'box')).join(''), n: cells.length, cells };
}
const poly = (id: string, ...shapes: [number, number][][]): CollageDef => ({
  id, n: shapes.length,
  cells: shapes.map((p) => { const x = Math.min(...p.map((q) => q[0])), y = Math.min(...p.map((q) => q[1])); return { p, b: [x, y, Math.max(...p.map((q) => q[0])) - x, Math.max(...p.map((q) => q[1])) - y] }; }),
});
const top = (s: CellDef['s'], x: number, y: number, w: number, h = w): CellDef => ({ b: [x - w / 2, y - h / 2, w, h], s, top: true });

export const COLLAGES: CollageDef[] = [
  grid('a'),

  grid('ab'), grid('a/b'), grid('aab'), grid('abb'), grid('a/a/b'), grid('a/b/b'),
  poly('slant2', [[0, 0], [0.62, 0], [0.38, 1], [0, 1]], [[0.62, 0], [1, 0], [1, 1], [0.38, 1]]),
  poly('slope2', [[0, 0], [1, 0], [1, 0.4], [0, 0.6]], [[0, 0.6], [1, 0.4], [1, 1], [0, 1]]),
  poly('corner2', [[0, 0], [1, 0], [0, 1]], [[1, 0], [1, 1], [0, 1]]),
  grid('a', top('circle', 0.5, 0.5, 0.46)), grid('a', top('heart', 0.5, 0.5, 0.56)), grid('a', top(undefined, 0.75, 0.77, 0.38, 0.34)),

  grid('abc'), grid('a/b/c'), grid('ab/ac'), grid('ba/ca'), grid('aa/bc'), grid('bc/aa'), grid('aab/aac'), grid('baa/caa'), grid('aa/aa/bc'), grid('bc/aa/aa'),
  poly('slant3', [[0, 0], [0.43, 0], [0.24, 1], [0, 1]], [[0.43, 0], [0.76, 0], [0.57, 1], [0.24, 1]], [[0.76, 0], [1, 0], [1, 1], [0.57, 1]]),
  poly('slope3', [[0, 0], [1, 0], [1, 0.25], [0, 0.42]], [[0, 0.42], [1, 0.25], [1, 0.58], [0, 0.75]], [[0, 0.75], [1, 0.58], [1, 1], [0, 1]]),
  poly('fan3', [[0, 0], [1, 0], [0.5, 0.5]], [[0, 0], [0.5, 0.5], [0.5, 1], [0, 1]], [[1, 0], [1, 1], [0.5, 1], [0.5, 0.5]]),
  grid('ab', top('circle', 0.5, 0.5, 0.44)), grid('a/b', top('heart', 0.5, 0.5, 0.48)),

  grid('ab/cd'), grid('abcd'), grid('a/b/c/d'), grid('aaa/aaa/bcd'), grid('bcd/aaa/aaa'), grid('aab/aac/aad'), grid('baa/caa/daa'), grid('aab/dcc'), grid('abb/ccd'), grid('ab/ab/cd'), grid('aa/bc/bc/dd'), grid('ab/cb/cd'),
  poly('cross4', [[0, 0], [1, 0], [0.5, 0.5]], [[1, 0], [1, 1], [0.5, 0.5]], [[1, 1], [0, 1], [0.5, 0.5]], [[0, 1], [0, 0], [0.5, 0.5]]),
  grid('a/b/c', top('circle', 0.5, 0.5, 0.42)),

  grid('aaabbb/ccddee'), grid('ccddee/aaabbb'), grid('aabb/aacc/ddee'), grid('bbaa/ccaa/ddee'), grid('abc/ade'), grid('bca/dea'), grid('aab/ceb/cdd'), grid('aaaa/aaaa/bcde'), grid('ab/cc/cc/de'), grid('ab/cd', top('circle', 0.5, 0.5, 0.44)), grid('ab/cd', top('heart', 0.5, 0.5, 0.5)), grid('ab/cd', top('diamond', 0.5, 0.5, 0.52)),

  grid('ab/cd/ef'), grid('abc/def'), grid('aab/aac/def'), grid('baa/caa/def'), grid('def/aab/aac'), grid('abb/ccd/eff'), grid('aab/cdd/eef'), grid('aaaaaa/aaaaaa/bbbccc/ddeeff'), grid('ab/cb/cd/ed/ef'),

  grid('aaabbb/ccddee/fffggg'), grid('abc/def/ggg'), grid('ggg/abc/def'), grid('aabc/aade/ffgg'), grid('aab/ccc/ccc/def/ggg'), grid('ab/cd/ef', top('circle', 0.5, 0.5, 0.36)),

  grid('abcd/efgh'), grid('ab/cd/ef/gh'), grid('abc/dde/fgh'), grid('abc/dee/fgh'), grid('aabc/aade/fghh'), grid('aab/cde/fgh'),

  grid('abc/def/ghi'), grid('aabc/aade/fghi'), grid('aabbcc/dddeee/ffgghh/iiiiii'), grid('abcd/efgh', top('circle', 0.5, 0.5, 0.42)), grid('abc/dee/dee/fgh/fii'),
];
