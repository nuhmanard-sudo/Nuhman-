/** Cheerful tracks: happy days, journeys, children, comedy, quizzes, office films and Christmas. */
import type { Stereo } from '../types';
import { hp, SQUARE } from '../synth';
import { chilanka, clap, cowbell, glock, hand, hat, kick, marimba, musicBox, rim, shaker, snap, snare, stomp, tambourine, woodblock, xylo } from '../drums';
import { bassGuitar, choir, crew, flute, harp, horn, lead as synthLead, muted, nylon, piano, pizz, pluckSynth, softPad, steel, strings, ukulele, upright, violin, voice, whistle, squareLead } from '../tuned';
import { VOWEL } from '../sfx/kit';
import { crash, hey, swell } from './fx';
import { album, half, MAJOR, MINOR, ramp, tune } from './seq';

const { list, song } = album();
export const BRIGHT_SONGS = list;

const keys = half(piano);
const four = '9...9...9...9...', back = '....9.......9...', clarinet = synthLead({ att: 0.035, rel: 0.06, vib: [5, 0.1, 0.35], dip: 0.5, scoop: 0.3 }, SQUARE, 1500);

song('happy', 'Sunny day', 'സന്തോഷം', 'happy', 120, 16, { seed: 51, room: { t60: 0.9, size: 0.8 }, delay: [0.75, 0.25] }, (s) => {
  const c = s.chords('F | C/E | Dm7 | Bb | F | C/E | Bb:2 C:2 | F | Dm | Bb | F | C | Gm7 | Am7 | Bb | C');
  const lead = tune(77, MAJOR, 0.5, `5 - 3 5 . 5 6 5 | 5 - 2 3 . 2 1 2 | 1 - 1 3 . 5 3 1 | 4 - 4 6 . 5 4 3 | 5 - 3 5 . 5 6 5 | 7 - 7 5 . 2 3 2 | 1' - 6 4 5 - 3 2 | 1 - 1 . 1 - . .
    | 6 - 6 5 6 - 1' - | 6 - 6 5 4 - 3 - | 5 - 5 3 5 - 1' - | 5 - - 2 - - . . | 4 - 4 3 4 - 6 - | 5 - 5 3 5 - 7 - | 6 - 1' - 2' - 1' - | 2' - - 7 5 - . .`);
  s.pump(four, 0.45, 0.1).play(pluckSynth, lead, { g: 1, wet: 0.15, echo: 0.14 }).play(glock, lead, { g: 0.36, ring: 0.9, wet: 0.25, pan: 0.25 }).line(whistle(), lead, { g: 0.5, on: [8, 16], wet: 0.25, pan: -0.2 });
  s.comp(ukulele, c, '7.75.757', { g: 0.75, mid: 67, n: 4, strum: 0.01, pan: -0.35 }).comp(keys, c, '8..8..8.', { g: 0.5, mid: 62, len: 0.7, pan: 0.3, duck: 0.5 }).bass(bassGuitar, c, 'R.RR.R58', { g: 0.8, low: 29, len: 0.42, wet: 0.02, duck: 0.4 });
  s.drums([[four, kick, 0.95], [back, clap, 0.72, 0, 0.15], ['..7...7...7...7.', hat, 0.32, 0.25], ['5.6.5.6.5.6.5.65', shaker, 0.28, -0.4]]).drums([['........7.....7. | ..7.....7..7....', snap, 0.45, 0.4]], { on: [0, 8] });
  s.drums([['6.7.6.7.6.7.6.77', tambourine, 0.3, 0.45]], { on: [8, 16] }).pad(half(softPad), c, { g: 0.4, mid: 69, on: [8, 16], duck: 0.6 }).drums([[`9${'.'.repeat(127)}`, crash, 0.3, 0, 0.2]]);
  s.drums([[`${'.'.repeat(112)}....8...8.8.8888`, (sr, v, k) => snare(sr, v, k), 0.5]]);
});

