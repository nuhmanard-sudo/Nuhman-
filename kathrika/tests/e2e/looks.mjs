/**
 * Every look of the app beside how it was: nothing changes its looks by accident. The same measure is what "Test this phone" in the app compares a phone's graphics chip with.
 * When a look is meant to be different, or there is a new one: KEEP=1 npm run e2e -- looks takes what is drawn now as the new measure (src/trial/looks.json).
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { check, chromium, devices, finish, serve } from './lib.mjs';

const FILE = fileURLToPath(new URL('../../src/trial/looks.json', import.meta.url));
const s = await serve(['tests/e2e/looks.html']), browser = await chromium.launch(), page = await browser.newPage();
page.on('pageerror', (e) => check(false, 'the page runs without errors', e.message));
// canvases that go to the graphics chip and were painted by it as well
await page.addInitScript(() => { window.twice = []; const T = WebGL2RenderingContext.prototype, real = T.texImage2D; T.texImage2D = function (...a) { const c = a.at(-1); if (c instanceof HTMLCanvasElement && !c.getContext('2d')?.getContextAttributes().willReadFrequently) window.twice.push(`${c.width}x${c.height}`); return real.apply(this, a); }; });
await page.goto(`${s.url}/tests/e2e/looks.html`);
await page.waitForFunction(() => window.looks, null, { timeout: 60000 });
const names = await page.evaluate(() => looks.names()), got = {};
for (let i = 0; i < names.length; i += 60) Object.assign(got, await page.evaluate(([from, n]) => looks.draw(from, n), [i, 60]));
await page.evaluate(() => looks.end());
const all = Object.keys(got), wrong = all.filter((id) => got[id][0] === '!');
check(all.length === names.length && !wrong.length, `each of ${names.length} looks can be drawn`, wrong.slice(0, 20).map((id) => `${id}: ${got[id].slice(1)}`).join(' | '));
{ const twice = await page.evaluate(() => window.twice); check(!twice.length, 'small stickers and words are painted by the processor: the chip of a simulated Android 16 phone stood still over painting them', `${twice.length} not: ${twice.slice(0, 8).join(' ')}`); }
if (process.env.KEEP && !wrong.length) { writeFileSync(FILE, `{\n${all.map((id) => `${JSON.stringify(id)}: ${JSON.stringify(got[id])}`).join(',\n')}\n}\n`); console.log(`kept in ${FILE}`); }
else {
  // another graphics driver is at most 1.3 off, another version of the browser 1.1: each has its own way with small letters
  const { bad, gone } = await page.evaluate(([got, far, most]) => ({ bad: looks.measure(looks.want, got).filter(looks.tooFar(far, most)).map((x) => `${x.id}: ${x.why}`), gone: Object.keys(looks.want).filter((id) => id !== 'default' && !(id in got)) }), [got, 2, 8]);
  check(!bad.length, 'and looks as before', bad.slice(0, 30).join(' | '));
  check(!gone.length, 'none has gone', gone.slice(0, 30).join(' | '));
}
/** How many dots of emoji, and of the fonts that have some, keep their own colours: they are the same beside white and beside golden words. */
const kept = async () => {
  const [{ layoutText }, { buildSprite }, { TEXT0 }, { STICKERS }, { loadFonts }] = await Promise.all(['engine/text/layout', 'engine/text/sprite', 'engine/model', 'data/stickers', 'engine/text/fonts'].map((f) => import(`/src/${f}.ts`)));
  const FONTS = [['nupuram-color', 'കേരളം'], ['blaka-ink', 'مرحبا'], ['reem-kufi-ink', 'مرحبا'], ['aref-ruqaa-ink', 'مرحبا']], GOLDEN = [['cairo-play', 'Hi Kerala'], ['cairo-play', 'شكرا بكم'], ['reem-kufi-ink', 'SALE 2026'], ['blaka-ink', 'കേരളം']]; await loadFonts([...FONTS, ...GOLDEN].map(([id, text]) => ({ id, weight: 400, text })));
  const dots = (c) => c.getContext('2d').getImageData(0, 0, c.width, c.height).data, solid = (c) => ({ t: 'solid', c }), gold = { t: 'grad', c: ['#fff7cf', '#f2c838', '#c98f1e'], a: 90 }, CAKE = '❤️🎂👨‍👩‍👧 1️⃣';
  const alike = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (a[i + 3] > 200 && b[i + 3] > 200 && [0, 1, 2].every((k) => Math.abs(a[i + k] - b[i + k]) < 12)) n++; return n; };
  const words = (text, fill, over) => { const st = { ...structuredClone(TEXT0), size: 12, strokes: [], shadow: undefined, fill, ...over }; return dots(buildSprite(layoutText(text, st, 1080, 1080), st, 'line', 0.5).canvas); };
  const sticker = (id, color) => { const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = 400; x.translate(200, 200); x.scale(2, 2); STICKERS.find((d) => d.id === id).draw(x, 0.9, { color, text: 'Hi 🎂' }); return dots(c); };
  return {
    own: alike(words(CAKE, solid('#ffffff')), words(CAKE, solid('#2040ff'))),
    beside: [['Hi ' + CAKE], ['مرحبا ' + CAKE], ['Hi ' + CAKE, { hollow: true }], ['മ ' + CAKE, { vert: true }]].map(([s, over]) => alike(words(s, solid('#ffffff'), over), words(s, gold, over))),
    fonts: FONTS.map(([font, s]) => ['#2040ff', gold].map((x) => alike(words(s, solid('#ffffff'), { font }), words(s, x === gold ? gold : solid(x), { font })))),
    golden: GOLDEN.map(([font, s]) => { const d = words(s, gold, { font }), blue = []; let dark = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 250) { blue.push(d[i + 2]); if (d[i] + d[i + 1] + d[i + 2] < 90) dark++; } blue.sort((a, b) => a - b); return [blue.length, dark, blue[Math.floor(blue.length * 0.9)] - blue[Math.floor(blue.length * 0.1)]]; }),
    stickers: ['love-word', 'wow'].map((id) => alike(sticker(id, '#e8203f'), sticker(id, '#2040ff'))),
  };
};
const here = await page.evaluate(kept), fonts = (l) => l.every(([own, beside]) => own > 500 && beside > own * 0.95), golden = (l) => l.every(([all, dark, range]) => all > 1000 && !dark && range > 25);
check(golden(here.golden), 'golden words are golden in fonts with colours of their own too, where they have none: neither black nor all in one colour', JSON.stringify(here.golden));
check(here.own > 5000 && here.beside.every((n) => n > here.own * 0.9) && fonts(here.fonts), 'emoji keep their own colours beside golden words, and so do fonts that have some', JSON.stringify(here));
/** Safari on an iPhone is played here. It colours only the first letter of words that are written in several colours, and every letter throws a light of its own there: neither may be asked of it, and what it draws instead looks the same. */
{
  const phone = await browser.newPage({ userAgent: devices['iPhone 15'].userAgent }); phone.on('pageerror', (e) => check(false, 'the page of the iPhone runs without errors', e.message));
  await phone.goto(`${s.url}/tests/e2e/looks.html`); await phone.waitForFunction(() => window.looks, null, { timeout: 60000 });
  await phone.evaluate(() => {
    const P = CanvasRenderingContext2D.prototype; window.asked = new Set();
    for (const [how, style] of [['fillText', 'fillStyle'], ['strokeText', 'strokeStyle']]) { const real = P[how]; P[how] = function (...a) { if (typeof this[style] !== 'string') asked.add('several colours at once'); if (this.shadowBlur || this.shadowOffsetX || this.shadowOffsetY) asked.add('letters with a light'); real.apply(this, a); }; }
  });
  const own = {}, wordy = (id) => /^(words|title|sticker) /.test(id);
  for (let i = 0; i < names.length; i += 20) if (names.slice(i, i + 20).some(wordy)) Object.assign(own, await phone.evaluate(([from, n]) => looks.draw(from, n), [i, 20]));
  const there = await phone.evaluate(kept), { bad, asked } = await phone.evaluate((got) => ({ bad: looks.measure(looks.want, got).filter(looks.tooFar(2, 8)).map((x) => `${x.id}: ${x.why}`), asked: [...window.asked] }), own);
  check(Object.keys(own).filter(wordy).length > 400 && !bad.length && !asked.length, 'words, titles and stickers look the same on an iPhone, which has to write them in another way', [...asked, ...bad].slice(0, 30).join(' | '));
  check(golden(there.golden), 'golden words are golden there too', JSON.stringify(there.golden));
  check(there.beside.every((n) => n > here.own * 0.9) && fonts(there.fonts) && there.stickers.every((n, i) => Math.abs(n - here.stickers[i]) < here.own * 0.1), 'and emoji keep their colours there, in stickers too', JSON.stringify([here, there])); await phone.close();
}
/** Fonts with colours of their own: the line around their letters, their depth and hollow words are those of the font that has the same letters without colours. And what an iPhone writes, dot by dot beside what is written here. */
const inks = await page.evaluate(async (ua) => {
  const [{ layoutText, fontScale }, { buildSprite }, { TEXT0 }, { loadFonts }] = await Promise.all(['engine/text/layout', 'engine/text/sprite', 'engine/model', 'engine/text/fonts'].map((f) => import(`/src/${f}.ts`)));
  const real = navigator.userAgent, solid = (c) => ({ t: 'solid', c }), gold = { t: 'grad', c: ['#fff7cf', '#f2c838', '#c98f1e'], a: 90 }, LINE = [{ c: '#ff4530', w: 0.05 }], HOLLOW = { hollow: true, strokes: LINE }; let phone = false;
  Object.defineProperty(navigator, 'userAgent', { configurable: true, get: () => (phone ? ua : real) });
  const TWINS = [['cairo-play', 'cairo', 700, 'Kerala 2026 شكرا'], ['nupuram-color', 'nupuram', 400, 'കേരളം Hi'], ['blaka-ink', 'blaka', 400, 'SALE مرحبا'], ['reem-kufi-ink', 'reem-kufi', 400, 'مرحبا ٢٠ Hi'], ['aref-ruqaa-ink', 'aref-ruqaa', 400, 'مرحبا ٢٠ Ok']], WIDE = [['nupuram-color', 'കേരളം Hi'], ['blaka-ink', 'A+B — £5']];
  const SIGNS = ['؟؟؟ … !!!', '«عيد» – مبارك!', '٥٠٪ خصم', 'نعم، لا؛ (٢٠٢٦)', 'Hi! «Ok» 50%', 'കേരളം ❤️ 🎂', 'مرحبا❤كبير'], INKS = TWINS.map((f) => f[0]), ALL = [...INKS, 'poppins', 'playpen-arabic'];
  const LACKS = [...INKS.map((font) => [font, 'नमस्ते ★ Hi★']), ['nupuram-color', 'مرحبا ½'], ['nupuram-color', '★ഓണം½']], TORN = ['السفر', 'مسقط', 'الشفق'].map((s) => ['aref-ruqaa-ink', s]);
  await loadFonts([...ALL, ...TWINS.map((f) => f[1])].flatMap((id) => [...TWINS.map((f) => f[3]), ...SIGNS, ...LACKS.map((f) => f[1])].flatMap((text) => [400, 700].map((weight) => ({ id, weight, text })))));
  const words = (text, over, unit = 'line', scale = 0.5) => { const st = { ...structuredClone(TEXT0), size: 12, strokes: [], shadow: undefined, fill: solid('#ffffff'), weight: 400, ...over }, L = layoutText(text, st, 1080, 1080); return Object.assign(buildSprite(L, st, unit, scale), { px: L.px }); };
  const dots = (c, x = 0, y = 0, w = c.width, h = c.height) => c.getContext('2d').getImageData(x, y, w, h).data, cell = ({ canvas: c, cells: [d] }, k) => { const [l, t, r, b] = d[k].map((v, i) => Math.round(v * (i % 2 ? c.height : c.width))); return dots(c, l, t, r - l, b - t); };
  /** Dots that are clearly different. */
  const apart = (a, b) => { let n = a.length === b.length ? 0 : 1e6; for (let i = 0; i < a.length; i += 4) if ([0, 1, 2, 3].some((k) => Math.abs(k < 3 ? (a[i + k] * a[i + 3] - b[i + k] * b[i + 3]) / 255 : a[i + 3] - b[i + 3]) > 60)) n++; return n; };
  /** Of the dots that are full in `a`, the share that is full in `b`, in this colour if one is given. */
  const share = (a, b, c) => { let n = 0, all = 0; for (let i = 0; i < a.length; i += 4) if (a[i + 3] > 200) { all++; if (b[i + 3] > 200 && (!c || c.every((v, k) => Math.abs(b[i + k] - v) < 12))) n++; } return all > 500 ? +(n / all).toFixed(3) : 0; };
  /** How many dots are full in this colour, and in others. */
  const count = (d, c) => { let n = 0, not = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 250) { if (c.every((v, k) => Math.abs(d[i + k] - v) < 12)) n++; else not++; } return [n, not]; };
  /** A line around words: how far it goes from them, in shares of their size, and which share of what touches them has none. */
  const lined = ([font, text]) => {
    const s = words(text, { font, strokes: LINE }, 'line', 1), f = cell(s, 'fill'), u = cell(s, 'under'), w = Math.round((s.cells[0].fill[2] - s.cells[0].fill[0]) * s.canvas.width), far = Array.from({ length: f.length / 4 }, (_, i) => (f[i * 4 + 3] > 20 ? 0 : 1e3)); let most = 0, none = 0, all = 0;
    for (const to of [1, -1]) for (let n = far.length, i = to > 0 ? 0 : n - 1; n--; i += to) for (const [d, k] of [[1, 1], [w, 1], [w + 1, 1.41], [w - 1, 1.41]]) far[i] = Math.min(far[i], (far[i - to * d] ?? 1e3) + k);
    for (let i = 0; i < far.length; i++) { if (u[i * 4 + 3] > 200) most = Math.max(most, far[i]); if (far[i] > 0 && far[i] < 2.5) { all++; if (u[i * 4 + 3] < 100) none++; } }
    return [+(most / s.px).toFixed(3), +(none / all).toFixed(3)];
  };
  const stays = (font, text) => share(...[{ strokes: LINE }, HOLLOW].map((over) => cell(words(text, { font, ...over }), 'fill')));
  const res = {
    twins: TWINS.map(([font, other, weight, text]) => [[{ extrude: { c: '#7a3df0', depth: 0.09, a: 45 } }, [122, 61, 240]], [HOLLOW, [255, 69, 48]], [{ hollow: true }, [255, 255, 255]], ...(font === 'nupuram-color' ? [] /* the line goes round its shade as well */ : [[{ strokes: LINE }, [255, 69, 48]]])]
      .map(([over, c]) => [{ font }, { font: other, weight, size: (12 * fontScale(font, weight)) / fontScale(other, weight) }].flatMap((f) => count(cell(words(text, { ...over, ...f }), over.hollow && !over.strokes ? 'fill' : 'under'), c)))),
    round: WIDE.map(([font, text]) => { const s = words(text, { font, strokes: [{ c: '#ff4530', w: 0.12 }] }); return share(cell(s, 'fill'), cell(s, 'under'), [255, 69, 48]); }), bold: apart(...[400, 700].map((weight) => dots(words('مرحبا ٢٠', { font: 'reem-kufi-ink', hollow: true, weight }).canvas))),
    stays: [...[...INKS, 'poppins'].map((font) => stays(font, '🎂')), stays('aref-ruqaa-ink', '«عيد»')], off: [], n: 0, lacks: LACKS.map(lined), torn: TORN.map(lined),
  };
  for (const font of ALL) for (const text of SIGNS) for (const [k, over] of [{}, { hollow: true }, HOLLOW, { strokes: LINE }].entries()) for (const unit of ['line', 'word', 'char']) {
    const [a, b] = [false, true].map((x) => { phone = x; return dots(words(text, { ...over, font, fill: gold }, unit).canvas); }), n = apart(a, b); res.n++; if (n > 40) res.off.push(`${font} ${text} ${k} ${unit}: ${n}`);
  }
  phone = false; return res;
}, devices['iPhone 15'].userAgent);
check(inks.twins.flat().every(([a, not, b]) => b > 500 && Math.abs(a - b) < b * 0.03 && not < b * 0.03) && inks.bold < 40, 'in fonts with colours of their own, the line around the letters, their depth and hollow words are those of the same letters without colours', JSON.stringify([inks.twins, inks.bold]));
check(inks.round.every((n) => n > 0.97), 'the line lies where the letters are, also beside signs that are wider there', JSON.stringify(inks.round));
check(inks.lacks.every(([far, none]) => far < 0.09 && none < 0.02), 'and what such a font does not have, another writing or a sign, has its own line around it', JSON.stringify(inks.lacks));
check(inks.torn.every(([far]) => far < 0.07), 'where the letters of the two stand in other places, no line lies beside them', JSON.stringify(inks.torn));
check(inks.stays.every((n) => n > 0.97), 'emoji stay where the words are hollow, and so does a word with signs that have another shape without colours', JSON.stringify(inks.stays));
check(!inks.off.length, `each of ${inks.n} golden titles has the same letters, signs and emoji in gold on an iPhone as here`, inks.off.slice(0, 12).join(' | '));
/** What two stickers write that take their words apart: the pieces from left to right. */
const said = await page.evaluate(async () => {
  const { STICKERS } = await import('/src/data/stickers.ts'), c = document.createElement('canvas').getContext('2d'), fill = c.fillText.bind(c);
  let l = [];
  c.fillText = (s, x, y) => { l.push([s, c.getTransform().transformPoint({ x, y }).x]); fill(s, x, y); };
  const say = (id, text) => { l = []; c.save(); STICKERS.find((d) => d.id === id).draw(c, 0.9, { color: '#ff8a1f', text }); c.restore(); return [...new Set(l.sort((a, b) => a[1] - b[1]).map((x) => x[0]))].join(' | '); };
  return { wow: ['OMG', 'Été', 'مرحبا', 'שלום', 'हिंदी', 'വൗ', '👍🏽'].map((w) => say('wow', w)), laugh: ['ha hi ho', 'واحد اثنان ثلاثة'].map((w) => say('bubble-laugh', w)) };
});
check(said.wow.join() === 'O | M | G,É | t | é,مرحبا,שלום,हिंदी,വൗ,👍🏽', 'only letters that stand alone dance one by one', said.wow.join());
check(said.laugh.join() === 'ha | hi | ho,ثلاثة | اثنان | واحد', 'and words from right to left begin on the right', said.laugh.join());
await browser.close(); await s.close();
finish();
