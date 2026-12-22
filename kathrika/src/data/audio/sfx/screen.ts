/** Effects for screens and graphics: interface sounds, money, clocks, magic and science fiction. */
import type { Stereo } from '../types';
import { add, amp, bp, buf, burst, chorus, coarse, crush, cycle, drive, each, echo, env, fm, glide, hp, lp, midi, mix, modes, noise, perc, put, reverse, rng, room, SAW, stereo, sum, tone, unison, wander, wide, type Buf, type Mode } from '../synth';
import { bell, cymbal, fmBell, glock, marimba, thump, tom, vibes } from '../drums';
import { brass, choir, harp, strings, veena } from '../tuned';
import { air, book, fold, pool, pulse, shards, strokes, VOWEL } from './kit';

const { list, group, s } = book();
export const SCREEN = list;

/** Small room that makes dry electronic sounds sit in a picture. */
const near = { t60: 0.5, size: 0.5, damp: 6000, low: 300 };
/** Notes one after another: [midi, second, level, pan]. */
const tune = (sr: number, sec: number, play1: (f: number, v: number, i: number) => Buf, notes: [m: number, t: number, v?: number, pan?: number][]): Stereo => {
  const y = stereo(sr, sec);
  notes.forEach(([m, t, v = 1, p = 0], i) => add(y, play1(midi(m), v, i), t * sr, v, p));
  return y;
};

/* ------------------------------------------------------------------ interface */
group('ui', { loud: -19, squash: 3 });

