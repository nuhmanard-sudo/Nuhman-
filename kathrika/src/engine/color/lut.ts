/**
 * Colour grading. Everything that depends only on a pixel's own colour (exposure, HSL, curves, wheels, filters, .cube
 * files) is baked into a single 33-point 3D LUT, so the GPU does one lookup however many controls are in use.
 */
import type { Adjust, CurvePts, HslBand } from '../model';
import { clamp } from '../model';

export interface Recipe extends Adjust {
  /** Channel weights for black and white. */
  mono?: [number, number, number];
  /** Shadow and highlight tints: colour, strength 0..1. */
  split?: { sh?: [string, number]; hi?: [string, number]; mid?: [string, number] };
  /** 3x3 channel mixer, row by row. */
  mix?: number[];
  /** Gradient map from dark to light. */
  map?: string[];
  /** How much of the gradient map is used, 0..1. */
  mapAmt?: number;
}

export interface LutData { size: number; data: Float32Array }

type RGB = Float32Array;
type Op = (c: RGB) => void;

export const LUT_N = 33;
const LUM = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const toLin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGam = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);

export function hex(h: string): [number, number, number] {
  const s = h.replace('#', '');
  const f = s.length < 6 ? s.split('').map((c) => c + c).join('') : s;
  return [parseInt(f.slice(0, 2), 16) / 255, parseInt(f.slice(2, 4), 16) / 255, parseInt(f.slice(4, 6), 16) / 255];
}
export const hexA = (h: string): [number, number, number, number] => {
  const s = h.replace('#', '');
  return [...hex(h), s.length === 8 ? parseInt(s.slice(6, 8), 16) / 255 : 1];
};
export const toHex = (c: ArrayLike<number>): string => '#' + [c[0], c[1], c[2]].map((v) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, '0')).join('');

export function rgb2hsl(r: number, g: number, b: number): [number, number, number] {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (d < 1e-6) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1) + 1e-6);
  const h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, Math.min(1, s), l];
}
export function hsl2rgb(h: number, s: number, l: number): [number, number, number] {
  h = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [r + m, g + m, b + m];
}

