/** The world outside and at home: weather, water, animals, streets, vehicles and the kitchen. Steady ones are loops. */
import type { Stereo } from '../types';
import { add, amp, bp, buf, burst, chorus, clamp, coarse, cycle, drive, each, env, gain, glide, hp, lp, modes, noise, passBy, perc, play, points, put, rng, room, SAW, seam, stereo, sum, sweepPan, tone, unison, wander, wide, type Buf, type Mode } from '../synth';
import { bell, kaimani, metal, thump } from '../drums';
import { air, babble, bed, blow, book, fold, grid, pool, scatter, strokes, throat } from './kit';

const { list, group, s } = book();
export const WORLD = list;
const outdoors = { t60: 1.3, size: 1.3, damp: 4200, low: 200, pre: 0.03 };

/* ------------------------------------------------------------------ nature */
group('nature', { loud: -17 });

const drops = (sr: number, seed: number, lo: number, hi: number, d = 0.004): ((i: number) => Buf) => { const r = rng(seed); return pool(28, (i) => burst(sr, seed + i, lo * (hi / lo) ** r(), 0.8, d * (0.4 + r()))); };
s('rain', 'Rain', 'മഴ', (sr) => {
  const d = 7, w = wander(1101, 1.2, d), y = bed(sr, d, 1102, 'pink', (c) => amp(gain(lp(hp(c, sr, 1100, 0.5), sr, 9500, 0.5), 0.8), sr, (t) => 1 + 0.12 * w(t)));
  scatter(y, sr, 800, 1103, drops(sr, 1104, 1300, 6500, 0.005), (r) => 0.12 + 1.5 * r() ** 4);
  return scatter(y, sr, 60, 1105, pool(10, (i) => perc(tone(sr, 0.03, glide(900 + 130 * i, 1700 + 200 * i, 0.02)), sr, 0.002, 0.025)), (r) => 0.06 + 0.25 * r());
}, { loop: true });
s('heavy-rain', 'Heavy rain', 'പെരുമഴ', (sr) => {
  const d = 7, w = wander(1111, 1, d), y = bed(sr, d, 1112, 'pink', (c) => amp(put(lp(hp(c.slice(), sr, 500, 0.5), sr, 11000, 0.5), lp(c, sr, 260), 0, 0.5), sr, (t) => 1 + 0.16 * w(t)));
  return scatter(y, sr, 900, 1113, drops(sr, 1114, 900, 5200, 0.006), (r) => 0.15 + 0.7 * r() ** 2);
}, { loop: true, loud: -15 });
s('rain-roof', 'Rain on a tiled roof', 'ഓടിൻപുറത്തെ മഴ', (sr) => {
  const d = 7, r = rng(1120), y = bed(sr, d, 1121, 'pink', (c) => gain(lp(hp(c, sr, 700, 0.5), sr, 6500, 0.5), 0.45)), tile = pool(18, (i) => put(modes(sr, 0.05, [[480 + 640 * r(), 1, 0.022], [1250 + 900 * r(), 0.7, 0.013]]), burst(sr, 1122 + i, 2600, 0.7, 0.003), 0, 0.8));
  scatter(y, sr, 620, 1141, tile, (q) => 0.1 + 0.45 * q() ** 2);
  // Water runs off the eaves into a puddle.
  const plip = pool(8, (i) => { const f = 480 + 70 * i; return put(perc(tone(sr, 0.07, glide(f, f * 2, 0.045)), sr, 0.002, 0.055, -3), burst(sr, 1150 + i, 2300, 0.8, 0.006), 0, 0.4); });
  for (const [gap, p, g] of [[0.35, -0.6, 0.5], [0.5, 0.55, 0.6], [0.7, 0.1, 0.4]]) for (let t = 0, i = 0; t < d - 1e-6; t += gap, i++) add(y, plip(i * 3 + Math.round(gap * 10)), (t + 0.05 * r()) * sr, g * (0.7 + 0.3 * r()), p, true);
  return y;
}, { loop: true });
/** Rolling low noise whose top falls as it moves away. */
const rumble = (sr: number, d: number, seed: number, from: number, to: number): Stereo => { const w = wander(seed, 3.2), v = wander(seed + 1, 9); return each(wide(sr, d, seed + 2, 'brown'), (c) => amp(lp(c, sr, glide(from, to, d * 0.7, -1.5)), sr, (t) => 0.45 + 0.55 * Math.abs(w(t)) + 0.3 * v(t))); };
s('thunder', 'Thunder', 'ഇടിവെട്ട്', (sr) => {
  const y = stereo(sr, 5.2), r = rng(1160);
  // A long bolt is heard piece by piece: a tearing crackle first, then the rest of it rolling in.
  for (let i = 0; i < 46; i++) { const t = 0.42 * r() ** 1.4; add(y, perc(lp(noise(sr, 0.09, 1161 + i), sr, 2200 + 6500 * r()), sr, 0.0006, 0.03 + 0.05 * r()), t * sr, (1 - t * 1.6) * (0.4 + 0.9 * r()), r() - 0.5); }
  add(y, noise(sr, 0.008, 1210), 0.03 * sr, 2.4); add(y, thump(sr, 44, 1, 2.4, 2.4), 0.05 * sr, 0.9);
  add(y, each(rumble(sr, 5, 1211, 1500, 90), (c) => env(c, sr, 0, [0.12, 1], [0.7, 0.8], [4.1, 0, -2.2])), 0.02 * sr, 3.2);
  return drive(room(y, sr, 0.3, { t60: 2.6, size: 1.4, damp: 2200, low: 50 }), 1.3);
}, { loud: -13 });
s('thunder-far', 'Distant thunder', 'ദൂരെ ഇടിമുഴക്കം', (sr) => drive(each(rumble(sr, 5.5, 1220, 800, 110), (c) => env(gain(c, 2.6), sr, 0, [0.8, 1, 1], [1, 0.7], [3.6, 0, -1.6])), 1.6), { loud: -17 });
s('wind', 'Wind', 'കാറ്റ്', (sr) => {
  const d = 8, w = wander(1230, 0.7, d), v = wander(1231, 1.6, d), g = (t: number): number => 0.6 + 0.4 * w(t);
  return bed(sr, d, 1232, 'pink', (c, i) => { const o = i * 0.35, x = bp(c.slice(), sr, (t) => 420 * 2 ** (1.1 * w(t + o)), 0.8); put(x, bp(c, sr, (t) => 900 * 2 ** (0.8 * v(t + o)), 5), 0, 0.5); return amp(x, sr, (t) => g(t + o) * (1 + 0.2 * v(t + o))); });
}, { loop: true, loud: -18 });
s('storm', 'Storm wind', 'കൊടുങ്കാറ്റ്', (sr) => {
  const d = 8, w = wander(1240, 0.9, d), v = wander(1241, 2.4, d);
  return bed(sr, d, 1242, 'pink', (c, i) => { const o = i * 0.3, h = (t: number): number => 620 * 2 ** (0.9 * w(t + o) + 0.25 * v(t)), x = bp(c.slice(), sr, (t) => 300 * 2 ** (0.9 * v(t + o)), 0.6); put(x, bp(c.slice(), sr, h, 14), 0, 1.5); put(x, bp(c, sr, (t) => h(t) * 1.52, 18), 0, 0.9); return amp(x, sr, (t) => 0.62 + 0.38 * w(t + o) + 0.2 * v(t)); });
}, { loop: true, loud: -15 });
s('sea', 'Sea shore', 'കടൽത്തിര', (sr) => {
  // Two waves: each gathers, breaks, and drains back through the sand.
  const d = 9.6, wave = (t: number): number => { const u = ((t / 4.8) % 1 + 1) % 1; return u < 0.3 ? 0.18 + 0.82 * (u / 0.3) ** 2.2 : 0.18 + 0.82 * Math.exp(-(u - 0.3) * 4.6) * (1 - ((u - 0.3) / 0.7) ** 6); };
  const y = bed(sr, d, 1250, 'pink', (c, i) => { const o = i * 0.22, g = (t: number): number => wave(t + o), x = amp(lp(c.slice(), sr, (t) => 450 + 6200 * g(t)), sr, g); return put(x, amp(hp(c, sr, 3800), sr, (t) => 0.5 * wave(t - 0.45 + o)), 0, -1); });
  add(y, bed(sr, d, 1255, 'brown', (c) => amp(lp(c, sr, 170), sr, (t) => 0.3 + 0.7 * wave(t + 0.25))), 0, 0.9);
  return y;
}, { loop: true });
s('stream', 'Stream', 'അരുവി', (sr) => {
  const d = 7, r = rng(1260), y = bed(sr, d, 1261, 'pink', (c) => gain(put(bp(c.slice(), sr, 1500, 0.5), hp(c, sr, 4200), 0, 0.4), 0.34)), blip = pool(40, () => { const f = 330 * 5 ** r(), l = 0.018 + 0.05 * r() * (900 / f) ** 0.4; return perc(tone(sr, l * 1.3, glide(f, f * (1.1 + 0.7 * r()), l)), sr, l * 0.15, l, -3); });
  return scatter(y, sr, 640, 1262, blip, (q) => 0.05 + 0.3 * q() ** 2.2, 1.7);
}, { loop: true });
s('waterfall', 'Waterfall', 'വെള്ളച്ചാട്ടം', (sr) => { const d = 6, w = wander(1270, 3, d); return bed(sr, d, 1271, 'pink', (c, i) => { const x = lp(c.slice(), sr, 5200, 0.5); put(x, lp(c.slice(), sr, 210), 0, 0.9); put(x, hp(c, sr, 5500), 0, -0.35); return amp(x, sr, (t) => 1 + 0.12 * w(t + i * 0.6)); }); }, { loop: true, loud: -15 });
s('drip', 'Dripping water', 'ഇറ്റുവീഴുന്ന വെള്ളം', (sr) => {
  const y = stereo(sr, 3.6); ([[0, 640, 0], [0.86, 720, 0.3], [1.5, 600, -0.3], [2.5, 690, 0.1]] as const).forEach(([t, f, p], i) => { add(y, sum(sr, 0.2, [burst(sr, 1280 + i, 3000, 0.8, 0.004), 0, 0.5], [perc(tone(sr, 0.12, glide(f, f * 1.95, 0.05, 1)), sr, 0.002, 0.1, -4), 0.012], [perc(tone(sr, 0.05, glide(f * 1.7, f * 2.8, 0.03)), sr, 0.002, 0.04), 0.1, 0.25]), t * sr, 1, p); });
  return room(y, sr, 0.55, { t60: 1.9, size: 1, damp: 6500, low: 250 });
});
s('splash', 'Splash', 'വെള്ളം തെറിക്കൽ', (sr) => {
  // The slap on the surface, the hollow that closes behind the stone, then the drops that come back down.
  const y = wide(sr, 2, 1290), r = rng(1291);
  each(y, (c) => { const low = env(lp(c.slice(), sr, glide(2600, 500, 0.4)), sr, 0, [0.004, 1], [0.4, 0, -4]); env(bp(c, sr, glide(1500, 5200, 0.5), 0.5), sr, 0, [0.03, 0.9], [0.95, 0, -4]); put(c, low, 0, 1.1); });
  add(y, perc(tone(sr, 0.3, glide(150, 460, 0.2, 1.5)), sr, 0.02, 0.24, -3), 0.09 * sr, 0.55); add(y, perc(tone(sr, 0.12, glide(330, 820, 0.09, 1)), sr, 0.006, 0.1, -3), 0.27 * sr, 0.3, 0.2);
  for (let i = 0; i < 46; i++) { const t = 0.3 + 1.35 * r() ** 1.5, f = 700 * 4.5 ** r(), l = 0.014 + 0.03 * r(); add(y, perc(tone(sr, l * 1.3, glide(f, f * (1.3 + 0.7 * r()), l)), sr, l * 0.12, l, -3), t * sr, (0.1 + 0.36 * r()) * (1.15 - t / 1.8), r() * 1.7 - 0.85); }
  return room(y, sr, 0.12, outdoors);
});
/** One bird note: a whistled path through [time, Hz] points. */
const tweet = (sr: number, path: [number, number][], h2 = 0.1): Buf => { const d = path[path.length - 1][0], f = points(path, true); return env(put(tone(sr, d, f), tone(sr, d, (t) => f(t) * 2), 0, h2), sr, 0, [d * 0.16, 1], [d * 0.6, 0.85], [d * 0.22, 0]); };
/** A few Kerala garden birds in the open air, each with its own phrase, going round a loop of `d` seconds. */
const birds = (rate: number, d: number, seed: number): Stereo => coarse(rate, 2, (sr) => {
  const y = stereo(sr, d), r = rng(seed), sing = (t: number, p: number, g: number, step: number, notes: Buf[]): void => notes.forEach((n, i) => add(y, n, ((t + i * step) % d) * sr, g, p, true));
  const slur = (k: number): Buf => tweet(sr, [[0, 2050 * k], [0.05, 2650 * k], [0.13, 2250 * k]]), up = tweet(sr, [[0, 3100], [0.1, 4700]]), tsi = tweet(sr, [[0, 6900], [0.035, 6300]], 0), long = tweet(sr, [[0, 1850], [0.12, 2300], [0.3, 2050]]), roll = tweet(sr, [[0, 3300], [0.02, 3900], [0.045, 3000]]);
  sing(0.2, -0.6, 0.5, 0.17, [slur(1), slur(1.12), slur(0.94), slur(1.05)]); sing(d * 0.55, -0.6, 0.45, 0.17, [slur(1.1), slur(0.95), slur(1.2)]);
  sing(d * 0.22, 0.7, 0.3, 0.24, Array(6).fill(up)); sing(d * 0.78, 0.65, 0.26, 0.24, Array(5).fill(up));
  sing(d * 0.4, 0.2, 0.16, 0.105, Array(9).fill(tsi)); sing(d * 0.9, -0.2, 0.13, 0.105, Array(7).fill(tsi));
  sing(d * 0.14, 0.35, 0.36, 0.36, [long, tweet(sr, [[0, 2700], [0.22, 2350]])]); sing(d * 0.66, 0.4, 0.34, 0.33, [tweet(sr, [[0, 2300], [0.16, 3050]]), long, tweet(sr, [[0, 2900], [0.2, 2000]])]);
  sing(d * (0.48 + 0.02 * r()), -0.25, 0.28, 0.05, Array(12).fill(roll));
  return fold(room(y, sr, 0.35, outdoors), sr, d);
}, true);
s('birds', 'Birdsong', 'കിളികൾ', (sr) => { const d = 8; return add(birds(sr, d, 1290), bed(sr, d, 1291, 'pink', (c) => bp(c, sr, 1200, 0.4)), 0, 0.018); }, { loop: true });
s('crickets', 'Night crickets', 'ചീവീടുകളുടെ രാത്രി', (sr) => {
  const d = 6, y = stereo(sr, d);
  for (const [f, gap, n, p, g] of [[4350, 0.6, 4, -0.6, 0.6], [4720, 0.75, 3, 0.55, 0.5], [3980, 1, 5, 0.1, 0.35], [5150, 0.5, 2, 0.85, 0.22]]) { const one = env(put(tone(sr, 0.024, f), tone(sr, 0.024, f * 2), 0, 0.12), sr, 0, [0.008, 1], [0.0155, 0]); for (let k = 0; k * gap < d - 1e-6; k++) for (let i = 0; i < n; i++) add(y, one, (k * gap + i * 0.038 + p * 0.1 + 0.1) * sr, g * (0.7 + 0.3 * (i / n)), p, true); }
  for (const [f, m, p] of [[6100, 46, 0.4], [6620, 53, -0.5]]) add(y, amp(tone(sr, d, f), sr, (t) => 0.5 + 0.5 * Math.sin(6.2832 * m * t)), 0, 0.09, p);
  return add(fold(room(y, sr, 0.2, outdoors), sr, d), bed(sr, d, 1300, 'pink', (c) => bp(c, sr, 500, 0.4)), 0, 0.05);
}, { loop: true, loud: -19 });
s('frog', 'Frogs after rain', 'തവളക്കരച്ചിൽ', (sr) => {
  const y = stereo(sr, 3.8), croak = (k: number, seed: number): Buf => { const beat = pool(4, (i) => put(modes(sr, 0.03, [[640 * k + 12 * i, 1, 0.014], [1280 * k, 0.65, 0.01], [2350 * k, 0.3, 0.006]]), burst(sr, seed + i, 900 * k, 0.8, 0.004), 0, 0.5)); return sum(sr, 0.6, [strokes(sr, 0.075, (t) => 120 + 400 * t, beat, (t) => 0.6 + 5 * t, { extra: 0.04 })], [lp(strokes(sr, 0.31, (t) => 74 - 50 * t, beat, (t) => Math.sin(Math.PI * Math.min(1, (t + 0.03) / 0.34)), { extra: 0.05 }), sr, glide(3200, 1100, 0.3)), 0.12, 1.1]); };
  const a = croak(1, 1310), b = croak(0.74, 1320), c = croak(1.28, 1330);
  for (const t of [0, 1.05, 2.1]) add(y, a, t * sr, 1, -0.3); for (const t of [0.58, 1.7, 2.75]) add(y, b, t * sr, 0.7, 0.5); for (const t of [0.35, 1.38, 2.45, 2.95]) add(y, c, t * sr, 0.3, 0.8);
  return room(y, sr, 0.22, outdoors);
});
s('fire', 'Fire crackling', 'തീയെരിയൽ', (sr) => {
  const d = 7, w = wander(1340, 3, d), v = wander(1341, 11, d), y = bed(sr, d, 1342, 'brown', (c, i) => amp(put(lp(c.slice(), sr, 240), bp(c, sr, 800, 0.5), 0, 0.7), sr, (t) => 0.55 + 0.25 * w(t + i * 0.5) + 0.2 * v(t)));
  gain(y, 0.8); scatter(y, sr, 230, 1343, drops(sr, 1344, 1400, 7000, 0.004), (r) => 0.15 + 1.2 * r() ** 4);
  return scatter(y, sr, 14, 1375, pool(6, (i) => sum(sr, 0.05, [burst(sr, 1376 + i, 1700, 0.6, 0.014)], [burst(sr, 1386 + i, 4200, 0.7, 0.004), 0, 1])), (r) => 0.9 + 1.1 * r(), 1);
}, { loop: true });
s('leaves', 'Rustling leaves', 'ഇലയനക്കം', (sr) => { const d = 6, w = wander(1400, 0.9, d), g = (t: number): number => (0.5 + 0.5 * w(t)) ** 1.6 + 0.12, y = bed(sr, d, 1401, 'white', (c, i) => amp(lp(hp(c, sr, 2300, 0.5), sr, 9000, 0.5), sr, (t) => 0.5 * g(t + i * 0.2))), r = rng(1402), tip = drops(sr, 1403, 2600, 8000, 0.005); for (let i = 0; i < 520; i++) { const t = r() * d; add(y, tip(i), t * sr, 1.1 * g(t) * r() ** 2, r() * 1.7 - 0.85, true); } return y; }, { loop: true, loud: -20 });

