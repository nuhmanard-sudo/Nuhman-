/** Small pictures that several stickers share. */
import { BLUE, box, circle, cos, dark, fade, frac, heart, line, lite, max, oval, type Paint, type Pen, PI, poly, type Pt, rnd, type Shape, sin, star, TAU, twinkle, wave } from './kit';

/** Pointing hand, about 84 high; the finger tip is at 0,0. */
export const finger = (p: Pen, skin = '#d99a6c', cuff = BLUE) => p.at(8, 35, 0, 1, (r) => {
  const ink = dark(skin, 0.66), f = r.down(-40, 44, lite(skin, 0.3), skin);
  r.fill(box(12, 47, 40, 12, 4), cuff, dark(cuff, 0.6));
  r.fill('M-20 27C-28 18-36 12-32 6C-28 0-20 3-14 11L-14 24Z', f, ink); r.fill(box(28, 12, 12, 30, 6), f, ink); r.fill(box(17, 8, 12.5, 32, 6.2), f, ink); r.fill(box(5.5, 5, 12.5, 34, 6.2), f, ink); r.fill(box(-8, -8, 13.5, 54, 6.7), f, ink);
  r.dot('M-14.6 14L34 12L34 26C34 38 28 42 20 42L4 42C-8 42-18 36-24 22Z', f); r.hair('M34 16L34 26C34 38 28 42 20 42L4 42C-6 42-16 35-21 27', ink, 2.2); r.hair(line([-11.5, -28], [-11.5, -8]), 'rgba(255,255,255,.55)', 2.6); r.dot(box(-7.4, -29.5, 6.6, 6, 2.6), lite(skin, 0.62));
});
/** Shiny heart. */
export const gem = (p: Pen, x: number, y: number, s: number, col: string, lw = s * 0.085) => p.at(x, y, 0, 1, (q) => {
  q.fill(heart(0, 0, s), q.slant(-s * 0.7, -s, s * 0.6, s, lite(col, 0.42), col, dark(col, 0.24)), dark(col, 0.62), lw);
  q.hair((c) => { c.arc(-s * 0.46, -s * 0.36, s * 0.32, PI * 1.02, PI * 1.55); }, 'rgba(255,255,255,.8)', s * 0.13); q.dot(circle(-s * 0.76, -s * 0.1, s * 0.065), 'rgba(255,255,255,.8)');
});
/** Shiny star. */
export const shiny = (p: Pen, x: number, y: number, r: number, col: string, turn = 0, lw = r * 0.075) => p.at(x, y, turn, 1, (q) => { const s = star(5, r, r * 0.48, r * 0.11); q.fill(s, q.down(-r, r * 0.8, lite(col, 0.5), col, dark(col, 0.18)), dark(col, 0.58), lw); q.inside(s, (z) => z.dot(poly([[-r, -r], [0, -r], [0, 0], [-r, r * 0.3]]), 'rgba(255,255,255,.25)')); });
/** Tongue of fire that stands on 0,0. */
export const flame = (p: Pen, x: number, y: number, h: number, t: number, a = '#ff7a1a', b = '#ffc62b', c = '#fff3b8', ink?: Paint) => p.at(x, y, 0, h / 40, (q) => {
  const w = (k: number) => 2.4 * wave(t, 1, k) + 1.3 * wave(t, 0.5, k * 2), s = (kx: number, ky: number, d: number) => { const v = w(d) * ky; return (z: CanvasRenderingContext2D) => { z.moveTo(0, 0); z.bezierCurveTo(-15 * kx, 0, -14 * kx, -14 * ky, -5 * kx + v * 0.4, -23 * ky); z.quadraticCurveTo(-1 + v * 0.7, -30 * ky, v, -40 * ky); z.bezierCurveTo(3 * kx + v, -29 * ky, 14 * kx + v * 0.4, -20 * ky, 13 * kx, -10 * ky); z.bezierCurveTo(12 * kx, -3 * ky, 7 * kx, 0, 0, 0); z.closePath(); }; };
  q.fill(s(1, 1, 0), a, ink, 2.4); q.dot(s(0.68, 0.68, 0.1), b); q.dot(s(0.36, 0.38, 0.2), c);
});
/** Puffs of steam that rise from a line `w` wide. */
export const steam = (p: Pen, x: number, y: number, w: number, h: number, t: number, n = 3, col = '#ffffff', lw = 3) => { for (let i = 0; i < n; i++) { const u = (t / 3 + i / n) % 1, cx = x + (n > 1 ? i / (n - 1) - 0.5 : 0) * w; p.see(0.9 * sin(u * PI), (q) => q.hair((c) => { for (let k = 0; k <= 12; k++) { const v = k / 12, yy = y - h * (0.42 * u + 0.58 * v), xx = cx + sin(v * 5 + i * 2 + u * 3) * w * 0.09; if (k) c.lineTo(xx, yy); else c.moveTo(xx, yy); } }, col, lw * (1 - 0.4 * u))); } };
/** Round pieces that fly out from the middle: `u` runs 0..1. */
export const spray = (p: Pen, x: number, y: number, r0: number, r1: number, u: number, n: number, cols: string[], size = 3.6, seed = 1) => { if (u <= 0 || u >= 1) return; p.slim(1 - u * u, (q) => { for (let i = 0; i < n; i++) { const a = ((i + 0.4 * rnd(seed + i)) / n) * TAU, r = r0 + (r1 - r0) * (1 - (1 - u) ** 3) * (0.82 + 0.18 * rnd(seed + i * 5)), s = size * (0.7 + 0.5 * rnd(seed + i * 3)) * (1 - u * u); q.fill(circle(x + cos(a) * r, y + sin(a) * r, s), cols[i % cols.length]); } }); };
/** Sparkles that come and go around a picture. */
export const glints = (p: Pen, t: number, at: number[][], col = '#ffffff', d = 1.5) => at.forEach(([x, y, r], i) => { const k = wave(t, d, i / at.length); if (k > 0) p.slim(k * 0.6, (q) => q.fill(twinkle(x, y, r * k, 0.14), col)); });
/** White shine that runs across what `area` covers, once in `d` seconds. */
export const sheen = (p: Pen, t: number, w: number, h: number, d = 3, wide = 16, a = 0.45) => { const u = (t / d) % 1, x = -w / 2 - h + u * 1.6 * (w + h * 2); p.dot(poly([[x + h * 0.3, -h / 2], [x + h * 0.3 + wide, -h / 2], [x - h * 0.3 + wide, h / 2], [x - h * 0.3, h / 2]]), fade('#ffffff', a)); };


