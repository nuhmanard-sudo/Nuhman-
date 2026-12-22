/**
 * Instruments that play notes. Single notes take (rate, pitch in Hz, held seconds, strength, take) and ring on after the hold.
 * Lines (flute, violin, nadaswaram, veena...) take a whole phrase, so notes can lean into each other the way breath and fingers do.
 */
import type { Stereo } from './types';
import { add, adsr, amp, bp, buf, burst, clamp, coarse, cycle, drive, each, env, eq, formants, gain, hp, lp, midi, modes, noise, play, pluck, put, rng, SAW, SQUARE, stereo, tail, tone, unison, wander, type Buf, type Mode, type Sound, type StringOpts } from './synth';

export type Inst = (sr: number, f: number, sec: number, v?: number, take?: number) => Sound;
const TAU = Math.PI * 2;

/* ------------------------------------------------------------------ keys */

/** Piano. Each partial is slightly sharp (stiff strings), upper ones die first, and the low ones are two strings that beat. */
export const piano = (sr: number, f: number, sec: number, v = 0.8, take = 1, soft = 0): Stereo => {
  const L: Mode[] = [], R: Mode[] = [], B = 0.00028 * (f / 262) ** 1.2, fc = (420 + 620 * v) * (1 - 0.45 * soft) + f * 0.55, ring = 9 * (262 / f) ** 0.55;
  for (let k = 1; k <= 26; k++) {
    const p = k * f * Math.sqrt(1 + B * k * k);
    if (p > 7500) break;
    const a = (0.35 + 0.65 * Math.abs(Math.sin(Math.PI * k * 0.122))) / (1 + (p / fc) ** 2.4) / (1 + (75 / p) ** 2), t = ring / (1 + 0.5 * (k - 1) + 0.035 * k * k);
    if (a < 0.0025) break;
    if (k < 6) { const d = 0.00012 + 0.00006 * k; L.push([p * (1 - d), a * 0.75, t], [p * (1 + d), a * 0.3, t * 1.5]); R.push([p * (1 + d), a * 0.75, t], [p * (1 - d), a * 0.3, t * 1.5]); } else { L.push([p, a, t]); R.push([p * 1.0001, a, t]); }
  }
  const len = sec + 0.28, felt = lp(noise(sr, 0.05, take + 60), sr, 900 + 1400 * v), out: Stereo = [modes(sr, len, L), modes(sr, len, R)];
  env(felt, sr, 0, [0.002, 1], [0.04, 0, -4]);
  return each(out, (c) => { put(c, felt, 0, 0.22 * v * (1 - 0.6 * soft)); put(c, modes(sr, 0.12, [[104, 0.09 * v, 0.1], [212, 0.05 * v, 0.07]])); env(c, sr, 0, [0.002 + 0.006 * soft, 1], [sec, 1], [0.26, 0, -4]); gain(c, 0.17); });
};
export const feltPiano: Inst = (sr, f, sec, v = 0.7, take = 1) => gain(piano(sr, f, sec, v * 0.75, take, 1), 1.65);

/** Electric piano: a soft sine that growls when struck hard, with a bell-like tine at the front. */
export const ePiano: Inst = (sr, f, sec, v = 0.7) => {
  const x = env(tone(sr, sec + 0.25, f), sr, 0, [0.003, 1], [sec, 0.32, -2.2], [0.24, 0, -3]);
  put(x, env(tone(sr, 0.5, f * 7.02), sr, 0, [0.002, 0.09 * v], [0.35, 0, -5]));
  const y = lp(hp(drive(x, 0.75 + 0.9 * v, 0.42), sr, f * 0.5), sr, 5200);
  const pan = (ph: number): Buf => amp(y.slice(), sr, (t) => 0.22 * (1 + 0.16 * Math.sin(TAU * 4.6 * t + ph)));
  return [pan(0), pan(Math.PI)];
};
/** Reed organ for bhajans: two reeds a hair apart and one an octave up, fed by uneven bellows. */
export const harmonium: Inst = (sr, f, sec, v = 0.8, take = 1) => {
  const c = cycle(sr, f, (k) => (0.34 / k ** 0.65) * (1 / (1 + ((k * f) / 2600) ** 2)) * (k % 2 ? 1 : 0.75), 40), y = unison(sr, sec + 0.12, c, f, 3, 4, take), w = wander(take + 3, 3);
  const hi = play(sr, sec + 0.12, c, f * 2.002);
  return each(y, (b) => { put(b, hi, 0, 0.22); amp(b, sr, (t) => 0.8 * (0.92 + 0.08 * w(t)) * v); env(b, sr, 0, [0.05, 1], [Math.max(0.01, sec - 0.05), 1], [0.11, 0, -2]); });
};
/** Pipe organ or soft church organ: a stack of sines. */
export const organ: Inst = (sr, f, sec, v = 0.8, take = 1) => {
  const c = cycle(sr, f, (k) => ({ 1: 0.5, 2: 0.34, 3: 0.12, 4: 0.2, 6: 0.06, 8: 0.09 })[k] ?? 0, 8), y = unison(sr, sec + 0.3, c, f, 2, 4, take);
  return each(y, (b) => { gain(b, 0.53 * v); env(b, sr, 0, [0.05, 1], [Math.max(0.01, sec - 0.05), 1], [0.28, 0, -3]); });
};

