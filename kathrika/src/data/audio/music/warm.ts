/** Quiet and tender tracks: romance, sorrow, lo-fi, prayer and stillness. */
import { fmBell, glock, hand, hat, kaimani, kalimba, kick, musicBox, rim, shaker, snare, tabla, tambourine, vibes } from '../drums';
import { choir, crew, ePiano, feltPiano, flute, harmonium, harp, nylon, organ, oud, piano, softPad, strings, tanpura, upright, violin } from '../tuned';
import { VOWEL } from '../sfx/kit';
import { dust, rainBed, swell } from './fx';
import { album, half, MAJOR, MINOR, ramp, tune } from './seq';

const { list, song } = album();
export const WARM_SONGS = list;

const keys = half(piano);
const soft = { f: 52, up: 2, t60: 0.34, click: 0.2, k: 1.2 };
const softKick = (sr: number, v: number, k: number) => kick(sr, v, k, soft), brush = (sr: number, v: number, k: number) => snare(sr, v, k, { body: 0.5, wires: 0.9, t: 0.16, tone: 3600 });

song('romance', 'First love', 'പ്രണയനിമിഷം', 'romantic', 76, 12, { seed: 31, room: { t60: 2.2, damp: 4600, low: 160 }, glue: 1 }, (s) => {
  const c = s.chords('G | D/F# | Em7 | Cadd9 | G | D/F# | Em7:2 Bm7:2 | Cmaj7:2 D7sus4:2 | Am7 | D7 | Bm7:2 Em7:2 | Cmaj7:2 D7:2');
  const lead = tune(67, MAJOR, 0.5, `5 - - 3 2 - 3 - | 2 - - 1 7, - 1 2 | 3 - - 5 1' - 7 - | 5 - - - - - 4 3 | 5 - - 3 2 - 3 5 | 6 - 5 - 2 - - 3 | 3 - 2 1 2 - 3 4 | 3 - - 2 1 - 2 -
    | 4 - 3 4 6 - 5 - | 4 - 3 2 5 - - - | 5 - 4 3 1' - 7 6 | 5 - 6 5 4 - 2 -`);
  s.play(keys, lead, { g: 1, wet: 0.25, pan: 0.1 }).arp(keys, c, '01234321', { g: 0.42, mid: 57, wet: 0.2, pan: -0.15, ring: 1.4 }).bass(keys, c, 'R-------', { g: 0.5, low: 31, wet: 0.15 });
  s.pad(half(strings(0.4, 0.7, 0.8)), c, { g: 0.42, mid: 64, wet: 0.4, on: [4, 12], dyn: ramp(0.7, 1.15, 4, 11) });
  s.line(violin({ att: 0.12, glide: 0.1 }, 0.55), tune(55, MAJOR, 0.5, `. . . . . . . . | . . . . . . . . | . . . . . . . . | . . . . . . . . | 5, - - - 1 - 2 - | 7, - - - 2 - - - | 1 - - - 7, - 2 - | 6, - - - 1 - 2 - | 4 - - - 3 - 1 - | 2 - - - 4 - - - | 2 - - - 1 - 7, - | 6, - - - 7, - 2 -`), { g: 0.62, wet: 0.35, pan: -0.35 });
  s.line(violin({ att: 0.1 }), lead, { g: 0.55, oct: 1, on: [8, 12], wet: 0.45, pan: 0.3 });
  s.put(swell(s.sr, 1.6), 3.5, { g: 0.12, wet: 0.3 }).put(swell(s.sr, 1.6, 4), 7.5, { g: 0.15, wet: 0.3 });
});