/* ---------------------------------------------------------------- flowers and leaves */

/** Closed ring of `n` equal round bumps around a circle. */
export const scallop = (x: number, y: number, r: number, n: number, turn = 0, fat = 0.16): Shape => (c) => { const at = (a: number, k: number): Pt => [x + cos(a) * r * k, y + sin(a) * r * k]; c.moveTo(...at(turn, 1)); for (let i = 0; i < n; i++) { const a = turn + (i / n) * TAU, b = turn + ((i + 1) / n) * TAU, d = (b - a) * 0.06; c.bezierCurveTo(...at(a - d, 1 + fat), ...at(b + d, 1 + fat), ...at(b, 1)); } c.closePath(); };
/** `n` pointed petals from the radius `r0` to `r1`; `w` is how much of its share each petal fills. */
export const petals = (x: number, y: number, n: number, r0: number, r1: number, turn = 0, w = 1): Shape => (c) => { for (let i = 0; i < n; i++) { const a = turn + (i / n) * TAU, h = (PI / n) * w, m = r0 + (r1 - r0) * 0.42; c.moveTo(x + cos(a - h * 0.5) * r0, y + sin(a - h * 0.5) * r0); c.quadraticCurveTo(x + (cos(a - h * 1.25) * m) / cos(h * 0.4), y + (sin(a - h * 1.25) * m) / cos(h * 0.4), x + cos(a) * r1, y + sin(a) * r1); c.quadraticCurveTo(x + (cos(a + h * 1.25) * m) / cos(h * 0.4), y + (sin(a + h * 1.25) * m) / cos(h * 0.4), x + cos(a + h * 0.5) * r0, y + sin(a + h * 0.5) * r0); c.closePath(); } };
/** Flower carpet: rings that turn slowly against each other. */
export const pookalam = (p: Pen, x: number, y: number, r: number, t: number, rim = true) => p.at(x, y, 0, r / 46, (q) => {
  const a = (t / 6) * TAU, u = (k: number) => a / k; if (rim) q.fill(petals(0, 0, 24, 37, 46, u(24), 0.92), '#1f9d4d', '#0d5c2e', 1.6); q.fill(scallop(0, 0, 36.5, 24, -u(24), 0.09), '#ff7a1a'); q.dot(scallop(0, 0, 32, 24, u(24), 0.09), '#ffb01f'); q.dot(circle(0, 0, 30.5), '#fff6d8'); q.dot(petals(0, 0, 12, 14, 30, u(12), 1), '#c81f7a'); q.dot(petals(0, 0, 12, 14, 24.5, u(12), 0.62), '#ff62ad'); q.dot(petals(0, 0, 12, 20, 29.5, u(12) + PI / 12, 0.72), '#2fa84f');
  q.dot(scallop(0, 0, 16, 16, -u(16), 0.12), '#ffcf2e'); q.dot(scallop(0, 0, 12.8, 12, u(12), 0.12), '#ff4b2e'); q.dot(petals(0, 0, 8, 2, 12, -u(8), 1), '#fff6d8'); q.dot(petals(0, 0, 8, 2, 9, -u(8) + PI / 8, 0.8), '#7a2be0'); q.dot(circle(0, 0, 4.2), '#ffcf2e'); q.dot(circle(0, 0, 2.1), '#ff7a1a');
});
/** Five round petals. */
export const bloom = (p: Pen, x: number, y: number, r: number, col: string, eye = '#ffb01f', turn = 0, n = 5, ink?: string) => p.at(x, y, turn, r / 10, (q) => { const s = scallop(0, 0, 5.2, n, 0, 1.12); q.fill(s, q.glow(0, 0, 10.5, dark(col, 0.12), col, lite(col, 0.3)), ink ?? dark(col, 0.45), 1.5); q.dot(circle(0, 0, 2.7), eye); });
/** Hanging bunch of kanikkonna, the golden flowers of Vishu; it hangs from x, y. */
export const konna = (p: Pen, x: number, y: number, h: number, t: number, seed = 1) => p.at(x, y, 0.05 * wave(t, 3, seed * 0.37), h / 60, (q) => {
  q.line((c) => { c.moveTo(0, 0); c.quadraticCurveTo(2, 30, 0, 57); }, '#5b9a2e', 1.8); for (let i = 0; i < 4; i++) { const y0 = 46 + i * 4, s = i % 2 ? 1 : -1; q.fill(oval(s * (3.4 - i * 0.6), y0, 2.6, 3.4, s * 0.5), '#cddc39', '#7f9a1c', 1); }
  const one = (a: number, b: number, r: number, col: string, turn: number) => { if (q.edge) q.fill(circle(a, b, r * 0.93), ''); else bloom(q, a, b, r, col, '#c77800', turn, 5, '#c98a00'); };
  for (let i = 0; i < 11; i++) { const u = i / 10, s = i % 2 ? 1 : -1; one(s * (8.2 - 4.4 * u) * (0.8 + 0.4 * rnd(seed + i)), 5 + u * 37, 7.6 - 2.6 * u, '#ffd21f', rnd(seed + i * 3) * TAU); } one(0, 20, 7, '#ffde3a', 0.4);
});
/** Jasmine buds on a thread along points, with a marigold at `every` so many. */
export const jasmine = (p: Pen, pts: Pt[], r = 4, every = 0) => {
  const mari = (i: number) => every > 0 && i % every === every >> 1; if (p.edge) { p.line(line(...pts), '', r * 3.7); pts.forEach(([x, y], i) => { if (mari(i)) p.fill(circle(x, y, r * 1.7), ''); }); return; }
  p.line(line(...pts), '#4d8f3a', r * 0.5); const dir = (i: number) => { const [a, b] = pts[Math.min(i + 1, pts.length - 1)], [m, n] = pts[max(i - 1, 0)]; return Math.atan2(b - n, a - m); }; for (const late of [false, true]) pts.forEach(([x, y], i) => { const g = dir(i); if (late !== mari(i)) return; if (late) { p.fill(petals(x, y, 9, 0, r * 1.75, g, 1), '#ff8a1f', '#c25a08', 1); p.dot(petals(x, y, 9, 0, r * 1.1, g + 0.35, 1), '#ffc04a'); return; } for (const s of [-1, 1]) p.at(x, y, g + s * 1.02, r / 4, (q) => { q.fill('M-1 0C0-3.400 6-3.700 9 0C6 3.700 0 3.400-1 0Z', '#ffffff', '#a9b79c', 1); q.dot('M-0.500 0C0.500-2 2.500-2 3 0C2.500 2 0.500 2-0.500 0Z', '#cfe3b0'); }); });
};
/** Pointed leaf from 0,0 to the right, `l` long. */
export const leaf = (p: Pen, x: number, y: number, l: number, turn: number, col = '#2fa84f', ink = dark(col, 0.5), fat = 0.42) => p.at(x, y, turn, l / 40, (q) => { const f = 40 * fat; q.fill((c) => { c.moveTo(0, 0); c.bezierCurveTo(8, -f, 26, -f, 40, 0); c.bezierCurveTo(26, f, 8, f, 0, 0); }, q.down(-f * 0.7, f * 0.7, lite(col, 0.3), col, dark(col, 0.15)), ink, 1.8); q.hair(line([2, 0], [34, 0]), ink, 1.2); });