/* ------------------------------------------------------------------ plucked */

/** A string on a box: the body adds its own broad peaks. The hand stops the note after its hold. */
const string = (o: (f: number, v: number, take: number) => StringOpts, box: [number, number, number][], level: number, stop = 0.18): Inst => (sr, f, sec, v = 0.8, take = 1) => {
  const y = pluck(sr, sec + stop, f, { seed: take, ...o(f, v, take) });
  for (const [hz, dB, q] of box) eq(y, sr, 'bell', hz, dB, q);
  return gain(env(y, sr, 1, [sec, 1], [stop, 0, -2]), level * (0.45 + 0.55 * v));
};
export const nylon = string((f, v, t) => ({ t60: 2.6 * (220 / f) ** 0.4, hi: 0.13 + 0.12 * v, pos: 0.18 + 0.012 * (t % 4), hard: 0.28 + 0.14 * v, scrape: 0.05 }), [[104, 4, 2], [208, 3.5, 1.8], [430, 2, 1.4]], 0.5);
export const steel = string((f, v, t) => ({ t60: 3.4 * (220 / f) ** 0.4, hi: 0.32 + 0.25 * v, pos: 0.13 + 0.01 * (t % 4), hard: 0.42 + 0.2 * v, scrape: 0.12 }), [[112, 4, 2], [225, 2.5, 1.8], [2600, 2.5, 0.9]], 0.56);
export const muted = string((f, v) => ({ t60: 0.32, hi: 0.08, pos: 0.14, hard: 0.36 + 0.16 * v, scrape: 0.1 }), [[180, 3, 1.4], [900, 2, 1]], 1.25, 0.05);
export const ukulele = string((f, v, t) => ({ t60: 0.95 * (440 / f) ** 0.35, hi: 0.12 + 0.08 * v, pos: 0.23 + 0.015 * (t % 3), hard: 0.36 + 0.12 * v, scrape: 0.08 }), [[290, 4, 1.6], [560, 3, 1.5], [1300, 2, 1]], 0.65, 0.1);
export const harp = string((f, v) => ({ t60: 3.2 * (262 / f) ** 0.45, hi: 0.22, pos: 0.38, hard: 0.3 + 0.16 * v, scrape: 0.02 }), [[180, 2, 1.2], [420, 2, 1]], 0.53, 0.5);
export const pizz = string((f, v) => ({ t60: 0.36 * (300 / f) ** 0.3, hi: 0.07, pos: 0.17, hard: 0.27 + 0.16 * v, scrape: 0.06 }), [[275, 5, 2], [460, 4, 2], [1050, 3, 1.2]], 0.92, 0.12);
/** Oud: paired strings that never quite agree, a dark box, a quill stroke. */
export const oud: Inst = (sr, f, sec, v = 0.8, take = 1) => {
  const o: StringOpts = { t60: 1.15 * (150 / f) ** 0.35, hi: 0.13 + 0.08 * v, pos: 0.11, hard: 0.34 + 0.16 * v, scrape: 0.16 };
  const y = pluck(sr, sec + 0.12, f, { ...o, seed: take });
  put(y, pluck(sr, sec + 0.12, f * 1.0021, { ...o, seed: take + 40, pos: 0.13 }), sr * 0.004, 0.85);
  eq(eq(eq(y, sr, 'bell', 118, 4, 1.8), sr, 'bell', 290, 4, 1.6), sr, 'bell', 720, 2.5, 1.2);
  put(y, burst(sr, take, 1800, 0.8, 0.012), 0, 0.22 * v);
  return gain(env(y, sr, 1, [sec, 1], [0.12, 0, -2]), 0.5 * (0.45 + 0.55 * v));
};
/** Electric bass played with fingers, and an upright with a shorter, woodier note. */
export const bassGuitar: Inst = (sr, f, sec, v = 0.8, take = 1) => {
  const y = pluck(sr, sec + 0.06, f, { t60: 3, hi: 0.1 + 0.06 * v, pos: 0.15, hard: 0.2 + 0.12 * v, scrape: 0.04, seed: take });
  put(y, env(tone(sr, sec + 0.06, f), sr, 0, [0.008, 0.3], [sec, 0.14, -1]));
  return gain(env(lp(y, sr, 2300), sr, 1, [sec, 1], [0.055, 0]), 0.52 * (0.5 + 0.5 * v));
};
export const upright: Inst = (sr, f, sec, v = 0.8, take = 1) => {
  const y = pluck(sr, sec + 0.08, f, { t60: 1.5, hi: 0.05, pos: 0.24, hard: 0.2 + 0.08 * v, scrape: 0.08, seed: take });
  eq(eq(y, sr, 'bell', 100, 3, 1.4), sr, 'bell', 620, 3, 1);
  put(y, env(tone(sr, sec + 0.08, f), sr, 0, [0.012, 0.32], [sec, 0.08, -2])); put(y, burst(sr, take, 420, 0.8, 0.03), 0, 0.16 * v);
  return gain(env(lp(y, sr, 1700), sr, 1, [sec, 1], [0.075, 0]), 0.55 * (0.5 + 0.5 * v));
};