song('waltz', 'Romantic waltz', 'പ്രണയനൃത്തം', 'romantic', 90, 16, { beats: 3, seed: 32, room: { t60: 1.7, damp: 5000 }, glue: 1 }, (s) => {
  const c = s.chords('F | F/A | Bb | C7 | Am7 | Dm | Gm7 | C7 | F | F7/A | Bb | Bbm6 | F/C | D7 | Gm7:2 C7:1 | F');
  const lead = tune(65, MAJOR, 0.5, `5 - - - 6 5 | 3 - - - 4 3 | 1 - 4 - 6 - | ~5 - - - - - | 7 - - - 1' 7 | 6 - - - 5 4 | 4 - 3 - 2 - | 5 - 2 3 4 - | 5 - - - 6 5 | 1' - - - 2' 1' | 6 - - - 1' 6 | 1' - - - ~b6 - | 5 - - - 4 3 | 3 - 5 - 6 - | 4 - 3 - 2 7, | 1 - - - - .`);
  s.line(violin({ glide: 0.08 }), lead, { g: 1, wet: 0.3, pan: 0.1, on: [0, 8] }).line(violin({ glide: 0.08 }), lead, { g: 0.95, oct: 1, wet: 0.35, pan: 0.15, on: [8, 16] }).play(harmonium, lead, { g: 0.62, on: [8, 16], pan: -0.35, wet: 0.2 });
  s.bass(upright, c, 'R--', { step: 1, g: 0.85, low: 33, len: 0.9, wet: 0.05 }).comp(nylon, c, '.65', { step: 1, g: 0.62, mid: 62, n: 4, strum: 0.014, len: 0.6, pan: -0.25 });
  s.arp(half(harp), c, '012345', { g: 0.42, mid: 69, ring: 1.3, pan: 0.4, on: [8, 16], wet: 0.3 }).pad(half(strings(0.3, 0.5)), c, { g: 0.36, mid: 65, on: [4, 16], wet: 0.35 });
  s.drums([['5...6...5.4.', shaker, 0.26, 0.3], ['9...........', softKick, 0.6]]);
  s.play(glock, tune(77, MAJOR, 0.5, `. . . . . . | . . . . . . | . . . . . . | . . 2 5 7 . | . . . . . . | . . . . . . | . . . . . . | . . 2 4 7 . | . . . . . . | . . . . . . | . . . . . . | . . b6 1' b6 . | . . . . . . | . . . . . . | . . . . . . | . . 1 3 5 .`), { g: 0.4, ring: 1.8, wet: 0.4, pan: 0.35 });
});

song('sad', 'Aching piano', 'നൊമ്പരം', 'sad', 68, 8, { seed: 33, room: { t60: 2.8, damp: 3800, low: 150 }, glue: 1 }, (s) => {
  const c = s.chords('Dm | Bbmaj7 | F/A | C | Dm | Gm7 | Bb:2 A7:2 | Dm');
  const lead = tune(62, MINOR, 0.5, `5 - 4 3 2 - 3 - | 3 - 2 1 5 - - - | 5 - 4 3 7 - 6 5 | 4 - - 2 - - . . | 5 - 4 3 1' - 7 5 | 6 - 5 4 3 - - 1 | 1 - 2 3 2 - #7, - | 1 - - - - - . .`);
  s.play(half(feltPiano), lead, { g: 1, wet: 0.35 }).arp(half(feltPiano), c, '01234321', { g: 0.4, mid: 53, ring: 1.8, wet: 0.3, pan: -0.2 }).bass(half(feltPiano), c, 'R-------', { g: 0.6, low: 29, wet: 0.2 });
  s.line(violin({ att: 0.14, glide: 0.12, vib: [5, 0.26, 0.3] }, 0.55), tune(50, MINOR, 0.5, `. . . . . . . . | . . . . . . . . | . . . . . . . . | . . . . . . 7, - | 1 - - - 5 - - - | 4 - - - 1 - - 2 | ~3 - - - 2 - #7, - | 1 - - - - - . .`), { g: 0.8, wet: 0.45, pan: 0.25 });
  s.pad(half(strings(0.6, 0.9, 0.6)), c, { g: 0.34, mid: 62, on: [4, 8], wet: 0.5 });
});