song('claps', 'Clap along', 'കയ്യടിച്ചു പാടാം', 'happy', 110, 16, { seed: 52, room: { t60: 1.1, size: 1, damp: 5200 } }, (s) => {
  const c = s.chords('A | D | A | E | A | D | E | A | F#m | D | A | E | F#m | D | E | A');
  const lead = tune(81, MAJOR, 0.5, `3 - 3 5 - 3 2 1 | 6, - 1 2 1 - . . | 3 - 3 5 - 6 5 3 | 2 - - 2 3 2 . . | 3 - 3 5 - 3 2 1 | 6, - 1 4 6 - 4 - | 2 - 2 3 2 - 7, - | 1 - 1 - 1 - . .
    | 6 - 5 3 5 - 3 - | 4 - 3 4 6 - . . | 5 - 3 1 3 - 5 - | 5 - 4 2 2 - . . | 6 - 5 3 5 - 6 - | 1' - 6 4 6 - . . | 5 - 5 4 2 - 7, 2 | 1 - 1 - 1 - . .`);
  s.drums([['9.......6.9..... | 9.......6.9...7.', stomp, 1.2, 0, 0.12], ['....9.......9... | ....9.......9.99', (sr, v, k) => clap(sr, v, k), 0.85, -0.12, 0.22], ['....8.......8... | ....8.......8.88', (sr, v, k) => clap(sr, v, k + 5, 0.13), 0.6, 0.35, 0.22]]);
  s.drums([['5.7.5.7.5.7.5.77', tambourine, 0.34, 0.4]], { on: [4, 16] }).drums([[`${'.'.repeat(60)}9...`, hey, 0.62, 0, 0.2]]).drums([[`9${'.'.repeat(63)}`, crash, 0.26, 0, 0.2]], { on: [8, 9, 12, 13] });
  s.line(whistle(), lead, { g: 0.95, wet: 0.22, on: [0, 8, 12, 16] }).line(crew(6), lead, { g: 0.85, oct: -2, wet: 0.25, on: [8, 16] }).play(glock, lead, { g: 0.3, ring: 0.8, on: [8, 16], pan: 0.3 });
  s.comp(ukulele, c, '8.86.686', { g: 0.85, mid: 67, n: 4, strum: 0.011, pan: -0.3 }).comp(steel, c, '9..86.6.', { g: 0.6, mid: 59, n: 5, strum: 0.014, pan: 0.35, on: [4, 16] }).bass(bassGuitar, c, 'R--R..R5', { g: 0.85, low: 28, on: [4, 16], wet: 0.03 });
  s.comp(keys, c, '8-------', { g: 0.45, mid: 62, on: [8, 16], pan: 0.15 });
});

song('kids', 'Toy box', 'കുട്ടിക്കളി', 'kids', 120, 16, { swing: 0.08, unit: 0.5, seed: 53, room: { t60: 0.7, size: 0.6 } }, (s) => {
  const c = s.chords('C | C | F | C | G | G | C | C | F | C | G | C | F | C | D7 | G'), oom = 'R.5.', toy = (sr: number, f: number, _d: number, v?: number, k?: number) => xylo(sr, f, 0.6, v, k);
  const lead = tune(72, MAJOR, 0.5, `1 3 5 3 1 3 5 . | 1' - 5 3 5 - . . | 4 6 1' 6 4 6 5 . | 3 - 5 - 3 - . . | 2 4 7 4 2 4 5 . | 4 - 2 7, 2 - . . | 1 2 3 4 5 6 5 3 | 1 - 1' - 1 - . .
    | [6 6] 6 1' - 6 - 4 - | [5 5] 5 1' - 5 - 3 - | [4 4] 4 7 - 4 - 2 - | 3 - 5 3 1 - . . | [6 6] 6 1' - 6 - 4 - | [5 5] 5 1' - 5 - 3 - | 2 3 #4 5 6 - 1' - | 7 - 5 - 5 - . .`);
  s.play(toy, lead, { g: 1, oct: 1, wet: 0.15, on: [0, 8] }).line(flute({ vib: [6, 0.08, 0.3], att: 0.03, scoop: 0.2 }, 0.5), lead, { g: 0.82, oct: 1, wet: 0.18, on: [8, 16] }).play(glock, lead, { g: 0.42, oct: 1, ring: 0.8, wet: 0.2, pan: 0.3, on: [4, 8, 12, 16] });
  s.bass(half(tuba()), c, oom, { step: 1, g: 0.8, low: 36, len: 0.45, wet: 0.06 }).comp(pizz, c, '.8', { step: 1, g: 0.7, mid: 64, len: 0.3, pan: -0.3 }).arp(marimba, c, '02134243', { g: 0.5, mid: 67, pan: 0.35, on: [8, 16] });
  s.drums([['8.......8.......', (sr, v, k) => kick(sr, v, k, { f: 60, t60: 0.25, up: 2, click: 0.3 }), 0.7], ['....7.......7.77', (sr, v, k) => woodblock(sr, v, k, k % 2 ? 880 : 1175), 0.5, 0.3], ['..5...5...5...5.', shaker, 0.32, -0.4]]);
  s.drums([['....8.......8...', (sr, v, k) => snare(sr, v, k, { t: 0.12, tone: 6000, body: 0.6 }), 0.45], ['............7... | ..............77', (sr, v, k) => woodblock(sr, v, k, 1480), 0.45, -0.45]], { on: [8, 16] });
});
/** A round, friendly tuba. */
function tuba() { const h = horn({ att: 0.03, rel: 0.06, scoop: 0.6, vib: [4, 0, 1] }, 0.45); return (sr: number, f: number, sec: number, v = 0.8): ReturnType<typeof h> => h(sr, [{ t: 0, d: sec, m: 69 + 12 * Math.log2(f / 440), v }]); }