const key = (sr: number, f: number, v = 1, seed = 1): Buf => sum(sr, 0.05, [burst(sr, seed, f, 0.9, 0.005), 0, 1.8 * v], [modes(sr, 0.04, [[f * 0.52, 0.6, 0.018], [f * 1.31, 0.4, 0.01]]), 0, v]);
s('click', 'Click', 'ക്ലിക്ക്', (sr) => sum(sr, 0.1, [key(sr, 3300, 1, 1)], [key(sr, 2500, 0.35, 2), 0.045]));
s('tap', 'Tap', 'ടാപ്പ്', (sr) => sum(sr, 0.12, [perc(tone(sr, 0.1, glide(900, 420, 0.05)), sr, 0.0008, 0.07, -6)], [burst(sr, 3, 1500, 0.8, 0.006), 0, 0.5]));
s('pop', 'Pop', 'പോപ്പ്', (sr) => perc(tone(sr, 0.09, glide(320, 1250, 0.055, 0.6)), sr, 0.002, 0.075, -4));
s('bubble-pop', 'Bubble pop', 'കുമിള പൊട്ടൽ', (sr) => mix(sr, 0.3, [perc(tone(sr, 0.07, glide(480, 1900, 0.045, 1)), sr, 0.002, 0.055, -4), 0, 0.9, -0.2], [burst(sr, 4, 4200, 0.7, 0.006), 0.045, 0.5, 0], [perc(tone(sr, 0.06, glide(760, 2500, 0.04, 1)), sr, 0.002, 0.045, -4), 0.085, 0.5, 0.35]));
s('tick', 'Tick', 'ടിക്', (sr) => sum(sr, 0.05, [modes(sr, 0.04, [[4300, 1, 0.014], [6900, 0.6, 0.009], [2150, 0.4, 0.02]])], [burst(sr, 5, 5200, 0.8, 0.003), 0, 1]));
s('toggle-on', 'Switch on', 'സ്വിച്ച് ഓൺ', (sr) => sum(sr, 0.12, [key(sr, 1700, 0.8, 6)], [key(sr, 3100, 1, 7), 0.036], [modes(sr, 0.05, [[610, 0.4, 0.03]]), 0.036]));
s('toggle-off', 'Switch off', 'സ്വിച്ച് ഓഫ്', (sr) => sum(sr, 0.12, [key(sr, 2700, 0.8, 8)], [key(sr, 1350, 1, 9), 0.034], [modes(sr, 0.05, [[390, 0.5, 0.03]]), 0.034]));
s('notify-1', 'Notification: bell', 'അറിയിപ്പ്: മണി', (sr) => room(tune(sr, 1.3, (f) => fmBell(sr, f, 1.1, 0.7, 3), [[79, 0, 0.8, -0.15], [86, 0.13, 1, 0.15]]), sr, 0.2, near));
s('notify-2', 'Notification: glass', 'അറിയിപ്പ്: ചില്ല്', (sr) => room(tune(sr, 1.4, (f) => modes(sr, 1.1, [[f, 0.8, 0.9], [f * 2.32, 0.3, 0.4], [f * 4.25, 0.18, 0.2]]), [[86, 0, 0.8, 0.2], [81, 0.12, 0.8, -0.2], [78, 0.24, 1, 0]]), sr, 0.22, near));
s('notify-3', 'Notification: marimba', 'അറിയിപ്പ്: മരിമ്പ', (sr) => room(tune(sr, 1.2, (f, v, i) => marimba(sr, f * 2, 1, v, i), [[67, 0, 0.8, -0.3], [72, 0.11, 0.8, -0.1], [74, 0.22, 0.85, 0.1], [79, 0.44, 1, 0.3]]), sr, 0.16, near));
s('notify-veena', 'Notification: veena', 'അറിയിപ്പ്: വീണ', (sr) => room(veena({ t60: 1.8 })(sr, [{ t: 0, d: 0.16, m: 67, v: 0.8 }, { t: 0.16, d: 0.16, m: 71, v: 0.8 }, { t: 0.32, d: 0.14, m: 72, v: 1 }, { t: 0.46, d: 0.7, m: 74, v: 1, slide: true, shake: 0.25 }]), sr, 0.18, { t60: 0.9 }));
s('success', 'Success', 'വിജയം', (sr) => room(add(tune(sr, 1.6, (f, v) => put(fmBell(sr, f, 1.1, 0.5, 2), marimba(sr, f, 1, v), 0, 1.2), [[72, 0, 0.7, -0.3], [76, 0.09, 0.75, -0.1], [79, 0.18, 0.8, 0.1], [84, 0.3, 1, 0.2]]), shards(sr, 14, 0.5, 3, { lo: 4200, hi: 9000, ring: 0.14, late: 1 }), 0.32 * sr, 0.12), sr, 0.2, near));
s('error', 'Error', 'പിശക്', (sr) => room(sum(sr, 0.5, ...([[220, 0, 0.12], [165, 0.15, 0.24]] as const).map(([f, t, d]): [Buf, number, number] => [env(lp(tone(sr, d, f, 'sqr'), sr, 1900), sr, 0, [0.003, 1], [0.05, 0.6, -2], [d - 0.073, 0.5], [0.018, 0]), t, 1])), sr, 0.08, near), { squash: 8 });
s('warning', 'Warning', 'മുന്നറിയിപ്പ്', (sr) => room(sum(sr, 0.8, ...[0, 0.19, 0.38].map((t): [Buf, number] => [env(put(tone(sr, 0.12, 988, 'tri'), tone(sr, 0.12, 1976), 0, 0.3), sr, 0, [0.003, 1], [0.09, 0.85], [0.025, 0]), t])), sr, 0.1, near));
/** Two clacks of a camera: the blind opens, then closes with a little spring in it. */
const shutter = (sr: number, seed: number, gap = 0.085): Buf => sum(sr, 0.3, [burst(sr, seed, 2900, 0.7, 0.01), 0, 2], [modes(sr, 0.08, [[820, 0.6, 0.03], [1730, 0.5, 0.022], [3900, 0.3, 0.012]])], [burst(sr, seed + 1, 1500, 0.8, 0.012), 0.012, 0.8], [burst(sr, seed + 2, 3500, 0.7, 0.014), gap, 1.9], [modes(sr, 0.12, [[640, 0.6, 0.035], [2350, 0.4, 0.05], [4720, 0.25, 0.035]]), gap], [burst(sr, seed + 3, 5200, 0.9, 0.02), gap + 0.02, 0.35]);
s('shutter', 'Camera click', 'ക്യാമറ ക്ലിക്ക്', (sr) => room(shutter(sr, 10), sr, 0.1, near));
s('shutter-burst', 'Photo burst', 'തുരുതുരെ ഫോട്ടോ', (sr) => { const y = buf(sr, 1.2); for (let i = 0; i < 7; i++) put(y, shutter(sr, 14 + i * 4, 0.05), i * 0.135 * sr, i % 2 ? 0.85 : 1); return room(y, sr, 0.1, near); });
const typeKey = (sr: number, seed: number, v = 1): Buf => sum(sr, 0.14, [burst(sr, seed, 2300, 0.7, 0.008), 0, 1.6 * v], [modes(sr, 0.1, [[310, 0.7, 0.035], [1180, 0.5, 0.02], [3350, 0.35, 0.03], [5100, 0.2, 0.02]]), 0.004, v], [burst(sr, seed + 1, 1100, 0.8, 0.01), 0.042, 0.45 * v]);
s('type-key', 'Typewriter key', 'ടൈപ്പ്റൈറ്റർ കീ', (sr) => room(typeKey(sr, 41), sr, 0.08, near));
s('typewriter', 'Typewriter line', 'ടൈപ്പ്റൈറ്റർ', (sr) => {
  const y = stereo(sr, 3.6), r = rng(42);
  let t = 0;
  for (let i = 0; t < 1.9; i++) { add(y, typeKey(sr, 43 + i * 2, 0.75 + 0.25 * r()), t * sr, 1, -0.3 + 0.3 * t); t += i % 7 === 6 ? 0.2 : 0.085 + 0.07 * r(); }
  add(y, modes(sr, 1.1, [[2093, 0.6, 1], [2101, 0.3, 0.9], [5320, 0.3, 0.4], [8600, 0.15, 0.2]]), 1.95 * sr, 0.8, 0.2);
  // The carriage runs back over its ratchet and stops.
  const ratchet = pool(5, (i) => burst(sr, 90 + i, 2600, 0.9, 0.004));
  add(y, strokes(sr, 0.55, () => 62, ratchet, (u) => 0.8 - 0.3 * u, { seed: 5 }), 2.35 * sr, 0.8); add(y, bp(env(noise(sr, 0.55, 97), sr, 0, [0.1, 1], [0.45, 0.4]), sr, 1400, 0.8), 2.35 * sr, 0.25); add(y, typeKey(sr, 98), 2.9 * sr, 1.3, -0.3);
  return room(y, sr, 0.1, near);
});
s('typing', 'Keyboard typing', 'കീബോർഡ് ടൈപ്പിങ്', (sr) => {
  const y = stereo(sr, 2.6), r = rng(51), cap = (seed: number, f: number): Buf => sum(sr, 0.06, [burst(sr, seed, f, 0.7, 0.006), 0, 1.3], [modes(sr, 0.05, [[240 + f * 0.04, 0.5, 0.025], [f * 0.6, 0.3, 0.014]])]);
  for (let t = 0, i = 0; t < 2.35; i++) { const v = 0.6 + 0.4 * r(), p = r() * 0.8 - 0.4, big = i % 6 === 5; add(y, cap(110 + i, big ? 1700 : 2300 + 900 * r()), t * sr, big ? 1.2 : v, p); add(y, cap(150 + i, 3300 + 900 * r()), (t + 0.055 + 0.02 * r()) * sr, 0.4 * v, p); t += big ? 0.2 : 0.07 + 0.085 * r(); }
  return room(y, sr, 0.08, near);
});
s('mouse', 'Mouse click', 'മൗസ് ക്ലിക്ക്', (sr) => sum(sr, 0.16, [key(sr, 2700, 1, 11)], [modes(sr, 0.03, [[1250, 0.5, 0.012]])], [key(sr, 3500, 0.6, 12), 0.082]));
s('swipe', 'Swipe', 'സ്വൈപ്പ്', (sr) => air(sr, { dur: 0.2, peak: 0.4, f: [1300, 4600, 2600], q: 1, low: 0, hiss: 0.5, seed: 61, pan: [-0.5, 0.5] }));
s('msg-sent', 'Message sent', 'മെസ്സേജ് അയച്ചു', (sr) => mix(sr, 0.5, [air(sr, { dur: 0.26, peak: 0.6, f: [700, 3600, 4200], q: 1.2, low: 0, hiss: 0.4, seed: 71, pan: [-0.2, 0.5] }), 0, 0.8], [perc(tone(sr, 0.16, glide(520, 1180, 0.1, 0.5)), sr, 0.004, 0.14, -4), 0.03, 0.5]));
s('msg-in', 'Message received', 'മെസ്സേജ് വന്നു', (sr) => room(sum(sr, 0.6, [perc(put(tone(sr, 0.2, glide(700, 880, 0.03)), tone(sr, 0.2, 1760), 0, 0.2), sr, 0.002, 0.18, -5)], [perc(put(tone(sr, 0.3, glide(980, 1175, 0.03)), tone(sr, 0.3, 2350), 0, 0.2), sr, 0.002, 0.28, -5), 0.11]), sr, 0.12, near));
s('like', 'Like', 'ലൈക്ക്', (sr) => room(mix(sr, 0.7, [perc(tone(sr, 0.1, glide(380, 1400, 0.06, 0.6)), sr, 0.002, 0.085, -4), 0, 1], [glock(sr, midi(91), 0.6), 0.075, 0.8, 0.2], [shards(sr, 10, 0.3, 8, { lo: 5000, hi: 9500, ring: 0.1, late: 1 }), 0.08, 0.14]), sr, 0.12, near));
s('bell-icon', 'Bell icon', 'ബെൽ ഐക്കൺ', (sr) => { const y = stereo(sr, 1.7), one = modes(sr, 1.2, [[1480, 0.9, 1], [1486, 0.5, 0.9], [2960, 0.35, 0.5], [4010, 0.35, 0.4], [6550, 0.2, 0.2]]); put(one, burst(sr, 75, 5200, 0.7, 0.004), 0, 0.7); add(y, one, 0, 0.9, -0.12); add(y, one, 0.17 * sr, 1, 0.12); return room(y, sr, 0.18, near); });
s('ding', 'Ding', 'ടിങ്', (sr) => room(sum(sr, 1.5, [modes(sr, 1.5, [[1568, 1, 1.2], [1570.6, 0.45, 1.1], [3136, 0.28, 0.6], [4330, 0.2, 0.3], [8470, 0.08, 0.1]])], [burst(sr, 76, 5200, 0.8, 0.003), 0, 0.35]), sr, 0.18, near));
s('counter-bell', 'Counter bell', 'കൗണ്ടർ ബെൽ', (sr) => room(sum(sr, 1.9, [key(sr, 1900, 0.5, 77)], [modes(sr, 1.8, [[2093, 1, 1.6], [2101, 0.6, 1.5], [4480, 0.5, 0.75], [7350, 0.28, 0.34], [10600, 0.1, 0.14]]), 0.01], [key(sr, 1150, 0.4, 78), 0.18]), sr, 0.2, near));
s('unlock', 'Unlock', 'പൂട്ട് തുറക്കൽ', (sr) => room(sum(sr, 0.7, [burst(sr, 81, 3900, 0.8, 0.012), 0, 0.7], [burst(sr, 82, 4600, 0.9, 0.01), 0.05, 0.6], [modes(sr, 0.1, [[2300, 0.3, 0.05], [3700, 0.3, 0.04]]), 0.06], [key(sr, 1700, 1.1, 83), 0.24], [modes(sr, 0.2, [[270, 0.8, 0.06], [710, 0.6, 0.045], [1520, 0.5, 0.04], [2950, 0.35, 0.05]]), 0.33], [burst(sr, 84, 1900, 0.7, 0.012), 0.33, 1.6]), sr, 0.15, near));
s('phone-buzz', 'Phone vibration', 'ഫോൺ വൈബ്രേഷൻ', (sr) => {
  // A small motor shakes the phone against a table, so the hum has a hard rattling edge.
  const one = drive(lp(tone(sr, 0.42, (t) => 165 * (1 - 0.25 * Math.exp(-t / 0.03)), 'saw'), sr, 900), 2.5); put(one, amp(bp(noise(sr, 0.42, 85), sr, 2100, 0.8), sr, (t) => Math.max(0, Math.sin(6.2832 * 165 * t)) ** 3), 0, 0.5);
  const y = env(one, sr, 0, [0.03, 1], [0.35, 1], [0.04, 0]);
  return sum(sr, 1.1, [y], [y, 0.6]);
}, { loud: -17 });
s('phone-ring', 'Old telephone', 'ലാൻഡ്‌ഫോൺ ബെൽ', (sr) => {
  const y = stereo(sr, 2), hi = modes(sr, 0.7, [[2080, 0.8, 0.6], [2087, 0.4, 0.5], [5010, 0.4, 0.3], [8300, 0.2, 0.15]]), lo = modes(sr, 0.7, [[1650, 0.8, 0.7], [1656, 0.4, 0.6], [4070, 0.4, 0.3], [7100, 0.2, 0.15]]);
  for (const start of [0, 0.6]) for (let i = 0; i < 18; i++) add(y, i % 2 ? hi : lo, (start + i * 0.0227) * sr, 0.35, i % 2 ? 0.2 : -0.2);
  return room(y, sr, 0.15, near);
});
s('writing', 'Pen writing', 'പേനകൊണ്ടെഴുത്ത്', (sr) => {
  const y = stereo(sr, 2.4), r = rng(86);
  for (let t = 0, i = 0; t < 2.2; i++) { const d = 0.06 + 0.13 * r(), c = 2600 + 1800 * r(), x = bp(noise(sr, d, 140 + i), sr, glide(c, c * (0.7 + 0.7 * r()), d), 1); add(y, env(put(x, bp(noise(sr, d, 180 + i), sr, 900, 0.8), 0, 0.3), sr, 0, [d * 0.3, 1], [d * 0.7, 0, -1]), t * sr, 0.5 + 0.5 * r(), -0.2 + 0.18 * t); if (i % 5 === 0) add(y, burst(sr, 230 + i, 1300, 0.7, 0.012), t * sr, 0.6); t += d + (i % 5 === 4 ? 0.13 : 0.015); }
  return y;
});

