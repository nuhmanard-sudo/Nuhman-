/** Arrows, circles, underlines and pointers that draw themselves on. */
import { finger } from './bits';
import { arc, beat, brush, clamp, cos, type Ctx, curve, cut, dark, floor, frac, INK, inking, io, line, lite, min, mix, out, part, Pen, PI, poly, type Pt, plain, rnd, shelf, sin, TAU, wave } from './kit';

const { list, add } = shelf('arrows');

/** One stroke of the marker: its points, its share of the drawing time, its width, and how thin it starts. */
type Stroke = [pts: Pt[], from: number, to: number, w: number, thin?: number];
/** Slow wobble of a line that was drawn by hand a few times over. */
const hand = (p: Pt[], t: number, a = 0.7): Pt[] => { const s = floor(t * 7) % 3, n = p.length - 1; return p.map(([x, y], i) => [x + sin((i / n) * 9 + s * 2.1) * a, y + cos((i / n) * 8 + s * 1.7) * a]); };
/** One coat on a stroke, up to `b` (0..1), with a lighter upper side; sharp turns are rounded off. */
const coat = (p: Pen, [pts, , , w, thin = 0.62]: Stroke, b: number, col: string, tone = col, shine = 0.55) => {
  const n = pts.length - 1, wd = (u: number) => w * (thin + (1 - thin) * io(min(u * 4, 1))), way = (i: number) => Math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0]), turns = pts.map((_, i) => i).filter((i) => i > 0 && i < n && cos(way(i) - way(i - 1)) < 0.8);
  const track = (d: number, e: number, k: number) => (c: Ctx) => { (brush(pts.map(([x, y]) => [x - d * 0.75, y - d]), e, b - e, (u) => wd(u) * k) as (c: Ctx) => void)(c); for (const i of turns) if (i / n > e && i / n < b - e) { const r = (wd(i / n) * k) / 2, x = pts[i][0] - d * 0.75, y = pts[i][1] - d; c.moveTo(x + r, y); c.arc(x, y, r, 0, TAU, true); } };
  if (b > 0.004) p.fill(track(0, 0, 1), tone); if (b > 0.03) p.see(shine, (q) => q.dot(track(w * 0.16, 0.012, 0.26), lite(col, 0.55)));
};
/** Strokes that are always there; in every loop they turn pale for a moment and the ink runs along them again. */
const draw = (p: Pen, t: number, col: string, all: Stroke[]) => {
  const [pale, b] = inking(t);
  if (p.edge || b < 1) for (const s of all) coat(p, s, 1, col, lite(col, 0.62 * pale), 0.55 * (1 - pale));
  if (!p.edge) for (const s of all) coat(p, s, part(b, s[1], s[2]), col);
};
const arrow = (p: Pen, raw: Pt[], t: number, col: string, w = 8.5, hs = 21) => {
  const s = hand(raw, t), n = s.length - 1, e = s[n], q = s[n - 3], g = Math.atan2(e[1] - q[1], e[0] - q[0]);
  draw(p, t, col, [[s, 0, 0.84, w], ...[-1, 1].map((k): Stroke => [curve((u) => { const r = hs * u, v = g + PI + k * (0.66 - 0.12 * u); return [e[0] + cos(v) * r, e[1] + sin(v) * r]; }, 8), 0.82, 1, w, 1])]);
};
const bez = (a: Pt, b: Pt, c: Pt, d: Pt, n = 40): Pt[] => curve((u) => { const v = 1 - u, k = [v * v * v, 3 * v * v * u, 3 * v * u * u, u * u * u]; return [a[0] * k[0] + b[0] * k[1] + c[0] * k[2] + d[0] * k[3], a[1] * k[0] + b[1] * k[1] + c[1] * k[2] + d[1] * k[3]]; }, n);