song('lullaby', 'Lullaby', 'താരാട്ട്', 'kids', 72, 10, { beats: 3, seed: 61, room: { t60: 2.2, damp: 4000 }, delay: [1.5, 0.3], glue: 1 }, (s) => {
  // Someone hums, a music box answers.
  const c = s.chords('F | Dm | Bb | F | Gm7 | C7 | F | Dm | Bb:2 C:1 | F'), hum = tune(65, MAJOR, 0.5, `5 - - 3 5 - | 6 - 5 - 3 - | 2 - 3 - 4 - | 3 - - - . . | 2 - - 4 6 - | 5 - 4 - 2 - | 3 - - 5 1' - | 6 - 5 - 3 - | 4 - 3 - 2 - | 1 - - - . .`);
  s.line(voice({ glide: 0.1, att: 0.09, rel: 0.16, scoop: 0.6, vib: [5, 0.2, 0.3] }, 1.1), hum, { g: 1, wet: 0.35, lp: 3000 }).comp(nylon, c, '8.6.6.', { g: 0.9, mid: 60, strum: 0.02, pan: -0.25, wet: 0.2 }).bass(nylon, c, 'R-----', { g: 0.6, low: 40, wet: 0.15 });
  s.play(musicBox, tune(77, MAJOR, 0.5, `. . . . . 5 | 1' . . . . . | . . . . . 6 | 5 . 3 . 1 . | . . . . . 4 | 7 . . . . . | . . . . . 5 | 1' . . . . . | . . . . . . | 5 . 3 5 1' .`), { g: 0.76, ring: 2, wet: 0.4, echo: 0.3, pan: 0.3 }).pad(half(softPad), c, { g: 0.42, mid: 62, wet: 0.35 }).pad(half(strings(0.5, 0.8, 0.6)), c, { g: 0.34, mid: 69, on: [4, 10], wet: 0.45 });
});