/* ------------------------------------------------------------------ money */
group('money', { loud: -16, squash: 5 });

const COIN: Mode[] = [[3150, 1, 0.5], [3162, 0.5, 0.45], [6890, 0.7, 0.3], [6925, 0.4, 0.25], [11600, 0.4, 0.14], [5120, 0.3, 0.2]];
const coin = (sr: number, k: number, v = 1, seed = 1, ring = 1): Buf => put(modes(sr, 0.6 * ring, COIN.map(([f, a, t]): Mode => [f * k, a * v, t * ring])), burst(sr, seed, 5200, 0.7, 0.003), 0, 0.9 * v);
s('coin', 'Coin drop', 'നാണയം വീഴ്ച', (sr) => {
  const y = stereo(sr, 1.6);
  for (let i = 0, t = 0, gap = 0.3; i < 9; i++) { add(y, put(coin(sr, 1 + 0.012 * (i % 3), 1, i, 0.5), modes(sr, 0.05, [[430, 0.5, 0.03], [900, 0.4, 0.02]])), t * sr, 0.75 ** i, i * 0.08 - 0.2); t += gap; gap *= 0.7; }
  return room(y, sr, 0.12, near);
});
s('coin-spin', 'Spinning coin', 'കറങ്ങുന്ന നാണയം', (sr) => {
  // The rim rolls faster and faster as the coin settles flat.
  const hits = pool(4, (i) => coin(sr, 0.93 + 0.01 * i, 0.8, i, 0.35)), y = strokes(sr, 2.6, (t) => 9 + 52 * (t / 2.6) ** 3.5, hits, (t) => 0.75 * (1 - 0.72 * (t / 2.6)), { jitter: 0.04 });
  return room(put(y, amp(bp(noise(sr, 2.6, 240), sr, 3400, 1.5), sr, (t) => 0.1 * (t / 2.6)), 0, 1), sr, 0.12, near);
});
s('cash-register', 'Cash register', 'ക്യാഷ് രജിസ്റ്റർ', (sr) => {
  const y = stereo(sr, 2);
  add(y, typeKey(sr, 245), 0, 0.8, -0.2); add(y, typeKey(sr, 247), 0.07 * sr, 1, -0.1);
  add(y, put(modes(sr, 1.4, [[2640, 0.9, 1.3], [2649, 0.5, 1.2], [5290, 0.35, 0.6], [7060, 0.4, 0.5], [10900, 0.2, 0.2]]), burst(sr, 249, 6000, 0.7, 0.004), 0, 0.8), 0.17 * sr, 0.9, 0.1);
  add(y, env(bp(noise(sr, 0.22, 250), sr, glide(900, 1900, 0.2), 0.8), sr, 0, [0.16, 1, 2], [0.05, 0]), 0.2 * sr, 0.8, -0.1); add(y, sum(sr, 0.2, [burst(sr, 251, 1300, 0.6, 0.02), 0, 1.6], [modes(sr, 0.15, [[210, 0.7, 0.07], [480, 0.5, 0.05]])]), 0.41 * sr, 1);
  for (let i = 0; i < 7; i++) add(y, coin(sr, 1 + 0.06 * (i % 4), 0.7, i, 0.25), (0.42 + i * 0.022 + (i % 3) * 0.012) * sr, 0.35, i * 0.15 - 0.4);
  return room(y, sr, 0.14, near);
});
s('coin-shower', 'Coin shower', 'നാണയമഴ', (sr) => {
  const y = stereo(sr, 2.9), r = rng(260), c = pool(14, (i) => coin(sr, 0.82 + 0.034 * i, 0.9, i, 0.3));
  for (let i = 0; i < 110; i++) { const x = r(), t = i ? 2.4 * (0.6 * x ** 1.2 + 0.4 * r() * Math.min(1, 0.1 + 2 * x)) : 0; add(y, c(Math.floor(r() * 14)), t * sr, (0.25 + 0.75 * r()) * Math.min(1, 0.45 + t * 2) * (t > 1.9 ? (2.5 - t) / 0.6 : 1), r() * 1.7 - 0.85); }
  return room(y, sr, 0.14, near);
});
s('cash-count', 'Counting notes', 'നോട്ടെണ്ണൽ', (sr) => {
  const flap = pool(6, (i) => sum(sr, 0.06, [env(bp(noise(sr, 0.05, 270 + i), sr, glide(2300, 4300, 0.03), 0.7), sr, 0, [0.008, 1], [0.035, 0, -3])], [burst(sr, 280 + i, 1500, 0.8, 0.008), 0.006, 0.8]));
  return room(strokes(sr, 2, (t) => 12 + 7 * Math.min(1, t), flap, (_, i) => 0.7 + 0.3 * ((i * 7) % 5) / 4), sr, 0.08, near);
});
s('point', 'Point scored', 'പോയിന്റ് കിട്ടി', (sr) => room(tune(sr, 0.9, (f) => env(lp(tone(sr, 0.5, f, 'sqr', 0, 0.25), sr, 7000), sr, 0, [0.001, 0.5], [0.05, 0.3], [0.4, 0, -4]), [[86, 0, 0.8, -0.2], [90, 0.055, 0.8, 0], [93, 0.11, 0.9, 0.1], [98, 0.165, 1, 0.2]]), sr, 0.12, near));

