/** Drawing helpers shared by the stickers. The box is 100 units high, y runs down, light comes from the top left. */
import { hasRtl, leftward } from '@/engine/text/bidi';
import { helpersOf, requestFont } from '@/engine/text/fonts';
import { needsOf } from '@/engine/text/scripts';
import { dyed, type Put } from '@/engine/text/sheet';
import { pieces } from '@/ml/script';
import type { StickerDef } from '../types';

export type Ctx = CanvasRenderingContext2D;
export type Opt = { color: string; text: string };
export type Paint = string | CanvasGradient;
/** An SVG path, or a function that traces one. */
export type Shape = string | ((c: Ctx) => void);
export type Pt = [x: number, y: number];

/* ---------------------------------------------------------------- numbers and time (every loop length divides 6 s, the length of a thumbnail) */

export const TAU = Math.PI * 2;
export const { sin, cos, abs, min, max, floor, hypot, PI } = Math;
export const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const frac = (x: number) => x - floor(x);
/** The same number for the same `n`, so that frames repeat. */
export const rnd = (n: number) => frac(sin(n * 127.1 + 11.7) * 43758.5453);
/** 0..1 while `x` goes from `a` to `b`. */
export const part = (x: number, a: number, b: number) => clamp((x - a) / (b - a));
/** 1 while `x` is between `a` and `b`, with soft ends `s` long. */
export const during = (x: number, a: number, b: number, s = 0.08) => part(x, a, a + s) * (1 - part(x, b - s, b));
/** Smooth swing -1..1, once every `d` seconds. */
export const wave = (t: number, d: number, at = 0) => sin((t / d + at) * TAU);
export const out = (x: number) => 1 - (1 - x) ** 3;
export const io = (x: number) => x * x * (3 - 2 * x);
export const back = (x: number) => 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2;
/** Arrives with 4 % of overshoot. */
export const soft = (x: number) => 1 + 2.1 * (x - 1) ** 3 + 1.1 * (x - 1) ** 2;
/** Size of something that is pressed at 0, springs back and rests at 1; `x` runs 0..1. */
export const punch = (x: number, dip = 0.2) => (x < 0.12 ? 1 - dip * io(x / 0.12) : 1 - dip * Math.exp(-5 * (x - 0.12)) * cos(12 * (x - 0.12)) * (1 - part(x, 0.8, 1)));
/** For lines that draw themselves on but are never gone, not even on the first frame: how pale the finished line is, and how far the fresh ink on it has come, both 0..1. Repeats every `d` seconds, or happens once when `d` is 0. */
export const inking = (t: number, long = 0.66, d = 3): Pt => { const x = d ? frac(t / d) * d : t; return [part(x, 0, 0.12), io(part(x, 0.06, 0.06 + long))]; };
/** `k` for things that count or fill up. The first frame is what the editor shows while it is paused, so there they stand at their end. */
export const upTo = (t: number, k: number) => (t < 0.02 ? 1 : k);
/** Size of something that lands at 0: it starts a little small, so that the first frame shows it already, and springs to 1. */
export const land = (t: number, long = 0.36, from = 0.8) => mix(from, 1, soft(part(t, 0, long)));
/** A rubber stamp hits the paper at 0: [how dark the ink is, its size, how far it still shakes]. */
export const hit = (t: number): [dark: number, size: number, shake: number] => { const u = out(part(t, 0, 0.16)); return [0.72 + 0.24 * u, 1.06 - 0.06 * u, 1.6 * Math.exp(-9 * t) * sin(t * 55)]; };
/** A knock that dies away: 1 at the start of every `d` seconds. */
export const beat = (t: number, d: number, k = 5) => Math.exp(-frac(t / d) * d * k);

/* ---------------------------------------------------------------- colours */

