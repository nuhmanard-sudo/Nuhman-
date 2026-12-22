/** Sounds of Kerala: festival drums, temple metal, winds, boat rowing and fireworks. Rhythms are plain traditional time cycles, not any recorded piece. */
import type { Stereo } from '../types';
import { add, amp, bp, buf, burst, clamp, cycle, drive, each, env, eq, glide, hp, lp, modes, noise, perc, play, pluck, points, put, rng, room, stereo, sum, tone, wander, wide, type Buf, type Sound } from '../synth';
import { bang, bell, chenda, chendaLow, chilanka, chiratta, clap, duff, edakka, ilathalam, kaimani, maddalam, metal, thavil, thimila, thump, udukku } from '../drums';
import { horn, nadaswaram, type Note } from '../tuned';
import { book, fold, grid, pool } from './kit';

const { list, group, s } = book();
export const KERALA = list;

group('kerala', { loud: -13, squash: 6 });

/** Open air between temple walls: one early echo and a thin tail. */
const yard = (x: Sound, sr: number, wet = 0.16): Stereo => room(x, sr, wet, { t60: 1.1, damp: 4200, pre: 0.028, size: 1.15, low: 120 });
/** A few players hitting the same stroke, never quite together. */
const crew = (sr: number, n: number, spread: number, hit: (i: number) => Buf): Stereo => {
  const r = rng(n * 7), parts = Array.from({ length: n }, (_, i) => hit(i)), y = stereo(sr, parts[0].length / sr + spread);
  parts.forEach((p, i) => add(y, p, i ? r() * spread * sr : 0, 1 / Math.sqrt(n), n > 1 ? (i / (n - 1)) * 1.3 - 0.65 : 0));
  return y;
};
const phrase = (base: number, steps: [semi: number, sec: number, o?: Partial<Note>][]): Note[] => { let t = 0; return steps.map(([m, d, o]) => { const n = { t, d: d * 0.985, m: base + m, v: 0.85, ...o }; t += d; return n; }); };

