/** Tracks to dance to and to cut on the beat: house, EDM, trap, afro, hip-hop, dubstep, synthwave and a birthday party. */
import { cycle, drive, each, env, formants, gain, glide, lp, noise, put, SAW, SQUARE, tone, unison, type Buf } from '../synth';
import { clap, cowbell, fmBell, glock, hand, hat, kalimba, kick, logDrum, rim, shaker, snap, snare, sub808, tambourine, tom } from '../drums';
import { brass, choir, crew, ePiano, flute, lead as synthLead, muted, nylon, pad, piano, pluckSynth, softPad, squareLead, strings, superSaw, synthBass, upright, voice, type Inst } from '../tuned';
import { VOWEL } from '../sfx/kit';
import { boom, crash, dust, fall, hey, riser, swell } from './fx';
import { album, half, MAJOR, MINOR, ramp, tune } from './seq';

const { list, song } = album();
export const DANCE_SONGS = list;

const keys = half(piano);
const four = '9...9...9...9...', back = '....9.......9...', one = '9...............';
const punch = (sr: number, v: number, k: number): Buf => kick(sr, v, k, { up: 3.6, t60: 0.42, click: 0.7, k: 2.2 }), open = (sr: number, v: number, k: number): Buf => hat(sr, v, k, 0.2), crack = (sr: number, v: number, k: number): Buf => snare(sr, v, k, { t: 0.24, tone: 4600 });
/** The snare of the eighties: a big room, cut off before it can fade. */
const gated = (sr: number, v: number, k: number): Buf => { const y = env(lp(noise(sr, 0.34, k + 70), sr, 5600), sr, 0, [0.003, 0.4 * v], [0.24, 0.26 * v], [0.03, 0]); return put(y, snare(sr, v, k, { f: 168, t: 0.2 })); };
const deep = (to: number): Inst => (sr, f, sec, v = 0.8) => gain(sub808(sr, f, sec, 2.4, f * to), 0.5 + 0.5 * v);
/** A bass whose filter opens and shuts `hz` times a second, starting open. The sub below it stays still. */
const wobble = (hz: number, top = 3000): Inst => (sr, f, sec, v = 0.8, take = 1) => {
  const y = unison(sr, sec + 0.04, cycle(sr, f, (k) => (k % 2 ? 1 : 0.6) / k ** 0.9), f, 2, 10, take), low = tone(sr, sec + 0.04, f);
  lp(y, sr, (t) => 120 + top * v * (0.5 + 0.5 * Math.cos(2 * Math.PI * hz * t)) ** 1.5, 2);
  return each(y, (c) => { gain(drive(c, 2.6), 0.5); put(c, low, 0, 0.4); env(c, sr, 0, [0.004, 1], [sec, 1], [0.035, 0]); });
};
/** A bass that says "yoi": the vowel moves while the note is held. */
const growl: Inst = (sr, f, sec, v = 0.8, take = 1) => {
  const y = unison(sr, sec + 0.04, cycle(sr, f, (k) => 1 / k ** 0.7), f, 2, 14, take + 5), low = tone(sr, sec + 0.04, f);
  return each(y, (c) => { const z = drive(formants(drive(c, 1.5), sr, [[glide(340, 820, sec), 5, 1], [glide(760, 2300, sec, 1), 6, 0.9], [2900, 5, 0.3]], 0.12), 3); c.set(z); gain(c, 0.5 * v); put(c, low, 0, 0.35); env(c, sr, 0, [0.006, 1], [sec, 0.9], [0.035, 0]); });
};