add('arrow-curve', 'Curved arrow', 'വളഞ്ഞ അമ്പ്', cut(2.4, (p, t, o) => arrow(p, bez([-38, 32], [-34, -14], [-4, -36], [36, -20]), t, o.color)), { color: '#ff3b4e' });
add('arrow-loop', 'Loop arrow', 'ചുരുളൻ അമ്പ്', cut(2.4, (p, t, o) => arrow(p, curve((u) => { const a = 0.5 * PI + clamp((u - 0.3) / 0.42) * TAU, r = 15; const x = -56 + u * 112; return u < 0.3 ? [mix(-60, -6, u / 0.3), mix(-16, 12, io(u / 0.3))] : u > 0.72 ? [mix(-6, 57, (u - 0.72) / 0.28), mix(12, -8, io((u - 0.72) / 0.28))] : [-6 + cos(a) * -r * 1.05 + x * 0, -3 + sin(a) * r]; }, 56), t, o.color, 8)), { ar: 1.45, color: '#ff8a1f' });
add('arrow-wavy', 'Wavy arrow', 'വളഞ്ഞുപുളഞ്ഞ അമ്പ്', cut(2.4, (p, t, o) => arrow(p, curve((u) => [-62 + 120 * u, sin(u * TAU * 1.5) * 17 * (1 - 0.45 * u)], 48), t, o.color, 8)), { ar: 1.5, color: '#2f7bff' });
add('arrow-zigzag', 'Zigzag arrow', 'സിഗ്സാഗ് അമ്പ്', cut(2.4, (p, t, o) => { const k: Pt[] = [[-36, -36], [22, -24], [-20, -4], [24, 8], [-2, 34]]; arrow(p, curve((u) => { const v = min(u * 4, 3.999), i = floor(v), f = v - i; return [mix(k[i][0], k[i + 1][0], f), mix(k[i][1], k[i + 1][1], f)]; }, 60), t, o.color, 8, 19); }), { color: '#8a4bff' });
add('arrow-straight', 'Marker arrow', 'മാർക്കർ അമ്പ്', cut(2.4, (p, t, o) => arrow(p, curve((u) => [-66 + 126 * u, 7 * sin(u * PI) - 3], 24), t, o.color, 11, 28)), { ar: 1.6, color: '#1fb56c' });
add('arrow-uturn', 'Turn back arrow', 'തിരിച്ചു വരുന്ന അമ്പ്', cut(2.4, (p, t, o) => arrow(p, curve((u) => (u < 0.36 ? [mix(34, 0, u / 0.36), -22] : u < 0.72 ? [-22 * sin(((u - 0.36) / 0.36) * PI), 2 - 24 * cos(((u - 0.36) / 0.36) * PI)] : [mix(0, 32, (u - 0.72) / 0.28), 26]), 48), t, o.color, 9, 20)), { color: '#ff5fa2' });
add('arrow-dashes', 'Dotted trail arrow', 'കുത്തുവര അമ്പ്', cut(2.2, (p, t, o) => {
  const f = (u: number): Pt => [-66 + 124 * u, 26 - 74 * u * (1 - u) * 1.5 - 14 * u], m = frac(t / 0.6);
  for (let i = 0; i < 8; i++) { const a = (i + m) / 8 - 0.02, k = clamp(a * 9) * clamp((0.98 - a) * 12); if (k > 0) p.fill(brush(curve((u) => f(clamp(a + u * 0.055)), 5), 0, 1, 7 * k), o.color); }
  p.at(...f(1), -0.1 + 0.05 * wave(t, 1.2), 1, (q) => q.fill(poly([[8, 0], [-15, -16], [-9, 0], [-15, 16]], 2.5), o.color));
}), { ar: 1.5, color: '#ff3b4e' });
add('arrow-bounce', 'Jumping arrow', 'ചാടുന്ന അമ്പ്', cut(2.8, (p, t, o) => {
  const x = frac(t), h = 4 * x * (1 - x), sq = beat(t, 1, 9) * 0.12;
  p.warp(0, 44, 1 + sq, 1 - sq, (q) => q.at(0, -44 - 11 * h, 0, 1, (r) => { const s = poly([[-13, -31], [13, -31], [13, 2], [29, 2], [0, 40], [-29, 2], [-13, 2]], 5); r.fill(s, r.down(-34, 40, lite(o.color, 0.25), o.color, dark(o.color, 0.16)), dark(o.color, 0.62), 2.6); r.hair(line([-8.5, -25.5], [-8.5, 3.5], [-18, 6.5]), 'rgba(255,255,255,.65)', 3); }));
}), { color: '#ff3b4e' });
add('arrow-chevrons', 'Running chevrons', 'ഓടുന്ന അമ്പുകൾ', cut(2.4, (p, t, o) => { for (let i = 0; i < 4; i++) { const k = 0.5 + 0.5 * wave(t, 1.2, -i * 0.17), x = -47 + i * 29 + k * 3; p.fill(poly([[x - 12, -27], [x + 1, -27], [x + 21, 0], [x + 1, 27], [x - 12, 27], [x + 8, 0]], 2.5), lite(dark(o.color, 0.1), 0.62 * (1 - k))); } }), { ar: 1.6, color: '#ffb300' });
add('arrow-glossy', 'Glossy arrow', 'തിളങ്ങുന്ന അമ്പ്', cut(2.6, (p, t, o) => {
  p.at(-6, 6, 0.07 * wave(t, 1.5), 1 + 0.03 * wave(t, 1.5, 0.25), (q) => { const s = 'M-34 36C-36 2-14-20 14-22L14-38C14-42 18-43 21-40L49-15C51-13 51-10 49-8L21 17C18 20 14 19 14 15L14 0C-4 1-16 12-18 36C-18 42-33 42-34 36Z'; q.at(-2, 0, 0, 0.9, (r) => { r.fill(s, r.down(-40, 40, lite(o.color, 0.5), o.color, dark(o.color, 0.22)), dark(o.color, 0.6), 2.8); r.inside(s, (z) => { z.dot('M-40 20C-34-12-8-30 14-28L14-42L52-12L14-14C-10-14-28 4-34 34Z', 'rgba(255,255,255,.38)'); }); }); });
}), { color: '#1fa8ff' });

