/** Tracks for the big screen: hope, wonder, battle, suspense, fear and the evening news. */
import type { Stereo } from '../types';
import { drive, each, env, hp, lp, put, reverse, seam, sine, stereo, tone, wide, type Buf, type Sound } from '../synth';
import { fmBell, glock, hat, kick, metal, musicBox, rim, shaker, snare, stomp, thump, tom, warDrum } from '../drums';
import { brass, choir, flute, harp, horn, piano, pizz, pluckSynth, softPad, strings, superSaw, synthBass, violin, voice, type Inst } from '../tuned';
import { VOWEL } from '../sfx/kit';
import { boom, crash, riser, swell } from './fx';
import { album, half, HARMONIC, LYDIAN, MINOR, ramp, tune } from './seq';

const { list, song } = album();
export const DRAMA_SONGS = list;

/** A piano has nothing above 8 kHz, so it can run at half rate. */
const keys = half(piano);
const one = '9...............', war = (sr: number, v: number, k: number): Buf => warDrum(sr, v, k), high = (sr: number, v: number, k: number): Buf => tom(sr, 104, v, k, 0.42);
/** Short bow strokes, and very low brass blown too hard. */
const spic = half(strings(0.012, 0.09, 1.4)), braam: Inst = (sr, f, sec, v, k) => each(brass(0.05, 0.6, 1.5)(sr, f, sec, v, k) as Stereo, (c) => drive(c, 2.2));
const anvil = (sr: number, v: number, k: number): Buf => env(metal(sr, 0.7, 900, 7000, 12, 0.5, k + 3, { tilt: 0.7 }), sr, 0, [0.001, v], [0.68, 0, -3]);

song('rise', 'Rising up', 'ഉയരങ്ങളിലേക്ക്', 'cinematic', 80, 12, { seed: 71, room: { t60: 2.8, size: 1.3, damp: 4600, low: 130, pre: 0.03 }, delay: [0.75, 0.3], glue: 1.2 }, (s) => {
  const c = s.chords('Dm | Bb | F | C | Dm | Bb | Gm | A | Bb | C | Dm | A');
  const theme = tune(74, MINOR, 0.5, `1 - - 2 3 - - - | 4 - - 3 3 - 1 - | 1 - - 2 3 - 5 - | 5 - - 4 2 - - . | 5 - - 4 3 - - - | 6 - - 5 4 - 3 - | 4 - - 3 4 - 6 - | 5 - - - #7 - - . | 1' - - 7 6 - 4 - | 2' - - 1' 7 - 4 - | 3' - - 2' 1' - 5 - | #7 - - - 5 - . .`);
  s.arp(keys, c, '01232123', { g: 0.72, mid: 62, ring: 0.9, wet: 0.3 }).bass(keys, c, 'R---R---', { g: 0.6, low: 29, wet: 0.2 }).play(keys, theme, { g: 0.85, wet: 0.35, on: [0, 4] });
  s.pad(half(strings(0.5, 0.7)), c, { g: 0.62, mid: 62, n: 4, wet: 0.4, dyn: ramp(0.45, 1.35, 1, 10) }).arp(spic, c, '0010201000102010', { g: 0.62, step: 0.25, mid: 62, len: 0.2, wet: 0.25, pan: 0.25, on: [4, 12], dyn: ramp(0.6, 1.2, 4, 9) });
  s.line(horn({ att: 0.12 }, 0.75), theme, { g: 0.85, oct: -1, wet: 0.45, on: [4, 8] }).play(half(brass(0.07, 0.25)), theme, { g: 0.72, oct: -1, wet: 0.35, on: [8, 12], takes: 1 }).line(violin({ att: 0.1 }), theme, { g: 0.72, wet: 0.45, on: [8, 12], pan: -0.2 }).pad(half(choir(VOWEL.a, 0.4)), c, { g: 0.42, mid: 66, on: [8, 12], wet: 0.5 }).bass(half(brass(0.08, 0.3, 0.7)), c, 'R-------', { g: 0.6, low: 34, on: [8, 12], wet: 0.25 });
  s.drums([['9.......6.......', war, 0.85, 0, 0.3]], { on: [4, 8] }).drums([['9.....7.8..7.7..', war, 1.15, 0, 0.3], ['....9.......9.77', high, 0.7, 0.2, 0.25], ['6464746464647464', shaker, 0.34, 0.4]], { on: [8, 11] }).drums([['9.....7.9.......', war, 1.15, 0, 0.3]], { on: [11, 12] });
  s.drums([[one, crash, 0.34, 0, 0.35]], { on: [4, 5, 8, 9] }).put(swell(s.sr, 2.4), 4 - 2.4 / 3, { g: 0.16, wet: 0.3 }).put(swell(s.sr, 3, 5), 7, { g: 0.24, wet: 0.3 }).put(boom(s.sr), 8, { g: 0.6, wet: 0.3 }).put(swell(s.sr, 1.5, 7), 11.5, { g: 0.2, wet: 0.3 });
});