export const INK = '#2b1d3f', RED = '#ff3b4e', ORANGE = '#ff8a1f', YELLOW = '#ffcf2e', GREEN = '#1fb56c', BLUE = '#2f7bff', SKY = '#3ec6ff', PURPLE = '#8a4bff', PINK = '#ff5fa2', CREAM = '#fff6e3', GOLD = '#f2b632', BROWN = '#8a5a34';
const rgb = (h: string): number[] => {
  const s = h.replace('#', ''), v = s.length < 6 ? s.slice(0, 3).replace(/./g, '$&$&') : s.slice(0, 6), n = parseInt(v, 16);
  return Number.isNaN(n) ? [136, 136, 136] : [n >> 16, (n >> 8) & 255, n & 255];
};
export const blend = (a: string, b: string, k: number) => { const p = rgb(a), q = rgb(b); return `#${p.map((v, i) => Math.round(clamp(mix(v, q[i], k), 0, 255)).toString(16).padStart(2, '0')).join('')}`; };
export const lite = (h: string, k = 0.35) => blend(h, '#ffffff', k);
export const dark = (h: string, k = 0.35) => blend(h, '#1a0833', k);
export const fade = (h: string, a: number) => `rgba(${rgb(h).join(',')},${a})`;
/** True for colours that need dark letters. */
export const pale = (h: string) => { const [r, g, b] = rgb(h); return r * 0.3 + g * 0.59 + b * 0.11 > 170; };

/* ---------------------------------------------------------------- letters */

/** The one weight in which the stickers use each family; STICKER_FONTS is made from this. */
export const FONTS = { tnjoy: 800, baloo: 800, nupuram: 900, kutty: 700, dyuthi: 400, chilanka: 400, manjari: 700, poppins: 900, anton: 400, bangers: 400, fredoka: 700, pacifico: 400, 'permanent-marker': 400 };
export type FontId = keyof typeof FONTS;
const REST = '"k-manjari","Noto Sans Malayalam","Apple Color Emoji","Noto Color Emoji","Segoe UI Emoji",sans-serif';
/** Malayalam partner of the Latin families, for when somebody types Malayalam into them. */
const PAL: Partial<Record<FontId, FontId>> = { poppins: 'baloo', anton: 'tnjoy', bangers: 'tnjoy', fredoka: 'baloo', pacifico: 'chilanka', 'permanent-marker': 'nupuram' };
/** The font for `ctx.font`. Asks for the file as well, so that a sticker that is drawn too early gets its letters a moment later. */
const css = (f: FontId, px: number, text: string) => { const l = [f, ...helpersOf(f, needsOf(text))]; for (const id of l) requestFont(id, FONTS[f]); return `${FONTS[f]} ${px}px ${l.map((id) => `"k-${id}",`).join('')}${REST}`; };
const family = (text: string, f: FontId): FontId => (/[\u0d00-\u0d7f]/.test(text) && PAL[f]) || f;

export interface Word {
  x?: number; y?: number; /** Room for the letters with their outline. */ w: number; h: number; font?: FontId;
  /** A colour, or a function that makes a gradient between the edges of the letters. */
  fill?: string | ((top: number, bottom: number, left: number, right: number) => Paint); line?: string; lw?: number;
  /** Solid sides below the letters. */ deep?: number; deepCol?: string;
  /** Most lines the words may be broken into. */ lines?: number; /** Largest letter size. */ max?: number; skew?: number;
  /** -1 starts the words at `x`, 1 ends them there. */ side?: number;
  /** Take the letter size that these words would get, for words that change. */ as?: string;
}
/** Letters of a string as they are read: emojis, Malayalam vowel signs and joined letters stay whole. */
export const glyphs = (s: string, spaces = false): string[] => {
  const S = (Intl as { Segmenter?: new (l?: string, o?: object) => { segment(s: string): Iterable<{ segment: string }> } }).Segmenter, r: string[] = [];
  for (const x of S ? [...new S('ml', { granularity: 'grapheme' }).segment(s)].map((g) => g.segment) : Array.from(s)) { const last = r[r.length - 1]; if (last?.endsWith('\u0d4d') || /^[\u0d02\u0d03\u0d3e-\u0d4d\u0d57\u0d62\u0d63\u200d\ufe0f]/.test(x)) r[r.length - 1] = (last ?? '') + x; else r.push(x); }
  return spaces ? r : r.filter((x) => x.trim());
};
interface Laid { lines: string[]; size: number; w: number; up: number; down: number; lead: number }

