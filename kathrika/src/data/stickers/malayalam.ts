/** Malayalam words that people say, each lettered in its own way. Every one can be edited. */
import { gem, glints, palm, shades, sheen, shiny, tash } from './bits';
import { abs, beat, box, brush, burst, circle, cos, cut, dark, fade, frac, hypot, INK, line, lite, max, min, out, oval, part, type Pen, PI, poly, type Pt, rnd, shelf, sin, smooth, soft, TAU, wave } from './kit';

const { list, add } = shelf('malayalam');
/** Comic dots that grow towards the rim. */
const dots = (p: Pen, rx: number, ry: number, col: string, from = 0.45) => { for (let i = -13; i < 14; i++) for (let l = -8; l < 9; l++) { const x = i * 6.6 + (abs(l) % 2) * 3.3, y = l * 6.2, d = hypot(x / rx, y / ry); if (d > from && d < 1.15) p.dot(circle(x, y, 4.4 * (d - from)), col); } };
const BOLT = 'M5-17L-9 3L0 3L-5 17L10-4L1-4Z';
/** Ribbon across a picture: `w` wide without its folded ends. */
export const band = (p: Pen, y: number, w: number, h: number, col: string, ink = dark(col, 0.6), tail = 15) => {
  const a = w / 2; for (const s of [-1, 1]) { p.fill(poly([[s * (a - 11), y - h / 2 + 8], [s * (a + tail), y - h / 2 + 7], [s * (a + tail - 9), y + 7], [s * (a + tail), y + h / 2 + 7], [s * (a - 11), y + h / 2 + 8]], 1), dark(col, 0.2), ink, 2.2); p.fill(poly([[s * (a - 11), y + h / 2], [s * a, y + h / 2], [s * (a - 11), y + h / 2 + 8]]), dark(col, 0.5), ink, 1.6); }
  p.fill((c) => { c.moveTo(-a, y - h / 2 + 1.5); c.quadraticCurveTo(0, y - h / 2 - 3, a, y - h / 2 + 1.5); c.lineTo(a, y + h / 2 + 1.5); c.quadraticCurveTo(0, y + h / 2 - 3, -a, y + h / 2 + 1.5); c.closePath(); }, p.down(y - h / 2, y + h / 2, lite(col, 0.28), col, dark(col, 0.08)), ink, 2.4);
};

add('ml-poli', 'Poli! (awesome)', 'പൊളി!', cut(2.4, (p, t, o) => {
  const k = beat(t, 1, 5), a = burst(17, 80, 47.5, 0.27, 24), ink = '#2a0f3f'; p.at(0, 0, 0, 0.95 * (1 + 0.045 * k), (q) => { q.fill(a, q.glow(0, 0, 80, lite(o.color, 0.45), o.color, dark(o.color, 0.22)), ink, 2.8); q.inside(a, (r) => { for (let i = 0; i < 18; i++) { const g = (i / 18) * TAU; r.dot(poly([[0, 0], [cos(g) * 99, sin(g) * 99], [cos(g + 0.17) * 99, sin(g + 0.17) * 99]]), 'rgba(255,255,255,.16)'); } dots(r, 80, 48, dark(o.color, 0.32), 0.55); }); for (const s of [-1, 1]) q.at(s * 53, s * -28, 0.3 + 0.08 * wave(t, 0.5), 0.8, (r) => r.fill(BOLT, '#ffffff', ink, 2.6)); q.at(0, 0, -0.07, 1 + 0.05 * k, (r) => r.word(o.text, { lines: 2, w: 106, h: 55, font: 'tnjoy', fill: (y0, y1) => r.down(y0, y1, '#fffbc0', '#ffe02e', '#ffa51f'), line: ink, lw: 6.5, deep: 5 })); });
}), { ar: 1.7, fit: 0.97, color: '#ff3d8b', text: 'പൊളി!' });

