/** Sale, price and news labels with words that can be changed. */
import { flame, glints, sheen } from './bits';
import { box, burst, circle, cos, cut, dark, fade, frac, GOLD, hit, INK, io, line, lite, pale, part, type Pen, PI, plain, poly, punch, rnd, shelf, sin, star, TAU, wave, YELLOW } from './kit';

const { list, add } = shelf('labels');
const on = (col: string) => (pale(col) ? INK : '#ffffff');

/** Leaves small bare spots in everything that is painted after it, like a rubber stamp that was used a lot. */
const worn = (p: Pen, w: number, h: number, n: number) => { const { c } = p; c.beginPath(); c.rect(-w, -h, w * 2, h * 2); for (let i = 0; i < n; i++) (circle((rnd(i) - 0.5) * w, (rnd(i + 90) - 0.5) * h, 0.35 + 1.1 * rnd(i + 200) ** 3) as (c: CanvasRenderingContext2D) => void)(c); c.clip('evenodd'); };

add('new', 'New', 'പുതിയത്', cut(2.5, (p, t, o) => { p.at(0, 0, (frac(t / 3) * TAU) / 12, 1, (q) => q.fill(star(12, 45, 35, 3), q.glow(-8, -12, 52, lite(o.color, 0.4), o.color, dark(o.color, 0.12)))); p.at(0, 0, -0.16, 1 + 0.05 * wave(t, 0.75), (q) => q.word(o.text, { w: 76, h: 34, font: 'poppins', fill: '#ffffff', line: dark(o.color, 0.62), lw: 5, deep: 2.6 })); }), { fit: 0.98, color: '#ff2f45', text: 'NEW' });
add('sale', 'Sale tag', 'വിൽപ്പന', cut(2.4, (p, t, o) => p.at(-60, -26, 0.09 * wave(t, 1.5), 1, (q) => q.at(60, 26, 0, 1, (r) => {
  const s = poly([[-68, -10], [-42, -36], [66, -36], [66, 34], [-42, 34], [-68, 8]], 6); r.fill(s, r.slant(-60, -30, 50, 34, lite(o.color, 0.3), o.color, dark(o.color, 0.14)), dark(o.color, 0.6), 2.6); r.hair(poly([[-61, -8], [-39, -29.5], [59.5, -29.5], [59.5, 27.5], [-39, 27.5], [-61, 6]], 4), fade(on(o.color), 0.6), 1.6); r.inside(s, (z) => sheen(z, t, 140, 76, 3, 14, 0.32)); r.dot(circle(-51, -1, 6.5), dark(o.color, 0.6)); r.dot(circle(-51, -0.2, 5), '#fff6e3');
  r.word(o.text, { x: 10, y: -1, w: 90, h: 44, font: 'anton', fill: on(o.color), lines: 2 });
}))), { ar: 1.5, fit: 0.97, color: '#f0263c', text: 'SALE' });
add('offer', 'Offer burst', 'ഓഫർ', cut(2.2, (p, t, o) => {
  p.at(0, 0, 0.025 * wave(t, 1.5), 1, (q) => { q.fill(burst(20, 82, 46, 0.2, 21), q.glow(0, 0, 80, '#fff2a8', YELLOW, '#ffb01f'), dark(o.color, 0.6), 2.6); }); const k = 1 + 0.04 * wave(t, 0.75); p.at(0, 0, -0.05, k, (q) => { q.fill(poly([[-76, -17], [76, -19], [70, 0], [76, 18], [-76, 17], [-70, 0]], 2), q.down(-18, 18, lite(o.color, 0.18), o.color, dark(o.color, 0.12)), dark(o.color, 0.6), 2.6); q.word(o.text, { w: 118, h: 26, font: 'baloo', fill: '#ffffff' }); });
}), { ar: 1.7, fit: 0.98, color: '#e8204a', text: 'സൂപ്പർ ഓഫർ' });
add('live', 'Live', 'ലൈവ്', cut(2.4, (p, t, o) => {
  const u = frac(t / 1.5), k = 0.5 + 0.5 * wave(t, 1.5); p.fill(box(0, 0, 146, 58, 16), p.down(-29, 29, lite(o.color, 0.16), o.color, dark(o.color, 0.14))); for (const d of [0, 0.5]) { const v = frac(u + d); p.see(1 - v, (q) => q.hair(circle(-46, 0, 6 + 14 * v), '#ffffff', 2.8)); } p.dot(circle(-46, 0, 8 + k), '#ffffff'); p.word(o.text, { x: 20, w: 82, h: 32, font: 'poppins', fill: '#ffffff' });
}), { ar: 1.55, color: '#f0202f', text: 'LIVE' });
add('wow', 'Wow', 'വൗ', cut(2.2, (p, t, o) => {
  const k = punch(frac(t / 1.5), 0.12), s = burst(14, 72, 46, 0.34, 5); p.at(0, 0, 0.03 * wave(t, 1.5), 0.98, (q) => { q.fill(s, q.glow(0, 0, 72, '#ffffff', '#b9f1ff', '#39c5ff'), INK, 3.2); q.inside(s, (r) => { for (let i = 0; i < 9; i++) for (let j = 0; j < 18; j++) { const x = -76 + j * 9 + (i % 2) * 4.5, y = -40 + i * 10, d = Math.hypot(x / 72, y / 46); if (d > 0.45) r.dot(circle(x, y, 3.4 * (d - 0.4)), fade('#1f7be0', 0.5)); } }); });
  const g = [...o.text.trim()].slice(0, 12), one = g.length <= 5 && /^[\x20-\x7e\u00a1-\u024f]+$/.test(o.text.trim()); // letters that join, or are made of several signs, stay together
  p.at(0, 0, -0.08, k, (q) => { if (!one) q.word(o.text, { w: 118, h: 56, lines: 2, font: 'bangers', fill: o.color, line: INK, lw: 5, deep: 4 }); else g.forEach((c, i) => q.at(((i + 0.5) / g.length - 0.5) * 108, 3 * wave(t, 0.75, i * 0.3), 0.08 * (i - (g.length - 1) / 2), 1, (r) => r.word(c, { w: 128 / g.length, h: 60, font: 'bangers', fill: (a, b) => r.down(a, b, '#fff27a', o.color, dark(o.color, 0.12)), line: INK, lw: 5, deep: 4, max: 62 }))); });
}), { ar: 1.5, fit: 0.98, color: '#ff8a1f', text: 'WOW' });
add('price-tag', 'Price tag', 'വില', cut(2.4, (p, t, o) => p.at(-52, -34, 0.1 * wave(t, 1.5), 1, (q) => {
  q.line((c) => { c.moveTo(0, 0); c.bezierCurveTo(-14, -12, -4, -18, 6, -10); }, '#8a5a34', 2.6); q.at(52, 34, 0.08, 1, (r) => { const s = poly([[-60, -14], [-40, -30], [62, -30], [62, 32], [-40, 32], [-60, 14]], 7); r.fill(s, r.slant(-60, -30, 60, 32, lite(o.color, 0.42), o.color), dark(o.color, 0.62), 2.6); r.dot(circle(-45, 0, 6.5), dark(o.color, 0.62)); r.dot(circle(-45, 0.8, 5), '#ffffff'); r.word(o.text, { x: 13, y: 1, w: 86, h: 40, font: 'baloo', fill: on(o.color), lines: 2 }); });
})), { ar: 1.45, fit: 0.955, color: '#17a35f', text: '₹499' });
add('percent', 'Percent off', 'വിലക്കുറവ്', cut(2.4, (p, t, o) => {
  p.at(0, 0, -(frac(t / 3) * TAU) / 20, 1, (q) => q.fill(star(20, 46, 41, 2.5), '#ffffff')); p.fill(circle(0, 0, 39.5), p.slant(-28, -30, 28, 32, lite(o.color, 0.35), o.color, dark(o.color, 0.2))); p.at(0, 0, (frac(t / 6) * TAU), 1, (q) => { for (let i = 0; i < 26; i++) q.dot(circle(cos((i / 26) * TAU) * 35, sin((i / 26) * TAU) * 35, 1.1), fade('#ffffff', 0.9)); });
  const [a, ...b] = o.text.trim().split(/\s+/), k = 1 + 0.04 * wave(t, 0.75); p.at(0, 0, -0.1, k, (q) => { if (b.length) { q.word(a, { y: -8, w: 58, h: 28, font: 'anton', fill: '#ffffff' }); q.word(b.join(' '), { y: 15, w: 48, h: 14, font: 'poppins', fill: '#ffe14d' }); } else q.word(a, { w: 60, h: 34, font: 'anton', fill: '#ffffff' }); });
}), { color: '#8a2be2', text: '50% OFF' });
add('hot', 'Hot', 'ചൂടോടെ', cut(2.4, (p, t, o) => { flame(p, 0, 34, 80, t, '#ff5a1f', '#ffb22b', '#ffe98a', '#a81414'); for (let i = 0; i < 4; i++) { const u = frac(t / 1.5 + i / 4), x = (i - 1.5) * 15 + 3 * sin(u * 6 + i); p.see(1 - u, (q) => q.slim(1 - u, (r) => r.fill(circle(x, 0 - 42 * u, 2.6 * (1 - u)), '#ffb22b'))); } p.at(0, 27, -0.06, 1 + 0.04 * wave(t, 0.75), (q) => q.word(o.text, { w: 90, h: 34, font: 'bangers', fill: '#ffffff', line: '#a81414', lw: 5.4, deep: 3 })); }), { fit: 0.97, text: 'HOT' });
add('free', 'Free stamp', 'സൗജന്യം', plain((p, t, o) => {
  const [a, k, sh] = hit(t); worn(p, 168, 76, 70); p.see(a, (q) => q.at(sh, sh, -0.14, k * 0.94, (r) => {
    r.line(box(0, 0, 152, 60, 9), o.color, 5.4); r.line(box(0, 0, 138, 46, 5), o.color, 1.8); r.word(o.text, { w: 126, h: 32, font: 'baloo', fill: o.color });
  }));
}), { ar: 1.65, color: '#e0243c', text: 'സൗജന്യം' });
add('best', 'Best rosette', 'മികച്ചത്', cut(2.4, (p, t, o) => {
  const w = 0.05 * wave(t, 1.5); for (const s of [-1, 1]) p.at(0, 8, s * (0.34 + w * s), 1, (q) => { q.fill(poly([[-10, 0], [10, 0], [10, 38], [0, 30], [-10, 38]], 1.5), q.down(10, 38, dark(o.color, 0.28), dark(o.color, 0.06)), dark(o.color, 0.62)); }); p.at(0, -9, 0, 1, (q) => { q.at(0, 0, (frac(t / 3) * TAU) / 16, 1, (r) => r.fill(star(16, 37, 32, 4), r.slant(-26, -28, 26, 28, lite(o.color, 0.35), o.color, dark(o.color, 0.2)), dark(o.color, 0.62))); q.fill(circle(0, 0, 25.5), q.down(-25, 25, '#fffdf4', '#ffe9b0'), GOLD, 2.6); q.word(o.text, { w: 42, h: 24, font: 'poppins', fill: dark(o.color, 0.3), lines: 2 }); });
}), { color: '#e0243c', text: 'BEST' });
add('number-one', 'Number one medal', 'ഒന്നാം സ്ഥാനം', cut(2.4, (p, t, o) => {
  const a = 0.07 * wave(t, 1.5); p.at(0, -44, a, 1, (q) => { q.fill(poly([[-26, 0], [-9, 0], [6, 30], [-6, 38]], 1), '#e0243c', '#7d1024'); q.fill(poly([[26, 0], [9, 0], [-6, 30], [6, 38]], 1), '#2f6bff', '#1b2f8a'); q.at(0, 58, 0, 1, (r) => { r.fill(circle(0, 0, 29), r.slant(-20, -22, 20, 24, '#fff0a0', '#ffc62b', '#d98a0d'), '#7c4a05', 2.8); r.hair(circle(0, 0, 22.5), '#b8730a', 1.8); r.inside(circle(0, 0, 28), (z) => sheen(z, t, 60, 60, 3, 12, 0.5)); r.word(o.text, { w: 28, h: 28, font: 'poppins', fill: '#7c4a05' }); }); }); glints(p, t, [[24, -14, 9], [-28, 26, 7]], '#ffffff', 3);
}), { fit: 0.97, text: '1' });
add('sold-out', 'Sold out stamp', 'വിറ്റുതീർന്നു', plain((p, t, o) => {
  const [see, k, sh] = hit(t); worn(p, 100, 100, 60); p.see(see, (q) => q.at(sh, -sh, -0.2, k * 0.95, (r) => { r.line(circle(0, 0, 43), o.color, 5); r.line(circle(0, 0, 35.5), o.color, 1.8); for (let i = 0; i < 6; i++) { const a = -PI / 2 + (i - 2.5) * 0.36, b = PI / 2 + (i - 2.5) * 0.36; r.fill(star(5, 3.2, 1.5, 0, 0, cos(a) * 27, sin(a) * 27), o.color); r.fill(star(5, 3.2, 1.5, 0, 0, cos(b) * 27, sin(b) * 27), o.color); }
    r.fill(box(0, 0, 97, 27, 4), o.color); r.word(o.text, { w: 88, h: 19, font: 'baloo', fill: '#ffffff' });
  }));
}), { ar: 1.02, color: '#d11f36', text: 'വിറ്റുതീർന്നു' });
add('breaking', 'Breaking news', 'ബ്രേക്കിംഗ് ന്യൂസ്', plain((p, t, o) => {
  // a red band runs across the headline when it comes on
  const x = -190 + 390 * io(part(t, 0, 0.75)), g = frac(t / 1.5), [a, ...b] = o.text.split('|'), two = b.join('|').trim(); p.inside(box(0, 0, 292, 86, 1), (q) => {
    q.fill(poly([[-146, -40], [-24, -40], [-34, -10], [-146, -10]], 1), q.across(-146, -24, '#e3122b', '#ff3b4e')); q.see(g < 0.6 ? 1 : 0.25, (r) => r.fill(circle(-133, -25, 5), '#ffffff')); q.word(two ? a : 'ന്യൂസ്', { x: -80, y: -25, w: 88, h: 19, font: 'baloo', fill: '#ffffff' });
    q.fill(poly([[-146, -10], [146, -10], [146, 34], [-146, 34]], 1), q.down(-10, 34, '#ffffff', '#e6e8f2')); q.word(two || a, { y: 12, w: 272, h: 28, font: 'tnjoy', fill: '#14122b' }); q.dot(poly([[x + 12, -10], [x + 52, -10], [x + 28, 34], [x - 12, 34]]), q.across(x - 12, x + 52, '#e3122b', '#ff3b4e')); q.dot(poly([[x - 2, -10], [x + 6, -10], [x - 18, 34], [x - 26, 34]]), '#ff8a94');
    q.fill(box(0, 37, 292, 6, 0), '#c50f26'); q.fill(box(-150 + frac(t / 3) * 300, 37, 60, 6, 0), q.across(-180 + frac(t / 3) * 300, -120 + frac(t / 3) * 300, 'rgba(255,255,255,0)', 'rgba(255,255,255,.8)', 'rgba(255,255,255,0)'));
  });
}), { ar: 3, text: 'ബ്രേക്കിംഗ് | ഇന്ന് നാട്ടിൽ സംഭവിച്ചത്' });
add('door-sign', 'Hanging board', 'തൂക്കു ബോർഡ്', cut(2.2, (p, t, o) => p.at(0, -46, 0.06 * wave(t, 1.5), 1, (q) => {
  q.line(line([-34, 26], [0, 0], [34, 26]), '#8a5a34', 2.4); q.fill(circle(0, 1, 4), '#c9c6d8', INK, 1.8); const s = box(0, 53, 122, 56, 10); q.fill(s, q.down(25, 81, lite(o.color, 0.25), o.color, dark(o.color, 0.12)), dark(o.color, 0.6), 2.6); q.hair(box(0, 53, 112, 46, 6), fade(on(o.color), 0.55), 1.6); for (const x of [-34, 34]) q.dot(circle(x, 32, 2.6), dark(o.color, 0.55)); q.word(o.text, { y: 54.5, w: 100, h: 34, lines: 2, font: 'baloo', fill: on(o.color) });
})), { ar: 1.4, fit: 0.955, color: '#12a386', text: 'തുറന്നിരിക്കുന്നു' });
add('ticket', 'Ticket', 'ടിക്കറ്റ്', cut(2.4, (p, t, o) => p.at(0, 0, -0.05 + 0.03 * wave(t, 1.5), 1, (q) => {
  const s = (c: CanvasRenderingContext2D) => { c.moveTo(-88, -34); c.lineTo(40, -34); c.arc(46, -34, 6, PI, 0, true); c.lineTo(88, -34); c.lineTo(88, 34); c.lineTo(52, 34); c.arc(46, 34, 6, 0, PI, true); c.lineTo(-88, 34); c.closePath(); }; q.fill(s, q.across(-88, 88, lite(o.color, 0.3), o.color, dark(o.color, 0.1)), dark(o.color, 0.6), 2.6); q.inside(s, (r) => sheen(r, t, 180, 70, 3, 18, 0.35)); for (let i = 0; i < 7; i++) q.dot(circle(46, -22.5 + i * 7.5, 1.6), dark(o.color, 0.6)); q.hair(box(-25, 0, 116, 54, 4), fade(on(o.color), 0.5), 1.5);
  q.word(o.text, { x: -25, w: 104, h: 40, lines: 2, font: 'baloo', fill: on(o.color) }); q.at(68, 0, PI / 2, 1, (r) => { for (let i = 0; i < 12; i++) r.dot(box(-22 + i * 4, 0, 1 + 1.9 * rnd(i + 4), 18, 0), dark(o.color, 0.6)); });
})), { ar: 1.9, fit: 0.97, color: '#ffb81f', text: 'ആദ്യ 100 പേർക്ക്' });
add('coming-soon', 'Neon sign', 'നിയോൺ ബോർഡ്', plain((p, t, o) => {
  const x = frac(t / 3) - 0.5, f = (x > 0 && x < 0.03) || (x > 0.06 && x < 0.08) ? 0.3 : 1, s = box(0, 0, 200, 72, 20); for (const X of [-60, 60]) p.line(line([X, -49], [X, -36]), '#777389', 2); p.fill(s, 'rgba(18,10,36,.82)'); p.see(f, (q) => { for (const [w, a] of [[14, 0.1], [9, 0.18], [5.5, 0.35]]) q.line(s, fade(o.color, a), w); q.line(s, lite(o.color, 0.7), 2.4); for (const [w, a] of [[11, 0.12], [7, 0.18], [3.5, 0.4]]) q.word(o.text, { w: 167 + w, h: 37 + w, font: 'pacifico', fill: 'rgba(0,0,0,0)', line: fade('#ff4fd0', a), lw: w }); q.word(o.text, { w: 167, h: 37, font: 'pacifico', fill: '#ffe3fa' }); });
}), { ar: 2.2, color: '#2fd6ff', text: 'Coming soon' });
export default list;