/* ------------------------------------------------------------------ clocks */
group('clock', { loud: -17, squash: 6 });

const tickOf = (sr: number, f: number, v = 1, seed = 1): Buf => sum(sr, 0.12, [modes(sr, 0.1, [[f, 1, 0.028], [f * 2.3, 0.6, 0.016], [f * 0.42, 0.5, 0.045], [f * 4.1, 0.3, 0.009]]), 0, v], [burst(sr, seed, f * 1.6, 0.7, 0.004), 0, 1.3 * v]);
s('tick-tock', 'Tick-tock', 'ടിക് ടോക്', (sr) => { const y = stereo(sr, 4.4), a = tickOf(sr, 2050, 1, 290), b = tickOf(sr, 1560, 0.85, 291); for (let i = 0; i < 8; i++) add(y, i % 2 ? b : a, i * 0.5 * sr, 1, i % 2 ? 0.12 : -0.12); return fold(room(y, sr, 0.14, near), sr, 4); }, { loop: 'beat' });
s('stopwatch', 'Stopwatch', 'സ്റ്റോപ്പ് വാച്ച്', (sr) => { const y = stereo(sr, 3.3), a = tickOf(sr, 3300, 1, 292), b = tickOf(sr, 2900, 0.7, 293); for (let i = 0; i < 15; i++) add(y, i % 2 ? b : a, i * 0.2 * sr); return fold(room(y, sr, 0.08, near), sr, 3); }, { loop: 'beat' });
s('alarm-bell', 'Alarm clock', 'അലാറം മണി', (sr) => {
  const y = stereo(sr, 2.6), a = modes(sr, 0.5, [[2450, 0.8, 0.45], [2462, 0.5, 0.4], [6150, 0.5, 0.2], [9800, 0.25, 0.1]]), b = modes(sr, 0.5, [[2790, 0.8, 0.45], [2801, 0.5, 0.4], [6900, 0.5, 0.2], [10400, 0.25, 0.1]]);
  for (let i = 0; i < 52; i++) add(y, i % 2 ? b : a, i * 0.0385 * sr, 0.35, i % 2 ? 0.35 : -0.35);
  add(y, amp(bp(noise(sr, 2, 294), sr, 1900, 0.8), sr, pulse(26, 26, 2, 0.8)), 0, 0.3);
  return room(y, sr, 0.12, near);
});
s('digital-alarm', 'Digital alarm', 'ഡിജിറ്റൽ അലാറം', (sr) => { const y = buf(sr, 2), beep = env(lp(tone(sr, 0.09, 2048, 'sqr'), sr, 7000), sr, 0, [0.002, 0.9], [0.03, 0.42, -2], [0.048, 0.36], [0.009, 0]); for (const k of [0, 1]) for (let i = 0; i < 4; i++) put(y, beep, (k + i * 0.13) * sr); return y; });
s('countdown', 'Countdown', 'കൗണ്ട്ഡൗൺ', (sr) => { const y = stereo(sr, 4.2), beep = (f: number, d: number): Buf => env(put(tone(sr, d, f), tone(sr, d, f * 2, 'tri'), 0, 0.25), sr, 0, [0.004, 1], [0.05, 0.55, -2], [d * 0.7 - 0.05, 0.42], [d * 0.28, 0, -2]); for (const t of [0, 1, 2]) add(y, beep(660, 0.16), t * sr, 0.9); add(y, beep(1320, 0.75), 3 * sr, 1); return room(y, sr, 0.14, near); });
s('timer-end', 'Time up', 'സമയം കഴിഞ്ഞു', (sr) => room(tune(sr, 2.3, (f) => put(modes(sr, 1.2, [[f, 0.8, 1], [f * 2.76, 0.35, 0.4], [f * 5.4, 0.2, 0.15]]), burst(sr, 295, 5000, 0.8, 0.004), 0, 0.6), [0, 0.62, 1.24].flatMap((t): [number, number, number, number][] => [[88, t, 1, -0.2], [84, t + 0.13, 0.8, 0.2], [88, t + 0.26, 0.9, 0]])), sr, 0.18, near));
s('cuckoo-clock', 'Cuckoo clock', 'കുയിൽ ക്ലോക്ക്', (sr) => {
  const y = stereo(sr, 3), pipe = (f: number, d: number): Buf => { const x = tone(sr, d, (t) => f * (1 - 0.03 * Math.exp(-t / 0.015))); put(x, tone(sr, d, f * 2), 0, 0.12); put(x, bp(noise(sr, d, 296), sr, f * 1.5, 1), 0, 0.22); return env(x, sr, 0, [0.02, 1], [d - 0.08, 0.85], [0.06, 0]); };
  add(y, sum(sr, 0.12, [burst(sr, 297, 1300, 0.8, 0.012), 0, 1.4], [modes(sr, 0.1, [[420, 0.6, 0.04]])]), 0, 0.7);
  for (const t of [0.12, 1.12]) { add(y, pipe(698, 0.19), t * sr, 0.8, -0.05); add(y, pipe(554, 0.36), (t + 0.3) * sr, 0.9, 0.05); add(y, bp(noise(sr, 0.12, 298), sr, 600, 0.8), (t + 0.68) * sr, 0.12); }
  return room(y, sr, 0.18, near);
});
s('clock-strike', 'Wall clock strike', 'ഘടികാരമണി', (sr) => { const y = stereo(sr, 5.6), a = bell(sr, 392, 3.4, 12, 0.7); put(a, tickOf(sr, 900, 0.4, 299)); for (const t of [0, 1.5]) add(y, a, t * sr, 0.9); return room(y, sr, 0.28, { t60: 1.6, damp: 4500, low: 100 }); }, { loud: -16 });
s('school-bell', 'School bell', 'കൂട്ടമണി', (sr) => {
  // A length of rail hung from a beam and beaten with an iron rod, faster and faster.
  const y = stereo(sr, 4.6), r = rng(300), hit = pool(4, (i) => put(modes(sr, 1.3, [[1130, 0.8, 1.2], [1135, 0.4, 1.1], [2320, 0.8, 0.8], [3890, 0.7, 0.5], [5810, 0.5, 0.32], [8050, 0.3, 0.2], [470, 0.3, 0.4]].map(([f, a, t]): Mode => [f, a * (0.8 + 0.12 * ((i * 3) % 4)), t])), burst(sr, 301 + i, 4300, 0.6, 0.006), 0, 1.5));
  for (let t = 0, i = 0; t < 3.3; i++) { add(y, hit(i), t * sr, 0.65 + 0.35 * r(), r() * 0.2 - 0.1); t += Math.max(0.125, 0.3 - 0.05 * i) * (0.94 + 0.12 * r()); }
  return room(y, sr, 0.22, { t60: 1.2, size: 1.1, low: 200 });
});
s('time-fly', 'Time flies', 'സമയം പറക്കുന്നു', (sr) => {
  const y = stereo(sr, 2.7), ticks = pool(2, (i) => tickOf(sr, i ? 1700 : 2200, 1, 306 + i));
  add(y, strokes(sr, 2.3, (t) => 2.2 * 14 ** (t / 2.3), ticks, (t) => 0.9 - 0.2 * t), 0, 1); add(y, air(sr, { dur: 2.4, peak: 0.9, f: [300, 4200, 5200], q: 1.1, low: 0.3, hiss: 0.4, seed: 310, curve: [4, -1] }), 0, 0.8);
  return room(y, sr, 0.14, near);
});

