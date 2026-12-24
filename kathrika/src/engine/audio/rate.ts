/** Sound that a decoder gives in pieces, written down at one rate as if it had come in one. No browser APIs. */

export const i16 = (v: number) => (v >= 1 ? 32767 : v <= -1 ? -32768 : Math.round(v * 32767));

/** How many samples on each side have a say in one that lies between two of them. Even: they are added up four at a time. */
const WIDE = 10;
/** A piece that begins this close to the end of the one before goes on from it, in seconds: files round their times, some to whole milliseconds. */
const NEAR = 0.01;

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
/** Bessel function, for the shape of the window. */
const i0 = (x: number) => { let s = 1, t = 1; for (let k = 1; k < 30; k++) { t *= (x / 2 / k) ** 2; s += t; } return s; };

interface Rows { /** From one sample to the next, in the file: `a` / `b`. */ a: number; b: number; half: number; w: Float32Array }
const known = new Map<string, Rows>();
/** The weights for each of the places between two samples that can come up. What is too high for the slower of both rates is left out: it would come back as another tone. */
function rows(from: number, to: number): Rows {
  const key = `${from}>${to}`, had = known.get(key);
  if (had) return had;
  const g = gcd(from, to), a = from / g, b = to / g, cut = Math.min(1, to / from), half = 2 * Math.ceil(WIDE / cut / 2), w = new Float32Array(b * half * 2), beta = 6.5;
  for (let p = 0; p < b; p++) {
    let sum = 0;
    for (let j = 0; j < half * 2; j++) {
      const x = j - half + 1 - p / b, y = Math.PI * x * cut, u = x / half;
      sum += w[p * half * 2 + j] = Math.abs(u) >= 1 ? 0 : (y ? Math.sin(y) / y : 1) * (i0(beta * Math.sqrt(1 - u * u)) / i0(beta));
    }
    for (let j = 0; j < half * 2; j++) w[p * half * 2 + j] /= sum;
  }
  const r = { a, b, half, w };
  known.set(key, r);
  return r;
}

/** Writes pieces of any rate into `to`, whose samples are `rate` a second. `end` has to be called behind the last one. */
export class Joined {
  private from = 0; private at = 0; private got = 0; private first = 0; private n = 0;
  private r!: Rows;
  private tail: Float32Array[] = [];
  constructor(private to: Int16Array[], private rate: number) {}

  /** `src` has as many channels as `to`, and begins at second `at`. */
  add(src: Float32Array[], from: number, at: number) {
    if (from !== this.from || Math.abs(at - this.at - this.got / from) > NEAR) { this.end(); this.begin(from, at); }
    this.write(src);
  }
  private begin(from: number, at: number) {
    this.from = from; this.at = at; this.got = 0;
    this.first = Math.round(at * this.rate);
    this.n = Math.max(0, -this.first);
    this.r = rows(from, this.rate);
    this.tail = this.to.map(() => new Float32Array(this.r.half));
  }
  private write(src: Float32Array[]) {
    const { a, b, half, w } = this.r, len = src[0].length, had = this.tail[0].length, base = this.got - had, all = this.got + len;
    if (this.from === this.rate) {
      const k0 = Math.max(0, -this.first - this.got), end = Math.min(len, this.to[0].length - this.first - this.got);
      this.to.forEach((y, c) => { for (let k = k0, o = this.first + this.got; k < end; k++) y[o + k] = i16(src[c][k]); });
      this.got = all;
      return;
    }
    const x = src.map((s, c) => { const y = new Float32Array(had + len); y.set(this.tail[c]); y.set(s, had); return y; }), taps = half * 2;
    // the last one for which everything on its right has come, and the last one that is wanted
    const end = Math.min(Math.ceil(((all - half) * b) / a), this.to[0].length - this.first);
    const { first } = this, whole = Math.floor(a / b), more = a % b;
    let n = this.n;
    this.to.forEach((y, c) => {
      const s = x[c];
      n = this.n;
      let i = Math.floor((n * a) / b), p = n * a - i * b;
      for (; n < end; n++) {
        const o = i - half + 1 - base, q = p * taps;
        let v = 0;
        for (let j = 0; j < taps; j += 4) v += s[o + j] * w[q + j] + s[o + j + 1] * w[q + j + 1] + s[o + j + 2] * w[q + j + 2] + s[o + j + 3] * w[q + j + 3];
        y[first + n] = v >= 1 ? 32767 : v <= -1 ? -32768 : Math.round(v * 32767);
        p += more;
        i += whole;
        if (p >= b) { p -= b; i++; }
      }
    });
    this.n = n;
    this.got = all;
    const keep = Math.min(x[0].length, Math.max(taps, all - (Math.floor((n * a) / b) - half + 1)));
    this.tail = x.map((s) => s.slice(s.length - keep));
  }
  /** Nothing comes behind the last piece, or not at once: what lies there is silence, and has its say in the last samples. */
  end() {
    if (this.from && this.from !== this.rate) this.write(this.to.map(() => new Float32Array(this.r.half)));
    this.from = 0;
  }
}

/** How much of each channel goes to the left and to the right, by their number. Browsers give left, right, middle, deep, then those behind. The deep one only shakes the seats. */
const L = [0.7, 0], R = [0, 0.7], MID = [0.5, 0.5], DEEP = [0, 0], BL = [0.5, 0], BR = [0, 0.5], BEHIND = [0.35, 0.35];
const SHARES: Record<number, number[][]> = {
  3: [L, R, MID], 4: [L, R, BEHIND, BEHIND], // two behind, or the middle and one behind
  5: [L, R, MID, BL, BR], 6: [L, R, MID, DEEP, BL, BR], 7: [L, R, MID, DEEP, BEHIND, BL, BR], 8: [L, R, MID, DEEP, BL, BR, BL, BR],
};
/** The sound of a film, with more than two channels, as two. What comes from the middle is mostly the voices. */
export function pair(ch: Float32Array[]): Float32Array[] {
  if (ch.length < 3) return ch;
  return [0, 1].map((side) => {
    const y = new Float32Array(ch[0].length);
    ch.forEach((s, c) => { const g = (SHARES[ch.length]?.[c] ?? [L, R][c] ?? BEHIND)[side]; if (g) for (let i = 0; i < y.length; i++) y[i] += s[i] * g; });
    return y;
  });
}
export const mono = (ch: Float32Array[]): Float32Array => { const [l, r] = pair(ch); return r ? l.map((v, i) => (v + r[i]) / 2) : l; };
