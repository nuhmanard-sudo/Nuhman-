/** Tracks from Kerala: festival, temple, boat race, folk and wedding music. All tunes are new; only the instruments, rhythms and scales are traditional. */
import type { Stereo } from '../types';
import { add, bp, each, env, glide, rng, stereo, wide, type Buf } from '../synth';
import { bell, chenda, chendaLow, chilanka, chiratta, clap, duff, edakka, hand, ilathalam, kaimani, maddalam, shaker, stomp, thavil, thimila, udukku } from '../drums';
import { bassGuitar, crew, flute, harmonium, harp, horn, nadaswaram, oud, softPad, strings, tanpura, ukulele, upright, veena, violin, voice } from '../tuned';
import { hey } from './fx';
import { album, half, HIJAZ, MAJOR, MINOR, MIXO, LYDIAN, ramp, tune } from './seq';

const { list, song } = album();
export const KERALA_SONGS = list;

/** Several players striking together. No two hands land at quite the same moment, and they stand side by side. */
const many = (n: number, spread: number, hit: (sr: number, v: number, seed: number, i: number) => Buf) => (sr: number, v: number, take: number): Stereo => {
  const all = Array.from({ length: n }, (_, i) => hit(sr, v, take * 10 + i, i)), y = stereo(sr, Math.max(...all.map((x) => x.length)) / sr + spread), r = rng(take * 7 + n);
  all.forEach((x, i) => add(y, x, i ? r() * spread * sr : 0, 1 / Math.sqrt(n), n > 1 ? (i / (n - 1)) * 1.5 - 0.75 : 0));
  return y;
};
const chendas = many(4, 0.014, (sr, v, seed, i) => chenda(sr, v, seed, 348 + 17 * i)), basses = many(3, 0.012, (sr, v, seed, i) => chendaLow(sr, v, seed, 104 + 9 * i));
const cymbals = many(2, 0.01, (sr, v, seed) => ilathalam(sr, v, seed)), choked = many(2, 0.008, (sr, v, seed) => ilathalam(sr, v, seed, false)), hands = many(4, 0.018, (sr, v, seed) => clap(sr, v, seed, 0.12));

song('onam', 'Onam celebration', 'ഓണാഘോഷം', 'kerala', 100, 12, { swing: 0.1, unit: 0.25, seed: 11, room: { t60: 1.2 } }, (s) => {
  const c = s.chords('D | D | G | A7 | D | Bm | G:2 A7:2 | D | G | D | Em7 | A7');
  const lead = tune(74, MAJOR, 0.5, `3 5 5 [5 6] 5 3 2 1 | 3 5 6 1' ~6 - 5 - | 6 6 [1' 6] 5 6 5 3 2 | 2 3 5 - ~2 - - .
    | 3 5 5 [5 6] 5 3 2 1 | 1 3 5 6 1' - 6 5 | 6 [5 6] 1' 6 5 3 2 [3 2] | 1 - - 5, 1 - . .
    | 1' - 1' 2' 1' 6 5 6 | 5 - 6 5 3 - - - | 2 3 5 6 1' 2' 1' 6 | 5 - 6 5 ~2' - - -`);
  s.drums([
    ['9.....6.9...6...', basses, 0.95], ['..6.6.8...6.6.86 | ..6.6.8...6.6.86 | ..6.6.8...6.6.86 | 8.6.8.6.8.6.8766', chendas, 0.6, 0.1],
    ['9.......7.......', cymbals, 0.3], ['....7.......7...', choked, 0.3], ['....8.......8..5', hands, 0.6, 0, 0.25], ['5.6.5.6.5.6.5.65', shaker, 0.32, 0.5],
  ]);
  s.drums([['8767876787678767', chendas, 0.42, -0.2]], { on: [8, 12] }).drums([['9...............', chilanka, 0.3, -0.5]], { on: [4, 12] });
  s.bass(bassGuitar, c, 'R-.R5-85', { g: 0.9, low: 33, wet: 0.03 });
  s.comp(harmonium, c, '6.76.76.', { g: 0.5, mid: 64, len: 0.4, pan: -0.35 }).comp(ukulele, c, '7.57.575', { g: 0.62, mid: 69, n: 4, strum: 0.012, pan: 0.4 });
  s.pad(half(strings(0.12, 0.3)), c, { g: 0.5, mid: 69, on: [4, 12] });
  s.line(flute({ glide: 0.06 }), lead, { g: 1, wet: 0.28 }).line(violin({ glide: 0.09 }), lead, { g: 0.6, oct: -1, on: [4, 8], pan: -0.3 }).line(nadaswaram(), lead, { g: 0.62, oct: -1, on: [8, 12], pan: 0.25, wet: 0.3 });
});