/* ------------------------------------------------------------------ magic */
group('magic', { loud: -16 });

const hall = { t60: 1.6, damp: 9000, low: 400, size: 0.9 };
/** A run of small bells whose times and pitches follow two curves. */
const bells = (sr: number, sec: number, n: number, seed: number, at: (x: number) => number, pitch: (x: number) => number, v: (x: number) => number, ring = 0.9): Stereo => {
  const y = stereo(sr, sec), r = rng(seed);
  for (let i = 0; i < n; i++) { const x = i / (n - 1), f = pitch(x); add(y, modes(sr, ring, [[f, 0.8, ring * 0.9], [f * 2.76, 0.3, ring * 0.4], [f * 5.4, 0.14, ring * 0.15]]), at(x) * sr, v(x) * (0.7 + 0.3 * r()), r() * 1.6 - 0.8); }
  return y;
};
/** Snaps a rising 0..1 to notes of a scale over a number of octaves. */
const steps = (root: number, scale: number[], octaves: number) => (x: number): number => { const n = Math.round(x * scale.length * octaves); return midi(root + scale[n % scale.length] + 12 * Math.floor(n / scale.length)); };
const PENTA = [0, 2, 4, 7, 9];
s('sparkle', 'Sparkle', 'മിന്നിത്തിളക്കം', (sr) => { const r = rng(320), up = steps(84, PENTA, 2); return room(bells(sr, 1.7, 26, 321, (x) => x ** 1.4 * 0.9, () => up(r()), (x) => 0.9 - 0.6 * x, 0.6), sr, 0.4, hall); });
s('shimmer', 'Shimmer', 'തിളക്കം', (sr) => {
  const y = stereo(sr, 2.2), w = [330, 331, 332, 333].map((k) => wander(k, 7));
  [2093, 2637, 3136, 3951, 4699, 6272].forEach((f, i) => { add(y, amp(tone(sr, 2.2, f * 1.0005), sr, (t) => 0.5 + 0.5 * w[i % 4](t + i)), 0, 0.4 / (1 + i * 0.3), i % 2 ? 0.6 : -0.6); });
  add(y, each(wide(sr, 2.2, 335), (c) => hp(c, sr, 7000)), 0, 0.12);
  return room(each(y, (c) => env(c, sr, 0, [0.7, 1, 1], [1.45, 0, -2])), sr, 0.4, hall);
});
s('twinkle-up', 'Twinkle up', 'മിന്നാമിന്നി മേലോട്ട്', (sr) => room(bells(sr, 1.7, 15, 340, (x) => x * 0.8, steps(79, PENTA, 3), (x) => 0.6 + 0.4 * x, 0.8), sr, 0.35, hall));
s('twinkle-down', 'Twinkle down', 'മിന്നാമിന്നി താഴോട്ട്', (sr) => room(bells(sr, 1.8, 15, 341, (x) => x * 0.85, (x) => steps(79, PENTA, 3)(1 - x), (x) => 1 - 0.4 * x, 0.8), sr, 0.35, hall));
s('harp', 'Harp sweep', 'കിന്നരം തഴുകൽ', (sr) => {
  const y = stereo(sr, 2.8), f = steps(48, [0, 2, 4, 5, 7, 9, 11], 3);
  for (let i = 0; i < 22; i++) { const x = i / 21; add(y, harp(sr, f(x), 1.6, 0.6 + 0.4 * x, i), (x ** 0.9 * 0.95) * sr, 0.75 + 0.25 * x, x * 1.2 - 0.6); }
  return room(y, sr, 0.35, { t60: 1.8, low: 200 });
});
s('dream', 'Into a dream', 'സ്വപ്നത്തിലേക്ക്', (sr) => {
  const y = stereo(sr, 3.6), up = [0, 4, 8, 12, 16, 20, 24, 28, 32], run = [...up, ...up.slice(1, -1).reverse(), ...up];
  run.forEach((m, i) => add(y, put(harp(sr, midi(60 + m), 1.3, 0.7, i) as Buf, vibes(sr, midi(60 + m), 1.2, 0.5, i), 0, 0.5), i * 0.088 * sr, 0.8, Math.sin(i * 0.5) * 0.6));
  return room(chorus(y, sr, 0.8, 1.4, 0.004), sr, 0.5, { t60: 2.2, low: 200 });
});
s('fairy-dust', 'Fairy dust', 'മായപ്പൊടി', (sr) => { const r = rng(350), y = shards(sr, 90, 1.6, 351, { lo: 3800, hi: 12500, ring: 0.18, late: 1.1 }); add(y, bells(sr, 1.6, 12, 352, (x) => x * 1.1, () => steps(91, PENTA, 1)(r()), () => 0.5, 0.5), 0, 0.8); add(y, air(sr, { dur: 1.5, peak: 0.35, f: [4000, 8500, 5000], q: 0.7, low: 0, hiss: 0.8, seed: 353 }), 0, 0.25); return room(y, sr, 0.4, hall); });
const chirp = (sr: number, f: number, d: number, duty = 0.5): Buf => env(lp(tone(sr, d, f, 'sqr', 0, duty), sr, 7500), sr, 0, [0.0015, 0.55], [d * 0.75, 0.4], [d * 0.22, 0]);
s('power-up', 'Power up', 'പവർ അപ്പ്', (sr) => { const y = stereo(sr, 1.3), f = steps(60, [0, 4, 7, 9], 3); for (let i = 0; i < 13; i++) add(y, chirp(sr, f(i / 12), 0.06, 0.25), i * 0.055 * sr, 0.6 + 0.03 * i, i % 2 ? 0.3 : -0.3); add(y, env(unison(sr, 0.5, cycle(sr, 2093, SAW, 10), 2093, 3, 14, 3)[0], sr, 0, [0.01, 0.4], [0.45, 0, -3]), 0.72 * sr); return room(y, sr, 0.18, near); });
s('level-up', 'Level up', 'ലെവൽ അപ്പ്', (sr) => {
  const y = stereo(sr, 1.9), stab = (m: number[], t: number, d: number): void => m.forEach((n, i) => add(y, brass(0.012, 0.16, 1.1)(sr, midi(n), d, 0.9, i), t * sr, 0.55, i * 0.4 - 0.4));
  stab([60, 64, 67], 0, 0.09); stab([60, 64, 67], 0.13, 0.09); stab([65, 69, 72], 0.26, 0.13); stab([67, 71, 74, 79], 0.44, 0.55);
  add(y, bells(sr, 1.3, 12, 355, (x) => x * 0.35, steps(79, [0, 4, 7], 3), () => 0.5, 0.7), 0.44 * sr, 0.6); add(y, cymbal(sr, 1.2, 4), 0.44 * sr, 0.16);
  return room(y, sr, 0.22, { t60: 1 });
});
s('teleport', 'Vanish', 'അപ്രത്യക്ഷമാകൽ', (sr) => {
  const y = stereo(sr, 1.8), a = fm(sr, 0.9, glide(180, 2600, 0.85, 1.5), 1.5, (t) => 6 * (1 - t / 0.9));
  add(y, env(amp(a, sr, pulse(14, 42, 0.9, 0.7)), sr, 0, [0.7, 0.8, 1], [0.18, 0])); add(y, air(sr, { dur: 1, peak: 0.86, f: [500, 6500, 8000], q: 2, low: 0.2, hiss: 0.8, seed: 356, pan: [-0.6, 0.6], curve: [3, -1] }), 0, 1.1);
  add(y, thump(sr, 60, 0.3, 2.2), 0.86 * sr, 0.7); add(y, shards(sr, 40, 0.6, 357, { lo: 4000, hi: 11000, ring: 0.12, late: 1.6 }), 0.88 * sr, 0.35);
  return room(y, sr, 0.3, hall);
});
s('poof', 'Puff of smoke', 'പുകയിൽ മറയൽ', (sr) => room(mix(sr, 1.5, [env(lp(noise(sr, 0.7, 360, 'pink'), sr, glide(3200, 260, 0.5, -2)), sr, 0, [0.012, 1], [0.65, 0, -4]), 0, 2], [thump(sr, 72, 0.18, 1), 0, 0.7], [bells(sr, 1.1, 9, 361, (x) => x * 0.35, steps(86, PENTA, 2), (x) => 0.8 - 0.4 * x, 0.6), 0.09, 0.4]), sr, 0.25, hall));
s('wand', 'Magic wand', 'മാന്ത്രികവടി', (sr) => {
  const y = stereo(sr, 1.9); add(y, air(sr, { dur: 0.5, peak: 0.6, f: [900, 4200, 5200], q: 2.4, low: 0, hiss: 0.5, seed: 365 }), 0, 0.7);
  add(y, bells(sr, 1.5, 18, 366, (x) => 0.1 + 0.42 * x, steps(77, PENTA, 3), (x) => 0.35 + 0.4 * x, 0.6), 0, 0.8); add(y, tune(sr, 1.2, (f) => fmBell(sr, f, 1.1, 0.8, 2.76), [[89, 0, 0.8, -0.3], [96, 0, 0.7, 0.3], [101, 0.02, 0.6, 0]]), 0.56 * sr, 1);
  return room(y, sr, 0.4, hall);
});
s('dark-spell', 'Dark spell', 'ദുർമന്ത്രം', (sr) => {
  const d = 2.6, y = stereo(sr, d), v = choir(VOWEL.o, 0.5);
  [38, 44, 45, 51].forEach((m, i) => add(y, coarse(sr, 3, (low) => v(low, midi(m), 2, 0.9, i + 4)), 0, 0.8)); add(y, reverse(bell(sr, 174, 2, 14)), 0, 0.6); add(y, env(amp(bp(noise(sr, d, 370), sr, glide(300, 1900, 2, 1), 3), sr, pulse(5, 17, d, 0.7)), sr, 0, [1.9, 1, 2], [0.5, 0]), 0, 1.1, 0.3);
  add(y, thump(sr, 40, 0.7, 1.4), 1.98 * sr, 1); add(y, bell(sr, 155, 1.4, 15), 1.98 * sr, 0.5);
  return room(y, sr, 0.5, { t60: 2.8, damp: 3200, size: 1.3, low: 60 });
});
s('wind-chimes', 'Wind chimes', 'കാറ്റുമണി', (sr) => {
  const y = stereo(sr, 4), r = rng(375), tubes = [74, 76, 79, 81, 84, 86].map((m) => modes(sr, 2.2, [[midi(m), 0.8, 2.4], [midi(m) * 2.76, 0.5, 1.1], [midi(m) * 5.4, 0.25, 0.4], [midi(m) * 8.9, 0.1, 0.15]]));
  for (let t = 0.02; t < 2.6;) { const k = Math.floor(r() * 6); add(y, tubes[k], t * sr, 0.3 + 0.6 * r(), k * 0.28 - 0.7); t += r() < 0.35 ? 0.05 + 0.05 * r() : 0.14 + 0.32 * r(); }
  return room(y, sr, 0.3, hall);
});
s('tada', 'Ta-da!', 'ടഡാ!', (sr) => {
  const y = stereo(sr, 2.1), hit = (t: number, d: number, m: number[], v: number): void => m.forEach((n, i) => { add(y, brass(0.02, 0.2, 1.2)(sr, midi(n), d, v, i), t * sr, 0.6, i * 0.35 - 0.5); add(y, coarse(sr, 2, (low) => strings(0.03, 0.3, 1.2)(low, midi(n + 12), d, v, i + 9)), t * sr, 0.3, 0.5 - i * 0.35); });
  hit(0, 0.08, [55, 60, 64, 67], 0.8); hit(0.17, 1, [48, 60, 64, 67, 72], 1);
  const roll = pool(5, (i) => tom(sr, 98, 0.5, i, 0.3)); add(y, cymbal(sr, 1.6, 5), 0.17 * sr, 0.3); for (let i = 0; i < 24; i++) add(y, roll(i), (0.17 + i * 0.036) * sr, 0.22 * (0.4 + 0.6 * (i / 23)));
  return room(y, sr, 0.3, { t60: 1.4 });
});
s('heaven', 'Divine light', 'ദിവ്യപ്രഭ', (sr) => {
  const y = stereo(sr, 3.6), v = choir(VOWEL.a, 0.45);
  [55, 62, 67, 71, 74, 79].forEach((m, i) => add(y, coarse(sr, 2, (low) => v(low, midi(m), 2.6, 0.75, i + 11)), i * 0.03 * sr, 0.6)); add(y, bells(sr, 2.4, 16, 380, (x) => 0.2 + 1.2 * x, steps(79, [0, 4, 7, 11], 2), (x) => 0.7 - 0.4 * x, 1), 0, 0.35);
  return room(y, sr, 0.6, { t60: 3, damp: 6000, size: 1.3, low: 150 });
});