function lay(c: Ctx, text: string, o: Word, font: FontId): Laid {
  c.font = css(font, 100, text);
  const words = text.trim().split(/\s+/), width = (s: string) => { const m = c.measureText(s); return max(m.actualBoundingBoxLeft + m.actualBoundingBoxRight, 1); };
  let best: Laid | null = null; const all = width(words.join(' '));
  for (let n = 1; n <= min(o.lines ?? 1, words.length); n++) {
    let rows: string[] = [];
    for (let cap = all / n; ; cap *= 1.09) { rows = ['']; for (const w of words) { const last = rows[rows.length - 1], next = last ? `${last} ${w}` : w; if (last && c.measureText(next).width > cap) rows.push(w); else rows[rows.length - 1] = next; } if (rows.length <= n) break; }
    const M = rows.map((r) => c.measureText(r)), gap = 12 + (o.line ? (60 * (o.lw ?? 5) * n) / o.h : 0), lead = max(66, ...M.slice(1).map((m, i) => M[i].actualBoundingBoxDescent + m.actualBoundingBoxAscent + gap)), w = max(...rows.map(width)), up = M[0].actualBoundingBoxAscent, down = M[M.length - 1].actualBoundingBoxDescent, h = max(up + down + lead * (rows.length - 1), 40), size = min(o.w / w, o.h / h, (o.max ?? 999) / 100);
    if (!best || size > best.size * 1.06) best = { lines: rows, size, w, up, down, lead };
  }
  return best!;
}

/* ---------------------------------------------------------------- shapes */

const known = new Map<string, Path2D>();
const svg = (d: string) => { let p = known.get(d); if (!p) known.set(d, (p = new Path2D(d))); return p; };

export const circle = (x: number, y: number, r: number): Shape => (c) => { c.moveTo(x + max(r, 0), y); c.arc(x, y, max(r, 0), 0, TAU); };
export const oval = (x: number, y: number, rx: number, ry: number, a = 0): Shape => (c) => { c.moveTo(x + cos(a) * rx, y + sin(a) * rx); c.ellipse(x, y, max(rx, 0), max(ry, 0), a, 0, TAU); };
export const arc = (x: number, y: number, r: number, a: number, b: number): Shape => (c) => { c.moveTo(x + cos(a) * r, y + sin(a) * r); c.arc(x, y, max(r, 0), a, b, b < a); };
/** Rounded box around its centre. */
export const box = (x: number, y: number, w: number, h: number, r = 0): Shape => (c) => {
  const a = x - w / 2, b = y - h / 2, k = max(0, min(r, w / 2, h / 2)); c.moveTo(a + k, b); c.arcTo(a + w, b, a + w, b + h, k); c.arcTo(a + w, b + h, a, b + h, k); c.arcTo(a, b + h, a, b, k); c.arcTo(a, b, a + w, b, k); c.closePath();
};
/** Closed shape through points, corners rounded by `r`. */
export const poly = (p: Pt[], r = 0): Shape => (c) => {
  const n = p.length; if (!r) { p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); return; }
  c.moveTo((p[n - 1][0] + p[0][0]) / 2, (p[n - 1][1] + p[0][1]) / 2); for (let i = 0; i < n; i++) { const q = p[(i + 1) % n]; c.arcTo(p[i][0], p[i][1], (p[i][0] + q[0]) / 2, (p[i][1] + q[1]) / 2, r); } c.closePath();
};
export const line = (...p: Pt[]): Shape => (c) => p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
/** Star or gear: `n` points between the radii `R` and `r`. */
export const star = (n: number, R: number, r: number, soft = 0, turn = 0, x = 0, y = 0): Shape => poly(Array.from({ length: n * 2 }, (_, i) => { const a = (i / (n * 2)) * TAU - PI / 2 + turn, k = i % 2 ? r : R; return [x + cos(a) * k, y + sin(a) * k] as Pt; }), soft);
/** Four-pointed twinkle. */
export const twinkle = (x: number, y: number, r: number, k = 0.16): Shape => (c) => { c.moveTo(x, y - r); c.quadraticCurveTo(x + r * k, y - r * k, x + r, y); c.quadraticCurveTo(x + r * k, y + r * k, x, y + r); c.quadraticCurveTo(x - r * k, y + r * k, x - r, y); c.quadraticCurveTo(x - r * k, y - r * k, x, y - r); c.closePath(); };
/** Heart about 2 * s wide around its middle. */
export const heart = (x: number, y: number, s: number): Shape => (c) => { c.moveTo(x, y + s * 0.92); c.bezierCurveTo(x - s * 0.55, y + s * 0.5, x - s * 1.02, y + s * 0.12, x - s * 1.02, y - s * 0.32); c.bezierCurveTo(x - s * 1.02, y - s * 0.98, x - s * 0.24, y - s * 1.08, x, y - s * 0.46); c.bezierCurveTo(x + s * 0.24, y - s * 1.08, x + s * 1.02, y - s * 0.98, x + s * 1.02, y - s * 0.32); c.bezierCurveTo(x + s * 1.02, y + s * 0.12, x + s * 0.55, y + s * 0.5, x, y + s * 0.92); c.closePath(); };
/** Comic burst that fills a box of 2 * rx by 2 * ry; `deep` is how far the points reach in, 0..1. */
export const burst = (n: number, rx: number, ry: number, deep = 0.3, seed = 1): Shape => poly(Array.from({ length: n * 2 }, (_, i) => { const a = ((i + (rnd(seed + i) - 0.5) * 0.5) / (n * 2)) * TAU, k = i % 2 ? 1 - deep * (0.8 + 0.4 * rnd(seed + i * 3)) : 1 - 0.16 * rnd(seed + i * 7); return [cos(a) * rx * k, sin(a) * ry * k] as Pt; }));
/** Edge of a cloud: `n` round bumps, set at equal distances along an ellipse, that stand out by `fat`. */
export const puffs = (x: number, y: number, rx: number, ry: number, n: number, turn = 0, fat = 0.64, seed = 3): Shape => (c) => {
  const N = 72, len = [0]; for (let i = 1; i <= N; i++) len.push(len[i - 1] + hypot((cos((i / N) * TAU) - cos(((i - 1) / N) * TAU)) * rx, (sin((i / N) * TAU) - sin(((i - 1) / N) * TAU)) * ry));
  const p = Array.from({ length: n }, (_, k): Pt => { const s = frac((k + turn + 0.34 * (rnd(seed + k) - 0.5)) / n) * len[N]; let i = 1; while (len[i] < s) i++; const a = ((i - 1 + (s - len[i - 1]) / (len[i] - len[i - 1])) / N) * TAU; return [x + cos(a) * rx, y + sin(a) * ry]; });
  c.moveTo(...p[0]); p.forEach(([ax, ay], i) => { const [bx, by] = p[(i + 1) % n], dx = bx - ax, dy = by - ay; c.bezierCurveTo(ax + dy * fat - dx * 0.1, ay - dx * fat - dy * 0.1, bx + dy * fat + dx * 0.1, by - dx * fat + dy * 0.1, bx, by); }); c.closePath();
};