song('house', 'Late night house', 'ഹൗസ്', 'dance', 124, 16, { seed: 61, room: { t60: 1.3, damp: 5200 }, delay: [0.75, 0.32], glue: 1.2 }, (s) => {
  const c = s.chords('Am9 | Fmaj7 | Dm9 | Em7'), hook = tune(69, MINOR, 0.25, `5 . . 5 . . 3 . . . 4 . 5 . . . | 5 . . 5 . . 3 . . . 1 . 3 . . . | 4 . . 4 . . 5 . . . 4 . 3 . . . | 2 . . 2 . . 3 . . . 2 . 7, . . . | `.repeat(4)), beat = [0, 8, 12, 16];
  s.pump(four, 0.65, 0.12, beat);
  s.comp(keys, c, '9..8..8...8..7..', { g: 0.72, step: 0.25, mid: 64, n: 4, len: 0.45, wet: 0.15, duck: 0.6, on: beat }).comp(keys, c, '9..8..8...8..7..', { g: 1.15, step: 0.25, mid: 64, n: 4, len: 0.45, wet: 0.35, on: [8, 12], cut: ramp(900, 7000, 8.5, 12) });
  s.bass(synthBass({ cut: 320, peak: 1700, decay: 0.09 }), c, '..R..R.8..R..R.5', { g: 0.64, step: 0.25, low: 33, len: 0.3, duck: 0.5, wet: 0.02, on: beat }).pad(half(pad), c, { g: 0.42, mid: 67, n: 3, duck: 0.8, wet: 0.3 });
  s.line(voice({ att: 0.012, rel: 0.05, glide: 0.03, scoop: 0.7, vib: [5, 0, 1] }, 1.14), hook, { g: 0.95, wet: 0.25, echo: 0.3, on: [0, 4, 6, 12, 14, 16] }).line(crew(4, { att: 0.02, rel: 0.05 }, 1.05), hook, { g: 0.55, wet: 0.3, on: [4, 8, 12, 16] });
  s.play(superSaw, tune(81, MINOR, 0.5, `5 - 6 5 3 - 1 - | 3 - - 1 3 - 5 - | 4 - 5 4 3 - 1 - | 2 - - 3 2 - 7, .`, 48), { g: 0.62, wet: 0.25, echo: 0.2, duck: 0.6 }).pad(half(strings(0.3, 0.5)), c, { g: 0.42, mid: 76, on: [8, 16], wet: 0.4, duck: 0.4, dyn: ramp(0.6, 1.1, 8, 12) });
  s.drums([[four, punch, 1.15, 0, 0.02], [back, clap, 0.75, 0, 0.16], ['..8...8...8...8.', open, 0.42, 0.15], ['5464546454645464', shaker, 0.3, -0.4]], { on: beat }).drums([['...7..6....7..6.', (sr, v, k) => hand(sr, 262, v, k), 0.45, 0.4, 0.15], ['......6......6.. | ......6...6..6.6', rim, 0.36, -0.35]], { on: [4, 8, 12, 16] });
  s.drums([[one, crash, 0.34, 0, 0.2]], { on: [0, 1, 12, 13] }).drums([['....7.......7... | ....7.......7... | ....7.......7... | 7.7.7.7.777777..', clap, 0.62, 0, 0.3]], { on: [8, 12] }).put(riser(s.sr, s.beat * 8 - 0.05, 220), 10, { g: 0.2, wet: 0.2 });
});

