/** Effects for cuts and emphasis: whooshes, impacts, risers and transitions. */
import type { Stereo } from '../types';
import { add, amp, bend, bp, buf, burst, chorus, coarse, crush, cycle, drive, each, env, fm, gain, glide, hp, lp, mix, modes, noise, passBy, perc, points, put, reverse, rng, room, SAW, seam, stereo, sum, svf, tail, tone, unison, varispeed, wander, wide, type Buf } from '../synth';
import { cymbal, metal, snare, thump, warDrum } from '../drums';
import { brass, strings } from '../tuned';
import { air, book, pool, pulse, shards, snippet, strokes } from './kit';

const { list, group, s } = book();
export const HITS = list;

/* ------------------------------------------------------------------ whoosh */
group('whoosh', { loud: -15 });

s('whoosh', 'Whoosh', 'വൂഷ്', (sr) => air(sr, { dur: 0.6, peak: 0.48, f: [320, 2100, 420], seed: 3 }));
s('whoosh-short', 'Quick whoosh', 'പെട്ടെന്നൊരു വൂഷ്', (sr) => air(sr, { dur: 0.34, peak: 0.42, f: [600, 3000, 900], low: 0.3, seed: 11, pan: [-0.5, 0.6] }));
s('whoosh-long', 'Long whoosh', 'നീണ്ട വൂഷ്', (sr) => room(air(sr, { dur: 1.7, peak: 0.55, f: [180, 1500, 240], q: 0.9, low: 0.7, seed: 21, pan: [-0.9, 0.9], curve: [3.5, -3.5] }), sr, 0.25, { t60: 1.1 }));
s('whoosh-deep', 'Deep whoosh', 'കനത്ത വൂഷ്', (sr) => {
  const x = air(sr, { dur: 1.1, peak: 0.5, f: [80, 420, 90], q: 1, low: 1.6, hiss: 0.04, seed: 31, pan: [-0.4, 0.4] });
  add(x, env(tone(sr, 1.1, points([[0, 46], [0.55, 88], [1.1, 40]])), sr, 0, [0.55, 0.5, 3], [0.5, 0, -3]));
  return drive(x, 1.2);
});
s('whoosh-airy', 'Airy whoosh', 'നേർത്ത കാറ്റ്', (sr) => air(sr, { dur: 1.1, peak: 0.45, f: [1700, 6200, 2200], q: 0.7, low: 0, hiss: 1.4, seed: 41, curve: [2, -2.5] }));
s('swish', 'Swish', 'സ്വിഷ്', (sr) => air(sr, { dur: 0.22, peak: 0.45, f: [2200, 6800, 3400], q: 1.5, low: 0, hiss: 0.8, seed: 51 }));
s('swish-stick', 'Stick swish', 'വടിവീശൽ', (sr) => {
  // A thin stick sheds eddies at a pitch that follows its speed.
  const x = air(sr, { dur: 0.28, peak: 0.52, f: [350, 1500, 500], q: 4.5, low: 0.1, hiss: 0.3, seed: 61 });
  return add(x, air(sr, { dur: 0.28, peak: 0.52, f: [700, 3100, 1000], q: 5, low: 0, hiss: 0, seed: 66 }), 0, 0.5);
});
s('whoosh-double', 'Double whoosh', 'ഇരട്ട വൂഷ്', (sr) => mix(sr, 0.95,
  [air(sr, { dur: 0.42, peak: 0.45, f: [500, 2300, 600], seed: 71, pan: [-0.8, 0.5] })],
  [air(sr, { dur: 0.5, peak: 0.45, f: [600, 3200, 500], seed: 75, pan: [0.8, -0.6] }), 0.33, 1.1]));