song('road', 'Road trip', 'റോഡ് ട്രിപ്പ്', 'travel', 116, 16, { seed: 54, room: { t60: 1.2, damp: 5400 }, delay: [0.75, 0.25] }, (s) => {
  const c = s.chords('D | A/C# | Bm7 | G | D | A/C# | G | G | Em7 | G | D | A | Em7 | G | A7sus4 | A');
  const lead = tune(74, MAJOR, 0.5, `3 - 5 3 - 2 1 2 | 2 - - 1 7, - . . | 1 - 2 3 - 5 3 2 | 1 - - 6, 1 - . . | 3 - 5 3 - 2 1 2 | 5 - - 4 2 - . . | 4 - 4 6 - 5 4 3 | 2 - - 1 1 - . .
    | 2 - 4 5 - 4 2 4 | 6 - - 5 4 - . . | 5 - 3 5 - 1' 6 5 | 5 - - 2 - - . . | 2 - 4 5 - 6 7 1' | 1' - - 7 6 - 4 - | 5 - - 4 - 2 1 - | 2 - - - 5 - . .`);
  s.comp(steel, c, '9.86.686', { g: 0.85, mid: 62, n: 5, strum: 0.013, pan: -0.3 }).comp(steel, c, '8.68.866', { g: 0.6, mid: 66, n: 4, strum: 0.011, pan: 0.4, on: [4, 16], takes: 3 }).bass(bassGuitar, c, 'R.RR.R5w', { g: 0.85, low: 28, wet: 0.02 });
  s.line(synthLead({ glide: 0.06, vib: [5.5, 0.2, 0.2] }, undefined, 2600), lead, { g: 0.74, wet: 0.2, echo: 0.2 }).line(whistle(), lead, { g: 0.5, oct: 1, wet: 0.3, on: [0, 8] }).line(crew(6), lead, { g: 0.48, oct: -1, wet: 0.3, on: [8, 16] });
  s.pad(half(strings(0.3, 0.5)), c, { g: 0.42, mid: 66, on: [8, 16], wet: 0.3 }).play(glock, tune(86, MAJOR, 0.5, `5 . 3 . 5 . 1' . | 5 . 2 . 5 . 7 . | 5 . 3 . 5 . 6 . | 5 . 4 . 6 . 1' .`.repeat(1).concat(' | ', `5 . 3 . 5 . 1' . | 5 . 2 . 5 . 7 . | 6 . 4 . 6 . 1' . | 6 . 4 . 6 . 1' .`)), { g: 0.28, ring: 1, wet: 0.3, pan: 0.3 });
  s.drums([['9.....9.9.....6. | 9.....9.9..6..6.', kick, 1], [back, (sr, v, k) => snare(sr, v, k), 0.75, 0, 0.14], ['7.5.7.5.7.5.7.5.', hat, 0.32, 0.25], ['4545454545454545', shaker, 0.26, -0.4]]).drums([[`9${'.'.repeat(63)}`, crash, 0.3, 0, 0.2]], { on: [0, 1, 8, 9, 12, 13] });
  s.drums([['5.7.5.7.5.7.5.77', tambourine, 0.3, 0.45]], { on: [8, 16] }).drums([[`${'.'.repeat(112)}........8.888888`, (sr, v, k) => snare(sr, v, k), 0.6]]);
});

song('hills', 'Above the clouds', 'മലമുകളിൽ', 'travel', 96, 12, { seed: 55, room: { t60: 2.2, damp: 5200, low: 160 }, delay: [0.75, 0.35], glue: 1.1 }, (s) => {
  const c = s.chords('Eadd9 | Eadd9 | C#m7 | Aadd9 | Eadd9 | B/D# | C#m7 | Aadd9 | F#m7 | Aadd9 | Eadd9 | B7sus4');
  const lead = tune(76, MAJOR, 0.5, `5 - - 3 5 - 6 - | 5 - - - - . 3 4 | 5 - - 3 2 - 1 - | 2 - - - 1 - . . | 5 - - 3 5 - 1' - | 7 - 5 - ~2 - . . | 3 - 5 - 7 - 6 5 | 6 - - 5 3 - . . | 4 - 6 - 1' - 6 - | 1' - 7 6 5 - 3 - | 5 - - - 2 - 3 - | 4 - - 5 2 - . .`);
  s.arp(steel, c, '0213243142315342', { g: 0.85, step: 0.25, mid: 60, n: 4, ring: 0.9, pan: -0.3, wet: 0.15 }).arp(half(harp), c, '0.2.4.6.', { g: 0.5, mid: 72, ring: 1.6, pan: 0.4, wet: 0.35, on: [4, 12] }).bass(upright, c, 'R---..5.', { g: 0.75, low: 28, wet: 0.04 });
  s.line(flute({ glide: 0.09, att: 0.08 }), lead, { g: 1, wet: 0.35, echo: 0.2 }).line(violin({ att: 0.12 }), lead, { g: 0.55, oct: -1, wet: 0.4, on: [8, 12], pan: 0.3 }).pad(half(softPad), c, { g: 0.42, mid: 64, wet: 0.35 }).pad(half(strings(0.5, 0.8)), c, { g: 0.42, mid: 71, on: [6, 12], wet: 0.45, dyn: ramp(0.6, 1.2, 6, 11) });
  s.drums([['8.........6.....', (sr, v, k) => hand(sr, 92, v, k), 0.75, 0, 0.15], ['....6..4....6.4.', (sr, v, k) => hand(sr, 240, v, k), 0.5, 0.25, 0.15], ['5.4.5.4.5.4.5.44', shaker, 0.28, -0.35]]).drums([['....7.......7...', snap, 0.4, 0.1, 0.35]], { on: [4, 12] }).put(swell(s.sr, 2), 7.2, { g: 0.14, wet: 0.3 });
});