/* animals */
s('crow', 'Crow', 'കാക്ക', (sr) => {
  const y = stereo(sr, 1.9), kaa = (d: number, f: number, seed: number): Buf => env(throat(sr, d, points([[0, f * 0.9], [0.04, f * 1.08], [d * 0.6, f], [d, f * 0.8]]), [[(t) => 900 + 500 * Math.min(1, t / 0.06), 3, 1], [2050, 4, 0.8], [3300, 5, 0.4]], { slope: 0.2, rough: 0.75, breath: 0.35, shake: 0.035, seed }), sr, 0, [0.02, 1], [d * 0.6, 0.85], [d * 0.34, 0]);
  add(y, kaa(0.33, 455, 1420), 0, 0.95); add(y, kaa(0.3, 440, 1423), 0.47 * sr, 1); add(y, kaa(0.38, 430, 1426), 0.95 * sr, 0.9);
  return room(y, sr, 0.2, outdoors);
});
s('koel', 'Koel', 'കുയിൽ', (sr) => {
  // Each "ku-ooo" is higher and stronger than the one before, until it breaks off.
  const y = stereo(sr, 4.6);
  for (let i = 0, t = 0; i < 6; i++) { const f = 740 * 1.062 ** i, d = 0.46, n = env(blow(sr, d, points([[0, f * 0.93], [0.07, f], [0.13, f * 0.97], [0.36, f * 1.33], [d, f * 1.27]], true), { breath: 0.02, h2: 0.1, h3: 0.035, seed: 1430 + i }), sr, 0, [0.03, 0.7], [0.06, 0.4], [0.18, 1], [0.12, 0.8], [0.07, 0]); add(y, n, t * sr, 0.55 + 0.09 * i, 0.15); t += 0.73 - 0.028 * i; }
  return room(y, sr, 0.35, outdoors);
});
s('vishu-bird', 'Vishu bird', 'വിഷുപ്പക്ഷി', (sr) => {
  const y = stereo(sr, 4.2), n = (f: number, d: number, seed: number): Buf => env(blow(sr, d, points([[0, f * 0.96], [d * 0.3, f], [d, f * 0.94]]), { breath: 0.03, h2: 0.09, h3: 0.03, seed }), sr, 0, [0.025, 1], [d * 0.55, 0.85], [d * 0.3, 0]);
  for (const t of [0, 2]) [[0, 865, 0.2], [0.27, 850, 0.19], [0.55, 705, 0.2], [0.85, 612, 0.32]].forEach(([u, f, d], i) => add(y, n(f, d, 1440 + i), (t + u) * sr, [0.85, 0.9, 1, 0.9][i], -0.15));
  return room(y, sr, 0.35, outdoors);
});
s('rooster', 'Rooster', 'പൂവൻകോഴി', (sr) => {
  const y = stereo(sr, 2.7), v = (d: number, p: [number, number][], g: [number, number][], seed: number, rough = 0.25): Buf => amp(throat(sr, d, points(p), [[(t) => 1100 + 0.5 * points(p)(t), 2.5, 1], [2300, 3.5, 0.9], [3700, 4, 0.5]], { slope: 0.35, rough, breath: 0.14, seed }), sr, points(g));
  add(y, v(0.17, [[0, 420], [0.06, 560], [0.17, 500]], [[0, 0], [0.02, 0.8], [0.12, 0.7], [0.17, 0]], 1450), 0); add(y, v(0.13, [[0, 600], [0.06, 720], [0.13, 660]], [[0, 0], [0.02, 0.8], [0.09, 0.7], [0.13, 0]], 1453), 0.23 * sr);
  add(y, v(0.28, [[0, 640], [0.08, 860], [0.28, 830]], [[0, 0], [0.03, 1], [0.22, 0.9], [0.28, 0]], 1456), 0.41 * sr); add(y, v(1.15, [[0, 760], [0.12, 960], [0.5, 900], [0.85, 640], [1.15, 380]], [[0, 0], [0.04, 1], [0.6, 0.95], [1, 0.5], [1.15, 0]], 1459, 0.4), 0.74 * sr);
  return room(y, sr, 0.22, outdoors);
});
s('owl', 'Owl', 'മൂങ്ങ', (sr) => {
  const y = stereo(sr, 3.2), hoo = (d: number, f: number, seed: number): Buf => env(blow(sr, d, points([[0, f * 0.92], [d * 0.35, f], [d, f * 0.9]]), { breath: 0.035, h2: 0.06, h3: 0.05, seed, q: 4 }), sr, 0, [Math.min(0.06, d * 0.2), 1], [d * 0.45, 0.9], [d * 0.33, 0]);
  add(y, hoo(0.42, 395, 1470), 0, 0.9); add(y, hoo(0.17, 385, 1471), 0.78 * sr, 0.7); add(y, hoo(0.2, 390, 1472), 1.06 * sr, 0.85); add(y, hoo(0.62, 380, 1473), 1.42 * sr, 1);
  return room(y, sr, 0.5, { ...outdoors, t60: 2 });
});
s('dog', 'Dog bark', 'നായ കുര', (sr) => {
  const y = stereo(sr, 1.7), bark = (k: number, seed: number): Buf => { const d = 0.19; return drive(env(throat(sr, d, points([[0, 260 * k], [0.03, 520 * k], [0.08, 450 * k], [d, 210 * k]]), [[points([[0, 480], [0.04, 980], [d, 560]]), 3, 1], [points([[0, 1300], [0.04, 1850], [d, 1200]]), 4, 0.7], [2900, 5, 0.3]], { slope: 0.5, rough: 0.55, breath: 0.5, seed }), sr, 0, [0.008, 1], [0.08, 0.8], [0.1, 0, -1.5]), 1.6); };
  [[0, 1], [0.34, 0.97], [0.92, 1.03], [1.24, 0.95]].forEach(([t, k], i) => add(y, bark(k, 1480 + i * 4), t * sr, i % 2 ? 0.9 : 1));
  return room(y, sr, 0.16, outdoors);
});
s('cat', 'Cat', 'പൂച്ച', (sr) => {
  const d = 0.8, x = throat(sr, d, points([[0, 470], [0.18, 690], [0.45, 650], [d, 430]]), [[points([[0, 380], [0.2, 950], [0.5, 780], [d, 420]]), 4, 1], [points([[0, 2300], [0.2, 1750], [0.55, 1150], [d, 850]]), 5, 0.75], [3400, 6, 0.25]], { slope: 0.55, rough: 0.08, breath: 0.09, shake: 0.012, seed: 1500 });
  return room(env(x, sr, 0, [0.1, 0.8], [0.2, 1], [0.25, 0.8], [0.24, 0]), sr, 0.12, { t60: 0.6, size: 0.6 });
});
s('cow', 'Cow', 'പശു അമറൽ', (sr) => {
  // "Mm-baaaw": hummed through the nose, then the mouth opens.
  const d = 1.75, x = throat(sr, d, points([[0, 118], [0.3, 140], [0.8, 172], [1.3, 158], [d, 104]]), [[points([[0, 230], [0.32, 260], [0.55, 560], [1.3, 520], [d, 330]]), 4, 1], [points([[0, 700], [0.32, 750], [0.6, 1050], [d, 700]]), 5, 0.55], [2400, 5, 0.18]], { slope: 0.55, rough: 0.3, breath: 0.12, shake: 0.018, seed: 1505 });
  return room(env(x, sr, 0, [0.12, 0.45], [0.2, 0.5], [0.22, 1], [0.7, 0.9], [0.5, 0]), sr, 0.2, outdoors);
});
s('goat', 'Goat', 'ആട്', (sr) => {
  const d = 0.95, sh = (t: number): number => Math.sin(6.2832 * 9.5 * t) * clamp(t * 5, 0, 1), x = throat(sr, d, (t) => points([[0, 300], [0.1, 385], [0.6, 360], [d, 290]])(t) * (1 + 0.05 * sh(t)), [[720, 4, 1], [1700, 5, 0.8], [2700, 5, 0.4], [3800, 6, 0.2]], { slope: 0.4, rough: 0.3, breath: 0.16, seed: 1510 });
  return room(env(amp(x, sr, (t) => 0.62 + 0.38 * sh(t)), sr, 0, [0.03, 1], [0.6, 0.85], [0.31, 0]), sr, 0.16, outdoors);
});
s('elephant', 'Elephant trumpet', 'ആനയുടെ ചിന്നംവിളി', (sr) => {
  const y = stereo(sr, 2.9), blast = (d: number, k: number, seed: number): Buf => { const p = points([[0, 250 * k], [0.1, 430 * k], [d * 0.45, 640 * k], [d * 0.7, 600 * k], [d, 330 * k]]); return drive(env(throat(sr, d, p, [[(t) => p(t) * 2.1, 1.6, 1], [2300, 1.8, 0.9], [3900, 2.5, 0.5], [620, 2, 0.5]], { slope: 0.12, rough: 0.5, breath: 0.4, shake: 0.03, seed }), sr, 0, [0.06, 1], [d * 0.6, 0.95], [d * 0.33, 0]), 1.5); };
  add(y, blast(1.25, 1, 1520), 0, 1, -0.05); add(y, blast(0.55, 0.82, 1523), 1.45 * sr, 0.65, 0.05);
  return room(y, sr, 0.28, { ...outdoors, t60: 1.8 });
}, { loud: -14 });
s('bee', 'Bee', 'തേനീച്ച', (sr) => {
  const d = 2.8, w = wander(1530, 4), v = wander(1531, 22), near = (t: number): number => 0.35 + 0.65 * Math.exp(-(((t - 1.3) * 1.7) ** 2)), x = play(sr, d, cycle(sr, 300, (k) => 0.5 / k ** 0.6), (t) => 232 * (1 + 0.07 * w(t) + 0.018 * v(t)));
  const y = put(bp(x.slice(), sr, 520, 1), bp(x, sr, (t) => 1500 + 1500 * near(t), 1), 0, 0.7);
  return each(sweepPan(amp(y, sr, (t) => near(t) * (1 + 0.15 * v(t))), sr, (t) => clamp((t - 1.3) * 0.9 + 0.3 * w(t), -0.9, 0.9)), (c) => env(c, sr, 0, [0.3, 1], [2.1, 1], [0.38, 0]));
});
s('mosquito', 'Mosquito', 'കൊതുക്', (sr) => {
  const d = 2.9, w = wander(1535, 3), v = wander(1536, 14), near = (t: number): number => 0.2 + 0.5 * Math.exp(-(((t - 0.8) * 3) ** 2)) + 0.8 * Math.exp(-(((t - 2) * 2.4) ** 2)), x = hp(play(sr, d, cycle(sr, 720, (k) => 0.5 / k ** 0.8, 14), (t) => 605 * (1 + 0.05 * w(t) + 0.012 * v(t)) * (1 + 0.03 * near(t))), sr, 480);
  return each(sweepPan(amp(x, sr, near), sr, (t) => 0.9 * Math.sin(2.1 * t - 1.7)), (c) => env(c, sr, 0, [0.3, 1], [2.2, 1], [0.38, 0]));
}, { loud: -19 });

