/** Arithmetic on masks: sizes, clean edges, the deepest points, comparing. Numbers from 0 (behind) to 1 (what is cut out), row by row. */
import { clamp } from '../model';

export type Pt = [x: number, y: number];
export const ramp = (x: number, a: number, b: number) => { const t = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a); return t * t * (3 - 2 * t); };
export const each = (m: Float32Array, f: (v: number, i: number) => number): Float32Array => { const o = new Float32Array(m.length); for (let i = 0; i < o.length; i++) o[i] = f(m[i], i); return o; };

/** Which numbers, and how much of each, make up every number of a longer or shorter row. */
function shares(from: number, to: number, a: number, b: number): { at: Int32Array; n: number; k: Float32Array } {
  const s = (b - a) / to, r = Math.max(1, s), n = Math.ceil(2 * r), at = new Int32Array(to * n), k = new Float32Array(to * n);
  for (let i = 0; i < to; i++) {
    const c = a + (i + 0.5) * s - 0.5, lo = Math.ceil(c - r + 1e-9);
    let sum = 0;
    for (let j = 0; j < n; j++) { const w = Math.max(0, 1 - Math.abs(lo + j - c) / r); k[i * n + j] = w; at[i * n + j] = clamp(lo + j, 0, from - 1); sum += w; }
    for (let j = 0; j < n; j++) k[i * n + j] /= sum;
  }
  return { at, n, k };
}
/** Another size, or only the part `[x0, y0, x1, y1]` of it. Averages when things get smaller. `skip`: numbers per point of the source, of which the first `ch` (1 or 3) are taken. */
export function resize(src: ArrayLike<number>, sw: number, sh: number, w: number, h: number, ch: 1 | 3 = 1, skip: number = ch, part: readonly number[] = [0, 0, sw, sh], scale = 1): Float32Array {
  const X = shares(sw, w, part[0], part[2]), Y = shares(sh, h, part[1], part[3]), y0 = Y.at[0], y1 = Y.at[Y.at.length - 1] + 1, row = w * ch, { n, k: kx } = X;
  const mid = new Float32Array(row * (y1 - y0)), out = new Float32Array(row * h), ax = X.at.map((v) => v * skip);
  for (let y = y0; y < y1; y++) {
    const from = y * sw * skip;
    let o = (y - y0) * row, q = 0;
    if (ch === 1) for (let x = 0; x < w; x++) { let s = 0; for (let j = 0; j < n; j++, q++) s += kx[q] * src[from + ax[q]]; mid[o++] = s * scale; }
    else for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0;
      for (let j = 0; j < n; j++, q++) { const k = kx[q], i = from + ax[q]; r += k * src[i]; g += k * src[i + 1]; b += k * src[i + 2]; }
      mid[o] = r * scale; mid[o + 1] = g * scale; mid[o + 2] = b * scale; o += 3;
    }
  }
  for (let y = 0; y < h; y++) for (let j = 0; j < Y.n; j++) {
    const k = Y.k[y * Y.n + j], from = (Y.at[y * Y.n + j] - y0) * row, to = y * row;
    if (k) for (let x = 0; x < row; x++) out[to + x] += k * mid[from + x];
  }
  return out;
}

let row = new Float32Array(0), col = new Float64Array(0);
/** Average over a square of 2r+1 points. The same time for every `r`. */
export function blurBox(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const out = new Float32Array(w * h), k = 1 / (2 * r + 1);
  if (row.length < w * h) row = new Float32Array(w * h);
  if (col.length < w) col = new Float64Array(w);
  const mid = row, s = col, far = w - r - 1;
  for (let y = 0; y < h; y++) {
    const o = y * w, first = src[o], last = src[o + w - 1];
    let t = first * (r + 1);
    for (let x = 1; x <= r; x++) t += x < w ? src[o + x] : last;
    for (let x = 0; x < w; x++) { mid[o + x] = t * k; t += (x < far ? src[o + x + r + 1] : last) - (x > r ? src[o + x - r] : first); }
  }
  for (let x = 0; x < w; x++) s[x] = mid[x] * (r + 1);
  for (let y = 1; y <= r; y++) { const o = Math.min(y, h - 1) * w; for (let x = 0; x < w; x++) s[x] += mid[o + x]; }
  for (let y = 0; y < h; y++) {
    const o = y * w, a = Math.min(y + r + 1, h - 1) * w, b = Math.max(y - r, 0) * w;
    for (let x = 0; x < w; x++) { const t = s[x]; out[o + x] = t * k; s[x] = t + mid[a + x] - mid[b + x]; }
  }
  return out;
}

/**
 * Pulls the edge of a mask to the edges of the picture (guided filter with a colour guide, He, Sun and Tang 2010).
 * `px`: four bytes for every point. The sums are done on a picture half as large, which looks the same and takes a quarter of the time.
 */