song('funny', 'Up to mischief', 'കുസൃതി', 'funny', 116, 16, { swing: 0.18, unit: 0.5, seed: 56, room: { t60: 0.6, size: 0.5 } }, (s) => {
  const c = s.chords('Cm | Cm | G7 | Cm | Cm | Cm | D7 | G7 | Fm | Cm | G7 | Cm | Ab | D7 | G7 | G7'), low = half(tuba());
  const lead = tune(72, MINOR, 0.5, `1 . 5, . 1 . 3 . | 2 1 #7, 1 5 . . . | 4 . 2 . #7, . 2 . | 1 #7, 1 3 1 . . . | 1 . 5, . 1 . 3 . | 5 #4 5 6 5 . 3 . | #4 . 4 . 3 . 2 . | #7, . 1 . 2 . . .
    | 4 - 3 4 6 - 4 . | 3 - 2 3 5 - 3 . | 2 - 1 2 4 - 2 . | 1 2 3 #4 5 . . . | 6 - 5 6 1' - 6 . | #4 - 3 #4 1' - 6 . | 5 . #4 . 5 . 6 . | 5 . 2 . #7, . . .`);
  s.play(pizz, lead, { g: 1.3, wet: 0.12, on: [0, 8], pan: -0.1 }).play(xylo, lead, { g: 0.62, oct: 1, ring: 0.35, pan: 0.35, on: [4, 8], wet: 0.12 }).line(clarinet, lead, { g: 0.74, wet: 0.14, on: [8, 16] }).play(pizz, lead, { g: 0.55, oct: 1, on: [8, 16], pan: 0.3 });
  s.bass(low, c, 'R...5...', { g: 0.85, low: 31, len: 0.4, wet: 0.05 }).comp(pizz, c, '..7...7.', { g: 0.62, mid: 62, len: 0.3, pan: -0.35, wet: 0.1 });
  s.drums([['8.......7.......', (sr, v, k) => kick(sr, v, k, { t60: 0.22, up: 2 }), 0.6], ['....7.......7..5', rim, 0.5, 0.25], ['..5...5...5..55.', shaker, 0.3, -0.35], ['................ | ............7.8. | ................ | ........7.7.9...', (sr, v, k) => woodblock(sr, v, k, k === 1 ? 640 : k === 2 ? 860 : 1100), 0.6, 0.4]]);
  s.drums([['7.....6.7.....6. | 7.....6.7...6.6.', snap, 0.45, -0.3]], { on: [8, 16] }).line(synthLead({ glide: 0.35, vib: [6, 0.3, 0.1] }, SQUARE, 1200), tune(60, MINOR, 0.5, `. . . . . . . . | . . . . . . . . | . . . . . . . . | . . . . . . . . | . . . . . . . . | . . . . . . . . | . . . . . . . . | . . . . . . . . | . . . . . . . . | . . . . . . . . | . . . . . . . . | . . . . . . . . | . . . . . . . . | . . . . . . . . | . . . . . . . . | . . . . . 5 ~1 -`), { g: 0.5, pan: 0.2 });
});

