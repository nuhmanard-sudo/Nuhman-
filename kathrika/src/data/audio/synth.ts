/**
 * Small DSP toolkit behind the sound library. Buffers in, buffers out and no browser APIs, so it runs in a worker and in node.
 * Everything is repeatable: noise comes from seeded tables, never from Math.random. Times are in seconds, pitches in Hz.
 */
import type { Stereo } from './types';

export type Buf = Float32Array;
export type Sound = Buf | Stereo;
/** A fixed value, or a curve over time. Curves are read every 16 samples and joined by straight lines. */
export type Mod = number | ((t: number) => number);
export type Wave = 'sin' | 'tri' | 'saw' | 'sqr';

const TAU = Math.PI * 2;
const BLOCK = 16;

export const clamp = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const midi = (m: number): number => 440 * 2 ** ((m - 69) / 12);
export const db = (d: number): number => 10 ** (d / 20);
export const buf = (sr: number, sec: number): Buf => new Float32Array(Math.max(1, Math.round(sr * sec)));
export const stereo = (sr: number, sec: number): Stereo => [buf(sr, sec), buf(sr, sec)];
const isMono = (x: Sound): x is Buf => x instanceof Float32Array;
const chans = (x: Sound): Buf[] => (isMono(x) ? [x] : x);
/** Runs fn on the one channel or on both. */
export const each = <T extends Sound>(x: T, fn: (b: Buf) => unknown): T => { chans(x).forEach((c) => { const y = fn(c); if (y instanceof Float32Array && y !== c) c.set(y.subarray(0, c.length)); }); return x; };

/* ------------------------------------------------------------------ curves */

/** Moves from a to b in equal musical steps, then stays. A curve above 0 starts slowly, below 0 starts fast. */
export const glide = (a: number, b: number, dur: number, curve = 0) => (t: number): number => a * (b / a) ** bend(clamp(t / dur, 0, 1), curve);
/** Falls (or rises) from a towards b, covering 63% of the way in tau seconds. */
export const drop = (a: number, b: number, tau: number) => (t: number): number => b + (a - b) * Math.exp(-t / tau);
export const bend = (x: number, c: number): number => (Math.abs(c) < 1e-3 ? x : (1 - Math.exp(c * x)) / (1 - Math.exp(c)));
export const sine = (rate: number, depth = 1, mid = 0, phase = 0) => (t: number): number => mid + depth * Math.sin(TAU * (rate * t + phase));

/** Joins [time, value] points with straight lines, or in equal musical steps when `log` is set. */
export function points(p: [t: number, v: number][], log = false): (t: number) => number {
  return (t) => {
    let i = 0;
    while (i < p.length - 1 && t >= p[i + 1][0]) i++;
    const a = p[i], b = p[Math.min(i + 1, p.length - 1)];
    if (t <= a[0] || a === b) return a[1];
    const x = (t - a[0]) / (b[0] - a[0]);
    return log ? a[1] * (b[1] / a[1]) ** x : lerp(a[1], b[1], x);
  };
}

/** Slow random movement between -1 and 1. Give `loop` seconds to make it repeat without a step. */
export function wander(seed: number, rate: number, loop = 0): (t: number) => number {
  const n = loop ? Math.max(2, Math.round(rate * loop)) : 256, r = rng(seed), v = Array.from({ length: n }, () => r() * 2 - 1);
  const k = loop ? n / loop : rate;
  return (t) => {
    const x = t * k, i = Math.floor(x), f = x - i, a = v[i % n], b = v[(i + 1) % n];
    return a + (b - a) * f * f * (3 - 2 * f);
  };
}

/* ------------------------------------------------------------------ noise */