song('edm', 'Festival drop', 'ഇ.ഡി.എം. ഡ്രോപ്പ്', 'dance', 128, 16, { seed: 62, room: { t60: 1.6, size: 1.1, damp: 5600 }, delay: [0.75, 0.3], glue: 1.4 }, (s) => {
  // Four bars of hook, four that build, and the drop at bar 9, which is 15 seconds in.
  const c = s.chords('Fm | Db | Ab | Eb'), saws = half(superSaw), hook = tune(77, MINOR, 0.5, `1 . 3 5 . 3 5 . | 1 . 3 6 . 5 3 . | 3 . 5 7 . 5 3 . | 2 . 4 5 . 4 2 . | 1 . 3 5 . 3 5 . | 1 . 3 6 . 5 3 . | 3 . 5 7 . 5 3 . | 2 . 4 5 . . . .`);
  const drop = tune(65, MINOR, 0.5, `5 - 5 4 - 3 - 1 | 1 - 3 4 - 3 - 3 | 5 - 5 7 - 5 - 4 | 4 - 4 3 - 2 - 2 | 1' - 1' 7 - 5 - 5 | 6 - 6 5 - 3 - 4 | 5 - 5 7 - 5 - 7 | 7 - 7 5 - 4 - .`, 32);
  s.pump(four, 0.75, 0.13, [0, 6, 8, 16]);
  s.play(pluckSynth, hook, { g: 0.95, wet: 0.2, echo: 0.3, on: [0, 8] }).comp(saws, c, '9--8--8-', { g: 0.66, mid: 65, n: 4, on: [0, 4], lp: 2600, duck: 0.8 }).comp(saws, c, '9--8--8- | 9--8--8- | 9--8--8- | 9--8....', { g: 0.72, mid: 65, n: 4, on: [4, 8], cut: ramp(420, 9000, 4.2, 7.6), res: 1.1, duck: 0.6 });
  s.bass(synthBass({ cut: 380, peak: 2600, decay: 0.1 }), c, '..R...R...R...R.', { g: 0.78, step: 0.25, low: 29, len: 0.42, duck: 0.4, wet: 0.02, on: [0, 4, 8, 16] });
  s.play(superSaw, drop, { g: 0.82, wet: 0.16, echo: 0.14, duck: 0.6 }).play(saws, drop, { g: 0.48, oct: 1, wet: 0.2, duck: 0.6 }).comp(saws, c, '9-98-8-8', { g: 0.66, mid: 62, n: 4, on: [8, 16], duck: 0.75, wet: 0.12 });
  s.line(crew(6, { att: 0.06 }), tune(65, MINOR, 1, `5 - - - | 6 - - - | 7 - - - | 7 - - .`, 16), { g: 0.7, wet: 0.4, dyn: ramp(0.6, 1.1, 4, 7) }).line(crew(5), drop, { g: 0.5, wet: 0.3, on: [12, 16] });
  s.drums([[four, punch, 0.95, 0, 0.02], ['..7...7...7...7.', open, 0.34, 0.2], [back, snap, 0.5, 0, 0.25]], { on: [0, 4] }).drums([[four, punch, 0.9, 0, 0.02]], { on: [4, 6] });
  s.drums([['7...7...7...7... | 7.7.7.7.7.7.7.7. | 7777777777777777 | aaaaaaaa........', (sr, v, k) => snare(sr, v, k, { t: 0.13 }), 0.85, 0, 0.2]], { on: [4, 8], dyn: ramp(0.45, 1.05, 4, 7.4) }).put(riser(s.sr, s.beat * 15, 110), 4, { g: 0.34, wet: 0.2 }).put(hey(s.sr), 7.75, { g: 0.7, wet: 0.4 });
  s.drums([[four, punch, 1.35, 0, 0.02], [back, clap, 0.8, 0, 0.18], [back, crack, 0.55, 0, 0.12], ['..8...8...8...8.', open, 0.45, 0.15], ['5464546454645464', hat, 0.26, -0.3]], { on: [8, 16] }).drums([[one, crash, 0.4, 0, 0.2]], { on: [0, 1, 8, 9, 12, 13] });
  s.put(boom(s.sr), 8, { g: 0.55, wet: 0.2 }).put(fall(s.sr, 2.4), 8, { g: 0.2, wet: 0.2 }).drums([['........8.8.88aa', (sr, v, k) => snare(sr, v, k), 0.7, 0, 0.15]], { on: [15, 16] });
});