song('melam', 'Chenda melam', 'ചെണ്ടമേളം', 'kerala', 120, 16, { seed: 12, room: { t60: 1.5, size: 1.2, low: 110, damp: 4200 }, glue: 1.9 }, (s) => {
  const at = (...on: number[]) => ({ on });
  // Four rounds. Each one fills the gaps the last one left, so the music seems to run faster while the beat stays the same.
  s.drums([['9...7...9..77... | 9...7...9.7.7... | 9...7...9..77.7. | 9...7.7.9.777777', chendas, 0.85], ['9.......9.....5.', basses, 1], ['9.......9.......', cymbals, 0.5], ['....8.......8...', choked, 0.5], ['..34..43..34..43 | ..34..43..344444', chendas, 0.5, 0.3]], at(0, 4));
  s.drums([['9..69..69..69.69 | 9..69..69.669.66 | 9..69..69..69.69 | 9.669.669.999999', chendas, 0.85], ['9...7...9...7...', basses, 1], ['9...8...9...8...', cymbals, 0.45], ['..6...6...6...6.', choked, 0.45]], at(4, 8));
  s.drums([['9669669696696696 | 9669669696669666 | 9669669696696696 | 966696669666aaaa', chendas, 0.85], ['9..8..8.9..8..8.', basses, 1], ['9.7.8.7.9.7.8.7.', cymbals, 0.4]], at(8, 12));
  s.drums([['96a696a696a696a6 | 9a6a9a6a9a6a9aaa | 96a696a696a69aaa | 9..9..9.999.9...', chendas, 0.9], ['9.8.9.8.9.8.9.8. | 9.8.9.8.9.8.9.8. | 9.8.9.8.9.8.9.8. | 9..9..9.9.9.9...', basses, 1], ['9.8.9.8.9.8.9.8. | 9.8.9.8.9.8.9.8. | 9.8.9.8.9.8.9.8. | 9..9..9.9.9.9...', cymbals, 0.45]], at(12, 16));
  s.drums([['................ | ..........6...66 | ................ | ..............aa', thimila, 0.7, -0.5], ['....6.......6..6 | ....6.......6.66', maddalam, 0.7, 0.5]], at(0, 16));
  const call = tune(57, MAJOR, 0.5, `. . . . . . . . | . . . . . . . . | . . . . 1 - 5 - | ~5 - - - - - . . | . . . . . . . . | . . . . . . . . | . . . . 5 - 1' - | ~1' - - - - - . .
    | 1' - - - 5 - - - | 1' - - - - - . . | 5 - - - 1' - - - | 3' - - - - - . . | 1' - - - 3' - - - | 5' - - - - - 3' - | 1' - - - 3' - - - | 5' . 5' . 1' - - .`);
  for (const [pan, d] of [[-0.5, 0], [0.45, 0.13]] as const) s.line(horn({ scoop: 2 + 3 * d, rel: 0.2 }, 1.1), call.map((n) => ({ ...n, m: n.m + d })), { g: 0.62, pan, wet: 0.35 });
  s.line(nadaswaram(), tune(81, MAJOR, 0.5, `5 - 6 5 3 - 5 - | 6 - 5 3 2 - 3 - | 5 - 6 5 3 - 5 - | 1' - 6 5 6 - 5 - | 5 - 6 1' 6 - 5 - | 6 - 5 3 5 - 6 - | 1' - 6 5 6 - 5 3 | 5 . 5 . 5 - - .`, 32), { g: 0.5, oct: -1, wet: 0.3 });
});