song('wonder', 'A new world', 'അത്ഭുതലോകം', 'cinematic', 92, 12, { beats: 3, seed: 72, room: { t60: 2.8, size: 1.2, damp: 5400, low: 160 }, delay: [1, 0.35], glue: 1 }, (s) => {
  // Lydian: the raised fourth is what makes it glitter.
  const c = s.chords('D | E/D | D | E/D | Bm7 | E | Gmaj7 | A | D | E/D | F#m7 | A');
  const theme = tune(74, LYDIAN, 0.5, `5 - 3 - 1 - | 2 - 4 - 6 - | 5 - - 6 7 - | 6 - - - . . | 1' - 7 - 6 5 | 6 - 4 - 2 - | 7 - 6 - 5 3 | 2 - - - 5 - | 5 - 3 - 1' - | 2' - 1' - 6 - | 7 - 5 - 3 5 | 2' - - - 5 .`);
  s.arp(half(harp), c, '012345', { g: 0.72, mid: 62, ring: 1.6, pan: -0.25, wet: 0.35 }).arp((sr, f, sec, v) => fmBell(sr, f, sec, 0.5 * (v ?? 1), 4), c, '543210543210', { g: 0.4, step: 0.25, mid: 86, ring: 0.7, wet: 0.45, pan: 0.4, on: [2, 4, 6, 12] });
  s.line(flute({ glide: 0.08, att: 0.08 }), theme, { g: 0.95, wet: 0.4, on: [0, 8] }).line(violin({ att: 0.1 }), theme, { g: 0.95, wet: 0.45, on: [8, 12] }).play(glock, theme, { g: 0.42, oct: 1, ring: 1.8, wet: 0.45, on: [4, 12], pan: 0.2 }).line(horn({ att: 0.14 }, 0.6), theme, { g: 0.62, oct: -1, wet: 0.5, on: [8, 12], pan: -0.3 });
  s.pad(half(strings(0.4, 0.6)), c, { g: 0.6, mid: 64, n: 4, wet: 0.45, dyn: ramp(0.6, 1.2, 0, 10) }).pad(half(choir(VOWEL.u, 0.5)), c, { g: 0.27, mid: 69, on: [4, 12], wet: 0.55 }).bass(half(strings(0.2, 0.4, 0.5)), c, 'R-----', { g: 0.6, low: 38, wet: 0.25 }).comp(pizz, c, '..6.6.', { g: 0.5, mid: 62, len: 0.3, pan: 0.3, on: [4, 12] });
  s.put(swell(s.sr, 1.9), 3.03, { g: 0.13, wet: 0.35 }).put(swell(s.sr, 1.9, 6), 7.03, { g: 0.17, wet: 0.35 }).drums([['8...........', war, 0.8, 0, 0.35]], { on: [8, 12] }).drums([['9...........', crash, 0.26, 0, 0.35]], { on: [8, 9] });
});