/* ---------------------------------------------------------------- lamps and lights */

/** Shape turned on a lathe: half widths and heights from top to bottom. */
export const turned = (prof: Pt[], x = 0, y = 0): Shape => (c) => { const go = (P: Pt[]) => P.forEach(([a, b], i) => { if (i < P.length - 1) { const [a2, b2] = P[i + 1]; c.quadraticCurveTo(x + a, y + b, x + (a + a2) / 2, y + (b + b2) / 2); } else c.lineTo(x + a, y + b); }); c.moveTo(x - prof[0][0], y + prof[0][1]); go(prof); go(prof.map(([a, b]): Pt => [-a, b]).reverse()); c.closePath(); };
const BRASS = ['#8a5406', '#f7c545', '#fff3b0', '#e9a91f', '#8f5a08'];
/** Brass lamp with burning wicks, standing on x, y. */
export const lamp = (p: Pen, x: number, y: number, h: number, t: number) => p.at(x, y, 0, h / 88, (q) => {
  const ink = '#5f3a04', m = (w: number) => q.across(-w, w, ...BRASS), ring = (yy: number, w: number, hh = 4) => { q.fill(box(0, yy, w * 2, hh, hh / 2), m(w), ink, 1.8); };
  q.fill('M-21-1C-24-1-24-6-21-6L-15-7.500C-9-9-7-12-5-16L5-16C7-12 9-9 15-7.500L21-6C24-6 24-1 21-1Z', m(23), ink); q.hair('M-14-7.200L14-7.200', ink, 1.2); q.fill('M-2.500-14L-3.200-54L3.200-54L2.500-14Z', m(4), ink); ring(-16, 6.6); q.fill(oval(0, -24, 5.6, 4.4), m(6), ink, 1.8); ring(-30, 5.6, 3.4); ring(-42, 5.6, 3.4); q.fill(oval(0, -47.5, 5.2, 4), m(5.4), ink, 1.8); ring(-53, 7.6, 3.6);
  q.fill('M-1.800-58L-2.600-68L-5-70.500L-2-73L-3.600-77L0-88L3.600-77L2-73L5-70.500L2.600-68L1.800-58Z', m(5), ink, 1.8); q.fill('M-27-62L27-62C26-57 16-54 0-54C-16-54-26-57-27-62Z', m(27), ink); q.fill(box(0, -62, 55, 3.2, 1.6), m(28), ink, 1.8);
  ([[-22.5, 14], [22.5, 14], [-12, 16], [12, 16]] as Pt[]).forEach(([a, b], i) => flame(q, a, -62, b, t + i * 0.27, '#ff8a1f', '#ffd23a', '#fffbe0', '#c2520a'));
});
/** Small clay lamp. */
export const diya = (p: Pen, x: number, y: number, w: number, t: number, col = '#c4562a') => p.at(x, y, 0, w / 50, (q) => { flame(q, 0, -4, 30, t, '#ff8a1f', '#ffd23a', '#fffbe0', '#c2520a'); q.fill('M-25-6C-12-1 12-1 25-6C24 8 12 15 0 15C-12 15-24 8-25-6Z', q.down(-6, 15, lite(col, 0.3), col, dark(col, 0.25)), dark(col, 0.62)); for (let i = 0; i < 5; i++) q.dot(circle(-14 + i * 7, 4 + 2.4 * (1 - ((i - 2) / 2) ** 2), 1.5), '#ffd84d'); });
/** Crescent that opens to the right. */
export const crescent = (x: number, y: number, r: number, bite = 0.82, off = 0.38, turn = -0.5): Shape => (c) => { const q = r * bite, d = r * off, x0 = (r * r - q * q + d * d) / (2 * d), y0 = Math.sqrt(max(r * r - x0 * x0, 0)), a = Math.atan2(y0, x0), b = Math.atan2(y0, x0 - d); c.moveTo(x + cos(turn - a) * r, y + sin(turn - a) * r); c.arc(x, y, r, turn - a, turn + a, true); c.arc(x + cos(turn) * d, y + sin(turn) * d, q, turn + b, turn - b); c.closePath(); };
/** Hanging lantern; the ring is at x, y. */
export const lantern = (p: Pen, x: number, y: number, h: number, t: number, col = '#e9a91f', light = '#ffe07a') => p.at(x, y, 0.07 * wave(t, 3, x * 0.01), h / 70, (q) => {
  const ink = dark(col, 0.68), m = (w: number) => q.across(-w, w, dark(col, 0.25), lite(col, 0.45), col, dark(col, 0.3)); q.line(circle(0, 4, 3.4), col, 2.2); q.fill(turned([[2, 8], [4, 11], [13, 19], [16, 23], [16, 26]]), m(16), ink); q.fill(turned([[11, 26], [15, 36], [15, 46], [10, 57]]), q.glow(0, 42, 22 + 2 * wave(t, 0.75), '#fffbe0', light, dark(light, 0.18)), ink);
  for (const s of [-1, 0, 1]) q.hair((c) => { c.moveTo(s * 6, 26); c.quadraticCurveTo(s * 9.5, 41, s * 5.5, 57); }, ink, 1.8); flame(q, 0, 53, 16, t, '#ff9a2a', '#fff0a0', '#ffffff'); q.fill(turned([[11, 57], [15, 60], [15, 63], [6, 66], [2, 70]]), m(15), ink);
});
/** Folded paper star of Christmas nights. */
export const paperStar = (p: Pen, x: number, y: number, r: number, t: number, a = '#ff2f45', b = '#ffd23a') => p.at(x, y, 0.08 * wave(t, 3), r / 40, (q) => {
  const at = (i: number, k: number): Pt => [cos(-PI / 2 + (i / 10) * TAU) * k, sin(-PI / 2 + (i / 10) * TAU) * k], g = 0.5 + 0.5 * wave(t, 1.5); q.fill(star(5, 40, 17, 1), a, dark(a, 0.6), 2.4); for (let i = 0; i < 10; i += 2) { q.dot(poly([[0, 0], at(i - 1, 17), at(i, 39)]), lite(a, 0.34 + 0.12 * g)); q.dot(poly([[0, 0], at(i, 39), at(i + 1, 17)]), dark(a, 0.12)); q.hair(line([0, 0], at(i + 1, 17)), dark(a, 0.4), 0.9); }
  for (let i = 0; i < 5; i++) for (const [k, s] of [[13, 2.4], [20, 1.9], [27, 1.4]]) q.dot(circle(cos(-PI / 2 + (i / 5) * TAU) * k, sin(-PI / 2 + (i / 5) * TAU) * k, s), lite(b, 0.5 * g)); q.dot(circle(0, 0, 8), b); q.dot(circle(0, 0, 5), lite(b, 0.4 + 0.5 * g));
});
/** Party balloon; the knot is at x, y. */
export const balloon = (p: Pen, x: number, y: number, h: number, col: string, turn = 0, string = 26) => p.at(x, y, turn, h / 50, (q) => {
  if (string) q.line((c) => { c.moveTo(0, 2); c.bezierCurveTo(5, 2 + string * 0.3, -5, 2 + string * 0.6, 1, 2 + string); }, '#8d87a8', 1.6); q.fill(poly([[-4, 4], [0, -2], [4, 4]], 0.8), dark(col, 0.15), dark(col, 0.6), 1.8); q.fill('M0-1C-11-5-20-17-20-29C-20-42-11-50 0-50C11-50 20-42 20-29C20-17 11-5 0-1Z', q.glow(-7, -34, 34, lite(col, 0.55), col, dark(col, 0.2)), dark(col, 0.6)); q.hair((c) => c.arc(0, -29, 13.5, PI * 1.05, PI * 1.45), 'rgba(255,255,255,.75)', 3);
});