song('memory', 'Old letters', 'ഓർമ്മകൾ', 'sad', 84, 12, { beats: 3, seed: 34, room: { t60: 2.4, damp: 4400 }, delay: [1.5, 0.3], glue: 1 }, (s) => {
  // A music box that someone finds in a drawer, joined by a violin that remembers the tune.
  const c = s.chords('Em | C | G/B | D | Em | C | Am7 | B7 | C | G/B | Am7 | B7');
  const lead = tune(76, MINOR, 0.5, `5 - 3 4 5 - | 6 - 5 - 3 - | 5 - 3 - 7, - | 2 - - - . . | 5 - 3 4 5 - | 1' - 6 - 5 - | 4 - 3 4 1 - | 2 - #7, - . . | 3 - 5 - 1' - | 7 - 5 - 3 - | 4 - 3 - 1 - | #7, - 2 - . .`);
  s.play(musicBox, lead, { g: 0.95, ring: 2, wet: 0.3, echo: 0.18 }).arp(half(harp), c, '024135', { g: 0.5, mid: 62, ring: 1.8, wet: 0.3, pan: -0.3 }).bass(half(harp), c, 'R-----', { g: 0.55, low: 40, wet: 0.2 });
  s.line(violin({ att: 0.12, glide: 0.1 }), lead, { g: 0.95, oct: -1, on: [4, 12], wet: 0.4, pan: 0.2 }).pad(half(strings(0.5, 0.8, 0.7)), c, { g: 0.42, mid: 60, on: [4, 12], wet: 0.45, dyn: ramp(0.6, 1.2, 4, 11) });
});

song('lofi', 'Lo-fi study beat', 'ലോ-ഫൈ ബീറ്റ്', 'lofi', 80, 12, { swing: 0.28, unit: 0.25, seed: 35, room: { t60: 1.1, size: 0.8, damp: 3600 }, delay: [0.75, 0.35, 2200] }, (s) => {
  const c = s.chords('Fmaj9 | Em7 | Dm9 | Cmaj7 | Fmaj9 | Em7 | Dm9 | Cmaj7 | Fmaj9 | Fm6 | Em7 | A7b9'), old = { lp: 4200 };
  const lead = tune(72, MAJOR, 0.5, `. . 5 6 1' - . 6 | 5 - . 3 2 3 - . | . . 3 4 6 - . 4 | 3 - . 2 7, - - . | . . 5 6 1' - 2' 3' | 2' - . 7 5 - . . | 6 - 5 4 6 - . 1' | 5 - - 3 - - . . | 1' - . 6 5 - 6 . | b6 - . 5 4 - . . | 3 - 5 7 - . 5 . | 5 - . 3 b7, - . .`);
  s.pump('9.......6.9.....', 0.35, 0.16).comp(ePiano, c, '8--6--5-', { g: 0.72, mid: 62, n: 4, wet: 0.18, duck: 0.8, lp: 3000 }).bass(upright, c, 'R--r.R-n | R--5.R-w', { g: 0.85, low: 31, duck: 0.6, wet: 0.02 });
  s.play(vibes, lead, { g: 1.05, ring: 1.6, wet: 0.2, echo: 0.25, pan: 0.2, lp: 5200, on: [0, 4, 8, 12] }).play(nylon, lead, { g: 1, oct: -1, wet: 0.15, echo: 0.15, pan: -0.2, on: [4, 8] });
  s.drums([['9.......6.9.....', softKick, 1], ['....8.......8..3 | ....8.......8.3.', brush, 0.72, 0.05, 0.12], ['6.5.6.5.6.5.655.', hat, 0.24, 0.3], ['...4...........4', rim, 0.34, -0.35, 0.2]], old);
  s.bed((sr, sec) => dust(sr, sec), { g: 0.2 });
});

song('rain', 'In the rain', 'മഴയത്ത്', 'lofi', 72, 8, { swing: 0.2, unit: 0.25, seed: 36, room: { t60: 2, damp: 3600 }, delay: [1.5, 0.42, 2400] }, (s) => {
  const c = s.chords('Cm9 | Abmaj7 | Ebmaj7/G | Bb9sus4 | Cm9 | Fm9 | Abmaj7:2 Bb9sus4:2 | G7b9');
  const lead = tune(72, MINOR, 0.5, `. . 5 - . 3 2 - | . . 5 - 3 - 1 . | . . 7 - . 5 3 - | . . 4 - - 3 1 . | . . 5 7 1' - 7 5 | . 4 5 - 3 - 1 - | 3 - . 1 4 - . 3 | 2 - #7, - 5, - . .`);
  s.comp(half(feltPiano), c, '8---..5-', { g: 0.8, mid: 58, n: 4, strum: 0.018, wet: 0.3 }).bass(upright, c, 'R---..5.', { g: 0.75, low: 31, wet: 0.03 });
  s.play(kalimba, lead, { g: 0.8, ring: 1.4, wet: 0.3, echo: 0.4, pan: 0.2 }).pad(half(softPad), c, { g: 0.34, mid: 63, on: [4, 8], wet: 0.4 });
  s.drums([['9.........6.....', softKick, 0.85], ['........8.......', rim, 0.55, 0.1, 0.35], ['..5...5...5...54', hat, 0.32, -0.3]], { lp: 5000 });
  s.bed((sr, sec) => rainBed(sr, sec), { g: 0.42 });
});

