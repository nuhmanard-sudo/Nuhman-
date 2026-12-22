/** Likes, follows, comments and counters in our own design. */
import { finger, gem, sheen, shiny, spray, thumb } from './bits';
import { arc, blend, box, circle, clamp, cos, count, cut, dark, during, fade, frac, glyphs, GREEN, heart, INK, inking, io, land, line, lite, max, min, ORANGE, out, pale, part, PI, PINK, plain, poly, punch, rnd, shelf, sin, soft, TAU, upTo, wave, YELLOW } from './kit';

const { list, add } = shelf('social');
const on = (col: string) => (pale(col) ? INK : '#ffffff');

add('like', 'Like heart', 'ലൈക്ക്', cut(2.6, (p, t, o) => { const x = frac(t / 1.5); spray(p, 0, 0, 24, 43, part(x, 0.12, 0.62), 12, [YELLOW, lite(o.color, 0.4), o.color], 3.6); p.at(0, 1, 0, punch(x, 0.24), (q) => gem(q, 0, 1, 29, o.color)); }), { color: '#ff2f55' });
add('thumb-up', 'Thumbs up', 'തംസ് അപ്പ്', cut(2.6, (p, t, o) => {
  const x = frac(t / 1.5), k = during(x, 0.05, 0.6, 0.18);
  p.at(-14, 26, 0.1 - 0.24 * io(k), 1 + 0.05 * k, (q) => q.at(14, -26, 0, 1, (r) => {
    thumb(r, 0, 0, 0, 1, o.color);
  }));
  if (k > 0.4) p.slim(k, (q) => { for (const [a, r] of [[-0.6, 40], [-1.02, 43], [-1.44, 45]]) q.line(line([4 + cos(a) * r * 0.78, 4 + sin(a) * r * 0.86], [4 + cos(a) * (r * 0.78 + 7 * k), 4 + sin(a) * (r * 0.86 + 7 * k)]), YELLOW, 4 * k); });
}), { fit: 0.96, color: '#f2b04a' });
add('share', 'Share arrow', 'ഷെയർ', cut(2.6, (p, t, o) => {
  const m = 3 * wave(t, 1.5), s = circle(0, 0, 42); p.fill(s, p.slant(-30, -34, 30, 34, lite(o.color, 0.4), o.color, dark(o.color, 0.22))); p.hair(arc(0, 0, 36.5, PI * 1.05, PI * 1.45), 'rgba(255,255,255,.5)', 3);
  p.at(m * 0.9, -m * 0.4, 0, 1, (q) => { q.fill('M-25 22C-26-1-12-11 4-12L4-23C4-27 8-28 11-25.500L30-8C32-6 32-3 30-1L11 16C8 18.500 4 17 4 13L4 3C-8 3-18 8-25 22Z', dark(o.color, 0.4)); }); p.at(m, -2.2 - m * 0.4, 0, 1, (q) => q.dot('M-25 22C-26-1-12-11 4-12L4-23C4-27 8-28 11-25.500L30-8C32-6 32-3 30-1L11 16C8 18.500 4 17 4 13L4 3C-8 3-18 8-25 22Z', '#ffffff'));
}), { color: '#12b3c4' });
add('bell', 'Bell', 'ബെൽ', cut(2.6, (p, t, o) => {
  const x = frac(t / 1.5), e = 1 - part(x, 0.1, 0.72), a = 0.34 * sin(x * TAU * 3.5) * e, ink = dark(o.color, 0.62);
  if (e > 0.16) p.slim(e, (q) => { for (const s of [-1, 1]) for (const r of [37, 43.5]) q.line((c) => c.arc(0, -6, r, s > 0 ? -0.42 : PI - 0.42 + 0.02, s > 0 ? 0.4 : PI + 0.42), YELLOW, 4 * e * (r > 40 ? 0.8 : 1)); });
  p.at(0, -34, a, 0.92, (q) => { q.at(0, 62, a * 0.9, 1, (r) => r.fill(circle(0, 3, 8), dark(o.color, 0.2), ink)); q.fill(circle(0, 0, 6), o.color, ink); const s = 'M0 2C17 2 23 14 23 30C23 42 27 48 32 53C35 57 33 61 28 61L-28 61C-33 61-35 57-32 53C-27 48-23 42-23 30C-23 14-17 2 0 2Z'; q.fill(s, q.across(-30, 32, lite(o.color, 0.5), o.color, dark(o.color, 0.2)), ink, 2.6); q.inside(s, (r) => { r.dot(box(0, 53, 80, 5, 0), dark(o.color, 0.22)); r.dot('M-17 48C-18 30-16 16-7 9C-11 20-11 34-11 48Z', 'rgba(255,255,255,.6)'); }); });
  p.at(24, -27, 0, 1 + 0.12 * wave(t, 0.75), (q) => { q.fill(circle(0, 0, 10.5), '#ff2f45'); q.word('1', { w: 10, h: 12, font: 'poppins' }); });
}), { fit: 0.98, color: '#ffb81f' });
add('follow', 'Follow button', 'ഫോളോ ബട്ടൺ', cut(2.6, (p, t, o) => {
  const x = frac(t / 3), press = part(x, 0.36, 0.42) - part(x, 0.45, 0.54), y = part(x, 0.44, 0.52) - part(x, 0.93, 1), a = blend(o.color, GREEN, y), b = blend(ORANGE, '#0fa47a', y);
  p.at(0, -9, 0, 1 - 0.06 * press, (q) => {
    const s = box(0, 0, 200, 58, 29); q.fill(box(0, 4.5, 200, 58, 29), dark(a, 0.4)); q.fill(s, q.across(-100, 100, a, blend(a, b, 0.4), b)); q.inside(s, (r) => { r.dot('M-110-40L110-40L110-9C40-15-40-15-110-9Z', 'rgba(255,255,255,.2)'); sheen(r, t, 200, 60, 3, 18, 0.3); });
    q.fill(circle(-69, 0, 19), '#ffffff'); q.at(-69, 0, 0, 1 - y, (r) => { r.hair(line([-9, 0], [9, 0]), a, 6); r.hair(line([0, -9], [0, 9]), a, 6); }); q.at(-69, 0, 0, y * soft(y), (r) => r.hair(line([-9, 1], [-2.5, 7.5], [9.5, -6.5]), a, 6)); q.word(o.text, { x: 24, w: 124, h: 34, font: 'baloo', max: 34 });
  });
  const h = during(x, 0.16, 0.66, 0.12); p.at(50, -1, -0.12 + 0.1 * press, 0.53 * h * (1 - 0.06 * press), (q) => q.at(0, -5 * (1 - press), 0, 1, (r) => finger(r, '#d99a6c', '#7a45f0')));
}), { ar: 2.1, color: '#ff3b4e', text: 'ഫോളോ ചെയ്യൂ' });
add('notify', 'Notification', 'അറിയിപ്പ്', cut(1.6, (p, t, o) => {
  const k = land(t, 0.4), sh = t > 0.4 ? 2 * sin((t - 0.4) * 40) * Math.exp(-5 * (t - 0.4)) : 0; p.at(sh, 0, 0, 0.95 * k, (q) => {
    q.fill(box(0, 0, 252, 72, 21), q.down(-36, 36, '#ffffff', '#efeef8')); q.fill(box(-90, 0, 50, 50, 14), q.slant(-112, -24, -68, 24, lite(o.color, 0.35), o.color, dark(o.color, 0.18))); q.at(-90, 1, 0, 1 + 0.1 * wave(t, 1), (r) => r.dot(heart(0, 0, 15.5), '#ffffff'));
    q.at(-54 + 0, 0, 0, 1, (r) => { r.dot(circle(-14, -22, 7.5 + 0.7 * wave(t, 0.75)), '#ff2f45'); }); q.word(o.text, { x: 27, y: -8, w: 162, h: 28, font: 'baloo', fill: INK, max: 28 }); q.dot(box(-4, 18, 98, 7, 3.5), '#d3d0e2'); q.dot(box(76, 18, 44, 7, 3.5), '#e4e2ee');
  });
}), { ar: 2.6, color: '#ff3d86', text: 'പുതിയ ലൈക്ക്!' });
add('comments', 'Comments', 'കമന്റുകൾ', cut(2.4, (p, t, o) => {
  const w = (a: number) => out(part(frac(t / 3), a, a + 0.16)) * (1 - part(frac(t / 3), 0.92, 1)), f = 1.5 * wave(t, 3);
  p.fill('M8-41L31-41C40-41 45-36 45-28L45-8C45 0 41 4 34 5L35 16L22 5L8 5C0 5-4 0-4-8L-4-28C-4-36 0-41 8-41Z', p.down(-41, 10, lite(o.color, 0.25), o.color)); p.at(-4, 5 - f * 0.5, 0, 1, (q) => { q.fill('M-29-30L19-30C28-30 33-25 33-17L33 12C33 20 28 25 19 25L-10 25L-24 38L-23 25L-29 25C-37 25-41 20-41 12L-41-17C-41-25-37-30-29-30Z', q.down(-30, 34, '#ffffff', '#efeef8'), INK, 2.8); [[0.05, 52], [0.25, 40], [0.45, 24]].forEach(([a, l], i) => { const v = w(a) * l; if (v > 1) q.hair(line([-28, -14 + i * 13], [-28 + v, -14 + i * 13]), i ? fade(INK, 0.45) : o.color, 6); }); });
}), { fit: 0.97, color: '#2f9bff' });
add('views', 'View counter', 'വ്യൂ കൗണ്ടർ', cut(2.2, (p, t, o) => {
  const k = upTo(t, out(part(t, 0, 1.8))), x = frac(t / 3), lid = x > 0.9 ? 1 - sin(part(x, 0.9, 1) * PI) * 0.92 : 1, look = 3 * wave(t, 3); p.fill(box(0, 0, 206, 60, 30), p.down(-30, 30, '#ffffff', '#efeef8')); p.fill(circle(-70, 0, 24), p.slant(-88, -20, -50, 22, lite(o.color, 0.35), o.color, dark(o.color, 0.15)));
  p.warp(-70, 0, 1, max(lid, 0.05), (q) => { const s = 'M-18 0C-10-13 10-13 18 0C10 13-10 13-18 0Z'; q.dot(s, '#ffffff'); q.inside(s, (r) => { r.dot(circle(look, 0, 8), INK); r.dot(circle(look - 2.6, -2.8, 2.5), '#ffffff'); }); });
  p.word(count(o.text, k), { x: 26, w: 124, h: 34, font: 'poppins', fill: INK, max: 38, as: o.text });
}), { ar: 2.15, color: '#7a45f0', text: '1,00,000' });
add('save', 'Bookmark', 'സേവ് ചെയ്യൂ', cut(2.6, (p, t, o) => {
  const x = frac(t / 1.5), d = Math.exp(-6 * x) * cos(x * 14) * (1 - part(x, 0.7, 1)), s = poly([[-23, -39], [23, -39], [23, 39], [0, 21], [-23, 39]], 5); spray(p, 0, 0, 26, 44, part(x, 0.02, 0.5), 10, [YELLOW, PINK, '#3ec6ff'], 3.4, 4);
  p.warp(0, 39, 1 + 0.12 * d, 1 - 0.12 * d, (q) => q.at(0, -39, 0, 1, (r) => { r.fill(s, r.slant(-20, -40, 20, 36, lite(o.color, 0.32), o.color, dark(o.color, 0.2)), dark(o.color, 0.62), 2.6); r.hair(line([-16.5, -31], [-16.5, 22]), 'rgba(255,255,255,.45)', 3); r.at(2, -10, 0, 1, (z) => { z.hair(line([-9, 0], [-2, 7], [10, -7]), '#ffffff', 6.4); }); }));
}), { color: '#ff8a1f' });
add('reactions', 'Reactions stream', 'പ്രതികരണങ്ങൾ', plain((p, t, o) => {
  const g = glyphs(o.text.trim() || '❤️'), n = 9; for (let i = 0; i < n; i++) { const u = frac(t / 3 + i / n), s = 15 * soft(part(u, 0, 0.12)) * (1 - 0.35 * u), y = 40 - 80 * u, xx = (rnd(i + 2) - 0.5) * 20 + 9 * sin(u * 7 + i * 2) * u; p.see(clamp((1 - u) * 4), (q) => q.at(xx, y, 0.3 * sin(u * 6 + i), 1, (r) => r.word(g[i % g.length], { w: s * 1.3, h: s * 1.3, max: s * 1.2 }))); }
}), { ar: 0.62, text: '❤️😂😍👏🔥' });
add('link', 'Link in bio', 'ലിങ്ക് ബയോയിൽ', cut(2.4, (p, t, o) => {
  const k = 1 + 0.02 * wave(t, 1.5), s = box(0, 0, 238, 58, 16), c = 0.5 + 0.5 * wave(t, 1.5); p.at(0, 0, 0, k, (q) => { q.fill(box(0, 4, 238, 58, 16), dark(o.color, 0.5)); q.fill(s, q.across(-119, 119, lite(o.color, 0.2), o.color)); q.inside(s, (r) => sheen(r, t, 238, 60, 3, 20, 0.28)); q.word(o.text, { x: 24, w: 166, h: 36, font: 'baloo', max: 32, fill: on(o.color) });
    q.at(-88, 0, -0.72, 1, (r) => { const w = on(o.color), m = 1.6 * c; r.hair(box(-8 - m, 0, 22, 13, 6.5), w, 4.6); r.hair(box(8 + m, 0, 22, 13, 6.5), w, 4.6); r.hair(line([-6, 0], [6, 0]), w, 4.2); }); });
}), { ar: 2.5, color: '#2f6bff', text: 'ലിങ്ക് ബയോയിൽ' });
add('poll', 'Poll', 'വോട്ടെടുപ്പ്', cut(2, (p, t, o) => {
  const rows = (o.text.includes('/') ? o.text.split('/') : [o.text, '']).slice(0, 2), num = rows.map((r) => clamp(parseFloat(r.match(/\d+(\.\d+)?/)?.[0] ?? '50') / 100)), [pale, k] = inking(t, 0.9, 0); p.fill(box(0, 0, 192, 92, 16), p.down(-46, 46, '#ffffff', '#f0eff8'));
  rows.forEach((r, i) => { const y = -20.5 + i * 41, s = box(0, y, 176, 34, 10), win = num[i] >= num[1 - i], col = win ? o.color : '#a9a6c0', bar = (v: number, a: string, b: string) => p.dot(box(-88 + 88 * v, y, 176 * v, 34, 0), p.across(-88, -88 + 176 * v + 0.1, a, b)); p.dot(s, '#e6e4f1'); p.inside(s, () => { if (k < 1) bar(num[i], lite(col, 0.45 + 0.4 * pale), lite(col, 0.12 + 0.66 * pale)); bar(num[i] * k, lite(col, 0.45), lite(col, 0.12)); }); const a = r.replace(/\d+(\.\d+)?\s*%?/, '').trim(); p.word(a, { x: -76, y, w: 96, h: 21, side: -1, font: 'baloo', fill: INK, max: 22 }); p.word(`${Math.round(num[i] * 100 * upTo(t, k))}%`, { x: 78, y, w: 44, h: 17, side: 1, font: 'poppins', fill: win ? dark(o.color, 0.35) : '#6d6987', as: '100%' }); });
}), { ar: 2, color: '#7a45f0', text: 'അതെ 72 / അല്ല 28' });
add('swipe-up', 'Swipe up', 'മുകളിലേക്ക് നീക്കൂ', cut(2.2, (p, t, o) => { for (let i = 0; i < 3; i++) { const u = frac(t / 1.5 + i / 3), y = 16 - 52 * u, a = sin(u * PI); if (a > 0.12) p.slim(a, (q) => q.line(line([-15 * (0.7 + 0.3 * a), y + 8], [0, y - 7], [15 * (0.7 + 0.3 * a), y + 8]), lite(o.color, 0.5 * (1 - a)), 7.5 * a + 0.4)); } p.word(o.text, { y: 34, w: 112, h: 23, font: 'baloo', fill: '#ffffff', line: dark(o.color, 0.5), lw: 5 }); }), { ar: 1.2, color: '#ff3d86', text: 'മുകളിലേക്ക്' });
add('five-stars', 'Star rating', 'റേറ്റിംഗ്', cut(2.6, (p, t, o) => {
  const v = clamp(parseFloat(o.text.match(/\d+(\.\d+)?/)?.[0] ?? '5'), 0, 5), m = frac(t / 3) * 6 - 2.4; for (let i = 0; i < 5; i++) {
    const f = clamp(v - i), k = soft(part(t, 0.12 + i * 0.13, 0.42 + i * 0.13)); p.at((i - 2) * 61, 3 - 9 * sin(part(m, i * 0.24, i * 0.24 + 1) * PI), 0, 1, (q) => {
      shiny(q, 0, 0, 31, '#cfccdd'); const pale = part(t, 0, 0.12); if (f > 0 && pale < 1) q.see(1 - pale, (r) => (f >= 1 ? shiny(r, 0, 0, 31, o.color) : r.inside(box(-33 + 31 * f, 0, 62 * f + 4, 80, 0), (z) => shiny(z, 0, 0, 31, o.color)))); if (f > 0 && k > 0) q.at(0, 0, (1 - min(k, 1)) * -1.2, k, (r) => (f >= 1 ? shiny(r, 0, 0, 31, o.color) : r.inside(box(-33 + 31 * f, 0, 62 * f + 4, 80, 0), (z) => shiny(z, 0, 0, 31, o.color)))); }); }
}), { ar: 3.2, fit: 0.99, color: '#ffc21a', text: '5' });
add('mention', 'Mention tag', 'മെൻഷൻ', cut(2.4, (p, t, o) => { p.at(-90, 0, 0.02 * wave(t, 3), land(t) * 0.97, (q) => q.at(90, 0, 0, 1, (r) => { const s = box(0, 0, 226, 54, 27); r.fill(s, r.across(-113, 113, o.color, blend(o.color, '#17bfa3', 0.5), '#17bfa3')); r.inside(s, (z) => sheen(z, t, 226, 56, 3, 18, 0.3)); r.fill(circle(-86, 0, 20.5), '#ffffff'); r.at(-86, 0, 0.12 * wave(t, 1.5), 1, (z) => z.word('@', { w: 28, h: 28, font: 'fredoka', fill: o.color })); r.word(o.text, { x: 20, w: 162, h: 32, font: 'baloo', max: 30 }); })); }), { ar: 2.4, color: '#1f6bff', text: 'ningalude_peru' });
export default list;
