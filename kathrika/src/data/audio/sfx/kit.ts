/** Shared parts for the sound effects: the list builder and a few generators used in more than one group. */
import type { SfxDef, Stereo } from '../types';
import { add, amp, bp, buf, coarse, cycle, env, finish, formants, glide, hp, lerp, lp, modes, noise, play, put, rng, SAW, seam, stereo, sweepPan, tone, wander, wide, type Buf, type Finish, type Mod, type Sound } from '../synth';
import { kick, snare, hat } from '../drums';

/** Collects one file's effects. `group` sets the category and the finishing used by the effects that follow it. */
export function book() {
  const list: SfxDef[] = [];
  let cat = '', base: Finish = {};
  return {
    list,
    group: (id: string, o: Finish = {}): void => { cat = id; base = o; },
    s: (id: string, name: string, ml: string, gen: (sr: number) => Sound, o: Finish = {}): void => {
      const f = { ...base, ...o };
      list.push({ id, name, ml, cat, gen: (sr) => finish(gen(sr), sr, f) });
    },
  };
}

export interface Air {
  dur: number;
  /** Where in the sound it is nearest, 0..1. */
  peak?: number;
  /** Middle of the rushing band at the start, when nearest, and at the end. */
  f: [from: number, near: number, to: number];
  q?: number; low?: number; hiss?: number; seed?: number;
  pan?: [from: number, to: number];
  /** How suddenly it arrives and leaves. */
  curve?: [number, number];
  /** Flapping: beats per second and depth. */
  flap?: [rate: number, depth: number];
}
/** Rushing air: noise in a moving band that swells and passes, with gusts, a low push and hiss on top. */
export function air(sr: number, { dur, peak = 0.5, f, q = 1.1, low = 0.4, hiss = 0.4, seed = 1, pan = [-0.7, 0.7], curve = [3, -3], flap }: Air): Stereo {
  const tp = dur * peak, up = glide(f[0], f[1], tp, 1), down = glide(f[1], f[2], dur - tp, -1), at = (t: number): number => (t < tp ? up(t) : down(t - tp));
  const gust = wander(seed, 24), beat = (t: number): number => (flap ? 1 - flap[1] * (0.5 - 0.5 * Math.cos(6.2832 * flap[0] * t)) : 1);
  const layer = (n: number, g: number): Buf => {
    const x = bp(noise(sr, dur, seed + n, 'pink'), sr, at, q);
    put(x, bp(noise(sr, dur, seed + n + 1), sr, (t) => at(t) * 2.3, q * 1.4), 0, 0.35);
    if (hiss) put(x, env(hp(noise(sr, dur, seed + n + 2), sr, 5200), sr, 0, [tp, 1, curve[0]], [dur - tp, 0, curve[1]]), 0, 0.22 * hiss);
    if (low && !n) put(x, lp(noise(sr, dur, seed + 3, 'brown'), sr, 190), 0, low * 0.8);
    return env(amp(x, sr, (t) => g * (1 + 0.28 * gust(t)) * beat(t)), sr, 0, [tp, 1, curve[0]], [dur - tp, 0, curve[1]]);
  };
  const m = sweepPan(layer(0, 1), sr, (t) => lerp(pan[0], pan[1], 1 / (1 + Math.exp((-(t - tp) * 7) / dur)))), w = layer(10, 0.35);
  put(m[0], w); put(m[1], w, 0, -1);
  return m;
}

/** Small bright pieces falling: glass, coins, ice. */
export function shards(sr: number, n: number, span: number, seed: number, { lo = 2200, hi = 9500, ring = 0.2, late = 2.2 } = {}): Stereo {
  const r = rng(seed), out = stereo(sr, span + ring * 1.6);
  for (let i = 0; i < n; i++) {
    const at = span * r() ** late, f = lo * (hi / lo) ** r(), t = ring * (0.3 + r());
    add(out, modes(sr, t * 1.2, [[f, 1, t], [f * 1.47, 0.6, t * 0.6], [f * 2.13, 0.35, t * 0.35]]), at * sr, (0.25 + 0.75 * r()) * (1 - (0.75 * at) / span), r() * 1.8 - 0.9);
  }
  return out;
}

/** A tiny piece of dance music to slow down, chop or rewind. */
export function snippet(sr: number, sec = 2): Buf {
  const y = new Float32Array(Math.round(sr * sec)), beat = 0.24;
  for (let b = 0; b * beat < sec; b++) {
    const at = b * beat * sr, root = [220, 220, 174.6, 196][(b >> 2) & 3];
    for (const k of [1, 1.2, 1.5, 1.8]) put(y, env(lp(play(sr, beat * 0.92, cycle(sr, root * k, SAW, 24), root * k), sr, 2600), sr, 0, [0.004, 1], [beat * 0.8, 0.35, -2], [0.03, 0]), at, 0.17);
    put(y, env(play(sr, beat * 0.9, cycle(sr, root / 4, SAW, 12), root / 4), sr, 0, [0.004, 1], [beat * 0.85, 0.2]), at, 0.35);
    if (b % 2 === 0) put(y, kick(sr, 1, b, { t60: 0.22 }), at, 0.7); else put(y, snare(sr, 0.8, b), at, 0.45);
    put(y, hat(sr, 0.8, b), at + (beat / 2) * sr, 0.3);
  }
  return y;
}