/* ------------------------------------------------------------------ chenda */
s('chenda', 'Chenda (sharp head)', 'ചെണ്ട ഇടംതല', (sr) => yard(chenda(sr, 1, 3), sr, 0.18));
s('chenda-low', 'Chenda (bass head)', 'ചെണ്ട വലംതല', (sr) => yard(chendaLow(sr, 1, 2), sr, 0.18));
s('chenda-roll', 'Chenda roll', 'ചെണ്ട ഉരുട്ട്', (sr) => {
  const y = stereo(sr, 2.7), r = rng(801);
  for (let i = 0; i < 31; i++) { const x = i / 30, v = (i % 2 ? 0.55 : 0.7) + 0.28 * x; add(y, chenda(sr, v, i, i % 2 ? 364 : 377), (i / 15.5 + r() * 0.005) * sr, v * (0.45 + 0.4 * x), i % 2 ? 0.2 : -0.2); }
  add(y, chenda(sr, 1, 40), 2.02 * sr, 1.1, -0.1); add(y, chendaLow(sr, 1, 41), 2.02 * sr, 0.9, 0.1);
  return yard(y, sr);
});
s('chenda-rise', 'Chenda crescendo', 'ചെണ്ട കൊട്ടിക്കയറ്റം', (sr) => {
  const y = stereo(sr, 5.6), r = rng(802), hand = [378, 362].map((f, h) => pool(9, (i) => chenda(sr, 0.4 + 0.07 * i, i * 2 + h, f))), low = pool(4, (i) => chendaLow(sr, 0.55 + 0.13 * i, i));
  let t = 0;
  for (let i = 0; t < 3.9; i++) {
    const x = t / 3.9, v = 0.35 + 0.6 * x + (i % 4 ? 0 : 0.1);
    add(y, hand[i % 2](clamp(Math.round((v - 0.4) / 0.07) - (i % 3), 0, 8)), t * sr, v * v, i % 2 ? 0.25 : -0.25);
    if (i % 4 === 0) add(y, low(clamp(Math.round((v - 0.5) / 0.13), 0, 3)), t * sr, 0.75 * v * v, 0.05);
    t += (0.25 * 0.22 ** Math.min(1, x * 1.15)) * (1 + 0.05 * (r() - 0.5));
  }
  add(y, crew(sr, 3, 0.012, (i) => chenda(sr, 1, 60 + i, 360 + i * 9)), t * sr, 1.1); add(y, chendaLow(sr, 1, 64), t * sr, 1.1); add(y, ilathalam(sr, 1, 2), t * sr, 0.55, 0.3);
  return yard(y, sr);
});
s('chenda-melam', 'Chenda melam', 'ചെണ്ടമേളം', (sr) => {
  const edam = pool(9, (i) => crew(sr, 3, 0.014, (k) => chenda(sr, 0.65 + 0.12 * (i % 3), i * 3 + k, 356 + k * 11))), valam = pool(3, (i) => crew(sr, 3, 0.016, (k) => chendaLow(sr, 1, i * 3 + k, 106 + k * 5))), clash = pool(2, (i) => crew(sr, 2, 0.012, (k) => ilathalam(sr, 0.9, i * 2 + k)));
  return fold(yard(grid(sr, 0.105, [
    ['9..5..9.5.7. 9..5..9.7.99 9..5..9.5.7. 9.7.9.7.9.9.', (_, i) => valam(i), 0.9],
    ['756756756757 756756756977 756756756757 777777999999', (_, i) => edam(i), 0.8],
    ['8.....7..... 8.....7..... 8.....7..... 8..7..8..8..', (_, i) => clash(i), 0.42]], { loop: true, seed: 5 }), sr, 0.14), sr, 0.105 * 48);
}, { loop: 'beat' });
s('panchari', 'Panchari rhythm', 'പഞ്ചാരി താളം', (sr) => {
  const edam = pool(5, (i) => crew(sr, 3, 0.016, (k) => chenda(sr, 0.6 + 0.1 * (i % 4), i * 3 + k, 352 + k * 12))), valam = pool(3, (i) => crew(sr, 3, 0.018, (k) => chendaLow(sr, 0.9, i * 3 + k, 104 + k * 6))), clash = pool(2, (i) => crew(sr, 2, 0.014, (k) => ilathalam(sr, 0.8, i * 2 + k))), shut = pool(2, (i) => ilathalam(sr, 0.7, i, false));
  return fold(yard(grid(sr, 0.17, [
    ['9..... 7.7... 9..... 7.7.7.', (_, i) => valam(i), 1],
    ['8.5.65 8.5.66 8.5.65 867678', (_, i) => edam(i), 0.8],
    ['8..... 8..... 8..... 8.....', (_, i) => clash(i), 0.5],
    ['..6.6. ..6.6. ..6.6. ..6.6.', (_, i) => shut(i), 0.45, 0.2]], { loop: true, seed: 6 }), sr, 0.15), sr, 0.17 * 24);
}, { loop: 'beat' });
s('theyyam', 'Theyyam drums', 'തെയ്യം കൊട്ട്', (sr) => {
  const hi = pool(6, (i) => crew(sr, 2, 0.01, (k) => chenda(sr, 0.9, i * 2 + k, 334 + k * 18))), lo = pool(3, (i) => crew(sr, 3, 0.012, (k) => chendaLow(sr, 1, i * 3 + k, 92 + k * 5)));
  return fold(room(grid(sr, 0.115, [
    ['9..9..9. 9.9.9... 9..9..9. 9.99.999', (_, i) => lo(i), 1.1],
    ['..77..77 .7.7.777 ..77..77 .7..7777', (_, i) => hi(i), 0.75],
    ['9....... 9....... 9....... 9.......', (_, i) => kaimani(sr, 1, i, 610, 1.6), 0.4, -0.3]], { loop: true, seed: 7 }), sr, 0.24, { t60: 1.5, damp: 3000, size: 1.2, low: 80 }), sr, 0.115 * 32);
}, { loop: 'beat' });
s('pulikali', 'Pulikali beat', 'പുലികളി കൊട്ട്', (sr) => {
  const hi = pool(6, (i) => crew(sr, 2, 0.01, (k) => chenda(sr, 0.8, i * 2 + k, 372 + k * 14))), lo = pool(3, (i) => crew(sr, 2, 0.012, (k) => chendaLow(sr, 1, i * 2 + k, 98 + k * 7)));
  return fold(yard(grid(sr, 0.125, [
    ['9..9.. 9.9.9. 9..9.. 9.99..', (_, i) => lo(i), 1.1],
    ['7.77.7 .7.7.7 7.77.7 7..777', (_, i) => hi(i), 0.75],
    ['..6..6 ..6..6 ..6..6 ..6..6', (_, i) => ilathalam(sr, 0.8, i, false), 0.5, 0.35]], { loop: true, seed: 8 }), sr, 0.14), sr, 0.125 * 24);
}, { loop: 'beat' });

