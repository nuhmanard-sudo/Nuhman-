/** Finds silences, and where one recording lies in another. */

/** Loudness in decibels, one value per `step` seconds. */
export function levels(ch: Int16Array, sr: number, from: number, to: number, step = 0.02): Float32Array {
  const n = Math.max(1, Math.floor((to - from) / step)), out = new Float32Array(n), k = step * sr;
  for (let i = 0; i < n; i++) {
    let s = 0, c = 0;
    for (let j = Math.max(0, Math.floor(from * sr + i * k)), e = Math.min(ch.length, Math.floor(from * sr + (i + 1) * k)); j < e; j += 2) { const v = ch[j] / 32768; s += v * v; c++; }
    out[i] = 10 * Math.log10(s / Math.max(1, c) + 1e-9);
  }
  return out;
}

/** The same for a sound with two sides: the louder side of every moment, so that somebody who is on the right side alone is heard too. */
export function loudest(chs: readonly Int16Array[], sr: number, from: number, to: number, step = 0.02): Float32Array {
  const db = levels(chs[0], sr, from, to, step);
  for (const c of chs.slice(1)) levels(c, sr, from, to, step).forEach((v, k) => { if (v > db[k]) db[k] = v; });
  return db;
}

export interface Quiet { /** 0..1: how loud something may be and still count as silence. */ level: number; /** Shortest pause to take out, seconds. */ min: number; /** Left standing around the words, seconds. */ pad: number; /** Also finds the little that is said in a long silence. */ few?: boolean }
/** The stretches that hold sound, in seconds from the start of the list. */
export function spoken(db: ArrayLike<number>, step: number, o: Quiet): [number, number][] {
  const sorted = Float32Array.from(db).sort(), at = (q: number) => sorted[Math.floor((sorted.length - 1) * q)], floor = at(0.08), high = at(0.92);
  // Silent nearly all the way: what most of it stays below is the silence then, not the words. With `few` their loudest moment says how loud they are,
  // and only what is louder than silence counts, or a room that is never quite still would be taken for somebody talking
  const few = !!o.few && high < -62, loud = few ? sorted[sorted.length - 1] : high;
  if (loud < -62) return [];
  if (loud - floor < 7) return few ? [] : [[0, db.length * step]]; // equally loud all the way: nothing is a pause, and in a silence nothing is said
  const line = Math.max(floor + 3, floor + (loud - floor) * (0.12 + 0.6 * o.level), few ? -62 : -Infinity);
  const out: [number, number][] = [];
  for (let i = 0; i < db.length; i++) {
    if (db[i] < line) continue;
    const a = i * step - o.pad, b = (i + 1) * step + o.pad, l = out[out.length - 1];
    if (l && a - l[1] < Math.max(step, o.min - 2 * o.pad)) l[1] = b; else out.push([a, b]);
  }
  // a click on its own is not speech
  return out.filter(([a, b]) => b - a - 2 * o.pad >= 0.06).map(([a, b]) => [Math.max(0, a), Math.min(db.length * step, b)]);
}

/** How suddenly it gets louder: this is alike in two recordings even when their microphones are not. */
function onsets(db: Float32Array): Float32Array {
  const n = db.length, r = new Float32Array(n);
  let m = 0;
  for (let i = 1; i < n; i++) { r[i] = Math.max(0, Math.max(-60, db[i]) - Math.max(-60, db[i - 1])); m += r[i]; }
  m /= Math.max(1, n);
  for (let i = 0; i < n; i++) r[i] -= m;
  return r;
}
function best(a: Float32Array, b: Float32Array, lo: number, hi: number): { at: number; top: number; next: number; score: Float32Array } {
  const score = new Float32Array(hi - lo + 1);
  let top = -Infinity, k = lo;
  for (let d = lo; d <= hi; d++) {
    let s = 0, x = 0, y = 0;
    const i0 = Math.max(0, -d), i1 = Math.min(a.length, b.length - d);
    for (let i = i0; i < i1; i++) { const u = a[i], v = b[i + d]; s += u * v; x += u * u; y += v * v; }
    const share = (i1 - i0) / Math.min(a.length, b.length), v = i1 - i0 > 8 ? (s / Math.sqrt(x * y + 1e-6)) * Math.sqrt(Math.max(0, share)) : 0;
    score[d - lo] = v;
    if (v > top) { top = v; k = d; }
  }
  let next = 0;
  for (let d = lo; d <= hi; d++) if (Math.abs(d - k) > 6) next = Math.max(next, score[d - lo]);
  return { at: k, top, next, score };
}
export interface Heard { ch: Int16Array; sr: number; from: number; to: number }
/** Seconds into `b` at which the start of `a` is heard, or null when they do not seem to be the same moment. */
export function findOffset(a: Heard, b: Heard): number | null {
  const env = (s: Heard, step: number, from = s.from, to = s.to) => onsets(levels(s.ch, s.sr, from, to, step));
  const C = 0.04, F = 0.005, A = env(a, C), B = env(b, C), few = Math.min(A.length, B.length);
  if (few < 20) return null;
  const c = best(A, B, -(A.length - Math.round(few * 0.4)), B.length - Math.round(few * 0.4));
  if (c.top < 0.2) return null;
  // the same again with fine steps, only near that place
  const len = Math.min(a.to - a.from, 40), f = best(env(a, F, a.from, a.from + len), env(b, F), Math.round((c.at * C) / F) - 20, Math.round((c.at * C) / F) + 20);
  const near = f.at * F, w = waves(a, b, near);
  if (w && w.top > 0.3) return w.at;
  // no likeness in the waves themselves: believe the rhythm only when no other place comes close
  return c.top > 0.45 && c.top > c.next * 1.35 ? near : null;
}

/** The last few milliseconds come from the sound waves themselves, where both recordings are loud. */
function waves(a: Heard, b: Heard, near: number): { at: number; top: number } | null {
  const R = 4000, LEN = 8, SLACK = 0.06;
  const slow = (s: Heard, from: number, n: number) => { const y = new Float32Array(n), k = s.sr / R; let m = 0; for (let i = 0; i < n; i++) { let v = 0; const j0 = Math.round((from + i / R) * s.sr), q = Math.round(k); for (let j = j0; j < j0 + q; j++) v += s.ch[j] ?? 0; y[i] = v / q / 32768; m += y[i]; } m /= n; for (let i = 0; i < n; i++) y[i] -= m; return y; };
  const lo = Math.max(a.from, a.from - near + SLACK), hi = Math.min(a.to, a.from + (b.to - b.from) - near - SLACK), len = Math.min(LEN, hi - lo);
  if (len < 1) return null;
  let at = lo, loud = -1;
  for (let t = lo; t <= hi - len + 1e-6; t += 1) { const s = slow(a, t, Math.floor(len * 200)); let e = 0; for (const v of s) e += v * v; if (e > loud) { loud = e; at = t; } }
  const n = Math.floor(len * R), A = slow(a, at, n), pad = Math.round(SLACK * R), B = slow(b, b.from + at - a.from + near - SLACK, n + 2 * pad);
  let top = 0, k = pad, x = 0;
  for (const v of A) x += v * v;
  for (let d = 0; d <= 2 * pad; d++) { let s = 0, y = 0; for (let i = 0; i < n; i += 2) { s += A[i] * B[i + d]; y += B[i + d] * B[i + d]; } const v = (2 * s) / Math.sqrt(x * 2 * y + 1e-9); if (v > top) { top = v; k = d; } }
  return { at: near + (k - pad) / R, top };
}