/* ------------------------------------------------------------------ synths */

export interface SynthOpts { cut?: number; peak?: number; decay?: number; q?: number; att?: number; rel?: number; sus?: number; voices?: number; cents?: number; wave?: (k: number) => number; k?: number; vib?: number; level?: number }
/** Subtractive synth: detuned waves through a filter that opens to `peak` and settles at `cut`. */
export const synth = ({ cut = 1200, peak = 4000, decay = 0.2, q = 0.9, att = 0.005, rel = 0.12, sus = 0.7, voices = 3, cents = 9, wave = SAW, k = 0, vib = 0, level = 1 }: SynthOpts = {}): Inst => (sr, f, sec, v = 0.8, take = 1) => {
  const y = unison(sr, sec + rel, cycle(sr, f, wave), f, voices, cents, take, vib), top = cut + (peak - cut) * (0.4 + 0.6 * v);
  lp(y, sr, (t) => cut + (top - cut) * Math.exp(-t / decay), q);
  each(y, (c) => { if (k) drive(c, k); adsr(c, sr, att, decay * 1.6, sus, sec, rel); });
  return gain(y, 0.4 * level * (0.5 + 0.5 * v));
};
export const pluckSynth = synth({ cut: 500, peak: 6500, decay: 0.09, sus: 0.12, rel: 0.16, voices: 4, cents: 12, level: 2 });
export const superSaw = synth({ cut: 5200, peak: 9000, decay: 0.3, sus: 0.85, rel: 0.18, voices: 7, cents: 19, att: 0.006, level: 0.85 });
export const pad = synth({ cut: 1300, peak: 900, decay: 0.8, sus: 0.9, rel: 0.9, voices: 4, cents: 13, att: 0.45, level: 0.87 });
export const squareLead = synth({ cut: 2600, peak: 5200, decay: 0.12, sus: 0.6, rel: 0.05, voices: 2, cents: 5, wave: SQUARE, level: 1.25 });
export const synthBass = (o: SynthOpts = {}): Inst => { const s = synth({ cut: 260, peak: 1900, decay: 0.12, q: 1.6, sus: 0.7, rel: 0.05, voices: 2, cents: 6, k: 1.6, ...o }); return (sr, f, sec, v = 0.8, take = 1) => { const y = s(sr, f, sec, v, take) as Stereo, sub = env(tone(sr, sec + 0.05, f), sr, 0, [0.004, 0.36], [sec, 0.28], [0.045, 0]); return each(y, (c) => put(c, sub)); }; };
/** Warm pad of sines and triangles for gentle beds. */
export const softPad: Inst = (sr, f, sec, v = 0.8, take = 1) => {
  const y = unison(sr, sec + 1, cycle(sr, f, (k) => [0.5, 0.2, 0.12, 0.05, 0.04][k - 1] ?? 0, 5), f, 3, 8, take, 0.002);
  return each(y, (c) => { gain(c, 0.51 * v); env(c, sr, 0, [Math.min(0.5, sec * 0.4), 1, -1], [Math.max(0.01, sec - Math.min(0.5, sec * 0.4)), 0.9], [0.98, 0, -2.5]); });
};
/** String section: players drift apart in pitch and vibrato, the bow swells in, wood colours the tone. */
export const strings = (att = 0.16, rel = 0.35, bright = 1): Inst => (sr, f, sec, v = 0.8, take = 1) => {
  const y = unison(sr, sec + rel, cycle(sr, f, (k) => 0.55 / k / (1 + ((k * f) / (3400 * bright)) ** 2)), f, 5, 15, take, 0.0045);
  lp(eq(eq(y, sr, 'bell', 480, 2.5, 1.2), sr, 'bell', 2700, 2, 1), sr, (t) => (1500 + 3200 * bright * v) * Math.min(1, 0.35 + t / (att * 1.6)));
  return each(y, (c) => { gain(c, 0.42 * (0.4 + 0.6 * v)); env(c, sr, 0, [Math.min(att, sec * 0.7), 1, -1], [Math.max(0.005, sec - Math.min(att, sec * 0.7)), 0.86], [rel, 0, -2.5]); });
};
/** Brass section: the tone opens with the breath and starts a touch flat. */
export const brass = (att = 0.05, rel = 0.14, bright = 1): Inst => (sr, f, sec, v = 0.8, take = 1) => {
  const y = unison(sr, sec + rel, cycle(sr, f, (k) => 0.55 / k ** 0.85), (t) => f * (1 - 0.018 * Math.exp(-t / 0.03)), 3, 9, take, 0.0025);
  eq(lp(y, sr, (t) => f * 1.3 + (900 + 3600 * v * bright) * Math.min(1, t / att) * (0.62 + 0.38 * Math.exp(-t / 0.18)), 0.9), sr, 'bell', 1250, 3, 1);
  return each(y, (c) => { gain(c, 0.31 * (0.4 + 0.6 * v)); env(c, sr, 0, [att, 1, -1], [Math.max(0.005, sec - att), 0.82], [rel, 0, -3]); });
};
/** Choir: many voices on one vowel. */
export const choir = (vowel: [number, number, number][], att = 0.3): Inst => (sr, f, sec, v = 0.8, take = 1) => {
  const y = unison(sr, sec + 0.6, cycle(sr, f, (k) => 1 / k ** 1.1, 60), f, 5, 20, take, 0.006), air = noise(sr, sec + 0.6, take + 7);
  return y.map((c) => { const z = formants(put(c, air, 0, 0.05), sr, vowel, 0.06); gain(z, 1.45 * v); return env(z, sr, 0, [Math.min(att, sec * 0.6), 1, -1], [Math.max(0.005, sec - Math.min(att, sec * 0.6)), 0.9], [0.58, 0, -2.5]); }) as Stereo;
};

