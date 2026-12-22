/** Effects about people and play: cartoon and comedy sounds, crowds, bodies and sports. */
import type { Stereo } from '../types';
import { add, amp, bp, buf, burst, clamp, coarse, cycle, drive, each, env, glide, hp, lp, midi, mix, modes, noise, perc, play, points, put, rng, room, stereo, sum, tone, varispeed, wander, wide, type Buf, type Mode } from '../synth';
import { clap, cymbal, glock, kick, snare, thump, tom, woodblock, xylo } from '../drums';
import { brass, pizz, strings, horn, type Note } from '../tuned';
import { air, babble, blow, book, fold, pool, pulse, shards, shout, snippet, strokes, throat, VOWEL } from './kit';

const { list, group, s } = book();
export const FUN = list;
const small = { t60: 0.45, size: 0.45, damp: 5000, low: 250 };

/* ------------------------------------------------------------------ cartoon */
group('cartoon', { loud: -15 });

s('boing', 'Boing', 'ബോയിങ്ങ്', (sr) => {
  // A flat spring by the mouth: one steady buzz, its colour swinging faster as it settles.
  const d = 1.1, x = play(sr, d, cycle(sr, 180, (k) => 0.5 / k ** 0.55), (t) => 158 * (1 + 0.16 * Math.exp(-t / 0.05)));
  const c = (t: number): number => 1150 * 2 ** (1.15 * Math.exp(-t / 0.5) * Math.sin(6.2832 * (8.5 * t + 3.6 * t * t)));
  const y = put(bp(x.slice(), sr, c, 5), bp(x, sr, (t) => c(t) * 2.4, 6), 0, 0.45);
  return room(env(y, sr, 0, [0.002, 1], [d - 0.01, 0, -3.5]), sr, 0.1, small);
});
s('spring', 'Spring', 'സ്പ്രിങ്', (sr) => {
  const d = 1.3, f = (t: number): number => 330 * (1 - 0.18 * (t / d)) * (1 + 0.3 * Math.exp(-t / 0.42) * Math.sin(6.2832 * (24 * t - 5 * t * t)));
  const y = env(put(tone(sr, d, f), tone(sr, d, (t) => f(t) * 2.7), 0, 0.4), sr, 0, [0.002, 1], [d - 0.01, 0, -3.5]);
  return room(put(y, burst(sr, 501, 2600, 0.7, 0.008), 0, 0.8), sr, 0.16, { t60: 0.9, size: 0.6 });
});
s('slide-up', 'Slide whistle up', 'മുകളിലേക്കൊരു ചൂളം', (sr) => env(blow(sr, 0.75, (t) => glide(480, 1750, 0.68, 0.5)(t) * (1 + 0.012 * Math.sin(38 * t)), { breath: 0.07, seed: 502 }), sr, 0, [0.02, 1], [0.1, 0.55, -1], [0.54, 0.62], [0.08, 0]));
s('slide-down', 'Slide whistle down', 'താഴേക്കൊരു ചൂളം', (sr) => env(blow(sr, 0.85, (t) => glide(1750, 430, 0.78, 0.4)(t) * (1 + 0.012 * Math.sin(38 * t)), { breath: 0.07, seed: 503 }), sr, 0, [0.02, 1], [0.1, 0.55, -1], [0.6, 0.45], [0.12, 0]));
s('squeak', 'Squeaky toy', 'കീ കീ കളിപ്പാവ', (sr) => {
  const one = (d: number, a: number, b: number, c: number, seed: number): Buf => { const f = points([[0, a], [d * 0.35, b], [d, c]], true); return env(put(put(tone(sr, d, f), tone(sr, d, (t) => f(t) * 2), 0, 0.5), bp(noise(sr, d, seed), sr, f, 4), 0, 0.5), sr, 0, [0.012, 1], [d - 0.05, 0.8], [0.035, 0]); };
  return room(sum(sr, 0.6, [one(0.15, 900, 1750, 1500, 504)], [one(0.2, 1300, 1450, 780, 505), 0.19, 0.85]), sr, 0.08, small);
});
s('splat', 'Splat', 'പ്ലച്ച്', (sr) => {
  const y = stereo(sr, 0.8), r = rng(506);
  add(y, sum(sr, 0.4, [perc(lp(noise(sr, 0.3, 507), sr, glide(4200, 300, 0.12, -2), 1.4), sr, 0.001, 0.2, -5), 0, 2.2], [thump(sr, 82, 0.12, 0.9), 0, 0.9], [perc(bp(noise(sr, 0.2, 508), sr, glide(1900, 520, 0.15), 3), sr, 0.004, 0.17), 0.01, 1.8]));
  for (let i = 0; i < 16; i++) { const t = 0.05 + 0.5 * r() ** 1.5, f = 500 + 900 * r(); add(y, perc(tone(sr, 0.05, glide(f, f * 2.2, 0.03)), sr, 0.002, 0.04), t * sr, 0.35 * r() * (1 - t), r() * 1.4 - 0.7); }
  return y;
});
s('plop', 'Plop', 'പ്ലോപ്പ്', (sr) => room(sum(sr, 0.5, [burst(sr, 510, 1500, 0.6, 0.012), 0, 0.6], [perc(tone(sr, 0.16, (t) => 300 + 950 * Math.min(1, t / 0.11) ** 2.2), sr, 0.004, 0.14, -3), 0.03], [perc(tone(sr, 0.07, glide(700, 1500, 0.05)), sr, 0.002, 0.055), 0.17, 0.3]), sr, 0.22, { t60: 0.8, size: 0.6 }));
s('bonk', 'Bonk', 'തലയ്ക്കൊരു കൊട്ട്', (sr) => {
  const y = modes(sr, 0.4, [[392, 1, 0.16], [608, 0.7, 0.11], [1010, 0.5, 0.07], [1690, 0.35, 0.045], [2600, 0.2, 0.025]]); put(y, burst(sr, 511, 1800, 0.7, 0.007), 0, 1.4); put(y, thump(sr, 120, 0.08, 0.6), 0, 0.6);
  return room(put(y, amp(perc(tone(sr, 0.4, glide(900, 640, 0.3)), sr, 0.01, 0.36), sr, pulse(17, 11, 0.4, 0.8)), 0.02 * sr, 0.12), sr, 0.12, small);
});
s('zip', 'Zip away', 'സൂന്ന് പോക്ക്', (sr) => { const y = air(sr, { dur: 0.36, peak: 0.7, f: [500, 4800, 6200], q: 2, low: 0, hiss: 0.5, seed: 512, pan: [-0.4, 0.8], curve: [2, -2] }); return add(y, env(lp(tone(sr, 0.33, glide(180, 1900, 0.3, 0.8), 'saw'), sr, glide(900, 6000, 0.3)), sr, 0, [0.02, 0.5], [0.24, 0.6], [0.06, 0]), 0, 0.6, 0.2); });
s('zipper', 'Zipper', 'സിബ്ബ് വലിക്കൽ', (sr) => { const teeth = pool(8, (i) => sum(sr, 0.02, [burst(sr, 514 + i, 3300 + 160 * i, 1, 0.003)], [modes(sr, 0.015, [[1750 + 40 * i, 0.4, 0.008]])])); return put(strokes(sr, 0.5, (t) => 70 + 230 * Math.sin(Math.min(1, t / 0.42) * 1.4), teeth, (t) => 0.5 + 0.7 * t, { jitter: 0.08 }), burst(sr, 525, 1500, 0.8, 0.012), 0.49 * sr, 1.1); });
s('wobble', 'Wobble', 'ആട്ടം', (sr) => { const d = 1.4, f = (t: number): number => 210 * (1 + 0.24 * Math.exp(-t / 0.7) * Math.sin(6.2832 * 6.3 * t)), x = put(tone(sr, d, f), tone(sr, d, f, 'saw'), 0, 0.35); return room(env(lp(x, sr, (t) => 900 + 700 * Math.sin(6.2832 * 6.3 * t + 0.6)), sr, 0, [0.02, 1], [d - 0.03, 0, -1.6]), sr, 0.12, small); });
s('run', 'Cartoon run', 'ഓടെടാ ഓട്ടം', (sr) => {
  const y = stereo(sr, 1.7), step = pool(6, (i) => put(tom(sr, i % 2 ? 330 : 262, 0.7, i, 0.09), woodblock(sr, 0.8, i, i % 2 ? 980 : 760), 0, 0.5));
  add(y, strokes(sr, 1.05, (t) => 9 + 13 * t, step, (t) => 0.6 + 0.4 * t), 0, 1, -0.2); add(y, air(sr, { dur: 0.45, peak: 0.35, f: [900, 4200, 1500], q: 1.6, low: 0, hiss: 0.4, seed: 527, pan: [-0.1, 0.9] }), 1.02 * sr, 1.1); add(y, perc(tone(sr, 0.25, glide(420, 1900, 0.22)), sr, 0.02, 0.22, -2), 1.03 * sr, 0.35, 0.3);
  return room(y, sr, 0.1, small);
});
s('ruler', 'Ruler twang', 'സ്കെയിൽ വിറയൽ', (sr) => {
  // The free end gets shorter as the ruler is pulled in, so the buzz climbs.
  const f = (t: number): number => 52 * 4.2 ** Math.min(1, t / 0.75), slap = pool(3, (i) => sum(sr, 0.03, [modes(sr, 0.025, [[310 + 20 * i, 1, 0.012], [860, 0.6, 0.008], [1900, 0.4, 0.005]])], [burst(sr, 530 + i, 2400, 0.7, 0.003), 0, 0.5]));
  return room(put(strokes(sr, 0.85, f, slap, (t) => Math.exp(-t / 0.42), { jitter: 0 }), env(tone(sr, 0.85, f, 'tri'), sr, 0, [0.004, 0.7], [0.8, 0, -3])), sr, 0.1, small);
});
s('cork', 'Cork pop', 'കോർക്ക് തുറക്കൽ', (sr) => room(sum(sr, 0.6, [env(amp(tone(sr, 0.12, glide(420, 980, 0.12)), sr, wander(535, 60)), sr, 0, [0.1, 0.25], [0.015, 0]), 0, 0.6], [perc(tone(sr, 0.12, glide(260, 760, 0.05)), sr, 0.001, 0.09, -4), 0.12, 1.2], [burst(sr, 536, 1100, 0.6, 0.014), 0.12, 1.6], [env(hp(noise(sr, 0.35, 537), sr, 4200), sr, 0, [0.02, 0.25], [0.3, 0, -3]), 0.14]), sr, 0.16, { t60: 0.6, size: 0.6 }));
s('blink', 'Blink', 'കണ്ണുചിമ്മൽ', (sr) => room(sum(sr, 0.5, [xylo(sr, midi(93), 0.4, 0.8, 1)], [xylo(sr, midi(98), 0.4, 1, 2), 0.095]), sr, 0.1, small));
s('bubbles', 'Bubbles', 'കുമിളകൾ', (sr) => {
  const y = stereo(sr, 2), r = rng(540);
  for (let t = 0; t < 1.75;) { const f = 420 * 3.6 ** r(), d = 0.03 + 0.05 * r(); add(y, perc(tone(sr, d * 1.4, glide(f, f * (1.5 + 0.6 * r()), d)), sr, 0.003, d, -3), t * sr, (0.4 + 0.6 * r()) * (500 / f) ** 0.3, r() * 1.5 - 0.75); t += 0.018 + 0.07 * r() ** 2; }
  return room(y, sr, 0.14, small);
});
s('fall', 'Long fall', 'താഴേക്കൊരു വീഴ്ച', (sr) => {
  const y = stereo(sr, 2.6); add(y, env(blow(sr, 1.75, (t) => glide(2300, 420, 1.7, 0.6)(t) * (1 + 0.006 * Math.sin(44 * t)), { breath: 0.05, seed: 545 }), sr, 0, [0.12, 1], [1.4, 0.55], [0.2, 0]), 0, 0.75);
  add(y, sum(sr, 0.6, [thump(sr, 55, 0.3, 1.3, 2.2)], [perc(lp(noise(sr, 0.4, 546, 'pink'), sr, glide(3200, 300, 0.2)), sr, 0.002, 0.3), 0, 2], [thump(sr, 80, 0.12), 0.17, 0.3]), 1.86 * sr, 1.1);
  return room(y, sr, 0.14, small);
});
s('tiptoe', 'Tiptoe', 'പതുങ്ങിനടപ്പ്', (sr) => { const y = stereo(sr, 2.6); [48, 51, 50, 53, 51, 54, 53, 47].forEach((m, i) => { add(y, pizz(sr, midi(m), 0.3, 0.8 + 0.2 * (i % 2), i), i * 0.27 * sr, 1, i % 2 ? 0.25 : -0.25); if (i % 2) add(y, pizz(sr, midi(m + 12), 0.2, 0.6, i + 9), i * 0.27 * sr, 0.4, 0.25); }); return room(y, sr, 0.2, { t60: 0.9, low: 100 }); });
s('dizzy', 'Dizzy', 'തലകറക്കം', (sr) => {
  const y = stereo(sr, 2.6), r = rng(550), f = (t: number): number => 760 * (1 + 0.22 * Math.sin(6.2832 * 2.6 * t)) * (1 + 0.03 * Math.sin(6.2832 * 17 * t));
  add(y, env(put(tone(sr, 2.4, f), tone(sr, 2.4, (t) => f(t) * 2), 0, 0.12), sr, 0, [0.15, 0.55], [1.7, 0.5], [0.5, 0])); for (let i = 0; i < 9; i++) { const a = 2500 + 1300 * r(), x = tone(sr, 0.09, (t) => a * (1 + 0.35 * Math.sin(6.2832 * 13 * t))); add(y, env(x, sr, 0, [0.015, 1], [0.07, 0]), (0.1 + i * 0.25) * sr, 0.4, Math.sin(i * 1.4) * 0.9); }
  return room(y, sr, 0.18, small);
});
s('idea', 'Bright idea', 'ഐഡിയ!', (sr) => room(mix(sr, 1.6, [glock(sr, midi(96), 1.5, 1, 1), 0, 1], [glock(sr, midi(100), 1.5, 0.8, 2), 0.004, 0.5, 0.2], [shards(sr, 12, 0.4, 12, { lo: 5000, hi: 10000, ring: 0.12, late: 1 }), 0.03, 0.12], [burst(sr, 555, 2400, 0.7, 0.006), 0, 0.5]), sr, 0.28, { t60: 1.3, low: 500 }));