/** Opens and closes over time like a tremolo that can speed up: rate goes from a to b in `sec`. */
export const pulse = (a: number, b: number, sec: number, depth = 1) => (t: number): number => 1 - depth * (0.5 - 0.5 * Math.cos(6.2832 * (a * t + ((b - a) * t * t) / (2 * sec))));

/** Voice-like tone for whistles and hoots: a sine with a little second and third harmonic and breath. */
export function blow(sr: number, sec: number, f: Mod, { breath = 0.1, h2 = 0.12, h3 = 0.06, seed = 1, q = 6 } = {}): Buf {
  const fn = typeof f === 'function' ? f : (): number => f, y = tone(sr, sec, f);
  if (h2) put(y, tone(sr, sec, (t) => fn(t) * 2), 0, h2);
  if (h3) put(y, tone(sr, sec, (t) => fn(t) * 3), 0, h3);
  return put(y, bp(noise(sr, sec, seed), sr, (t) => fn(t) * 1.02, q), 0, breath * 3);
}

/** Vocal-tract resonances for a few vowels: [Hz, q, level]. */
export const VOWEL = {
  a: [[740, 8, 1], [1150, 9, 0.6], [2600, 10, 0.25], [3500, 12, 0.12]],
  e: [[480, 8, 1], [1850, 12, 0.45], [2550, 12, 0.3], [3500, 12, 0.1]],
  o: [[480, 8, 1], [830, 9, 0.5], [2500, 11, 0.08], [3400, 12, 0.05]],
  u: [[330, 7, 1], [700, 8, 0.25], [2300, 11, 0.04]],
} as Record<string, [number, number, number][]>;

/** Plays rows of hits on a grid of `step` seconds. Digits 1-9 are strengths, dots are rests. With `loop`, tails carry over to the start. */
export function grid(sr: number, step: number, rows: [steps: string, hit: (v: number, seed: number) => Sound, level?: number, pan?: number][], { extra = 0.8, loop = false, swing = 0, seed = 1 } = {}): Stereo {
  const lines = rows.map(([p]) => p.replace(/[^.1-9]/g, '')), r = rng(seed), out = stereo(sr, Math.max(...lines.map((l) => l.length)) * step + (loop ? 0 : extra));
  rows.forEach(([, hit, g = 1, pan = 0], k) => [...lines[k]].forEach((c, i) => {
    if (c !== '.') add(out, hit(+c / 9, seed + k * 50 + i), ((i + (i & 1 ? swing : 0)) * step + (i ? r() * 0.005 : 0)) * sr, (g * +c) / 9, pan, loop);
  }));
  return out;
}
/** Several versions of one sound, for hits that repeat too often to make each one afresh. */
export const pool = <T>(n: number, make: (i: number) => T): ((i: number) => T) => { const all = Array.from({ length: n }, (_, i) => make(i)); return (i) => all[i % n]; };

/** Puts one stroke after another at a rate that may change: engine firings, zip teeth, ratchets, wing beats. */
export function strokes(sr: number, sec: number, rate: (t: number) => number, hit: (i: number) => Buf, level: (t: number, i: number) => number = () => 1, { jitter = 0.03, seed = 1, extra = 0.2 } = {}): Buf {
  const y = buf(sr, sec + extra), r = rng(seed);
  for (let t = 0, i = 0; t < sec - 1e-6; i++) { put(y, hit(i), t * sr, level(t, i)); t += (1 + (r() - 0.5) * jitter) / rate(t); }
  return y;
}
/** Cuts a sound to `sec` and adds what still rings after that to its start, so it goes round without a gap. */
export const fold = <T extends Sound>(x: T, sr: number, sec: number): T => {
  const one = (c: Buf): Buf => { const n = Math.round(sec * sr), y = c.slice(0, n); return put(y, c.subarray(n)); };
  return (x instanceof Float32Array ? one(x) : (x as Stereo).map(one)) as T;
};