/** Tanpura: a slow sweep of overtones runs down the string after each pluck, which is what makes the drone shimmer. */
export const tanpura: Inst = (sr, f, sec, v = 0.8, take = 1) => {
  const y = buf(sr, sec), n = Math.min(26, Math.floor((sr * 0.4) / f));
  for (let k = 1; k <= n; k++) {
    const peak = 0.03 + 0.9 * (1 - (k - 1) / 26) ** 2.2 * 0.6, a = (0.2 / k ** 0.45 / (1 + ((k * f) / 3600) ** 2)) * (1 - (k / (n + 1)) ** 3);
    put(y, env(tone(sr, sec, f * k * (1 + 0.00004 * k * k), 'sin', (take * k * 0.37) % 1), sr, 0, [0.004, a * 0.35], [peak, a, 1], [Math.max(0.05, sec - peak - 0.01), 0, -3.2]));
  }
  return gain(y, v * 0.92);
};

/* ------------------------------------------------------------------ lines */

export interface Note { t: number; d: number; m: number; v: number; /** Reached by sliding from the note before, without a new attack. */ slide?: boolean; /** Shaken: swings in pitch by this many semitones. */ shake?: number }
export interface Touch { glide?: number; att?: number; rel?: number; vib?: [rate: number, depth: number, delay: number]; scoop?: number; dip?: number; swell?: number }
/** Turns a phrase into pitch and level curves: slides, vibrato that grows on held notes, small dips where the tongue separates notes. */
export function contour(sr: number, notes: Note[], { glide = 0.05, att = 0.04, rel = 0.08, vib = [5.2, 0.18, 0.22], scoop = 0.3, dip = 0.35, swell = 0.12 }: Touch = {}): { sec: number; f: (t: number) => number; a: (t: number) => number } {
  const last = notes[notes.length - 1], sec = last.t + last.d + rel + 0.02, step = 16 / sr, n = Math.ceil(sec / step) + 3, F = new Float32Array(n), A = new Float32Array(n);
  let i = -1, p = notes[0].m - scoop, a = 0, from = 0, on = 0;
  const kg = 1 - Math.exp(-step / (glide * 0.45)), ka = 1 - Math.exp(-step / (att * 0.4)), kr = 1 - Math.exp(-step / (rel * 0.3)), quick = 1 - Math.exp(-step / 0.012);
  for (let j = 0; j < n; j++) {
    const t = j * step;
    if (i < notes.length - 1 && t >= notes[i + 1].t) {
      const prev = notes[i], x = notes[++i], joined = prev && x.t - (prev.t + prev.d) < 0.03;
      from = t; on = joined ? 1 : 0;
      if (!joined) p = x.m - scoop; else if (!x.slide) a *= 1 - dip;
    }
    const x = notes[Math.max(0, i)], age = t - from, held = i >= 0 && t < x.t + x.d;
    p += (x.m - p) * (x.slide || on ? kg : quick);
    const deep = vib[1] * clamp((age - vib[2]) / 0.25, 0, 1), sh = x.shake ? x.shake * Math.sin(TAU * 5.4 * age) * clamp(age / 0.12, 0, 1) * clamp((x.d - age) / 0.1, 0, 1) : 0;
    F[j] = midi(p + deep * Math.sin(TAU * vib[0] * age) + sh);
    const want = held ? x.v * (1 + swell * Math.sin(Math.PI * clamp(age / x.d, 0, 1))) : 0;
    a += (want - a) * (held ? ka : kr);
    A[j] = a;
  }
  // Rounds off the dips between notes in both directions, so a new tongue stroke never clicks.
  const k = 1 - Math.exp(-step / 0.0035);
  for (let j = 1, y = 0; j < n; j++) A[j] = y += (A[j] - y) * k;
  for (let j = n - 1, y = 0; j >= 0; j--) A[j] = y += (A[j] - y) * k;
  const at = (b: Float32Array) => (t: number): number => b[Math.min(n - 1, Math.round(t / step))];
  return { sec, f: at(F), a: at(A) };
}

