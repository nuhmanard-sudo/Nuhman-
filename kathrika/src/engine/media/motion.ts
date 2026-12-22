/** Measures movement in footage: plain arithmetic on small grey pictures, no trained models. */

/** Brightness 0..255. */
export interface Grey { w: number; h: number; px: Float32Array }
export type Pt = [x: number, y: number];

export function greyOf(rgba: ArrayLike<number>, w: number, h: number): Grey {
  const px = new Float32Array(w * h);
  for (let i = 0, j = 0; i < px.length; i++, j += 4) px[i] = rgba[j] * 0.299 + rgba[j + 1] * 0.587 + rgba[j + 2] * 0.114;
  return { w, h, px };
}
function half(g: Grey): Grey {
  const w = g.w >> 1, h = g.h >> 1, px = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = 2 * y * g.w + 2 * x; px[y * w + x] = (g.px[i] + g.px[i + 1] + g.px[i + g.w] + g.px[i + g.w + 1]) / 4; }
  return { w, h, px };
}
/** The picture and smaller copies of it, so large moves are found on the small ones first. */
export function pyramid(g: Grey, levels = 4): Grey[] {
  const out = [g];
  while (out.length < levels && Math.min(out[out.length - 1].w, out[out.length - 1].h) >= 48) out.push(half(out[out.length - 1]));
  return out;
}
function at(g: Grey, x: number, y: number): number {
  x = x < 0 ? 0 : x > g.w - 1.001 ? g.w - 1.001 : x; y = y < 0 ? 0 : y > g.h - 1.001 ? g.h - 1.001 : y;
  const i = x | 0, j = y | 0, f = x - i, q = y - j, k = j * g.w + i, p = g.px;
  return (p[k] * (1 - f) + p[k + 1] * f) * (1 - q) + (p[k + g.w] * (1 - f) + p[k + g.w + 1] * f) * q;
}

/** The point of each grid cell that is easiest to follow: detail in both directions. */
export function corners(g: Grey, cols: number, rows: number, [x0, y0, x1, y1]: readonly number[] = [0, 0, g.w, g.h]): Pt[] {
  const out: Pt[] = [], cw = (x1 - x0) / cols, ch = (y1 - y0) / rows, R = 2;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    let best = 6, bx = -1, by = -1;
    const xa = Math.max(R + 2, x0 + c * cw), xb = Math.min(g.w - R - 3, x0 + (c + 1) * cw), ya = Math.max(R + 2, y0 + r * ch), yb = Math.min(g.h - R - 3, y0 + (r + 1) * ch), step = Math.max(1, Math.round(Math.min(cw, ch) / 8));
    for (let y = Math.ceil(ya); y < yb; y += step) for (let x = Math.ceil(xa); x < xb; x += step) {
      let a = 0, b = 0, d = 0;
      for (let v = -R; v <= R; v++) for (let u = -R; u <= R; u++) { const k = (y + v) * g.w + x + u, gx = (g.px[k + 1] - g.px[k - 1]) / 2, gy = (g.px[k + g.w] - g.px[k - g.w]) / 2; a += gx * gx; b += gx * gy; d += gy * gy; }
      const e = ((a + d) / 2 - Math.sqrt(((a - d) / 2) ** 2 + b * b)) / 25; // the weaker of the two directions counts
      if (e > best) { best = e; bx = x; by = y; }
    }
    if (bx >= 0) out.push([bx, by]);
  }
  return out;
}