/** Smooth line through points, cut into `n` pieces of the same length. */
export const smooth = (p: Pt[], n = 60): Pt[] => {
  const q: Pt[] = []; for (let i = 0; i < p.length - 1; i++) { const a = p[max(i - 1, 0)], b = p[i], c = p[i + 1], d = p[min(i + 2, p.length - 1)]; for (let k = 0; k < 20; k++) { const u = k / 20, f = (j: 0 | 1) => 0.5 * (2 * b[j] + (c[j] - a[j]) * u + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * u * u + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * u ** 3); q.push([f(0), f(1)]); } } q.push(p[p.length - 1]);
  const len = [0]; for (let i = 1; i < q.length; i++) len.push(len[i - 1] + hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1])); let j = 1; return Array.from({ length: n + 1 }, (_, i): Pt => { const s = (i / n) * len[len.length - 1]; while (j < q.length - 1 && len[j] < s) j++; const f = clamp((s - len[j - 1]) / (len[j] - len[j - 1] || 1)); return [mix(q[j - 1][0], q[j][0], f), mix(q[j - 1][1], q[j][1], f)]; });
};
/** Points along a function of 0..1. */
export const curve = (f: (u: number) => Pt, n = 40): Pt[] => Array.from({ length: n + 1 }, (_, i) => f(i / n));
/** Brush stroke along points, from `a` to `b` (0..1), `w` wide; the width may change along the way. */
export const brush = (p: Pt[], a: number, b: number, w: number | ((u: number) => number)): Shape => (c) => {
  if (b - a < 0.004) return; const n = p.length - 1, wd = typeof w === 'number' ? () => w : w, m = max(2, Math.ceil((b - a) * n * 1.2)), L: Pt[] = [], R: Pt[] = [];
  const at = (u: number): Pt => { const k = clamp(u, 0, 1) * n, i = min(floor(k), n - 1), f = k - i; return [mix(p[i][0], p[i + 1][0], f), mix(p[i][1], p[i + 1][1], f)]; };
  for (let i = 0; i <= m; i++) { const u = mix(a, b, i / m), [x, y] = at(u), [x0, y0] = at(u - 0.012), [x1, y1] = at(u + 0.012), d = hypot(x1 - x0, y1 - y0) || 1, h = wd(u) / 2; L.push([x - ((y1 - y0) / d) * h, y + ((x1 - x0) / d) * h]); R.push([x + ((y1 - y0) / d) * h, y - ((x1 - x0) / d) * h]); }
  const s = at(a), e = at(b), g = Math.atan2(R[0][0] - L[0][0], L[0][1] - R[0][1]), h = Math.atan2(R[m][0] - L[m][0], L[m][1] - R[m][1]); c.moveTo(...L[0]); for (const q of L) c.lineTo(...q); c.arc(...e, max(wd(b) / 2, 0.01), h + PI / 2, h - PI / 2, true); for (let i = m; i >= 0; i--) c.lineTo(...R[i]); c.arc(...s, max(wd(a) / 2, 0.01), g - PI / 2, g + PI / 2, true); c.closePath();
};