/** Smooth curve through the points that never overshoots (monotone cubic). */
export function curveFn(pts: CurvePts): (x: number) => number {
  const p = [...pts].sort((a, b) => a[0] - b[0]);
  const n = p.length;
  if (n < 2) return (x) => x;
  const d = p.slice(1).map((q, i) => (q[1] - p[i][1]) / Math.max(1e-6, q[0] - p[i][0]));
  const m = p.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])));
  return (x) => {
    if (x <= p[0][0]) return p[0][1];
    if (x >= p[n - 1][0]) return p[n - 1][1];
    let i = 0;
    while (x > p[i + 1][0]) i++;
    const h = p[i + 1][0] - p[i][0], t = (x - p[i][0]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * p[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * p[i + 1][1] + (t3 - t2) * h * m[i + 1];
  };
}

export const HSL_BANDS: { id: HslBand; hue: number; color: string }[] = [
  { id: 'red', hue: 0, color: '#f0483e' }, { id: 'orange', hue: 30, color: '#f08a2c' }, { id: 'yellow', hue: 58, color: '#ecc92f' },
  { id: 'green', hue: 120, color: '#46b04a' }, { id: 'aqua', hue: 180, color: '#2fb7b7' }, { id: 'blue', hue: 225, color: '#3d78e8' },
  { id: 'purple', hue: 275, color: '#8b54dc' }, { id: 'magenta', hue: 320, color: '#dd4aa6' },
];

const on = (v: number | undefined): v is number => !!v;

/** The adjustments as a list of small steps. Only controls that are in use cost anything. */
function steps(a: Recipe): Op[] {
  const ops: Op[] = [];
  const n = (k: number | undefined) => (k ?? 0) / 100;

  if (on(a.exp) || on(a.temp) || on(a.tint)) {
    const ev = 2 ** (n(a.exp) * 1.6), t = n(a.temp), q = n(a.tint);
    let r = ev * (1 + 0.34 * t + 0.1 * q), g = ev * (1 - 0.02 * Math.abs(t) - 0.16 * q), b = ev * (1 - 0.36 * t + 0.1 * q);
    const k = ev / LUM(r, g, b); // warming must not brighten
    r *= k; g *= k; b *= k;
    const roll = (x: number) => (x <= 0.8 ? x : 0.8 + 0.2 * (1 - Math.exp(-(x - 0.8) / 0.2))); // soft shoulder keeps skies from clipping
    const soft = ev > 1.001;
    ops.push((c) => {
      const f = soft ? roll : (x: number) => x;
      c[0] = toGam(clamp(f(toLin(c[0]) * r), 0, 1)); c[1] = toGam(clamp(f(toLin(c[1]) * g), 0, 1)); c[2] = toGam(clamp(f(toLin(c[2]) * b), 0, 1));
    });
  }
  if (on(a.hi) || on(a.sh) || on(a.wh) || on(a.bl)) {
    const hi = n(a.hi), sh = n(a.sh), wh = n(a.wh), bl = n(a.bl);
    ops.push((c) => {
      const l = LUM(c[0], c[1], c[2]);
      const d = sh * 0.34 * l ** 0.6 * (1 - smooth(0.1, 0.65, l)) * 1.4 + hi * 0.3 * smooth(0.4, 0.95, l) * (hi > 0 ? 1 - l * 0.6 : 1)
        + wh * 0.22 * smooth(0.55, 1, l) + bl * 0.2 * (1 - smooth(0, 0.45, l));
      const k = l > 0.02 ? (l + d) / l : 1;
      // scale where there is colour, shift where there is almost none
      const w = smooth(0.02, 0.2, l);
      for (let i = 0; i < 3; i++) c[i] = clamp(lin(c[i] + d, c[i] * k, w), 0, 1);
    });
  }
  if (on(a.bri)) { const g = 2 ** (-n(a.bri) * 0.9); ops.push((c) => { for (let i = 0; i < 3; i++) c[i] = c[i] ** g; }); }
  if (on(a.con)) {
    const k = n(a.con);
    ops.push((c) => {
      for (let i = 0; i < 3; i++) {
        const x = c[i];
        c[i] = k > 0 ? lin(x, x < 0.5 ? 0.5 * (2 * x) ** (1 + k * 1.3) : 1 - 0.5 * (2 - 2 * x) ** (1 + k * 1.3), 1) : 0.5 + (x - 0.5) * (1 + k * 0.7);
      }
    });
  }
  if (a.wheels) {
    const w = (k: 'lift' | 'gamma' | 'gain') => {
      const [x, y, l] = a.wheels![k] ?? [0, 0, 0];
      const ang = Math.atan2(y, x), r = Math.min(1, Math.hypot(x, y));
      const [cr, cg, cb] = hsl2rgb((ang * 180) / Math.PI, 1, 0.5);
      const m = (cr + cg + cb) / 3;
      return [(cr - m) * r + l, (cg - m) * r + l, (cb - m) * r + l];
    };
    const L = w('lift'), G = w('gamma'), K = w('gain');
    ops.push((c) => {
      for (let i = 0; i < 3; i++) {
        let x = c[i] * (1 + K[i] * 0.6);
        x += L[i] * 0.28 * (1 - x);
        c[i] = clamp(x, 0, 1) ** (2 ** (-G[i] * 1.1));
      }
    });
  }
  if (a.curves) {
    const { m, r, g, b } = a.curves;
    const lut = (p?: CurvePts) => {
      if (!p || (p.length === 2 && p[0][0] === 0 && p[0][1] === 0 && p[1][0] === 1 && p[1][1] === 1)) return null;
      const f = curveFn(p), t = new Float32Array(1025);
      for (let i = 0; i <= 1024; i++) t[i] = clamp(f(i / 1024), 0, 1);
      return (x: number) => t[Math.round(clamp(x, 0, 1) * 1024)];
    };
    const M = lut(m), chan = [lut(r), lut(g), lut(b)];
    ops.push((c) => { for (let i = 0; i < 3; i++) { if (M) c[i] = M(c[i]); const f = chan[i]; if (f) c[i] = f(c[i]); } });
  }
  if (on(a.sat) || on(a.vib) || on(a.hue)) {
    const s = 1 + n(a.sat) * (n(a.sat) > 0 ? 1.2 : 1), v = n(a.vib), h = (n(a.hue) * Math.PI);
    const cs = Math.cos(h), sn = Math.sin(h);
    ops.push((c) => {
      let [r, g, b] = c;
      if (h) { // rotation around the grey axis, keeping luma
        const y = 0.299 * r + 0.587 * g + 0.114 * b, i = 0.596 * r - 0.274 * g - 0.322 * b, q = 0.211 * r - 0.523 * g + 0.312 * b;
        const i2 = i * cs - q * sn, q2 = i * sn + q * cs;
        r = y + 0.956 * i2 + 0.621 * q2; g = y - 0.272 * i2 - 0.647 * q2; b = y - 1.106 * i2 + 1.703 * q2;
      }
      const l = LUM(r, g, b), mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      const skin = r > g && g > b ? 0.45 : 1; // vibrance goes easy on skin tones
      const k = Math.max(0, s + v * (v > 0 ? (1 - (mx - mn)) * 1.1 * skin : 1 - (mx - mn) * 0.4));
      c[0] = clamp(l + (r - l) * k, 0, 1); c[1] = clamp(l + (g - l) * k, 0, 1); c[2] = clamp(l + (b - l) * k, 0, 1);
    });
  }
  if (a.hsl && Object.keys(a.hsl).length) {
    const bands = HSL_BANDS.map((b) => ({ hue: b.hue, v: a.hsl![b.id] ?? [0, 0, 0] }));
    ops.push((c) => {
      const [h, s, l] = rgb2hsl(c[0], c[1], c[2]);
      if (s < 0.01) return;
      let i = bands.length - 1;
      for (let k = 0; k < bands.length; k++) if (h < bands[k].hue) { i = k - 1; break; }
      const A = bands[(i + bands.length) % bands.length], B = bands[(i + 1) % bands.length];
      const span = (B.hue - A.hue + 360) % 360 || 360;
      const t = smooth(0, 1, ((h - A.hue + 360) % 360) / span);
      const w = smooth(0, 0.18, s);
      const dh = lin(A.v[0], B.v[0], t) * 0.36 * w, ds = (lin(A.v[1], B.v[1], t) / 100) * w, dl = (lin(A.v[2], B.v[2], t) / 100) * w * s;
      const out = hsl2rgb(h + dh, clamp(s * (1 + ds * (ds > 0 ? 1.1 : 1)), 0, 1), clamp(l + dl * 0.32 * (dl > 0 ? 1 - l * 0.4 : 1), 0, 1));
      c[0] = out[0]; c[1] = out[1]; c[2] = out[2];
    });
  }
  if (a.mix) { const m = a.mix; ops.push((c) => { const [r, g, b] = c; for (let i = 0; i < 3; i++) c[i] = clamp(m[i * 3] * r + m[i * 3 + 1] * g + m[i * 3 + 2] * b, 0, 1); }); }
  if (a.mono) { const [x, y, z] = a.mono, s = x + y + z || 1; ops.push((c) => { const v = clamp((c[0] * x + c[1] * y + c[2] * z) / s, 0, 1); c[0] = c[1] = c[2] = v; }); }
  if (a.map) {
    const cs = a.map.map(hex), k = a.mapAmt ?? 1;
    ops.push((c) => {
      const l = clamp(LUM(c[0], c[1], c[2]), 0, 1) * (cs.length - 1), i = Math.min(cs.length - 2, Math.floor(l)), t = l - i;
      for (let j = 0; j < 3; j++) c[j] = lin(c[j], lin(cs[i][j], cs[i + 1][j], t), k);
    });
  }
  if (a.split) {
    const part = (p: [string, number] | undefined) => { if (!p) return null; const q = hex(p[0]), m = LUM(...q); return { d: q.map((v) => (v - m) * p[1]) }; };
    const S = part(a.split.sh), H = part(a.split.hi), D = part(a.split.mid);
    ops.push((c) => {
      const l = LUM(c[0], c[1], c[2]);
      const ws = (1 - smooth(0, 0.6, l)) * (0.35 + 0.65 * smooth(0, 0.12, l)), wh = smooth(0.4, 1, l) * (1 - 0.35 * smooth(0.85, 1, l)), wm = 1 - Math.abs(2 * l - 1);
      for (let i = 0; i < 3; i++) c[i] = clamp(c[i] + (S ? S.d[i] * ws : 0) + (H ? H.d[i] * wh : 0) + (D ? D.d[i] * wm : 0), 0, 1);
    });
  }
  if (on(a.fade)) { const f = n(a.fade); ops.push((c) => { for (let i = 0; i < 3; i++) c[i] = c[i] * (1 - f * 0.3) + f * 0.17; }); }
  return ops;
}
const lin = (a: number, b: number, t: number) => a + (b - a) * t;

function sample(l: LutData, c: RGB) {
  const { size: n, data: d } = l, m = n - 1;
  const x = clamp(c[0], 0, 1) * m, y = clamp(c[1], 0, 1) * m, z = clamp(c[2], 0, 1) * m;
  const x0 = Math.min(m - 1, Math.floor(x)), y0 = Math.min(m - 1, Math.floor(y)), z0 = Math.min(m - 1, Math.floor(z));
  const fx = x - x0, fy = y - y0, fz = z - z0;
  const at = (i: number, j: number, k: number, ch: number) => d[((z0 + k) * n * n + (y0 + j) * n + x0 + i) * 3 + ch];
  const out = [0, 0, 0];
  for (let ch = 0; ch < 3; ch++) {
    const a = lin(lin(at(0, 0, 0, ch), at(1, 0, 0, ch), fx), lin(at(0, 1, 0, ch), at(1, 1, 0, ch), fx), fy);
    const b = lin(lin(at(0, 0, 1, ch), at(1, 0, 1, ch), fx), lin(at(0, 1, 1, ch), at(1, 1, 1, ch), fx), fy);
    out[ch] = lin(a, b, fz);
  }
  c[0] = out[0]; c[1] = out[1]; c[2] = out[2];
}

const f32 = new Float32Array(1), i32 = new Int32Array(f32.buffer);
/** Half float for values in 0..1. */
function half(v: number): number {
  f32[0] = v;
  const x = i32[0], e = (x >> 23) & 0xff;
  if (e < 103) return 0;
  if (e < 113) return ((x & 0x7fffff) | 0x800000) >> (126 - e);
  return ((e - 112) << 10) | ((x >> 13) & 0x3ff);
}

export interface Grade { adj?: Adjust; filter?: { r: Recipe; amt: number }; lut?: { data: LutData; amt: number } }

export const hasPointwise = (a: Recipe | undefined): boolean =>
  !!a && Object.entries(a).some(([k, v]) => v && !['sharp', 'clar', 'dehaze', 'vig', 'grain', 'glow'].includes(k) && (typeof v !== 'object' || Object.keys(v).length > 0));

/** Works out a table in small steps, so that it can be done while something is playing. */
export function* baking(g: Grade, n = LUT_N): Generator<void, Uint16Array, void> {
  const out = new Uint16Array(n * n * n * 4);
  const pre = g.adj ? steps(g.adj) : [], fil = g.filter ? steps(g.filter.r) : [];
  const c = new Float32Array(3), k = new Float32Array(3);
  const one = half(1);
  let o = 0;
  for (let b = 0; b < n; b++, yield) for (let gg = 0; gg < n; gg++) for (let r = 0; r < n; r++) {
    c[0] = r / (n - 1); c[1] = gg / (n - 1); c[2] = b / (n - 1);
    for (const f of pre) f(c);
    if (g.filter) {
      k.set(c);
      for (const f of fil) f(k);
      for (let i = 0; i < 3; i++) c[i] = lin(c[i], k[i], g.filter.amt);
    }
    if (g.lut) {
      k.set(c);
      sample(g.lut.data, k);
      for (let i = 0; i < 3; i++) c[i] = lin(c[i], k[i], g.lut.amt);
    }
    out[o++] = half(clamp(c[0], 0, 1)); out[o++] = half(clamp(c[1], 0, 1)); out[o++] = half(clamp(c[2], 0, 1)); out[o++] = one;
  }
  return out;
}
export function bake(g: Grade, n = LUT_N): Uint16Array { return finish(baking(g, n)); }
export function finish<T>(job: Generator<void, T, void>): T { for (;;) { const r = job.next(); if (r.done) return r.value; } }

/** Colour of a single pixel after grading. Used for swatches and tests. */
export function gradeColor(g: Grade, rgb: [number, number, number]): [number, number, number] {
  const c = Float32Array.from(rgb);
  for (const f of g.adj ? steps(g.adj) : []) f(c);
  if (g.filter) { const k = c.slice(); for (const f of steps(g.filter.r)) f(k); for (let i = 0; i < 3; i++) c[i] = lin(c[i], k[i], g.filter.amt); }
  if (g.lut) { const k = c.slice(); sample(g.lut.data, k); for (let i = 0; i < 3; i++) c[i] = lin(c[i], k[i], g.lut.amt); }
  return [c[0], c[1], c[2]];
}

/** Reads Adobe/Resolve .cube files: a cube, a 1D table, or a cube with a 1D table in front that every colour goes through first. */
export function parseCube(text: string): LutData {
  let size = 0, one = 0;
  let lo = [0, 0, 0], hi = [1, 1, 1];
  const v: number[] = [], range: Record<string, number[]> = {}, nums = (l: string[]) => l.slice(0, 3).map((x) => +x.replace(',', '.')); // some programs write 0,5 for 0.5
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    if (!line) continue;
    const p = line.split(/\s+/);
    if (p[0] === 'LUT_3D_SIZE') size = +p[1];
    else if (p[0] === 'LUT_1D_SIZE') one = +p[1];
    else if (p[0] === 'DOMAIN_MIN') lo = nums(p.slice(1));
    else if (p[0] === 'DOMAIN_MAX') hi = nums(p.slice(1));
    else if (/^LUT_[13]D_INPUT_RANGE$/.test(p[0])) range[p[0][4]] = nums(p.slice(1));
    else if (/^[-+.\d]/.test(p[0]) && p.length >= 3) { const row = nums(p); if (row.every(Number.isFinite)) v.push(...row); }
  }
  const cube = size ** 3, front = one && v.length > cube * 3 ? one : 0, within = (n: 1 | 3) => (range[n]?.[1] > range[n]?.[0] ? range[n] : undefined), from = (n: 1 | 3) => { const r = within(n); if (r) { lo = Array(3).fill(r[0]); hi = Array(3).fill(r[1]); } };
  const curve: Op = (c) => {
    for (let i = 0; i < 3; i++) {
      const x = clamp((c[i] - lo[i]) / (hi[i] - lo[i]), 0, 1) * (one - 1), k = Math.min(one - 2, Math.floor(x));
      c[i] = lin(v[k * 3 + i], v[(k + 1) * 3 + i], x - k);
    }
  };
  if (size && v.length >= (front + cube) * 3 && size <= 129) {
    const src: LutData = { size, data: Float32Array.from(v.slice(front * 3, (front + cube) * 3)) };
    if (front) {
      from(1);
      const [a, b] = within(3) ?? [0, 1];
      return resample((c) => { curve(c); for (let i = 0; i < 3; i++) c[i] = (c[i] - a) / (b - a); sample(src, c); });
    }
    from(3);
    if (lo.every((x) => x === 0) && hi.every((x) => x === 1) && size <= 65) return src;
    return resample((c) => { for (let i = 0; i < 3; i++) c[i] = (c[i] - lo[i]) / (hi[i] - lo[i]); sample(src, c); });
  }
  if (one && !size && v.length >= one * 3) { from(1); return resample(curve); }
  throw new Error('bad-cube');
}