/** Follows points from one picture into the next (Lucas and Kanade, from the small copies up). `err` is the mean difference in brightness, Infinity when lost. */
export function follow(a: Grey[], b: Grey[], pts: Pt[], r = 7, guess?: Pt): { x: number; y: number; err: number }[] {
  const n = (2 * r + 1) ** 2, I = new Float32Array(n), X = new Float32Array(n), Y = new Float32Array(n);
  return pts.map(([px, py]) => {
    const top = Math.min(a.length, b.length) - 1;
    let dx = (guess?.[0] ?? 0) / 2 ** top, dy = (guess?.[1] ?? 0) / 2 ** top, err = Infinity;
    for (let l = top; l >= 0; l--) {
      const A = a[l], B = b[l], x = px / 2 ** l, y = py / 2 ** l;
      let xx = 0, xy = 0, yy = 0, k = 0;
      for (let v = -r; v <= r; v++) for (let u = -r; u <= r; u++, k++) {
        I[k] = at(A, x + u, y + v);
        const gx = (X[k] = (at(A, x + u + 1, y + v) - at(A, x + u - 1, y + v)) / 2), gy = (Y[k] = (at(A, x + u, y + v + 1) - at(A, x + u, y + v - 1)) / 2);
        xx += gx * gx; xy += gx * gy; yy += gy * gy;
      }
      const det = xx * yy - xy * xy;
      if (det < 1e-3 * n * n) { if (!l) err = Infinity; if (l) { dx *= 2; dy *= 2; } continue; }
      for (let it = 0; it < 12; it++) {
        let ex = 0, ey = 0, e = 0;
        k = 0;
        for (let v = -r; v <= r; v++) for (let u = -r; u <= r; u++, k++) { const d = I[k] - at(B, x + u + dx, y + v + dy); ex += d * X[k]; ey += d * Y[k]; e += Math.abs(d); }
        const sx = (yy * ex - xy * ey) / det, sy = (xx * ey - xy * ex) / det;
        dx += sx; dy += sy; err = e / n;
        if (sx * sx + sy * sy < 4e-4) break;
      }
      if (l) { dx *= 2; dy *= 2; }
    }
    const x = px + dx, y = py + dy;
    return { x, y, err: x < 0 || y < 0 || x > a[0].w - 1 || y > a[0].h - 1 || !Number.isFinite(dx + dy) ? Infinity : err };
  });
}

/** x' = zoom · turn(x) + shift */
export interface Move { a: number; b: number; tx: number; ty: number; kept: number }
const fit = (from: Pt[], to: Pt[], use: number[]): Move | null => {
  let cx = 0, cy = 0, dx = 0, dy = 0;
  for (const i of use) { cx += from[i][0]; cy += from[i][1]; dx += to[i][0]; dy += to[i][1]; }
  const n = use.length;
  cx /= n; cy /= n; dx /= n; dy /= n;
  let a = 0, b = 0, s = 0;
  for (const i of use) { const x = from[i][0] - cx, y = from[i][1] - cy, u = to[i][0] - dx, v = to[i][1] - dy; a += x * u + y * v; b += x * v - y * u; s += x * x + y * y; }
  if (s < 1e-6) return null;
  a /= s; b /= s;
  return { a, b, tx: dx - a * cx + b * cy, ty: dy - b * cx - a * cy, kept: n };
};
/** Shift, turn and zoom that most points agree on. Things that move on their own are left out. */
export function fitMove(from: Pt[], to: Pt[], slack = 1): Move | null {
  const n = from.length;
  if (n < 6) return null;
  let best: number[] = [], seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 90; k++) {
    const i = Math.floor(rnd() * n), j = Math.floor(rnd() * n);
    if (i === j || Math.hypot(from[i][0] - from[j][0], from[i][1] - from[j][1]) < 12) continue;
    const m = fit(from, to, [i, j]);
    if (!m) continue;
    const ok: number[] = [];
    for (let q = 0; q < n; q++) { const ex = m.a * from[q][0] - m.b * from[q][1] + m.tx - to[q][0], ey = m.b * from[q][0] + m.a * from[q][1] + m.ty - to[q][1]; if (ex * ex + ey * ey < slack * slack) ok.push(q); }
    if (ok.length > best.length) best = ok;
  }
  return best.length >= Math.max(5, n * 0.3) ? fit(from, to, best) : null;
}

/* ------------------------------------------------------------------ whole clips */

/** What one pass over the footage finds, frame by frame. Shifts are fractions of the picture, turns radians, light 0..255, change 0..1. */
export interface Track { from: number; to: number; t: Float32Array; dx: Float32Array; dy: Float32Array; rot: Float32Array; light: Float32Array; diff: Float32Array }

