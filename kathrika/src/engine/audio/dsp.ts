/** Audio processing on plain sample arrays. Runs in the worker and in tests; no browser APIs. */

export type Chans = Float32Array<ArrayBuffer>[];

/* ------------------------------------------------------------------ time stretch */

/**
 * Plays `src` back along `pos` (output second -> source second) without changing its pitch (WSOLA).
 * Each output grain is taken from near its ideal place, shifted to where it lines up best with the grain before.
 */
export function stretch(src: Chans, sr: number, outLen: number, pos: (t: number) => number): Chans {
  const hop = Math.round(sr * 0.02), size = hop * 2, seek = Math.round(sr * 0.011), dec = 6;
  const win = new Float32Array(size);
  for (let i = 0; i < size; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size);
  const len = src[0].length;
  const mono = new Float32Array(Math.ceil(len / dec) + 1);
  for (let i = 0; i < mono.length; i++) { let s = 0; for (const c of src) s += c[i * dec] ?? 0; mono[i] = s; }
  const out = src.map(() => new Float32Array(outLen + size));
  const m = Math.floor(hop / dec), range = Math.floor(seek / dec);
  let prev = -1;
  for (let o = -hop; o < outLen; o += hop) {
    const ideal = Math.round(pos(Math.max(0, (o + hop) / sr)) * sr) - hop;
    let at = ideal;
    if (prev >= 0) {
      const want = Math.floor((prev + hop) / dec), base = Math.floor(ideal / dec);
      let best = -Infinity;
      for (let d = -range; d <= range; d++) {
        const q = base + d;
        if (q < 0 || q + m >= mono.length || want + m >= mono.length) continue;
        let xy = 0, yy = 1e-6;
        for (let i = 0; i < m; i += 2) { const y = mono[q + i]; xy += mono[want + i] * y; yy += y * y; }
        const score = xy / Math.sqrt(yy) - Math.abs(d) * 1e-4;
        if (score > best) { best = score; at = q * dec; }
      }
    }
    for (let c = 0; c < src.length; c++) {
      const s = src[c], y = out[c];
      for (let i = 0; i < size; i++) { const k = o + i, j = at + i; if (k >= 0 && j >= 0 && j < len) y[k] += s[j] * win[i]; }
    }
    prev = at;
  }
  return out.map((c) => c.subarray(0, outLen));
}

/** Plain resampling along `pos`: speed and pitch change together. */
export function varispeed(src: Chans, sr: number, outLen: number, pos: (t: number) => number): Chans {
  return src.map((s) => {
    const y = new Float32Array(outLen);
    for (let i = 0; i < outLen; i++) y[i] = tap(s, pos(i / sr) * sr);
    return y;
  });
}

/** 4-point Hermite read between samples. */
export function tap(s: Float32Array, x: number): number {
  const i = Math.floor(x), f = x - i;
  const a = s[i - 1] ?? 0, b = s[i] ?? 0, c = s[i + 1] ?? 0, d = s[i + 2] ?? 0;
  const c1 = 0.5 * (c - a), c2 = a - 2.5 * b + 2 * c - 0.5 * d, c3 = 0.5 * (d - a) + 1.5 * (b - c);
  return ((c3 * f + c2) * f + c1) * f + b;
}

export function pitch(src: Chans, sr: number, semitones: number): Chans {
  const r = 2 ** (semitones / 12), n = src[0].length;
  const long = stretch(src, sr, Math.round(n * r), (t) => t / r);
  return long.map((s) => { const y = new Float32Array(n); for (let i = 0; i < n; i++) y[i] = tap(s, i * r); return y; });
}

/* ------------------------------------------------------------------ filters and effects */