song('chase', 'Run for it', 'ഓട്ടപ്പാച്ചിൽ', 'funny', 152, 16, { seed: 62, room: { t60: 0.6, size: 0.5 } }, (s) => {
  // An old cartoon polka: tuba, xylophone and a clarinet that cannot keep up.
  const c = s.chords('Bb | Bb | F7 | Bb | Bb | Bb | C7 | F7 | Eb | Bb | F7 | Bb | Eb | Bb | C7 | F7');
  const run = tune(70, MAJOR, 0.25, `1 2 3 4 5 . 3 . 5 . 3 . 1 . . . | 5 4 3 2 1 . 3 . 5 . 1' . 5 . . . | 4 5 6 7 1' . 6 . 4 . 2 . 7, . . . | 1 3 5 3 1' . 5 . 3 . 1 . . . . . | 1 2 3 4 5 . 3 . 5 . 3 . 1 . . . | 5 4 3 2 1 . 3 . 5 . 1' . 3' . . . | 2' 1' 7 6 2' . 6 . #4 . 6 . 2' . . . | 1' 7 6 5 4 . 5 . 6 . 7 . 5 . . . `);
  const tuneB = tune(70, MAJOR, 0.5, `6 - 4 6 1' - 6 - | 5 - 3 5 1' - 5 - | 4 - 2 4 7 - 4 - | 5 6 5 3 1 - . . | 6 - 4 6 1' - 6 - | 5 - 3 5 1' - 3' - | 2' - #4 6 2' - 1' - | 7 6 5 4 5 - . .`, 32);
  s.play(xylo, run, { g: 0.95, oct: 1, ring: 0.3, wet: 0.12, pan: 0.15 }).line(clarinet, tuneB, { g: 0.82, wet: 0.14, pan: -0.15 }).play(xylo, tuneB, { g: 0.6, oct: 1, ring: 0.3, pan: 0.3 });
  s.bass(half(tuba()), c, 'R.5.', { step: 1, g: 0.9, low: 34, len: 0.5, wet: 0.05 }).comp(pizz, c, '.8', { step: 1, g: 0.72, mid: 65, len: 0.3, pan: -0.3 }).comp(keys, c, '.7', { step: 1, g: 0.5, mid: 65, len: 0.25, pan: 0.3 });
  s.drums([['8.......8.......', (sr, v, k) => kick(sr, v, k, { t60: 0.2, up: 2 }), 0.8], ['....8.5.....8.55', (sr, v, k) => snare(sr, v, k, { t: 0.09, tone: 6000, body: 0.5 }), 0.5, 0.1], ['5.6.5.6.5.6.5.66', shaker, 0.3, -0.4]]).drums([['7.6.8.6.7.6.8.66', (sr, v, k) => woodblock(sr, v, k, k % 2 ? 980 : 1240), 0.42, 0.45]], { on: [8, 16] });
  s.drums([['............9...', (sr, v, k) => cowbell(sr, v, k), 0.42, -0.4]], { on: [3, 4, 7, 8, 11, 12, 15, 16] }).drums([['9...............', crash, 0.24, 0, 0.15]], { on: [0, 1, 8, 9] });
});

