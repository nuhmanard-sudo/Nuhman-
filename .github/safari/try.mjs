// What Safari's engine on a Mac makes of the words of the editor, beside how they should be. Pictures are written into the log, because the log can be read everywhere.
import { chromium, finish, serve } from '../../kathrika/tests/e2e/lib.mjs';
import { createRequire } from 'node:module';
const play = createRequire(new URL('../../kathrika/package.json', import.meta.url))('playwright'), which = process.env.BROWSER ?? 'webkit';
const s = await serve(['tests/e2e/looks.html']), b = which === 'chromium' ? await chromium.launch() : await play[which].launch(), page = await b.newPage();
console.log(which, b.version(), await page.evaluate(() => navigator.userAgent));
page.on('pageerror', (e) => console.log('page:', e.message));
await page.goto(`${s.url}/tests/e2e/looks.html`); await page.waitForFunction(() => window.looks, null, { timeout: 120000 });
const names = await page.evaluate(() => looks.names()), got = {}, only = new RegExp(process.env.LOOKS ?? '.'), t0 = Date.now();
for (let i = 0; i < names.length; i += 20) if (names.slice(i, i + 20).some((n) => only.test(n))) Object.assign(got, await page.evaluate(([from, n]) => looks.draw(from, n), [i, 20]));
const l = await page.evaluate((got) => looks.measure(looks.want, got).map((x) => `${x.apart.toFixed(2)} ${x.most.toFixed(0)} ${x.id}: ${x.why}`), got);
console.log(`${l.length} looks in ${((Date.now() - t0) / 1000).toFixed(0)} s, ${l.filter((x) => +x.split(' ')[0] > 2 || +x.split(' ')[1] > 8).length} further off than 2 and 8; the worst first`);
console.log(l.slice(0, 70).join('\n'));
const { pics, sizes } = await page.evaluate(async () => {
  const D = await import('/src/data/index.ts'), M = await import('/src/engine/model.ts'), T = await import('/src/data/titles.ts'), O = await import('/src/engine/ops.ts'), { loadFonts, useFont } = await import('/src/engine/text/fonts.ts'), { Compositor } = await import('/src/engine/gl/compositor.ts');
  const c = new Compositor(document.createElement('canvas')), { g } = c, WORDS = 'എന്റെ കേരളം', pics = {}, sizes = [];
  const src = document.createElement('canvas'); src.width = 54; src.height = 96; const x = src.getContext('2d'); x.fillStyle = '#4a5a6a'; x.fillRect(0, 0, 54, 96);
  const frames = (m, t, p) => ({ key: 'b', w: 54, h: 96, src, ver: 1 });
  const draw = (p, t = 1) => { const w = 540, h = 960; c.size(w, h); const made = c.start(p, t, frames, { fine: true }), l = g.read(made.pic), e = document.createElement('canvas'); e.width = w; e.height = h / 2; e.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(l), w, h), 0, -h / 4); g.release(made.pic); return e.toDataURL('image/jpeg', 0.8); };
  const film = (layers) => M.newProject({ w: 1080, h: 1920, main: [M.newMedia('b', 4, { fit: 'fill' })], layers });
  const all = ['m-mass', 'g-chrome', 't-fire', 'f-bubble', 'd-blue', 'g-royal', 'd-steel'].map((id) => D.TEXT_PRESETS.find((q) => q.id === id));
  await loadFonts(all.map((q) => ({ id: q.style.font, weight: q.style.weight, text: WORDS + 'അവൻ' })));
  for (const q of all) {
    const text = (sty = {}) => M.newText(WORDS, 0, 4, { style: { ...structuredClone(M.TEXT0), size: 17, ...q.style, ...sty } });
    pics[q.id] = draw(film([text()]));
    pics[q.id + '-plain'] = draw(film([text({ fill: { t: 'solid', c: '#ffffff' } })]));
  }
  const ker = T.TITLES.find((d) => d.id === 'ker-mass').make(), p = film([]); p.layers = O.placeTitle(p, { layers: ker.layers, at: 'mid' }); pics['ker-mass'] = draw(p, 2);
  const st = (id) => film([M.newSticker(id, 0, 5, { tf: { x: 0, y: 0, scale: 3, rot: 0, opacity: 1 } })]); pics['ml-today'] = draw(st('ml-today'), 0.9);
  // the letters by themselves: filled plainly, filled with several colours, outlined, with a shadow, and the same made small by the canvas
  const seen = new Set();
  for (const q of all) {
    if (seen.has(q.style.font)) continue; seen.add(q.style.font);
    const e = document.createElement('canvas'), y = e.getContext('2d'), many = (a, b) => { const g = y.createLinearGradient(0, a, 0, b); g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, '#ffd166'); g.addColorStop(1, '#e85d04'); return g; };
    e.width = 700; e.height = 720; y.fillStyle = '#203040'; y.fillRect(0, 0, 700, 720); y.lineJoin = 'round';
    y.font = useFont(q.style.font, q.style.weight, false, 80).css;
    const rows = [() => { y.fillStyle = '#fff'; y.fillText(WORDS, 20, 100); }, () => { y.fillStyle = many(120, 240); y.fillText(WORDS, 20, 220); }, () => { y.strokeStyle = '#7fd0ff'; y.lineWidth = 3; y.strokeText(WORDS, 20, 340); },
      () => { y.save(); y.translate(20, 460); y.scale(0.35, 0.35); y.font = y.font.replace('80px', '228px'); y.fillStyle = many(-300, 60); y.fillText(WORDS, 0, 0); y.restore(); }, () => { y.save(); y.translate(20, 580); y.scale(2.5, 2.5); y.font = y.font.replace('80px', '32px'); y.fillStyle = many(-40, 10); y.fillText(WORDS, 0, 0); y.restore(); },
      () => { let at = 20; y.fillStyle = many(620, 720); for (const w of WORDS.split(' ')) { y.fillText(w, at, 700); at += y.measureText(w + ' ').width; } }];
    for (const f of rows) f();
    pics['letters ' + q.style.font] = e.toDataURL('image/jpeg', 0.85);
    for (const w of [WORDS, 'എന്റെ', 'കേരളം', 'ന്റെ', 'അവൻ']) { const m = y.measureText(w); sizes.push([q.style.font, y.font, w, ...['width', 'actualBoundingBoxLeft', 'actualBoundingBoxRight', 'actualBoundingBoxAscent', 'actualBoundingBoxDescent', 'fontBoundingBoxAscent', 'fontBoundingBoxDescent'].map((k) => +(m[k] ?? NaN).toFixed(2))]); }
  }
  return { pics, sizes };
});
for (const r of sizes) console.log('SIZE', JSON.stringify(r));
for (const [id, u] of Object.entries(pics)) console.log('PICTURE', id.replace(/ /g, '_'), u.split(',')[1]);
await b.close(); await s.close();