song('thiruvathira', 'Thiruvathira dance', 'തിരുവാതിര', 'kerala', 84, 24, { beats: 2, seed: 13, room: { t60: 1.8, damp: 4600 }, delay: [1, 0.25], glue: 1 }, (s) => {
  const c = s.chords('E | E | A | E | E | D | A | E | E | E | A | E | E | D | A | E | A | A | E | E | D | A | Bm7 | E');
  const lead = tune(76, MIXO, 1 / 3, `5 - 3 5 - 6 | 5 - 4 3 - 2 | 4 - 3 4 - 5 | ~3 - - - - 1 | 3 4 5 5 - 6 | 7 - 6 4 - 5 | 6 - 5 4 3 4 | ~5 - - - . .
    | 5 - 3 5 - 6 | 5 - 4 3 - 2 | 4 - 3 4 - 5 | ~3 - - - - 1 | 3 4 5 1' - 7 | 4 - 5 7 - 6 | 6 5 4 4 3 2 | 1 - - - - .
    | 1' - 1' 1' - 2' | 1' - 7 6 - 5 | 1' - 7 5 - 6 | ~5 - - - . . | 4 5 4 7 - 6 | 6 - 5 4 - 3 | 2 3 4 5 - 4 | ~3 - - 1 - .`);
  s.arp(harp, c, '012321', { g: 0.62, step: 1 / 3, mid: 64, ring: 1.6, pan: -0.3, wet: 0.25 }).bass(upright, c, 'R--5-- | R--5-8', { step: 1 / 3, g: 0.7, low: 33, wet: 0.05 });
  s.line(flute({ glide: 0.09, att: 0.08 }), lead, { g: 1.05, wet: 0.35, echo: 0.12, on: [0, 8, 16, 24] }).line(veena({ t60: 2.6, buzz: 0.6 }), lead, { g: 0.85, oct: -1, on: [8, 16], pan: 0.2, wet: 0.2 }).line(violin({ att: 0.1 }), lead, { g: 0.5, oct: -1, on: [16, 24], pan: -0.4, wet: 0.35 });
  s.pad(half(softPad), c, { g: 0.42, mid: 64, on: [8, 24] });
  s.drums([['9.....', kaimani, 0.34, 0.3, 0.3], ['...5.. | ...5.5', (sr, v, k) => kaimani(sr, v, k, 3100, 0.5), 0.4, 0.35, 0.2], ['9..... | 9....5', (sr, v, k) => maddalam(sr, v, k, 124), 0.8, -0.1], ['..5..7 | ..5.57', (sr, v, k) => hand(sr, 262, v, k), 0.6, 0.25]], { step: 1 / 3 });
  s.drums([['...8.. | ...8.. | ...8.. | 8..8..', hands, 0.6, 0, 0.35], ['...... | ...... | ...... | 7.....', chilanka, 0.32, -0.4, 0.25]], { step: 1 / 3, on: [8, 24] });
});