/* ------------------------------------------------------------------ comedy */
group('comedy', { loud: -14 });

s('sad-trombone', 'Sad trombone', 'പാവം ട്രോംബോൺ', (sr) => {
  // Three short sighs and one long one that sags and shakes, a hand over the bell on each.
  const n: Note[] = [[57, 0, 0.36], [56, 0.42, 0.36], [55, 0.84, 0.36], [54, 1.26, 1.35]].map(([m, t, d]) => ({ m, t, d, v: 0.9 })), x = horn({ scoop: 1, att: 0.05, vib: [5.4, 0.75, 0.35], dip: 0.8 }, 1.1)(sr, n) as Buf;
  const wah = (t: number): number => { const k = [...n].reverse().find((o) => t >= o.t) ?? n[0], a = (t - k.t) / Math.min(0.5, k.d); return 420 + 1500 * Math.sin(Math.PI * clamp(a, 0, 1)) ** 0.7 + (k === n[3] ? 380 * Math.sin(6.2832 * 5.4 * (t - k.t)) * clamp((t - k.t - 0.4) * 2, 0, 1) : 0); };
  return room(put(bp(x.slice(), sr, wah, 1.3), lp(x, sr, 700), 0, 0.5), sr, 0.2, { t60: 0.9 });
});
s('ba-dum-tss', 'Ba-dum-tss', 'ബ ദും ടിസ്സ്', (sr) => room(mix(sr, 2.1, [tom(sr, 196, 0.8, 1, 0.3), 0, 0.8, -0.3], [snare(sr, 0.5, 2, { f: 190 }), 0, 0.35, -0.2], [tom(sr, 131, 0.9, 3, 0.4), 0.17, 0.95, 0.25], [kick(sr, 1, 4), 0.42, 0.9], [cymbal(sr, 1.6, 6), 0.42, 0.75, 0.3], [snare(sr, 0.9, 5), 0.42, 0.45]), sr, 0.16, { t60: 0.7 }));
s('drum-roll', 'Drum roll', 'ഡ്രം റോൾ', (sr) => {
  const y = stereo(sr, 4.2), r = rng(560), tap = pool(9, (i) => snare(sr, 0.5 + 0.05 * i, i, { f: 205, t: 0.12, tone: 4600 }));
  for (let i = 0; i < 78; i++) { const x = i / 78; add(y, tap(Math.floor(r() * 9)), (i * 0.033 + r() * 0.003) * sr, (0.3 + 0.5 * x) * (i % 2 ? 0.85 : 1), i % 2 ? 0.15 : -0.15); }
  add(y, cymbal(sr, 1.5, 7), 2.62 * sr, 0.7, 0.2); add(y, kick(sr, 1, 2), 2.62 * sr, 0.95); add(y, snare(sr, 1, 3), 2.62 * sr, 0.6);
  return room(y, sr, 0.18, { t60: 0.9 });
});
s('record-scratch', 'Record scratch', 'റെക്കോഡ് സ്ക്രാച്ച്', (sr) => {
  const moves = points([[0, 1], [0.05, 3.4], [0.1, 0], [0.16, -5.2], [0.25, -1], [0.29, 0], [0.34, 5.5], [0.42, 0.6], [0.47, -3.2], [0.62, 0]]), src = snippet(sr, 1.44), x = varispeed(src, sr, 0.62, moves, 0.3);
  put(x, amp(bp(noise(sr, 0.62, 565), sr, (t) => 500 + 620 * Math.abs(moves(t)), 1.6), sr, (t) => 0.5 * Math.min(1, Math.abs(moves(t)) / 3)));
  return env(hp(x, sr, 260), sr, 0, [0.004, 1], [0.55, 1], [0.05, 0]);
});
s('wrong', 'Wrong answer', 'തെറ്റ്!', (sr) => { const d = 0.75, y = stereo(sr, d); for (const [f, p] of [[116.5, -0.4], [118, 0.4], [155.6, 0]]) add(y, tone(sr, d, f, 'saw'), 0, 0.4, p); return room(drive(each(y, (c) => env(lp(c, sr, 2600), sr, 0, [0.004, 1], [d - 0.05, 0.95], [0.04, 0])), 1.6), sr, 0.1, small); });
s('correct', 'Right answer', 'ശരിയുത്തരം', (sr) => { const y = stereo(sr, 1.6), a = modes(sr, 1.1, [[1319, 0.8, 0.9], [2640, 0.35, 0.5], [3620, 0.3, 0.35], [6900, 0.15, 0.15]]), b = modes(sr, 1.2, [[1760, 0.8, 1], [3520, 0.35, 0.5], [4840, 0.3, 0.35], [9100, 0.15, 0.15]]); add(y, a, 0, 0.8, -0.15); add(y, b, 0.12 * sr, 1, 0.15); add(y, a, 0.12 * sr, 0.3); return room(y, sr, 0.18, small); });
s('party-horn', 'Party horn', 'പീപ്പി', (sr) => {
  const d = 0.95, f = (t: number): number => points([[0, 300], [0.08, 430], [0.62, 455], [0.95, 250]])(t) * (1 + 0.012 * Math.sin(180 * t)), x = play(sr, d, cycle(sr, 460, (k) => 0.4 / k ** 0.4), f);
  const y = bp(x.slice(), sr, 1500, 1.4); put(y, bp(x, sr, 3100, 2), 0, 0.7); put(y, amp(bp(noise(sr, d, 570), sr, 2600, 0.7), sr, () => 0.16));
  return room(env(drive(y, 1.8), sr, 0, [0.02, 1], [0.72, 0.9], [0.2, 0, -1]), sr, 0.1, small);
});
s('dun-dun', 'Dramatic sting', 'ഡും ഡും ഡും!', (sr) => {
  const y = stereo(sr, 3.6), stab = (t: number, d: number, ms: number[], v: number): void => { ms.forEach((m, i) => { add(y, brass(0.03, 0.25, 1)(sr, midi(m), d, v, i), t * sr, 0.7, i * 0.3 - 0.4); add(y, coarse(sr, 2, (low) => strings(0.03, 0.3, 1.1)(low, midi(m + 12), d, v, i + 5)), t * sr, 0.5, 0.4 - i * 0.3); }); add(y, thump(sr, 49, 0.6, 1.2, 2), t * sr, 0.9 * v); };
  stab(0, 0.2, [38, 45, 50], 0.8); stab(0.42, 0.2, [38, 45, 50], 0.85); stab(0.84, 1.6, [35, 41, 44, 50, 53], 1); add(y, cymbal(sr, 2, 8, { lo: 220 }), 0.84 * sr, 0.3);
  return room(y, sr, 0.35, { t60: 1.8, low: 80 });
});
s('awkward', 'Awkward silence', 'ആരും ചിരിച്ചില്ല', (sr) => {
  const y = stereo(sr, 3.2), w = wander(576, 2), chirp = (t0: number, g: number): void => { for (let i = 0; i < 4; i++) add(y, env(put(tone(sr, 0.026, 4350), tone(sr, 0.026, 8700), 0, 0.15), sr, 0, [0.008, 1], [0.017, 0]), (t0 + i * 0.041) * sr, g, 0.25); };
  chirp(0.5, 0.8); chirp(1.45, 0.9); chirp(2.4, 0.8); add(y, each(wide(sr, 3.2, 575, 'pink'), (c) => env(amp(bp(c, sr, 520, 0.7), sr, (t) => 0.5 + 0.5 * w(t)), sr, 0, [0.5, 1], [2.2, 1], [0.5, 0])), 0, 0.12);
  return room(y, sr, 0.1, { t60: 0.8 });
}, { loud: -20 });
s('quack', 'Duck', 'താറാവ്', (sr) => {
  const y = stereo(sr, 1.5), q = (d: number, f: number, seed: number): Buf => env(throat(sr, d, (t) => f * (1.12 - 0.3 * (t / d)), [[900, 4, 1], [1550, 5, 0.9], [2700, 6, 0.5], [3900, 6, 0.25]], { slope: 0.25, rough: 0.55, breath: 0.12, seed }), sr, 0, [0.012, 1], [d * 0.6, 0.8], [d * 0.35, 0]);
  add(y, q(0.24, 250, 580), 0, 1); add(y, q(0.17, 235, 583), 0.34 * sr, 0.85); add(y, q(0.15, 225, 586), 0.57 * sr, 0.75); add(y, q(0.14, 215, 589), 0.78 * sr, 0.6);
  return room(y, sr, 0.08, small);
});
s('bulb-horn', 'Bulb horn', 'പോം പോം ഹോൺ', (sr) => {
  const honk = (d: number, a: number, b: number): Buf => { const f = points([[0, a * 0.88], [0.03, a], [d * 0.75, a * 0.99], [d, b]]), x = play(sr, d, cycle(sr, a, (k) => 0.4 / k ** 0.35), f); return env(drive(put(bp(x.slice(), sr, 780, 2.2), bp(x, sr, 1750, 3), 0, 0.8), 1.5), sr, 0, [0.012, 1], [d - 0.09, 0.9], [0.075, 0]); };
  return room(sum(sr, 0.9, [honk(0.2, 352, 300)], [honk(0.36, 330, 230), 0.26, 1]), sr, 0.1, small);
});
s('dishoom', 'Film punch', 'ഡിഷ്യൂം!', (sr) => {
  const y = stereo(sr, 1.7);
  add(y, drive(sum(sr, 0.4, [thump(sr, 74, 0.2, 2.2, 2.4)], [perc(bp(noise(sr, 0.12, 595), sr, 1500, 0.6), sr, 0.0005, 0.07, -4), 0, 2.6], [perc(bp(noise(sr, 0.06, 596), sr, 3600, 0.8), sr, 0.0004, 0.03), 0, 1.6]), 1.8), 0, 0.9);
  // The old studio echo turns the blow into a falling "shyoom".
  add(y, env(bp(put(noise(sr, 0.9, 597), tone(sr, 0.9, glide(620, 110, 0.7, -1), 'saw'), 0, 0.5), sr, glide(4300, 260, 0.75, -1.2), 2.2), sr, 0, [0.03, 1], [0.85, 0, -3]), 0.03 * sr, 1.2);
  return room(y, sr, 0.35, { t60: 1.3, size: 0.8, low: 90 });
});
s('fart', 'Rude noise', 'കീഴ്ശ്വാസം', (sr) => {
  const d = 0.85, w = wander(600, 17), f = (t: number): number => (88 + 26 * w(t)) * (1 - 0.32 * (t / d)) * (1 + 0.25 * Math.exp(-t / 0.04)), x = play(sr, d, cycle(sr, 130, (k) => 0.45 / k ** 0.25), f);
  const y = lp(put(bp(x.slice(), sr, 310, 1.2), bp(x, sr, 820, 1.6), 0, 0.6), sr, 1900); put(y, amp(bp(noise(sr, d, 601), sr, 700, 0.8), sr, (t) => 0.3 + 0.2 * w(t * 2)));
  return env(amp(drive(y, 2), sr, (t) => 0.8 + 0.3 * w(t * 1.6)), sr, 0, [0.02, 1], [0.6, 0.75], [0.2, 0]);
});