export function guided(px: Uint8ClampedArray, m: Float32Array, w: number, h: number, r: number, eps: number): Float32Array {
  const sw = Math.max(2, w >> 1), sh = Math.max(2, h >> 1), n = sw * sh, q = Math.max(1, Math.round(r / 2)), blur = (x: Float32Array) => blurBox(x, sw, sh, q);
  const s = resize(px, w, h, sw, sh, 3, 4, undefined, 1 / 255), p = resize(m, w, h, sw, sh), f: Float32Array[] = Array.from({ length: 12 }, () => new Float32Array(n)), [R, G, B, rr, rg, rb, gg, gb, bb, rp, gp, bp] = f;
  for (let i = 0, j = 0; i < n; i++, j += 3) {
    const x = s[j], y = s[j + 1], z = s[j + 2], v = p[i];
    R[i] = x; G[i] = y; B[i] = z; rr[i] = x * x; rg[i] = x * y; rb[i] = x * z; gg[i] = y * y; gb[i] = y * z; bb[i] = z * z; rp[i] = x * v; gp[i] = y * v; bp[i] = z * v;
  }
  const [mr, mg, mb, xx, xy, xz, yy, yz, zz, xp, yp, zp, mp] = [...f, p].map(blur), k = [new Float32Array(n), new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  for (let i = 0; i < n; i++) {
    const x = mr[i], y = mg[i], z = mb[i], v = mp[i];
    const A = xx[i] - x * x + eps, D = xy[i] - x * y, E = xz[i] - x * z, F = yy[i] - y * y + eps, H = yz[i] - y * z, K = zz[i] - z * z + eps, u = xp[i] - x * v, o = yp[i] - y * v, t = zp[i] - z * v;
    const c0 = F * K - H * H, c1 = E * H - D * K, c2 = D * H - E * F, d = 1 / (A * c0 + D * c1 + E * c2);
    const k0 = (c0 * u + c1 * o + c2 * t) * d, k1 = (c1 * u + (A * K - E * E) * o + (D * E - A * H) * t) * d, k2 = (c2 * u + (D * E - A * H) * o + (A * F - D * D) * t) * d;
    k[0][i] = k0; k[1][i] = k1; k[2][i] = k2; k[3][i] = v - k0 * x - k1 * y - k2 * z;
  }
  const [a, b, c, d] = k.map(blur), out = new Float32Array(w * h), X = shares(sw, w, 0, sw), Y = shares(sh, h, 0, sh);
  // the four pictures of factors are made large again on the way
  for (let y = 0, i = 0; y < h; y++) {
    const u = Y.at[y * 2] * sw, v = Y.at[y * 2 + 1] * sw, ku = Y.k[y * 2], kv = Y.k[y * 2 + 1];
    for (let x = 0; x < w; x++, i++) {
      const l = X.at[x * 2], o = X.at[x * 2 + 1], kl = X.k[x * 2], ko = X.k[x * 2 + 1], e = kl * ku, g = ko * ku, j = kl * kv, z = ko * kv, i0 = u + l, i1 = u + o, i2 = v + l, i3 = v + o, q4 = i * 4;
      const t = ((a[i0] * e + a[i1] * g + a[i2] * j + a[i3] * z) * px[q4] + (b[i0] * e + b[i1] * g + b[i2] * j + b[i3] * z) * px[q4 + 1] + (c[i0] * e + c[i1] * g + c[i2] * j + c[i3] * z) * px[q4 + 2]) / 255 + d[i0] * e + d[i1] * g + d[i2] * j + d[i3] * z;
      out[i] = t < 0 ? 0 : t > 1 ? 1 : t;
    }
  }
  return out;
}

/** How far every point inside is from the edge. The border of the picture does not count as one. */
export function depth(inside: ArrayLike<number | boolean>, w: number, h: number): Float32Array {
  const d = new Float32Array(w * h);
  for (let i = 0; i < d.length; i++) d[i] = inside[i] ? 1e6 : 0;
  const step = (i: number, x: number, y: number, dx: number, dy: number, k: number) => { if (x + dx >= 0 && x + dx < w && y + dy >= 0 && y + dy < h) d[i] = Math.min(d[i], d[i + dx + dy * w] + k); };
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) if (d[i]) { step(i, x, y, -1, 0, 1); step(i, x, y, 0, -1, 1); step(i, x, y, -1, -1, 1.4); step(i, x, y, 1, -1, 1.4); }
  for (let y = h - 1, i = w * h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--, i--) if (d[i]) { step(i, x, y, 1, 0, 1); step(i, x, y, 0, 1, 1); step(i, x, y, 1, 1, 1.4); step(i, x, y, -1, 1, 1.4); }
  return d;
}
/**
 * Up to `n` points deep inside a mask and well apart, as shares of its width and height. They stand for it when the tap network is asked again.
 * `rest`: the others have to be at least this share as deep as the first one. Points close to the edge soon lie on something else.
 */