song('quiz', 'Quiz countdown', 'ക്വിസ് ടൈം', 'corporate', 100, 12, { seed: 57, room: { t60: 1, size: 0.8 }, delay: [0.75, 0.3] }, (s) => {
  const c = s.chords('Bm | Bm | G | F#7 | Bm | Bm | Em | F#7 | G | A | Bm:2 G:2 | F#7'), tick = (sr: number, v: number, k: number) => hp(woodblock(sr, v, k, k % 2 ? 2350 : 1870), sr, 1200);
  s.drums([['9...7...9...7...', tick, 0.5, 0.1, 0.12], ['..4...4...4...4.', tick, 0.4, -0.2, 0.1], ['9...............', (sr, v, k) => kick(sr, v, k, { t60: 0.7, up: 1.4, f: 44 }), 1]]).drums([['9.......9.......', (sr, v, k) => kick(sr, v, k), 0.85], ['........8.......', clap, 0.55, 0, 0.25]], { on: [4, 12] }).drums([['4646464646464646', hat, 0.3, 0.3], ['............8.88', (sr, v, k) => snare(sr, v, k), 0.4]], { on: [8, 12] });
  s.play(marimba, tune(71, MINOR, 0.25, `1 . 1 3 . 1 . 5 . 1 . 3 1 . 7, . | 1 . 1 3 . 1 . 5 . 6 . 5 3 . 2 . | 1 . 1 3 . 1 . 6 . 1 . 3 1 . 3 . | #7, . #7, 2 . #7, . 4 . 2 . 4 5 . 4 .`.concat(' | ', `1 . 1 3 . 1 . 5 . 1 . 3 1 . 7, . | 1 . 1 3 . 1 . 5 . 6 . 5 3 . 2 . | 4 . 4 6 . 4 . 1' . 4 . 6 4 . 3 . | 2 . 2 4 . 2 . 5 . #7 . 5 4 . 2 .`, ' | ', `3 . 3 6 . 3 . 1' . 3 . 6 3 . 6 . | 4 . 4 7 . 4 . 2' . 4 . 7 4 . 7 . | 5 . 5 1' . 5 . 3' . 6 . 3' 1' . 6 . | #7 . 5 4 . 2 . #7, . 2 . 4 5 . #7 .`)), { g: 0.95, wet: 0.15, echo: 0.12, pan: -0.1 });
  s.bass(half(synthBassy), c, 'R.R.R.R.', { g: 0.8, low: 30, len: 0.35, wet: 0.02 }).pad(half(strings(0.5, 0.6)), c, { g: 0.42, mid: 62, on: [4, 12], wet: 0.3, dyn: ramp(0.6, 1.4, 4, 11) });
  s.play(squareLead, tune(83, MINOR, 0.5, `. . . . . . . . | . . . . . . 5 5 | . . . . . . . . | . . . . . . #7 #7 | . . . . . . . . | . . . . . . 5 5 | . . . . . . . . | . . . . 5 . #7 . | 3 . . 3 . . 6 . | 4 . . 4 . . 7 . | 5 . . 5 . . 6 . | #7 . . . . . . .`), { g: 0.4, oct: -1, len: 0.2, wet: 0.2, echo: 0.3, pan: 0.35 } as object);
});
function synthBassy(sr: number, f: number, sec: number, v = 0.8, take = 1): Stereo { return pluckSynth(sr, f, sec, v, take) as Stereo; }

song('clean', 'Fresh start', 'പുതിയ തുടക്കം', 'corporate', 108, 16, { seed: 58, room: { t60: 1.3, damp: 5600 }, delay: [0.75, 0.38] }, (s) => {
  const c = s.chords('A | E/G# | F#m7 | Dadd9 | A | E/G# | F#m7 | Dadd9 | Bm7 | Dadd9 | A/C# | E | Bm7 | Dadd9 | E7sus4 | E');
  s.pump('9.......9.......', 0.35, 0.14).arp(muted, c, '0213021302130213', { g: 0.8, step: 0.25, mid: 64, n: 4, pan: -0.3, wet: 0.1, echo: 0.28 }).comp(keys, c, '8--7--7- | 8--7----', { g: 0.75, mid: 62, n: 4, wet: 0.2 }).bass(bassGuitar, c, 'R-RR-RRR', { g: 0.8, low: 28, len: 0.45, on: [4, 16], wet: 0.02 });
  s.play(glock, tune(81, MAJOR, 0.5, `. . 5 . 3 - 2 . | . . 5 . 2 - 1 . | . . 5 . 3 - 1 . | . . 1 . 2 - - . | . . 5 . 3 - 5 . | . . 7 . 5 - 2 . | . . 1' . 5 - 3 . | . . 4 . 6 - 5 . | 4 - 6 - 1' - 6 - | 6 - 5 - 4 - - . | 5 - 3 - 5 - 1' - | 7 - 5 - 2 - - . | 4 - 6 - 1' - 2' - | 1' - 6 - 5 - 4 - | 5 - - 4 5 - 2 - | 5 - 7 - 2' - . .`), { g: 0.62, ring: 1.4, wet: 0.3, echo: 0.2, pan: 0.2 });
  s.pad(half(strings(0.3, 0.6)), c, { g: 0.5, mid: 69, on: [4, 16], duck: 0.6, wet: 0.35, dyn: ramp(0.8, 1.15, 4, 14) }).line(violin({ att: 0.12 }), tune(69, MAJOR, 1, `. . . . | . . . . | . . . . | . . . . | . . . . | . . . . | . . . . | . . . . | 2 - 4 - | 6 - 5 4 | 3 - 5 - | 2 - 7, - | 2 - 4 - | 6 - 1' 6 | 5 - 4 - | 5 - - .`), { g: 0.62, wet: 0.4, pan: -0.2 });
  s.drums([['9.......9.....6.', (sr, v, k) => kick(sr, v, k, { t60: 0.35 }), 0.9], ['........8.......', snap, 0.5, 0.15, 0.3], ['4.6.4.6.4.6.4.66', shaker, 0.3, 0.4]]).drums([[back, clap, 0.6, 0, 0.2], ['..6...6...6...6.', hat, 0.3, -0.3]], { on: [4, 16] }).drums([['6.8.6.8.6.8.6.88', tambourine, 0.28, 0.45]], { on: [8, 16] }).drums([[`9${'.'.repeat(127)}`, crash, 0.26, 0, 0.25]], { on: [8, 9] });
});