/** Takes the pictures in order and builds a Track. */
export class Meter {
  private t: number[] = []; private dx: number[] = []; private dy: number[] = []; private rot: number[] = []; private light: number[] = []; private diff: number[] = [];
  private last: Grey[] | null = null;
  private bins: Float32Array | null = null;
  constructor(private move: boolean) {}
  add(g: Grey, t: number) {
    const now = this.move ? pyramid(g) : [g], n = g.px.length, bins = new Float32Array(32);
    let sum = 0, d = 0, change = 0;
    const old = this.last?.[0].px;
    for (let i = 0; i < n; i++) { const v = g.px[i]; sum += v; bins[(v / 8) & 31]++; if (old) d += Math.abs(v - old[i]); }
    if (this.bins) { for (let i = 0; i < 32; i++) change += Math.abs(bins[i] - this.bins[i]); change = 0.5 * (change / n / 2) + 0.5 * Math.min(1, d / n / 70); }
    let x = 0, y = 0, r = 0;
    if (this.move && this.last && change < 0.3) {
      const pts = corners(this.last[0], g.w >= g.h ? 10 : 7, g.w >= g.h ? 7 : 10), to = follow(this.last, now, pts), a: Pt[] = [], b: Pt[] = [];
      to.forEach((q, i) => { if (q.err < 16) { a.push(pts[i]); b.push([q.x, q.y]); } });
      const m = fitMove(a, b);
      if (m) { const cx = (g.w - 1) / 2, cy = (g.h - 1) / 2; r = Math.atan2(m.b, m.a); x = (m.a * cx - m.b * cy + m.tx - cx) / g.w; y = (m.b * cx + m.a * cy + m.ty - cy) / g.h; }
    }
    this.t.push(t); this.dx.push(x); this.dy.push(y); this.rot.push(r); this.light.push(sum / n); this.diff.push(change);
    this.last = now; this.bins = bins;
  }
  done(from: number, to: number): Track { const f = (a: number[]) => Float32Array.from(a); return { from, to, t: f(this.t), dx: f(this.dx), dy: f(this.dy), rot: f(this.rot), light: f(this.light), diff: f(this.diff) }; }
}

/** Smooth line through values over time: a small straight line is fitted around every point, so a steady movement is kept right up to both ends. */
export function soften(v: ArrayLike<number>, t: ArrayLike<number>, sigma: number): Float32Array {
  const n = v.length, out = new Float32Array(n);
  for (let i = 0, lo = 0; i < n; i++) {
    while (t[lo] < t[i] - sigma * 3) lo++;
    let s = 0, w = 0, sd = 0, wd = 0, wdd = 0;
    for (let j = lo; j < n && t[j] <= t[i] + sigma * 3; j++) { const d = (t[j] - t[i]) / sigma, k = Math.exp(-d * d / 2); s += v[j] * k; w += k; sd += v[j] * k * d; wd += k * d; wdd += k * d * d; }
    const det = w * wdd - wd * wd;
    out[i] = det > 1e-6 * w * w ? (s * wdd - sd * wd) / det : s / w;
  }
  return out;
}