/* ------------------------------------------------------------------ other drums */
s('edakka', 'Edakka', 'ഇടയ്ക്ക', (sr) => {
  const y = stereo(sr, 3.3);
  ([[0, 262, 1, 0.8], [0.17, 262, 1, 0.55], [0.34, 262, 1.25, 0.9], [0.68, 393, 1, 0.8], [0.85, 393, 0.84, 0.75], [1.02, 330, 1, 0.6], [1.19, 330, 1.19, 0.95], [1.53, 440, 0.9, 0.85], [1.7, 393, 1, 0.6], [1.785, 393, 1, 0.55], [1.87, 393, 1.12, 0.8], [2.04, 440, 1.19, 1], [2.38, 393, 0.75, 0.9]] as const).forEach(([t, f, to, v], i) => add(y, edakka(sr, f, v, i, to), t * sr, v, i % 2 ? 0.15 : -0.1));
  return yard(y, sr);
});
s('edakka-hit', 'Edakka glide', 'ഇടയ്ക്ക മീട്ട്', (sr) => yard(edakka(sr, 262, 1, 4, 1.5), sr, 0.2));
s('maddalam', 'Maddalam', 'മദ്ദളം', (sr) => {
  const y = stereo(sr, 2.4), shut = (v: number, i: number): Buf => perc(maddalam(sr, v, i, 236), sr, 0.0005, 0.09);
  ([[0, 1, 1], [0.36, 0.8, 0], [0.54, 0.7, 0], [0.72, 1, 1], [1.08, 0.75, 0], [1.17, 0.7, 0], [1.26, 0.85, 0], [1.44, 1.1, 1]] as const).forEach(([t, v, open], i) => add(y, open ? maddalam(sr, 1, i) : shut(0.9, i), t * sr, v, open ? -0.1 : 0.2));
  return yard(y, sr);
});
s('thavil', 'Thavil', 'തകിൽ', (sr) => {
  const y = stereo(sr, 2.6), r = rng(805);
  [...'97689768 97698789 9.89.899'.replace(/ /g, '')].forEach((c, i) => { if (c !== '.') add(y, thavil(sr, +c / 9, i), (i * 0.082 + r() * 0.004) * sr, (+c / 9) ** 1.5 * 0.8, 0.22); });
  for (const [t, v] of [[0, 1], [0.328, 0.7], [0.656, 0.9], [0.984, 0.7], [1.312, 1], [1.56, 0.8], [1.886, 1.1]]) add(y, thavil(sr, 1, 9, true), t * sr, v, -0.2);
  return yard(y, sr);
});
s('thimila', 'Thimila', 'തിമില', (sr) => yard(grid(sr, 0.14, [['9..79.9. 99.79...', (v, i) => thimila(sr, v, i), 1, -0.1], ['.67..6.7 ..7..777', (v, i) => thimila(sr, v, i, false), 0.8, 0.15]], { extra: 0.6 }), sr));
s('udukku', 'Udukku', 'ഉടുക്ക്', (sr) => yard(grid(sr, 0.13, [['9..9..8. 9.9.9...', (v, i) => udukku(sr, v, i), 1, 0.1], ['..7..7.. .7.7.779', (v, i) => udukku(sr, v, i, false), 0.85, -0.1]], { extra: 0.6 }), sr));
s('duff', 'Duff muttu', 'ദഫ് മുട്ട്', (sr) => {
  const lo = pool(3, (i) => crew(sr, 4, 0.014, (k) => duff(sr, 1, i * 4 + k))), hi = pool(3, (i) => crew(sr, 4, 0.012, (k) => duff(sr, 0.9, i * 4 + k, true)));
  return fold(yard(grid(sr, 0.15, [['9..9..9. 9..9.9.. 9..9..9. 9.99.9..', (_, i) => lo(i), 1], ['..7..7.7 ..7...77 ..7..7.7 ....7.77', (_, i) => hi(i), 0.7]], { loop: true, seed: 9 }), sr), sr, 0.15 * 32);
}, { loop: 'beat' });
s('pullorkudam', 'Pulluvan pot', 'പുള്ളോർക്കുടം', (sr) => {
  // A string tied to a clay pot: pressing the pot tightens the string, so every stroke swoops.
  const y = buf(sr, 3.4), one = (a: number, b: number, sec: number, i: number): Buf => pluck(sr, sec, (t) => a + (b - a) * Math.sin(Math.PI * clamp(t / sec, 0, 1)) ** 0.8, { t60: 1.1, hi: 0.14, pos: 0.3, hard: 0.4, scrape: 0.2, seed: i });
  ([[0, 98, 152, 0.5], [0.5, 98, 130, 0.25], [0.75, 98, 130, 0.25], [1, 98, 165, 0.5], [1.5, 110, 147, 0.25], [1.75, 98, 196, 0.6]] as const).forEach(([t, a, b, d], i) => put(y, one(a, b, d + 0.25, i), t * sr, 1));
  const pot = eq(eq(y, sr, 'bell', 172, 7, 2.5), sr, 'bell', 430, 6, 3);
  return yard(put(pot, bp(pot.slice(), sr, 880, 3), 0, 0.6), sr, 0.12);
});
s('chiratta', 'Coconut shells', 'ചിരട്ടക്കൊട്ട്', (sr) => yard(grid(sr, 0.12, [['9..79.7. 9.799.7. 9', (v, i) => chiratta(sr, v, i, 930), 1, -0.15], ['..6..6.7 .6..6.77', (v, i) => chiratta(sr, v, i, 1210), 0.8, 0.2]], { extra: 0.4 }), sr, 0.12), { dense: 2 });
s('kolkali', 'Kolkali sticks', 'കോൽക്കളി', (sr) => {
  // Eight dancers strike short sticks together and stamp in time.
  const stick = pool(6, (i) => crew(sr, 6, 0.016, (k) => put(modes(sr, 0.12, [[1420 + k * 97 + i * 13, 1, 0.05], [2630 + k * 120, 0.6, 0.03], [4300 + k * 90, 0.35, 0.02]]), burst(sr, i * 6 + k, 4200, 0.6, 0.004), 0, 1.2)));
  const stamp = pool(3, (i) => crew(sr, 5, 0.025, (k) => put(thump(sr, 74 + k * 4, 0.13, 0.7), burst(sr, i * 5 + k, 700, 0.6, 0.03), 0, 0.8)));
  return fold(yard(grid(sr, 0.14, [['9..9..9. 9.9.9.9. 9..9..9. 9.999.9.', (_, i) => stick(i), 0.9], ['9...7... 9...7... 9...7... 9...7.7.', (_, i) => stamp(i), 0.9], ['5...5... 5...5... 5...5... 5...5...', (v, i) => chilanka(sr, v, i, 0.2), 0.35]], { loop: true, seed: 11 }), sr, 0.14), sr, 0.14 * 32);
}, { loop: 'beat' });
s('vanchi', 'Boat-song rhythm', 'വഞ്ചിപ്പാട്ട് താളം', (sr) => {
  // Heavy poles pound the deck, a line of oars digs in, and the water answers.
  const deck = pool(3, (i) => crew(sr, 3, 0.012, (k) => sum(sr, 0.4, [thump(sr, 66 + k * 5, 0.2, 0.9, 2)], [modes(sr, 0.3, [[142 + k * 6, 0.9, 0.12], [233 + i * 4, 0.7, 0.09], [391, 0.5, 0.06], [702, 0.3, 0.035]])], [burst(sr, i * 3 + k, 1300, 0.6, 0.014), 0, 0.8])));
  const oars = pool(3, (i) => crew(sr, 7, 0.05, (k) => modes(sr, 0.12, [[310 + k * 23, 1, 0.05], [560 + k * 31, 0.7, 0.035], [1180 + k * 40, 0.4, 0.02]])));
  const wash = pool(4, (i) => wide(sr, 0.5, 820 + i, 'pink').map((c) => env(bp(c, sr, glide(700, 2300, 0.16), 0.6), sr, 0, [0.09, 1, 2], [0.38, 0, -3])) as Stereo);
  const claps = pool(3, (i) => crew(sr, 6, 0.03, (k) => clap(sr, 0.8, i * 6 + k)));
  return fold(room(grid(sr, 0.155, [
    ['9...9... 9...9.9. 9...9... 9.9.9.99', (_, i) => deck(i), 1],
    ['.8...8.. .8...8.. .8...8.. .8...8..', (_, i) => oars(i), 0.65],
    ['..7...7. ..7...7. ..7...7. ..7...7.', (_, i) => wash(i), 0.55],
    ['....7... ....7... ....7... ....7.7.', (_, i) => claps(i), 0.5]], { loop: true, seed: 12 }), sr, 0.13, { t60: 0.8, damp: 3500 }), sr, 0.155 * 32);
}, { loop: 'beat' });