add('ml-adipoli', 'Adipoli (superb)', 'അടിപൊളി', cut(2.6, (p, t, o) => {
  for (const [x, y, s, a, c, d] of [[-112, -28, 0.95, -0.4, '#ffd21f', 0], [113, 25, 0.95, 0.5, '#ffd21f', 0.4], [104, -30, 0.7, 0.2, '#3ed0ff', 0.7]] as [number, number, number, number, string, number][]) p.at(x, y, a + 0.14 * wave(t, 0.75, d), s, (q) => q.fill(BOLT, c, INK, 2.8)); shiny(p, -104, 30, 9 + wave(t, 1.5), '#ff5fa2', 0.2 * wave(t, 3), 1.8);
  p.dance(o.text, { y: 3, w: 206, h: 72, font: 'tnjoy', line: INK, lw: 7, deep: 6 }, (i) => { const u = abs(sin((t / 1.5 - i * 0.14) * PI)); return [0, 4 - 10 * u, (i % 2 ? 1 : -1) * (0.05 + 0.03 * u), 1]; }, ['#ff3b5c', '#ff8a1f', '#ffc81f', '#22c96a', '#2f9bff', '#8a4bff']);
}), { ar: 2.55, fit: 0.965, text: 'അടിപൊളി' });

add('ml-kidu', 'Kidu (cool)', 'കിടു', cut(2.6, (p, t, o) => {
  const nod = 0.07 * wave(t, 1), ink = '#7a4206'; p.at(48, 2, 0, 1, (q) => q.word(o.text, { w: 106, h: 76, font: 'baloo', fill: (a, b) => q.down(a, b, lite(o.color, 0.5), o.color, dark(o.color, 0.1)), line: dark(o.color, 0.66), lw: 7, deep: 6 }));
  p.at(-54, 4, nod, 1, (q) => { q.fill(circle(0, 0, 37), q.glow(-10, -14, 54, '#fff3a0', '#ffd62e', '#ffb01f'), ink, 2.8); shades(q, 0, -7 - 0.8 * abs(wave(t, 1)), 0, 0.46, t); q.hair((c) => { c.moveTo(-13, 15); c.quadraticCurveTo(3, 25, 17, 11); }, ink, 3.6); q.hair((c) => { c.moveTo(17, 7); c.quadraticCurveTo(21, 9, 20, 13); }, ink, 2.6); q.dot(oval(-20, 12, 5, 3.2), 'rgba(255,110,60,.4)'); });
}), { ar: 2.1, fit: 0.965, color: '#8a4bff', text: 'കിടു' });

const SWOOSH = smooth([[-98, 33], [-50, 25], [0, 25], [50, 21], [92, 2]], 50);
add('ml-super', 'Super', 'സൂപ്പർ', cut(2.6, (p, t, o) => {
  const k = 0.5 + 0.5 * wave(t, 1.5), e = 0.95 + 0.05 * k, [x, y] = SWOOSH[Math.round(e * 50)], ink = dark(o.color, 0.68); p.fill(brush(SWOOSH, 0, e, (u) => 3 + 15 * u), p.across(-98, 90, '#ff3b4e', '#ff8a1f', '#ffd21f'), ink, 2.6); p.hair(brush(SWOOSH, 0.2, 0.86, 0.3), 'rgba(255,255,255,.7)', 1.8); p.word(o.text, { x: -5, y: -8, w: 178, h: 66, font: 'tnjoy', skew: -0.2, fill: (a, b) => p.down(a, b, lite(o.color, 0.72), lite(o.color, 0.1), dark(o.color, 0.1)), line: ink, lw: 7, deep: 5.5 }); shiny(p, x + 2, y - 3, 17 + 1.4 * k, '#ffd21f', 0.24 * wave(t, 1.5, 0.1), 2.2); glints(p, t, [[-88, -34, 7], [82, -36, 8], [-20, 42, 5]], '#ffe68a', 1.5);
}), { ar: 2.2, fit: 0.965, color: '#1f8bff', text: 'സൂപ്പർ' });