/* ---------------------------------------------------------------- pen */

export class Pen {
  /** Width of the edge that is being laid down, 0 while the picture itself is painted. */
  edge = 0; tone = '#fff'; private k = 1;
  constructor(readonly c: Ctx) {}
  private go(s: Shape, how: 'fill' | 'stroke') { const { c } = this; if (typeof s === 'string') c[how](svg(s)); else { c.beginPath(); s(c); c[how](); } }
  fill(s: Shape, paint: Paint, ink?: Paint, lw = 2.2): this {
    const { c } = this;
    if (this.edge) { c.fillStyle = c.strokeStyle = this.tone; c.lineWidth = (ink ? lw : 0) + (this.edge * 2) / this.k; this.go(s, 'stroke'); this.go(s, 'fill'); return this; }
    if (ink) { c.strokeStyle = ink; c.lineWidth = lw; this.go(s, 'stroke'); }
    c.fillStyle = paint; this.go(s, 'fill');
    if (ink) { c.lineWidth = lw * 0.5; this.go(s, 'stroke'); }
    return this;
  }
  line(s: Shape, paint: Paint, lw = 2.2): this { const { c } = this; c.strokeStyle = this.edge ? this.tone : paint; c.lineWidth = lw + (this.edge * 2) / this.k; this.go(s, 'stroke'); return this; }
  /** Details that lie inside a finished shape: left out of the edge. */
  dot(s: Shape, paint: Paint): this { if (!this.edge) { this.c.fillStyle = paint; this.go(s, 'fill'); } return this; }
  hair(s: Shape, paint: Paint, lw = 1.4): this { if (!this.edge) { this.c.strokeStyle = paint; this.c.lineWidth = lw; this.go(s, 'stroke'); } return this; }
  /** Paints `art` only where `s` is. */
  inside(s: Shape, art: (p: Pen) => void): this { if (!this.edge) { const { c } = this; c.save(); if (typeof s === 'string') c.clip(svg(s)); else { c.beginPath(); s(c); c.clip(); } art(this); c.restore(); } return this; }
  /** Moves, turns and scales everything drawn by `art`. */
  at(x: number, y: number, turn: number, k: number, art: (p: Pen) => void): this { const { c } = this, was = this.k; if (k <= 0.001) return this; c.save(); c.translate(x, y); if (turn) c.rotate(turn); if (k !== 1) c.scale(k, k); this.k *= k; art(this); this.k = was; c.restore(); return this; }
  /** Squash and stretch around a point. */
  warp(x: number, y: number, sx: number, sy: number, art: (p: Pen) => void): this { const { c } = this; if (abs(sx) < 0.01 || abs(sy) < 0.01) return this; c.save(); c.translate(x, y); c.scale(sx, sy); art(this); c.restore(); return this; }
  /** Thins the white edge of `art`, for things that shrink away. */
  slim(k: number, art: (p: Pen) => void): this { const was = this.edge; if (was) this.edge = max(was * clamp(k), 0.01); art(this); this.edge = was; return this; }
  see(a: number, art: (p: Pen) => void): this { const { c } = this; if (a <= 0.01) return this; const was = c.globalAlpha; c.globalAlpha = was * min(a, 1); art(this); c.globalAlpha = was; return this; }
  down(y0: number, y1: number, ...cols: string[]): Paint { return this.grad(this.c.createLinearGradient(0, y0, 0, y1), cols); }
  across(x0: number, x1: number, ...cols: string[]): Paint { return this.grad(this.c.createLinearGradient(x0, 0, x1, 0), cols); }
  slant(x0: number, y0: number, x1: number, y1: number, ...cols: string[]): Paint { return this.grad(this.c.createLinearGradient(x0, y0, x1, y1), cols); }
  glow(x: number, y: number, r: number, ...cols: string[]): Paint { return this.grad(this.c.createRadialGradient(x, y, 0, x, y, max(r, 0.01)), cols); }
  private grad(g: CanvasGradient, cols: string[]) { cols.forEach((k, i) => g.addColorStop(cols.length > 1 ? i / (cols.length - 1) : 0, k)); return g; }