/* ------------------------------------------------------------------ bronze */
s('ilathalam', 'Ilathalam cymbals', 'ഇലത്താളം', (sr) => yard(crew(sr, 2, 0.01, (i) => ilathalam(sr, 1, i)), sr, 0.2));
s('ilathalam-beat', 'Ilathalam beat', 'ഇലത്താളം കൊട്ട്', (sr) => yard(grid(sr, 0.16, [['9...9... 9.9.9...', (v, i) => ilathalam(sr, v, i), 0.9, -0.1], ['..77..77 .7.7..77', (v, i) => ilathalam(sr, v, i, false), 0.7, 0.15]], { extra: 1.1 }), sr));
s('kaimani', 'Small temple bell', 'കൈമണി', (sr) => {
  const y = stereo(sr, 3.2), ring = pool(4, (i) => kaimani(sr, 0.7 + 0.1 * i, i, 2380, 1.3));
  for (let i = 0; i < 13; i++) add(y, ring(i), i * 0.137 * sr, 0.55 + 0.3 * Math.sin((i / 12) * Math.PI) + (i % 2 ? 0 : 0.15), i % 2 ? 0.12 : -0.12);
  return room(y, sr, 0.25, { t60: 1.6, damp: 7000, low: 300 });
});
s('temple-bell', 'Big temple bell', 'അമ്പലമണി', (sr) => room(sum(sr, 5.8, [bell(sr, 236, 6.2, 5)], [modes(sr, 2.5, [[118, 0.3, 3]])]), sr, 0.3, { t60: 2.6, damp: 4200, size: 1.3, pre: 0.03 }), { loud: -14 });
s('temple-bells', 'Temple bells ringing', 'മണിയടി', (sr) => {
  const y = stereo(sr, 5.6), a = bell(sr, 415, 3.2, 8), b = bell(sr, 523, 2.6, 11);
  [0, 0.52, 1.03, 1.56, 2.07, 2.6].forEach((t, i) => add(y, a, t * sr, i % 2 ? 0.7 : 0.85, -0.3)); [0.27, 0.8, 1.3, 1.83, 2.34].forEach((t, i) => add(y, b, t * sr, i % 2 ? 0.5 : 0.6, 0.35));
  return room(y, sr, 0.3, { t60: 2.2, damp: 5000, size: 1.2 });
}, { loud: -14 });
s('chengila', 'Chengila gong', 'ചേങ്ങില', (sr) => room(sum(sr, 3.4, [kaimani(sr, 1, 3, 548, 2.9)], [metal(sr, 2.2, 1300, 5200, 8, 1.1, 21, { tilt: 0.6 }), 0, 0.18]), sr, 0.22, { t60: 1.8, low: 200 }));
s('chilanka', 'Ankle bells', 'ചിലങ്ക', (sr) => {
  const y = stereo(sr, 2.6);
  ([[0, 0.8, 0.3], [0.3, 0.7, 0.3], [0.6, 0.6, 0.2], [0.75, 0.7, 0.2], [0.9, 1, 0.4], [1.35, 0.7, 0.2], [1.5, 0.8, 0.2], [1.65, 1, 0.7]] as const).forEach(([t, v, d], i) => { add(y, chilanka(sr, v, 830 + i, d), t * sr, v, i % 2 ? 0.35 : -0.35); add(y, put(thump(sr, 88, 0.09, 0.5), burst(sr, i, 900, 0.6, 0.02), 0, 0.7), t * sr, 0.45 * v); });
  return room(y, sr, 0.12, { t60: 0.7, size: 0.7 });
}, { loud: -15 });
s('ana-changala', 'Elephant chain', 'ആനച്ചങ്ങല', (sr) => {
  const y = stereo(sr, 2.9), r = rng(840);
  [0, 0.72, 1.46, 2.12].forEach((t0, k) => {
    for (let i = 0; i < 13; i++) { const f = 1350 + 2300 * r(), t = t0 + 0.34 * r() ** 1.5; add(y, put(modes(sr, 0.3, [[f, 1, 0.16], [f * 1.63, 0.8, 0.12], [f * 2.31, 0.6, 0.08], [f * 3.4, 0.4, 0.05]]), burst(sr, k * 13 + i, 3800, 0.7, 0.004), 0, 0.9), t * sr, 0.3 + 0.7 * r(), r() - 0.5); }
    add(y, lp(perc(noise(sr, 0.3, 842 + k, 'brown'), sr, 0.03, 0.24), sr, 160), t0 * sr, 1.3);
  });
  return room(y, sr, 0.1, { t60: 0.6 });
});