/* ------------------------------------------------------------------ crowd */
group('crowd', { loud: -15 });

/** Clapping by many hands. Each person has a tone and a pace, and nobody is quite in time. */
function hands(sr: number, sec: number, people: number, seed: number, level: (t: number) => number, sync = 0): Stereo {
  const r = rng(seed), y = stereo(sr, sec + 0.3), kinds = pool(20, (i) => { const x = clap(sr, 0.5 + 0.5 * r(), seed + i, 0.05 + 0.05 * r()); return lp(bp(x, sr, 900 + 1300 * r(), 0.6), sr, 5200 + 2500 * r()); });
  for (let p = 0; p < people; p++) {
    const pace = sync || 0.19 + 0.1 * r(), pan = r() * 1.7 - 0.85, far = 0.35 + 0.65 * r() ** 1.5, k = Math.floor(r() * 20);
    for (let t = sync ? 0.02 + r() * 0.03 : r() * 0.35; t < sec; t += pace * (sync ? 1 : 0.94 + 0.12 * r())) add(y, kinds(k + (r() < 0.3 ? 1 : 0)), (t + (sync ? r() * 0.022 : 0)) * sr, far * level(t) * (0.75 + 0.25 * r()), pan);
  }
  return y;
}
const arena = { t60: 1.5, size: 1.3, damp: 3800, low: 200 };
s('clap-small', 'Small applause', 'ചെറിയ കയ്യടി', (sr) => room(hands(sr, 2.6, 9, 610, (t) => clamp((2.7 - t) / 0.8, 0, 1)), sr, 0.16, { t60: 0.7 }));
s('applause', 'Big applause', 'നിറഞ്ഞ കയ്യടി', (sr) => { const y = hands(sr, 4.2, 58, 640, (t) => clamp(t / 0.5, 0.2, 1) * clamp((4.3 - t) / 1.4, 0, 1)); add(y, each(wide(sr, 4.2, 660), (c) => env(bp(c, sr, 1700, 0.5), sr, 0, [0.5, 1], [2.3, 1], [1.4, 0])), 0, 0.4); return room(y, sr, 0.3, arena); });
s('clap-one', 'Single clap', 'ഒറ്റക്കയ്യടി', (sr) => room(sum(sr, 0.2, [clap(sr, 0.9, 671, 0.06)], [modes(sr, 0.06, [[820, 0.6, 0.03], [1430, 0.4, 0.02]])]), sr, 0.2, { t60: 0.6, size: 0.6 }));
s('clap-beat', 'Clapping in time', 'താളത്തിൽ കയ്യടി', (sr) => fold(room(hands(sr, 4, 16, 680, () => 1, 0.5), sr, 0.22, { t60: 0.8 }), sr, 4), { loop: 'beat' });
s('snap', 'Finger snap', 'വിരൽഞൊട്ട്', (sr) => room(sum(sr, 0.2, [burst(sr, 690, 2300, 1, 0.018), 0.012, 1.8], [burst(sr, 691, 1250, 1.6, 0.03), 0.013, 1.3], [bp(env(noise(sr, 0.014, 692), sr, 0, [0.012, 0.3], [0.002, 0]), sr, 3000, 0.8)]), sr, 0.22, { t60: 0.6, size: 0.55 }), { dense: 2.4 });
s('cheer', 'Cheering', 'ആരവം', (sr) => {
  const lev = points([[0, 0.1], [0.35, 1], [1.8, 0.95], [3, 0]]), y = shout(sr, 3, 15, 700, VOWEL.a, points([[0, 210], [0.5, 285], [1.8, 270], [3, 200]]), lev);
  add(y, each(wide(sr, 3.1, 720), (c) => amp(put(bp(c.slice(), sr, 900, 0.9), bp(c, sr, 2300, 0.8), 0, 0.6), sr, (t) => lev(Math.min(3, t)))), 0, 0.5); add(y, hands(sr, 2.9, 14, 722, (t) => 0.7 * lev(t)));
  for (const [t, f, p] of [[0.5, 1900, 0.6], [1.25, 2300, -0.5]]) add(y, env(blow(sr, 0.42, points([[0, f * 0.7], [0.14, f * 1.25], [0.42, f * 0.9]]), { breath: 0.05 }), sr, 0, [0.03, 1], [0.3, 0.8], [0.08, 0]), t * sr, 0.14, p);
  return room(y, sr, 0.4, arena);
});
s('hey', 'Crowd "Hey!"', 'ഹേയ്!', (sr) => room(shout(sr, 0.42, 14, 740, VOWEL.e, points([[0, 260], [0.06, 330], [0.42, 215]]), points([[0, 0], [0.03, 1], [0.2, 0.8], [0.42, 0]]), 0.6, 1.5), sr, 0.28, { t60: 0.9, size: 0.9, low: 150 }));
s('koov', 'Crowd hoot', 'കൂവൽ', (sr) => {
  // "Kooo": everyone slides up into it and lets it hang.
  return room(coarse(sr, 3, (low) => {
    const y = stereo(low, 2.9), r = rng(760);
    for (let i = 0; i < 11; i++) { const k = 0.75 + 0.75 * r(), d = 1.6 + 0.7 * r(), f = points([[0, 330 * k], [0.22, 560 * k], [d * 0.7, 610 * k], [d, 380 * k]]); add(y, env(throat(low, d, f, [[430, 3, 1], [860, 5, 0.6], [2500, 6, 0.06]], { slope: 1.7, breath: 0.07, seed: 761 + i, shake: 0.016 }), low, 0, [0.1, 1], [d - 0.45, 0.9], [0.33, 0]), r() * 0.45 * low, 0.35, r() * 1.7 - 0.85); }
    return y;
  }), sr, 0.35, arena);
});
s('whistles', 'Fans whistling', 'വിസിലടി', (sr) => {
  const y = stereo(sr, 2.9), r = rng(780);
  for (let i = 0; i < 9; i++) { const f = 1750 + 1100 * r(), d = 0.35 + 0.5 * r(), up = r() < 0.6, p = up ? points([[0, f * 0.62], [d * 0.45, f * 1.2], [d, f * 1.3]]) : points([[0, f], [d * 0.3, f * 1.35], [d * 0.55, f * 0.85], [d, f * 1.2]]); add(y, env(blow(sr, d, p, { breath: 0.08, h2: 0.2, seed: 781 + i, q: 8 }), sr, 0, [0.025, 1], [d - 0.09, 0.85], [0.06, 0]), (i * 0.24 + 0.1 * r()) * sr, 0.35 + 0.4 * r(), r() * 1.7 - 0.85); }
  return room(y, sr, 0.35, arena);
});
s('murmur', 'Crowd murmur', 'ആൾക്കൂട്ടത്തിന്റെ ഇരമ്പം', (sr) => { const y = babble(sr, 7, 16, 800, { from: 90, to: 260, pace: 4.4 }); return fold(room(y, sr, 0.5, { t60: 1.3, size: 1.2, damp: 3000 }), sr, 7); }, { loop: true, loud: -19 });
s('gasp', 'Crowd gasp', 'അമ്പരപ്പ്', (sr) => {
  const y = stereo(sr, 1.2), r = rng(830);
  for (let i = 0; i < 10; i++) { const d = 0.38 + 0.16 * r(), k = 0.85 + 0.4 * r(), x = noise(sr, d, 831 + i), z = bp(x.slice(), sr, glide(900 * k, 1500 * k, d), 3); put(z, bp(x, sr, glide(2100 * k, 2900 * k, d), 4), 0, 0.8); add(y, env(z, sr, 0, [d * 0.7, 1, 1], [d * 0.3, 0]), r() * 0.1 * sr, 0.7, r() * 1.7 - 0.85); }
  return room(y, sr, 0.25, { t60: 0.9 });
});