/** An oar pulled through water. */
const oar = (sr: number, v: number, take: number): Stereo => each(wide(sr, 0.42, 70 + take), (x) => env(bp(x, sr, glide(700 + 200 * v, 2600, 0.36), 0.7), sr, 0, [0.09, 1, 1], [0.32, 0, -2]));
song('vallam', 'Boat race song', 'വഞ്ചിപ്പാട്ട്', 'kerala', 108, 16, { seed: 14, room: { t60: 1.3, size: 1.2, damp: 4000 } }, (s) => {
  const c = s.chords('Am | G:2 Am:2 | Am | G:2 Am:2 | Am | Am:2 G:2 | Am | Am | Am | G | C | G:2 Am:2 | Am | Am:2 G:2 | C:2 G:2 | Am');
  const no = '. . . . . . . .', call = tune(57, MINOR, 0.5, `1 1 3 4 5 - 4 3 | 4 - 3 1 ~3 - 1 - | ${no} | ${no} | 5 5 7 1' ~7 - 5 4 | 5 - 4 3 ~4 - - . | ${no} | ${no} | 1' - 7 5 . . . . | 7 - 5 4 . . . . | 5 - 4 3 . . . . | ${no}
    | ${no} | ${no} | ${no} | ${no}`), all = tune(57, MINOR, 0.5, `${no} | ${no} | 1 1 3 4 5 - 4 3 | 4 3 1 7, 1 - 1 . | ${no} | ${no} | 5 5 7 1' ~7 - 5 4 | 3 4 3 1 1 - 1 . | . . . . 1' - 7 5 | . . . . 7 - 5 4 | . . . . 5 - 4 3 | 4 . 3 . 1 . 1 .
    | 1 1 3 4 5 5 7 5 | 1' - 7 5 4 - 3 4 | 5 5 4 3 4 4 3 1 | 3 - 1 7, 1 - 1 .`);
  s.line(voice({ scoop: 1.6 }, 0.95), call, { g: 1.2, wet: 0.22 }).line(crew(5), all, { g: 0.8, wet: 0.25 }).line(crew(3, {}, 0.9), all, { g: 0.42, oct: -1, wet: 0.2 });
  s.line(nadaswaram(), all, { g: 0.5, oct: 1, on: [12, 16], wet: 0.3, pan: 0.2 });
  s.pad(half(strings(0.1, 0.25, 0.7)), c, { g: 0.5, mid: 57, n: 2 }).bass(bassGuitar, c, 'R--rR-5-', { g: 0.75, low: 33, wet: 0.03 });
  s.drums([['9.......9.......', stomp, 1.2], ['..5.....8.5.....', oar, 0.4, 0, 0.15], ['8..6..8...8.6...', duff, 0.8, -0.2], ['....7.......7.77', (sr, v, k) => duff(sr, v, k, true), 0.6, 0.3], ['6.5.8.5.6.5.8.56', chiratta, 0.4, 0.5]]);
  s.drums([['....8.......8...', hands, 0.6, 0, 0.3]], { on: [2, 4, 6, 16] }).drums([['7.6.7.6.7.6.7676', chendas, 0.5]], { on: [8, 16] });
  s.drums([['................ | ................ | ................ | ............9...', hey, 0.62, 0, 0.3]], { on: [8, 16] });
});