s('whoosh-reverse', 'Reverse whoosh', 'തിരിച്ചൊരു വൂഷ്', (sr) => {
  const x = room(air(sr, { dur: 0.5, peak: 0.12, f: [900, 2600, 260], seed: 81, curve: [0, -4], pan: [0, 0] }), sr, 0.9, { t60: 1.3, size: 0.8 });
  return tail(reverse(x), sr, 0.012);
}, { fout: 0.012 });
s('whip', 'Whip crack', 'ചാട്ടവാർ', (sr) => {
  const y = stereo(sr, 1), crack = sum(sr, 0.12, [noise(sr, 0.004, 5), 0, 2.4], [perc(hp(noise(sr, 0.1, 6), sr, glide(900, 3500, 0.05)), sr, 0.0002, 0.05, -7), 0, 1.6], [burst(sr, 7, 1300, 0.9, 0.02), 0, 1.5]);
  add(y, air(sr, { dur: 0.3, peak: 0.9, f: [300, 3800, 5000], q: 2, low: 0, hiss: 0.5, seed: 91, pan: [-0.5, 0.2], curve: [4, -2] }), 0, 0.5);
  add(y, crack, 0.275 * sr, 1.1, 0.15); add(y, lp(crack.slice(), sr, 3000), 0.36 * sr, 0.22, -0.6); add(y, lp(crack.slice(), sr, 1800), 0.47 * sr, 0.12, 0.6);
  return room(y, sr, 0.1, { t60: 0.7, size: 0.7 });
}, { dense: 2.6 });
s('flyby', 'Fly-by', 'പാഞ്ഞുപോകൽ', (sr) => {
  const d = 1.7, x = bp(noise(sr, d, 101, 'pink'), sr, 620, 1.1);
  put(x, bp(noise(sr, d, 102), sr, 2100, 1.4), 0, 0.5);
  put(x, lp(tone(sr, d, (t) => 132 + 5 * Math.sin(t * 40), 'saw'), sr, 900), 0, 0.35);
  return each(passBy(x, sr, 52, 3.4, 0.8), (c) => env(c, sr, 0, [0.35, 1], [0.95, 1], [0.4, 0, -1]));
});
s('jet', 'Jet pass', 'ജെറ്റ് പാച്ചിൽ', (sr) => {
  const d = 4, r = lp(noise(sr, d, 111, 'pink'), sr, 1700), w = wander(5, 9);
  put(r, bp(noise(sr, d, 112), sr, 2600, 0.8), 0, 0.5); put(r, lp(noise(sr, d, 113, 'brown'), sr, 240), 0, 1.3);
  amp(r, sr, (t) => 1 + 0.35 * w(t));
  for (const [f, g] of [[2350, 0.05], [3130, 0.035], [4700, 0.02]]) put(r, tone(sr, d, f), 0, g);
  return room(each(passBy(r, sr, 125, 46, 1.6), (c) => env(c, sr, 0, [0.9, 1], [1.6, 1], [1.5, 0, -1])), sr, 0.2, { t60: 2, low: 60 });
});
s('whoosh-rise', 'Riser whoosh', 'ഉയർന്നുവരുന്ന വൂഷ്', (sr) => {
  const x = air(sr, { dur: 2, peak: 0.93, f: [140, 5200, 7000], q: 1.6, low: 0.7, hiss: 0.6, seed: 121, pan: [-0.3, 0.3], curve: [4, -1] });
  return add(x, env(lp(tone(sr, 1.88, glide(70, 420, 1.86, 1), 'saw'), sr, glide(200, 4000, 1.8, 1)), sr, 0, [1.84, 0.4, 4], [0.03, 0]));
}, { fout: 0.02 });
s('sword', 'Sword', 'വാൾവീശൽ', (sr) => {
  const x = air(sr, { dur: 0.34, peak: 0.4, f: [1500, 5200, 2600], q: 2.2, low: 0, hiss: 0.6, seed: 131 }), y = stereo(sr, 1.4);
  const ring = env(metal(sr, 1.3, 2350, 11500, 13, 1.1, 17, { tilt: 0.1, fade: 0.5 }), sr, 0, [0.07, 1, 2], [1.2, 0, -3]);
  add(y, x); add(y, ring, 0.05 * sr, 0.3, 0.3);
  return room(y, sr, 0.15, { t60: 0.9 });
});
s('fire-whoosh', 'Fire whoosh', 'തീയാളൽ', (sr) => {
  const f = wander(8, 26), x = air(sr, { dur: 1.3, peak: 0.28, f: [240, 1050, 260], q: 0.7, low: 1.5, hiss: 0.15, seed: 141, pan: [-0.3, 0.3], curve: [1.5, -3] });
  return drive(each(x, (c) => amp(c, sr, (t) => 1 + 0.75 * f(t))), 1.6);
});
s('cloth', 'Cloth flap', 'തുണിവീശൽ', (sr) => {
  const y = stereo(sr, 0.8), r = rng(4);
  [0, 0.13, 0.245, 0.35, 0.47].forEach((t, i) => {
    const x = sum(sr, 0.16, [env(bp(noise(sr, 0.16, 150 + i), sr, glide(700, 1900, 0.05), 0.8), sr, 0, [0.03, 1, 2], [0.11, 0, -4])], [perc(lp(noise(sr, 0.12, 160 + i, 'brown'), sr, 260), sr, 0.012, 0.09), 0, 0.9]);
    add(y, x, t * sr, 1 - i * 0.16, r() - 0.5);
  });
  return y;
});
s('wings', 'Wing flaps', 'ചിറകടി', (sr) => {
  const y = stereo(sr, 1.3);
  for (let i = 0; i < 9; i++) {
    const t = i * 0.115 + (i % 2) * 0.008, g = Math.sin(((i + 1) / 10) * Math.PI);
    add(y, sum(sr, 0.11, [env(bp(noise(sr, 0.1, 170 + i, 'pink'), sr, glide(420, 1300, 0.05), 0.9), sr, 0, [0.028, 1, 1], [0.06, 0, -3])], [env(hp(noise(sr, 0.1, 190 + i), sr, 3500), sr, 0, [0.04, 0.25], [0.05, 0])]), t * sr, g, -0.6 + i * 0.15);
  }
  return y;
});
s('boomerang', 'Boomerang', 'ബൂമറാങ്', (sr) => air(sr, { dur: 1.8, peak: 0.55, f: [500, 1500, 520], q: 2.2, low: 0.3, hiss: 0.3, seed: 201, pan: [-0.9, 0.9], flap: [9.5, 0.92] }));

/* ------------------------------------------------------------------ impact */
group('impact', { loud: -12.5, squash: 7 });

s('boom', 'Boom', 'ബൂം', (sr) => room(sum(sr, 2.3,
  [thump(sr, 40, 2, 1.5, 2.2)], [lp(perc(noise(sr, 0.9, 211, 'brown'), sr, 0.002, 0.85, -5), sr, glide(1600, 70, 0.4)), 0, 1.5], [warDrum(sr, 1, 4, 64), 0, 0.5]), sr, 0.35, { t60: 2.2, damp: 2400, size: 1.2, low: 50 }));
s('cine-hit', 'Cinematic hit', 'സിനിമാറ്റിക് ഹിറ്റ്', (sr) => {
  const y = mix(sr, 3, [thump(sr, 33, 2.6, 2, 2.4), 0, 1.1], [warDrum(sr, 1, 2, 58), 0, 0.8, -0.3], [warDrum(sr, 1, 7, 47), 0.012, 0.8, 0.3],
    [lp(cymbal(sr, 2.4, 5, { lo: 190, t60: 3 }), sr, 5200), 0, 0.5, 0.2], [metal(sr, 2.6, 118, 3600, 24, 3, 12, { tilt: 0.45 }), 0.004, 0.24, -0.2], [burst(sr, 5, 1900, 0.5, 0.05), 0, 2.2]);
  return drive(room(y, sr, 0.55, { t60: 3, damp: 3800, size: 1.3, low: 70 }), 1.3);
});
s('sub-drop', 'Sub drop', 'സബ് ഡ്രോപ്പ്', (sr) => {
  const x = tone(sr, 2.1, glide(165, 29, 1.7, -1.2));
  return env(put(drive(x, 2.6, 0.16), burst(sr, 9, 2400, 0.6, 0.012), 0, 0.6), sr, 0, [0.003, 1], [0.6, 0.95], [1.45, 0, -1.5]);
});
s('slam', 'Slam', 'ആഞ്ഞടി', (sr) => room(drive(sum(sr, 0.9,
  [thump(sr, 58, 0.38, 1.6, 2.2)], [perc(lp(noise(sr, 0.3, 221, 'pink'), sr, glide(5200, 500, 0.12)), sr, 0.0006, 0.2, -6), 0, 1.9],
  [modes(sr, 0.5, [[117, 0.8, 0.3], [183, 0.7, 0.24], [266, 0.5, 0.18], [412, 0.4, 0.12], [655, 0.3, 0.08]])], [burst(sr, 3, 2300, 0.6, 0.014), 0.052, 0.6], [burst(sr, 4, 1900, 0.6, 0.012), 0.093, 0.35]), 1.4), sr, 0.35, { t60: 0.9, size: 0.7, low: 80 }));