export function resample(f: Op, n = LUT_N): LutData {
  const data = new Float32Array(n ** 3 * 3), c = new Float32Array(3);
  let o = 0;
  for (let b = 0; b < n; b++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++) {
    c[0] = r / (n - 1); c[1] = g / (n - 1); c[2] = b / (n - 1);
    f(c);
    data[o++] = c[0]; data[o++] = c[1]; data[o++] = c[2];
  }
  return { size: n, data };
}

/* ------------------------------------------------------------------ automatic correction */

/** From this opacity on a point counts as part of the picture. */
export const SEEN = 200;
/** What `autoAdjust` sets. */
const AUTO = ['exp', 'wh', 'bl', 'con', 'sh', 'vib', 'temp', 'tint'] as const;

/** RGBA pixels -> slider values that balance the picture. Of the present values only those stay that are not set here. */
export function autoAdjust(px: Uint8Array | Uint8ClampedArray, was: Adjust = {}): Adjust {
  const hist = new Uint32Array(256);
  let sr = 0, sg = 0, sb = 0, n = 0, satSum = 0;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < SEEN) continue;
    const r = px[i], g = px[i + 1], b = px[i + 2], l = LUM(r, g, b) | 0;
    hist[l]++; n++;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    satSum += mx ? (mx - mn) / mx : 0;
    if (l > 25 && l < 235 && mx - mn < 90) { sr += r; sg += g; sb += b; }
  }
  if (!n) return was;
  const pct = (q: number) => { let s = 0; for (let i = 0; i < 256; i++) { s += hist[i]; if (s >= n * q) return i / 255; } return 1; };
  const p2 = pct(0.02), p50 = pct(0.5), p98 = pct(0.98), sat = satSum / n;
  const a: Adjust = { ...was };
  for (const k of AUTO) delete a[k];
  const put = (k: (typeof AUTO)[number], v: number, lim: number) => { const r = Math.round(clamp(v, -lim, lim)); if (Math.abs(r) >= 2) a[k] = r; };
  put('exp', clamp(Math.log2(0.46 / clamp(p50, 0.12, 0.9)) * 34, -45, 45), 45);
  put('wh', (0.95 - p98) * 110, 55);
  put('bl', (0.03 - p2) * 160, 50);
  put('con', (0.72 - (p98 - p2)) * 45 + 6, 30);
  put('sh', p50 < 0.35 ? (0.35 - p50) * 90 : 0, 35);
  put('vib', (0.38 - sat) * 70, 30);
  const m = (sr + sg + sb) / 3 || 1;
  if (m > 1) {
    put('temp', ((sb - sr) / m) * 62, 40);
    put('tint', ((sg - (sr + sb) / 2) / m) * 80, 25);
  }
  return a;
}