/* ------------------------------------------------------------------ body */
group('body', { loud: -16, squash: 6 });

const beat = (sr: number): Buf => sum(sr, 0.6, [thump(sr, 46, 0.16, 0.9, 2)], [lp(burst(sr, 841, 190, 1, 0.05), sr, 420), 0, 1.6], [thump(sr, 58, 0.12, 0.7, 2), 0.27, 0.62], [lp(burst(sr, 842, 230, 1, 0.04), sr, 420), 0.27, 0.9]);
const chest = { t60: 0.4, size: 0.5, damp: 900, low: 30 };
s('heartbeat', 'Heartbeat', 'ഹൃദയമിടിപ്പ്', (sr) => { const y = stereo(sr, 4), b = beat(sr); for (let i = 0; i < 4; i++) add(y, b, i * 0.9 * sr); return fold(room(y, sr, 0.25, chest), sr, 3.6); }, { loop: 'beat', loud: -17 });
s('heartbeat-fast', 'Racing heart', 'നെഞ്ചിടിപ്പേറൽ', (sr) => { const y = stereo(sr, 4), b = beat(sr); for (let i = 0; i < 8; i++) add(y, b, i * 0.45 * sr, i % 2 ? 0.92 : 1); return fold(room(y, sr, 0.25, chest), sr, 3.6); }, { loop: 'beat', loud: -17 });
s('breath', 'Breath', 'ശ്വാസം', (sr) => {
  const part = (d: number, a: number, b: number, seed: number, rise: number): Buf => { const x = noise(sr, d, seed), y = bp(x.slice(), sr, glide(a, b, d), 1.6); put(y, bp(x.slice(), sr, glide(a * 2.4, b * 2.2, d), 3), 0, 0.6); put(y, hp(x, sr, 5200), 0, 0.05); return env(y, sr, 0, [d * rise, 1, 1], [d * (1 - rise), 0, -1]); };
  return sum(sr, 2.9, [part(1.05, 700, 1250, 850, 0.65)], [part(1.45, 900, 520, 851, 0.18), 1.3, 0.85]);
}, { loud: -20 });
const footstep = (sr: number, seed: number, kind: 'gravel' | 'wood', v = 1): Buf => {
  const r = rng(seed), y = buf(sr, 0.42);
  if (kind === 'wood') { put(y, sum(sr, 0.3, [thump(sr, 92 + 10 * r(), 0.12, 0.7), 0, 0.8], [modes(sr, 0.2, [[168 + 12 * r(), 0.8, 0.09], [332, 0.5, 0.06], [610, 0.3, 0.035]])], [burst(sr, seed, 1700, 0.7, 0.007), 0, 1]), 0, v); return put(y, sum(sr, 0.2, [modes(sr, 0.15, [[210, 0.5, 0.06], [440, 0.4, 0.04]])], [burst(sr, seed + 1, 1300, 0.7, 0.01), 0, 0.6]), 0.085 * sr, 0.6 * v); }
  put(y, perc(lp(noise(sr, 0.1, seed, 'brown'), sr, 260), sr, 0.004, 0.09), 0, 1.3 * v);
  // Heel, then a slow crunch as the weight rolls to the toe.
  for (let i = 0; i < 42; i++) { const heel = i < 16, t = heel ? 0.05 * r() : 0.07 + 0.19 * r(); put(y, burst(sr, seed * 50 + i, 1300 + 3600 * r(), 0.7, 0.002 + 0.007 * r()), t * sr, v * (heel ? 0.9 : 0.75) * r()); }
  return y;
};
const walk = (sr: number, sec: number, gap: number, kind: 'gravel' | 'wood', seed: number, n: number, v = 1): Stereo => { const y = stereo(sr, sec), r = rng(seed); for (let i = 0; i < n; i++) add(y, footstep(sr, seed + i * 3, kind, v * (0.85 + 0.15 * r())), i * gap * sr, 1, i % 2 ? 0.2 : -0.2); return y; };
s('steps-gravel', 'Steps on gravel', 'ചരലിലൂടെ നടത്തം', (sr) => fold(room(walk(sr, 3.6, 0.56, 'gravel', 860, 6), sr, 0.06, small), sr, 3.36), { loop: 'beat' });
s('steps-wood', 'Steps on wood', 'മരത്തട്ടിലൂടെ നടത്തം', (sr) => fold(room(walk(sr, 3.9, 0.6, 'wood', 880, 6), sr, 0.22, { t60: 0.6, size: 0.6, low: 80 }), sr, 3.6), { loop: 'beat' });
s('running', 'Running', 'ഓട്ടം', (sr) => fold(room(walk(sr, 3.4, 0.3, 'gravel', 900, 10, 1.1), sr, 0.06, small), sr, 3), { loop: 'beat' });
s('kiss', 'Kiss', 'ഉമ്മ', (sr) => sum(sr, 0.35, [env(bp(noise(sr, 0.12, 931), sr, glide(1900, 3300, 0.1), 3), sr, 0, [0.09, 0.5, 2], [0.025, 0])], [perc(tone(sr, 0.06, glide(900, 2300, 0.035)), sr, 0.001, 0.045, -4), 0.115, 0.9], [burst(sr, 932, 2900, 1, 0.014), 0.115, 1.4], [burst(sr, 933, 3600, 1.2, 0.01), 0.15, 0.4]));
s('gulp', 'Gulp', 'വിഴുങ്ങൽ', (sr) => room(sum(sr, 0.6, [burst(sr, 936, 900, 1, 0.02), 0, 0.6], [env(put(tone(sr, 0.2, points([[0, 190], [0.09, 520], [0.2, 240]])), bp(noise(sr, 0.2, 937), sr, points([[0, 380], [0.09, 980], [0.2, 460]]), 4), 0, 1), sr, 0, [0.03, 1], [0.1, 0.7], [0.06, 0]), 0.04], [thump(sr, 105, 0.09, 0.6), 0.22, 0.6], [burst(sr, 938, 1200, 1.4, 0.014), 0.25, 0.6]), sr, 0.06, small));
s('snore', 'Snore', 'കൂർക്കംവലി', (sr) => {
  // In: a rattling palate, about 28 flaps a second. Out: a soft blow with a faint whistle.
  const y = stereo(sr, 3.4), w = wander(941, 12), rate = (t: number): number => 26 + 7 * Math.sin((Math.PI * t) / 1.3) + 2.5 * w(t), flap = pool(6, (i) => sum(sr, 0.05, [modes(sr, 0.045, [[165 + 9 * i, 1, 0.03], [420 + 15 * i, 0.7, 0.022], [1050, 0.4, 0.012]])], [burst(sr, 942 + i, 700, 0.7, 0.012), 0, 0.9]));
  add(y, strokes(sr, 1.3, rate, flap, (t) => Math.sin((Math.PI * Math.min(1, t / 1.3)) ** 0.9) * (0.8 + 0.3 * w(t)), { jitter: 0.12 })); add(y, env(bp(noise(sr, 1.35, 950), sr, 520, 0.9), sr, 0, [0.9, 0.5], [0.4, 0]));
  add(y, env(put(bp(noise(sr, 1.2, 951), sr, 900, 0.8), tone(sr, 1.2, (t) => 1150 - 160 * t + 25 * w(t)), 0, 0.05), sr, 0, [0.25, 0.45], [0.9, 0]), 1.75 * sr);
  return room(y, sr, 0.12, small);
});
s('crunch', 'Crunchy bite', 'ഉപ്പേരി കൊറിക്കൽ', (sr) => {
  const y = stereo(sr, 2.2), r = rng(955); // a first snap, then smaller and wetter chews
  [[0, 1, 0.09, 26], [0.42, 0.7, 0.12, 20], [0.76, 0.6, 0.12, 18], [1.1, 0.5, 0.12, 15], [1.44, 0.4, 0.12, 12]].forEach(([t0, g, span, n], k) => { for (let i = 0; i < n; i++) add(y, burst(sr, 956 + k * 30 + i, (1500 + 4200 * r()) * (1 - 0.1 * k), 0.7, 0.002 + 0.006 * r()), (t0 + span * r()) * sr, g * (0.4 + 0.9 * r()), r() * 0.5 - 0.25); add(y, modes(sr, 0.06, [[520 - 40 * k, 0.6, 0.03], [1240, 0.4, 0.02]]), t0 * sr, g); });
  return y;
});
s('tummy', 'Rumbling tummy', 'വയറ് കാളൽ', (sr) => { const d = 1.9, w = wander(990, 9), y = strokes(sr, d, (t) => 34 + 16 * w(t * 0.8) + 9 * Math.sin(5 * t), pool(5, (i) => modes(sr, 0.09, [[135 + 18 * i, 1, 0.06], [290 + 22 * i, 0.6, 0.04], [610, 0.25, 0.02]])), (t) => clamp(0.6 + 0.8 * w(t * 0.7 + 2), 0.1, 1.2) * Math.sin((Math.PI * t) / d), { jitter: 0.35, seed: 4 }); return put(y, amp(bp(noise(sr, d, 991), sr, (t) => 330 + 150 * w(t), 3), sr, (t) => 0.5 * Math.sin((Math.PI * Math.min(t, d)) / d) * Math.max(0, w(t * 1.3)))); });