/** Film-style punch: a low body blow, a slap of skin and a crunch. */
const punch = (sr: number, seed: number, f = 66, g = 1): Buf => drive(sum(sr, 0.34,
  [thump(sr, f, 0.17, 2.4, 2.4)], [perc(bp(noise(sr, 0.1, seed), sr, 1350, 0.7), sr, 0.0006, 0.065, -4), 0, 2.4 * g], [perc(bp(noise(sr, 0.05, seed + 1), sr, 3300, 0.8), sr, 0.0004, 0.022), 0, 1.4 * g],
  [perc(lp(noise(sr, 0.12, seed + 2, 'brown'), sr, 420), sr, 0.001, 0.1), 0, 1.3]), 1.8);
s('punch', 'Punch', 'ഒറ്റയിടി', (sr) => room(punch(sr, 231), sr, 0.12, { t60: 0.35, size: 0.4 }));
s('punch-combo', 'Punch combo', 'ഇടിയോടിടി', (sr) => {
  const y = stereo(sr, 1.6);
  ([[0.08, 72, -0.35, 0.85], [0.29, 64, 0.35, 0.9], [0.46, 75, -0.25, 0.8], [0.84, 52, 0, 1.25]] as const).forEach(([t, f, p, g], i) => {
    add(y, air(sr, { dur: 0.17, peak: 0.75, f: [500, 2200, 2600], low: 0.2, hiss: 0.3, seed: 240 + i * 7, pan: [p - 0.4, p] }), (t - 0.12) * sr, 0.3);
    add(y, punch(sr, 235 + i * 5, f), t * sr, g, p);
  });
  return room(y, sr, 0.12, { t60: 0.4, size: 0.45 });
});
s('thud', 'Thud', 'പൊത്തോന്ന് വീഴ്ച', (sr) => room(sum(sr, 0.6,
  [perc(thump(sr, 52, 0.3, 1.1, 1.8), sr, 0.004, 0.32, -4)], [perc(lp(noise(sr, 0.25, 261, 'brown'), sr, 330), sr, 0.004, 0.2), 0, 1.7], [perc(bp(noise(sr, 0.2, 262, 'pink'), sr, 780, 0.7), sr, 0.003, 0.1), 0, 0.8], [perc(lp(noise(sr, 0.2, 263, 'brown'), sr, 300), sr, 0.006, 0.12), 0.13, 0.55]), sr, 0.12, { t60: 0.4, size: 0.5, low: 60 }));
s('metal-hit', 'Metal hit', 'ലോഹമുട്ട്', (sr) => room(sum(sr, 2.2, [metal(sr, 2.1, 236, 8200, 26, 1.9, 27, { tilt: 0.12, fade: 0.55 })], [burst(sr, 271, 3800, 0.5, 0.012), 0, 2.2], [thump(sr, 92, 0.12), 0, 0.7]), sr, 0.2, { t60: 1.3 }));
s('anvil', 'Anvil', 'കൊല്ലന്റെ അടി', (sr) => room(sum(sr, 1.8,
  [modes(sr, 1.7, [[1180, 0.7, 1.5], [1183.5, 0.4, 1.3], [2075, 0.55, 1.1], [3270, 0.9, 0.95], [3278, 0.5, 0.8], [4710, 0.7, 0.6], [6320, 0.5, 0.4], [8350, 0.35, 0.25], [420, 0.3, 0.2]])], [burst(sr, 276, 5200, 0.5, 0.006), 0, 2.4], [thump(sr, 105, 0.07), 0, 0.6]), sr, 0.16, { t60: 0.9 }));
s('glass-break', 'Glass break', 'ചില്ലുടയൽ', (sr) => {
  const y = stereo(sr, 1.9);
  add(y, sum(sr, 0.3, [perc(hp(noise(sr, 0.2, 281), sr, 1600), sr, 0.0003, 0.09, -7), 0, 1.7], [burst(sr, 282, 3600, 0.5, 0.012), 0, 2], [modes(sr, 0.2, [[242, 0.8, 0.07], [530, 0.5, 0.05]])]));
  add(y, shards(sr, 26, 0.16, 28, { late: 1.2, ring: 0.16 }), 0.004 * sr, 0.6); add(y, shards(sr, 74, 1.3, 29, { late: 2 }), 0.05 * sr, 0.42);
  for (const [t, g] of [[0.05, 0.6], [0.21, 0.35], [0.42, 0.22]]) add(y, env(hp(noise(sr, 0.35, 285 + t * 100), sr, 4800), sr, 0, [0.01, 1], [0.3, 0, -5]), t * sr, g * 0.7, t - 0.2);
  return room(y, sr, 0.12, { t60: 0.6, size: 0.5 });
});
s('explosion', 'Explosion', 'സ്ഫോടനം', (sr) => {
  const w = wander(9, 13), r = rng(31), blast = wide(sr, 3.2, 291), y = stereo(sr, 3.4);
  each(blast, (c) => env(amp(lp(lp(c, sr, glide(9000, 95, 2, -3.2)), sr, glide(12000, 160, 2.4, -3)), sr, (t) => 1 + 0.4 * Math.min(1, t * 5) * w(t)), sr, 0, [0.002, 1], [0.22, 0.75, -2], [2.9, 0, -3.5]));
  add(y, drive(gain(blast, 2.6), 2)); add(y, thump(sr, 31, 2.4, 2.6, 2.6), 0, 1.3); add(y, noise(sr, 0.006, 295), 0, 1.6);
  for (let i = 0; i < 46; i++) { const t = 0.2 + 2 * r() ** 1.6; add(y, burst(sr, 300 + i, 500 + 2600 * r(), 0.8, 0.012 + 0.03 * r()), t * sr, 0.5 * (1 - t / 2.6), r() * 1.6 - 0.8); }
  return drive(room(y, sr, 0.4, { t60: 2.6, damp: 2600, size: 1.3, low: 60 }), 1.4);
});
s('door-slam', 'Door slam', 'വാതിലടി', (sr) => room(sum(sr, 0.9,
  [burst(sr, 311, 2700, 0.9, 0.008), 0, 0.5], [modes(sr, 0.5, [[86, 1, 0.22], [139, 0.9, 0.19], [214, 0.8, 0.15], [337, 0.6, 0.11], [521, 0.45, 0.08], [860, 0.3, 0.05]]), 0.028], [perc(lp(noise(sr, 0.25, 312, 'pink'), sr, glide(3800, 500, 0.08)), sr, 0.0008, 0.13, -6), 0.028, 1.9],
  [thump(sr, 60, 0.2, 0.9), 0.028, 0.8], [modes(sr, 0.1, [[1900, 0.4, 0.04], [3150, 0.35, 0.03]]), 0.036, 0.7], [burst(sr, 313, 2100, 0.9, 0.014), 0.088, 0.4], [burst(sr, 314, 2500, 0.9, 0.01), 0.125, 0.25]), sr, 0.45, { t60: 0.75, size: 0.6, damp: 3500, low: 90 }));