/* ------------------------------------------------------------------ winds */
/** Conch: the lips catch from below, the note opens slowly, a little breath leaks past, and it sags as the air runs out. */
function conch(sr: number, d: number, f0 = 372): Buf {
  const w = wander(850, 6), f = (t: number): number => f0 * points([[0, 0.74], [0.09, 0.93], [0.35, 1], [d - 0.5, 1.006], [d, 0.93]])(t) * (1 + 0.003 * w(t) + 0.0045 * Math.sin(31 * t) * clamp((t - 0.7) / 0.8, 0, 1));
  const lev = points([[0, 0], [0.05, 0.35], [0.5, 0.6], [d * 0.6, 1], [d - 0.35, 0.8], [d, 0]]), open = (t: number): number => clamp(lev(t) * 1.15 - 0.2, 0, 1);
  const soft = cycle(sr, f0 * 1.02, (k) => [0.62, 0.2, 0.05, 0.015][k - 1] ?? 0, 4), full = cycle(sr, f0 * 1.02, (k) => 0.62 * [1, 0.74, 0.5, 0.3, 0.2, 0.12, 0.08, 0.05, 0.03, 0.02][k - 1] || 0, 10);
  const x = amp(play(sr, d, soft, f), sr, (t) => lev(t) * (1 - open(t)));
  put(x, amp(play(sr, d, full, f), sr, (t) => lev(t) * open(t))); put(x, amp(bp(noise(sr, d, 851), sr, (t) => f(t) * 2, 0.8), sr, (t) => 0.16 * lev(t) + 0.1 * Math.exp(-t / 0.06)));
  return amp(x, sr, (t) => 1 + 0.06 * w(t * 1.7));
}
s('conch', 'Conch', 'ശംഖനാദം', (sr) => room(conch(sr, 3.6), sr, 0.45, { t60: 2.6, damp: 3600, size: 1.3, pre: 0.03 }), { loud: -14 });
s('kombu', 'Kombu horns', 'കൊമ്പ്', (sr) => {
  const y = stereo(sr, 3.6);
  for (const [off, tune, pan, base] of [[0, 0, -0.45, 57], [0.022, 0.13, 0.4, 57], [0.036, -0.1, 0, 57], [0.03, 0.05, 0.15, 64]]) {
    const n = phrase(base + tune, [[0, 0.42, { v: 0.75 }], [0, 0.2, { v: 0.7 }], [0, 0.2, { v: 0.8 }], [base > 60 ? 5 : 7, 0.62, { v: 0.95 }], [base > 60 ? 5 : 7, 0.2, { v: 0.8 }], [base > 60 ? 8 : 12, 1.15, { v: 1.05, slide: true }]]);
    add(y, horn({ att: 0.045, dip: 0.8, scoop: 1.6, vib: [5.2, 0.16, 0.4] }, 1.2)(sr, n), off * sr, base > 60 ? 0.5 : 0.8, pan);
  }
  return yard(drive(y, 0.9), sr, 0.24);
});
s('nadaswaram', 'Nadaswaram', 'നാദസ്വരം', (sr) => {
  const y = stereo(sr, 5), tune = nadaswaram()(sr, phrase(62, [[7, 0.75], [9, 0.16, { slide: true }], [12, 1, { slide: true, shake: 0.35 }], [11, 0.14, { slide: true }], [9, 0.18, { slide: true }], [7, 0.5, { slide: true }], [4, 0.2, { slide: true }], [5, 0.2, { slide: true }], [7, 1.3, { slide: true, shake: 0.3 }]])), hold = nadaswaram({ vib: [4, 0.03, 1] })(sr, phrase(50, [[0, 4.4, { v: 0.6 }]]));
  add(y, tune, 0, 0.9, 0.05); add(y, lp(hold as Buf, sr, 2400), 0, 0.3, -0.3);
  return yard(y, sr, 0.26);
});
s('kettimelam', 'Wedding melam', 'കെട്ടിമേളം', (sr) => {
  const y = stereo(sr, 5.4), r = rng(855), run: [number, number, Partial<Note>?][] = [0, 2, 4, 5, 7, 9, 11].map((m) => [m, 0.115, { slide: m % 4 !== 0 }]);
  add(y, nadaswaram()(sr, phrase(62, [...run, [12, 0.9, { shake: 1.1 }], [14, 0.5, { slide: true, shake: 1.1 }], [12, 0.45, { slide: true }], [11, 0.11, { slide: true }], [9, 0.11, { slide: true }], [7, 0.11, { slide: true }], [9, 0.11, { slide: true }], [11, 0.11, { slide: true }], [12, 1.1, { slide: true, shake: 0.7 }]])), 0, 0.75, 0.15);
  const hi = pool(8, (i) => thavil(sr, 0.7 + 0.1 * (i % 4), i)), lo = pool(3, (i) => thavil(sr, 1, i, true)), clash = pool(2, (i) => ilathalam(sr, 0.9, i));
  for (let i = 0; i < 56; i++) add(y, hi(i * 3), (i * 0.075 + r() * 0.004) * sr, i % 4 ? 0.4 + 0.15 * r() : 0.7, -0.25);
  for (let i = 0; i < 14; i++) { add(y, lo(i), i * 0.3 * sr, i % 2 ? 0.55 : 0.85, -0.1); add(y, clash(i), i * 0.3 * sr, 0.3, 0.4); }
  add(y, lo(1), 4.2 * sr, 1.1); add(y, hi(3), 4.2 * sr, 1); add(y, clash(1), 4.2 * sr, 0.6);
  return yard(y, sr, 0.2);
});
s('deeparadhana', 'Lamp worship', 'ദീപാരാധന', (sr) => {
  const y = stereo(sr, 6.4), ring = pool(4, (i) => kaimani(sr, 0.7 + 0.1 * i, i, 2210, 1.1)), big = bell(sr, 311, 3.4, 9), roll = pool(7, (i) => edakka(sr, 294, 0.5, i)), r = rng(858);
  for (let i = 0; i < 40; i++) add(y, ring(i), (i * 0.128 + r() * 0.006) * sr, 0.26 + 0.14 * Math.sin((i / 39) * Math.PI), 0.35);
  for (let i = 0; i < 7; i++) add(y, big, i * 0.72 * sr, 0.5, -0.35);
  for (let i = 0; i < 64; i++) add(y, roll(i), i * 0.08 * sr, 0.1 + 0.16 * (i / 63), -0.1);
  add(y, conch(sr, 3.4, 330), 0.9 * sr, 0.5, 0.1);
  return room(y, sr, 0.35, { t60: 2.3, damp: 4500, size: 1.25 });
}, { loud: -14 });