song('epic', 'Song of heroes', 'വീരഗാഥ', 'epic', 90, 12, { seed: 73, room: { t60: 2.4, size: 1.3, damp: 4800, low: 120, pre: 0.025 }, glue: 1.4 }, (s) => {
  const c = s.chords('Cm | Ab | Eb | Bb | Cm | Ab | Fm | G | Ab | Bb | Cm:2 Eb:2 | G');
  const theme = tune(60, MINOR, 0.5, `^1 - - 5, 1 - 2 3 | 4 - 3 - 1 - - . | ^3 - - 1 3 - 4 5 | 5 - 4 - 2 - - . | ^5 - - 3 5 - 6 7 | 1' - - 7 6 - 5 - | 6 - - 4 6 - 1' - | #7 - - - 5 - - . | ^1' - - 3' 1' - 6 - | 2' - - 4' 2' - 7 - | ^3' - 2' 1' 7 - 5 - | #7 - - - 2' - - .`);
  s.play(half(brass(0.05, 0.22)), theme, { g: 1, wet: 0.3, takes: 1 }).line(horn({ att: 0.07 }, 1.1), theme, { g: 0.72, wet: 0.35, pan: -0.25 }).play(half(brass(0.05, 0.22, 0.7)), theme, { g: 0.6, oct: -1, wet: 0.25, on: [4, 12], pan: 0.2, takes: 1 }).line(violin({ att: 0.08 }), theme, { g: 0.6, oct: 1, wet: 0.4, on: [8, 12] });
  s.arp(spic, c, '0102010201020102', { g: 0.8, step: 0.25, mid: 62, len: 0.2, wet: 0.2, pan: 0.25 }).pad(half(choir(VOWEL.a, 0.2)), c, { g: 0.55, mid: 67, on: [4, 12], wet: 0.45 }).pad(half(strings(0.2, 0.4)), c, { g: 0.5, mid: 60, wet: 0.35 }).bass(half(brass(0.05, 0.25, 0.8)), c, 'R--R--R-', { g: 0.72, low: 31, len: 1.3, wet: 0.2 });
  s.drums([['9..7..9.7.9.7.77 | 9..7..9.7.9.a7a7', war, 1.25, 0, 0.25], ['....8.......8..7 | ....8.......8.87', high, 0.8, 0.3, 0.22], ['9.......9.......', stomp, 0.9, -0.1, 0.25]]).drums([['....9.......9...', anvil, 0.42, -0.35, 0.3], ['7575757575757575', (sr, v, k) => tom(sr, 178, v, k, 0.2), 0.5, 0.45, 0.2]], { on: [4, 12] });
  s.drums([[one, crash, 0.42, 0, 0.3]], { on: [0, 1, 4, 5, 8, 9] }).drums([['........7.7.77aa', (sr, v, k) => snare(sr, v, k), 0.72, 0, 0.25]], { on: [3, 4, 7, 8, 11, 12] }).put(swell(s.sr, 1.8), 8 - 1.8 / (s.beat * 4), { g: 0.26, wet: 0.3 });
});

song('tension', 'Against the clock', 'ഉദ്വേഗം', 'horror', 110, 12, { seed: 74, room: { t60: 2, size: 1.1, damp: 4200 }, delay: [0.75, 0.4], glue: 1.3 }, (s) => {
  const c = s.chords('Em | Em | F/E | Em | Em | Am/E | F/E | B7/D# | Em | F/E | Am | B7'), tick = (sr: number, v: number, k: number): Buf => hp(rim(sr, v, k), sr, 1800);
  s.drums([['9...6...8...6... | 9...6...8...6.5.', tick, 0.62, 0.2, 0.2], ['5454545454545454', hat, 0.34, -0.25]]).arp(synthBass({ cut: 260, peak: 1500, decay: 0.07 }), c, '0000000000000000', { g: 0.6, step: 0.25, mid: 45, n: 1, len: 0.16, wet: 0.04 }).bass(half(softPad), c, 'R-------', { g: 0.62, low: 28 });
  s.play(braam, tune(40, MINOR, 1, `1 - - . | . . . . | b2 - - . | . . . . | 1 - - . | . . . . | b2 - - . | #7, - - . | 1 - - . | b2 - - . | 4 - - . | 5 - - .`), { g: 1.05, wet: 0.35, late: 0, takes: 1 }).play(half(brass(0.05, 0.6, 1.3)), tune(52, MINOR, 1, `1 - - . | . . . . | b2 - - . | . . . . | 1 - - . | . . . . | b2 - - . | #7, - - . | 1 - - . | b2 - - . | 4 - - . | 5 - - .`), { g: 0.6, wet: 0.35, late: 0, takes: 1 });
  s.comp(spic, c, '7.77.77. | 7.77.7.7', { g: 0.85, mid: 64, len: 0.2, on: [4, 12], wet: 0.25, pan: 0.2, dyn: ramp(0.7, 1.2, 4, 11) }).pad(half(strings(0.8, 0.5, 1.2)), c, { g: 0.5, mid: 74, n: 2, on: [2, 4, 6, 12], wet: 0.45, dyn: ramp(0.6, 1.3, 2, 11) });
  s.play(keys, tune(76, MINOR, 0.5, `1 . . . . b2 . . | . . . . . . . . | b2 . . . . 4 . . | . . . . 1 . . . | 5 . . . . b5 . . | . . . . . . . . | 4 . . . . b2 . . | . . . . 2 . #7, . | 1' . . 7 . . 5 . | b5 . . 4 . . b2 . | 1 . . 3 . . 6 . | 5 . . #4 . . #7, .`), { g: 0.85, wet: 0.45, echo: 0.4, ring: 1.6, pan: -0.15 });
  s.drums([['9.........8.....', (sr, v, k) => kick(sr, v, k, { t60: 0.4 }), 1, 0, 0.1]], { on: [0, 8] }).drums([['9...7...9...7.7.', war, 1.15, 0, 0.25], ['....8.......8.77', high, 0.7, 0.3, 0.2], ['........9.......', anvil, 0.42, -0.4, 0.35]], { on: [8, 12] }).drums([['..............77', high, 0.6, 0.2, 0.2]], { on: [3, 4, 7, 8] });
  s.put(riser(s.sr, s.beat * 8, 82), 6, { g: 0.26, wet: 0.25 }).drums([[one, crash, 0.34, 0, 0.3]], { on: [0, 1, 8, 9] }).put(boom(s.sr), 0, { g: 0.55, wet: 0.3 }).put(boom(s.sr, 1, 2), 8, { g: 0.6, wet: 0.3 });
});