song('trap', 'Night city', 'ട്രാപ്പ്', 'dance', 140, 16, { seed: 63, room: { t60: 2, damp: 4200 }, delay: [0.75, 0.35], glue: 1.7 }, (s) => {
  const c = s.chords('C#m | A | F#m | G#m'), bells = tune(73, MINOR, 0.5, `5 . 5 3 . 5 . 6 | 5 . 3 . 1 . . . | 6 . 6 4 . 6 . 1' | 7 . 5 . 2 . 3 2 | 5 . 5 3 . 5 . 6 | 5 . 3 . 1 . 3 5 | 1' . 1' 6 . 4 . 6 | 5 . . . 2 . . . | `.repeat(2));
  s.play((sr, f, sec, v) => fmBell(sr, f, sec, 0.7 * (v ?? 1), 1.41), bells, { g: 0.95, ring: 1.1, wet: 0.35, echo: 0.25, lp: 5200 }).play(keys, bells, { g: 0.6, oct: -1, wet: 0.35, on: [4, 8, 12, 16], pan: -0.2 });
  s.bass(deep(1), c, 'R--R--R- | R--..R-8 | R--R--R- | R--.....', { g: 1.1, low: 32, wet: 0, late: 0 }).play(deep(2), tune(32, MINOR, 0.5, `${'. . . . . . . . | '.repeat(3)} . . . . . 1 - - | `.repeat(4)), { g: 1, wet: 0, late: 0 });
  s.pad(half(choir(VOWEL.o, 0.3)), c, { g: 0.5, mid: 61, on: [8, 16], wet: 0.4 }).comp(half(strings(0.02, 0.12, 1.3)), c, '9..8..8.', { g: 0.6, mid: 66, len: 0.4, on: [4, 8, 12, 16], wet: 0.25, pan: 0.2 }).pad(half(strings(0.4, 0.6, 0.6)), c, { g: 0.36, mid: 57, on: [0, 4, 8, 12], wet: 0.35 });
  s.line(synthLead({ glide: 0.09, vib: [5, 0.2, 0.3] }, SQUARE, 1700), tune(73, MINOR, 0.5, `1' - - - 7 - 5 - | 3 - - - 5 - - - | 4 - - - 6 - 4 - | 5 - - - 2 - - . | `.repeat(2), 32), { g: 0.62, wet: 0.3, echo: 0.25, pan: 0.1 });
  s.drums([
    ['9.....8.....7... | 9.........8...6. | 9.....8.....7... | 9.........8.....', punch, 1.2, 0, 0.02], ['........9.......', crack, 0.85, 0, 0.16], ['........9....... | ........9.....77', clap, 0.62, 0.1, 0.22],
    ['7.5.7.5.7.5.7.5. | 7.5.7.a.7.5.b.5. | 7.5.7.5.7.5.7.5. | 7.5.a.5.7.5.c.a.', hat, 0.44, 0.2], ['..............7. | ................', open, 0.4, -0.25],
  ]).drums([['...5.....5.....5 | ...5.....5..5...', rim, 0.4, -0.5, 0.2]], { on: [4, 16] }).drums([['5454545454545454', shaker, 0.24, -0.4]], { on: [8, 16] });
  s.drums([[one, crash, 0.34, 0, 0.25]], { on: [0, 1, 8, 9] }).put(swell(s.sr, 1.6), 8 - 1.6 / (s.beat * 4), { g: 0.24, wet: 0.2 }).put(hey(s.sr, 1, 2), 7.5, { g: 0.5, wet: 0.5 }).put(boom(s.sr), 0, { g: 0.4, wet: 0.2 });
});