/* ------------------------------------------------------------------ sports */
group('sports', { loud: -14 });

/** Referee's whistle: a high tone chopped by the pea rolling round inside. */
const pea = (sr: number, d: number, f = 2850, seed = 1): Buf => {
  const w = wander(seed, 20), roll = (t: number): number => 0.5 + 0.5 * Math.sin(6.2832 * 34 * t + 1.5 * w(t)), p = (t: number): number => f * (0.93 + 0.07 * Math.min(1, t / 0.03)) * (1 + 0.024 * roll(t));
  return env(amp(put(put(tone(sr, d, p), tone(sr, d, (t) => p(t) * 1.13), 0, 0.5), bp(noise(sr, d, seed), sr, p, 5), 0, 0.7), sr, (t) => 0.45 + 0.55 * roll(t)), sr, 0, [0.012, 1], [d - 0.05, 0.95], [0.035, 0]);
};
s('whistle', 'Referee whistle', 'റഫറി വിസിൽ', (sr) => room(pea(sr, 0.7), sr, 0.14, { t60: 0.9, low: 500 }));
s('whistle-end', 'Final whistle', 'കളി തീർന്ന വിസിൽ', (sr) => room(sum(sr, 2.6, [pea(sr, 0.32, 2850, 2)], [pea(sr, 0.32, 2850, 3), 0.46], [pea(sr, 1.3, 2850, 4), 0.92]), sr, 0.16, { t60: 1, low: 500 }));
s('ball-bounce', 'Ball bounce', 'പന്തുതുള്ളൽ', (sr) => {
  const y = stereo(sr, 2.6), b = (seed: number): Buf => sum(sr, 0.3, [thump(sr, 84, 0.13, 0.7, 1.8)], [modes(sr, 0.25, [[246, 0.7, 0.09], [492, 0.35, 0.06], [893, 0.3, 0.09], [1340, 0.15, 0.06]])], [burst(sr, seed, 1100, 0.6, 0.01), 0, 1.3]);
  for (let i = 0, t = 0, gap = 0.52; i < 11; i++) { add(y, b(1000 + i), t * sr, 0.8 ** i, 0); t += gap; gap *= 0.78; }
  return room(y, sr, 0.26, { t60: 0.9, size: 0.9, low: 90 });
});
s('kick', 'Kick', 'പന്തടി', (sr) => room(sum(sr, 0.4, [thump(sr, 72, 0.15, 1.6, 2.2)], [perc(bp(noise(sr, 0.1, 1015), sr, 900, 0.6), sr, 0.0008, 0.05), 0, 1.9], [modes(sr, 0.2, [[205, 0.8, 0.08], [430, 0.5, 0.05]])], [env(bp(noise(sr, 0.3, 1016), sr, glide(1900, 700, 0.25), 0.8), sr, 0, [0.03, 0.4], [0.26, 0, -2]), 0.02]), sr, 0.16, { t60: 0.7 }), { squash: 6 });
s('bat-hit', 'Bat hit', 'ബാറ്റിലടി', (sr) => room(sum(sr, 0.4, [modes(sr, 0.25, [[540, 0.9, 0.07], [1130, 0.8, 0.045], [1890, 0.6, 0.03], [3150, 0.4, 0.018]])], [burst(sr, 1020, 2400, 0.6, 0.007), 0, 2.4], [thump(sr, 150, 0.07, 0.6), 0, 0.8]), sr, 0.24, { t60: 1.1, size: 1.1, pre: 0.03 }), { squash: 9 });
s('stumps', 'Stumps flying', 'കുറ്റി തെറിച്ചു', (sr) => {
  const y = stereo(sr, 1.3), wood = (k: number, seed: number): Buf => put(modes(sr, 0.2, [[720 * k, 1, 0.07], [1650 * k, 0.7, 0.045], [2900 * k, 0.4, 0.025]].map((m) => m as Mode)), burst(sr, seed, 2600, 0.7, 0.005), 0, 1.3);
  [[0, 1, 1, 0], [0.018, 1.13, 0.8, -0.3], [0.041, 0.92, 0.8, 0.3], [0.2, 1.3, 0.4, -0.5], [0.31, 1.05, 0.45, 0.5], [0.38, 1.22, 0.3, 0.3], [0.5, 0.97, 0.3, -0.4], [0.58, 1.1, 0.2, -0.2]].forEach(([t, k, g, p], i) => add(y, wood(k, 1025 + i), t * sr, g, p));
  return room(y, sr, 0.18, { t60: 0.9, size: 1 });
}, { squash: 8 });
s('crowd-goal', 'Goal roar', 'ഗാലറി ആരവം', (sr) => {
  const lev = points([[0, 0.14], [0.5, 0.2], [0.85, 1], [2.6, 0.9], [4.4, 0]]), y = shout(sr, 4.4, 14, 1040, VOWEL.o, points([[0, 170], [0.55, 200], [0.95, 300], [2.4, 270], [4.4, 190]]), lev);
  add(y, each(wide(sr, 4.5, 1060), (c) => amp(put(bp(c.slice(), sr, 750, 0.7), bp(c, sr, 2100, 0.7), 0, 0.5), sr, (t) => lev(Math.min(4.4, t)))), 0, 0.9);
  add(y, air(sr, { dur: 3, peak: 0.4, f: [400, 1100, 500], q: 0.7, low: 0.5, hiss: 0, seed: 1062 }), 0.6 * sr, 0.5);
  return room(y, sr, 0.5, { t60: 2.2, size: 1.4, damp: 3200, low: 150 });
});
s('buzzer', 'Game buzzer', 'കളി തീർന്ന ബസർ', (sr) => { const d = 1.5, y = stereo(sr, d); for (const [f, p] of [[233, -0.4], [234.5, 0.4], [349.6, 0.1], [466, 0]]) add(y, tone(sr, d, f, 'saw'), 0, 0.35, p); return room(drive(each(y, (c) => env(bp(c, sr, 900, 0.5), sr, 0, [0.008, 1], [d - 0.05, 1], [0.04, 0])), 2.4), sr, 0.35, arena); });