/** A room that hums. Every tone turns a whole number of times in the loop, so it joins without a seam. */
const gloom = (sr: number, sec: number): Sound => {
  const y = stereo(sr, sec), whole = (f: number): number => Math.round(f * sec) / sec, wind = seam(lp(hp(wide(sr, sec + 1.5, 12, 'pink'), sr, 160), sr, sine(420, 210, whole(0.11)), 1.6), sr, 1.5) as Stereo;
  for (const [f, g, p] of [[55, 0.26, 0], [55.7, 0.22, 1], [110.2, 0.13, 1], [110.9, 0.1, 0], [164.8, 0.05, 0], [174.6, 0.05, 1]]) put(y[p], tone(sr, sec, whole(f)), 0, g), put(y[1 - p], tone(sr, sec, whole(f)), 0, g * 0.5);
  put(y[0], wind[0], 0, 0.5); put(y[1], wind[1], 0, 0.5);
  return y;
};
song('horror', 'House of whispers', 'പ്രേതകഥ', 'horror', 60, 8, { seed: 75, room: { t60: 4, size: 1.4, damp: 3400, low: 110, pre: 0.04 }, delay: [1.5, 0.45, 2200], glue: 1.1 }, (s) => {
  // A music box with a tired spring: two combs that no longer agree.
  const old: Inst = (sr, f, sec, v, k) => put(musicBox(sr, f * 0.991, sec, v, k), musicBox(sr, f * 1.007, sec, v, (k ?? 1) + 3), sr * 0.012, 0.7);
  s.play(old, tune(76, HARMONIC, 0.5, `5 - 3 - 1 - #4 - | 5 - - - . . 3 - | 6 - 5 - #4 - 3 - | 1 - - - . . . . | 5 - 3 - 1 - #4 - | 5 - - - . . 1' - | 7 - 6 - 5 - #4 - | b2 - - - 1 - . .`), { g: 1.15, ring: 2.2, wet: 0.5, echo: 0.25, late: 0.03, pan: 0.15 });
  s.bed(gloom, { g: 0.62, wet: 0.1 }).drums([['9..6............ | ................', (sr, v, k) => lp(thump(sr, 46 + k, 0.3, 0.7, 2.4), sr, 420), 1, 0, 0.2]]);
  for (const [bar, d, m, g] of [[1, 3.4, [76, 77, 82], 0.5], [3, 3.6, [70, 71, 77, 83], 0.6], [5, 3.4, [77, 78, 83], 0.55], [6.5, 5.6, [71, 72, 77, 78, 84], 0.8]] as [number, number, number[], number][]) s.play(half(strings(d * 0.75, 0.25, 1.5)), m.map((n) => ({ t: bar * 4, d, m: n, v: 0.8 })), { g: g / Math.sqrt(m.length), wet: 0.5, late: 0, takes: 1 });
  s.line(voice({ glide: 0.5, att: 0.5, rel: 0.6, vib: [4.4, 0.5, 0.3], dip: 0 }, 1.15), tune(64, HARMONIC, 1, `. . . . | . . . . | . . . . | . . . . | 5 - ~#4 - | ~5 - ~3 - | ~2 - ~b2 - | ~1 - - .`), { g: 0.72, wet: 0.7, pan: -0.3 });
  s.line(violin({ glide: 0.9, att: 0.4, vib: [7.5, 0.5, 0], dip: 0 }), tune(88, MINOR, 1, `. . . . | . . . . | . 1 ~5 - | . . . . | . . . . | . . 5 ~1 | . . . . | . . . .`), { g: 0.36, wet: 0.7, pan: 0.45 });
  s.put(boom(s.sr), 0, { g: 0.8, wet: 0.4 }).put(boom(s.sr, 1, 3), 4, { g: 0.72, wet: 0.4 }).put(reverse(crash(s.sr, 1, 4, 3)), 4 - 0.75, { g: 0.26, wet: 0.4 }).put(anvil(s.sr, 1, 2), 2.62, { g: 0.32, wet: 0.7, pan: -0.5 }).put(anvil(s.sr, 1, 7), 5.4, { g: 0.26, wet: 0.8, pan: 0.6 });
});

