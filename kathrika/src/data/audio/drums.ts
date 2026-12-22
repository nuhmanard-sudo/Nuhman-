/**
 * Struck instruments shared by the effects and the music: Kerala drums and cymbals, a drum kit, bells and small percussion.
 * Every hit takes a strength and a seed, so a roll never repeats the same sound twice. All return mono, starting at the hit.
 */
import { bp, burst, clamp, cycle, drive, eq, env, fm, gain, hp, lp, modes, noise, perc, put, rng, skin, sum, tail, tone, type Buf, type Mode } from './synth';

export type Hit = (sr: number, v?: number, seed?: number) => Buf;

const HEAD = [1, 1.594, 2.136, 2.296, 2.653, 2.918, 3.156, 3.501, 4.06, 4.6];
/** Modes of an evenly stretched skin. `tilt` lowers the upper ones, `t` is how long the lowest rings. */
const head = (t: number, tilt: number, r: () => number, ratios = HEAD): Mode[] => ratios.map((k, i) => [k, k ** -tilt * (i ? 0.55 + 0.45 * r() : 0.9), t / k ** 0.75]);
const near = (r: () => number, f: number, by = 0.02): number => f * (1 + (r() - 0.5) * by);

/* ------------------------------------------------------------------ Kerala */

/** Chenda, sharp side: a very tight skin over a deep wooden shell, hit with a hard stick. */
export function chenda(sr: number, v = 1, seed = 1, f = 372): Buf {
  const r = rng(seed), y = skin(sr, 0.4, near(r, f), head(0.27, 0.25 + 0.6 * (1 - v), r), 0.06, 0.006);
  put(y, burst(sr, seed + 9, 3300, 0.6, 0.02), 0, 1.5 * v);
  put(y, modes(sr, 0.12, [[196, 0.7, 0.1], [1240, 0.35, 0.05], [2150, 0.22, 0.035]]));
  return drive(y, 0.7);
}
/** Chenda, bass side: thicker skin, deep "dhim". */
export function chendaLow(sr: number, v = 1, seed = 1, f = 112): Buf {
  const r = rng(seed), y = skin(sr, 0.75, near(r, f), head(0.62, 0.75 + 0.5 * (1 - v), r), 0.16, 0.022);
  put(y, burst(sr, seed + 5, 1500, 0.6, 0.03), 0, 1.1 * v);
  put(y, modes(sr, 0.2, [[171, 0.5, 0.16], [620, 0.25, 0.06]]));
  return drive(y, 0.75);
}
/** Maddalam: the loaded skin rings in tune, 1:2:3:4. */
export function maddalam(sr: number, v = 1, seed = 1, f = 152): Buf {
  const r = rng(seed), y = skin(sr, 0.8, near(r, f, 0.01), [[1, 0.7, 0.6], [2.01, 1, 0.5], [3.02, 0.7, 0.36], [4.05, 0.42 * v, 0.24], [5.1, 0.26 * v, 0.15], [6.3, 0.16 * v, 0.09]], 0.035, 0.018);
  put(y, burst(sr, seed + 3, 2300, 0.7, 0.014), 0, 1.1 * v);
  put(y, modes(sr, 0.2, [[88, 0.5, 0.18]]));
  return drive(y, 0.7);
}
/** Thavil: right side is played with capped fingers (hard and bright), left with a stout stick. */
export function thavil(sr: number, v = 1, seed = 1, low = false): Buf {
  const r = rng(seed);
  if (low) { const y = skin(sr, 0.6, near(r, 92), head(0.5, 0.8, r), 0.35, 0.03); put(y, burst(sr, seed + 2, 900, 0.7, 0.03), 0, 1.2); return drive(y, 0.9); }
  const y = skin(sr, 0.3, near(r, 548), [[1, 1, 0.2], [1.5, 0.8, 0.15], [2.02, 0.75, 0.12], [2.6, 0.6 * v, 0.09], [3.4, 0.45 * v, 0.06], [4.4, 0.35 * v, 0.045]], 0.04, 0.005);
  put(y, burst(sr, seed + 7, 4600, 0.6, 0.012), 0, 2 * v);
  return drive(y, 0.8);
}
/** Thimila: long hourglass drum played with the palms. */
export function thimila(sr: number, v = 1, seed = 1, open = true): Buf {
  const r = rng(seed), y = skin(sr, 0.4, near(r, open ? 208 : 330), head(open ? 0.3 : 0.12, open ? 1 : 0.5, r), 0.09, 0.012);
  put(y, burst(sr, seed + 4, open ? 1100 : 2100, 0.8, 0.016), 0, 1.3 * v);
  return drive(y, 0.7);
}
/** Edakka: small hourglass drum whose pitch is squeezed while it sounds. `to` is the ratio the note slides to. */
export function edakka(sr: number, f: number, v = 1, seed = 1, to = 1): Buf {
  const y = skin(sr, 0.6, f * to, [[1, 1, 0.55], [2.03, 0.42, 0.3], [3.08, 0.26 * v, 0.17], [4.2, 0.14 * v, 0.1], [5.4, 0.08 * v, 0.07]], 1 / to - 1 || 0.04, to === 1 ? 0.012 : 0.09);
  put(y, burst(sr, seed, 1700, 1.2, 0.02), 0, 0.7 * v);
  // Fine cords across the skin buzz along with the note.
  return put(y, perc(bp(noise(sr, 0.2, seed + 1), sr, 2700, 0.9), sr, 0.002, 0.16), 0, 0.12 * v);
}
/** Udukku: hand-held hourglass drum with a swooping note. */
export const udukku = (sr: number, v = 1, seed = 1, up = true): Buf => {
  const y = skin(sr, 0.45, up ? 372 : 236, [[1, 1, 0.34], [1.62, 0.5, 0.2], [2.2, 0.4 * v, 0.13], [2.9, 0.25 * v, 0.09]], up ? -0.36 : 0.42, 0.06);
  put(y, burst(sr, seed, 2400, 0.8, 0.012), 0, 1.1 * v);
  return put(y, perc(bp(noise(sr, 0.16, seed + 1), sr, 3300, 0.7), sr, 0.001, 0.12), 0, 0.22 * v);
};
/** Duff: wide frame drum. Open strokes boom, slaps snap. */
export function duff(sr: number, v = 1, seed = 1, slap = false): Buf {
  const r = rng(seed), y = skin(sr, slap ? 0.25 : 0.7, near(r, slap ? 235 : 98), head(slap ? 0.12 : 0.6, slap ? 0.3 : 1.05, r), slap ? 0.05 : 0.12, 0.016);
  put(y, burst(sr, seed + 6, slap ? 2600 : 700, 0.6, slap ? 0.03 : 0.02), 0, (slap ? 2 : 0.9) * v);
  return drive(y, 0.7);
}
/** Coconut shells clapped together: a hollow, short "tok". */
export function chiratta(sr: number, v = 1, seed = 1, f = 980): Buf {
  const r = rng(seed), p = near(r, f, 0.05);
  const y = modes(sr, 0.16, [[p, 1, 0.075], [p * 1.47, 0.6, 0.05], [p * 2.38, 0.5 * v, 0.032], [p * 3.6, 0.35 * v, 0.02], [p * 5.1, 0.2 * v, 0.014]]);
  return put(y, burst(sr, seed + 8, 3800, 0.7, 0.007), 0, 1.3 * v);
}
/** Bell metal: thick cymbals, gongs and small bells. Partials spread unevenly from lo to hi, each split in two so the sound shimmers. */
export function metal(sr: number, sec: number, lo: number, hi: number, n: number, t60: number, seed: number, { tilt = 0.5, fade = 0.6, first = 1 } = {}): Buf {
  const r = rng(seed), list: Mode[] = [];
  for (let i = 0; i < n; i++) {
    const f = lo * (hi / lo) ** ((i + (i ? r() * 0.9 - 0.45 : 0)) / n), a = (lo / f) ** tilt * (i ? 0.35 + 0.65 * r() : first), t = t60 * (lo / f) ** fade * (0.7 + 0.6 * r());
    list.push([f, a * 0.6, t], [f * (1 + 0.0009 + r() * 0.0025), a * 0.4, t * 0.9]);
  }
  return tail(modes(sr, sec, list), sr, sec * 0.15);
}
/** Ilathalam: heavy bronze hand cymbals. Open they ring, closed they choke at once. */
export function ilathalam(sr: number, v = 1, seed = 1, open = true): Buf {
  const sec = open ? 1.5 : 0.22, y = metal(sr, sec, 940, 12500, 26, open ? 1.7 : 0.5, 40 + (seed % 3), { tilt: 0.25, fade: 0.5 });
  put(y, metal(sr, sec, 1010, 11800, 18, open ? 1.3 : 0.4, 50 + (seed % 3), { tilt: 0.2, fade: 0.5 }), sr * 0.004, 0.8);
  // The rims rattle against each other for a moment after the clash.
  const rub = hp(noise(sr, 0.3, seed), sr, 3500);
  put(y, env(rub, sr, 0, [0.001, 1], [0.012, 0.35, -3], [0.008, 0.7], [open ? 0.25 : 0.06, 0, -4]), 0, 1.7 * v);
  if (!open) env(y, sr, 1, [0.05, 0.8], [0.1, 0, -3]);
  return drive(y, 0.35);
}
/** Kaimani: the little cymbals that keep time in worship. Also a chengila gong when f is low. */
export function kaimani(sr: number, v = 1, seed = 1, f = 2350, t = 1.4): Buf {
  const y = modes(sr, Math.min(2.4, t * 1.2), [[f, 1, t], [f * 1.0023, 0.6, t * 0.95], [f * 1.53, 0.35, t * 0.6], [f * 2.41, 0.55 * v, t * 0.45], [f * 2.417, 0.3 * v, t * 0.4], [f * 3.62, 0.3 * v, t * 0.25], [f * 4.9, 0.2 * v, t * 0.14]]);
  return put(y, burst(sr, seed, clamp(f * 2, 2500, 8000), 0.6, 0.006), 0, 1 * v);
}
/** Ankle bells: a shake of many tiny jingles. */
export function chilanka(sr: number, v = 1, seed = 1, sec = 0.32): Buf {
  const r = rng(seed), y = new Float32Array(Math.round(sr * (sec + 0.2)));
  for (let i = 0; i < 26; i++) {
    const at = (r() * 0.5 + r() * 0.5) ** 1.4 * sec, f = 3400 * 2.6 ** r();
    put(y, modes(sr, 0.16, [[f, 1, 0.1 + 0.08 * r()], [f * 1.51, 0.5, 0.07], [f * 2.12, 0.3, 0.05]]), at * sr, v * (0.35 + 0.65 * r()) * (1 - (at / sec) * 0.7));
  }
  return y;
}