type Biquad = 'low' | 'high' | 'band' | 'peak' | 'lowshelf' | 'highshelf';
export function biquad(s: Float32Array, sr: number, type: Biquad, f: number, q = 0.707, gain = 0): Float32Array<ArrayBuffer> {
  const w = (2 * Math.PI * Math.min(f, sr * 0.45)) / sr, cs = Math.cos(w), al = Math.sin(w) / (2 * q), A = 10 ** (gain / 40), sq = 2 * Math.sqrt(A) * al;
  let b0 = 1, b1 = 0, b2 = 0, a0 = 1, a1 = 0, a2 = 0;
  if (type === 'low') { b0 = b2 = (1 - cs) / 2; b1 = 1 - cs; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; }
  else if (type === 'high') { b0 = b2 = (1 + cs) / 2; b1 = -(1 + cs); a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; }
  else if (type === 'band') { b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; }
  else if (type === 'peak') { b0 = 1 + al * A; b1 = a1 = -2 * cs; b2 = 1 - al * A; a0 = 1 + al / A; a2 = 1 - al / A; }
  else {
    const k = type === 'lowshelf' ? 1 : -1;
    b0 = A * (A + 1 - k * (A - 1) * cs + sq); b1 = 2 * k * A * (A - 1 - k * (A + 1) * cs); b2 = A * (A + 1 - k * (A - 1) * cs - sq);
    a0 = A + 1 + k * (A - 1) * cs + sq; a1 = -2 * k * (A - 1 + k * (A + 1) * cs); a2 = A + 1 + k * (A - 1) * cs - sq;
  }
  b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;
  const y = new Float32Array(s.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < s.length; i++) {
    const x = s[i], v = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = v; y[i] = v;
  }
  return y;
}

/** Middle of each equaliser band. */
export const EQ_BANDS = [60, 230, 910, 3600, 12000];
/** Five bands, in decibels. */
export const equalise = (s: Chans, sr: number, db: number[]): Chans => s.map((c) => EQ_BANDS.reduce<Float32Array<ArrayBuffer>>((y, f, i) => (db[i] ? biquad(y, sr, i ? (i < 4 ? 'peak' : 'highshelf') : 'lowshelf', i ? (i < 4 ? f : 8000) : 110, i % 4 ? 0.8 : 0.707, db[i]) : y), c));

const each = (s: Chans, f: (c: Float32Array<ArrayBuffer>, i: number) => Float32Array<ArrayBuffer>): Chans => s.map(f);
const mixIn = (dry: Chans, wet: Chans, d: number, w: number): Chans => dry.map((c, k) => c.map((v, i) => v * d + wet[k][i] * w));

export function echo(s: Chans, sr: number, time: number, feedback: number, wet: number, tone = 3500): Chans {
  return each(s, (c, k) => {
    const d = Math.round(sr * time * (k ? 1.03 : 1)), y = new Float32Array(c.length), buf = new Float32Array(d);
    const a = Math.exp((-2 * Math.PI * tone) / sr);
    let p = 0, lp = 0;
    for (let i = 0; i < c.length; i++) { const e = buf[p]; lp = e * (1 - a) + lp * a; buf[p] = c[i] + lp * feedback; y[i] = c[i] + e * wet; p = (p + 1) % d; }
    return y;
  });
}

/** Small Schroeder-Moorer room. `size` 0..1. */
export function reverb(s: Chans, sr: number, size: number, wet: number, damp = 0.4): Chans {
  const combs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617], alls = [556, 441, 341, 225];
  const fb = 0.7 + size * 0.27, k = sr / 44100;
  const n = s[0].length, input = new Float32Array(n);
  for (const c of s) for (let i = 0; i < n; i++) input[i] += c[i] * 0.03;
  const tails = s.map((_, ch) => {
    let y = new Float32Array(n);
    for (const len of combs) {
      const buf = new Float32Array(Math.round((len + ch * 23) * k));
      let p = 0, lp = 0;
      for (let i = 0; i < n; i++) { const v = buf[p]; lp = v * (1 - damp) + lp * damp; buf[p] = input[i] + lp * fb; y[i] += v; if (++p === buf.length) p = 0; }
    }
    for (const len of alls) {
      const buf = new Float32Array(Math.round((len + ch * 23) * k)), z = new Float32Array(n);
      let p = 0;
      for (let i = 0; i < n; i++) { const v = buf[p]; z[i] = v - y[i]; buf[p] = y[i] + v * 0.5; if (++p === buf.length) p = 0; }
      y = z;
    }
    return y;
  });
  return mixIn(s, tails, 1 - wet * 0.35, wet * 3);
}