song('afro', 'Afro groove', 'ആഫ്രോ ഗ്രൂവ്', 'dance', 110, 16, { swing: 0.12, unit: 0.25, seed: 64, room: { t60: 1.2, damp: 5000 }, delay: [0.75, 0.32], glue: 1.4 }, (s) => {
  const c = s.chords('Bm7 | D | F#m7 | E'), riff = tune(71, MINOR, 0.25, `5 . . 3 . . 4 . 3 . 1 . . 3 . . | 5 . . 3 . . 4 . 5 . 7 . . 5 . . | 5 . . 4 . . 2 . 4 . 5 . . 7 . . | 4 . . 4 . . #6 . 4 . 1' . . 4 . . | `.repeat(4)), chant = tune(59, MINOR, 0.5, `1 3 4 5 - 4 3 - | . . 5 4 3 - 1 . | 2 4 5 7 - 5 4 - | . . 4 - #6, - . . | `.repeat(4));
  s.play(kalimba, riff, { g: 0.95, ring: 0.9, wet: 0.18, echo: 0.15, pan: 0.15 }).bass((sr, f, sec, v, k) => logDrum(sr, f, sec, v, k), c, 'R--R--R...5-R-8-', { g: 0.86, step: 0.25, low: 35, wet: 0.03 });
  s.comp(nylon, c, '...7..6....7..6.', { g: 0.62, step: 0.25, mid: 66, n: 3, len: 0.3, strum: 0.006, pan: -0.4 }).play(muted, tune(83, MINOR, 0.25, `. . 1 . 3 . . 1 . . 3 . 4 . . . | . . 3 . 5 . . 3 . . 4 . 3 . . . | . . 2 . 4 . . 2 . . 4 . 5 . . . | . . 1 . 4 . . 1 . . 4 . #6, . . . | `.repeat(4)), { g: 0.55, on: [4, 16], pan: 0.45, wet: 0.12, echo: 0.2 });
  s.line(crew(7), chant, { g: 0.95, wet: 0.28, on: [4, 8, 12, 16] }).line(crew(3, {}, 1.12), chant, { g: 0.42, oct: 1, wet: 0.35, on: [12, 16] }).line(flute({ att: 0.04 }, 1.2), tune(83, MINOR, 0.5, `5 - - 4 5 - 3 - | 3 - - - . 1 3 4 | 5 - - 4 2 - 4 - | 4 - - - . . . .`, 32), { g: 0.85, wet: 0.3, echo: 0.2, pan: -0.15 }).pad(half(softPad), c, { g: 0.42, mid: 62, on: [8, 16], wet: 0.3 });
  s.drums([
    ['9...5.9...9.5...', (sr, v, k) => kick(sr, v, k, { t60: 0.32 }), 1.1, 0, 0.02], ['...8..8....8..8. | ...8..8....8..86', rim, 0.62, 0.05, 0.15], ['6475647564756475', shaker, 0.36, 0.4],
    ['..6..7....6..7.. | ..6..7....6..7.6', (sr, v, k) => hand(sr, 300, v, k), 0.6, -0.35, 0.12], ['7......5.7......', (sr, v, k) => hand(sr, 196, v, k), 0.6, -0.2, 0.12],
  ]).drums([['....8.......8...', clap, 0.6, 0, 0.2], ['7..7..7...7.7...', cowbell, 0.2, 0.5, 0.15]], { on: [4, 8, 12, 16] }).drums([['..............77', (sr, v, k) => tom(sr, 130, v, k, 0.3), 0.6]], { on: [3, 4, 7, 8, 11, 12, 15, 16] });
  s.drums([[one, crash, 0.26, 0, 0.2]], { on: [4, 5, 12, 13] });
});

song('hiphop', 'Street beat', 'ഹിപ്-ഹോപ്പ്', 'dance', 90, 12, { swing: 0.3, unit: 0.25, seed: 65, room: { t60: 1, size: 0.8, damp: 4200 }, delay: [0.75, 0.3, 2600], glue: 1.7 }, (s) => {
  const c = s.chords('Dm9 | Dm9 | Gm9 | A7b9'), hook = tune(74, MINOR, 0.5, `1' . 7 5 . 4 5 . | 3 . 4 3 1 - . . | 4 . 5 6 . 5 4 . | 3 . 2 - #7, - . . | `.repeat(3));
  s.comp(ePiano, c, '8..6..7.', { g: 0.72, mid: 62, n: 4, len: 1.2, wet: 0.15, lp: 3600 }).bass(upright, c, 'R-.R5-7. | R-.r..5n', { g: 1.05, low: 33, wet: 0.02 });
  s.line(flute({ att: 0.035, vib: [5.4, 0.22, 0.15] }, 1.6), hook, { g: 0.95, wet: 0.2, echo: 0.2, lp: 6000, on: [0, 4, 8, 12] }).line(synthLead({ glide: 0.05 }, SAW, 2200), hook, { g: 0.6, oct: -1, wet: 0.2, echo: 0.15, on: [4, 8], pan: 0.15 });
  s.pad(half(strings(0.12, 0.3)), c, { g: 0.36, mid: 69, on: [4, 12], wet: 0.3 }).play(half(strings(0.08, 0.25, 1.2)), tune(74, MINOR, 0.5, `1 - - - - - 7, - | 5, - - - - - . . | 6, - - - 4, - 6, - | #7, - - - 2 - - . | `.repeat(3)), { g: 0.72, on: [4, 12], wet: 0.3, pan: -0.25 });
  s.comp(brass(0.03, 0.1), c, '9..7.... | ......89 | 9..7.... | ....8.9.', { g: 0.8, mid: 64, len: 0.35, on: [8, 12], wet: 0.2 }).drums([['........9.......', hey, 0.5, 0, 0.25]], { on: [9, 10, 11, 12] });
  s.drums([['9.....7...9..... | 9......79.7.....', (sr, v, k) => kick(sr, v, k, { f: 54, t60: 0.34, k: 2.4, click: 0.8 }), 1.35, 0, 0.03], ['....9.......9... | ....9..4.4..9..3', (sr, v, k) => snare(sr, v, k, { f: 196, t: 0.17, tone: 4200 }), 1, 0, 0.12], ['8.6.8.6.8.6.8.6a | 8.6.8.6.8.6a8.6.', hat, 0.4, 0.2]]);
  s.drums([[back, snap, 0.45, -0.2, 0.2], ['..5...5...5...5.', shaker, 0.32, -0.4]], { on: [4, 12] }).drums([['6.8.6.8.6.8.6.88', tambourine, 0.28, 0.45]], { on: [8, 12] }).bed((sr, sec) => dust(sr, sec, 9), { g: 0.16 });
});