export interface Steady { t: Float32Array; x: Float32Array; y: Float32Array; rot: Float32Array; zoom: number }
/** Seconds the camera path is averaged over, and how far the picture may be enlarged to hide its edges. */
const LEVELS: Record<1 | 2 | 3, [number, number]> = { 1: [0.3, 1.09], 2: [0.7, 1.18], 3: [1.4, 1.32] };
/** Zoom that keeps the edges out of sight for one shift and turn. */
const needs = (x: number, y: number, r: number, asp: number) => {
  const c = Math.cos(r), s = Math.abs(Math.sin(r));
  return Math.max((c + s / asp) / Math.max(0.2, 1 - 2 * Math.abs(x)), (c + s * asp) / Math.max(0.2, 1 - 2 * Math.abs(y)));
};
/** Where to look in each frame so that the picture glides instead of shaking. */
export function steadyPath(k: Track, level: 1 | 2 | 3, asp: number): Steady {
  const n = k.t.length, [sigma, most] = LEVELS[level], X = new Float64Array(n), Y = new Float64Array(n), R = new Float64Array(n);
  for (let i = 1; i < n; i++) { X[i] = X[i - 1] + k.dx[i]; Y[i] = Y[i - 1] + k.dy[i]; R[i] = R[i - 1] + k.rot[i]; }
  const sx = soften(X, k.t, sigma), sy = soften(Y, k.t, sigma), sr = soften(R, k.t, sigma), x = new Float32Array(n), y = new Float32Array(n), rot = new Float32Array(n), give = new Float32Array(n).fill(1);
  for (let i = 0; i < n; i++) {
    const turn = sr[i] - R[i], c = Math.cos(-turn), s = Math.sin(-turn), mx = (sx[i] - X[i]) * asp, my = sy[i] - Y[i]; // in units of the height, so turning is right
    x[i] = -(c * mx - s * my) / asp; y[i] = -(s * mx + c * my); rot[i] = -turn;
    while (give[i] > 0.02 && needs(x[i] * give[i], y[i] * give[i], rot[i] * give[i], asp) > most) give[i] *= 0.94;
  }
  // where the shake is too strong to hide, hold back smoothly around that place instead of in one frame
  const hold = new Float32Array(n);
  for (let i = 0, lo = 0; i < n; i++) { while (k.t[lo] < k.t[i] - 0.35) lo++; let m = 1; for (let j = lo; j < n && k.t[j] <= k.t[i] + 0.35; j++) m = Math.min(m, give[j]); hold[i] = m; }
  const g = soften(hold, k.t, 0.12);
  let zoom = 1.015;
  for (let i = 0; i < n; i++) { const f = Math.min(g[i], give[i]); x[i] *= f; y[i] *= f; rot[i] *= f; zoom = Math.max(zoom, needs(x[i], y[i], rot[i], asp)); }
  return { t: k.t, x, y, rot, zoom: Math.min(zoom, most * 1.01) };
}
/** Index and share for reading a value between two frames. */
export function between(t: ArrayLike<number>, x: number): [number, number] {
  const n = t.length;
  if (n < 2 || x <= t[0]) return [0, 0];
  if (x >= t[n - 1]) return [n - 2, 1];
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (t[m] <= x) lo = m; else hi = m; }
  return [lo, (x - t[lo]) / Math.max(1e-6, t[hi] - t[lo])];
}
/** Brightness each frame should be multiplied with so that flickering light evens out. */
export function evenLight(k: Track): Float32Array { const s = soften(k.light, k.t, 0.45); return s.map((v, i) => Math.max(0.5, Math.min(2, v / Math.max(1, k.light[i])))); }

/** Places where one shot changes to the next. A higher `sense` (0..1) finds softer changes. */
export function findCuts(t: ArrayLike<number>, diff: ArrayLike<number>, sense = 0.5): number[] {
  const n = t.length, out: number[] = [], least = 0.34 - sense * 0.24;
  for (let i = 1; i < n; i++) {
    const d = diff[i];
    if (d < least) continue;
    const near: number[] = [];
    let top = true;
    for (let j = Math.max(1, i - 12); j <= Math.min(n - 1, i + 12); j++) if (j !== i) { near.push(diff[j]); if (Math.abs(j - i) <= 4 && (diff[j] > d || (diff[j] === d && j < i))) top = false; }
    near.sort((a, b) => a - b);
    // fast movement changes many frames in a row; a cut stands alone
    if (top && d > 2.6 * (near[Math.floor(near.length * 0.6)] ?? 0) && (!out.length || t[i] - out[out.length - 1] > 0.25)) out.push(t[i]);
  }
  return out;
}

/* ------------------------------------------------------------------ following one thing */

const N = 24;
/** The inside of a box as an even grid of numbers with mean 0 and length 1. */
function patchOf(g: Grey, cx: number, cy: number, w: number, h: number, out = new Float32Array(N * N)): Float32Array {
  let m = 0, s = 0;
  for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) m += out[k] = at(g, cx + ((i + 0.5) / N - 0.5) * w, cy + ((j + 0.5) / N - 0.5) * h);
  m /= N * N;
  for (let k = 0; k < out.length; k++) { out[k] -= m; s += out[k] * out[k]; }
  s = Math.sqrt(s) || 1;
  for (let k = 0; k < out.length; k++) out[k] /= s;
  return out;
}
const alike = (a: Float32Array, b: Float32Array) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

