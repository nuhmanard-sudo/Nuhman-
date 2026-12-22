/** What happens between the notes: risers, swells, crashes, drops, and the dust or rain behind a quiet track. */
import type { Stereo } from '../types';
import { add, amp, bp, burst, coarse, cycle, drive, each, env, glide, hp, lp, perc, points, reverse, SAW, stereo, tone, unison, wander, wide } from '../synth';
import { cymbal, thump, warDrum } from '../drums';
import { bed, pool, scatter, shout, VOWEL } from '../sfx/kit';

/** Rushing air and a climbing tone that push towards the next section, then stop dead. `f` is where the tone starts. */
export const riser = (sr: number, sec: number, f = 110, seed = 1): Stereo => {
  const y = each(wide(sr, sec, seed), (c) => bp(c, sr, glide(350, 7500, sec), 0.9));
  add(y, coarse(sr, 2, (low) => each(unison(low, sec, cycle(low, f * 4, SAW, 24), glide(f, f * 4, sec, 0.8), 5, 24, seed), (c) => lp(c, low, glide(500, 5000, sec)))), 0, 0.3);
  return each(y, (c) => env(c, sr, 0.02, [sec - 0.012, 1, 2.4], [0.012, 0]));
};
/** Air falling away after the big moment. */
export const fall = (sr: number, sec: number, seed = 2): Stereo => each(wide(sr, sec, seed), (c) => env(lp(hp(c, sr, 180), sr, glide(9000, 260, sec, -1.5), 0.9), sr, 0, [0.004, 1], [sec - 0.004, 0, -2.5]));
/** A cymbal played backwards. It ends exactly on the next beat. */
export const swell = (sr: number, sec: number, seed = 3): Stereo => each(reverse(crash(sr, 1, seed, sec)), (c) => env(c, sr, 1, [sec - 0.006, 1], [0.006, 0]));
export const crash = (sr: number, _v = 1, take = 1, sec = 1.8): Stereo => [cymbal(sr, sec, take, { t60: sec * 1.1 }), cymbal(sr, sec, take + 11, { t60: sec * 1.1, lo: 345 })];
/** Deep hit under the first beat of a section. */
export const boom = (sr: number, v = 1, take = 1): Stereo => {
  const y = stereo(sr, 2.4);
  add(y, thump(sr, 42, 1.7, 1.5, 1.7), 0, 0.9 * v); add(y, warDrum(sr, v, take, 52), 0, 0.6);
  return add(y, each(wide(sr, 2.2, take + 20, 'brown'), (c) => perc(lp(c, sr, glide(1600, 90, 1.4, -2)), sr, 0.002, 2.1, -5)), 0, 0.8);
};
/** People shouting "hey!" together. */
export const hey = (sr: number, _v = 1, take = 1): Stereo => shout(sr, 0.36, 9, 30 + take, VOWEL.e, points([[0, 250], [0.05, 320], [0.36, 215]]), points([[0, 0], [0.025, 1], [0.17, 0.8], [0.36, 0]]), 0.6, 1.5);
/** Old record: soft hiss, specks of dust, and the odd scratch. Goes round without a gap. */
export const dust = (sr: number, sec: number, seed = 5): Stereo => {
  const y = bed(sr, sec, seed, 'pink', (c) => lp(hp(c, sr, 500), sr, 5200)), speck = pool(14, (i) => burst(sr, seed + i, 1800 + 420 * i, 0.7, 0.0012 + 0.0005 * (i % 5)));
  each(y, (c) => { for (let i = 0; i < c.length; i++) c[i] *= 0.05; });
  return scatter(y, sr, Math.round(sec * 16), seed + 1, speck, (r) => 0.06 + 0.9 * r() ** 5);
};
/** Rain outside the window. */
export const rainBed = (sr: number, sec: number, seed = 7): Stereo => {
  const w = wander(seed, 0.6, sec), y = bed(sr, sec, seed + 1, 'pink', (c) => amp(lp(hp(c, sr, 700, 0.5), sr, 6500, 0.5), sr, (t) => 0.5 * (1 + 0.2 * w(t))));
  return scatter(y, sr, Math.round(sec * 45), seed + 2, pool(20, (i) => burst(sr, seed + 30 + i, 1500 + 190 * i, 0.8, 0.003 + 0.0004 * (i % 6))), (r) => 0.08 + 0.7 * r() ** 4);
};
/** Notes that fall away quickly at the end of a phrase, like a record being stopped. */
export const stopDown = (sr: number, f: number, sec = 0.6): Stereo => { const y = drive(lp(tone(sr, sec, glide(f, f / 6, sec, 1.5), 'saw'), sr, glide(3000, 200, sec)), 1.2); env(y, sr, 0, [0.004, 0.7], [sec - 0.01, 0]); return [y, y.slice()]; };