song('nadan', 'Village folk groove', 'നാടൻ താളം', 'kerala', 112, 12, { seed: 15, room: { t60: 0.9, size: 0.8 } }, (s) => {
  const c = s.chords('Gm | Gm | F | Gm | Gm | Bb | F | Gm | Cm | Gm | F | Gm');
  const lead = tune(67, MINOR, 1 / 3, `5 - 5 5 - 4 3 - 4 5 - - | 7 - 5 4 - 3 4 - 3 1 - - | 2 - 2 4 - 4 4 - 3 2 - - | 3 - 2 1 - 7, 1 - - - - .
    | 1' - 1' 7 - 5 7 - 1' 7 - 5 | 5 - 7 5 - 4 3 - 4 5 - - | 4 - 5 4 - 3 2 - 3 4 - - | 3 - 2 1 - 7, 1 - - - . .
    | 4 - 4 4 5 6 5 - 4 4 - - | 5 - 5 5 - 7 5 - 4 3 - - | 4 - 4 2 - 4 2 - 1 7, - - | 1 - 3 1 - 3 4 - 4 5 - -`);
  const t = 1 / 3, trill = (sr: number, v: number, k: number): Buf => chiratta(sr, v, k, 1230);
  s.drums([['9.67.59.67.7', chiratta, 0.6, 0.35], ['...6.....66.', trill, 0.5, -0.45], ['9....68..... | 9....68..6..', (sr, v, k) => chendaLow(sr, v, k, 96), 1], ['...8..5..8.. | ...8..5..866', (sr, v, k) => thimila(sr, v, k), 0.7, -0.2], ['...7.....7..', hands, 0.5, 0, 0.2]], { step: t });
  s.drums([['............ | .........9.7', (sr, v, k) => udukku(sr, v, k, k % 2 === 0), 0.75, 0.45], ['5.45.45.45.4', shaker, 0.36, -0.6]], { step: t }).drums([['9.6.6.9.6.6.', chilanka, 0.26, 0.6]], { step: t, on: [4, 12] });
  s.bass(upright, c, 'R----RR--5-- | R----R5--8-5', { step: t, g: 0.68, low: 31, wet: 0.03 });
  s.comp(oud, c, '8..6.58..6.5', { step: t, g: 0.75, mid: 62, n: 2, len: 0.3, pan: -0.35 }).comp(harmonium, c, '7-----------', { step: t, g: 0.42, mid: 62, on: [4, 12], pan: 0.3 });
  s.line(flute({ glide: 0.05, scoop: 0.9 }, 1.2), lead, { g: 1.1, oct: 1, wet: 0.22, on: [0, 8, 10, 12] }).line(violin({ glide: 0.05 }), lead, { g: 0.65, on: [8, 12], pan: -0.25, wet: 0.2 }).line(crew(4), lead, { g: 0.7, on: [8, 10], wet: 0.25 });
});

song('temple', 'Temple at dawn', 'അമ്പലപ്പുലരി', 'kerala', 60, 8, { seed: 16, room: { t60: 3, size: 1.3, damp: 4200, low: 120, pre: 0.03 }, delay: [1.5, 0.3], glue: 1 }, (s) => {
  // Malayamarutham, a scale for the hour before sunrise: S R1 G3 P D2 N2.
  const scale = [0, 1, 4, 7, 9, 10];
  s.play(tanpura, tune(38, [0, 7, 12], 1, '2 3 3 1'.repeat(8).replace(/(\d)(?=\d)/g, '$1 ')), { g: 0.6, ring: 4, takes: 1, late: 0.01, wet: 0.2, lp: 1900 }).play(half(softPad), tune(50, [0, 7, 12], 16, '1 1').concat(tune(50, [0, 7, 12], 16, '2 2')), { g: 0.4, late: 0, takes: 1 });
  s.line(flute({ glide: 0.16, att: 0.12, rel: 0.25, scoop: 1, vib: [4.8, 0.25, 0.35] }), tune(74, scale, 0.5, `4 - - ~5 4 - 3 - | 4* - - - - . 3 4 | 5 - ~6 5 4 - 3 ~4 | 3 - ~2 1 - - - . | 1 3 4 5 1'* - - - | 6 ~1' 6 5 4* - - - | 5 - 4 3 ~2 - 3 - | 1* - - - - - . .`), { g: 1, wet: 0.5, echo: 0.2 });
  s.drums([['9............... | ................ | ................ | ................', (sr, v, k) => bell(sr, 294, 7, k), 1.5, -0.15, 0.4], ['................ | ................ | 7............... | ................', (sr, v, k) => bell(sr, 440, 5, k, 0.7), 1.1, 0.3, 0.4]]);
  s.drums([['8.......5.......', (sr, v, k) => kaimani(sr, v, k, 2350, 2), 0.36, 0.45, 0.35], ['..........4...4.', (sr, v, k) => kaimani(sr, v, k, 3300, 0.4), 0.34, 0.5, 0.3], ['................ | ............4567', chilanka, 0.2, -0.55, 0.3]]);
  // The edakka answers each phrase softly from the side.
  s.play((sr, f, _d, v, k) => edakka(sr, f, v, k), tune(50, scale, 0.25, `. . . . . . . . . . . . . . . . | . . . . . . . . . . 4 . 4 5 4 . | . . . . . . . . . . . . . . . . | . . . . . . 1 . 3 . 4 4 5 . 4 3 | . . . . . . . . . . . . . . . . | . . . . . . . . 4 . 4 5 6 5 4 . | . . . . . . . . . . . . . . . . | . . . . 1 . 1 3 4 . 4 5 4 3 1 .`), { g: 0.75, ring: 0.6, pan: 0.35, wet: 0.4 });
  s.line(horn({ att: 0.6, rel: 0.5, scoop: 2, vib: [4, 0.05, 1] }, 0.35), tune(62, scale, 1, `. . . . | . . . . | . . . . | . . . . | . . 1 - | - - - . | . . . . | . . . .`), { g: 0.45, pan: -0.5, wet: 0.7 });
});