const ring = (s: Chans, sr: number, f: number, amt: number) => each(s, (c) => c.map((v, i) => v * (1 - amt + amt * Math.sin((2 * Math.PI * f * i) / sr))));
const drive = (s: Chans, k: number) => each(s, (c) => c.map((v) => Math.tanh(v * k) / Math.tanh(k)));
const chorus = (s: Chans, sr: number, voices: number, depth: number, wet: number): Chans => each(s, (c, ch) => {
  const y = c.slice();
  for (let v = 0; v < voices; v++) {
    const base = 0.014 + v * 0.007, w = (2 * Math.PI * (0.35 + v * 0.23)) / sr, ph = v * 2.1 + ch * 1.3;
    for (let i = 0; i < c.length; i++) y[i] += tap(c, i - (base + depth * Math.sin(w * i + ph)) * sr) * wet;
  }
  return y.map((x) => x / (1 + voices * wet * 0.6));
});
const crush = (s: Chans, hold: number, bits: number) => each(s, (c) => { const q = 2 ** bits; let h = 0; return c.map((v, i) => (i % hold ? h : (h = Math.round(v * q) / q))); });
const bp = (s: Chans, sr: number, lo: number, hi: number) => each(s, (c) => biquad(biquad(biquad(c, sr, 'high', lo), sr, 'high', lo), sr, 'low', hi));
const gain = (s: Chans, g: number) => each(s, (c) => c.map((v) => v * g));

export interface VoiceDef { id: string; name: string; ml: string; fn(s: Chans, sr: number): Chans }
export const VOICES: VoiceDef[] = [
  { id: 'chipmunk', name: 'Chipmunk', ml: 'അണ്ണാൻ', fn: (s, r) => pitch(s, r, 8) },
  { id: 'child', name: 'Child', ml: 'കുട്ടി', fn: (s, r) => each(pitch(s, r, 5), (c) => biquad(c, r, 'highshelf', 3000, 0.7, 3)) },
  { id: 'high', name: 'Higher', ml: 'ഉയർന്ന ശബ്ദം', fn: (s, r) => pitch(s, r, 3) },
  { id: 'deep', name: 'Deeper', ml: 'താഴ്ന്ന ശബ്ദം', fn: (s, r) => pitch(s, r, -3) },
  { id: 'giant', name: 'Giant', ml: 'രാക്ഷസൻ', fn: (s, r) => reverb(each(pitch(s, r, -8), (c) => biquad(c, r, 'lowshelf', 180, 0.7, 5)), r, 0.4, 0.18) },
  { id: 'monster', name: 'Monster', ml: 'ഭീകരൻ', fn: (s, r) => gain(drive(mixIn(pitch(s, r, -7), pitch(s, r, -12), 0.8, 0.6), 3), 0.7) },
  { id: 'robot', name: 'Robot', ml: 'റോബോട്ട്', fn: (s, r) => gain(echo(ring(s, r, 62, 0.85), r, 0.011, 0.55, 0.7, 6000), 1.1) },
  { id: 'alien', name: 'Alien', ml: 'അന്യഗ്രഹജീവി', fn: (s, r) => chorus(ring(pitch(s, r, 4), r, 180, 0.5), r, 2, 0.004, 0.7) },
  { id: 'phone', name: 'Phone call', ml: 'ഫോൺ', fn: (s, r) => gain(drive(bp(s, r, 420, 3200), 2.4), 0.8) },
  { id: 'radio', name: 'Old radio', ml: 'പഴയ റേഡിയോ', fn: (s, r) => gain(drive(bp(s, r, 320, 4200), 4), 0.65) },
  { id: 'mega', name: 'Megaphone', ml: 'മെഗാഫോൺ', fn: (s, r) => gain(echo(drive(bp(s, r, 550, 3800), 6), r, 0.09, 0.2, 0.25), 0.6) },
  { id: 'mic', name: 'Stage mic', ml: 'സ്റ്റേജ് മൈക്ക്', fn: (s, r) => reverb(echo(s, r, 0.16, 0.25, 0.28), r, 0.55, 0.22) },
  { id: 'room', name: 'Room', ml: 'മുറി', fn: (s, r) => reverb(s, r, 0.2, 0.24, 0.5) },
  { id: 'hall', name: 'Hall', ml: 'ഹാൾ', fn: (s, r) => reverb(s, r, 0.72, 0.36) },
  { id: 'cave', name: 'Cave', ml: 'ഗുഹ', fn: (s, r) => reverb(echo(s, r, 0.24, 0.45, 0.35, 2200), r, 0.92, 0.5, 0.25) },
  { id: 'echo', name: 'Echo', ml: 'മാറ്റൊലി', fn: (s, r) => echo(s, r, 0.32, 0.48, 0.5) },
  { id: 'water', name: 'Underwater', ml: 'വെള്ളത്തിനടിയിൽ', fn: (s, r) => gain(chorus(each(s, (c) => biquad(biquad(c, r, 'low', 620), r, 'low', 900)), r, 2, 0.005, 0.6), 1.5) },
  { id: 'choir', name: 'Choir', ml: 'ഗായകസംഘം', fn: (s, r) => reverb(chorus(s, r, 4, 0.004, 0.6), r, 0.6, 0.25) },
  { id: 'lofi', name: 'Lo-fi', ml: 'ലോ-ഫൈ', fn: (s, r) => crush(each(s, (c) => biquad(c, r, 'low', 5200)), 5, 7) },
  { id: 'tremble', name: 'Trembling', ml: 'വിറയൽ', fn: (s, r) => each(s, (c) => c.map((v, i) => v * (0.62 + 0.38 * Math.sin((2 * Math.PI * 6.5 * i) / r)))) },
  { id: 'warm', name: 'Warm voice', ml: 'മധുരശബ്ദം', fn: (s, r) => reverb(each(s, (c) => biquad(biquad(biquad(c, r, 'high', 80), r, 'lowshelf', 220, 0.7, 3), r, 'highshelf', 7000, 0.7, 3)), r, 0.25, 0.1) },
];
export const voiceById = (id: string | undefined) => VOICES.find((v) => v.id === id);