add('ml-machane', 'Machane (hey dude)', 'മച്ചാനെ', cut(2.5, (p, t, o) => {
  const ink = '#4a1a10', a = (t / 6) * TAU / 8; p.fill(circle(0, 0, 46), '#ffe9b8', ink, 2.8); p.inside(circle(0, 0, 44.5), (q) => { for (let i = 0; i < 16; i++) { const g = a + (i / 16) * TAU; q.dot(poly([[0, 0], [cos(g) * 60, sin(g) * 60], [cos(g + 0.2) * 60, sin(g + 0.2) * 60]]), i % 2 ? '#ff9a2a' : '#ff6a3a'); } q.dot(circle(0, 0, 60), q.glow(0, 0, 50, 'rgba(255,250,210,.55)', 'rgba(255,250,210,0)')); }); tash(p, 0, 29, 0.42, '#3a1a12', 0.06 * wave(t, 0.75)); for (const s of [-1, 0, 1]) shiny(p, s * 17, -34 + abs(s) * 4, s ? 5.5 : 7.5, '#ffe04a', 0.14 * wave(t, 1.5, s * 0.2), 1.5); band(p, -3, 148, 37, o.color, ink, 12); p.word(o.text, { y: -4, w: 138, h: 33, font: 'nupuram', fill: '#fff6dc', line: ink, lw: 4, deep: 2 });
}), { ar: 1.88, fit: 0.965, color: '#e8323e', text: 'മച്ചാനെ' });

add('ml-chunk', 'Chunk (dear friend)', 'ചങ്ക്', cut(2.6, (p, t, o) => {
  const k = beat(t, 1, 9) + 0.6 * beat(t + 0.78, 1, 9), h = 1 + 0.05 * k; for (const s of [-1, 1]) for (let i = 0; i < 2; i++) { const u = max(0, k - 0.12 - i * 0.16); if (u > 0.04) p.slim(u, (q) => q.line((c) => c.arc(s * 17, -6, 45 + i * 8, s > 0 ? -0.62 : PI - 0.14, s > 0 ? 0.14 : PI + 0.62), '#ff8fa6', 4.4 * min(u, 1))); } p.at(0, 1, 0, h, (q) => { gem(q, 0, 0, 45, o.color, 3); q.at(0, -4, 0, 1, (r) => r.word(o.text, { lines: 2, w: 66, h: 40, font: 'baloo', fill: '#ffffff', line: dark(o.color, 0.62), lw: 5.5, deep: 3.4 })); });
}), { ar: 1.46, fit: 0.965, color: '#ff2b45', text: 'ചങ്ക്' });

const TICK: Pt[] = [[-15, 1], [-5, 12], [17, -15]];
add('ml-shari', 'Shari (okay)', 'ശരി', cut(2.6, (p, t, o) => {
  const x = frac(t / 3), k = out(part(x, 0.02, 0.14)) * (1 - part(x, 0.95, 1)), z = 1 + 0.1 * Math.exp(-12 * max(0, x - 0.12)) * (x > 0.12 ? 1 : 0), ink = dark(o.color, 0.66); p.fill(box(6, 0, 184, 70, 35), p.down(-35, 35, '#ffffff', '#e4f7ea'), ink, 2.8); p.at(-62, 0, 0, z, (q) => { q.fill(circle(0, 0, 40), q.slant(-28, -30, 26, 32, lite(o.color, 0.45), o.color, dark(o.color, 0.18)), ink, 2.8); q.hair((c) => c.arc(0, 0, 33.5, PI * 1.05, PI * 1.45), 'rgba(255,255,255,.65)', 3.4); if (k > 0.01) { const u = k * 2.4, T: Pt[] = [TICK[0], [TICK[0][0] + 10 * min(u, 1), TICK[0][1] + 11 * min(u, 1)]]; if (u > 1) T.push([-5 + 22 * ((u - 1) / 1.4), 12 - 27 * ((u - 1) / 1.4)]); q.hair(line(...T), ink, 13.4); q.hair(line(...T), '#ffffff', 9); } }); p.word(o.text, { lines: 2, x: 38, y: 1, w: 102, h: 50, font: 'baloo', fill: (a, b) => p.down(a, b, o.color, dark(o.color, 0.3)) });
}), { ar: 2.15, fit: 0.965, color: '#1fb85c', text: 'ശരി' });