/** A hung bell. Ratios lean towards Indian temple bells, with each partial split so the ring beats slowly. */
export function bell(sr: number, f: number, t60: number, seed = 1, hard = 1): Buf {
  const r = rng(seed), list: Mode[] = [];
  for (const [k, a, t] of [[0.5, 0.3, 1.25], [1, 0.95, 1], [1.23, 0.42, 0.72], [1.56, 0.3, 0.6], [2.03, 0.9, 0.55], [2.62, 0.35, 0.4], [3.05, 0.5, 0.33], [4.18, 0.35 * hard, 0.22], [5.46, 0.26 * hard, 0.14], [6.9, 0.18 * hard, 0.09], [8.6, 0.12 * hard, 0.06]] as Mode[]) {
    const split = 0.25 + 0.8 * r();
    list.push([f * k - split, a * 0.62, t60 * t], [f * k + split, a * 0.38, t60 * t * 0.92]);
  }
  const y = tail(modes(sr, t60 * 0.9, list), sr, t60 * 0.1);
  return put(y, burst(sr, seed + 1, clamp(f * 9, 1500, 7000), 0.6, 0.012), 0, 0.7 * hard);
}

/* ------------------------------------------------------------------ drum kit */

export interface KickOpts { f?: number; up?: number; tau?: number; t60?: number; click?: number; k?: number }
export function kick(sr: number, v = 1, seed = 1, { f = 49, up = 3, tau = 0.028, t60 = 0.5, click: c = 0.5, k = 1.6 }: KickOpts = {}): Buf {
  const y = skin(sr, t60 * 1.1, f, [[1, 1, t60], [2.1, 0.12, t60 * 0.3]], up, tau);
  put(y, burst(sr, seed, 3600, 0.6, 0.008), 0, c * v); put(y, burst(sr, seed + 1, 900, 0.8, 0.018), 0, c * 0.5);
  return env(drive(y, k), sr, 0, [0.0008, 1], [t60, 1], [t60 * 0.1, 0]);
}
export interface SnareOpts { f?: number; body?: number; wires?: number; t?: number; tone?: number }
export function snare(sr: number, v = 1, seed = 1, { f = 186, body = 0.9, wires = 1, t = 0.19, tone: hiss = 5200 }: SnareOpts = {}): Buf {
  const y = skin(sr, t * 1.5, f, [[1, body, 0.17], [1.78, body * 0.6, 0.12], [2.6, body * 0.3 * v, 0.07]], 0.3, 0.012);
  put(y, perc(hp(noise(sr, t * 1.3, seed, 'pink'), sr, 900), sr, 0.0006, t, -4.5), 0, wires * 1.5);
  put(y, perc(lp(bp(noise(sr, t * 1.3, seed + 1), sr, hiss, 0.8), sr, 9500), sr, 0.0006, t * 1.2, -4), 0, wires * 1.2 * v);
  put(y, burst(sr, seed + 2, 2600, 0.7, 0.007), 0, 1.4 * v);
  return drive(y, 1.1);
}
export function clap(sr: number, v = 1, seed = 1, t = 0.17): Buf {
  const r = rng(seed), y = new Float32Array(Math.round(sr * (t + 0.08)));
  for (let i = 0; i < 4; i++) put(y, perc(noise(sr, 0.02, seed + i), sr, 0.0005, i < 3 ? 0.009 : 0.02, -3), sr * (i * 0.0105 + r() * 0.002), 0.8 + 0.2 * i);
  put(y, perc(noise(sr, t, seed + 9), sr, 0.002, t, -5.5), sr * 0.032, 0.75);
  const z = bp(y.slice(), sr, 1250, 1.2);
  return drive(put(gain(lp(hp(y, sr, 900), sr, 7000), 0.6 * v), z, 0, 1.7), 1);
}
/** Hi-hat: six clashing square waves and hiss, all of it up around 6-12 kHz. */
export function hat(sr: number, v = 1, seed = 1, t = 0.05): Buf {
  const y = noise(sr, t + 0.02, seed);
  for (const f of [334, 497, 603, 853, 881, 1306]) put(y, tone(sr, t + 0.02, f * 1.02, 'sqr', (f * seed * 0.37) % 1), 0, 0.22);
  return perc(lp(hp(hp(y, sr, 6600, 0.9), sr, 5000), sr, 11500), sr, 0.0005, t, v > 0.7 ? -4 : -6);
}
/** Crash or ride: dense metal under bright noise. */
export function cymbal(sr: number, sec: number, seed = 1, { lo = 320, t60 = 2.6, hiss = 1, ping = 0 } = {}): Buf {
  const y = metal(sr, sec, lo, Math.min(15000, sr * 0.42), 54, t60, seed, { tilt: -0.25, fade: 0.28 });
  gain(y, 0.3);
  put(y, env(lp(hp(noise(sr, sec, seed), sr, 4200), sr, 12500), sr, 0, [0.002, 1], [0.05, 0.5, -3], [sec - 0.06, 0, -4]), 0, 0.9 * hiss);
  if (ping) put(y, modes(sr, sec, [[2930, 0.5, 0.7], [4310, 0.4, 0.5], [6120, 0.35, 0.3]]), 0, ping);
  return env(y, sr, 0, [0.0008, 1], [sec - 0.1, 1], [0.09, 0]);
}
export function shaker(sr: number, v = 1, seed = 1, t = 0.075): Buf {
  const x = hp(bp(noise(sr, t + 0.03, seed), sr, 7600, 0.8), sr, 3800);
  return env(x, sr, 0, [t * 0.35, 1, 2], [t * 0.65, 0, -2 - 2 * (1 - v)]);
}
export function tambourine(sr: number, v = 1, seed = 1, t = 0.2): Buf {
  const r = rng(seed), y = perc(hp(noise(sr, t, seed), sr, 6500), sr, 0.001, t, -7);
  gain(y, 0.8);
  for (let i = 0; i < 9; i++) { const f = 5200 * 1.9 ** r(); put(y, modes(sr, t, [[f, 0.5, 0.16], [f * 1.34, 0.4, 0.12]]), sr * (r() ** 2 * 0.035), v * (0.4 + 0.6 * r())); }
  return y;
}
export const rim = (sr: number, v = 1, seed = 1): Buf => put(modes(sr, 0.12, [[1710, 1, 0.045], [510, 0.7, 0.05], [2480, 0.5 * v, 0.025], [3350, 0.3 * v, 0.018]]), burst(sr, seed, 4200, 0.6, 0.004), 0, 1.4 * v);
export const woodblock = (sr: number, v = 1, seed = 1, f = 860): Buf => put(modes(sr, 0.2, [[f, 1, 0.1], [f * 1.51, 0.35, 0.06], [f * 2.72, 0.3 * v, 0.035], [f * 4.3, 0.15 * v, 0.02]]), burst(sr, seed, 3200, 0.7, 0.004), 0, 0.8 * v);
export const cowbell = (sr: number, v = 1, seed = 1, f = 562): Buf => {
  const y = sum(sr, 0.4, [tone(sr, 0.4, f, 'sqr', 0.1)], [tone(sr, 0.4, f * 1.481, 'sqr', 0.3)]);
  return put(env(bp(y, sr, f * 2.2, 1.2), sr, 0, [0.0006, 1], [0.03, 0.45, -2], [0.3, 0, -5]), burst(sr, seed, 3000, 0.8, 0.005), 0, 0.5 * v);
};
/** Conga, bongo and tom: an open tone, or a slap. */
export function hand(sr: number, f: number, v = 1, seed = 1, slap = false): Buf {
  const r = rng(seed), y = skin(sr, slap ? 0.2 : 0.55, near(r, f, 0.012), head(slap ? 0.1 : 0.42, slap ? 0.35 : 1.35, r), slap ? 0.04 : 0.09, 0.014);
  put(y, burst(sr, seed + 3, slap ? 2900 : 1300, 0.7, slap ? 0.022 : 0.01), 0, (slap ? 2.2 : 0.8) * v);
  return drive(y, 0.7);
}
export function tom(sr: number, f: number, v = 1, seed = 1, t = 0.5): Buf {
  const r = rng(seed), y = skin(sr, t * 1.2, f, head(t, 1.5 - 0.4 * v, r), 0.45, 0.03);
  put(y, burst(sr, seed + 3, 2200, 0.6, 0.012), 0, 0.9 * v);
  return drive(y, 1.1);
}
/** Tabla. Right hand: na (bright, at the rim), tin (soft ring), te (closed). Left hand: ge (bass, pressed upwards while it sounds), ke (closed). */
export function tabla(sr: number, v = 1, seed = 1, bol: 'na' | 'tin' | 'te' | 'ge' | 'ke' = 'na', f = 294): Buf {
  const r = rng(seed), hit = (list: Mode[], sec: number, p: number, up: number, tau: number, click: number, g: number): Buf => drive(put(skin(sr, sec, near(r, p, 0.006), list, up, tau), burst(sr, seed + 5, click, 0.7, 0.012), 0, g * v), 0.7);
  if (bol === 'ge') return hit([[1, 1, 0.6], [2, 0.4, 0.3], [3.1, 0.16, 0.16], [4.4, 0.08, 0.1]], 0.7, 98, -0.24, 0.1, 600, 1.1);
  if (bol === 'ke') return hit([[1, 0.8, 0.07], [2.3, 0.6, 0.05], [3.7, 0.4, 0.03]], 0.12, 170, 0.1, 0.01, 1000, 1.6);
  if (bol === 'te') return hit([[1, 0.5, 0.06], [2.02, 0.6, 0.05], [3.4, 0.4 * v, 0.03]], 0.1, f * 1.4, 0.05, 0.006, 2100, 1.6);
  return bol === 'na' ? hit([[1, 0.22, 0.3], [2, 1, 0.42], [3.01, 0.6, 0.3], [4.03, 0.34 * v, 0.2], [5.06, 0.2 * v, 0.12], [6.1, 0.1 * v, 0.08]], 0.5, f, 0.02, 0.006, 3300, 1.4) : hit([[1, 1, 0.55], [2, 0.42, 0.36], [3.01, 0.14, 0.22]], 0.6, f, 0.02, 0.008, 1500, 0.8);
}
/** Several feet on a wooden floor. */
export function stomp(sr: number, v = 1, seed = 1): Buf {
  const r = rng(seed), y = new Float32Array(Math.round(sr * 0.5));
  for (let i = 0; i < 4; i++) { const at = (i ? 0.004 + r() * 0.022 : 0) * sr; put(y, skin(sr, 0.35, near(r, 74, 0.25), [[1, 1, 0.26], [2.3, 0.4, 0.12], [4.1, 0.2, 0.07]], 0.35, 0.02), at, i ? 0.5 : 0.8); put(y, burst(sr, seed + i, 260 + 260 * r(), 0.6, 0.05), at, 1.1 * v); put(y, burst(sr, seed + 9 + i, 1700, 0.6, 0.014), at, 0.5 * v); }
  return drive(y, 0.9);
}
/** Finger snaps. */
export const snap = (sr: number, v = 1, seed = 1): Buf => put(put(burst(sr, seed, 2350, 1.1, 0.03), burst(sr, seed + 1, 1250, 1.6, 0.045), 0, 0.8), modes(sr, 0.08, [[1780, 0.35 * v, 0.05], [2900, 0.2 * v, 0.03]]));
/** The hollow, pitched bass of southern African house: a knock that falls onto a short, warm note. */
export const logDrum = (sr: number, f: number, sec: number, v = 1, seed = 1): Buf => {
  const y = skin(sr, Math.min(sec, 0.7) + 0.05, f, [[1, 1, 0.75], [2, 0.42, 0.3], [3, 0.2, 0.16], [5, 0.12 * v, 0.07]], 0.9, 0.012);
  put(y, burst(sr, seed, 900, 0.8, 0.012), 0, 0.5 * v);
  return tail(drive(y, 1.6, 0.1), sr, 0.045);
};
/** Large war drum: a slow, deep skin with the slap of the beater. */
export function warDrum(sr: number, v = 1, seed = 1, f = 56): Buf {
  const r = rng(seed), y = skin(sr, 1.3, near(r, f, 0.01), head(1.05, 0.85, r), 0.42, 0.045);
  put(y, perc(lp(noise(sr, 0.25, seed + 2), sr, 1400), sr, 0.001, 0.16, -6), 0, 1.5 * v);
  put(y, burst(sr, seed + 4, 2600, 0.6, 0.012), 0, 0.9 * v);
  return drive(y, 1.3);
}
/** 808-style bass: a long sine with a hard front and some grit. `to` slides the note. */
export function sub808(sr: number, f: number, sec: number, k = 1.8, to = f): Buf {
  const y = tone(sr, sec, (t) => (to === f ? f : f * (to / f) ** clamp((t - sec * 0.35) / (sec * 0.3), 0, 1)) * (1 + 1.6 * Math.exp(-t / 0.013)));
  return env(drive(y, k), sr, 0, [0.002, 1], [sec - 0.032, 0.32, -1.2], [0.03, 0]);
}