song('dub', 'Bass quake', 'ഡബ്‌സ്റ്റെപ്പ്', 'dance', 140, 16, { seed: 66, room: { t60: 1.8, damp: 4600 }, delay: [0.75, 0.35], glue: 1.6 }, (s) => {
  // Four bars of build, the drop at bar 5 (6.86 seconds), and a new bass pattern at bar 13.
  const c = s.chords('Em | C | G | D | Em | Em | C | D | Em | Em | C | D | Em | G | C | D'), hz = 1 / s.beat, no = '. . . . . . . . | ', E = 40;
  const bars = (step: number, text: string) => tune(E - 12, MINOR, step, no.repeat(step === 0.5 ? 4 : 0) + text);
  s.play(pluckSynth, tune(76, MINOR, 0.5, `1 . 5 . 3 . 5 4 | 3 . 5 . 1 . 3 . | 5 . 3 . 2 . 3 5 | 4 . 2 . 7, . . .`), { g: 0.8, wet: 0.25, echo: 0.3 }).pad(half(superSaw), c, { g: 0.5, mid: 64, on: [0, 4], cut: ramp(700, 6500, 0.4, 3.6), wet: 0.3 }).bass(half(deep(1)), c, 'R-------', { g: 0.7, low: 31, on: [0, 4] });
  // Each speed of the wobble is its own voice, so the rhythm of the bass comes from handing the notes around.
  s.play(half(wobble(hz * 2)), bars(0.5, `1 - . . . . . . | 1 - . . . . 3 - | 6 - . . . . . . | 7 - . . . . . . | 1 - . . . . . . | 1 - . . . . 3 - | 6 - . . . . . . | 7 - . . . . . . | 1 - - - . . . . | 3 - - - . . . . | 6 - - - . . . . | 7 - - - . . . .`), { g: 0.7, wet: 0.05, late: 0 });
  s.play(half(wobble(hz * 3, 4200)), bars(0.5, `. . . . . 1 - - | . . . . . . . . | . . . . . 6 - - | . . . . . . . . | . . . . . 1 - - | . . . . . . . . | . . . . . 6 - - | . . . . . . . . | . . . . . 1 1 1 | . . . . . 3 3 3 | . . . . . 6 6 6 | . . . . . . . .`), { g: 1.05, wet: 0.05, late: 0 });
  s.play(half(wobble(hz * 4, 5200)), bars(0.5, `. . . . . . . . | . . . . 1' - . . | . . . . . . . . | . . . . 7 - 2 - | . . . . . . . . | . . . . 1' - . . | . . . . . . . . | . . . . 7 - 2 - | . . . . . . . . | . . . . . . . . | . . . . . . . . | . . . . 7 - 7 2`), { g: 1.05, wet: 0.05, late: 0 });
  s.play(half(growl), bars(0.5, `. . 1' . . . . . | . . 1' . . . . . | . . 3' . . . . . | . . 4' . . . . . | . . 1' . . . . . | . . 1' . . . . . | . . 3' . . . . . | . . 4' . . . . .`), { g: 1.35, wet: 0.1, late: 0 });
  s.line(synthLead({ glide: 0.06 }, SAW, 4200), tune(76, MINOR, 0.5, `5 - - - 4 - 3 - | 1 - - - . . . . | 3 - - - 5 - 3 - | 2 - - - . . . . | 5 - - - 4 - 3 - | 3 - - - . . . . | 1' - - - 7 - 5 - | 4 - - - 2 - . .`, 32), { g: 0.62, wet: 0.35, echo: 0.3 }).pad(half(superSaw), c, { g: 0.5, mid: 66, on: [8, 16], wet: 0.25, lp: 5000 });
  s.drums([['9............... | ..........9.....', punch, 1.2, 0, 0.02], ['........9.......', crack, 0.85, 0, 0.2], ['7.5.7.5.7.5.7.5.', hat, 0.3, 0.2]], { on: [0, 3] }).drums([['7.7.7.7.7777aaaa', (sr, v, k) => snare(sr, v, k, { t: 0.12 }), 0.75, 0, 0.2]], { on: [3, 4], dyn: ramp(0.6, 1, 3, 3.9) }).put(riser(s.sr, s.beat * 8 - 0.05, 165), 2, { g: 0.3, wet: 0.2 });
  s.drums([['9............... | 9.........8..... | 9............... | 9.....8...8.....', punch, 1.45, 0, 0.02], ['........9.......', crack, 1.15, 0, 0.18], ['........9.......', clap, 0.7, 0, 0.25], ['7.5.7.5.7.5.7.b. | 7.5.7.5.7.5.a.5.', hat, 0.36, 0.2]], { on: [4, 16] }).drums([['....7.......7...', open, 0.4, -0.2]], { on: [8, 16] });
  s.drums([[one, crash, 0.42, 0, 0.25]], { on: [0, 1, 4, 5, 8, 9, 12, 13] }).put(boom(s.sr), 4, { g: 0.7, wet: 0.2 }).put(fall(s.sr, 1.6), 4, { g: 0.2 });
});