/** Two hands held together in greeting, about 78 high. */
export const namaste = (p: Pen, x: number, y: number, k: number, skin = '#d99a6c', cuff = '#fff6e3') => p.at(x, y, 0, k, (q) => { const ink = dark(skin, 0.66); for (const s of [-1, 1]) q.warp(0, 0, s, 1, (r) => { r.fill('M8 26L22 20L27 36L10 40Z', cuff, '#8a5a10', 2); r.dot('M9 29.500L23.500 24.500L24.500 28L9.500 33Z', '#e9a91f'); r.fill('M0-38C5-37 6-32 6.500-27L10-8C16 0 20 10 22 21L9 28C4 28 1 27 0 26Z', r.across(0, 22, lite(skin, 0.28), skin), ink, 2.4); r.fill('M2-3C6-8 11-6 11-1C11 5 9 11 4 16C1 14 0 6 2-3Z', lite(skin, 0.16), ink, 1.9); r.hair('M4-25L6-10', fade(ink, 0.4), 1.5); }); q.hair(line([0, -37], [0, 26]), ink, 2.2); });
add('ml-nandi', 'Nandi (thank you)', 'നന്ദി', cut(2.4, (p, t, o) => {
  const gold = p.down(-40, 40, '#ffe9a0', '#f2b632', '#c98a12'), ink = dark(o.color, 0.72), k = 1 + 0.02 * wave(t, 1.5), s = box(0, 0, 214, 84, 20); p.fill(s, p.slant(-90, -40, 90, 40, lite(o.color, 0.14), o.color, dark(o.color, 0.28)), ink, 2.8); p.hair(box(0, 0, 203, 73, 15), gold, 2.6); for (const a of [-1, 1]) for (const b of [-1, 1]) p.dot(circle(a * 94, b * 29, 2.6), '#ffd84d'); p.inside(s, (q) => sheen(q, t, 214, 84, 3, 20, 0.18)); for (let i = 0; i < 7; i++) { const a = -PI / 2 + (i - 3) * 0.36, r = 37 + 1.5 * wave(t, 1.5, i * 0.5); p.hair(line([-62 + cos(a) * r, 8 + sin(a) * r], [-62 + cos(a) * (r + 6), 8 + sin(a) * (r + 6)]), '#ffd84d', 2.6); } p.at(-62, 6, 0, k, (q) => namaste(q, 0, 0, 0.78)); p.word(o.text, { lines: 2, x: 37, y: 1, w: 118, h: 54, font: 'dyuthi', fill: () => p.down(-24, 24, '#fff6cf', '#ffd65a', '#f0a92a') as CanvasGradient, line: ink, lw: 3.4, deep: 2 });
}), { ar: 2.25, fit: 0.97, color: '#a3163a', text: 'നന്ദി' });