/* ------------------------------------------------------------------ fireworks */
const night = (x: Sound, sr: number, wet = 0.35): Stereo => room(x, sr, wet, { t60: 2.2, damp: 2600, size: 1.4, pre: 0.05, low: 50 });
/** A blast and its echoes off the hills, each later, duller and softer. */
const rolling = (sr: number, x: Buf, sec: number, hills: [at: number, level: number, cut: number, pan: number][]): Stereo => {
  const y = stereo(sr, sec);
  add(y, x);
  for (const [t, g, f, p] of hills) add(y, lp(x.slice(), sr, f), t * sr, g, p);
  return y;
};
s('malappadakkam', 'String of crackers', 'മാലപ്പടക്കം', (sr) => {
  const y = stereo(sr, 4.6), r = rng(861), pops = pool(12, (i) => bang(sr, 0.5 + 0.1 * i, 862 + i));
  for (let t = 0, i = 0; t < 3.7; i++) { add(y, pops(Math.floor(r() * 12)), t * sr, 0.3 + 0.6 * r() ** 1.5, r() * 1.2 - 0.6); t += 0.012 + 0.085 * r() ** 2.2; }
  for (const [t, p] of [[3.74, -0.3], [3.93, 0.3], [4.02, 0]]) add(y, bang(sr, 2, 880 + t * 10), t * sr, 1, p);
  return night(y, sr, 0.28);
});
s('padakkam', 'Single cracker', 'പടക്കം', (sr) => night(rolling(sr, bang(sr, 1.3, 885), 1, [[0.17, 0.2, 1800, -0.6], [0.31, 0.12, 1100, 0.6]]), sr, 0.25));
s('gundu', 'Gundu blast', 'ഗുണ്ട്', (sr) => {
  const x = sum(sr, 2.6, [bang(sr, 4.6, 886)], [thump(sr, 36, 1.3, 2.2, 2.6), 0, 1.1], [env(lp(noise(sr, 2.6, 887, 'brown'), sr, glide(900, 90, 1.2, -2)), sr, 0, [0.004, 1], [2.5, 0, -5]), 0, 2.2]);
  return night(rolling(sr, drive(x, 1.3), 4.2, [[0.37, 0.34, 700, -0.7], [0.78, 0.24, 480, 0.7], [1.3, 0.15, 330, -0.3]]), sr);
}, { loud: -11.5, squash: 7 });
s('vanam', 'Sky rocket', 'വാണം', (sr) => {
  const y = stereo(sr, 4), w = wander(889, 40), climb = (t: number): number => 1 / (1 + (t * 1.5) ** 2);
  const jet = bp(noise(sr, 1.3, 890), sr, glide(1300, 3900, 1.1, -1), 0.7);
  put(jet, amp(tone(sr, 1.3, (t) => glide(760, 2500, 1.1, -1.5)(t) * (1 + 0.02 * w(t))), sr, (t) => 0.35 * Math.min(1, t * 6)));
  add(y, env(amp(jet, sr, (t) => climb(t) * (1 + 0.35 * w(t))), sr, 0, [0.03, 1], [1, 0.7], [0.25, 0]), 0, 1.6, -0.1);
  add(y, lp(bang(sr, 2.6, 891), sr, 5200), 1.42 * sr, 1, 0.1);
  const r = rng(892);
  for (let i = 0; i < 70; i++) { const t = 1.6 + 1.4 * r() ** 1.4; add(y, burst(sr, 893 + (i % 20), 2200 + 4500 * r(), 0.7, 0.003 + 0.006 * r()), t * sr, 0.9 * (1 - (t - 1.6) / 1.6) * r(), r() * 1.8 - 0.9); }
  return night(y, sr, 0.3);
});
s('amittu', 'Aerial shell', 'അമിട്ട്', (sr) => {
  const y = stereo(sr, 5.2), r = rng(915);
  add(y, sum(sr, 0.5, [thump(sr, 58, 0.24, 1.2, 2.2)], [perc(lp(noise(sr, 0.4, 916), sr, glide(2600, 300, 0.2)), sr, 0.002, 0.3), 0, 1.6]), 0, 0.75, -0.1);
  add(y, env(amp(tone(sr, 0.95, glide(1500, 920, 0.95)), sr, wander(917, 30)), sr, 0, [0.3, 0.12], [0.6, 0]), 0.1 * sr);
  add(y, sum(sr, 1.4, [lp(bang(sr, 5, 918), sr, 6000)], [thump(sr, 42, 0.8, 1.8, 2.4)]), 1.12 * sr, 1.1);
  // Stars crackle as they fall, thickest half a second after the burst.
  for (let i = 0; i < 190; i++) { const t = 1.35 + 2.3 * (r() * 0.6 + r() * 0.4), k = 1 - (t - 1.35) / 2.5; add(y, burst(sr, 920 + (i % 24), 1900 + 5200 * r(), 0.7, 0.002 + 0.006 * r()), t * sr, 1.1 * k * (0.2 + 0.8 * r()), r() * 1.8 - 0.9); }
  add(y, each(wide(sr, 2.4, 945), (c) => env(hp(c, sr, 4200), sr, 0, [0.5, 0.16], [1.8, 0, -2])), 1.3 * sr);
  return night(y, sr, 0.35);
});
s('koottapporichil', 'Fireworks finale', 'കൂട്ടപ്പൊരിച്ചിൽ', (sr) => {
  const y = stereo(sr, 7), r = rng(951), pops = pool(11, (i) => bang(sr, 0.8 + 0.32 * i, 952 + i));
  for (let t = 0; t < 5.2;) { const x = t / 5.2; add(y, pops(Math.floor(r() * (4 + 7 * x))), t * sr, (0.25 + 0.45 * r()) * (0.5 + 0.6 * x), r() * 1.7 - 0.85); t += (0.2 * 0.11 ** x) * (0.4 + 1.2 * r()); }
  add(y, each(wide(sr, 6.2, 975, 'brown'), (c) => env(lp(c, sr, 220), sr, 0, [5.2, 1, 2], [0.9, 0, -3])), 0, 1.5);
  const last = sum(sr, 1.6, [bang(sr, 5, 976)], [thump(sr, 38, 1.1, 2, 2.6)]);
  for (const [t, p] of [[5.2, -0.3], [5.5, 0.35], [5.72, 0]]) add(y, last, t * sr, 0.95, p);
  return drive(night(y, sr, 0.3), 1.3);
}, { loud: -11.5, squash: 7 });
