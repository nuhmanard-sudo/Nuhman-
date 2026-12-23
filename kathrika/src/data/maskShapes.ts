/** Outlines a clip can be cut to. Drawn in a box from -50 to 50. */
export interface MaskShape { id: string; name: string; ml: string; d: string; /** Width over height. */ ar?: number }

type P = [number, number];
const f = (v: number) => +v.toFixed(2);
const poly = (pts: P[]) => 'M' + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + 'Z';
/** Regular shape with n corners; a second radius makes it a star. */
const ngon = (n: number, r2 = 0, turn = 0): string => {
  const k = r2 ? n * 2 : n, pts: P[] = [];
  for (let i = 0; i < k; i++) { const a = -Math.PI / 2 + turn + (i / k) * 2 * Math.PI, r = r2 && i % 2 ? 50 * r2 : 50; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  return poly(pts.map(([x, y]) => [((x - x0) / (x1 - x0) - 0.5) * 100, ((y - y0) / (y1 - y0) - 0.5) * 100]));
};
/** Petals around a middle. */
const petals = (n: number, deep: number): string => {
  let d = '';
  const at = (a: number, r: number): P => [Math.cos(a) * r, Math.sin(a) * r];
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + ((i - 0.5) / n) * 2 * Math.PI, b = a + (2 * Math.PI) / n, w = (b - a) * 0.36, r = 50 * (1 + deep * 0.52);
    const [p, q, c1, c2] = [at(a, 50 * (1 - deep)), at(b, 50 * (1 - deep)), at(a + w * 0.35, r), at(b - w * 0.35, r)];
    d += `${i ? '' : `M${f(p[0])} ${f(p[1])}`}C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(q[0])} ${f(q[1])}`;
  }
  return d + 'Z';
};
/** The right half of a silhouette, from top to bottom, mirrored to the left. */
const both = (half: P[]): string => poly([...half, ...half.slice().reverse().map(([x, y]) => [-x, y] as P)]);
/** Wavy blob from radii at even angles. */
const blob = (rs: number[]): string => {
  const n = rs.length, p = rs.map((r, i): P => { const a = (i / n) * 2 * Math.PI; return [Math.cos(a) * r, Math.sin(a) * r]; }), at = (i: number) => p[(i + n) % n];
  return `M${f(p[0][0])} ${f(p[0][1])}` + p.map((a, i) => { const b = at(i + 1), o = at(i - 1), q = at(i + 2); return `C${f(a[0] + (b[0] - o[0]) / 6)} ${f(a[1] + (b[1] - o[1]) / 6)} ${f(b[0] - (q[0] - a[0]) / 6)} ${f(b[1] - (q[1] - a[1]) / 6)} ${f(b[0])} ${f(b[1])}`; }).join('') + 'Z';
};
const wobble = (n: number, k: number) => { const v = Math.sin(n * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
/** A strip with torn edges. */
const torn = (): string => {
  const t: P[] = [], b: P[] = [], n = 26;
  for (let i = 0; i <= n; i++) { const x = -50 + (i / n) * 100; t.push([x, -50 + wobble(i, 1) * 12]); b.push([x, 50 - wobble(i, 2) * 12]); }
  return poly([...t, ...b.reverse()]);
};
const stroke = (): string => {
  const p: P[] = [], n = 9;
  for (let i = 0; i <= n; i++) p.push([50 - wobble(i, 3) * (i % 2 ? 16 : 4), -46 + (i / n) * 92]);
  for (let i = n; i >= 0; i--) p.push([-50 + wobble(i, 4) * (i % 2 ? 16 : 4), -46 + (i / n) * 92]);
  return poly(p);
};
/** Coast and border from north to south and back, longitude and latitude, simplified. */
const KERALA: P[] = [
  [74.86, 12.75], [75, 12.5], [75.2, 12.1], [75.35, 11.87], [75.5, 11.75], [75.6, 11.55], [75.77, 11.25], [75.88, 10.95], [75.92, 10.77], [76.02, 10.5], [76.15, 10.2], [76.24, 9.96], [76.3, 9.65], [76.32, 9.5], [76.4, 9.3], [76.5, 9.1],
  [76.57, 8.9], [76.7, 8.73], [76.9, 8.47], [77.1, 8.29], [77.2, 8.5], [77.25, 8.75], [77.15, 9], [77.22, 9.25], [77.4, 9.47], [77.2, 9.6], [77.3, 9.8], [77.22, 10], [77.25, 10.15], [77, 10.24], [76.85, 10.32], [76.82, 10.62], [76.9, 10.8],
  [76.66, 10.95], [76.75, 11.15], [76.46, 11.2], [76.54, 11.38], [76.3, 11.5], [76.44, 11.66], [76.15, 11.87], [75.95, 11.95], [75.8, 12], [75.6, 12.12], [75.46, 12.3], [75.4, 12.48], [75.2, 12.6], [75.05, 12.74],
];
const map = (): string => { const w = 77.4 - 74.86, h = 12.75 - 8.29; return poly(KERALA.map(([x, y]) => [((x - 74.86) / w - 0.5) * 100, (0.5 - (y - 8.29) / h) * 100])); };

const s = (id: string, name: string, ml: string, d: string, ar?: number): MaskShape => ({ id, name, ml, d, ar });
export const MASK_SHAPES: MaskShape[] = [
  s('triangle', 'Triangle', 'ത്രികോണം', ngon(3)),
  s('tri-down', 'Triangle down', 'താഴേക്കുള്ള ത്രികോണം', 'M-50-50H50L0 50Z'),
  s('play', 'Play', 'പ്ലേ', 'M-42-50L50 0L-42 50Z'),
  s('pentagon', 'Pentagon', 'പഞ്ചഭുജം', ngon(5)),
  s('hexagon', 'Hexagon', 'ഷഡ്ഭുജം', ngon(6), 0.87),
  s('octagon', 'Octagon', 'അഷ്ടഭുജം', ngon(8, 0, Math.PI / 8)),
  s('slant', 'Slant', 'ചരിവ്', 'M-26-50H50L26 50H-50Z', 1.4),
  s('trapeze', 'Trapezium', 'ലംബകം', 'M-28-50H28L50 50H-50Z', 1.3),
  s('sparkle', 'Sparkle', 'തിളക്കം', 'M0-50C5-14 14-5 50 0C14 5 5 14 0 50C-5 14-14 5-50 0C-14-5-5-14 0-50Z'),
  s('star6', 'Six-point star', 'ആറു മുന നക്ഷത്രം', ngon(6, 0.56), 0.87),
  s('star8', 'Eight-point star', 'എട്ടു മുന നക്ഷത്രം', ngon(8, 0.66)),
  s('burst', 'Burst', 'സ്ഫോടനം', ngon(14, 0.7)),
  s('seal', 'Seal', 'മുദ്ര', ngon(24, 0.88)),
  s('scallop', 'Scallop', 'അലുക്ക്', petals(14, 0.1)),
  s('flower', 'Flower', 'പൂവ്', petals(6, 0.3)),
  s('daisy', 'Daisy', 'ഡെയ്സി', petals(10, 0.34)),
  s('clover', 'Clover', 'നാലിതൾ', petals(4, 0.36)),
  s('plus', 'Plus', 'അധികം', 'M-17-50H17V-17H50V17H17V50H-17V17H-50V-17H-17Z'),
  s('cross', 'Cross', 'ഗുണനം', 'M-50-32L-32-50L0-18L32-50L50-32L18 0L50 32L32 50L0 18L-32 50L-50 32L-18 0Z'),
  s('arrow', 'Arrow', 'അമ്പ്', 'M-50-20H6V-50L50 0L6 50V20H-50Z', 1.3),
  s('arrows', 'Double arrow', 'ഇരട്ട അമ്പ്', 'M-50 0L-20-50V-20H20V-50L50 0L20 50V20H-20V50Z', 1.6),
  s('chevron', 'Chevron', 'വളവ്', 'M-50-50H14L50 0L14 50H-50L-14 0Z', 1.3),
  s('drop', 'Drop', 'തുള്ളി', 'M0-50C8-30 34-6 34 16A34 34 0 0 1-34 16C-34-6-8-30 0-50Z', 0.8),
  s('pin', 'Map pin', 'സ്ഥല അടയാളം', 'M0 50C-12 26-38 8-38-14A38 36 0 0 1 38-14C38 8 12 26 0 50Z', 0.78),
  s('cloud', 'Cloud', 'മേഘം', 'M-28 34A22 22 0 0 1-32-8A27 27 0 0 1 17-22A21 21 0 0 1 45-4A20 20 0 0 1 30 34Z', 1.5),
  s('moon', 'Moon', 'ചന്ദ്രക്കല', 'M14-50A50 50 0 1 0 46 24A40 40 0 0 1 14-50Z'),
  s('bolt', 'Lightning', 'മിന്നൽ', 'M14-50L-32 8H-4L-14 50L32-10H4Z', 0.7),
  s('bubble', 'Speech bubble', 'സംസാരക്കുമിള', 'M0-50C30-50 50-32 50-8C50 16 30 32 2 32C-4 32-9 31-14 30L-36 50L-32 22C-44 14-50 4-50-8C-50-32-30-50 0-50Z', 1.2),
  s('talk', 'Speech box', 'സംസാരപ്പെട്ടി', 'M-42-50H42Q50-50 50-42V18Q50 26 42 26H-8L-28 50V26H-42Q-50 26-50 18V-42Q-50-50-42-50Z', 1.3),
  s('ticket', 'Ticket', 'ടിക്കറ്റ്', 'M-50-50H50V-14A14 14 0 0 0 50 14V50H-50V14A14 14 0 0 0-50-14Z', 1.9),
  s('stamp', 'Postage stamp', 'തപാൽ മുദ്ര', (() => { let d = 'M-50-50'; for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) for (let i = 0; i < 10; i++) d += i % 2 ? `a5 5 0 0 0 ${dx * 10} ${dy * 10}` : `l${dx * 10} ${dy * 10}`; return d + 'Z'; })()),
  s('shield', 'Shield', 'പരിച', 'M0-50C14-42 30-38 44-38C46 0 34 32 0 50C-34 32-46 0-44-38C-30-38-14-42 0-50Z', 0.86),
  s('tag', 'Price tag', 'വിലച്ചീട്ട്', 'M-50 0L-24-50H50V50H-24Z', 1.7),
  s('ribbon', 'Ribbon', 'റിബൺ', 'M-50-50H50L36 0L50 50H-50L-36 0Z', 2.4),
  s('arch', 'Arch', 'കമാനം', 'M-50 50V0A50 50 0 0 1 50 0V50Z', 0.72),
  s('mihrab', 'Pointed arch', 'കൂർത്ത കമാനം', 'M-50 50V-8C-50-24-30-22-22-32C-14-40-6-40 0-50C6-40 14-40 22-32C30-22 50-24 50-8V50Z', 0.75),
  s('gopuram', 'Temple window', 'ക്ഷേത്രജാലകം', both([[0, -50], [8, -42], [8, -36], [22, -30], [22, -22], [36, -16], [36, -8], [50, -2], [50, 50]]), 0.8),
  s('egg', 'Oval egg', 'മുട്ട', 'M0-50C24-50 42-10 42 12A42 38 0 0 1-42 12C-42-10-24-50 0-50Z', 0.8),
  s('leaf', 'Leaf', 'ഇല', 'M-50 50C-54-8-14-50 50-50C52 12 12 54-50 50Z'),
  s('banana-leaf', 'Banana leaf', 'വാഴയില', 'M-50 0C-40-34-8-50 22-46C36-42 46-22 50 0C46 22 36 42 22 46C-8 50-40 34-50 0Z', 2.1),
  s('lamp', 'Nilavilakku', 'നിലവിളക്ക്', both([[0, -50], [3, -44], [6, -40], [3, -36], [4, -31], [22, -29], [30, -33], [24, -23], [6, -20], [4, -12], [7, -8], [4, -4], [4, 14], [8, 18], [4, 22], [7, 30], [20, 36], [30, 42], [32, 50]]), 0.5),
  s('pot', 'Kudam', 'കുടം', 'M-18-50H18C20-42 10-40 12-32C38-26 50-8 46 16C43 36 26 50 0 50C-26 50-43 36-46 16C-50-8-38-26-12-32C-10-40-20-42-18-50Z', 0.92),
  s('umbrella', 'Muthukkuda', 'മുത്തുക്കുട', 'M0-50C30-50 48-26 50 4C42-2 34-2 27 4C20-2 10-2 3 3V44H-3V3C-10-2-20-2-27 4C-34-2-42-2-50 4C-48-26-30-50 0-50Z', 1.05),
  s('boat', 'Boat', 'വള്ളം', 'M-50-24C-34 6 20 6 40-20C44-30 46-40 50-50C52-18 40 24 6 26C-24 28-46 8-50-24Z', 2.6),
  s('kerala', 'Kerala', 'കേരളം', map(), 0.57),
  s('blob1', 'Blob', 'കുമിള 1', blob([48, 42, 46, 36, 44, 50, 38, 45])),
  s('blob2', 'Blob 2', 'കുമിള 2', blob([50, 34, 42, 48, 32, 46, 40])),
  s('puddle', 'Splash', 'തെറിപ്പ്', blob([50, 30, 44, 26, 48, 32, 40, 24, 50, 30, 42, 28, 46, 30])),
  s('torn', 'Torn paper', 'കീറിയ കടലാസ്', torn(), 1.6),
  s('brush', 'Brush stroke', 'ബ്രഷ് വര', stroke(), 2),
  s('frames', 'Film frames', 'ഫിലിം ഫ്രെയിം', [-1, 0, 1].map((i) => `M${i * 34 - 15}-50H${i * 34 + 15}V50H${i * 34 - 15}Z`).join(''), 1.6),
  s('grid4', 'Four windows', 'നാലു ജാലകം', 'M-50-50H-3V-3H-50ZM3-50H50V-3H3ZM-50 3H-3V50H-50ZM3 3H50V50H3Z'),
  s('blinds', 'Blinds', 'കർട്ടൻ വരകൾ', [0, 1, 2, 3, 4].map((i) => `M-50 ${-50 + i * 21}H50V${-50 + i * 21 + 15}H-50Z`).join('')),
  s('steps', 'Steps', 'പടികൾ', 'M-50 50V20H-20V-8H10V-34H30V-50H50V50Z'),
];
const byId = new Map(MASK_SHAPES.map((m) => [m.id, m]));
export const maskShapeById = (id: string): MaskShape | undefined => byId.get(id);