song('bells', 'Christmas bells', 'ക്രിസ്മസ് മണികൾ', 'festive', 112, 12, { seed: 59, room: { t60: 2, size: 1.2, damp: 6000 }, delay: [1, 0.25] }, (s) => {
  const c = s.chords('Bb | F/A | Gm | Eb | Bb/D | Eb | Cm7:2 F7:2 | Bb | Eb | F/Eb | Dm7:2 Gm:2 | Cm7:2 F7:2');
  const lead = tune(70, MAJOR, 0.5, `3 - 5 - 1' - 5 - | 5 - 2 3 2 - 7, - | 1 - 3 - 6 - 5 - | 4 - 3 4 6 - - . | 5 - 3 - 1' - 5 - | 6 - 4 6 1' - 6 - | 4 - 2 4 5 - 4 2 | 1 - - 5, 1 - . . | 6 - 1' - 6 - 5 4 | 5 - 2' - 1' - 7 - | 3' - 5 3 6 - 5 3 | 4 - 2 4 5 - 2 -`);
  s.play(glock, lead, { g: 0.95, oct: 1, ring: 1.6, wet: 0.3, echo: 0.12 }).line(violin({ att: 0.08 }), lead, { g: 0.72, wet: 0.35, on: [4, 12], pan: -0.2 }).pad(half(choir(VOWEL.a, 0.25)), c, { g: 0.55, mid: 65, on: [4, 12], wet: 0.45 }).pad(half(strings(0.15, 0.4)), c, { g: 0.5, mid: 62, wet: 0.35 });
  s.arp(half(harp), c, '02134231', { g: 0.62, mid: 67, ring: 1, pan: 0.35, wet: 0.25 }).bass(upright, c, 'R-..5-..', { g: 0.85, low: 34, wet: 0.05 }).comp(pizz, c, '..7...7.', { g: 0.5, mid: 65, len: 0.3, pan: -0.35 });
  s.drums([['9.6.8.6.9.6.8.6.', (sr, v, k) => chilanka(sr, v, k, 0.12), 0.34, 0.15, 0.15], ['8.......8.......', (sr, v, k) => kick(sr, v, k, { t60: 0.4, up: 1.6 }), 0.7]]).drums([['....6.......6...', (sr, v, k) => snare(sr, v, k, { body: 0.4, t: 0.14 }), 0.36, 0, 0.3]], { on: [4, 12] });
  s.play((sr, f, sec, v, k) => glock(sr, f / 2, sec, v, k), tune(82, MAJOR, 1, `1 . . . | 5, . . . | 6, . . . | 4, . . . | 1 . . . | 4, . . . | 2 . 5, . | 1 . . . | 4 . . . | 5 . . . | 3 . 6, . | 2 . 5 .`), { g: 0.42, ring: 3, wet: 0.45, pan: -0.4 }).put(swell(s.sr, 1.8), 3.15, { g: 0.14 }).put(swell(s.sr, 1.8, 5), 11.15, { g: 0.12 });
});