song('mappila', 'Mappila rhythm', 'മാപ്പിളത്താളം', 'kerala', 104, 12, { swing: 0.12, unit: 0.25, seed: 17, room: { t60: 1.1, size: 0.9 }, delay: [0.75, 0.25] }, (s) => {
  const c = s.chords('D | D | Eb | D | Gm | D | Cm | D | Gm | Cm | Eb | D');
  const lead = tune(62, HIJAZ, 0.5, `1 [1 2] 3 3 [4 3] 2 1 - | 3 4 5 [5 6] 5 - [4 3] 4 | 4 [5 4] 6 5 4 [3 4] 2 - | [3 4] [3 2] 1 - 1 - . . | 4 4 [5 6] 5 4 - [5 6] 7 | 6 [5 4] 5 - 3 - 5 - | 4 [5 4] 2 4 [4 5] 4 7, - | 1 - [3 2] 1 1 - . .
    | 1' - [1' 7] 6 1' - 7 6 | 7 - [6 5] 4 7 - 6 5 | 6 - [5 4] 2 6 - 5 4 | 5 [6 5] 3 4 [4 3] 2 1 -`);
  const ring = many(5, 0.014, (sr, v, k, i) => duff(sr, v, k * 3 + i)), slaps = many(5, 0.012, (sr, v, k, i) => duff(sr, v, k * 3 + i, true));
  s.drums([['9.......8.....6. | 9.......8..6....', ring, 1.05], ['..8...8.....8... | ..8...8.....8.66', slaps, 0.75], ['....7.......7...', hands, 0.6, 0, 0.25], ['5.6.5.6.5.6.5.66', shaker, 0.32, 0.55]]);
  s.drums([['7.......7.......', kaimani, 0.34, -0.5, 0.2]], { on: [4, 12] });
  s.play(oud, lead, { g: 1, pan: -0.12, wet: 0.16, on: [0, 8] }).play(oud, lead, { g: 0.55, oct: -1, pan: 0.3, on: [4, 12] }).line(flute({ glide: 0.05, scoop: 0.8 }, 1.4), lead, { g: 0.85, oct: 1, on: [4, 8], wet: 0.3, echo: 0.12 });
  s.line(crew(5), lead, { g: 0.85, on: [8, 12], wet: 0.25 }).line(violin({ glide: 0.08 }), lead, { g: 0.55, on: [8, 12], pan: 0.35, wet: 0.25 });
  s.bass(upright, c, 'R-.5R-5-', { g: 0.8, low: 33, wet: 0.03 }).comp(harmonium, c, '7---6-5-', { g: 0.55, mid: 62, on: [4, 12], pan: 0.35 });
});