/* ------------------------------------------------------------------ places and vehicles */
group('ambience', { loud: -18 });

const bang1 = (sr: number, f: number, seed: number, crack = 1, d = 0.05): Buf => sum(sr, d * 2.4, [thump(sr, f, d * 1.5, 0.5, 1.6)], [lp(perc(noise(sr, d * 2, seed), sr, 0.0008, d, -4), sr, 900 + 1400 * crack), 0, 1.1 * crack]);
/** A vehicle horn: buzzing reeds or a steel plate, bright and flat. */
const honk = (sr: number, d: number, fs: number[], bright = 1): Buf => { const y = buf(sr, d); fs.forEach((f, i) => put(y, play(sr, d, cycle(sr, f, (k) => 0.4 / (1 + ((k * f) / (2300 * bright)) ** 2) / k ** 0.25), (t) => f * (1 - 0.03 * Math.exp(-t / 0.02)), i * 0.3), 0, 0.6)); return env(drive(y, 1.2), sr, 0, [0.008, 1], [d - 0.04, 0.95], [0.03, 0]); };
s('city', 'City traffic', 'നഗരത്തിരക്ക്', (sr) => {
  const d = 8, y = bed(sr, d, 1601, 'brown', (c) => put(lp(c.slice(), sr, 420), bp(c, sr, 1100, 0.4), 0, 0.9)), r = rng(1602);
  gain(y, 0.8);
  const cars = pool(2, (i) => air(sr, { dur: 2.7 + 0.8 * r(), peak: 0.5, f: [190, 560 + 260 * i, 170], q: 0.7, low: 1.3, hiss: 0.12, seed: 1603 + i * 5, pan: i ? [0.9, -0.9] : [-0.9, 0.9] }));
  [0, 2.05, 4.3, 6].forEach((t, i) => add(y, cars(i), t * sr, i < 2 ? 0.55 : 0.4, 0, true));
  const far = stereo(sr, d); for (const [t, l, f, p, g] of [[0.7, 0.14, [420, 510], 0.6, 0.5], [0.95, 0.3, [420, 510], 0.6, 0.5], [2.9, 0.22, [330, 415], -0.7, 0.35], [4.6, 0.09, [610, 760], 0.2, 0.3], [4.74, 0.09, [610, 760], 0.2, 0.3], [4.9, 0.2, [610, 760], 0.2, 0.3], [6.5, 0.45, [277, 349], -0.3, 0.3]] as [number, number, number[], number, number][]) add(far, lp(honk(sr, l, f), sr, 1900), t * sr, g * 0.5, p, true);
  return add(add(y, fold(room(far, sr, 0.9, { t60: 1.4, damp: 2500, size: 1.3 }), sr, d)), babble(sr, d, 5, 1630, { width: 1 }), 0, 0.3);
}, { loop: true, loud: -16 });
s('tea-shop', 'Tea shop', 'ചായക്കടയിലെ ബഹളം', (sr) => {
  const d = 8, r = rng(1640), y = babble(sr, d, 11, 1641, { from: 95, to: 210, pace: 5 });
  const cup = pool(6, (i) => { const f = 2300 + 420 * i; return put(modes(sr, 0.4, [[f, 1, 0.22], [f * 1.61, 0.6, 0.15], [f * 2.47, 0.45, 0.09]]), burst(sr, 1660 + i, 4500, 0.7, 0.003), 0, 0.8); }), steel = pool(3, (i) => metal(sr, 0.5, 900 + 160 * i, 9000, 9, 0.45, 1670 + i, { tilt: 0.3 }));
  for (let i = 0; i < 15; i++) { const t = r() * d; add(y, cup(i), t * sr, 0.1 + 0.16 * r(), r() * 1.6 - 0.8, true); if (i % 3 === 0) add(y, cup(i + 1), (t + 0.09) * sr, 0.14, 0.3, true); }
  for (let i = 0; i < 4; i++) add(y, steel(i), r() * d * sr, 0.07 + 0.05 * r(), r() - 0.5, true);
  // Tea is thrown from tumbler to tumbler, high above the glass.
  for (const t of [1.6, 2.5, 5.7]) add(y, env(bp(noise(sr, 0.75, 1680 + t), sr, glide(900, 1700, 0.7), 1.1), sr, 0, [0.12, 1], [0.5, 0.8], [0.12, 0]), t * sr, 0.3, 0.5, true);
  return add(fold(room(y, sr, 0.3, { t60: 0.6, size: 0.7, damp: 4000 }), sr, d), bed(sr, d, 1690, 'pink', (c) => bp(c, sr, 3000, 0.5)), 0, 0.05);
}, { loop: true });
s('train', 'Train', 'തീവണ്ടി', (sr) => {
  const gap = 0.7, d = gap * 12, w = wander(1700, 2, d), y = bed(sr, d, 1701, 'brown', (c, i) => amp(put(lp(c.slice(), sr, 330), bp(c, sr, 900, 0.5), 0, 1), sr, (t) => 0.75 + 0.2 * w(t + i * 0.4)));
  const joint = pool(4, (i) => sum(sr, 0.2, [thump(sr, 78 + 3 * i, 0.09, 0.5)], [modes(sr, 0.12, [[315, 0.6, 0.05], [742 + 9 * i, 0.5, 0.04], [1530, 0.35, 0.03]])], [burst(sr, 1705 + i, 1500, 0.6, 0.012), 0, 1.4]));
  for (let k = 0; k < 12; k++) [[0, 1], [0.085, 0.85], [0.31, 0.7], [0.395, 0.62]].forEach(([t, g], i) => add(y, joint(k + i), (k * gap + t) * sr, g * 0.85, i < 2 ? -0.25 : 0.25, true));
  add(y, amp(bp(noise(sr, d, 1710), sr, 3400, 6), sr, (t) => Math.max(0, w(t * 2) - 0.2) * 0.5 * Math.min(1, (d - t) * 9, t * 9)), 0, 0.5, 0.5);
  return y;
}, { loop: true, loud: -16 });
s('train-horn', 'Train horn', 'തീവണ്ടിയുടെ ചൂളംവിളി', (sr) => { const y = stereo(sr, 3), one = (d: number): Buf => env(lp(honk(sr, d, [311, 370, 466], 0.8), sr, 2600), sr, 0, [0.07, 1], [d - 0.2, 1], [0.12, 0]); add(y, one(0.55), 0, 0.9); add(y, one(1.5), 0.8 * sr); return room(y, sr, 0.55, { t60: 2.4, size: 1.4, damp: 2600, pre: 0.05 }); }, { loud: -14 });
s('bus', 'Bus engine', 'ബസ് എഞ്ചിൻ', (sr) => {
  // Six cylinders, no two alike, so the idle has a slow lope.
  const d = 6, fire = pool(6, (i) => sum(sr, 0.12, [bang1(sr, 62 + 3 * ((i * 5) % 6), 1720 + i, 0.6 + 0.1 * ((i * 7) % 6), 0.04), 0, 0.85 + 0.08 * ((i * 11) % 5)], [burst(sr, 1730 + i, 1900 + 150 * i, 0.9, 0.006), 0.004, 0.55]));
  const y = strokes(sr, d, () => 29, fire, () => 1, { jitter: 0.04 }), z = stereo(sr, d + 0.2); add(z, y, 0, 1, -0.1); add(z, bp(y.slice(), sr, 210, 2), 0.004 * sr, 0.9, 0.35);
  const rattle = pool(5, (i) => modes(sr, 0.03, [[2700 + 260 * i, 0.5, 0.014], [4300, 0.3, 0.01]])); for (let i = 0, r = rng(1740); i < 90; i++) add(z, rattle(i), r() * d * sr, 0.35 * r(), 0.6 * r(), true);
  return add(fold(room(z, sr, 0.12, { t60: 0.5, size: 0.6, low: 40 }), sr, d), bed(sr, d, 1741, 'brown', (c) => lp(c, sr, 300)), 0, 0.5);
}, { loop: true });
const autoFire = (sr: number): ((i: number) => Buf) => pool(8, (i) => sum(sr, 0.11, [bang1(sr, 88 + 5 * ((i * 3) % 4), 1750 + i, 0.8 + 0.25 * ((i * 3) % 4), 0.03), 0, 0.8 + 0.1 * ((i * 5) % 4)], [modes(sr, 0.05, [[385, 0.6, 0.028], [815, 0.45, 0.02], [1650 + 25 * ((i * 5) % 8), 0.3, 0.014]])], [modes(sr, 0.04, [[3350 + 18 * ((i * 5) % 8), 0.3, 0.02], [4700, 0.2, 0.014]]), 0.009, 0.8]));
s('auto', 'Auto-rickshaw', 'ഓട്ടോറിക്ഷ', (sr) => { const d = 5, w = wander(1760, 2.5, d), z = stereo(sr, d + 0.2), y = strokes(sr, d, (t) => 23 + 1.6 * w(t), autoFire(sr), (_, i) => (i % 13 === 7 ? 0.45 : 0.9), { jitter: 0.09 }); add(z, y); add(z, bp(y.slice(), sr, 520, 1.6), 0.003 * sr, 0.6, 0.3); return fold(room(z, sr, 0.1, { t60: 0.4, size: 0.5 }), sr, d); }, { loop: true, loud: -16 });
s('auto-pass', 'Auto passing', 'ഓട്ടോ പായുന്നു', (sr) => {
  const d = 4, y = strokes(sr, d, (t) => 47 + 5 * t, autoFire(sr), () => 0.9, { jitter: 0.05, extra: 0 }), pipe = bp(y.slice(), sr, 640, 2); put(y, pipe, 0, 0.9); put(y, bp(noise(sr, d, 1770, 'pink'), sr, 1100, 0.5), 0, 0.22);
  return each(passBy(y, sr, 11, 3.6, 1.9), (c) => env(c, sr, 0, [0.7, 1], [2, 1], [1.28, 0, -1]));
}, { loud: -15 });
s('bike', 'Motorbike start', 'ബൈക്ക് സ്റ്റാർട്ട്', (sr) => {
  const y = buf(sr, 4.6), kickArm = pool(4, (i) => sum(sr, 0.05, [burst(sr, 1780 + i, 1500, 0.8, 0.008)], [bang1(sr, 70, 1785 + i, 0.3, 0.03), 0, 0.5])), rate = points([[0, 15], [0.5, 12], [1.1, 13], [1.5, 38], [2, 33], [2.5, 14], [4, 12]]), hit = pool(6, (i) => sum(sr, 0.2, [bang1(sr, 64 + 3 * (i % 3), 1790 + i, 0.7 + 0.12 * i, 0.055)], [modes(sr, 0.12, [[142, 0.6, 0.07], [330, 0.4, 0.045]])]));
  put(y, strokes(sr, 0.42, (t) => 26 - 20 * t, kickArm, (t) => 0.9 - t)); put(y, strokes(sr, 3.6, rate, hit, (t) => points([[0, 0.6], [0.5, 0.75], [1.3, 1.15], [2.1, 1], [2.6, 0.8], [3.6, 0.6]])(t), { jitter: 0.05 }), 0.52 * sr);
  return room(env(y, sr, 1, [3.4, 1], [0.8, 0]), sr, 0.14, { t60: 0.6, low: 50 });
}, { loud: -14 });
s('car-pass', 'Car passing', 'വണ്ടി പാഞ്ഞുപോക്ക്', (sr) => {
  const d = 3.2, y = bp(noise(sr, d, 1800, 'pink'), sr, 950, 0.5); put(y, bp(noise(sr, d, 1801), sr, 2600, 0.7), 0, 0.3); put(y, lp(tone(sr, d, (t) => 104 + 3 * Math.sin(9 * t), 'saw'), sr, 620), 0, 0.5);
  return each(passBy(y, sr, 24, 4, 1.45), (c) => env(c, sr, 0, [0.6, 1], [1.5, 1], [1.08, 0, -1]));
}, { loud: -15 });
s('temple-yard', 'Temple yard', 'അമ്പലമുറ്റം', (sr) => {
  const d = 9, y = stereo(sr, d), big = bell(sr, 311, 3.6, 21), wee = kaimani(sr, 0.7, 2, 2200, 1);
  add(y, big, 0.4 * sr, 0.42, -0.45, true); add(y, big, 4.9 * sr, 0.3, -0.45, true); for (let i = 0; i < 9; i++) add(y, wee, (6.2 + i * 0.16) * sr, 0.07, 0.5, true);
  add(y, babble(sr, d, 6, 1811, { pace: 4 }), 0, 0.16);
  return add(add(fold(room(y, sr, 0.5, { t60: 1.8, size: 1.3, damp: 4500 }), sr, d), birds(sr, d, 1810), 0, 0.32), bed(sr, d, 1812, 'pink', (c) => bp(c, sr, 900, 0.4)), 0, 0.07);
}, { loop: true, loud: -13 });
s('village', 'Village morning', 'നാട്ടിൻപുറത്തെ പുലരി', (sr) => {
  const d = 9, y = stereo(sr, d), w = wander(1820, 0.8, d);
  const crowF = (t: number): number => 440 - 60 * t, caw = env(throat(sr, 0.3, crowF, [[1300, 3, 1], [2100, 4, 0.7]], { slope: 0.2, rough: 0.75, breath: 0.35, seed: 1822 }), sr, 0, [0.02, 1], [0.18, 0.8], [0.09, 0]);
  for (const t of [2.1, 2.55, 7.3]) add(y, lp(caw.slice(), sr, 2600), t * sr, 0.16, -0.75, true);
  const cock = points([[0, 560], [0.12, 830], [0.6, 800], [1.1, 420]]); add(y, lp(amp(throat(sr, 1.1, cock, [[1500, 2.5, 1], [2400, 3, 0.7]], { slope: 0.35, rough: 0.3, seed: 1824 }), sr, points([[0, 0], [0.06, 1], [0.7, 0.8], [1.1, 0]])), sr, 2300), 5.3 * sr, 0.2, 0.7, true);
  return add(add(fold(room(y, sr, 0.5, outdoors), sr, d), birds(sr, d, 1821), 0, 0.7), bed(sr, d, 1825, 'pink', (c, i) => amp(bp(c, sr, 2100, 0.4), sr, (t) => 0.6 + 0.4 * w(t + i * 0.4))), 0, 0.09);
}, { loop: true, loud: -19 });
s('boat', 'Backwater boat', 'കായലിലൂടെ ബോട്ട്', (sr) => {
  const d = 6.4, puff = pool(5, (i) => sum(sr, 0.2, [bang1(sr, 78 + 1.5 * ((i * 3) % 5), 1830 + i, 0.35, 0.06)], [modes(sr, 0.15, [[212 + 3 * ((i * 2) % 5), 0.6, 0.06], [410, 0.3, 0.04]])])), z = stereo(sr, d + 0.3), w = wander(1835, 5, d);
  add(z, strokes(sr, d, () => 7.5, puff, (_, i) => 0.85 + 0.15 * (i % 2), { jitter: 0.05 }), 0, 0.9, -0.15);
  const y = add(fold(room(z, sr, 0.2, { t60: 0.9, size: 1.2, damp: 2000, low: 50 }), sr, d), bed(sr, d, 1836, 'pink', (c, i) => amp(bp(c, sr, (t) => 750 + 350 * w(t + i), 0.6), sr, (t) => 0.4 + 0.3 * Math.sin((6.2832 * (t + i * 0.5)) / 1.6) + 0.2 * w(t + i))), 0, 0.7);
  return scatter(y, sr, 90, 1837, pool(12, (i) => perc(tone(sr, 0.05, glide(380 + 60 * i, 700 + 110 * i, 0.035)), sr, 0.003, 0.04)), (r) => 0.05 + 0.2 * r() ** 2);
}, { loop: true });
s('fan', 'Ceiling fan', 'ഫാൻ കറക്കം', (sr) => {
  const d = 4, y = bed(sr, d, 1850, 'pink', (c, i) => amp(lp(c, sr, 1100, 0.5), sr, (t) => 0.6 + 0.4 * Math.sin(6.2832 * 7.5 * t + i * 1.2) ** 3)), hum = put(tone(sr, d, 100), tone(sr, d, 200), 0, 0.5);
  add(y, hum, 0, 0.09); const creak = pool(2, (i) => sum(sr, 0.05, [modes(sr, 0.04, [[1450 + 200 * i, 0.5, 0.02], [2650, 0.3, 0.012]])], [burst(sr, 1855 + i, 1900, 0.8, 0.004)])); for (let i = 0; i < 10; i++) add(y, creak(i), (i * 0.4 + 0.12) * sr, i % 2 ? 0.1 : 0.16, 0.2, true);
  return y;
}, { loop: true, loud: -20 });
s('underwater', 'Underwater', 'വെള്ളത്തിനടിയിൽ', (sr) => {
  const d = 7, w = wander(1860, 0.8, d), r = rng(1861), y = bed(sr, d, 1862, 'brown', (c, i) => { const f = (t: number): number => 420 + 220 * w(t + i * 0.7), x = lp(hp(c, sr, 45), sr, f, 1.2); return put(x, bp(x.slice(), sr, f, 2.5), 0, 1.6); });
  for (let k = 0; k < 5; k++) { const t0 = r() * d, p = r() * 1.4 - 0.7; for (let i = 0; i < 11; i++) { const f = 240 + 420 * r() + 22 * i; add(y, perc(tone(sr, 0.09, glide(f, f * 1.7, 0.06)), sr, 0.006, 0.075, -3), ((t0 + i * 0.075 + 0.04 * r()) % d) * sr, 0.22 * r(), p + 0.02 * i, true); } }
  return y;
}, { loop: true });
s('space', 'Deep space', 'ബഹിരാകാശം', (rate) => coarse(rate, 4, (sr) => {
  const d = 8, x = stereo(sr, d + 1.2), w = wander(1870, 0.5, d), v = wander(1871, 0.9, d);
  for (const [f, g] of [[41.2, 1], [61.7, 0.6], [82.4, 0.5], [123.5, 0.25]]) add(x, unison(sr, d + 1.2, cycle(sr, f, SAW, 40), f, 3, 11, f), 0, g);
  each(x, (c) => lp(c, sr, (t) => 260 + 170 * w(t), 1.1)); [659, 988, 1319].forEach((f, i) => add(x, amp(tone(sr, d + 1.2, f), sr, (t) => Math.max(0, v(t + i * 2.3)) ** 2), 0, 0.06, i * 0.8 - 0.8)); add(x, each(wide(sr, d + 1.2, 1872), (c) => bp(c, sr, (t) => 1500 + 700 * w(t + 2), 3)), 0, 0.05);
  return seam(room(x, sr, 0.5, { t60: 2.6, size: 1.4, low: 40, tail: 0 }), sr, 1.2);
}, true), { loop: true });
s('cycle-bell', 'Bicycle bell', 'സൈക്കിൾ ബെൽ', (sr) => {
  const y = stereo(sr, 2), dome = pool(3, (i) => put(modes(sr, 0.9, [[2280, 0.8, 0.8], [2294, 0.5, 0.7], [4720, 0.6, 0.45], [7650, 0.4, 0.25], [10900, 0.2, 0.12]].map(([f, a, t]): Mode => [f, a * (0.85 + 0.07 * i), t])), burst(sr, 1880 + i, 6000, 0.7, 0.003), 0, 0.7));
  for (const t0 of [0, 0.42]) for (let i = 0; i < 7; i++) add(y, dome(i), (t0 + i * 0.031) * sr, 0.4 + 0.08 * i, 0.1);
  return room(y, sr, 0.14, { t60: 0.8, low: 400 });
}, { loud: -15 });
s('double-bell', 'Conductor\'s bell', 'ഡബിൾ ബെൽ', (sr) => { const y = stereo(sr, 1.6), b = put(modes(sr, 0.9, [[1240, 0.9, 0.7], [1249, 0.5, 0.6], [2870, 0.6, 0.35], [4650, 0.4, 0.2], [6900, 0.25, 0.1]]), sum(sr, 0.05, [burst(sr, 1890, 3200, 0.6, 0.006), 0, 1.6]), 0, 1); add(y, b, 0, 0.95); add(y, b, 0.24 * sr, 1); return room(y, sr, 0.2, { t60: 0.7, size: 0.7 }); }, { loud: -14 });
s('horn', 'Car horn', 'വണ്ടിയുടെ ഹോൺ', (sr) => room(sum(sr, 1, [honk(sr, 0.16, [408, 512])], [honk(sr, 0.5, [408, 512]), 0.26]), sr, 0.18, { t60: 1, size: 1.1 }), { loud: -14 });
s('air-horn', 'Bus air horn', 'ബസ്സിന്റെ എയർ ഹോൺ', (sr) => {
  const y = stereo(sr, 2.4); ([[0, 0.13, [349, 440]], [0.15, 0.13, [440, 554]], [0.3, 0.13, [349, 440]], [0.45, 0.13, [440, 554]], [0.6, 0.95, [392, 494, 587]]] as [number, number, number[]][]).forEach(([t, d, f]) => add(y, honk(sr, d, f, 1.5), t * sr, 0.9));
  return room(chorus(y, sr, 0.3, 0.8, 0.002), sr, 0.3, { t60: 1.3, size: 1.2 });
}, { loud: -13 });