song('news', 'Breaking news', 'വാർത്ത', 'corporate', 120, 16, { seed: 76, room: { t60: 1.3, damp: 5400 }, delay: [0.75, 0.25], glue: 1.3 }, (s) => {
  const c = s.chords('Gm | Gm | Eb | F | Gm | Gm | Cm | D | Eb | F | Gm | Bb | Cm | D | Eb:2 F:2 | D');
  const call = tune(67, MINOR, 0.5, `^1 - 5 - 4 5 3 - | 1 - - - . . . . | ^6 - 5 - 3 4 3 - | 4 - - - . . 2 - | ^1 - 5 - 4 5 7 - | 5 - - - . . . . | ^6 - 1' - 6 5 4 - | #7 - - - 5 - . . | ^1' - - 6 3 - 5 6 | 7 - - 6 4 - - . | 5 - - 3 1 - 3 5 | 5 - - 4 3 - - . | ^6 - 1' - 6 5 4 - | #7 - 2' - #7 - 5 - | 1' - 6 - 7 - 2' - | 2' - - - . . . .`);
  s.arp(pluckSynth, c, '0120123101201231', { g: 0.72, step: 0.25, mid: 72, n: 3, wet: 0.12, echo: 0.12, pan: 0.2 }).bass(synthBass({ cut: 300, peak: 1700, decay: 0.08 }), c, 'RRRRRRRR', { g: 0.62, low: 31, len: 0.36, wet: 0.02 });
  s.play(half(brass(0.035, 0.14)), call, { g: 0.95, wet: 0.22, takes: 1 }).play(half(brass(0.035, 0.14)), call, { g: 0.5, oct: -1, wet: 0.2, takes: 1, pan: -0.2 }).play(half(superSaw), call, { g: 0.42, oct: 1, wet: 0.25, on: [8, 16], pan: 0.15 }).pad(half(strings(0.15, 0.35)), c, { g: 0.5, mid: 65, wet: 0.3 }).comp(spic, c, '9..9..9.', { g: 0.72, mid: 69, len: 0.25, on: [8, 16], wet: 0.2, pan: -0.25 });
  s.drums([['9.......9.......', (sr, v, k) => kick(sr, v, k, { t60: 0.34 }), 1.05, 0, 0.05], ['9...............', (sr, v, k) => thump(sr, 98, 1.1, 0.3, 1.2), 0.72, -0.1, 0.25], ['7.5.6.5.7.5.6.5.', hat, 0.36, 0.25], ['....7.......7...', (sr, v, k) => rim(sr, v, k), 0.42, 0.1, 0.15]], { on: [0, 15] }).drums([['....9.......9...', (sr, v, k) => snare(sr, v, k), 0.72, 0, 0.12], ['9.......9.....7.', (sr, v, k) => kick(sr, v, k), 0.62]], { on: [4, 15] });
  s.drums([['....7...6.6.7.66', (sr, v, k) => snare(sr, v, k, { t: 0.12, tone: 6500 }), 0.45, 0.15, 0.15]], { on: [8, 15] }).drums([[one, crash, 0.34, 0, 0.25]], { on: [0, 1, 8, 9] }).drums([['9.....9.9.......', war, 1, 0, 0.3]], { on: [15, 16] }).put(swell(s.sr, 1), 15.5, { g: 0.28, wet: 0.2 });
});