add('circle-scribble', 'Scribbled circle', 'കൈകൊണ്ട് വരച്ച വട്ടം', cut(2, (p, t, o) => draw(p, t, o.color, [[hand(curve((u) => { const v = -2.2 + u * TAU * 1.9, k = 1 - 0.09 * u + 0.05 * sin(v * 2 + 1); return [cos(v) * 64 * k, sin(v) * 37 * k + 3 * sin(v * 0.5)]; }, 80), t), 0, 1, 5.6]])), { ar: 1.5, color: '#ff3b4e' });
add('box-scribble', 'Scribbled box', 'കൈകൊണ്ട് വരച്ച ചതുരം', cut(2, (p, t, o) => {
  const k: Pt[] = [[-62, -33], [63, -36], [60, 35], [-64, 33], [-60, -39]];
  draw(p, t, o.color, [[hand(curve((u) => { const v = min(u * 4, 3.999), i = floor(v), f = v - i; return [mix(k[i][0], k[i + 1][0], f), mix(k[i][1], k[i + 1][1], f) + 2.4 * sin(f * PI) * (i % 2 ? 0 : 1)]; }, 80), t, 0.6), 0, 1, 5.6]]);
}), { ar: 1.5, color: '#ffb300' });
add('underline-wave', 'Wavy underline', 'വളഞ്ഞുപുളഞ്ഞ അടിവര', cut(2, (p, t, o) => draw(p, t, o.color, [[hand(curve((u) => [-138 + 276 * u, sin(u * TAU * 5.5) * 9], 110), t, 0.5), 0, 1, 8]])), { ar: 3, color: '#ff3b4e' });
add('underline-double', 'Double underline', 'ഇരട്ട അടിവര', cut(2, (p, t, o) => draw(p, t, o.color, [[hand(curve((u) => [-138 + 274 * u, -9 - 7 * sin(u * PI)], 40), t), 0, 0.6, 9], [hand(curve((u) => [112 - 196 * u, 13 - 5 * sin(u * PI)], 40), t + 0.2), 0.56, 1, 8]])), { ar: 3, color: '#ffb300' });
add('underline-brush', 'Brush underline', 'ബ്രഷ് അടിവര', plain((p, t, o) => {
  // a full stroke that runs dry: single hairs carry on after the body has ended
  const [pale, ink] = inking(t), y = (u: number) => 3 - 11 * sin(u * PI * 0.85) + 5 * u, sweep = (b: number) => {
    for (let i = 0; i < 9; i++) { const k = (i - 4) * 3.1, s = 0.012 * rnd(i + 9) + 0.0018 * k * k * 0.2, e = 0.86 + 0.13 * rnd(i + 3); p.fill(brush(curve((u) => [-139 + 278 * u, y(u) + k * (1 - 0.35 * u)], 24), s, min(b * 1.09 - 0.09 * rnd(i + 40), e), (u) => 4.6 * (1 - 0.72 * part(u, 0.55, e))), i % 3 === 1 ? lite(o.color, 0.12) : i % 4 === 3 ? dark(o.color, 0.1) : o.color); }
    p.see(0.4, (q) => { for (let i = 0; i < 3; i++) q.fill(brush(curve((u) => [-139 + 278 * u, y(u) - 8 + i * 6.5], 20), 0.03 + 0.05 * i, min(b, 0.62 + 0.1 * rnd(i + 20)), (u) => 1.4 * (1 - 0.6 * u)), '#fff'); });
  };
  if (ink < 1) p.see(1 - 0.72 * pale, () => sweep(1)); sweep(ink);
}), { ar: 3, color: '#ff5fa2' });
add('cross-scribble', 'Cross mark', 'തെറ്റ് അടയാളം', cut(2.4, (p, t, o) => draw(p, t, o.color, [[hand(curve((u) => [-31 + 62 * u, -33 + 64 * u + 5 * sin(u * PI)], 24), t, 0.35), 0, 0.5, 12], [hand(curve((u) => [32 - 64 * u, -31 + 64 * u - 4 * sin(u * PI)], 24), t + 0.3, 0.35), 0.5, 1, 12]])), { color: '#f0263c' });
add('tick-scribble', 'Tick mark', 'ശരി അടയാളം', cut(2.4, (p, t, o) => draw(p, t, o.color, [[hand(curve((u) => (u < 0.3 ? [mix(-38, -12, u / 0.3), mix(4, 32, u / 0.3)] : [mix(-12, 38, (u - 0.3) / 0.7), mix(32, -34, out((u - 0.3) / 0.7) * 0.5 + ((u - 0.3) / 0.7) * 0.5)]), 40), t, 0.25), 0, 1, 12.5]])), { color: '#12b05f' });
add('look-here', 'Look here lines', 'ഇവിടെ നോക്കൂ', cut(2.2, (p, t, o) => { const k = 0.5 + 0.5 * wave(t, 0.75), n = 7; for (let i = 0; i < n; i++) { const a = PI + ((i + 0.5) / n) * PI, r = 21 + 3 * k, l = (i % 2 ? 15 : 22) * (0.8 + 0.25 * k); p.fill(brush([[cos(a) * r, 38 + sin(a) * r * 1.6], [cos(a) * (r + l * 0.92), 38 + sin(a) * (r + l) * 1.6]], 0, 1, (u) => 4.5 + 3.5 * u), o.color); } }), { fit: 0.98, color: '#ffb300' });
add('pointer-hand', 'Tapping hand', 'തൊടുന്ന കൈ', cut(2.6, (p, t, o) => {
  const x = frac(t / 1.5), tap = part(x, 0.1, 0.24) - part(x, 0.3, 0.5), k = part(x, 0.22, 0.75);
  if (k > 0 && k < 1) p.slim(3 * (1 - k), (q) => { for (let i = 0; i < 5; i++) { const a = PI * (1.1 + i * 0.2), r = 8 + 8 * out(k); q.line(line([-7 + cos(a) * r, -20 + sin(a) * r], [-7 + cos(a) * (r + 5), -20 + sin(a) * (r + 5)]), '#ffb300', 4 * (1 - k * k)); } });
  p.at(-7, -18 + 4 * tap, -0.04 * tap, 0.71 - 0.03 * tap, (q) => finger(q, o.color));
}), { fit: 0.97, color: '#d99a6c' });
add('cursor-click', 'Mouse click', 'മൗസ് ക്ലിക്ക്', cut(2.6, (p, t) => {
  const x = frac(t / 1.5), tap = part(x, 0.08, 0.2) - part(x, 0.26, 0.42), k = part(x, 0.18, 0.7);
  if (k > 0 && k < 1) p.slim(3 * (1 - k), () => { p.line(arc(-15, -18, 5 + 19 * out(k), 0, TAU), '#2f7bff', 4.5 * (1 - k)); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2, r = 12 + 14 * out(k); p.line(line([-15 + cos(a) * r, -18 + sin(a) * r], [-15 + cos(a) * (r + 5), -18 + sin(a) * (r + 5)]), '#ffb300', 3.4 * (1 - k)); } });
  p.at(-15, -18, 0, 1 - 0.12 * tap, (q) => { const s = poly([[0, 0], [0, 47], [11, 37.5], [19.5, 57], [29.5, 52.6], [21, 33.8], [35.5, 32.6]], 2); q.fill(s, q.slant(0, 0, 30, 50, '#3b3354', INK), INK, 2); });
}), { fit: 0.96 });
export default list;