s('knock', 'Door knock', 'വാതിലിൽ മുട്ട്', (sr) => {
  const y = buf(sr, 1.1);
  [0, 0.21, 0.42].forEach((t, i) => put(y, sum(sr, 0.3, [modes(sr, 0.2, [[168 + i * 3, 1, 0.075], [292, 0.8, 0.06], [455, 0.6, 0.045], [780, 0.4, 0.03], [1240, 0.25, 0.02]])], [burst(sr, 320 + i, 1500, 0.7, 0.009), 0, 0.9]), t * sr, [0.85, 0.9, 1][i]));
  return room(y, sr, 0.2, { t60: 0.45, size: 0.45, damp: 3000 });
}, { dense: 2.6 });
s('stone', 'Falling stone', 'കല്ലുവീഴ്ച', (sr) => {
  const y = stereo(sr, 1.5), r = rng(7);
  for (let i = 0, t = 0, gap = 0.3; i < 9; i++) {
    const f = 620 + 500 * r();
    add(y, sum(sr, 0.12, [modes(sr, 0.1, [[f, 1, 0.032], [f * 1.7, 0.7, 0.022], [f * 2.9, 0.5, 0.014]])], [burst(sr, 330 + i, 1700, 0.6, 0.01), 0, 1.4], [thump(sr, 120, 0.05), 0, 0.8]), t * sr, 0.72 ** i * (0.8 + 0.4 * r()), i * 0.12 - 0.3);
    t += gap; gap *= 0.72 + 0.1 * r();
  }
  return room(y, sr, 0.14, { t60: 0.7, size: 0.7 });
}, { dense: 2.6 });
s('wood-crack', 'Wood crack', 'മരമൊടിയൽ', (sr) => {
  const y = stereo(sr, 0.9), r = rng(12);
  for (let i = 0; i < 17; i++) { const t = i < 9 ? 0.2 * (i / 9) ** 0.6 : 0.2 + 0.4 * r(), g = i < 9 ? 0.3 + 0.09 * i : 0.4 * r(); add(y, sum(sr, 0.06, [burst(sr, 340 + i, 900 + 2600 * r(), 0.8, 0.005 + 0.012 * r()), 0, 1.8], [modes(sr, 0.05, [[380 + 500 * r(), 0.6, 0.03]])]), t * sr, g, r() - 0.5); }
  add(y, sum(sr, 0.3, [burst(sr, 360, 1500, 0.5, 0.05), 0, 2.4], [thump(sr, 105, 0.12, 0.8), 0, 0.9]), 0.2 * sr);
  return room(y, sr, 0.12, { t60: 0.6 });
});
s('slap', 'Slap', 'ചെകിട്ടത്തടി', (sr) => room(sum(sr, 0.25,
  [perc(bp(noise(sr, 0.09, 371), sr, 1150, 0.8), sr, 0.0003, 0.05, -5), 0, 2.2], [perc(bp(noise(sr, 0.05, 372), sr, 2900, 0.8), sr, 0.0003, 0.025), 0, 1.9], [modes(sr, 0.1, [[238, 0.7, 0.045], [610, 0.5, 0.03]])]), sr, 0.2, { t60: 0.4, size: 0.4 }), { dense: 2.6 });
s('war-drum', 'War drum', 'പെരുമ്പറ', (sr) => room(mix(sr, 2.6, [warDrum(sr, 0.7, 1), 0, 0.7, -0.2], [warDrum(sr, 0.8, 2), 0.36, 0.8, 0.2], [warDrum(sr, 1, 3, 52), 0.72, 1.1], [warDrum(sr, 1, 5, 50), 0.735, 0.7]), sr, 0.35, { t60: 1.8, damp: 3000, low: 60 }));
s('braam', 'Trailer braam', 'ട്രെയ്‌ലർ മുഴക്കം', (sr) => {
  const d = 3, y = coarse(sr, 2, (low) => [[55, 1], [82.4, 0.5], [110, 0.6], [110.9, 0.4], [164.8, 0.22]].reduce((x, [f, g]) => add(x, unison(low, d, cycle(low, f, SAW, 90), (t) => f * (1 - 0.012 * Math.exp(-t / 0.08)), 4, 16, f), 0, g), stereo(low, d)));
  each(y, (c) => { lp(c, sr, (t) => 160 + 2900 * Math.min(1, t / 0.05) * Math.exp(-t / 0.85), 1.1); drive(c, 3); });
  each(y, (c) => env(c, sr, 0, [0.03, 1, -2], [0.7, 0.75], [2.2, 0, -2.5]));
  add(y, thump(sr, 41, 1, 1.4, 2), 0, 0.9); add(y, cymbal(sr, 1.6, 8, { lo: 240 }), 0, 0.25);
  return room(y, sr, 0.4, { t60: 2.8, damp: 3000, size: 1.3, low: 80 });
});
s('orch-hit', 'Orchestra hit', 'ഓർക്കസ്ട്ര ഹിറ്റ്', (sr) => {
  const y = stereo(sr, 0.8);
  for (const f of [73.4, 110, 146.8, 220, 293.7, 349.2, 440, 587.3]) add(y, unison(sr, 0.7, cycle(sr, f, (k) => SAW(k) / (1 + (k * f) / 5200)), f, 3, 13, f, 0.003), 0, 0.5);
  each(y, (c) => env(lp(c, sr, (t) => 900 + 6500 * Math.exp(-t / 0.12)), sr, 0, [0.008, 1], [0.12, 0.7, -2], [0.45, 0, -3]));
  add(y, thump(sr, 73, 0.4, 0.5), 0, 0.9); add(y, cymbal(sr, 0.7, 3), 0, 0.3); add(y, burst(sr, 381, 2400, 0.5, 0.02), 0, 1.4);
  return room(y, sr, 0.4, { t60: 1.4 });
});