export interface Found { x: number; y: number; w: number; h: number; sure: number }
/** Follows whatever lies in a box: its points show the move, and a remembered picture of it keeps it from drifting away. */
export class Follower {
  private last: Grey[];
  private keep: Float32Array; private first: Float32Array; private tmp = new Float32Array(N * N);
  private vx = 0; private vy = 0;
  constructor(g: Grey, private box: { x: number; y: number; w: number; h: number }) {
    this.last = pyramid(g);
    this.first = patchOf(g, box.x, box.y, box.w, box.h);
    this.keep = this.first.slice();
  }
  next(g: Grey): Found {
    const now = pyramid(g), { box } = this, W0 = box.w, pts: Pt[] = [], K = 9;
    for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) pts.push([box.x + ((i + 0.5) / K - 0.5) * box.w * 0.86, box.y + ((j + 0.5) / K - 0.5) * box.h * 0.86]);
    const r = Math.max(3, Math.min(7, Math.round(Math.min(box.w, box.h) / 7))), to = follow(this.last, now, pts, r), back = follow(now, this.last, to.map((q) => [q.x, q.y] as Pt), r);
    const good = to.flatMap((q, i) => (q.err < 26 && back[i].err < 26 && Math.hypot(back[i].x - pts[i][0], back[i].y - pts[i][1]) < 1 ? [i] : []));
    let { x, y, w, h } = box, moved = false;
    if (good.length >= 8) {
      const ratio: number[] = [];
      for (let a = 0; a < good.length; a += 2) for (let b = a + 1; b < good.length; b += 3) { const i = good[a], j = good[b], d = Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]); if (d > 4) ratio.push(Math.hypot(to[i].x - to[j].x, to[i].y - to[j].y) / d); }
      const k = ratio.length > 5 ? Math.max(0.92, Math.min(1.08, median(ratio))) : 1, mx = median(good.map((i) => pts[i][0])), my = median(good.map((i) => pts[i][1]));
      x = median(good.map((i) => to[i].x)) + (x - mx) * k; y = median(good.map((i) => to[i].y)) + (y - my) * k; w *= k; h *= k; moved = true;
    } else { x += this.vx; y += this.vy; }
    // look around that place for the best likeness
    const look = (x0: number, y0: number, reach: number, step: number) => {
      let bs = -1, bx = x0, by = y0;
      for (let v = -reach; v <= reach; v += step) for (let u = -reach; u <= reach; u += step) { const p = patchOf(g, x0 + u, y0 + v, w, h, this.tmp), s = 0.6 * alike(p, this.keep) + 0.4 * alike(p, this.first) - Math.hypot(u, v) * 0.0012; if (s > bs) { bs = s; bx = x0 + u; by = y0 + v; } }
      return [bx, by, bs];
    };
    let [bx, by, sure] = look(x, y, 2, 1);
    if (!moved || sure < 0.45) { const s = Math.max(3, Math.round(Math.min(w, h) / 8)), f = look(x, y, Math.min(90, Math.max(w, h) * 1.2), s), e = look(f[0], f[1], s, 1); if (e[2] > Math.max(sure, 0.5)) [bx, by, sure] = e; }
    if (sure > 0.42) { if (moved && Math.hypot(bx - x, by - y) < 2.9) { x += (bx - x) * 0.35; y += (by - y) * 0.35; } else { x = bx; y = by; } } else if (!moved) { x = box.x; y = box.y; w = W0; h = box.h; }
    x = Math.max(0, Math.min(g.w, x)); y = Math.max(0, Math.min(g.h, y));
    this.vx = (x - box.x) * 0.6; this.vy = (y - box.y) * 0.6;
    this.box = { x, y, w, h };
    if (sure > 0.75) { const p = patchOf(g, x, y, w, h, this.tmp); for (let i = 0; i < p.length; i++) this.keep[i] = this.keep[i] * 0.94 + p[i] * 0.06; }
    this.last = now;
    return { ...this.box, sure };
  }
}