/* ------------------------------------------------------------------ bars and small bells */

/** Struck bar. The ratios decide the instrument: marimba 1:4:10, xylophone 1:3:6, glockenspiel 1:2.76:5.4, music box 1:6.27:17.5. */
const bar = (level: number, ratios: number[], t: number[], levels: number[], knock: number, kf: number) => (sr: number, f: number, sec = 2, v = 1, seed = 1): Buf => {
  const stretch = (440 / f) ** 0.45, y = modes(sr, Math.min(sec, t[0] * stretch * 1.2), ratios.map((k, i): Mode => [f * k, levels[i] * (i ? v : 1) * level * (0.4 + 0.6 * v), t[i] * stretch]));
  put(y, burst(sr, seed, kf, 0.7, 0.006), 0, knock * v * level);
  return env(y, sr, 1, [Math.max(0.01, y.length / sr - 0.04), 1], [0.035, 0]);
};
export const marimba = bar(0.42, [1, 3.98, 9.9], [0.62, 0.17, 0.05], [1, 0.32, 0.16], 0.4, 1500);
export const xylo = bar(0.54, [1, 3.0, 6.1, 10.2], [0.42, 0.16, 0.07, 0.04], [1, 0.5, 0.3, 0.14], 0.8, 3400);
export const glock = bar(0.29, [1, 2.756, 5.404, 8.93], [2.4, 0.9, 0.35, 0.12], [1, 0.34, 0.22, 0.1], 0.35, 6500);
export const musicBox = bar(0.31, [1, 2.004, 6.27, 17.5], [1.9, 0.9, 0.22, 0.05], [1, 0.12, 0.2, 0.06], 0.22, 5200);
export const vibes = bar(0.27, [1, 3.99, 10.1], [3.4, 0.9, 0.15], [1, 0.16, 0.06], 0.14, 2200);
/** Kalimba: a plucked metal tongue on a wooden box. */
export const kalimba = (sr: number, f: number, sec = 1.4, v = 1, seed = 1): Buf => {
  const y = modes(sr, sec, [[f, 1, 1.1 * (440 / f) ** 0.4], [f * 2.01, 0.16, 0.4], [f * 5.42, 0.2 * v, 0.11], [f * 6.9, 0.1 * v, 0.07]]);
  put(y, burst(sr, seed, 1900, 1, 0.012), 0, 0.45 * v);
  return env(eq(y, sr, 'bell', 320, 3, 1), sr, 0.26 * (0.4 + 0.6 * v), [sec - 0.05, 0.26 * (0.4 + 0.6 * v)], [0.045, 0]);
};
/** Glassy FM bell for chimes and magic. */
export const fmBell = (sr: number, f: number, sec = 1.6, bright = 1, ratio = 3.5): Buf =>
  perc(fm(sr, sec, f, ratio, (t) => bright * (0.35 + 2.4 * Math.exp(-t / (sec * 0.12)))), sr, 0.0015, sec - 0.002, -6);