/* ------------------------------------------------------------------ riser */
group('riser', { loud: -14, fout: 0.02 });

const build = (d: number, c = 3): [number, number, number][] => [[d, 1, c]];
s('riser', 'Riser', 'റൈസർ', (sr) => {
  const d = 3, y = each(wide(sr, d, 401), (c) => bp(c, sr, glide(260, 9000, d), (t) => 1 + 1.6 * (t / d)));
  gain(y, 1.6);
  const saws = unison(sr, d, cycle(sr, 900, SAW, 24), glide(110, 880, d, 0.4), 5, 18, 4);
  each(saws, (c) => lp(c, sr, glide(300, 9500, d)));
  add(y, saws, 0, 0.55);
  return each(y, (c) => env(amp(c, sr, pulse(3, 15, d, 0.35)), sr, 0, ...build(d)));
});
s('riser-noise', 'Noise riser', 'കാറ്റുപോലൊരു റൈസർ', (sr) => {
  const d = 2.6, y = each(wide(sr, d, 411), (c) => svf(c, sr, 'lp', glide(180, 13000, d), (t) => 1 + 3 * (t / d)));
  const z = each(wide(sr, d, 415), (c) => bp(c, sr, glide(500, 5200, d), 7));
  add(y, z, 0, 1.4);
  return each(y, (c) => env(c, sr, 0, ...build(d, 3.4)));
});
s('riser-synth', 'Synth riser', 'സിന്ത് റൈസർ', (sr) => {
  const d = 3, y = stereo(sr, d);
  for (const [f, g] of [[110, 1], [164.8, 0.7], [220, 0.7]]) add(y, unison(sr, d, cycle(sr, f * 2, SAW, 60), glide(f, f * 2, d, 1), 5, 20, f), 0, g);
  each(y, (c) => { lp(c, sr, glide(220, 11000, d, 0.5), (t) => 0.8 + 2 * (t / d)); env(amp(c, sr, pulse(4, 4, d, 0.25)), sr, 0.05, ...build(d, 2.2)); });
  return room(drive(y, 1.3), sr, 0.2, { t60: 1, tail: 0.02 });
});
s('riser-quick', 'Quick riser', 'പെട്ടെന്നുള്ള കയറ്റം', (sr) => {
  const d = 0.9, y = each(wide(sr, d, 421), (c) => bp(c, sr, glide(400, 9000, d), 1.6));
  add(y, tone(sr, d, glide(160, 1500, d, 0.6), 'saw'), 0, 0.22); add(y, tone(sr, d, glide(161.5, 1511, d, 0.6), 'saw'), 0, 0.22);
  return each(y, (c) => env(c, sr, 0, ...build(d, 2.6)));
});
s('downer', 'Downer', 'താഴേക്കിറക്കം', (sr) => {
  const d = 2.6, y = each(wide(sr, d, 431), (c) => bp(c, sr, glide(7500, 160, d, -0.6), 1.5));
  const saws = unison(sr, d, cycle(sr, 880, SAW, 24), glide(880, 55, d, -0.5), 5, 18, 5);
  each(saws, (c) => lp(c, sr, glide(9000, 200, d)));
  add(y, saws, 0, 0.6);
  return room(each(y, (c) => env(c, sr, 0, [0.02, 1], [d - 0.05, 0, -1.6])), sr, 0.25, { t60: 1.4 });
}, { fout: 0.06 });
s('reverse-cymbal', 'Reverse cymbal', 'റിവേഴ്സ് സിംബൽ', (sr) => {
  const a = cymbal(sr, 2.3, 6, { t60: 3.2 }), b = cymbal(sr, 2.3, 9, { lo: 350, t60: 3 });
  return reverse([a, b].map((c) => env(c, sr, 1, [2.2, 0.03, -1.5], [0.1, 0])) as Stereo);
}, { fout: 0.015 });
s('tension', 'Tension', 'പിരിമുറുക്കം', (sr) => {
  // A close cluster of high strings, bowed faster and louder.
  const d = 4, shake = wander(6, 16), y = coarse(sr, 2, (low) => [523.3, 554.4, 587.3, 622.3, 1046.5, 1108.7].reduce((x, f, i) => add(x, unison(low, d, cycle(low, f * 1.03, (k) => 0.6 / k / (1 + (k * f) / 4500)), (t) => f * (1 + 0.012 * bend(t / d, 3)), 3, 16, 7 + i, 0.004), 0, 0.5), stereo(low, d)));
  each(y, (c) => env(amp(hp(c, sr, 380), sr, (t) => pulse(9, 15, d, 0.55)(t) * (1 + 0.2 * shake(t))), sr, 0.02, ...build(d, 2.4)));
  add(y, env(lp(noise(sr, d, 441, 'brown'), sr, glide(90, 400, d)), sr, 0, ...build(d, 3)), 0, 1.2);
  return room(y, sr, 0.35, { t60: 1.6, tail: 0.02 });
});
s('snare-roll', 'Snare build-up', 'സ്നെയർ റോൾ', (sr) => {
  const y = stereo(sr, 3.5), hits: number[] = [];
  for (let i = 0; i < 8; i++) hits.push(i * 0.2); for (let i = 0; i < 8; i++) hits.push(1.6 + i * 0.1); for (let i = 0; i < 16; i++) hits.push(2.4 + i * 0.05);
  hits.forEach((t, i) => { const x = t / 3.2; add(y, snare(sr, 0.5 + 0.5 * x, i, { f: 176 + 110 * x, t: 0.17 - 0.07 * x, tone: 3600 + 3400 * x }), t * sr, 0.25 + 0.75 * x ** 1.5, i % 2 ? 0.12 : -0.12); });
  add(y, each(wide(sr, 3.2, 451), (c) => env(hp(c, sr, glide(800, 6000, 3.2)), sr, 0, [3.2, 0.35, 3])));
  return room(y, sr, 0.18, { t60: 0.7, size: 0.6, tail: 0.3 });
});
s('pulse-riser', 'Pulse riser', 'മിടിപ്പേറ്റം', (sr) => {
  const y = stereo(sr, 3.3);
  for (let i = 0, t = 0, gap = 0.4; t < 3.1; i++, gap = Math.max(0.055, gap * 0.87)) { const x = t / 3.1; add(y, thump(sr, 46 + 60 * x, 0.18 - 0.08 * x, 1.5, 2.2), t * sr, 0.45 + 0.55 * x); add(y, burst(sr, i, 1200 + 3500 * x, 0.8, 0.02), t * sr, 0.35 * x, i % 2 ? 0.5 : -0.5); t += gap; }
  return add(y, each(wide(sr, 3.2, 461), (c) => env(bp(c, sr, glide(300, 6500, 3.2), 1.5), sr, 0, [3.2, 0.7, 3])));
});
s('shepard', 'Endless rise', 'ഒടുങ്ങാത്ത കയറ്റം', (sr) => {
  // Octaves fade in at the bottom as others fade out at the top, so the climb never arrives.
  const d = 6, T = 3, y = coarse(sr, 2, (low) => {
    const x = stereo(low, d);
    for (let k = 0; k < 8; k++) {
      const pos = (t: number): number => (k + t / T) % 8, f = (t: number): number => 32 * 2 ** pos(t), g = (t: number): number => Math.sin((Math.PI * pos(t)) / 8) ** 2;
      add(x, amp(tone(low, d, f), low, g), 0, 0.8, k % 2 ? 0.35 : -0.35); add(x, amp(tone(low, d, (t) => Math.min(9500, f(t) * 1.5)), low, g), 0, 0.35, k % 2 ? -0.5 : 0.5);
    }
    return x;
  });
  return chorus(each(y, (c) => env(c, sr, 0, [0.4, 1], [5.2, 1], [0.38, 0])), sr, 0.4);
});