song('cafe', 'Coffee time', 'കാപ്പിനേരം', 'lofi', 128, 16, { seed: 37, room: { t60: 1, size: 0.7, damp: 5000 } }, (s) => {
  // Bossa nova: thumb on the beat, chords pushing ahead of it.
  const c = s.chords('Dm9 | Dm9 | G13 | G13 | Cmaj9 | Cmaj9 | A7b9 | A7b9 | Dm9 | G13 | Em7 | A7b9 | Dm9 | G13 | C6 | C6');
  const lead = tune(72, MAJOR, 0.5, `6 - - 5 - 4 - 3 | 2 - - - . 4 6 1' | 7 - - 6 - 5 - 3 | 2 - - - . . . . | 3 - - 5 - 7 - 1' | 7 - - 5 - - . . | 5 - - 3 - b7, - 3 | #1 - - - . . 2 3
    | 4 - - 6 - 1' - 6 | 7 - - 5 - 3 - 2 | 5 - - 3 - 7, - 2 | #1 - - 3 - 5 - - | 4 - - 3 - 2 - 1 | 7, - - 2 - 6 - 5 | 3 - - - . 2 3 5 | 6 - - 5 - - . .`);
  s.comp(nylon, c, '7..7..7. | ..7..7..', { g: 0.8, mid: 62, n: 4, strum: 0.006, len: 0.9, pan: -0.25, wet: 0.12 }).bass(upright, c, 'R--55--5', { g: 0.8, low: 31, wet: 0.03 });
  s.line(flute({ att: 0.05 }, 0.9), lead, { g: 0.9, wet: 0.22, pan: 0.12, on: [0, 8] }).play(vibes, lead, { g: 0.8, ring: 1.3, wet: 0.2, pan: 0.2, on: [8, 16] });
  s.drums([['7.5.7.5.7.5.7.5.', shaker, 0.3, 0.45], ['8.....8.....8... | ....8.....8.....', rim, 0.42, -0.2, 0.12], ['8.....58......5.', softKick, 0.6]]);
  s.pad(half(softPad), c, { g: 0.26, mid: 64, on: [8, 16], wet: 0.3 });
});

song('calm', 'Peace', 'ശാന്തി', 'devotional', 64, 8, { seed: 38, room: { t60: 3.2, size: 1.3, damp: 4200, low: 140, pre: 0.03 }, delay: [1.5, 0.3], glue: 1 }, (s) => {
  const c = s.chords('G | G | C/G | G | Em7 | C | Dsus4 | D');
  s.line(violin({ att: 0.16, glide: 0.14, rel: 0.25 }), tune(67, MAJOR, 0.5, `5 - - - 3 - 5 - | 6 - 5 - - - . . | 6 - - 1' 6 - 5 - | 5 - - 3 - - . . | 3 - 5 - 1' - - 7 | 6 - - 5 4 - 3 - | 2 - - - 1 - 2 - | ~2 - - - - - . .`), { g: 0.9, wet: 0.5 });
  s.arp(half(harp), c, '0123454321234321', { g: 0.72, step: 0.25, mid: 62, ring: 2, wet: 0.35, pan: -0.25 }).bass(half(harp), c, 'R---5---', { g: 0.6, low: 36, wet: 0.25 });
  s.pad(half(choir(VOWEL.o, 0.7)), c, { g: 0.6, mid: 62, wet: 0.5 }).pad(half(organ), c, { g: 0.4, mid: 55, n: 2, wet: 0.35 }).pad(half(strings(0.6, 1, 0.8)), c, { g: 0.42, mid: 74, on: [4, 8], wet: 0.5 });
  s.play((sr, f, sec, v) => fmBell(sr, f, sec, 0.5 * (v ?? 1), 3.5), tune(79, MAJOR, 1, `1 . . . | . . 5 . | 4 . . . | . . 3 . | 6 . . . | . . 4 . | 5 . . . | 2 . 5 .`), { g: 0.4, ring: 2.6, wet: 0.5, echo: 0.2, pan: 0.35 });
});