add('ml-sneham', 'Sneham (love)', 'സ്നേഹം', cut(3, (p, t, o) => {
  for (let i = 0; i < 6; i++) { const u = frac(t / 3 + i / 6), s = (7 + 3.5 * rnd(i)) * soft(part(u, 0, 0.15)) * (1 - part(u, 0.8, 1)), x = [-84, 88, -58, 64, -30, 96][i] + 4 * sin(u * 7 + i), y = 26 - 64 * u; if (s > 0.5) p.slim(s / 7, (q) => q.at(x, y, 0.24 * sin(u * 6 + i), 1, (r) => gem(r, 0, 0, s, i % 2 ? lite(o.color, 0.35) : o.color, 1.4))); } p.at(0, 3, -0.03 + 0.012 * wave(t, 3), 1 + 0.02 * (beat(t, 1, 8) + 0.6 * beat(t + 0.78, 1, 8)), (q) => q.word(o.text, { w: 186, h: 78, font: 'kutty', fill: (a, b) => q.down(a, b, lite(o.color, 0.62), lite(o.color, 0.1), o.color), line: dark(o.color, 0.62), lw: 5.5, deep: 3.6 }));
}), { ar: 2.2, fit: 0.965, color: '#ff2f6e', text: 'സ്നേഹം' });

add('ml-hai', 'Hai (hi)', 'ഹായ്', cut(2.6, (p, t, o) => {
  const x = frac(t / 1.5), a = 0.36 * sin(part(x, 0, 0.7) * PI * 4) * (1 - part(x, 0.5, 0.7)); p.fill(circle(-52, 3, 40), p.glow(-62, -10, 60, '#fff3a0', '#ffd62e', '#ffb01f'), '#7a4206', 2.8); p.inside(circle(-52, 3, 38.6), (q) => { for (let i = 0; i < 14; i++) { const g = (i / 14) * TAU + (t / 6) * TAU / 7; q.dot(poly([[-52, 3], [-52 + 60 * cos(g), 3 + 60 * sin(g)], [-52 + 60 * cos(g + 0.2), 3 + 60 * sin(g + 0.2)]]), 'rgba(255,255,255,.28)'); } }); palm(p, -52, 35, a + 0.06, 0.95, '#d99a6c', o.color); p.at(47, 2, 0, 1, (q) => q.dance(o.text, { w: 106, h: 72, font: 'tnjoy', fill: (u, v) => q.down(u, v, lite(o.color, 0.6), o.color, dark(o.color, 0.08)), line: dark(o.color, 0.68), lw: 7, deep: 6 }, (i) => [0, -5 * max(0, sin((t / 1.5 - i * 0.16) * TAU)), 0]));
}), { ar: 2.1, fit: 0.965, color: '#ff5f3e', text: 'ഹായ്' });

add('ml-pokam', "Vaa pokam (let's go)", 'വാ പോകാം', cut(2.4, (p, t, o) => {
  const ink = '#0d3a22', s = frac(t / 0.5); for (const x of [-52, 52]) p.fill(box(x, 22, 7, 32, 1), p.across(x - 4, x + 4, '#dfe5f2', '#8d97b4'), '#3a3f58', 2); p.fill(box(0, 38, 188, 17, 8.5), '#3f3a55', '#1d1830', 2.6); p.inside(box(0, 38, 184, 14, 7), (q) => { for (let i = -1; i < 9; i++) q.dot(box(-84 + (i - s + 1) * 24, 38, 13, 3.6, 1.6), '#ffe04a'); }); p.at(0, -14, 0.012 * wave(t, 1.5), 1, (q) => { q.fill(box(0, 0, 186, 62, 10), q.down(-31, 31, lite(o.color, 0.18), o.color, dark(o.color, 0.12)), ink, 2.8); q.hair(box(0, 0, 175, 51, 6), '#ffffff', 2.8); q.word(o.text, { x: -19, y: 0, w: 122, h: 41, font: 'baloo', fill: '#ffffff' }); q.at(65 + 3 * wave(t, 0.75), 0, 0, 1, (r) => r.dot('M-15-5L1-5L1-14L17 0L1 14L1 5L-15 5Z', '#ffe04a')); }); for (const [a, b] of [[-84, -36], [84, -36], [-84, 8], [84, 8]]) p.dot(circle(a, b, 1.5), '#cfe8d8');
}), { ar: 2.05, fit: 0.965, color: '#12935a', text: 'വാ പോകാം' });
export default list;