/* ------------------------------------------------------------------ transition */
group('transition', { loud: -15 });

/** Digital fault: short slices of unrelated electronic noises butted together. */
function glitch(sr: number, sec: number, seed: number, dens = 1): Stereo {
  const r = rng(seed), y = stereo(sr, sec + 0.02);
  for (let t = 0; t < sec - 0.02;) {
    const d = Math.min(sec - t, [0.012, 0.02, 0.034, 0.05, 0.075][Math.floor(r() * 5)] / dens), f = 110 * 2 ** Math.floor(r() * 6) * (1 + r() * 0.12), kind = Math.floor(r() * (t && t < sec * 0.9 ? 7 : 6)); // 6 is a gap, but not at the ends
    let x: Buf;
    if (kind === 0) x = gain(crush(noise(sr, d, seed + t * 1000), sr, 1500 + 6000 * r(), 4), 1.5);
    else if (kind === 1) x = gain(tone(sr, d, f, 'sqr'), 0.45);
    else if (kind === 2) x = amp(noise(sr, d, seed + t * 999), sr, (u) => ((u * (50 + f / 8)) % 1 < 0.4 ? 1.8 : 0));
    else if (kind === 3) x = gain(fm(sr, d, f, 1.41, 9), 0.6);
    else if (kind === 4) x = gain(crush(tone(sr, d, glide(f * 4, f, d), 'saw'), sr, 5000, 4), 0.55);
    else if (kind === 5) x = gain(drive(thump(sr, 60, d, 2), 3), 0.9);
    else x = buf(sr, d);
    add(y, tail(env(x, sr, 0, [0.0008, 1]), sr, 0.0012), t * sr, 0.55 + 0.45 * r(), r() * 1.7 - 0.85);
    t += d;
  }
  return y;
}
s('glitch', 'Glitch', 'ഗ്ലിച്ച്', (sr) => glitch(sr, 0.45, 512));
s('glitch-long', 'Glitch burst', 'ഗ്ലിച്ച് പൊട്ടൽ', (sr) => add(glitch(sr, 1.1, 527, 1.3), thump(sr, 44, 0.5, 1.6, 2.5), 0.62 * sr, 0.7));
s('stutter', 'Digital stutter', 'ഡിജിറ്റൽ സ്റ്റട്ടർ', (sr) => {
  const src = snippet(sr, 0.5), y = stereo(sr, 1.15), lens = [0.12, 0.12, 0.12, 0.06, 0.06, 0.06, 0.06, 0.03, 0.03, 0.03, 0.03, 0.03, 0.03, 0.03, 0.03, 0.015, 0.015, 0.015, 0.015, 0.015, 0.015, 0.015, 0.015];
  lens.reduce((t, d, i) => { add(y, tail(env(src.slice(0, Math.round(d * sr)), sr, 0, [0.001, 1]), sr, 0.002), t * sr, 0.75 + 0.25 * (i / lens.length), i % 2 ? 0.35 : -0.35); return t + d; }, 0);
  return each(y, (c) => svf(c, sr, 'hp', glide(30, 900, 1.05, 2)));
});
s('tape-stop', 'Tape stop', 'ടേപ്പ് നിൽക്കുന്നു', (sr) => env(lp(varispeed(snippet(sr, 1.92), sr, 1.5, (t) => (t < 0.35 ? 1 : Math.max(0, 1 - (t - 0.35) / 1.05) ** 1.3)), sr, (t) => (t < 0.35 ? 14000 : 300 + 13000 * Math.max(0, 1 - (t - 0.35) / 1) ** 2)), sr, 0, [0.004, 1], [1.2, 0.9], [0.28, 0]));
s('tape-start', 'Tape start', 'ടേപ്പ് തുടങ്ങുന്നു', (sr) => env(lp(varispeed(snippet(sr, 1.92), sr, 1.6, (t) => Math.min(1, t / 0.9) ** 1.6), sr, (t) => 300 + 13000 * Math.min(1, t / 0.9) ** 2), sr, 0, [0.12, 1], [1.4, 1], [0.08, 0]));
s('rewind', 'Rewind', 'റിവൈൻഡ്', (sr) => {
  const d = 1.35, w = wander(3, 14), fast = varispeed(snippet(sr, 2.88), sr, d, (t) => -(4.5 + 5 * Math.min(1, t / 0.5)) * (1 + 0.16 * w(t)));
  const y = hp(bp(fast, sr, (t) => 1500 + 1600 * Math.min(1, t / 0.6), 0.6), sr, 420);
  put(y, bp(noise(sr, d, 531), sr, (t) => 2600 + 900 * w(t), 1.4), 0, 0.35); amp(y, sr, pulse(15, 21, d, 0.45));
  return put(put(env(y, sr, 0, [0.03, 1], [d - 0.08, 1], [0.04, 0]), burst(sr, 532, 1900, 0.8, 0.012), 0, 1.2), burst(sr, 533, 1300, 0.8, 0.02), (d - 0.05) * sr, 1.8);
});
s('static', 'Static burst', 'സ്റ്റാറ്റിക് ഇരമ്പൽ', (sr) => {
  const d = 0.8, r = rng(41), gate = Array.from({ length: 64 }, () => (r() < 0.24 ? 0.12 : 0.6 + 0.4 * r()));
  const y = each(wide(sr, d, 541), (c) => amp(bp(c, sr, 3100, 0.35), sr, (t) => 1.6 * gate[Math.floor(t * 72) & 63]));
  add(y, lp(tone(sr, d, 100, 'saw'), sr, 1200), 0, 0.16);
  for (let i = 0; i < 40; i++) add(y, noise(sr, 0.0012, i), r() * d * sr, 1.6 * r(), r() - 0.5);
  return each(y, (c) => env(c, sr, 0, [0.004, 1], [d - 0.06, 0.9], [0.05, 0]));
});
s('projector', 'Film projector', 'ഫിലിം പ്രൊജക്ടർ', (sr) => {
  const d = 3, y = stereo(sr, d), r = rng(51);
  for (let i = 0; i < 72; i++) {
    const at = ((i + r() * 0.05) / 24) * sr, g = 0.75 + 0.25 * r();
    add(y, burst(sr, 551 + (i % 5), 2100, 0.8, 0.007), at, 1.5 * g, -0.15, true); add(y, burst(sr, 561 + (i % 5), 950, 0.9, 0.014), at + 0.013 * sr, 1.1 * g, 0.15, true); add(y, burst(sr, 571 + (i % 3), 3900, 1, 0.004), at + 0.024 * sr, 0.8 * g, 0, true);
  }
  add(y, tone(sr, d, 100), 0, 0.05); add(y, tone(sr, d, 200, 'tri'), 0, 0.05); add(y, bp(noise(sr, d, 581, 'pink'), sr, 700, 0.6), 0, 0.22);
  return y;
}, { loop: true, loud: -17 });
s('vinyl', 'Vinyl crackle', 'റെക്കോഡ് കരകരപ്പ്', (sr) => {
  const d = 3.6, y = seam(each(wide(sr, d + 0.3, 591, 'pink'), (c) => gain(bp(c, sr, 1800, 0.3), 0.07)), sr, 0.3), r = rng(61);
  for (let i = 0; i < 150; i++) add(y, burst(sr, 600 + (i % 24), 1500 + 5000 * r(), 0.7, 0.0008 + 0.0018 * r()), r() * d * sr, 0.1 + 0.8 * r() ** 4, r() * 1.6 - 0.8, true);
  for (let i = 0; i < 7; i++) add(y, burst(sr, 630 + i, 900 + 900 * r(), 0.8, 0.004), r() * d * sr, 0.8 + 0.7 * r(), r() - 0.5, true);
  add(y, lp(tone(sr, d, 50), sr, 90), 0, 0.012);
  return y;
}, { loop: true, loud: -22, squash: 12 });
s('page', 'Page turn', 'പേജ് മറിക്കൽ', (sr) => {
  const w = wander(12, 60), y = air(sr, { dur: 0.55, peak: 0.55, f: [2300, 4200, 2600], q: 0.7, low: 0, hiss: 0.6, seed: 641, pan: [0.5, -0.5], curve: [1.5, -2.5] });
  each(y, (c) => amp(c, sr, (t) => 0.55 + 0.75 * Math.abs(w(t))));
  return add(add(y, sum(sr, 0.08, [burst(sr, 645, 1700, 0.6, 0.03)], [perc(lp(noise(sr, 0.06, 646, 'brown'), sr, 500), sr, 0.003, 0.05), 0, 0.8]), 0.4 * sr, 0.7, -0.4), burst(sr, 647, 3600, 0.7, 0.012), 0.03 * sr, 0.35, 0.4);
});
s('scissors', 'Scissors', 'കത്രിക', (sr) => {
  // Steel slides on steel in many tiny catches, faster and higher until the blades meet.
  const snip = (d: number, seed: number): Buf => {
    const bite = pool(9, (i) => sum(sr, 0.03, [modes(sr, 0.028, [[3650 + 130 * i, 0.5, 0.012], [6100 + 170 * i, 0.4, 0.009], [9300, 0.2, 0.006]])], [burst(sr, seed + i, 5200, 0.8, 0.0015), 0, 0.8]));
    const y = strokes(sr, d, (t) => 240 + (620 * t) / d, bite, (t) => 0.12 + 0.4 * (t / d) ** 1.5, { jitter: 0.5, seed, extra: 0.16 });
    put(y, env(bp(noise(sr, d, seed + 20), sr, glide(3000, 7400, d, 1), 1.6), sr, 0, [d * 0.9, 0.7, 1.5], [d * 0.1, 0]));
    return put(put(y, burst(sr, seed + 21, 3900, 0.8, 0.007), d * sr, 1.7), modes(sr, 0.13, [[2950, 0.6, 0.06], [4720, 0.45, 0.07], [7100, 0.25, 0.04], [610, 0.7, 0.02]]), d * sr, 1.1);
  };
  return room(mix(sr, 0.95, [snip(0.17, 680), 0, 1, -0.12], [snip(0.13, 720), 0.4, 0.85, 0.12]), sr, 0.1, { t60: 0.4, size: 0.5, damp: 7000 });
});
s('news-sting', 'News opener', 'ന്യൂസ് തുടക്കം', (sr) => {
  const y = stereo(sr, 2.9), blow1 = brass(0.028, 0.12), bow = strings(0.02, 0.3, 1.2), hit = (t: number, sec: number, notes: number[], v: number): void => notes.forEach((m, i) => { const f = 440 * 2 ** ((m - 69) / 12); add(y, blow1(sr, f, sec, v, i + 1), t * sr, 0.42); if (sec > 0.5) add(y, bow(sr, f * 2, sec, v, i + 5), t * sr, 0.2); });
  hit(0, 0.1, [50, 62, 69, 74], 0.9); hit(0.15, 0.1, [50, 62, 69, 74], 0.8); hit(0.3, 0.2, [53, 65, 69, 77], 0.95); hit(0.6, 1.25, [43, 59, 67, 74, 79], 1);
  for (const [t, v] of [[0, 0.8], [0.3, 0.7], [0.6, 1.1]]) add(y, warDrum(sr, v, Math.round(t * 10), 74), t * sr, 0.6 * v);
  for (let i = 0; i < 9; i++) add(y, burst(sr, 760 + i, i % 4 ? 5600 : 3900, 0.8, 0.006), (0.6 + i * 0.15) * sr, 0.34 - 0.025 * i, i % 2 ? 0.35 : -0.35);
  return room(add(y, cymbal(sr, 1.9, 9, { t60: 1.7 }), 0.6 * sr, 0.3), sr, 0.2, { t60: 1.3, damp: 5200 });
});
s('tv-off', 'TV off', 'പഴയ ടിവി ഓഫ്', (sr) => {
  const y = stereo(sr, 0.9), r = rng(71);
  add(y, sum(sr, 0.4, [thump(sr, 58, 0.16, 1.4)], [burst(sr, 651, 1700, 0.7, 0.012), 0, 1.4], [perc(tone(sr, 0.4, glide(9500, 700, 0.3, -3)), sr, 0.001, 0.36, -3), 0.004, 0.3]));
  for (let i = 0; i < 46; i++) { const t = 0.05 + 0.75 * r() ** 1.7; add(y, burst(sr, 660 + (i % 12), 5200 + 3000 * r(), 0.8, 0.0015), t * sr, 0.7 * (1 - t / 0.85) * r(), r() - 0.5); }
  return y;
});
s('radio', 'Radio tuning', 'റേഡിയോ ട്യൂണിങ്', (sr) => {
  const d = 2.2, w = wander(8, 5), near = (t: number, c: number, k: number): number => Math.exp(-(((t - c) * k) ** 2)), y = bp(noise(sr, d, 671), sr, (t) => 1900 + 900 * w(t), 0.6);
  amp(y, sr, (t) => 0.8 - 0.55 * near(t, 0.62, 6) - 0.6 * near(t, 1.5, 5));
  put(y, amp(tone(sr, d, (t) => 90 + 4200 * Math.abs(t - 0.62) + 40 * w(t * 3)), sr, (t) => 0.4 * near(t, 0.62, 3.2))); put(y, amp(tone(sr, d, (t) => 70 + 3600 * Math.abs(t - 1.5)), sr, (t) => 0.4 * near(t, 1.5, 3)));
  put(y, amp(bp(snippet(sr, d), sr, 1500, 0.8), sr, (t) => 1.6 * near(t, 0.62, 7) + 1.9 * near(t, 1.52, 5)));
  return env(crush(y, sr, 14000, 9), sr, 0, [0.03, 1], [d - 0.13, 1], [0.1, 0]);
});
s('flash', 'Camera flash', 'ഫ്ലാഷ് മിന്നൽ', (sr) => sum(sr, 1.2, [burst(sr, 681, 2600, 0.5, 0.02), 0, 2.2], [thump(sr, 120, 0.06), 0, 0.7], [env(tone(sr, 1.1, glide(2300, 9800, 1.05, -1.5)), sr, 0, [0.08, 0.2], [0.7, 0.14], [0.3, 0])], [env(tone(sr, 1.1, glide(2307, 9860, 1.05, -1.5)), sr, 0, [0.08, 0.14], [0.7, 0.1], [0.3, 0])]));
s('zoom-in', 'Zoom in', 'സൂം ഇൻ', (sr) => room(mix(sr, 0.9, [air(sr, { dur: 0.36, peak: 0.88, f: [260, 3200, 3600], q: 1.4, low: 0.8, seed: 691, pan: [0, 0], curve: [3, -1] })], [thump(sr, 50, 0.42, 2, 2.4), 0.31, 1.1], [burst(sr, 695, 1500, 0.5, 0.03), 0.31, 1.2]), sr, 0.2, { t60: 0.8, low: 80 }));
s('freeze', 'Freeze', 'ഫ്രീസ്', (sr) => {
  const y = shards(sr, 60, 0.7, 77, { lo: 3000, hi: 12000, ring: 0.12, late: 0.8 });
  add(y, each(wide(sr, 0.75, 701), (c) => env(hp(c, sr, glide(2500, 7500, 0.6)), sr, 0, [0.6, 0.5, 2], [0.12, 0, -3])));
  add(y, sum(sr, 0.5, [burst(sr, 705, 3800, 0.5, 0.02), 0, 1.6], [modes(sr, 0.5, [[2637, 0.5, 0.5], [3951, 0.4, 0.4], [5274, 0.3, 0.3]])]), 0.62 * sr, 0.9);
  return room(y, sr, 0.35, { t60: 1.2, low: 600 });
});