const level = (s: Chans) => { let t = 0, n = 0; for (const c of s) for (let i = 0; i < c.length; i += 3) { t += c[i] * c[i]; n++; } return Math.sqrt(t / Math.max(1, n)); };
/** Applies a voice preset at the loudness of the original. */
export function applyVoice(id: string, s: Chans, sr: number): Chans {
  const v = voiceById(id);
  if (!v) return s;
  const y = v.fn(s, sr), k = Math.min(4, level(s) / Math.max(1e-5, level(y)));
  return each(y, (c) => c.map((x) => { const u = x * k; return Math.abs(u) < 0.8 ? u : Math.sign(u) * (0.8 + 0.2 * Math.tanh((Math.abs(u) - 0.8) / 0.2)); }));
}

/* ------------------------------------------------------------------ FFT, denoise, beats */

class FFT {
  private cos: Float32Array; private sin: Float32Array; private rev: Uint32Array;
  constructor(readonly n: number) {
    this.cos = Float32Array.from({ length: n / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / n));
    this.sin = Float32Array.from({ length: n / 2 }, (_, i) => Math.sin((2 * Math.PI * i) / n));
    const bits = Math.log2(n);
    this.rev = Uint32Array.from({ length: n }, (_, i) => { let r = 0; for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b); return r; });
  }
  run(re: Float32Array, im: Float32Array, inverse = false) {
    const { n, rev, cos, sin } = this;
    for (let i = 0; i < n; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    const s = inverse ? 1 : -1;
    for (let len = 2; len <= n; len <<= 1) {
      const h = len >> 1, step = n / len;
      for (let i = 0; i < n; i += len) for (let k = 0; k < h; k++) {
        const c = cos[k * step], d = s * sin[k * step], a = i + k, b = a + h;
        const x = re[b] * c - im[b] * d, y = re[b] * d + im[b] * c;
        re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y;
      }
    }
    if (inverse) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
  }
}

/** Turns down steady noise (fans, wind hiss, traffic hum). `amount` 0..1. */
export function denoise(s: Chans, sr: number, amount: number): Chans {
  const N = 1024, hop = 256, half = N / 2 + 1, fft = new FFT(N);
  const win = Float32Array.from({ length: N }, (_, i) => Math.sqrt(0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N)));
  const floor = 1 - 0.96 * amount, over = 1.2 + 2 * amount;
  return s.map((x) => {
    const frames = Math.max(1, Math.ceil(x.length / hop) + 3), re = new Float32Array(N), im = new Float32Array(N);
    // noise level per band: a low percentile of its loudness over the whole clip
    const step = Math.max(1, Math.floor(frames / 400)), hist: number[][] = Array.from({ length: half }, () => []);
    const load = (f: number) => { im.fill(0); for (let i = 0; i < N; i++) re[i] = (x[(f - 3) * hop + i] ?? 0) * win[i]; fft.run(re, im); };
    for (let f = 3; f < frames; f += step) { load(f); for (let b = 0; b < half; b++) hist[b].push(re[b] * re[b] + im[b] * im[b]); }
    const noise = hist.map((h) => { h.sort((a, b) => a - b); const live = h.filter((v) => v > 1e-9); return (live[Math.floor(live.length * 0.18)] ?? 0) * 2.2; });
    const y = new Float32Array(x.length + N * 2), g = new Float32Array(half).fill(1);
    for (let f = 0; f < frames; f++) {
      load(f);
      for (let b = 0; b < half; b++) {
        const p = re[b] * re[b] + im[b] * im[b];
        const want = Math.max(floor, 1 - (over * noise[b]) / (p + 1e-12));
        g[b] += (want - g[b]) * (want > g[b] ? 0.65 : 0.22); // opens fast, closes slowly
      }
      for (let b = 0; b < half; b++) {
        const k = (g[Math.max(0, b - 1)] + g[b] * 2 + g[Math.min(half - 1, b + 1)]) / 4;
        re[b] *= k; im[b] *= k;
        if (b > 0 && b < half - 1) { re[N - b] *= k; im[N - b] *= k; }
      }
      fft.run(re, im, true);
      const o = f * hop;
      for (let i = 0; i < N; i++) y[o + i] += re[i] * win[i] * 0.5;
    }
    return y.subarray(3 * hop, 3 * hop + x.length);
  });
}