export function deepest(m: Float32Array, w: number, h: number, n: number, rest = 0): Pt[] {
  const k = 128 / Math.max(w, h), sw = Math.max(8, Math.round(w * k)), sh = Math.max(8, Math.round(h * k)), s = resize(m, w, h, sw, sh), d = depth(each(s, (v) => +(v > 0.5)), sw, sh), out: Pt[] = [];
  // close to the border it is not known how the thing goes on, so points further in are better
  for (let y = 0, i = 0; y < sh; y++) for (let x = 0; x < sw; x++, i++) d[i] = Math.min(d[i], 3 + Math.min(x, sw - 1 - x, y, sh - 1 - y));
  let least = Math.max(1, 0.012 * 128);
  while (out.length < n) {
    let b = 0;
    for (let i = 1; i < d.length; i++) if (d[i] > d[b]) b = i;
    const r = d[b], x = b % sw, y = (b - x) / sw;
    if (r < least) break;
    if (!out.length) least = Math.max(least, rest * r);
    out.push([(x + 0.5) / sw, (y + 0.5) / sh]);
    const far = (1.6 * r + 3) ** 2;
    for (let j = 0, i = 0; j < sh; j++) for (let l = 0; l < sw; l++, i++) if ((l - x) ** 2 + (j - y) ** 2 < far) d[i] = 0;
  }
  return out;
}

/** How much of what is in either mask is in both, 0 to 1. */
export function alike(a: ArrayLike<number>, b: ArrayLike<number>, mid = 0.5): number {
  let both = 0, any = 0;
  for (let i = 0; i < a.length; i++) { const x = a[i] > mid, y = b[i] > mid; if (x && y) both++; if (x || y) any++; }
  return any ? both / any : 1;
}
/** The same, but the second one may have moved: its middle is laid on that of the first. */
export function alikeMoved(a: ArrayLike<number>, b: ArrayLike<number>, w: number, h: number, mid = 0.5): number {
  const middle = (m: ArrayLike<number>) => { let n = 0, x = 0, y = 0; for (let j = 0, i = 0; j < h; j++) for (let k = 0; k < w; k++, i++) if (m[i] > mid) { n++; x += k; y += j; } return n ? [n, x / n, y / n] : null; };
  const p = middle(a), q = middle(b);
  if (!p || !q) return p || q ? 0 : 1;
  const dx = Math.round(p[1] - q[1]), dy = Math.round(p[2] - q[2]);
  let both = 0;
  for (let j = Math.max(0, dy); j < Math.min(h, h + dy); j++) for (let k = Math.max(0, dx), i = j * w + k, o = i - dy * w - dx; k < Math.min(w, w + dx); k++, i++, o++) if (a[i] > mid && b[o] > mid) both++;
  return both / (p[0] + q[0] - both);
}
/** Goes through the pieces of a mask that hang together, on a grid of at most 128 points, and leaves out those that `ok` does not want. It gets the points of a piece. */
function pieces(m: Float32Array, w: number, h: number, inside: (v: number, i: number) => boolean, ok: (all: Int32Array[]) => Int32Array[]): Float32Array {
  const [sw, sh] = coarse(w, h), n = sw * sh, s = resize(m, w, h, sw, sh), keep = new Float32Array(n), seen = new Uint8Array(n), todo = new Int32Array(n), all: Int32Array[] = [];
  const add = (i: number, b: number) => { if (seen[i] || !inside(s[i], i)) return b; seen[i] = 1; todo[b] = i; return b + 1; };
  for (let i = 0; i < n; i++) {
    let b = add(i, 0);
    if (!b) continue;
    for (let a = 0; a < b; a++) { const c = todo[a], x = c % sw; if (x) b = add(c - 1, b); if (x < sw - 1) b = add(c + 1, b); if (c >= sw) b = add(c - sw, b); if (c < n - sw) b = add(c + sw, b); }
    all.push(todo.slice(0, b));
  }
  for (const p of ok(all)) for (const i of p) keep[i] = 1;
  const gate = resize(blurBox(keep, sw, sh, 1), sw, sh, w, h);
  return each(m, (v, i) => v * ramp(gate[i], 0.02, 0.3));
}
const coarse = (w: number, h: number): [number, number] => { const k = 128 / Math.max(w, h); return [Math.max(8, Math.round(w * k)), Math.max(8, Math.round(h * k))]; };
/**
 * Leaves out what cannot belong to a thing that was at `last` a moment ago: pieces of their own that do not touch it, and whatever is further away than `far`
 * (a share of the longer side).
 */