song('bhajan', 'Evening bhajan', 'ഭജന', 'devotional', 92, 12, { swing: 0.12, unit: 0.25, seed: 39, room: { t60: 1.5, size: 1.1, damp: 4400 } }, (s) => {
  // One voice of the harmonium leads, everyone answers.
  const c = s.chords('D | D | G | A | D | D | G:2 A:2 | D | Bm | G | Em7:2 A:2 | D');
  const no = '. . . . . . . .', call = `1 2 3 3 3 - 2 3 | 5 - 3 2 1 - . . | 4 4 3 4 6 - 5 4 | 3 - 2 1 2 - . .`, back = `1 2 3 3 3 - 2 3 | 5 - 3 2 1 - . . | 4 4 6 4 3 2 1 2 | 1 - - - 1 - . .`, last = `6 6 5 6 1' - 6 5 | 6 - 5 3 4 - . . | 2 3 4 3 5 3 2 - | 1 - - - 1 - . .`;
  s.play(harmonium, tune(62, MAJOR, 0.5, `${call} | ${back} | ${last}`), { g: 1, wet: 0.15, pan: -0.1 }).comp(harmonium, c, '7---6---', { g: 0.5, mid: 57, wet: 0.12, pan: 0.15 });
  s.line(crew(6), tune(62, MAJOR, 0.5, `${no} | ${no} | ${no} | ${no} | ${back} | ${last}`), { g: 0.9, wet: 0.3 }).line(violin({ glide: 0.08 }), tune(74, MAJOR, 0.5, `${no} | ${no} | ${no} | ${no} | ${back} | ${last}`), { g: 0.42, wet: 0.35, pan: 0.35 });
  s.play(tanpura, tune(38, [0, 7, 12], 1, Array(12).fill('2 3 3 1').join(' ')), { g: 0.42, ring: 2.6, takes: 1, lp: 1900 });
  s.drums([
    ['9..7..9.7.9.7.77 | 9..7..9.7.9.7.a7', (sr, v, k) => tabla(sr, v, k, 'na'), 0.62, 0.15], ['8.....8.8.....7. | 8.....8.8...8.7.', (sr, v, k) => tabla(sr, v, k, 'ge'), 0.8, -0.1], ['..6.6....6.6.... | ..6.6....6.6..66', (sr, v, k) => tabla(sr, v, k, 'te'), 0.42, 0.2],
    ['8.......8.......', (sr, v, k) => kaimani(sr, v, k, 2350, 0.9), 0.4, -0.4, 0.2], ['....7.......7...', (sr, v, k) => kaimani(sr, v, k, 2900, 0.12), 0.4, -0.4, 0.15],
  ]);
  s.drums([['....8.......8...', (sr, v, k) => tambourine(sr, v, k), 0.3, 0.45, 0.2]], { on: [4, 12] });
});