/** Beat times in seconds. */
export function findBeats(s: Chans, sr: number): { bpm: number; beats: number[] } {
  const N = 1024, hop = 512, fft = new FFT(N), rate = sr / hop;
  const n = Math.max(0, Math.floor((s[0].length - N) / hop));
  if (n < rate * 2) return { bpm: 0, beats: [] };
  const re = new Float32Array(N), im = new Float32Array(N), last = new Float32Array(40), flux = new Float32Array(n);
  const edge = Array.from({ length: 41 }, (_, i) => Math.round(((40 * (sr / 2 / 40) ** (i / 40)) / (sr / 2)) * (N / 2)));
  for (let f = 0; f < n; f++) {
    im.fill(0);
    for (let i = 0; i < N; i++) { let v = 0; for (const c of s) v += c[f * hop + i]; re[i] = v * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N)); }
    fft.run(re, im);
    let sum = 0;
    for (let b = 0; b < 40; b++) {
      let e = 0;
      for (let k = edge[b]; k <= Math.max(edge[b], edge[b + 1] - 1); k++) e += Math.hypot(re[k], im[k]);
      const l = Math.log1p(e * 8);
      sum += Math.max(0, l - last[b]) * (b < 12 ? 1.6 : 1);
      last[b] = l;
    }
    flux[f] = sum;
  }
  // subtract the local average so quiet passages count too
  const env = new Float32Array(n), w = Math.round(rate * 0.4);
  for (let i = 0; i < n; i++) { let m = 0, c = 0; for (let j = Math.max(0, i - w); j < Math.min(n, i + w); j++) { m += flux[j]; c++; } env[i] = Math.max(0, flux[i] - m / c); }
  let bestLag = 0, best = -1;
  const ac = (lag: number) => { let v = 0; for (let i = lag; i < n; i++) v += env[i] * env[i - lag]; return v / (n - lag); };
  for (let lag = Math.round((60 / 190) * rate); lag <= Math.round((60 / 60) * rate); lag++) {
    const bpm = (60 * rate) / lag;
    const v = (ac(lag) + 0.5 * ac(lag * 2) + 0.25 * ac(lag * 3)) * Math.exp(-0.5 * (Math.log2(bpm / 118) / 0.9) ** 2);
    if (v > best) { best = v; bestLag = lag; }
  }
  if (!bestLag || best <= 0) return { bpm: 0, beats: [] };
  // dynamic programming: beats fall on strong onsets and keep an even pace
  const score = new Float32Array(n), from = new Int32Array(n).fill(-1);
  for (let i = 0; i < n; i++) {
    let b = 0, k = -1;
    for (let j = i - Math.round(bestLag * 1.8); j <= i - Math.round(bestLag * 0.55); j++) {
      if (j < 0) continue;
      const v = score[j] - 6 * Math.log((i - j) / bestLag) ** 2 * (best ** 0.5 + 0.1);
      if (k < 0 || v > b) { b = v; k = j; }
    }
    score[i] = env[i] + Math.max(0, b); from[i] = b > 0 ? k : -1;
  }
  let i = n - 1;
  for (let j = Math.max(0, n - bestLag * 2); j < n; j++) if (score[j] > score[i]) i = j;
  const beats: number[] = [];
  for (; i >= 0; i = from[i]) beats.push((i * hop + N / 4) / sr);
  return { bpm: Math.round((60 * rate) / bestLag), beats: beats.reverse() };
}