/** Transfers the overall colour of `ref` onto `src` (mean and spread in an opponent colour space), as a LUT. */
export function matchLut(src: Uint8Array | Uint8ClampedArray, ref: Uint8Array | Uint8ClampedArray): LutData {
  const opp = (r: number, g: number, b: number): [number, number, number] => [LUM(r, g, b), (r - g) * 0.7 + (r - b) * 0.15, (r + g) / 2 - b];
  const back = (l: number, p: number, q: number): [number, number, number] => {
    // solve for r,g,b from: L, P=.85r-.7g-.15b, Q=.5r+.5g-b
    const A = [[0.2126, 0.7152, 0.0722], [0.85, -0.7, -0.15], [0.5, 0.5, -1]], y = [l, p, q];
    const det = (m: number[][]) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
    const D = det(A);
    return [0, 1, 2].map((i) => det(A.map((row, r) => row.map((v, c) => (c === i ? y[r] : v)))) / D) as [number, number, number];
  };
  const stats = (px: ArrayLike<number>) => {
    const s = [0, 0, 0], q = [0, 0, 0];
    let n = 0;
    for (let i = 0; i < px.length; i += 4) { if (px[i + 3] < SEEN) continue; const o = opp(px[i] / 255, px[i + 1] / 255, px[i + 2] / 255); n++; for (let k = 0; k < 3; k++) { s[k] += o[k]; q[k] += o[k] * o[k]; } }
    if (!n) throw new Error('empty');
    return { m: s.map((v) => v / n), d: q.map((v, k) => Math.sqrt(Math.max(1e-5, v / n - (s[k] / n) ** 2))) };
  };
  const a = stats(src), b = stats(ref);
  const k = a.d.map((d, i) => clamp(b.d[i] / d, i ? 0.4 : 0.6, i ? 2.2 : 1.6));
  return resample((c) => {
    const o = opp(c[0], c[1], c[2]).map((v, i) => (v - a.m[i]) * k[i] + b.m[i]);
    const r = back(o[0], o[1], o[2]);
    for (let i = 0; i < 3; i++) c[i] = clamp(r[i], 0, 1);
  });
}