/** Joins a soft and a full version of a tone by how hard it is played. */
const layered = (sr: number, c: ReturnType<typeof contour>, soft: Buf, full: Buf): Buf => {
  const x = amp(play(sr, c.sec, soft, c.f), sr, (t) => c.a(t) * (1 - clamp(c.a(t) * 1.1, 0, 1)));
  return put(x, amp(play(sr, c.sec, full, c.f), sr, (t) => c.a(t) * clamp(c.a(t) * 1.1, 0, 1)));
};
const top = (notes: Note[]): number => midi(Math.max(...notes.map((n) => n.m)) + 1);

export type Line = (sr: number, notes: Note[]) => Sound;
/** Bamboo flute: nearly a sine when soft, breathy at each attack. */
export const flute = (o: Touch = {}, breath = 1): Line => (sr, notes) => {
  const c = contour(sr, notes, { glide: 0.07, att: 0.06, rel: 0.1, vib: [5, 0.2, 0.25], scoop: 0.5, dip: 0.3, ...o }), hi = top(notes);
  const y = layered(sr, c, cycle(sr, hi, (k) => [0.6, 0.13, 0.05, 0.015][k - 1] ?? 0, 4), cycle(sr, hi, (k) => [0.6, 0.27, 0.16, 0.06, 0.035, 0.015][k - 1] ?? 0, 6));
  const air = noise(sr, c.sec, 301), tube = bp(air.slice(), sr, (t) => c.f(t) * 1.01, 5), puff = buf(sr, c.sec);
  for (const x of notes) if (!x.slide) put(puff, env(bp(noise(sr, 0.09, 310 + Math.round(x.m)), sr, 2300, 0.8), sr, 0, [0.012, 1], [0.07, 0, -3]), x.t * sr, x.v);
  put(y, amp(tube, sr, (t) => c.a(t) * 0.2 * breath)); put(y, amp(hp(air, sr, 3200), sr, (t) => c.a(t) * 0.018 * breath)); put(y, puff, 0, 0.09 * breath);
  return gain(y, 0.32);
};
/** Whistled tune. */
export const whistle = (o: Touch = {}): Line => (sr, notes) => {
  const c = contour(sr, notes, { glide: 0.05, att: 0.035, rel: 0.06, vib: [6, 0.22, 0.14], scoop: 0.8, dip: 0.5, ...o }), y = amp(play(sr, c.sec, cycle(sr, top(notes), (k) => [0.6, 0.03, 0.012][k - 1] ?? 0, 3), c.f), sr, c.a);
  return gain(put(y, amp(bp(noise(sr, c.sec, 321), sr, c.f, 7), sr, (t) => c.a(t) * 0.12)), 0.35);
};
/** Violin or cello: a bowed saw coloured by the box, with vibrato. */
export const violin = (o: Touch = {}, box = 1): Line => (sr, notes) => {
  const c = contour(sr, notes, { glide: 0.06, att: 0.07, rel: 0.12, vib: [5.6, 0.24, 0.18], scoop: 0.15, dip: 0.25, swell: 0.2, ...o }), hi = top(notes);
  const x = layered(sr, c, cycle(sr, hi, (k) => 0.5 / k ** 1.5), cycle(sr, hi, (k) => 0.5 / k ** 1.02));
  put(x, amp(bp(noise(sr, c.sec, 331), sr, 3300, 0.6), sr, (t) => c.a(t) * 0.035));
  for (const [f, g, q] of [[285, 5, 3], [470, 5, 3], [760, 3, 3], [1120, 3, 2.5], [2650, 5, 1.4]]) eq(x, sr, 'bell', f * box, g, q);
  return gain(lp(x, sr, 7200), 0.185);
};
/** Nadaswaram: a loud double reed, thick around 1.2 and 2.7 kHz, that hardly ever sits still on a note. */
export const nadaswaram = (o: Touch = {}): Line => (sr, notes) => {
  const c = contour(sr, notes, { glide: 0.09, att: 0.05, rel: 0.09, vib: [5.8, 0.28, 0.16], scoop: 0.9, dip: 0.3, ...o }), hi = top(notes);
  const x = amp(play(sr, c.sec, cycle(sr, hi, (k) => 0.4 / k ** 0.35), c.f), sr, c.a), w = wander(9, 30);
  amp(x, sr, (t) => 1 + 0.07 * w(t));
  const y = formants(x, sr, [[620, 2, 0.7], [1220, 3, 1], [2750, 3.5, 0.75], [4300, 4, 0.28]], 0.12);
  put(y, amp(bp(noise(sr, c.sec, 341), sr, 2900, 1), sr, (t) => c.a(t) * 0.05));
  return gain(drive(y, 1.1), 0.285);
};
/** One long horn (kombu, conch or a solo trumpet): bright only when blown hard. */
export const horn = (o: Touch = {}, bright = 1): Line => (sr, notes) => {
  const c = contour(sr, notes, { glide: 0.08, att: 0.09, rel: 0.12, vib: [4.8, 0.12, 0.3], scoop: 1.2, dip: 0.3, ...o }), x = play(sr, c.sec, cycle(sr, top(notes), (k) => 0.55 / k ** 0.8), c.f);
  lp(x, sr, (t) => c.f(t) * 1.2 + 3800 * bright * clamp(c.a(t), 0, 1.2) ** 2, 0.8); eq(x, sr, 'bell', 1150, 3, 1.2);
  put(x, amp(bp(noise(sr, c.sec, 351), sr, (t) => c.f(t) * 2.5, 1.2), sr, () => 0.05));
  return gain(amp(x, sr, c.a), 0.25);
};
/** A singer without words. The mouth opens with the strength of each note, so a phrase moves between "oh" and "ah". Below 1, `size` is a bigger person. */
export const voice = (o: Touch = {}, size = 1): Line => (sr, notes) => coarse(sr, 3, (low) => {
  const c = contour(low, notes, { glide: 0.07, att: 0.05, rel: 0.1, vib: [5.3, 0.28, 0.22], scoop: 1.3, dip: 0.6, ...o }), open = (t: number): number => clamp(c.a(t), 0, 1);
  const x = amp(play(low, c.sec, cycle(low, top(notes), (k) => 0.5 / k ** 1.05), c.f), low, c.a);
  put(x, amp(noise(low, c.sec, 361), low, (t) => c.a(t) * 0.05));
  return gain(formants(x, low, [[(t) => (420 + 330 * open(t)) * size, 6, 1], [(t) => (790 + 390 * open(t)) * size, 7, 0.62], [2550 * size, 8, 0.3], [3400 * size, 9, 0.14]], 0.06), 0.62);
});
/** The same tune sung together by a few people, each a little off in pitch and time. */
export const crew = (n: number, o: Touch = {}, size = 0.94): Line => (sr, notes) => {
  const r = rng(n), late = 0.035, parts = Array.from({ length: n }, () => ({ y: voice({ scoop: 0.6 + 1.4 * r(), vib: [4.8 + r(), 0.2 + 0.2 * r(), 0.2], ...o }, size * (0.94 + 0.12 * r()))(sr, notes.map((x) => ({ ...x, m: x.m + r() * 0.24 - 0.12 }))) as Buf, at: r() * late, pan: r() * 1.5 - 0.75 }));
  const out = stereo(sr, Math.max(...parts.map((p) => p.y.length)) / sr + late);
  for (const p of parts) add(out, p.y, p.at * sr, 1.1 / Math.sqrt(n), p.pan);
  return out;
};
/** Synth lead with portamento. */
export const lead = (o: Touch = {}, wave = SAW, cut = 3800): Line => (sr, notes) => {
  const c = contour(sr, notes, { glide: 0.045, att: 0.012, rel: 0.09, vib: [5.5, 0.16, 0.25], scoop: 0, dip: 0.12, swell: 0, ...o }), t = cycle(sr, top(notes), wave);
  const y = stereo(sr, c.sec);
  for (const [k, l, r] of [[1, 0.6, 0.6], [1.006, 0.55, 0.15], [0.994, 0.15, 0.55]]) { const x = play(sr, c.sec, t, (u) => c.f(u) * k, k * 7); put(y[0], x, 0, l); put(y[1], x, 0, r); }
  return each(y, (b) => gain(amp(lp(b, sr, (u) => cut * (0.5 + 0.5 * c.a(u)), 1.1), sr, c.a), 0.315));
};
/** Veena: plucked on a heavy string, then pulled sideways, so one stroke can carry several notes. The flat bridge adds a buzz. */
export const veena = (o: { t60?: number; buzz?: number } = {}): Line => (sr, notes) => {
  const { t60 = 3.6, buzz = 1 } = o, last = notes[notes.length - 1], y = buf(sr, last.t + last.d + 1);
  for (let i = 0; i < notes.length;) {
    let e = i + 1;
    while (e < notes.length && notes[e].slide) e++;
    const run = notes.slice(i, e), t0 = run[0].t, stop = e < notes.length ? notes[e].t - t0 : last.t + last.d + 0.9 - t0, sec = Math.max(0.05, stop + 0.03);
    const pitch = (t: number): number => {
      let m = run[0].m, sh = 0;
      for (const x of run) { const a = t - (x.t - t0); if (a < 0) break; const s = clamp(a / Math.min(0.11, x.d * 0.6), 0, 1); m += (x.m - m) * s * s * (3 - 2 * s); sh = x.shake ? x.shake * Math.sin(TAU * 5 * a) * clamp(a / 0.15, 0, 1) * clamp((x.d - a) / 0.15, 0, 1) : 0; }
      return midi(m + sh + 0.12 * Math.exp(-t / 0.03));
    };
    const x = pluck(sr, sec, run.length > 1 || run[0].shake ? pitch : midi(run[0].m), { t60, hi: 0.42, pos: 0.12, hard: 0.42 + 0.16 * run[0].v, scrape: 0.1, seed: i + 3 });
    put(y, tail(x, sr, 0.03), t0 * sr, run[0].v);
    put(y, burst(sr, i, 1500, 0.8, 0.014), t0 * sr, 0.1 * run[0].v);
    i = e;
  }
  eq(eq(eq(y, sr, 'bell', 210, 4, 1.6), sr, 'bell', 480, 3, 1.4), sr, 'bell', 1500, 2, 1);
  if (buzz) put(y, hp(drive(y.slice(), 5, 0.25), sr, 1700), 0, 0.07 * buzz);
  return gain(y, 0.51);
};