/* ------------------------------------------------------------------ science fiction */
group('scifi', { loud: -15 });

const zap = (sr: number, a: number, b: number, d: number, seed = 1): Buf => put(env(drive(put(tone(sr, d, glide(a, b, d * 0.8, -2.2), 'saw'), tone(sr, d, glide(a * 1.01, b * 0.99, d * 0.8, -2.2), 'sqr'), 0, 0.5), 1.2), sr, 0, [0.001, 0.8], [d - 0.01, 0, -3]), burst(sr, seed, 3500, 0.5, 0.012), 0, 1.2);
s('laser', 'Laser', 'ലേസർ വെടി', (sr) => { const x = lp(zap(sr, 4200, 170, 0.32), sr, 7500), y = stereo(sr, 0.9); add(y, x, 0, 1, -0.1); add(y, echo(x, sr, 0.11, 0.35, { damp: 2600 }), 0, 0.35); return room(y, sr, 0.12, near); });
s('laser-burst', 'Laser fire', 'ലേസർ പെരുമഴ', (sr) => { const y = stereo(sr, 1.6), r = rng(390); for (let i = 0; i < 9; i++) add(y, lp(zap(sr, 3600 + 1400 * r(), 190 + 80 * r(), 0.2, i), sr, 7000), (i * 0.12 + (i > 4 ? 0.12 : 0)) * sr, 0.8, i % 2 ? 0.6 : -0.6); return room(y, sr, 0.2, { t60: 0.8 }); });
s('robot', 'Robot talk', 'റോബോട്ട് സംസാരം', (sr) => {
  const y = stereo(sr, 1.8), r = rng(395);
  for (let t = 0, i = 0; t < 1.5; i++) { const d = 0.05 + 0.09 * r(), f = 320 * 2 ** (Math.floor(r() * 9) / 4), k = Math.floor(r() * 3), x = k === 0 ? tone(sr, d, f, 'sqr') : k === 1 ? fm(sr, d, glide(f, f * (r() < 0.5 ? 1.5 : 0.7), d), 2, 3) : tone(sr, d, (u) => f * (1 + 0.3 * Math.sin(170 * u))); add(y, env(bp(x, sr, 900 + 1600 * r(), 0.7), sr, 0, [0.004, 1], [d - 0.014, 0.9], [0.01, 0]), t * sr, 1, r() * 0.5 - 0.25); t += d + (r() < 0.2 ? 0.12 : 0.012); }
  return room(y, sr, 0.12, near);
});
s('scan', 'Scanner', 'സ്കാനിങ്', (sr) => {
  const y = stereo(sr, 2.2), sweep = (t: number): number => 700 + 1500 * (0.5 - 0.5 * Math.cos(6.2832 * t));
  add(y, amp(tone(sr, 2, sweep), sr, pulse(30, 30, 2, 0.6)), 0, 0.5); add(y, bp(noise(sr, 2, 400), sr, (t) => sweep(t) * 2, 9), 0, 1.6, 0.3); add(y, lp(tone(sr, 2, 110, 'saw'), sr, 380), 0, 0.3, -0.2);
  for (const t of [0.5, 1.5]) add(y, perc(tone(sr, 0.1, 2637), sr, 0.001, 0.09), t * sr, 0.35);
  return room(each(y, (c) => env(c, sr, 0, [0.06, 1], [1.8, 1], [0.14, 0])), sr, 0.15, near);
});
s('power-down', 'Power cut', 'കറന്റ് പോയി', (sr) => {
  const d = 1.9, y = stereo(sr, d), fall = glide(1, 0.06, 1.7, -0.6);
  for (const [f, w, g] of [[440, 'saw', 0.5], [223, 'sqr', 0.4], [1320, 'tri', 0.25]] as const) add(y, lp(tone(sr, d, (t) => f * fall(t), w), sr, (t) => 200 + 5200 * fall(t)), 0, g, f > 1000 ? 0.4 : -0.1);
  add(y, sum(sr, 0.3, [burst(sr, 405, 1700, 0.6, 0.02), 0, 2], [thump(sr, 70, 0.2)]), 0, 0.9);
  return room(each(y, (c) => env(c, sr, 1, [1.3, 0.8], [0.58, 0, -1.5])), sr, 0.2, { t60: 1.2, low: 80 });
});
s('power-on', 'Power back', 'കറന്റ് വന്നു', (sr) => {
  const y = stereo(sr, 1.7), rise = glide(0.12, 1, 0.9, -1);
  add(y, sum(sr, 0.2, [key(sr, 1900, 1.4, 406)], [thump(sr, 95, 0.1), 0, 0.8]), 0, 1);
  for (const [f, w, g] of [[330, 'saw', 0.4], [165, 'sqr', 0.35], [100, 'saw', 0.3]] as const) add(y, env(lp(tone(sr, 1.5, (t) => f * rise(t), w), sr, (t) => 200 + 3800 * rise(t)), sr, 1, [1.1, 1], [0.38, 0, -1]), 0.03 * sr, g);
  // A tube light blinks twice before it catches.
  for (const [t, g] of [[0.1, 0.7], [0.22, 0.4], [0.4, 0.9]]) add(y, burst(sr, 407 + t * 10, 4300, 0.7, 0.008), t * sr, g, 0.4);
  add(y, tune(sr, 0.7, (f) => fmBell(sr, f, 0.6, 0.5, 2), [[76, 0, 0.6], [83, 0.1, 0.8]]), 0.95 * sr, 0.8);
  return room(each(y, (c) => env(c, sr, 1, [1.1, 0.8], [0.55, 0, -1])), sr, 0.16, near);
});
s('charge-up', 'Charging up', 'ചാർജാകൽ', (sr) => {
  const d = 2.2, y = stereo(sr, d); for (const k of [1, 1.006, 1.5]) add(y, tone(sr, d, (t) => 70 * k * 16 ** (t / d), 'saw'), 0, 0.3, k > 1.2 ? 0 : (k - 1.003) * 160);
  each(y, (c) => { lp(c, sr, glide(300, 9000, d), 1.6); amp(c, sr, pulse(5, 34, d, 0.65)); env(c, sr, 0, [d - 0.03, 1, 1.2], [0.028, 0]); });
  add(y, env(amp(hp(noise(sr, d, 410), sr, 5000), sr, pulse(5, 34, d, 0.9)), sr, 0, [d - 0.03, 0.4, 2], [0.028, 0]));
  return room(y, sr, 0.15, near);
}, { fout: 0.03 });
s('servo', 'Robot movement', 'റോബോട്ട് ചലനം', (sr) => {
  const y = buf(sr, 1.4), move = (t: number, d: number, a: number, b: number): void => { const f = (u: number): number => a + (b - a) * Math.min(1, u / d) + 60 * Math.sin((Math.PI * u) / d), x = put(tone(sr, d, f, 'saw'), tone(sr, d, (u) => f(u) * 2.51, 'sqr'), 0, 0.35); put(y, env(amp(bp(x, sr, (u) => f(u) * 4, 0.8), sr, pulse(38, 44, d, 0.3)), sr, 0, [0.03, 1], [d - 0.07, 1], [0.035, 0]), t * sr); put(y, burst(sr, 415 + t * 10, 1900, 0.7, 0.01), (t + d) * sr, 1.1); };
  move(0, 0.38, 240, 330); move(0.47, 0.2, 380, 290); move(0.76, 0.5, 210, 400);
  return room(y, sr, 0.14, near);
});
s('alarm', 'Danger siren', 'അപായ സൈറൺ', (sr) => {
  const y = stereo(sr, 3.2); for (let i = 0; i < 3; i++) for (const k of [1, 1.007]) add(y, env(lp(tone(sr, 0.72, glide(430 * k, 880 * k, 0.6, -1), 'saw'), sr, 3200), sr, 0, [0.02, 0.6], [0.6, 0.6], [0.09, 0]), i * 0.9 * sr, 0.9, k > 1 ? 0.35 : -0.35);
  return room(drive(y, 1.4), sr, 0.4, { t60: 1.7, damp: 3500, size: 1.2 });
});
s('sonar', 'Sonar ping', 'സോണാർ', (sr) => { const p = env(put(tone(sr, 1.4, glide(1180, 1150, 0.4)), tone(sr, 1.4, 2320), 0, 0.12), sr, 0, [0.004, 1], [0.08, 0.6], [1.3, 0, -4]), y = stereo(sr, 2.6); add(y, p); add(y, echo(p, sr, 0.62, 0.35, { damp: 1500, tail: 1 }), 0, 0.5); return room(y, sr, 0.7, { t60: 3, damp: 2600, size: 1.3 }); });
s('force-field', 'Force field', 'ഊർജ്ജകവചം', (sr) => {
  const d = 2.2, w = wander(420, 18), y = stereo(sr, d); for (const [f, p] of [[82, -0.5], [82.7, 0.5], [164.6, 0], [247, 0.2]]) add(y, tone(sr, d, (t) => f * (1 + 0.25 * Math.exp(-t / 0.1)), 'saw'), 0, 0.4, p);
  each(y, (c) => { lp(c, sr, (t) => 500 + 2600 * Math.exp(-t / 0.22) + 260 * w(t), 1.8); env(amp(c, sr, (t) => 0.75 + 0.25 * w(t)), sr, 0, [0.03, 1], [1.5, 0.7], [0.65, 0]); });
  for (let i = 0, r = rng(421); i < 26; i++) add(y, burst(sr, 422 + i, 3500 + 3500 * r(), 0.8, 0.004), r() * 1.7 * sr, 0.5 * r(), r() * 1.6 - 0.8);
  return room(y, sr, 0.25, { t60: 1.2 });
});
s('computer', 'Computer thinking', 'കമ്പ്യൂട്ടർ ചിന്ത', (sr) => { const y = stereo(sr, 2.2), r = rng(430), f = steps(84, PENTA, 2); for (let i = 0; i < 26; i++) if (r() < 0.8) add(y, perc(tone(sr, 0.07, f(r()), i % 3 ? 'sin' : 'tri'), sr, 0.001, 0.055, -3), i * 0.075 * sr, 0.5 + 0.5 * r(), r() * 1.4 - 0.7); return room(y, sr, 0.15, near); });
s('ufo', 'Flying saucer', 'പറക്കുംതളിക', (sr) => {
  const d = 3.4, f = (t: number): number => 520 * (1 + 0.32 * Math.sin(6.2832 * 5.5 * t)) * (1 + 0.25 * Math.sin((Math.PI * t) / d)), y = stereo(sr, d);
  add(y, put(tone(sr, d, f), tone(sr, d, (t) => f(t) * 1.5), 0, 0.35), 0, 0.6, -0.3); add(y, tone(sr, d, (t) => f(t + 0.09) * 0.5, 'tri'), 0, 0.5, 0.3); add(y, lp(noise(sr, d, 435, 'brown'), sr, 160), 0, 0.7);
  return room(each(y, (c) => env(c, sr, 0, [0.7, 1], [1.8, 1], [0.85, 0])), sr, 0.35, { t60: 1.8 });
});
s('warp', 'Warp speed', 'അതിവേഗക്കുതിപ്പ്', (sr) => {
  const y = stereo(sr, 3.2); add(y, each(unison(sr, 1.5, cycle(sr, 900, SAW, 40), glide(55, 900, 1.45, 2), 5, 24, 5), (c) => env(lp(c, sr, glide(250, 9000, 1.45, 1)), sr, 0, [1.45, 0.8, 2.5], [0.04, 0])));
  add(y, sum(sr, 1.6, [thump(sr, 38, 1.2, 3, 2.6)], [burst(sr, 440, 1500, 0.4, 0.06), 0, 2]), 1.47 * sr, 1.1);
  add(y, each(wide(sr, 1.6, 441, 'pink'), (c) => env(bp(c, sr, glide(6500, 220, 1.4, -1.6), 0.9), sr, 0, [0.01, 1], [1.5, 0, -3])), 1.47 * sr, 1.5);
  return room(y, sr, 0.3, { t60: 1.8, low: 60 });
});
s('hologram', 'Hologram', 'ഹോളോഗ്രാം', (sr) => {
  const d = 1.4, y = stereo(sr, d), g = wander(445, 45);
  for (const [f, p] of [[880, -0.5], [1318, 0.5], [1760, 0], [2637, 0.3]]) add(y, tone(sr, d, (t) => f * (1 + 0.004 * g(t))), 0, 0.3, p);
  each(y, (c) => env(amp(c, sr, (t) => (g(t * 1.3) > -0.25 ? 1 : 0.15)), sr, 0, [0.25, 1], [0.8, 0.9], [0.33, 0])); add(y, amp(crush(noise(sr, d, 446), sr, 6000, 5), sr, (t) => 0.18 * Math.max(0, g(t * 2)) * (1 - t / d)));
  return room(y, sr, 0.25, hall);
});