/* ---------------------------------------------------------------- sky */

/** Flat-bottomed cloud about 80 wide at k = 1. */
export const cloud = (x: number, y: number, k = 1): Shape => (c) => { c.moveTo(x - 27 * k, y + 15 * k); c.arc(x - 27 * k, y + 3 * k, 12 * k, PI * 0.5, PI * 1.38); c.arc(x - 8 * k, y - 8 * k, 17 * k, PI * 1.02, PI * 1.76); c.arc(x + 15 * k, y - 3 * k, 13.5 * k, PI * 1.42, PI * 1.95); c.arc(x + 29 * k, y + 5 * k, 10 * k, PI * 1.45, PI * 0.5); c.closePath(); };
/** Sun with rays that turn. */
export const sun = (p: Pen, x: number, y: number, r: number, t: number, face = false) => p.at(x, y, 0, r / 46, (q) => {
  const a = (t / 6) * TAU; q.fill(petals(0, 0, 12, 27, 45, a / 12 * 2, 0.86), '#ff9a1f', '#c25a08', 2); q.fill(petals(0, 0, 12, 27, 39 + 1.6 * wave(t, 1.5), a / 12 * 2 + PI / 12, 0.8), '#ffcf2e', '#c25a08', 1.4); q.fill(circle(0, 0, 27), q.glow(-8, -9, 36, '#fff2a0', '#ffd23a', '#ffab1f'), '#c25a08', 2.2);
  if (face) { for (const s of [-1, 1]) { q.dot(oval(s * 9, -3, 2.9, frac(t / 3) > 0.93 ? 0.6 : 3.9), '#5c2a08'); q.dot(oval(s * 15, 6, 4.4, 2.8), 'rgba(255,110,60,.45)'); } q.hair((c) => { c.moveTo(-7, 6); c.quadraticCurveTo(0, 14, 7, 6); }, '#5c2a08', 2.6); }
});