/** Deep sine pulse with harmonics, so a heartbeat or sub drop still reads on a phone speaker. */
export const thump = (sr: number, f: number, t60: number, up = 0.8, k = 1.5): Buf => drive(skin(sr, t60 * 1.2, f, [[1, 1, t60], [2, 0.2, t60 * 0.5], [3, 0.09, t60 * 0.35]], up, 0.03), k, 0.12);

/** A cracker going off: a hard broadband crack, a low punch and a smoky tail. size 1 is a small cracker, 4 a heavy shell. */
export function bang(sr: number, size = 1, seed = 1): Buf {
  const d = 0.05 * size + 0.02, y = noise(sr, d * 4, seed);
  lp(perc(y, sr, 0.0002, d * 3.6, -9), sr, (t) => 900 / size + 14000 * Math.exp(-t / (0.012 * size)));
  put(y, perc(noise(sr, 0.006, seed + 1), sr, 0.0001, 0.005, -3), 0, 1.6);
  put(y, skin(sr, d * 4, 95 / Math.sqrt(size), [[1, 1, d * 3]], 1.4, 0.01 * size), 0, 0.9);
  return drive(y, 2.2);
}

/** Reed or horn cycle: harmonics rise to a formant near `peak`, then fall. */
export const reedCycle = (sr: number, f: number, peak: number, slope = 1.6): Buf => cycle(sr, f, (k) => 0.5 / (1 + Math.abs((k * f) / peak - 1) ** slope * 2.2) / (1 + (k * f) / 9000));