song('synth', 'Neon drive', 'റെട്രോ സിന്ത്', 'dance', 100, 12, { seed: 67, room: { t60: 2, damp: 5200 }, delay: [0.75, 0.38], glue: 1.25 }, (s) => {
  const c = s.chords('Am | F | C | G | Am | F | Dm | E | F | G | Am | E'), toms = (sr: number, v: number, k: number): Buf => tom(sr, [196, 147, 110][k % 3], v, k, 0.45);
  const lead = tune(69, MINOR, 0.5, `5 - - 3 4 - 5 - | 6 - 5 3 1 - - - | 5 - - 3 4 - 5 - | 4 - - 2 2 - . . | 5 - - 3 4 - 5 - | 1' - 7 6 5 - 3 - | 4 - 3 4 6 - 4 - | 3 - 2 1 #7, - . . | 1' - - 6 1' - 3' - | 2' - - 7 2' - - - | 3' - 2' 1' 5 - 6 7 | #7 - - - 2 - . .`);
  s.pump('9.......9.......', 0.5, 0.14).line(synthLead({ glide: 0.07, vib: [5.2, 0.24, 0.2] }, SAW, 3600), lead, { g: 0.92, wet: 0.25, echo: 0.28 }).line(synthLead({ glide: 0.07 }, SQUARE, 2600), lead, { g: 0.42, oct: 1, wet: 0.3, echo: 0.2, on: [8, 12] });
  s.bass(synthBass({ cut: 300, peak: 2200, decay: 0.1 }), c, 'R.RR8.R.R.RR8.R8', { g: 0.48, step: 0.25, low: 33, len: 0.22, duck: 0.45, wet: 0.03 }).pad(pad, c, { g: 0.62, mid: 62, n: 4, wet: 0.3, duck: 0.4 });
  s.arp(pluckSynth, c, '0123210301232103', { g: 0.5, step: 0.25, mid: 72, n: 3, pan: 0.35, wet: 0.2, echo: 0.3, duck: 0.4, on: [4, 12] }).comp(half(superSaw), c, '9--9---- | 9--9--9-', { g: 0.5, mid: 67, len: 0.6, on: [8, 12], wet: 0.2, pan: -0.2 });
  s.drums([['9.......9.8..... | 9.......9.....7.', punch, 1.2, 0, 0.03], [back, gated, 0.95, 0, 0.25], ['7.5.7.5.7.5.7.5.', hat, 0.34, 0.2]]).drums([['............98a9', toms, 0.85, -0.2, 0.25]], { on: [3, 4, 7, 8, 11, 12] }).drums([['5464546454645464', shaker, 0.24, -0.4]], { on: [4, 12] }).drums([[one, crash, 0.34, 0, 0.25]], { on: [0, 1, 4, 5, 8, 9] });
  s.play((sr, f, sec, v) => fmBell(sr, f, sec, 0.8 * (v ?? 1), 3.5), tune(81, MINOR, 0.5, `. . . . . . . . | . . . . . . . . | . . . . . . . . | . . . . . . 2 5 | . . . . . . . . | . . . . . . . . | . . . . . . . . | . . . . . . #7 2'`), { g: 0.4, ring: 1.4, wet: 0.5, echo: 0.4, pan: 0.3 });
});