/** A throat: a buzzing source through moving resonances, with breath and roughness. Good for animals and crowds, not for speech. */
export function throat(sr: number, sec: number, f: (t: number) => number, bands: [f: Mod, q: number, g: number][], { rough = 0, breath = 0.1, slope = 0.9, seed = 1, dry = 0.04, shake = 0.01 } = {}): Buf {
  let hi = 0;
  for (let i = 0; i <= 60; i++) hi = Math.max(hi, f((i / 60) * sec));
  const w = wander(seed, 28), p = (t: number): number => f(t) * (1 + shake * w(t)), x = play(sr, sec, cycle(sr, hi * 1.06, (k) => 0.6 / k ** slope), p);
  // Real rasp comes from the folds beating at half their pitch.
  if (rough) { const half = tone(sr, sec, (t) => p(t) / 2); for (let i = 0; i < x.length; i++) x[i] *= 1 - rough * (0.5 + 0.5 * half[i]); }
  if (breath) put(x, noise(sr, sec, seed + 3), 0, breath);
  return formants(x, sr, bands, dry);
}

/** Steady noise that goes round: shaped a little longer than needed, then its end is faded over its start. */
export const bed = (sr: number, sec: number, seed: number, kind: 'white' | 'pink' | 'brown', shape: (c: Buf, side: number) => Buf): Stereo => seam(wide(sr, sec + 0.4, seed, kind).map((c, i) => shape(c, i)) as Stereo, sr, 0.4);
/** Drops hits at random times all the way round a loop. */
export const scatter = (y: Stereo, sr: number, n: number, seed: number, hit: (i: number) => Buf, level: (r: () => number) => number, width = 1.6): Stereo => { const r = rng(seed), len = y[0].length; for (let i = 0; i < n; i++) add(y, hit(Math.floor(r() * 999)), r() * len, level(r), (r() - 0.5) * width, true); return y; };

/** Voices shouting one vowel, each with its own pitch and path. */
export function shout(sr: number, sec: number, people: number, seed: number, vowel: [number, number, number][], f: (t: number) => number, level: (t: number) => number, lo = 0.7, hi = 1.9): Stereo {
  return coarse(sr, 3, (low) => {
    const y = stereo(low, sec + 0.12), r = rng(seed);
    for (let p = 0; p < people; p++) { const k = lo * (hi / lo) ** r(), w = wander(seed + p, 5), v = 0.94 + 0.16 * r(); add(y, amp(throat(low, sec, (t) => f(t) * k * (1 + 0.05 * w(t)), vowel.map(([a, q, g]) => [a * v * (k > 1.2 ? 1.12 : 1), q * 0.7, g]), { breath: 0.16, slope: 0.75, seed: seed + p * 3, rough: r() < 0.4 ? 0.35 : 0 }), low, level), r() * 0.09 * low, (0.5 + 0.5 * r()) / Math.sqrt(people), r() * 1.7 - 0.85); }
    return y;
  });
}

/** Many people talking at once, no words to be heard. Made at a quarter of the rate, since nothing in it lies above 5 kHz. Goes round without a gap. */
export function babble(sr: number, sec: number, people: number, seed: number, { from = 95, to = 230, pace = 4.6, width = 0.8 } = {}): Stereo {
  // Talk heard across a room has little above 5 kHz, so it is made at a quarter of the rate.
  return coarse(sr, 4, (low) => {
    const out = stereo(low, sec), r = rng(seed), vowels = [[700, 1150], [480, 1850], [480, 850], [330, 750], [350, 2100], [600, 1500]];
    for (let p = 0; p < people; p++) {
      const f0 = from * (to / from) ** r(), n = Math.ceil(sec * pace * 1.2), say = Array.from({ length: n + 2 }, () => ({ v: vowels[Math.floor(r() * 6)], g: r() < 0.24 ? 0 : 0.4 + 0.6 * r(), up: 0.9 + 0.25 * r() })), rate = pace * (0.85 + 0.3 * r());
      const at = (t: number): (typeof say)[0] => say[Math.min(n + 1, Math.floor(t * rate))], w = wander(seed + p, 7), slide = (t: number, k: number): number => { const x = t * rate, a = at(t).v[k], b = at(t + 0.4 / rate).v[k]; return a + (b - a) * Math.max(0, (x - Math.floor(x)) * 2 - 1); };
      const x = play(low, sec, cycle(low, f0 * 1.2, (k) => 0.6 / k), (t) => f0 * at(t).up * (1 - 0.12 * ((t * rate) % 1)) * (1 + 0.03 * w(t)));
      put(x, noise(low, sec, seed + 40 + p), 0, 0.12);
      const y = amp(formants(x, low, [[(t) => slide(t, 0), 6, 1], [(t) => slide(t, 1), 8, 0.6], [2600, 6, 0.2]]), low, (t) => at(t).g * Math.sin(Math.PI * ((t * rate) % 1)) ** 0.7 * Math.min(1, (sec - t) * 12));
      add(out, y, r() * sec * low, (0.5 + 0.5 * r()) / Math.sqrt(people), (r() * 2 - 1) * width, true);
    }
    return out;
  }, true);
}