song('veena', 'Veena at rest', 'വീണാനാദം', 'kerala', 72, 8, { seed: 18, room: { t60: 2.2, damp: 4200, low: 130 }, glue: 1 }, (s) => {
  // Kalyani: a major scale with a raised fourth, played with pulled notes.
  const lead = tune(64, LYDIAN, 0.5, `5 - ~4 3 2 - 3* - | 4 5 ~6 - 5* - - - | 6 ~7 6 5 ~4 3 4* - | 3 ~2 1 - - - . . | 7, ~1 2 3 4* - 3 2 | 3 4 6 7 ~1' - - - | 2' ~1' 7 6 5* - 4 3 | [2 3] 4 ~3 2 1 - - .`);
  s.play(tanpura, tune(40, [0, 7, 12], 1, Array(8).fill('2 3 3 1').join(' ')), { g: 0.5, ring: 3.3, takes: 1, late: 0.01, wet: 0.15, lp: 1900 });
  s.line(veena({ t60: 4 }), lead, { g: 1.15, wet: 0.24 }).line(veena({ t60: 5, buzz: 0.4 }), tune(52, LYDIAN, 0.5, `1 - - - 5 - - - | 1 - - - 5 - 1' - | 4 - - - 1' - - - | 1 - 5 - 1' - - . | 5, - - - 2 - - - | 1 - - - 5 - 1' - | 2 - - - 5 - - - | 5, - - - 1 - 5 .`), { g: 0.6, wet: 0.2, pan: -0.2 });
  s.drums([['9.....5.7...5... | 9.....5.7.5.5.56', (sr, v, k) => maddalam(sr, v, k, 124), 0.75, -0.15, 0.15], ['....6..5....6.55 | ....6.55....6.5.', (sr, v, k) => hand(sr, 330, v, k), 0.55, 0.25, 0.15], ['7...............', (sr, v, k) => kaimani(sr, v, k, 2350, 2), 0.34, 0.5, 0.3]], { on: [2, 8] });
  s.line(flute({ glide: 0.14, att: 0.14, rel: 0.3 }, 0.8), tune(76, LYDIAN, 1, `. . . . | . . . . | . . . . | . . . . | . . 5 - | 6 - 5 - | 2' - 5 - | ~3 - - .`), { g: 0.5, wet: 0.6, pan: 0.3 }).pad(half(softPad), s.chords('E5:32'), { g: 0.36, mid: 59 });
});

song('kettu', 'Wedding procession', 'കല്യാണമേളം', 'kerala', 100, 12, { swing: 0.06, unit: 0.25, seed: 19, room: { t60: 1.2, size: 1.1, damp: 4600 }, glue: 1.5 }, (s) => {
  // Hamsadhwani, the scale for happy beginnings: S R2 G3 P N3.
  const scale = [0, 2, 4, 7, 11];
  const lead = tune(63, scale, 0.5, `4 - 3 [4 5] 1' - 5 [4 5] | 1' [2' 1'] 5 4 3* - - - | 3 [2 3] 4 5 [1' 5] 4 3 [2 3] | ~2 - [3 2] 1 1 - - . | 1 2 3 4 5 [4 5] 1' - | [2' 3'] 2' 1' 5 4* - - - | [4 5] 1' [5 4] 3 [4 3] 2 [3 2] 1 | 5, - [1 2] 3 ~2 - - .
    | 1'* - - - - - 2' 1' | 5 - 4 - 5* - - - | [1 2] [3 4] [5 4] [3 2] [3 4] [5 1'] [2' 1'] [5 4] | 3 - [2 3] 2 1 - - .`);
  s.line(nadaswaram({ glide: 0.06 }), lead, { g: 0.95, wet: 0.25, pan: -0.12 }).line(nadaswaram({ glide: 0.08, scoop: 1.2 }), lead.map((n) => ({ ...n, m: n.m + 0.08 })), { g: 0.5, wet: 0.3, pan: 0.35, on: [4, 8, 10, 12] });
  // The ottu holds one note under the tune all the way through.
  s.line(nadaswaram({ vib: [3, 0.04, 1], att: 0.02, rel: 0.02 }), [0, 1, 2, 3].map((k) => ({ t: k * 12, d: 12, m: 51, v: 0.7 })), { g: 0.26, wet: 0.15, lp: 2000 });
  s.drums([['9..79.7.79.79.77 | 9..79.7.79.7b.77 | 9..79.7.79.79.77 | 9.779.7799aa9.b.', (sr, v, k) => thavil(sr, v, k), 0.95, 0.2], ['9.....8.9..8.... | 9.....8.9..8..8.', (sr, v, k) => thavil(sr, v, k, true), 1.1, -0.1], ['9.......9.......', cymbals, 0.36], ['....8.......8...', choked, 0.45]], { on: [0, 8] });
  s.drums([['9aa79aa79a7a9aaa | 9.aa9.aa9a9a9aaa | 97a797a797a7aaaa | 9..9..9.9aaa9...', (sr, v, k) => thavil(sr, v, k), 0.95, 0.2], ['9..8..8.9..8..8. | 9..8..8.9.8.8.8. | 9..8..8.9..8..8. | 9..9..9.9...9...', (sr, v, k) => thavil(sr, v, k, true), 1.15, -0.1], ['9...8...9...8...', cymbals, 0.4], ['..7...7...7...7.', choked, 0.42]], { on: [8, 12] });
  s.play(half(strings(0.2, 0.4)), s.chords('Eb | Bb | Eb | Bb:2 Eb:2 | Eb | Bb | Eb | Bb | Eb | Bb | Eb | Bb:2 Eb:2').flatMap((k) => [0, 7].map((q) => ({ t: k.t, d: k.d, m: 51 + ((k.root + 9) % 12) + q, v: 0.7 }))), { g: 0.34, late: 0, takes: 1, dyn: ramp(0.8, 1.2, 0, 11) });
});