song('party', 'Birthday party', 'പിറന്നാൾ പാർട്ടി', 'festive', 128, 16, { seed: 68, room: { t60: 1, size: 0.9, damp: 5600 }, delay: [0.75, 0.25], glue: 1.2 }, (s) => {
  const c = s.chords('C | Am | F | G | C | Am | F:2 G:2 | C | F | G | Em7 | Am | F | G | C:2 F:2 | G');
  const lead = tune(72, MAJOR, 0.5, `3 3 5 5 6 - 5 3 | 1' - 6 5 6 - . . | 6 6 1' 1' 6 - 4 6 | 5 - 4 3 2 - . . | 3 3 5 5 6 - 5 3 | 1' - 2' 1' 6 - . . | 4 6 1' 6 7 - 2' - | 1' - 1' - 1' - . .
    | 1' - 1' 6 4 - 6 - | 2' - 2' 7 5 - - . | 7 - 7 5 3 - 5 - | 1' - - 7 6 - . . | 6 1' 6 4 6 - 1' - | 7 2' 7 5 7 - 2' - | 3' - 2' 1' 1' - 6 - | 5 - 5 6 7 - . .`);
  s.pump(four, 0.5, 0.11).play(squareLead, lead, { g: 0.88, wet: 0.14, echo: 0.12 }).play(glock, lead, { g: 0.36, oct: 1, ring: 0.8, wet: 0.2, pan: 0.3 }).line(crew(8), lead, { g: 0.58, oct: -1, wet: 0.25, on: [8, 16] });
  s.comp(brass(0.03, 0.1), c, '9..8.... | 9..8..88', { g: 0.8, mid: 67, len: 0.4, wet: 0.18, on: [4, 16], pan: -0.15 }).comp(keys, c, '.8.8.8.8', { g: 0.6, mid: 64, len: 0.35, pan: 0.25, duck: 0.4 }).bass(synthBass({ cut: 340, peak: 2000 }), c, 'R8R8R8R5', { g: 0.5, low: 31, len: 0.36, duck: 0.4, wet: 0.02 });
  s.drums([[four, punch, 1.15, 0, 0.02], [back, clap, 0.85, 0, 0.18], ['..8...8...8...8.', open, 0.38, 0.2], ['6.7.6.7.6.7.6.77', tambourine, 0.3, -0.4]]).drums([['................ | ............9...', hey, 0.62, 0, 0.2]], { on: [2, 8, 10, 16] }).drums([[one, crash, 0.34, 0, 0.2]], { on: [0, 1, 8, 9] });
  s.drums([['7..7..7..7..7.7.', cowbell, 0.2, 0.45]], { on: [8, 16] }).drums([['8...8...8.8.8888', (sr, v, k) => snare(sr, v, k), 0.6]], { on: [7, 8, 15, 16] }).pad(half(strings(0.1, 0.3)), c, { g: 0.42, mid: 72, on: [8, 16], wet: 0.25, duck: 0.5 });
});