/* ------------------------------------------------------------------ kitchen */
group('kitchen', { loud: -16 });

s('cooker', 'Pressure cooker whistle', 'കുക്കർ വിസിൽ', (sr) => {
  const d = 2.7, lev = points([[0, 0.05], [0.5, 0.2], [0.7, 1], [2, 0.95], [2.35, 0.25], [d, 0]]), w = wander(1901, 24), x = bp(noise(sr, d, 1902), sr, (t) => 2500 + 900 * lev(t), 2.2);
  put(x, hp(noise(sr, d, 1903), sr, 5000), 0, 0.35); amp(x, sr, (t) => lev(t) * (0.72 + 0.28 * Math.sin(6.2832 * (19 * t + 0.4 * w(t)))));
  put(x, amp(tone(sr, d, (t) => (1950 + 700 * lev(t)) * (1 + 0.012 * w(t))), sr, (t) => 0.3 * Math.max(0, lev(t) - 0.2)));
  // The weight dances on the vent.
  put(x, strokes(sr, 1.75, () => 19, pool(4, (i) => modes(sr, 0.05, [[3350 + 90 * i, 0.5, 0.03], [5900, 0.4, 0.02], [1720, 0.4, 0.02]])), () => 0.45), 0.6 * sr);
  return room(x, sr, 0.16, { t60: 0.5, size: 0.6 });
});
s('sizzle', 'Frying', 'എണ്ണയിൽ പൊരിക്കൽ', (sr) => { const d = 6, w = wander(1910, 2, d), y = bed(sr, d, 1911, 'white', (c, i) => amp(gain(put(bp(c.slice(), sr, 5200, 0.5), hp(c, sr, 7000), 0, 0.5), 0.4), sr, (t) => 0.8 + 0.2 * w(t + i * 0.5))); scatter(y, sr, 520, 1912, drops(sr, 1913, 1700, 8500, 0.003), (r) => 0.1 + 0.9 * r() ** 3.5); return scatter(y, sr, 90, 1950, pool(8, (i) => perc(tone(sr, 0.03, glide(500 + 90 * i, 1100 + 150 * i, 0.02)), sr, 0.002, 0.024)), (r) => 0.05 + 0.18 * r()); }, { loop: true, loud: -18 });
s('mustard', 'Mustard seeds popping', 'കടുക് പൊട്ടിക്കൽ', (sr) => {
  const d = 3.4, y = stereo(sr, d + 0.2), r = rng(1960), pop = pool(14, (i) => sum(sr, 0.05, [burst(sr, 1961 + i, 2600 + 260 * i, 0.8, 0.004), 0, 1.3], [modes(sr, 0.05, [[880 + 70 * i, 0.5, 0.012], [3300 + 90 * i, 0.35, 0.03], [5450, 0.2, 0.02]])]));
  for (let i = 0; i < 130; i++) { const t = d * (0.5 + 0.5 * (r() + r() + r() - 1.5) * 0.95); add(y, pop(Math.floor(r() * 14)), clamp(t, 0.02, d - 0.1) * sr, 0.2 + 0.8 * r() ** 2, r() * 1.2 - 0.6); }
  add(y, each(wide(sr, d, 1980), (c) => env(bp(c, sr, 5500, 0.5), sr, 0, [0.4, 0.14], [2.2, 0.16], [0.78, 0])));
  return room(y, sr, 0.1, { t60: 0.4, size: 0.5 });
});
s('pour', 'Pouring tea', 'ചായ ഒഴിക്കൽ', (sr) => {
  // The note climbs as the air left in the glass gets shorter.
  const d = 2.3, y = stereo(sr, d), r = rng(1990), top = glide(520, 1500, d, 0.6), x = bp(noise(sr, d, 1991), sr, top, 5); put(x, bp(noise(sr, d, 1992), sr, (t) => top(t) * 2.9, 5), 0, 0.5); put(x, bp(noise(sr, d, 1993, 'pink'), sr, 2600, 0.6), 0, 0.3); add(y, x, 0, 1.2);
  for (let i = 0; i < 110; i++) { const t = r() * (d - 0.15), f = top(t) * (0.8 + 0.6 * r()); add(y, perc(tone(sr, 0.05, glide(f, f * 1.5, 0.035)), sr, 0.003, 0.04, -3), t * sr, 0.35 * r(), r() * 0.8 - 0.4); }
  return each(y, (c) => env(c, sr, 0, [0.1, 1], [d - 0.35, 1], [0.22, 0]));
});
s('spoon', 'Stirring a glass', 'ഗ്ലാസിൽ സ്പൂൺ ഇളക്കൽ', (sr) => {
  const y = stereo(sr, 2.6), r = rng(2000), ting = pool(5, (i) => put(modes(sr, 0.45, [[2480 + 26 * i, 1, 0.28], [2503, 0.4, 0.22], [3960 + 40 * i, 0.6, 0.18], [6180, 0.4, 0.1], [9100, 0.2, 0.06]]), burst(sr, 2001 + i, 5200, 0.7, 0.003), 0, 0.8));
  for (let i = 0; i < 13; i++) add(y, ting(i), (i * 0.165 + r() * 0.02) * sr, i % 2 ? 0.55 + 0.2 * r() : 0.85, i % 2 ? 0.25 : -0.25); add(y, env(bp(noise(sr, 2.2, 2010, 'pink'), sr, 1500, 0.8), sr, 0, [0.2, 0.25], [1.8, 0.25], [0.19, 0]));
  return room(y, sr, 0.12, { t60: 0.4, size: 0.5 });
});
s('chop', 'Chopping vegetables', 'പച്ചക്കറി അരിയൽ', (sr) => {
  const y = stereo(sr, 2.6), r = rng(2020); for (let i = 0; i < 12; i++) { const k = 0.9 + 0.2 * r(), x = sum(sr, 0.2, [env(bp(noise(sr, 0.03, 2021 + i), sr, 3100 * k, 0.8), sr, 0, [0.014, 0.9], [0.015, 0])], [modes(sr, 0.15, [[196 * k, 0.9, 0.06], [402 * k, 0.6, 0.04], [830, 0.3, 0.02]]), 0.024], [burst(sr, 2041 + i, 1700, 0.7, 0.007), 0.024, 1.3]); add(y, x, (i * 0.19 + r() * 0.012) * sr, 0.8 + 0.2 * r(), -0.15 + 0.03 * i); }
  return room(y, sr, 0.12, { t60: 0.4, size: 0.5, low: 80 });
});
s('coconut', 'Scraping coconut', 'തേങ്ങ ചിരകൽ', (sr) => {
  const tooth = drops(sr, 2060, 1500, 4800, 0.005);
  return room(grid(sr, 0.36, [['9.8.9.9.', (_, k) => { const x = strokes(sr, 0.26, (t) => 90 + 130 * Math.sin((Math.PI * t) / 0.26), (i) => tooth(i * 5 + k), (t) => Math.sin(Math.PI * Math.min(1, (t + 0.02) / 0.28)), { jitter: 0.6, seed: k }); return put(x, env(bp(noise(sr, 0.26, 2090 + k), sr, glide(1100, 2400, 0.2), 0.8), sr, 0, [0.12, 0.7], [0.13, 0])); }, 0.9, -0.1], ['.6.6.6.6', (_, k) => env(bp(noise(sr, 0.2, 2100 + k), sr, 900, 0.7), sr, 0, [0.09, 0.4], [0.1, 0]), 0.6, 0.1]], { extra: 0.2 }), sr, 0.1, { t60: 0.4, size: 0.5 });
});
s('mixie', 'Mixer grinder', 'മിക്സി', (sr) => {
  const d = 2.8, sp = points([[0, 0.12], [0.35, 1], [2.1, 1.04], [2.75, 0.1]]), w = wander(2110, 15), f = (t: number): number => 236 * sp(t) * (1 + 0.012 * w(t)), x = play(sr, d, cycle(sr, 260, (k) => 0.5 / k ** 0.75), f); put(x, tone(sr, d, (t) => f(t) * 5.5), 0, 0.12);
  put(x, amp(bp(noise(sr, d, 2111), sr, (t) => 900 + 1900 * sp(t), 0.5), sr, (t) => sp(t) * (0.9 + 0.35 * w(t * 1.4)))); const y = stereo(sr, d), grit = drops(sr, 2112, 900, 4200, 0.007); add(y, drive(x, 1.3));
  for (let i = 0, r = rng(2140); i < 120; i++) { const t = 0.25 + 2 * r(); add(y, grit(i), t * sr, 0.9 * r() * (1.1 - t / 2.6), r() * 0.6 - 0.3); }
  return room(each(y, (c) => env(c, sr, 0, [0.05, 1], [2.25, 1], [0.48, 0])), sr, 0.16, { t60: 0.5, size: 0.6 });
});
s('vessel', 'Steel vessel falls', 'പാത്രം വീണു', (sr) => {
  // Two bounces, then the rim rolls round faster and faster until it lies flat.
  const y = stereo(sr, 3.6), clang = pool(5, (i) => put(metal(sr, 0.9, 520 + 14 * i, 9500, 15, 0.75, 2150 + (i % 2), { tilt: 0.1, fade: 0.45 }), burst(sr, 2160 + i, 3000, 0.6, 0.006), 0, 1.4)), short = pool(5, (i) => env(clang(i).slice(0, Math.round(sr * 0.16)), sr, 1, [0.05, 0.6], [0.11, 0]));
  add(y, clang(0), 0, 1, -0.1); add(y, clang(1), 0.27 * sr, 0.7, 0.1); add(y, clang(2), 0.46 * sr, 0.5);
  add(y, strokes(sr, 2.3, (t) => 5.5 * 7.5 ** ((t / 2.3) ** 1.6), short, (t) => 0.6 * (1 - 0.7 * (t / 2.3))), 0.62 * sr, 1, 0.05);
  return room(y, sr, 0.22, { t60: 0.7, size: 0.7 });
});
s('match', 'Striking a match', 'തീപ്പെട്ടി ഉരയ്ക്കൽ', (sr) => {
  const y = stereo(sr, 1.7), w = wander(2170, 30); add(y, env(bp(noise(sr, 0.2, 2171), sr, glide(2300, 4200, 0.18), 0.8), sr, 0, [0.02, 0.7], [0.15, 1], [0.025, 0]), 0, 1.1, -0.1);
  add(y, amp(env(put(bp(noise(sr, 1.4, 2172), sr, glide(3200, 900, 0.8, -1), 0.6), lp(noise(sr, 1.4, 2173, 'brown'), sr, 300), 0, 0.8), sr, 0, [0.05, 1.3, 1], [0.25, 0.5, -2], [1.05, 0, -1]), sr, (t) => 1 + 0.4 * w(t)), 0.18 * sr, 1); const c = drops(sr, 2174, 2500, 7000, 0.003); for (let i = 0, r = rng(2175); i < 26; i++) add(y, c(i), (0.2 + 1.1 * r() ** 1.6) * sr, 0.7 * r(), r() * 0.6 - 0.3);
  return y;
});
s('sip', 'Sipping tea', 'ചായ മൊത്തിക്കുടിക്കൽ', (sr) => {
  const d = 0.75, w = wander(2200, 34), x = bp(noise(sr, d, 2201), sr, glide(1500, 3300, d), 2.2); put(x, bp(noise(sr, d, 2202), sr, glide(700, 1100, d), 3), 0, 0.7); amp(x, sr, (t) => 0.55 + 0.6 * Math.abs(w(t))); const y = buf(sr, 1.6); put(y, env(x, sr, 0, [0.12, 0.7], [0.5, 1], [0.12, 0]));
  put(y, sum(sr, 0.4, [env(put(tone(sr, 0.16, points([[0, 210], [0.07, 480], [0.16, 260]])), bp(noise(sr, 0.16, 2203), sr, 700, 3), 0, 0.8), sr, 0, [0.03, 0.8], [0.08, 0.5], [0.04, 0])], [thump(sr, 110, 0.07, 0.5), 0.16, 0.5]), 0.98 * sr, 0.4);
  return y;
});