export function rng(seed: number): () => number {
  let s = Math.imul(seed + 1, 0x9e3779b1) | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Colour = 'white' | 'pink' | 'brown';
const NOISE_N = 1 << 18;
const noiseTables: Partial<Record<Colour, Buf>> = {};
function noiseTable(kind: Colour): Buf {
  const done = noiseTables[kind];
  if (done) return done;
  const y = new Float32Array(NOISE_N), M = NOISE_N - 1;
  if (kind === 'white') { const r = rng(77); for (let i = 0; i < NOISE_N; i++) y[i] = r() * 2 - 1; } else {
    const w = noiseTable('white');
    let a = 0, b = 0, c = 0, d = 0, e = 0, f = 0;
    // Starting a little before the beginning lets the filters settle, so the end of the table meets its start.
    if (kind === 'pink') for (let i = -8192; i < NOISE_N; i++) {
      const x = w[i & M];
      a = 0.99886 * a + x * 0.0555179; b = 0.99332 * b + x * 0.0750759; c = 0.969 * c + x * 0.153852;
      d = 0.8665 * d + x * 0.3104856; e = 0.55 * e + x * 0.5329522; f = -0.7616 * f - x * 0.016898;
      y[i & M] = a + b + c + d + e + f + x * 0.5362;
    } else for (let i = -8192; i < NOISE_N; i++) { a = a * 0.997 + w[i & M] * 0.05; y[i & M] = a; }
  }
  let m = 0, p = 0;
  for (let i = 0; i < NOISE_N; i++) { m += y[i]; p += y[i] * y[i]; }
  m /= NOISE_N; p = 1 / 3 / Math.sqrt(p / NOISE_N - m * m);
  for (let i = 0; i < NOISE_N; i++) y[i] = (y[i] - m) * p;
  return (noiseTables[kind] = y);
}

/** Seeded noise. Every colour has the same level (RMS 1/3). */
export function noise(sr: number, sec: number, seed: number, kind: Colour = 'white'): Buf {
  const y = buf(sr, sec), t = noiseTable(kind);
  let at = Math.floor(rng(seed)() * NOISE_N);
  for (let i = 0; i < y.length;) { const c = Math.min(y.length - i, NOISE_N - at); y.set(t.subarray(at, at + c), i); i += c; at = 0; }
  return y;
}

/** A short puff of noise around one pitch: the click of a stick, a key, a footstep. */
export const burst = (sr: number, seed: number, f: number, q: number, decay: number): Buf => perc(bp(noise(sr, decay * 1.5, seed), sr, f, q), sr, 0.0003, decay);
/** Two unrelated noises, for a wide sound. */
export const wide = (sr: number, sec: number, seed: number, kind: Colour = 'white'): Stereo => [noise(sr, sec, seed, kind), noise(sr, sec, seed + 5000, kind)];

/* ------------------------------------------------------------------ oscillators */

const SN = 4096;
const SIN = new Float32Array(SN + 1);
for (let i = 0; i <= SN; i++) SIN[i] = Math.sin((i / SN) * TAU);
const val = (m: Mod, t: number): number => (typeof m === 'number' ? m : m(t));
// Rounds off the corners of saw and square waves so their upper harmonics do not fold back as false tones.
const blep = (p: number, d: number): number => (p < d ? ((p /= d), p + p - p * p - 1) : p > 1 - d ? ((p = (p - 1) / d), p * p + p + p + 1) : 0);

/** Basic oscillator. The pitch can move freely; saw and square are band-limited. */
export function tone(sr: number, sec: number, f: Mod, wave: Wave = 'sin', phase = 0, duty = 0.5): Buf {
  const y = buf(sr, sec), n = y.length, top = sr * 0.45, moving = typeof f !== 'number';
  let p = phase - Math.floor(phase), d = Math.min(top, val(f, 0)) / sr, dd = 0;
  for (let i = 0; i < n; i += BLOCK) {
    const e = Math.min(n, i + BLOCK);
    if (moving) dd = (clamp(val(f, (i + BLOCK) / sr), 0, top) / sr - d) / BLOCK;
    if (wave === 'sin') for (let j = i; j < e; j++) { const x = p * SN, k = x | 0, a = SIN[k]; y[j] = a + (SIN[k + 1] - a) * (x - k); p += d; d += dd; if (p >= 1) p -= 1; }
    else if (wave === 'saw') for (let j = i; j < e; j++) { y[j] = 2 * p - 1 - blep(p, d); p += d; d += dd; if (p >= 1) p -= 1; }
    else if (wave === 'tri') for (let j = i; j < e; j++) { y[j] = (p < 0.25 ? p : p < 0.75 ? 0.5 - p : p - 1) * 4; p += d; d += dd; if (p >= 1) p -= 1; }
    else for (let j = i; j < e; j++) { let q = p + 1 - duty; if (q >= 1) q -= 1; y[j] = (p < duty ? 1 : -1) + blep(p, d) - blep(q, d); p += d; d += dd; if (p >= 1) p -= 1; }
  }
  return y;
}

const CN = 2048;
/** One cycle built from harmonics: amp(1), amp(2)... up to the last that fits below Nyquist when played at pitch f. */
export function cycle(sr: number, f: number, amp: (k: number) => number, max = 96): Buf {
  const y = new Float32Array(CN + 1), top = Math.min(max, Math.max(1, Math.floor((sr * 0.45) / f)));
  for (let k = 1; k <= top; k++) { const a = amp(k); if (a) for (let i = 0; i < CN; i++) y[i] += a * SIN[((i * k) & (CN - 1)) << 1]; }
  y[CN] = y[0];
  return y;
}
export const SAW = (k: number): number => 0.6 / k;
export const SQUARE = (k: number): number => (k & 1 ? 0.8 / k : 0);

/** Adds a repeating cycle to one or two buffers. */
function spin(l: Buf, r: Buf | null, sr: number, tbl: Buf, f: Mod, phase: number, gl: number, gr: number): void {
  const n = l.length, moving = typeof f !== 'number', k0 = CN / sr;
  let p = (phase - Math.floor(phase)) * CN, d = val(f, 0) * k0, dd = 0;
  for (let i = 0; i < n; i += BLOCK) {
    if (moving) dd = (val(f, (i + BLOCK) / sr) * k0 - d) / BLOCK;
    const e = Math.min(n, i + BLOCK);
    if (r) for (let j = i; j < e; j++) { const k = p | 0, a = tbl[k], v = a + (tbl[k + 1] - a) * (p - k); l[j] += v * gl; r[j] += v * gr; p += d; d += dd; if (p >= CN) p -= CN; }
    else for (let j = i; j < e; j++) { const k = p | 0, a = tbl[k]; l[j] += a + (tbl[k + 1] - a) * (p - k); p += d; d += dd; if (p >= CN) p -= CN; }
  }
}
/** Plays one cycle over and over at a pitch that may move. */
export function play(sr: number, sec: number, tbl: Buf, f: Mod, phase = 0): Buf {
  const y = buf(sr, sec);
  spin(y, null, sr, tbl, f, phase, 1, 1);
  return y;
}

/** Several copies of one cycle, spread in tuning (cents) and across the stereo field: supersaws, pads and string sections. */
export function unison(sr: number, sec: number, tbl: Buf, f: Mod, voices: number, cents: number, seed = 1, vib = 0): Stereo {
  const out = stereo(sr, sec), r = rng(seed), g = 1 / Math.sqrt(voices);
  for (let v = 0; v < voices; v++) {
    const x = voices > 1 ? (v / (voices - 1)) * 2 - 1 : 0, k = 2 ** ((x * cents + (r() - 0.5) * cents * 0.3) / 1200), w = vib ? wander(seed * 31 + v, 4.5) : null;
    const m: Mod = typeof f === 'number' && !w ? f * k : (t) => val(f, t) * k * (w ? 1 + w(t) * vib : 1);
    const a = ((voices > 1 ? (v & 1 ? 1 : -1) * (0.35 + 0.65 * Math.abs(x)) : 0) + 1) * (Math.PI / 4);
    spin(out[0], out[1], sr, tbl, m, r(), g * Math.cos(a), g * Math.sin(a));
  }
  return out;
}

/** Two-operator FM: `ratio` sets the modulator's pitch, `index` how bright it gets. */
export function fm(sr: number, sec: number, f: Mod, ratio: number, index: Mod, feedback = 0): Buf {
  const y = buf(sr, sec), n = y.length;
  let p = 0, q = 0, m = 0, d = val(f, 0) / sr, ix = val(index, 0) / TAU, dd = 0, di = 0;
  for (let i = 0; i < n; i += BLOCK) {
    const t = (i + BLOCK) / sr;
    dd = (val(f, t) / sr - d) / BLOCK; di = (val(index, t) / TAU - ix) / BLOCK;
    for (let j = i, e = Math.min(n, i + BLOCK); j < e; j++) {
      m = SIN[((q + m * feedback) * SN) & (SN - 1)];
      const x = (p + m * ix) * SN, k = Math.floor(x), a = SIN[k & (SN - 1)];
      y[j] = a + (SIN[(k & (SN - 1)) + 1] - a) * (x - k);
      p += d; q += d * ratio; if (p >= 1) p -= 1; q -= q | 0; d += dd; ix += di;
    }
  }
  return y;
}

/* ------------------------------------------------------------------ struck and plucked things */

export type Mode = [freq: number, amp: number, t60: number];

/** Rings a set of decaying tones: bells, bars, plates, wood. t60 is the time each takes to fall by 60 dB. */
export function modes(sr: number, sec: number, list: Mode[]): Buf {
  const y = buf(sr, sec), on = list.filter(([f, a]) => a && f < sr * 0.45);
  // Each mode is a two-step recurrence. Running four of them together, two samples a turn, is about three times faster than one by one.
  for (let k = 0; k < on.length; k += 4) {
    let e = 0;
    const [[c0, d0, a0], [c1, d1, a1], [c2, d2, a2], [c3, d3, a3]] = [0, 1, 2, 3].map((q) => {
      const m = on[k + q];
      if (!m) return [0, 0, 0];
      const w = (TAU * m[0]) / sr, r = 10 ** (-3 / (m[2] * sr));
      e = Math.max(e, Math.ceil(m[2] * 1.5 * sr));
      return [2 * r * Math.cos(w), r * r, (-m[1] * Math.sin(w)) / r];
    });
    e = Math.min(e, y.length - 1);
    let p0 = a0, p1 = a1, p2 = a2, p3 = a3, q0 = 0, q1 = 0, q2 = 0, q3 = 0;
    for (let i = 0; i < e; i += 2) {
      y[i] += q0 + q1 + q2 + q3; p0 = c0 * q0 - d0 * p0; p1 = c1 * q1 - d1 * p1; p2 = c2 * q2 - d2 * p2; p3 = c3 * q3 - d3 * p3;
      y[i + 1] += p0 + p1 + p2 + p3; q0 = c0 * p0 - d0 * q0; q1 = c1 * p1 - d1 * q1; q2 = c2 * p2 - d2 * q2; q3 = c3 * p3 - d3 * q3;
    }
  }
  return y;
}

/**
 * A struck drum skin. Each mode is [ratio to f, level, t60]. The skin is tighter for a moment after the hit, so every
 * mode starts `up` (0.2 = 20%) sharp and settles in `tau` seconds. A negative `up` gives a pitch that rises, as when a tuned drum is squeezed.
 */
export function skin(sr: number, sec: number, f: number, list: Mode[], up = 0.15, tau = 0.02): Buf {
  const y = buf(sr, sec), n = y.length, ph = new Float64Array(n), k = Math.exp(-1 / (tau * sr));
  for (let i = 0, e = 1, p = 0; i < n; i++) { ph[i] = p; p += (f * (1 + up * e)) / sr; e *= k; }
  for (const [ratio, a, t60] of list) {
    if (f * ratio * (1 + Math.max(0, up)) > sr * 0.45) continue;
    const g = 10 ** (-3 / (t60 * sr)), e = Math.min(n, Math.ceil(t60 * 1.4 * sr)), k = ratio * SN;
    for (let i = 0, v = a; i < e; i++) { y[i] += v * SIN[(ph[i] * k) & (SN - 1)]; v *= g; }
  }
  return y;
}

export interface StringOpts {
  /** Ring time of the note, and of its content near 4 kHz. */
  t60?: number; hi?: number;
  /** Where along the string it is plucked (0..0.5), how hard, and how much scrape noise there is. */
  pos?: number; hard?: number; scrape?: number; seed?: number;
}
/** Plucked string (Karplus-Strong), tuned exactly. The pitch may slide while it rings. */
export function pluck(sr: number, sec: number, f: Mod, { t60 = 2, hi = 0.4, pos = 0.2, hard = 0.5, scrape = 0.12, seed = 1 }: StringOpts = {}): Buf {
  const y = buf(sr, sec), n = y.length, f0 = val(f, 0), w = (TAU * f0) / sr, wh = (TAU * Math.min(Math.max(4000, f0 * 2), sr * 0.3)) / sr;
  // One-pole damping in the loop, solved so that the high part dies in `hi` seconds. Its own delay is taken off the string length.
  const g0 = 10 ** (-3 / (f0 * t60)), r2 = (10 ** (-3 / (f0 * Math.min(hi, t60 * 0.8))) / g0) ** 2, A = 1 - r2, B = 1 - r2 * Math.cos(wh);
  const a = (B - Math.sqrt(Math.max(0, B * B - A * A))) / A, lag = Math.atan2(a * Math.sin(w), 1 - a * Math.cos(w)) / w;
  const g = Math.min(0.99999, (g0 * Math.sqrt(1 - 2 * a * Math.cos(w) + a * a)) / (1 - a)) * (1 - a);
  const size = 1 << Math.ceil(Math.log2(sr / Math.min(f0, typeof f === 'number' ? f0 : f0 / 3) + 8)), M = size - 1, line = new Float32Array(size), P = sr / f0;
  const fc = 500 + hard * hard * 9000, shape = cycle(sr, f0, (k) => (Math.sin(Math.PI * k * pos) / k) / (1 + ((k * f0) / fc) ** 2)), r = rng(seed);
  let e = 0, m = 0;
  const rub = Float32Array.from({ length: Math.ceil(P) }, () => { const v = r() * 2 - 1; m += v; return v; });
  for (const v of shape) e += v * v;
  e = 0.3 / Math.sqrt(e / CN); m /= rub.length;
  for (let j = 1; j <= size; j++) { let p = 1 - j / P; p -= Math.floor(p); line[-j & M] = (shape[(p * CN) | 0] * e + (rub[(p * rub.length) | 0] - m) * scrape * 0.3); }
  let z = line[M], D = P - lag, dD = 0;
  const moving = typeof f !== 'number';
  let c0 = 0, c1 = 0, c2 = 0, c3 = 0, di = 0;
  const taps = (): void => { di = D | 0; const q = D - di; c0 = (-q * (q - 1) * (q - 2)) / 6; c1 = ((q + 1) * (q - 1) * (q - 2)) / 2; c2 = (-(q + 1) * q * (q - 2)) / 2; c3 = ((q + 1) * q * (q - 1)) / 6; };
  taps();
  for (let i = 0; i < n; i += BLOCK) {
    if (moving) dD = (sr / val(f, (i + BLOCK) / sr) - lag - D) / BLOCK;
    for (let j = i, end = Math.min(n, i + BLOCK); j < end; j++) {
      if (moving) { D += dD; taps(); }
      const x = c0 * line[(j - di + 1) & M] + c1 * line[(j - di) & M] + c2 * line[(j - di - 1) & M] + c3 * line[(j - di - 2) & M];
      z = g * x + a * z;
      line[j & M] = z; y[j] = z;
    }
  }
  for (let i = 0, k = Math.min(n, Math.round(sr * 0.0015)); i < k; i++) y[i] *= i / k;
  return y;
}

/* ------------------------------------------------------------------ level shapes */

/** Multiplies by an envelope: a start level, then [seconds, level, curve]. A negative curve moves fast first, like a natural decay. */
export function env(x: Buf, sr: number, v: number, ...segs: [sec: number, to: number, curve?: number][]): Buf {
  const n = x.length;
  let i = 0;
  for (const [sec, to, c = 0] of segs) {
    const m = Math.max(1, Math.round(sec * sr)), e = Math.min(n, i + m);
    if (Math.abs(c) < 1e-3) for (let j = i, y = v, d = (to - v) / m; j < e; j++) { x[j] *= y; y += d; }
    else { const a = (to - v) / (1 - Math.exp(c)), g = Math.exp(c / m), base = v + a; for (let j = i, b = a; j < e; j++) { x[j] *= base - b; b *= g; } }
    v = to; i += m;
    if (i >= n) return x;
  }
  for (; i < n; i++) x[i] *= v;
  return x;
}
/** Hit: a short rise, then a decay. */
export const perc = (x: Buf, sr: number, attack: number, decay: number, curve = -5): Buf => env(x, sr, 0, [attack, 1], [decay, 0, curve]);
/** Held note: rise, settle to a level, hold, release. */
export const adsr = (x: Buf, sr: number, a: number, d: number, s: number, hold: number, r: number): Buf =>
  env(x, sr, 0, [a, 1, -1], [d, s, -3], [Math.max(0.001, hold - a - d), s], [r, 0, -3]);
/** Multiplies by a curve: tremolo, swells, random flutter. */
export function amp(x: Buf, sr: number, g: Mod): Buf {
  let v = val(g, 0);
  for (let i = 0; i < x.length; i += BLOCK) {
    const d = (val(g, (i + BLOCK) / sr) - v) / BLOCK;
    for (let j = i, e = Math.min(x.length, i + BLOCK); j < e; j++) { x[j] *= v; v += d; }
  }
  return x;
}
/** Fades the last `sec` seconds to nothing, so a cut-off ring does not click. */
export const tail = <T extends Sound>(x: T, sr: number, sec = 0.04): T => each(x, (c) => { const m = Math.min(c.length, Math.round(sec * sr)); for (let i = 0; i < m; i++) c[c.length - 1 - i] *= i / m; });
export const gain = <T extends Sound>(x: T, g: number): T => each(x, (c) => { for (let i = 0; i < c.length; i++) c[i] *= g; });
export const reverse = <T extends Sound>(x: T): T => each(x, (c) => c.reverse());

/* ------------------------------------------------------------------ filters and colour */

type Kind = 'lp' | 'hp' | 'bp' | 'br';
/** Coefficients of a state-variable filter at time t: [a1, a2, a3, k]. */
const coef = (sr: number, f: Mod, q: Mod, t: number): [number, number, number, number] => { const g = Math.tan((Math.PI * clamp(val(f, t), 10, sr * 0.45)) / sr), k = 1 / val(q, t), a = 1 / (1 + g * (g + k)); return [a, g * a, g * g * a, k]; };
/**
 * State-variable filter. Cutoff and resonance can move without clicks. The band-pass keeps its peak level at any resonance.
 * Each sample waits for the one before it, so both channels of a stereo sound go through together at nearly no extra cost.
 */
export function svf<T extends Sound>(x: T, sr: number, type: Kind, f: Mod, q: Mod = 0.7): T {
  const l = isMono(x) ? x : (x as Stereo)[0], r = isMono(x) ? null : (x as Stereo)[1], n = l.length, moving = typeof f !== 'number' || typeof q !== 'number';
  const c0 = type === 'hp' || type === 'br' ? 1 : 0, c1 = type === 'bp' ? 1 : c0 ? -1 : 0, c2 = type === 'lp' ? 1 : type === 'hp' ? -1 : 0;
  let [a1, a2, a3, k] = coef(sr, f, q, 0), d1 = 0, d2 = 0, d3 = 0, dk = 0, s1 = 0, s2 = 0, s3 = 0, s4 = 0;
  for (let i = 0; i < n; ) {
    const e = moving ? Math.min(n, i + BLOCK) : n;
    if (moving) { const [b1, b2, b3, bk] = coef(sr, f, q, (i + BLOCK) / sr); d1 = (b1 - a1) / BLOCK; d2 = (b2 - a2) / BLOCK; d3 = (b3 - a3) / BLOCK; dk = (bk - k) / BLOCK; }
    if (r) for (; i < e; i++) {
      const u = l[i], v = u - s2, v1 = a1 * s1 + a2 * v, v2 = s2 + a2 * s1 + a3 * v, m = c1 * k;
      s1 = 2 * v1 - s1; s2 = 2 * v2 - s2; l[i] = c0 * u + m * v1 + c2 * v2;
      const w = r[i], z = w - s4, z1 = a1 * s3 + a2 * z, z2 = s4 + a2 * s3 + a3 * z;
      s3 = 2 * z1 - s3; s4 = 2 * z2 - s4; r[i] = c0 * w + m * z1 + c2 * z2;
      a1 += d1; a2 += d2; a3 += d3; k += dk;
    } else for (; i < e; i++) {
      const u = l[i], v = u - s2, v1 = a1 * s1 + a2 * v, v2 = s2 + a2 * s1 + a3 * v;
      s1 = 2 * v1 - s1; s2 = 2 * v2 - s2; l[i] = c0 * u + c1 * k * v1 + c2 * v2;
      a1 += d1; a2 += d2; a3 += d3; k += dk;
    }
  }
  return x;
}
export const lp = <T extends Sound>(x: T, sr: number, f: Mod, q: Mod = 0.7): T => svf(x, sr, 'lp', f, q);
export const hp = <T extends Sound>(x: T, sr: number, f: Mod, q: Mod = 0.7): T => svf(x, sr, 'hp', f, q);
export const bp = <T extends Sound>(x: T, sr: number, f: Mod, q: Mod = 1): T => svf(x, sr, 'bp', f, q);

/** Bell or shelf equaliser (RBJ biquad). */
export function eq<T extends Sound>(x: T, sr: number, type: 'bell' | 'low' | 'high', f: number, gainDb: number, q = 0.7): T {
  const A = 10 ** (gainDb / 40), w = (TAU * Math.min(f, sr * 0.45)) / sr, cs = Math.cos(w), al = Math.sin(w) / (2 * q), s = type === 'high' ? -1 : 1, r = 2 * Math.sqrt(A) * al;
  const [b0, b1, b2, a0, a1, a2] = type === 'bell'
    ? [1 + al * A, -2 * cs, 1 - al * A, 1 + al / A, -2 * cs, 1 - al / A]
    : [A * (A + 1 - s * (A - 1) * cs + r), 2 * s * A * (A - 1 - s * (A + 1) * cs), A * (A + 1 - s * (A - 1) * cs - r), A + 1 + s * (A - 1) * cs + r, -2 * s * (A - 1 + s * (A + 1) * cs), A + 1 + s * (A - 1) * cs - r];
  const B0 = b0 / a0, B1 = b1 / a0, B2 = b2 / a0, A1 = a1 / a0, A2 = a2 / a0, [c, d] = isMono(x) ? [x, null] : (x as Stereo), n = c.length;
  let z1 = 0, z2 = 0, z3 = 0, z4 = 0;
  if (d) for (let i = 0; i < n; i++) { const v = c[i], y = B0 * v + z1, u = d[i], o = B0 * u + z3; z1 = B1 * v - A1 * y + z2; z2 = B2 * v - A2 * y; z3 = B1 * u - A1 * o + z4; z4 = B2 * u - A2 * o; c[i] = y; d[i] = o; }
  else for (let i = 0; i < n; i++) { const v = c[i], y = B0 * v + z1; z1 = B1 * v - A1 * y + z2; z2 = B2 * v - A2 * y; c[i] = y; }
  return x;
}

/** Adds up band-passed copies: vowels, horn bells and drum bodies. Each band is [Hz, q, level]. Two bands run side by side. */
export function formants(x: Buf, sr: number, bands: [f: Mod, q: number, g: number][], dry = 0): Buf {
  const y = gain(x.slice(), dry), n = x.length;
  for (let b = 0; b < bands.length; b += 2) {
    const [f, q, g] = bands[b], [f2, q2, g2] = bands[b + 1] ?? [1000, 1, 0], moving = typeof f !== 'number' || typeof f2 !== 'number';
    let [a1, a2, a3, k] = coef(sr, f, q, 0), [b1, b2, b3, h] = coef(sr, f2, q2, 0), d1 = 0, d2 = 0, d3 = 0, e1 = 0, e2 = 0, e3 = 0, s1 = 0, s2 = 0, s3 = 0, s4 = 0;
    k *= g; h *= g2;
    for (let i = 0; i < n; ) {
      const e = moving ? Math.min(n, i + BLOCK) : n;
      if (moving) { const t = (i + BLOCK) / sr, p = coef(sr, f, q, t), r = coef(sr, f2, q2, t); d1 = (p[0] - a1) / BLOCK; d2 = (p[1] - a2) / BLOCK; d3 = (p[2] - a3) / BLOCK; e1 = (r[0] - b1) / BLOCK; e2 = (r[1] - b2) / BLOCK; e3 = (r[2] - b3) / BLOCK; }
      for (; i < e; i++) {
        const u = x[i], v = u - s2, v1 = a1 * s1 + a2 * v, v2 = s2 + a2 * s1 + a3 * v, w = u - s4, w1 = b1 * s3 + b2 * w, w2 = s4 + b2 * s3 + b3 * w;
        s1 = 2 * v1 - s1; s2 = 2 * v2 - s2; s3 = 2 * w1 - s3; s4 = 2 * w2 - s4;
        y[i] += k * v1 + h * w1;
        a1 += d1; a2 += d2; a3 += d3; b1 += e1; b2 += e2; b3 += e3;
      }
    }
  }
  return y;
}

/** Soft saturation. Louder input gets fuller and never passes 1. */
export function drive<T extends Sound>(x: T, k: number, bias = 0): T {
  const sat = (v: number): number => (v > 3 ? 1 : v < -3 ? -1 : (v * (27 + v * v)) / (27 + 9 * v * v)), g = 1 / sat(Math.max(1, k)), off = sat(bias);
  return each(x, (c) => { for (let i = 0; i < c.length; i++) c[i] = (sat(c[i] * k + bias) - off) * g; });
}

/** Lower sample rate and bit depth, for digital grit. */
export function crush(x: Buf, sr: number, rate: Mod, bits = 6): Buf {
  const q = 2 ** (bits - 1);
  for (let i = 0, p = 1, v = 0; i < x.length; i++) { if (p >= 1) { p -= 1; v = Math.round(x[i] * q) / q; } p += val(rate, i / sr) / sr; x[i] = v; }
  return x;
}

const BANKS = new Map<number, Float32Array>();
/** Makes a sound at a fraction of the rate and brings it back up through a clean 8-point filter. Layers of low or middle sounds cost far less this way. */
export function coarse<T extends Sound>(sr: number, by: number, make: (low: number) => T, loop = false): T {
  let bank = BANKS.get(by);
  if (!bank) {
    BANKS.set(by, (bank = new Float32Array(by * 8)));
    for (let p = 0; p < by; p++) {
      let s = 0;
      for (let k = 0; k < 8; k++) { const x = k - 3 - p / by, v = x ? (Math.sin(Math.PI * x) / (Math.PI * x)) * (0.5 + 0.5 * Math.cos((Math.PI * x) / 4.4)) : 1; bank[p * 8 + k] = v; s += v; }
      for (let k = 0; k < 8; k++) bank[p * 8 + k] /= s;
    }
  }
  const t = bank, up = (c: Buf): Buf => {
    const n = c.length, x = new Float32Array(n + 8), y = new Float32Array(n * by);
    x.set(c, 3);
    if (loop) { x.set(c.subarray(n - 3)); x.set(c.subarray(0, 5), n + 3); }
    let a = 0, b = x[0], c0 = x[1], d = x[2], e = x[3], f = x[4], g = x[5], l = x[6];
    // Halfway between two samples the filter is the same on both sides, which saves half the work.
    if (by === 2) for (let i = 0, o = 0, h0 = t[8], h1 = t[9], h2 = t[10], h3 = t[11]; i < n; i++) { a = b; b = c0; c0 = d; d = e; e = f; f = g; g = l; l = x[i + 7]; y[o] = d; y[o + 1] = (a + l) * h0 + (b + g) * h1 + (c0 + f) * h2 + (d + e) * h3; o += 2; }
    else for (let i = 0, o = 0; i < n; i++) {
      a = b; b = c0; c0 = d; d = e; e = f; f = g; g = l; l = x[i + 7];
      y[o++] = d;
      for (let q = 8; q < by * 8; q += 8) y[o++] = a * t[q] + b * t[q + 1] + c0 * t[q + 2] + d * t[q + 3] + e * t[q + 4] + f * t[q + 5] + g * t[q + 6] + l * t[q + 7];
    }
    return y;
  }, z = make(sr / by);
  return (isMono(z) ? up(z) : (z as Stereo).map(up)) as T;
}

/** Reads a sound at a moving speed (1 = normal, below 0 = backwards), round and round if need be: tape stops, scratches, rewinds. */
export function varispeed(x: Buf, sr: number, sec: number, speed: Mod, start = 0): Buf {
  const y = buf(sr, sec), n = x.length - 1;
  let p = start * sr, v = val(speed, 0);
  for (let i = 0; i < y.length; i += BLOCK) {
    const d = (val(speed, (i + BLOCK) / sr) - v) / BLOCK;
    for (let j = i, e = Math.min(y.length, i + BLOCK); j < e; j++) { if (p >= n) p -= n; else if (p < 0) p += n; const k = p | 0; y[j] = x[k] + (x[k + 1] - x[k]) * (p - k); p += v; v += d; }
  }
  return y;
}

/* ------------------------------------------------------------------ mixing */

/** Adds src to a mono buffer at sample `at`. */
export function put(dst: Buf, src: Buf, at = 0, g = 1): Buf {
  at = Math.round(at);
  for (let i = Math.max(0, -at), e = Math.min(src.length, dst.length - at); i < e; i++) dst[at + i] += src[i] * g;
  return dst;
}

/** Adds src to a stereo mix at sample `at`. Pan runs from -1 to 1 at constant power. With `wrap`, what runs past the end carries on from the start. */
export function add(dst: Stereo, src: Sound, at = 0, g = 1, pan = 0, wrap = false): Stereo {
  at = Math.round(at);
  const [L, R] = dst, n = L.length, mono = isMono(src), a = ((clamp(pan, -1, 1) + 1) * Math.PI) / 4, k = mono ? g : g * Math.SQRT2, u = k * Math.cos(a), v = k * Math.sin(a), l = mono ? src : src[0], r = mono ? src : src[1], len = l.length;
  for (let i = Math.max(0, -at), o = at; i < len; o -= n) {
    const e = Math.min(len, n - o);
    if (mono) for (; i < e; i++) { const x = l[i]; L[o + i] += x * u; R[o + i] += x * v; } else for (; i < e; i++) { L[o + i] += l[i] * u; R[o + i] += r[i] * v; }
    if (!wrap) break;
  }
  return dst;
}

export type Part = [src: Sound, at?: number, gain?: number, pan?: number];
/** Layers sounds into a stereo mix: each part is [sound, start second, level, pan]. */
export function mix(sr: number, sec: number, ...parts: Part[]): Stereo {
  const out = stereo(sr, sec);
  for (const [s, at = 0, g = 1, pan = 0] of parts) add(out, s, at * sr, g, pan);
  return out;
}
/** The same in mono: each part is [sound, start second, level]. */
export function sum(sr: number, sec: number, ...parts: [src: Buf, at?: number, gain?: number][]): Buf {
  const out = buf(sr, sec);
  for (const [s, at = 0, g = 1] of parts) put(out, s, at * sr, g);
  return out;
}

/** Moves a mono sound across the stereo field. */
export function sweepPan(x: Buf, sr: number, pan: Mod): Stereo {
  const at = (t: number): number => ((clamp(val(pan, t), -1, 1) + 1) * Math.PI) / 4;
  return [amp(x.slice(), sr, (t) => Math.cos(at(t)) * Math.SQRT2), amp(x, sr, (t) => Math.sin(at(t)) * Math.SQRT2)];
}

/** Passes a sound by the listener: distance sets level, pan, dullness and the Doppler shift. Speed in m/s, gap in metres, closest at t0. */
export function passBy(x: Buf, sr: number, speed: number, gap: number, t0: number): Stereo {
  const n = x.length, l = new Float32Array(n), r = new Float32Array(n);
  let z = 0;
  for (let i = 0; i < n; i++) {
    // Sound that set out before the start is taken from the end of the buffer, so the pass does not switch on halfway.
    const s = speed * (i / sr - t0), d = Math.sqrt(s * s + gap * gap), p = (i - ((d - gap) / 343) * sr + n) % n, k = p | 0, g = gap / d;
    const v = k < n - 1 ? x[k] + (x[k + 1] - x[k]) * (p - k) : x[k];
    z += (v - z) * (0.12 + 0.8 * g);
    const a = ((s / d) * 0.85 + 1) * Math.PI * 0.25;
    l[i] = z * g * Math.cos(a) * 1.4; r[i] = z * g * Math.sin(a) * 1.4;
  }
  return [l, r];
}

/* ------------------------------------------------------------------ space */

/** Thickens a sound with a slowly moving copy on each side. Depth in seconds. */
export function chorus(x: Sound, sr: number, wet = 0.5, rate = 0.6, depth = 0.0025): Stereo {
  return [0, 1].map((c) => {
    const s = isMono(x) ? x : x[c], n = s.length, y = new Float32Array(n), mid = (depth * 1.5 + 0.006) * sr, sw = depth * sr;
    let d = mid + sw * Math.sin(c * 1.7), dd = 0;
    for (let i = 0; i < n; i += BLOCK) {
      dd = (mid + sw * Math.sin((TAU * rate * (i + BLOCK)) / sr + c * 1.7) - d) / BLOCK;
      for (let j = i, e = Math.min(n, i + BLOCK); j < e; j++) { const p = j - d, k = p | 0; y[j] = s[j] + (p > 0 ? (s[k] + (s[k + 1] - s[k]) * (p - k)) * wet : 0); d += dd; }
    }
    return y;
  }) as Stereo;
}

/** Repeating echo, wet part only. Repeats swap sides when `cross` is set and lose top end each time. */
export function echo(x: Sound, sr: number, time: number, fb: number, { damp = 3500, cross = true, tail = 0 } = {}): Stereo {
  const d = Math.max(1, Math.round(time * sr)), n = chans(x)[0].length + Math.round((tail || (time * -3) / Math.log10(Math.max(0.05, fb)) * 0.7) * sr);
  const L = new Float32Array(n), R = new Float32Array(n), a = 1 - Math.exp((-TAU * damp) / sr), [xl, xr] = isMono(x) ? [x, x] : x, m = xl.length;
  let zl = 0, zr = 0;
  for (let i = d; i < n; i++) {
    const j = i - d, il = j < m ? xl[j] : 0, ir = j < m ? xr[j] : 0;
    // With `cross` the first repeat is on the left only and each following one changes side.
    zl += a * ((cross ? (il + ir) * 0.5 + fb * R[j] : il + fb * L[j]) - zl); zr += a * ((cross ? fb * L[j] : ir + fb * R[j]) - zr);
    L[i] = zl; R[i] = zr;
  }
  return [L, R];
}

export interface Room { t60?: number; damp?: number; pre?: number; size?: number; low?: number; tail?: number }
/**
 * Plate reverb after Dattorro's figure-of-eight tank. Returns only the wet sound, longer than the input by the tail.
 * t60 is the ring time, damp the top of the tail in Hz, low the bottom, size below 1 gives small rooms.
 */
export function plate(x: Sound, sr: number, { t60 = 1.6, damp = 5000, pre = 0.012, size = 1, low = 150, tail = t60 }: Room = {}): Stereo {
  const k = (sr / 29761) * size, D = (v: number): number => Math.max(2, Math.round(v * k));
  const [xl, xr] = isMono(x) ? [x, x] : x, n = xl.length, total = n + Math.round(tail * sr), L = new Float32Array(total), R = new Float32Array(total);
  // One ring buffer holds every delay line. The write point walks backwards, so "d samples ago" is simply d places further on.
  let at = 0;
  const line = (len: number): number => { const b = at; at += len + 2; return b; };
  const dp = Math.max(1, Math.round(pre * sr)), P = line(dp), a1 = D(142), A1 = line(a1), a2 = D(107), A2 = line(a2), a3 = D(379), A3 = line(a3), a4 = D(277), A4 = line(a4);
  const ex = D(14), m1 = D(672), M1 = line(m1 + ex * 2), t1 = D(4453), T1 = line(t1), p1 = D(1800), P1 = line(p1), u1 = D(3720), U1 = line(u1);
  const m2 = D(908), M2 = line(m2 + ex * 2), t2 = D(4217), T2 = line(t2), p2 = D(2656), P2 = line(p2), u2 = D(3163), U2 = line(u2);
  const size2 = 1 << Math.ceil(Math.log2(at + 2)), M = size2 - 1, r = new Float32Array(size2);
  const l1 = T2 + D(266), l2 = T2 + D(2974), l3 = P2 + D(1913), l4 = U2 + D(1996), l5 = T1 + D(1990), l6 = P1 + D(187), l7 = U1 + D(1066);
  const r1 = T1 + D(353), r2 = T1 + D(3627), r3 = P1 + D(1228), r4 = U1 + D(2673), r5 = T2 + D(2111), r6 = P2 + D(335), r7 = U2 + D(121);
  const decay = Math.min(0.97, 10 ** ((-3 * 0.7254 * size) / (4 * t60))), da = 1 - Math.exp((-TAU * Math.min(damp, sr * 0.4)) / sr), ha = 1 - Math.exp((-TAU * low) / sr);
  let h = 0, z1 = 0, z2 = 0, e1 = 0, e2 = 0, de1 = 0, de2 = 0;
  for (let i = 0, w = 0; i < total; i++, w = (w - 1) & M) {
    if (!(i & 31)) { const t = (i + 32) / sr; de1 = (ex * (1 + Math.sin(TAU * 0.9 * t)) - e1) / 32; de2 = (ex * (1 + Math.sin(TAU * 0.7 * t + 1)) - e2) / 32; }
    e1 += de1; e2 += de2;
    let s = i < n ? (xl[i] + xr[i]) * 0.5 : 0;
    // The tiny constants keep a dying tail from turning into denormal numbers, which processors handle very slowly.
    h += ha * (s - h) + 1e-18; r[(w + P) & M] = s - h + 1e-15;
    s = r[(w + P + dp) & M];
    let d = r[(w + A1 + a1) & M], v = s - 0.75 * d; r[(w + A1) & M] = v; s = d + 0.75 * v;
    d = r[(w + A2 + a2) & M]; v = s - 0.75 * d; r[(w + A2) & M] = v; s = d + 0.75 * v;
    d = r[(w + A3 + a3) & M]; v = s - 0.625 * d; r[(w + A3) & M] = v; s = d + 0.625 * v;
    d = r[(w + A4 + a4) & M]; v = s - 0.625 * d; r[(w + A4) & M] = v; s = d + 0.625 * v;
    let q = m1 + e1, f = q | 0, o = w + M1 + f;
    d = r[o & M]; d += (r[(o + 1) & M] - d) * (q - f);
    v = s + decay * r[(w + U2 + u2) & M] + 0.7 * d; r[(w + M1) & M] = v; r[(w + T1) & M] = d - 0.7 * v;
    z1 += da * (r[(w + T1 + t1) & M] - z1);
    d = r[(w + P1 + p1) & M]; v = z1 * decay - 0.5 * d; r[(w + P1) & M] = v; r[(w + U1) & M] = d + 0.5 * v;
    q = m2 + e2; f = q | 0; o = w + M2 + f;
    d = r[o & M]; d += (r[(o + 1) & M] - d) * (q - f);
    v = s + decay * r[(w + U1 + u1) & M] + 0.7 * d; r[(w + M2) & M] = v; r[(w + T2) & M] = d - 0.7 * v;
    z2 += da * (r[(w + T2 + t2) & M] - z2);
    d = r[(w + P2 + p2) & M]; v = z2 * decay - 0.5 * d; r[(w + P2) & M] = v; r[(w + U2) & M] = d + 0.5 * v;
    // 0.45 brings the tail to about the same energy as what went in, so a wet level of 1 means "as much room as sound".
    L[i] = 0.45 * (r[(w + l1) & M] + r[(w + l2) & M] - r[(w + l3) & M] + r[(w + l4) & M] - r[(w + l5) & M] - r[(w + l6) & M] - r[(w + l7) & M]);
    R[i] = 0.45 * (r[(w + r1) & M] + r[(w + r2) & M] - r[(w + r3) & M] + r[(w + r4) & M] - r[(w + r5) & M] - r[(w + r6) & M] - r[(w + r7) & M]);
  }
  return [L, R];
}

/** Puts a sound in a room: the dry sound stays, reverb is added around it. */
export function room(x: Sound, sr: number, wet: number, o: Room = {}): Stereo {
  const y = plate(x, sr, o), s = isMono(x) ? [x, x] : x;
  gain(y, wet);
  put(y[0], s[0]); put(y[1], s[1]);
  return y;
}

/* ------------------------------------------------------------------ finishing */

/** Level of the loudest `win` seconds in dB, weighted the way the ear hears it (BS.1770 K-weighting). A mono sound counts as both speakers. */
export function loudness(x: Sound, sr: number, win = 0.2): number {
  const hop = Math.round((win * sr) / 4), y = (isMono(x) ? x.slice() : [x[0].slice(), x[1].slice()]) as Sound, both = isMono(x) ? 2 : 1, n = chans(x)[0].length, e = new Float64Array(Math.ceil(n / hop) + 3);
  hp(eq(y, sr, 'high', 1682, 4, 0.707), sr, 38, 0.5);
  for (const c of chans(y)) for (let k = 0, i = 0; i < n; k++) { let s = 0; for (const m = Math.min(n, i + hop); i < m; i++) s += c[i] * c[i]; e[k] += s * both; }
  let best = 0;
  for (let i = 0; i < e.length - 3; i++) best = Math.max(best, e[i] + e[i + 1] + e[i + 2] + e[i + 3]);
  return 10 * Math.log10(best / (hop * 4) + 1e-12);
}

/** Turns peaks down smoothly just before they arrive, so nothing passes `top`. In a loop the gain also joins up at the ends. */
export function limit<T extends Sound>(x: T, sr: number, top = 0.9, loop = false, release = 0.12): T {
  const cs = chans(x), B = 32, n = cs[0].length, m = Math.ceil(n / B), need = new Float32Array(m).fill(1), g = new Float32Array(m + 1);
  let hit = false;
  for (const c of cs) for (let i = 0; i < n; i++) { const v = Math.abs(c[i]); if (v > top) { hit = true; const k = (i / B) | 0; if (top / v < need[k]) need[k] = top / v; } }
  if (!hit) return x;
  for (let k = 0; k <= m; k++) g[k] = Math.min(need[k ? k - 1 : loop ? m - 1 : 0], need[k < m ? k : loop ? 0 : m - 1]);
  const up = B / (sr * release), down = B / (sr * 0.003);
  for (let pass = loop ? 2 : 1; pass--;) {
    for (let k = 1; k <= m; k++) g[k] = Math.min(g[k], g[k - 1] + up);
    if (loop) g[0] = Math.min(g[0], g[m]);
    for (let k = m - 1; k >= 0; k--) g[k] = Math.min(g[k], g[k + 1] + down);
    if (loop) g[m] = Math.min(g[m], g[0]);
  }
  return each(x, (c) => { for (let k = 0; k < m; k++) for (let i = k * B, e = Math.min(n, i + B), v = g[k], d = (g[k + 1] - v) / B; i < e; i++) { c[i] *= v; v += d; } });
}

/** Turns a steady texture into a loop: its last `sec` seconds are faded over its start. */
export function seam(x: Stereo, sr: number, sec: number): Stereo {
  const m = Math.round(sec * sr), n = x[0].length - m;
  return x.map((c) => { const y = c.slice(0, n); for (let i = 0; i < m; i++) y[i] = c[i] * Math.sqrt(i / m) + c[n + i] * Math.sqrt(1 - i / m); return y; }) as Stereo;
}

/** Turns a loop round so that it starts and ends where the wave is crossing zero. */
export function settle(x: Stereo): Stereo {
  const [l, r] = x, n = l.length;
  let best = Infinity, at = 0;
  for (let i = 0; i < n; i++) { const p = i ? i - 1 : n - 1, v = Math.abs(l[i]) + Math.abs(r[i]) + Math.abs(l[p]) + Math.abs(r[p]); if (v < best) { best = v; at = i; } }
  return x.map((c) => { const y = new Float32Array(n); y.set(c.subarray(at)); y.set(c.subarray(0, at), n - at); return y; }) as Stereo;
}

export interface Finish {
  /** Loudness aimed for, in dB. */
  loud?: number;
  /** Fades at the ends in seconds. */
  fin?: number; fout?: number;
  /** A loop keeps its length. A texture is turned to where the wave crosses zero; a 'beat' stays on its first beat and only gets tiny fades. */
  loop?: boolean | 'beat';
  /** Most the limiter may take off a spiky sound, in dB. */
  squash?: number;
  /** Saturation for very short hits, whose peaks would otherwise leave the body too quiet (1 = none, 3 = a lot). */
  dense?: number;
  top?: number;
  /** Seconds over which loudness is measured. */
  win?: number;
}
/** Last step for every effect: removes DC, trims the silent tail, sets the loudness, keeps peaks between 0.5 and `top`, and rounds off the ends. */
export function finish(x: Sound, sr: number, { loud = -15, fin = 0.0006, fout, loop = false, squash = 5, dense = 1, top = 0.9, win = 0.2 }: Finish = {}): Sound {
  if (loop) each(x, (c) => { let m = 0; for (let i = 0; i < c.length; i++) m += c[i]; m /= c.length; for (let i = 0; i < c.length; i++) c[i] -= m; });
  else hp(x, sr, 20, 0.7);
  let pk = 0;
  for (const c of chans(x)) for (let i = 0; i < c.length; i++) { const v = Math.abs(c[i]); if (v > pk) pk = v; }
  if (!pk) return x;
  if (dense > 1) { drive(gain(x, 1 / pk), dense); pk = 1; }
  if (!loop) {
    let e = 0;
    for (const c of chans(x)) { let i = c.length - 1; while (i > e && Math.abs(c[i]) < pk * 0.0012) i--; e = Math.max(e, i); }
    const n = Math.min(chans(x)[0].length, e + Math.round(sr * 0.01));
    x = isMono(x) ? x.slice(0, n) : [x[0].slice(0, n), x[1].slice(0, n)];
  }
  const n = chans(x)[0].length, sec = n / sr, out = Math.min(fout ?? (loop ? 0.0015 : 0.03), sec * 0.3);
  if (loop !== true) {
    each(x, (c) => { env(c, sr, 0, [fin, 1], [sec - fin - out, 1], [out, 0]); c[n - 1] = 0; });
    pk = 0;
    for (const c of chans(x)) for (let i = 0; i < n; i++) { const v = Math.abs(c[i]); if (v > pk) pk = v; }
  }
  gain(x, clamp(db(loud - loudness(x, sr, win)), 0.5 / pk, (top * db(squash)) / pk));
  limit(x, sr, top, !!loop);
  return loop === true && !isMono(x) ? settle(x) : x;
}