/* ---------------------------------------------------------------- on faces */

/** Dark sunglasses, about 146 wide. */
export const shades = (p: Pen, x: number, y: number, turn: number, k: number, t: number) => p.at(x, y, turn, k, (q) => {
  const ink = '#0f0c1c', s: Shape = 'M-73-17C-60-23-20-23-8-17C-6-11-5-3-8 5C-13 17-24 21-38 21C-54 21-64 15-68 2C-70-5-73-7-73-17Z';
  q.fill('M-12-15C-6-21 6-21 12-15L12-7C6-13-6-13-12-7Z', '#2d2747', ink, 2.4); for (const k of [-1, 1]) q.warp(0, 0, k, 1, (r) => { r.fill(s, '#2d2747', ink, 2.8); }); for (const k of [0, 1]) q.at(k ? 81 : 0, 0, 0, 1, (r) => { const l: Shape = k ? 'M-68-13C-58-17-22-17-11-13C-9.500-8-9-3-11 3C-16 14-26 17-38 17C-52 17-61 11-64 0C-66-5-68-7-68-13Z' : 'M-68-13C-58-17-22-17-11-13C-9.500-8-9-3-11 3C-16 14-26 17-38 17C-52 17-61 11-64 0C-66-5-68-7-68-13Z'; const m = (z: Pen) => { z.dot(l, z.down(-16, 18, '#4a4378', '#1c1833', '#0c0a18')); z.inside(l, (v) => { const x = -110 + 150 * frac(t / 3) * 1.6; v.dot(poly([[-58, -20], [-46, -20], [-60, 20], [-72, 20]]), 'rgba(255,255,255,.2)'); v.dot(poly([[-41, -20], [-36, -20], [-50, 20], [-55, 20]]), 'rgba(255,255,255,.2)'); v.dot(poly([[x, -20], [x + 13, -20], [x - 1, 20], [x - 14, 20]]), 'rgba(255,255,255,.32)'); }); }; if (k) r.warp(-81, 0, -1, 1, m); else m(r); });
});
/** Curled moustache, about 170 wide. */
export const tash = (p: Pen, x: number, y: number, k: number, col: string, swing = 0) => p.at(x, y, 0, k, (p) => { const a = swing, ink = dark(col, 0.5); for (const s of [-1, 1]) p.warp(0, 0, s, 1, (q) => q.at(0, 4, a * 1.3, 1, (r) => { const m: Shape = 'M0 2C4-15 22-21 37-13C49-7 56 4 66 3C74 2 77-7 72-12C69-15 64-13 65-9C58-13 64-24 74-21C86-17 86 2 74 12C58 24 30 22 15 14C8 10 3 7 0 2Z'; r.fill(m, r.down(-20, 20, lite(col, 0.3), col, dark(col, 0.25)), ink, 2.6); r.inside(m, (z) => { for (let i = 0; i < 5; i++) z.hair((c) => { c.moveTo(4 + i * 3, 2 + i * 1.6); c.bezierCurveTo(24, -13 + i * 6, 44, 1 + i * 4.4, 68, 7 + i * 1.6); }, 'rgba(255,255,255,.17)', 1.6); }); })); p.dot(oval(0, 1, 3, 5), ink); });
/** Raised open hand, about 80 high; it turns around the wrist at x, y. */
export const palm = (p: Pen, x: number, y: number, turn: number, k: number, skin = '#d99a6c', cuff = BLUE) => p.at(x, y, turn, k, (r) => {
  const ink = dark(skin, 0.66), f = r.down(-76, 2, lite(skin, 0.32), skin), F: number[][] = [[-14.5, -40, 11.6, 34, -0.17], [-4.6, -45, 11.8, 40, -0.05], [5.8, -44, 11.8, 38, 0.07], [16, -37, 11, 31, 0.2]]; r.fill(box(0, 0, 32, 13, 4), cuff, dark(cuff, 0.6)); r.at(-15, -16, -0.95, 1, (q) => q.fill(box(0, -13, 12.4, 32, 6.2), f, ink)); for (const [a, b, w, h, g] of F) r.at(a, b + h / 2, g, 1, (q) => q.fill(box(0, -h / 2, w, h, w / 2), f, ink));
  const s: Shape = 'M-19.500-32C-12-29 14-29 21.500-31C24-16 20-7 12-5L-9-5C-18-9-21-20-19.500-32Z'; r.fill(s, f, ink); r.dot('M-18.500-37L20-36L21-24L-18-24Z', f); r.at(-15, -16, -0.95, 1, (q) => q.dot(box(3, -9, 9, 18, 4), f)); r.hair('M-11-13C-6-22 4-25 14-23M-12-20C-4-29 4-28 9-27', fade(ink, 0.45), 1.7); r.hair(line([-15.5, -52], [-14.5, -42]), 'rgba(255,255,255,.55)', 2.4);
});
/** Fist with the thumb up, about 74 wide. */
export const thumb = (p: Pen, x: number, y: number, turn: number, k: number, skin: string, cuff = '#7a45f0') => p.at(x, y, turn, k, (r) => {
  const ink = dark(skin, 0.66), f = r.slant(-20, -36, 24, 34, lite(skin, 0.42), skin); r.fill(box(-31, 14, 17, 42, 4), cuff, dark(cuff, 0.6)); r.dot(circle(-31, 27, 2.6), '#ffd84d'); r.hair(line([-35.5, -1], [-35.5, 17]), 'rgba(255,255,255,.4)', 2.2);
    r.fill('M-23-3C-12-8-9-17-8-28C-7.500-37 3-40 8-33C12-27 9-16 7-9L10 34L-12 34C-19 34-23 31-23 28Z', f, ink, 2.4); for (let i = 0; i < 4; i++) r.fill(box(15 - i * 1.4, -4 + i * 11, 34 - i * 2.6, 12, 6), f, ink, 2.4);
    r.dot('M-22-2C-12-7-8-14-6-24L4-10L1 33L-12 33C-18 33-22 30-22 28Z', f); r.hair('M-3.500-30C-4-26-5-20-8-15', 'rgba(255,255,255,.7)', 3);
});