song('eid', 'Festive night', 'പെരുന്നാൾ രാവ്', 'festive', 88, 12, { swing: 0.1, unit: 0.25, seed: 40, room: { t60: 1.5, damp: 4800 }, delay: [0.75, 0.3] }, (s) => {
  const c = s.chords('Gm | Gm | Cm | D7 | Gm | Eb | F | Bb:2 D7:2 | Eb | F | Gm:2 Cm:2 | D7');
  const lead = tune(67, MINOR, 0.5, `5 - 5 4 3 - 2 1 | 3 - 4 5 5 - - . | 6 - 6 5 4 - 5 6 | 5 - 4 2 #7, - 2 - | 5 - 5 1' 7 - 6 5 | 6 - 5 6 1' - - . | 7 - 6 5 4 - 5 6 | 5 - 3 - 2 - #7, - | 1' - 1' 7 6 - 5 6 | 7 - 7 6 4 - 5 - | 5 - 3 5 6 - 5 4 | 5 - - - 2 - #7, .`);
  s.play(oud, lead, { g: 1, oct: -1, wet: 0.18, echo: 0.1, pan: -0.15 }).line(violin({ glide: 0.07 }), lead, { g: 0.75, wet: 0.35, pan: 0.2, on: [4, 12] }).line(violin({ glide: 0.1 }), lead, { g: 0.5, oct: 1, wet: 0.4, pan: 0.45, on: [8, 12] }).line(flute({}, 1.3), lead, { g: 0.6, oct: 1, wet: 0.35, pan: -0.3, on: [4, 8] });
  s.bass(upright, c, 'R-.5R-5-', { g: 0.8, low: 31, wet: 0.03 }).pad(half(strings(0.25, 0.4)), c, { g: 0.45, mid: 62, wet: 0.35 }).comp(nylon, c, '.6.6.6.6', { g: 0.5, mid: 64, n: 3, len: 0.35, strum: 0.008, pan: 0.35 });
  s.drums([['9.......8.....5. | 9.......8..5....', (sr, v, k) => hand(sr, 96, v, k), 1, -0.1], ['..7..57....57... | ..7..57....57.77', (sr, v, k) => hand(sr, 400, v, k, true), 0.6, 0.2], ['6.4.7.4.6.4.7.44', (sr, v, k) => tambourine(sr, v, k, 0.12), 0.26, 0.45, 0.15]]);
  s.play(glock, tune(79, MINOR, 0.5, `. . . . . . . . | . . . . . . 5 3' | . . . . . . . . | . . . . . . 5 2' | . . . . . . . . | . . . . . . 1' 3' | . . . . . . . . | . . . . . . 2' 5' | 1' . . . . . . . | . . . . . . 1' 4' | . . . . . . . . | . . . . 5 #7 2' 5'`), { g: 0.42, ring: 1.6, wet: 0.45, echo: 0.2, pan: 0.4 });
});

song('ambient', 'Silence', 'മൗനം', 'calm', 60, 8, { seed: 41, room: { t60: 4, size: 1.4, damp: 3600, low: 120, pre: 0.03 }, delay: [1.5, 0.45, 2600], glue: 1 }, (s) => {
  const c = s.chords('Dbmaj9 | Bbm9 | Gbmaj9 | Ab9sus4 | Dbmaj9/F | Bbm9 | Gbmaj9 | Ab9sus4');
  s.pad(half(softPad), c, { g: 0.72, mid: 61, n: 4, wet: 0.45 }).pad(half(strings(1.4, 1.8, 0.6)), c, { g: 0.42, mid: 68, n: 3, wet: 0.6, dyn: (b) => 0.8 + 0.35 * Math.sin((Math.PI * b) / 8) }).pad(half(choir(VOWEL.u, 1)), c, { g: 0.4, mid: 73, n: 2, on: [4, 8], wet: 0.7 });
  s.bass(half(softPad), c, 'R-------', { g: 0.55, low: 34, late: 0, wet: 0.1 });
  s.play(half(feltPiano), tune(73, MAJOR, 0.5, `5 - - - - - 3 - | 1 - - - 7, - - - | 3 - - - 5 - - - | 2 - - - - - . . | 5 - - - 1' - - - | 7 - - - 5 - - - | 6 - - - 5 - 3 - | 2 - - - 4 - - .`), { g: 1, ring: 3, wet: 0.5, echo: 0.35 }).play(half(feltPiano), tune(61, MAJOR, 1, `1 . . . | . . 6, . | 4, . . . | . . 5, . | 3 . . . | . . 6, . | 4, . . . | . . 5, .`), { g: 0.6, ring: 3.5, wet: 0.4, pan: -0.2 });
  s.play(glock, tune(85, MAJOR, 0.5, `. . . 5 . . . . | . . . . . 3 . . | . . . 6 . . . . | . . . . . 5 . . | . . . 3 . . . . | . . . . . 5 . . | . . . 1' . . . . | . . . . . 2 . .`), { g: 0.26, ring: 2.6, wet: 0.8, echo: 0.6, pan: 0.4 });
});