song('theyyam', 'Theyyam fire', 'തെയ്യം', 'kerala', 132, 16, { seed: 21, room: { t60: 1.3, size: 1.2, damp: 4400 }, glue: 1.4 }, (s) => {
  // A ritual that grows fiercer: one drum speaks, the others answer, and the reed cries over them.
  const pent = [0, 3, 5, 7, 10], cry = tune(74, pent, 0.5, `1 - - . 1 2 3 - | 4 - 3 2 1 - - . | 4 - 5 - 1'* - - - | 5 4 3 - 4 - - . | 1' - - . 5 1' 2' - | 1' - 5 4 5 - - . | 4 5 4 3 2 - 3 - | 1 - 5, - 1 - - . | `.repeat(2));
  const flame = many(3, 0.012, (sr, v, seed) => chenda(sr, v, seed, 392));
  s.line(nadaswaram({ glide: 0.1, scoop: 1.2, vib: [6.2, 0.34, 0.12] }), cry, { g: 1.2, wet: 0.25, on: [0, 4, 6, 8, 10, 16] }).line(nadaswaram({ glide: 0.1, scoop: 1.2 }), cry, { g: 0.62, oct: -1, wet: 0.25, on: [8, 16], pan: -0.35 });
  s.drums([['9..79.7.9..79.77 | 9..79.7.9.779.77', flame, 0.82, 0.1, 0.1], ['9.....8.9.......', basses, 0.95, 0, 0.1], ['9.......9.......', cymbals, 0.42], ['....8.......8...', choked, 0.45]], { on: [0, 8] });
  s.drums([['9779977997799779 | 97799779977aa7a7', flame, 0.76, 0.1, 0.1], ['9..8..9.9..8..9.', basses, 0.92, 0, 0.1], ['9...8...9...8...', cymbals, 0.42], ['..7...7...7...7.', choked, 0.42]], { on: [8, 15] });
  s.drums([['9...9...9.9.999.', flame, 0.95, 0.1, 0.15], ['9...9...9.9.9...', basses, 1, 0, 0.12], ['9...9...9.9.9...', cymbals, 0.45]], { on: [15, 16] }).drums([['....7..7....7.77', (sr, v, k) => thimila(sr, v, k), 0.6, -0.5], ['6.7.6.7.6.7.6.77', (sr, v, k) => chilanka(sr, v, k, 0.16), 0.3, 0.5]]);
  s.play(tanpura, tune(50, [0, 7], 1, Array(16).fill('1 2 1 2').join(' | ')), { g: 0.36, ring: 1.2, takes: 1, lp: 2000 });
});