export function stays(m: Float32Array, last: Float32Array, w: number, h: number, far: number): Float32Array {
  const [sw, sh] = coarse(w, h), was = each(resize(last, w, h, sw, sh), (v) => +(v > 0.5)), wide = blurBox(was, sw, sh, Math.max(1, Math.round(far * 128))), near = blurBox(was, sw, sh, 2);
  return pieces(m, w, h, (v, i) => v > 0.35 && wide[i] > 1e-6, (all) => all.filter((p) => p.reduce((n, i) => n + +(near[i] > 1e-6), 0) > 0.3 * p.length));
}
/** Only the main piece, those that count at least `least` of what it counts (their size times how certain `sure` is about them), and those at one of the points `at`. */
export function mains(m: Float32Array, sure: Float32Array, w: number, h: number, least: number, at: Pt[] = []): Float32Array {
  const [sw, sh] = coarse(w, h), c = resize(sure, w, h, sw, sh), count = (p: Int32Array) => p.reduce((s, i) => s + c[i] * c[i], 0), own = new Set(at.map(([x, y]) => clamp(Math.floor(y * sh), 0, sh - 1) * sw + clamp(Math.floor(x * sw), 0, sw - 1)));
  return pieces(m, w, h, (v) => v > 0.35, (all) => { const n = all.map(count), most = Math.max(0, ...n); return all.filter((p, i) => n[i] >= least * most || (own.size && p.some((q) => own.has(q)))); });
}
/** Share of the picture that belongs to a mask. */
export const share = (m: ArrayLike<number>, mid = 0.5) => { let n = 0; for (let i = 0; i < m.length; i++) if (m[i] > mid) n++; return n / m.length; };
/** The smallest box around a mask, with some room, as shares of the picture. Null when there is nothing. */
export function boxOf(m: Float32Array, w: number, h: number, room = 0.12, mid = 0.3): [number, number, number, number] | null {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) if (m[i] > mid) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y; }
  if (x1 < 0) return null;
  const r = room * Math.max(x1 - x0 + 1, y1 - y0 + 1);
  return [Math.max(0, x0 - r) / w, Math.max(0, y0 - r) / h, Math.min(w, x1 + 1 + r) / w, Math.min(h, y1 + 1 + r) / h];
}

/** How bright every point of a picture is, for `calm`. */
export function lights(px: ArrayLike<number>): Uint8Array { const o = new Uint8Array(px.length >> 2); for (let i = 0, j = 0; i < o.length; i++, j += 4) o[i] = (px[j] * 77 + px[j + 1] * 150 + px[j + 2] * 29) >> 8; return o; }
/**
 * Where the picture stays the same, a mask that flickers for one picture gets the middle value of the three. Where something moves, it is left alone.
 * `a` and `c` are the masks of the pictures before and after, `la`, `lb` and `lc` how bright the pictures are.
 */
export function calm(a: Uint8Array, b: Uint8Array, c: Uint8Array, la: Uint8Array, lb: Uint8Array, lc: Uint8Array): Uint8Array {
  const o = b.slice();
  for (let i = 0; i < o.length; i++) {
    const x = a[i], y = b[i], z = c[i];
    if ((y >= x && y <= z) || (y <= x && y >= z)) continue;
    const move = Math.max(Math.abs(la[i] - lb[i]), Math.abs(lc[i] - lb[i]));
    if (move < 24) o[i] = Math.round(y + ((y > x ? Math.max(x, z) : Math.min(x, z)) - y) * (1 - move / 24));
  }
  return o;
}
/** Moves the edge outwards (`grow` > 0) or inwards by that many points and makes it `soft` points wide. */
export function shape(m: Uint8Array, w: number, h: number, grow: number, soft: number): Uint8Array {
  const g = Math.abs(grow), r = Math.ceil(g + Math.max(1.5, soft) / 2 + 1), f = new Float32Array(m.length), o = new Uint8Array(m.length);
  for (let i = 0; i < f.length; i++) f[i] = m[i] / 255;
  const b = blurBox(f, w, h, r), s = Math.max(1.5, soft), n = 2 * r + 1, lo = 0.5 - (grow + s / 2) / n;
  // after the blur the numbers rise evenly across the edge, so a level is a distance from it
  for (let i = 0; i < o.length; i++) { const v = clamp(((b[i] - lo) * n) / s, 0, 1), k = soft > 1.5 ? v : grow < 0 ? Math.min(v, f[i]) : Math.max(v, f[i]); o[i] = Math.round(k * 255); }
  return o;
}
export const bytes = (m: Float32Array): Uint8Array => { const o = new Uint8Array(m.length); for (let i = 0; i < o.length; i++) o[i] = Math.round(clamp(m[i], 0, 1) * 255); return o; };