  /** Words that always fit their room; small letters get a thinner outline. Returns the half width and half height they take. */
  word(text: string, o: Word): Pt {
    const { c } = this, s = text.trim(); if (!s) return [0, 0];
    let lw = o.line ? o.lw ?? 5 : 0, deep = o.deep ?? 0; const font = family(s, o.font ?? 'tnjoy'), L = lay(c, o.as?.trim() || s, { ...o, w: o.w - lw, h: o.h - lw - deep }, font), k = L.size; lw = min(lw, k * 27); deep = min(deep, k * 22);
    const H = (L.up + L.down + L.lead * (L.lines.length - 1)) * k, top = -(H + deep) / 2; if (o.as?.trim()) L.lines = [s];
    c.save(); c.translate((o.x ?? 0) - ((o.side ?? 0) * (L.w * k + lw)) / 2, o.y ?? 0); if (o.skew) c.transform(1, 0, o.skew, 1, 0, 0); c.scale(k, k); c.font = css(font, 100, s); c.direction = leftward(s) ? 'rtl' : 'ltr'; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    let real = 0; const each = (how: 'fillText' | 'strokeText' | Put, dy: number) => L.lines.forEach((r, i) => { const m = c.measureText(r), a = m.actualBoundingBoxLeft, b = m.actualBoundingBoxRight, x = (a - b) / 2 + ((o.side ?? 0) * (L.w - a - b)) / 2, y = top / k + dy / k + L.up + i * L.lead; real = max(real, a + b); if (typeof how === 'string') c[how](r, x, y); else how(r, x, y); });
    if (this.edge) { c.strokeStyle = c.fillStyle = this.tone; c.lineWidth = (lw + (this.edge * 2) / this.k) / k; for (let d = 0; d <= deep; d += 2) each('strokeText', d); each('fillText', 0); }
    else {
      const side = o.deepCol ?? o.line ?? INK; if (deep) { c.strokeStyle = c.fillStyle = side; c.lineWidth = lw / k; for (let d = deep; d > 0; d -= lw ? 1.2 : 0.8) each(lw ? 'strokeText' : 'fillText', d); }
      if (lw) { c.strokeStyle = o.line!; c.lineWidth = lw / k; each('strokeText', 0); }
      const f = o.fill ?? '#fff'; dyed(c, typeof f === 'function' ? f(top / k, (top + H) / k, -L.w / 2, L.w / 2) : f, [-L.w / 2 - 40, top / k - 40, L.w + 80, H / k + 80], (put) => each(put, 0));
    }
    c.restore(); return [(real * k + lw) / 2, (H + lw + deep) / 2];
  }
  /** One line of words whose letters move by themselves: `move` gives the shift, turn and scale of letter `i` of `n`; `cols` colours them in turn. */
  dance(text: string, o: Word, move: (i: number, n: number) => [dx: number, dy: number, turn?: number, k?: number], cols?: string[]): void {
    const { c } = this, s = text.trim(); if (!s) return; let lw = o.line ? o.lw ?? 5 : 0, deep = o.deep ?? 0; const font = family(s, o.font ?? 'tnjoy'), L = lay(c, s, { ...o, lines: 1, w: o.w - lw, h: o.h - lw - deep }, font), k = L.size; lw = min(lw, k * 27); deep = min(deep, k * 22);
    const rtl = leftward(s); c.save(); c.direction = rtl ? 'rtl' : 'ltr'; c.textAlign = 'left';
    const m = c.measureText(s), x0 = (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2, half = (L.up + L.down) / 2, base = (L.up - L.down) / 2, list: { g: string; x: number; w: number }[] = [];
    let n = 0; if (rtl) { // the first letter stands on the right, and letters that hang together move together
      for (const q of s.split(/(\s+)/)) for (const { s: g } of hasRtl(q) ? pieces(q) : [{ s: q }]) { const w = c.measureText(g).width; if (g.trim()) list.push({ g, x: n + w / 2, w }); n += w; }
      for (const l of list) l.x = x0 + n - l.x;
    } else for (const g of glyphs(s, true)) { const a = c.measureText(s.slice(0, n)).width, b = c.measureText(s.slice(0, (n += g.length))).width; if (g.trim()) list.push({ g, x: x0 + (a + b) / 2, w: b - a }); }
    c.translate(o.x ?? 0, (o.y ?? 0) - deep / 2); if (o.skew) c.transform(1, 0, o.skew, 1, 0, 0); c.scale(k, k); c.textBaseline = 'alphabetic'; const way = list.map((_, i) => move(i, list.length));
    const each = (how: 'fillText' | 'strokeText', dy: number, paint?: (i: number) => Paint) => list.forEach((l, i) => { const [x, y, a = 0, z = 1] = way[i]; if (z <= 0) return; c.save(); c.translate(l.x + x / k, (y + dy) / k); if (a) c.rotate(a); c.scale(z, z); if (paint) dyed(c, paint(i), [-l.w / 2 - 40, -half - 40, l.w + 80, half * 2 + 80], (put) => put(l.g, -l.w / 2, base)); else c[how](l.g, -l.w / 2, base); c.restore(); });
    if (this.edge) { c.strokeStyle = this.tone; c.lineWidth = (lw + (this.edge * 2) / this.k) / k; for (let d = 0; d <= deep; d += 2) each('strokeText', d); }
    else {
      c.strokeStyle = c.fillStyle = o.deepCol ?? o.line ?? INK; c.lineWidth = lw / k; for (let d = deep; d > 0; d -= lw ? 1.2 : 0.8) each(lw ? 'strokeText' : 'fillText', d); if (lw) { c.strokeStyle = o.line!; each('strokeText', 0); }
      const f = o.fill ?? '#fff', g = cols?.map((h) => this.down(-half, half, lite(h, 0.5), h, dark(h, 0.08))); each('fillText', 0, (i) => (g ? g[i % g.length] : typeof f === 'function' ? f(-half, half, -list[i].w / 2, list[i].w / 2) : f));
    }
    c.restore();
  }
}

/** Counts up to the number inside `text`, in the way that it is written; 0..1. */
export const count = (text: string, k: number) => text.replace(/\d[\d,]*(\.\d+)?/, (m, d: string | undefined) => { const v = +m.replace(/,/g, '') * k, n = d ? d.length - 1 : 0; return m.includes(',') ? v.toLocaleString('en-IN', { minimumFractionDigits: n, maximumFractionDigits: n }) : v.toFixed(n); });

/* ---------------------------------------------------------------- stickers */

export type Art = (p: Pen, t: number, o: Opt) => void;
export type Draw = StickerDef['draw'];
/** Cut out of vinyl: a white edge `w` wide with a thin grey lower side, then the picture. The art runs three times. */
export const cut = (w: number, art: Art, edge = '#ffffff', side = '#cfc6dc'): Draw => (c, t, o) => { const p = new Pen(c); p.edge = w; p.tone = side; c.save(); c.translate(0, 1.1); art(p, t, o); c.restore(); p.tone = edge; art(p, t, o); p.edge = 0; art(p, t, o); };
/** Just the picture. */
export const plain = (art: Art): Draw => (c, t, o) => art(new Pen(c), t, o);

/** Collects the stickers of one category. */
export function shelf(cat: string) {
  const list: StickerDef[] = [];
  /** `fit` makes the whole drawing smaller, to leave room for what moves. */
  const add = (id: string, name: string, ml: string, draw: Draw, { fit = 1, ...o }: Partial<StickerDef> & { fit?: number } = {}) => {
    list.push({ id, name, ml, cat, anim: true, draw: (c, t, v) => { c.save(); c.lineJoin = c.lineCap = 'round'; if (fit !== 1) c.scale(fit, fit); draw(c, t, v); c.restore(); }, ...o });
  };
  return { list, add };
}
