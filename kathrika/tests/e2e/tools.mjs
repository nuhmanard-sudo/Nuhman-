#!/usr/bin/env node
/** Checks the editing tools on real footage: combined clips, drawn masks, stabiliser, slow motion, tracking, scene cuts, sound tools. Run: node tests/e2e/tools.mjs */
import { readFileSync, writeFileSync } from 'node:fs';
import { bright, check, chromium, clips, finish, footage, pcm, rgb, root, serve } from './lib.mjs';

const c = clips();
footage(c.dir);
bright(c.dir);
const s = await serve(), browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), page = await browser.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${s.url}/tests/e2e/engine.html`);
await page.waitForFunction(() => window.K, null, { timeout: 60000 });
const names = { 'count.mp4': 'video/mp4', 'shaky.mp4': 'video/mp4', 'flicker.mp4': 'video/mp4', 'thing.mp4': 'video/mp4', 'cuts.mp4': 'video/mp4', 'photo.jpg': 'image/jpeg', 'song.mp3': 'audio/mpeg' };
await page.evaluate(async (list) => {
  const { assets, file, model: m, ExportFrames } = K;
  window.A = {};
  await Promise.all(list.map(async ([n, t, b]) => { A[n.split('.')[0]] = (await assets.importFile(file(b, n, t))).id; }));
  /** Exact pictures of a project at some times, longest side `size`. */
  window.shots = async (p, times, size = 320, o = {}) => {
    const { comp } = K.player, out = [];
    comp.resize(Math.round(p.w * size / Math.max(p.w, p.h)), Math.round(p.h * size / Math.max(p.w, p.h)));
    let f = null, last = -9;
    for (const t of times) {
      // the export reader goes frame by frame; a jump needs a new one
      if (Math.abs(t - last - 1 / p.fps) > 1e-6) { f?.close(); f = new ExportFrames(p, p.fps, t, times.at(-1) + 1 / p.fps); await f.stills(); }
      last = t;
      await f.prepare(t); let ok = false; for (let k = 0; k < 6 && !ok; k++) { ok = comp.render(p, t, f.provider, { lut: assets.lutOf, ...o }); if (!ok) await new Promise((r) => setTimeout(r, 40)); } out.push({ ...comp.pixels(p, t, f.provider, { lut: assets.lutOf, ...o }, size), ok }); }
    f.close();
    return out;
  };
  window.diff = (a, b) => { let d = 0, most = 0; for (let i = 0; i < a.px.length; i++) { const v = Math.abs(a.px[i] - b.px[i]); d += v; if (v > most) most = v; } return { mean: +(d / a.px.length).toFixed(3), most }; };
  /** Colour at a place given in fractions of the picture. */
  window.at = (s, x, y) => { const i = (Math.min(s.h - 1, Math.floor(y * s.h)) * s.w + Math.min(s.w - 1, Math.floor(x * s.w))) * 4; return [...s.px.slice(i, i + 4)]; };
  window.save = async (p, t, name, o = {}) => { K.saved ??= {}; K.saved[name] = await K.b64(await K.exp.exportFrame(p, t, 360, false)); };
  window.photo = (over = {}, w = 640, h = 360) => { const p = m.newProject({ w, h, bg: { t: 'color', c: '#000000' } }); return K.ops.insertMain(p, [m.newMedia(A.photo, 2, { id: 'a', fit: 'fill', ...over })], 0); };
  window.job = { on: () => {}, stop: new AbortController().signal };
}, Object.entries(names).map(([n, t]) => [n, t, c.b64(n)]));
const near = (a, b, d = 12) => a.length >= 3 && [0, 1, 2].every((i) => Math.abs(a[i] - b[i]) <= d);
const GREEN = [32, 160, 96], BLACK = [0, 0, 0];

/* ---- the highlight goes through the words in the order in which they are read */
const lit = await page.evaluate(async () => {
  const { model: m, ops, fonts, player } = K, out = {};
  await fonts.loadFonts([{ id: 'amiri', weight: 700 }, { id: 'manjari', weight: 700 }]);
  player.comp.resize(1280, 300);
  for (const [name, text] of [['arabic', 'السلام عليكم ورحمة الله وبركاته'], ['malayalam', 'എന്റെ കേരളം എത്ര സുന്ദരം'], ['mixed', 'مرحبا Kerala كيف الحال']]) for (const mode of ['color', 'fill', 'box', 'pop']) {
    const p = ops.addLayer(m.newProject({ w: 1280, h: 300, bg: { t: 'color', c: '#000000' } }), m.newText(text, 0, 4, { style: { ...structuredClone(m.TEXT0), font: 'amiri', weight: 700, size: 22, width: 1.5, shadow: undefined }, karaoke: { c: '#ff0000', mode } }));
    out[`${name} ${mode}`] = [0.3, 1.2, 2.2, 3.2].map((t) => {
      const r = player.comp.pixels(p, t, player.frames.provider, {}, 640); let a = Infinity, b = -1;
      for (let i = 0; i < r.px.length; i += 4) if (r.px[i] > 150 && r.px[i + 1] < 90) { const x = (i / 4) % r.w; a = Math.min(a, x); b = Math.max(b, x); }
      return [a, b];
    });
  }
  return out;
});
const goes = (l, k, up) => l.every((x, i) => x[1] >= 0 && (!i || (up ? x[k] > l[i - 1][k] : x[k] < l[i - 1][k])));
const wrong = Object.entries(lit).filter(([n, l]) => { const up = n.startsWith('mal'), whole = n.endsWith('fill'); return n === 'mixed fill' ? !(l[0][0] > l[3][0] && l.every((x) => Math.abs(x[1] - l[0][1]) < 3)) : !goes(l, up ? 1 : 0, up) || (whole && l.some((x) => Math.abs(x[up ? 0 : 1] - l[0][up ? 0 : 1]) > 3)); });
check(!wrong.length, 'the highlight goes from the first word to the last, in Arabic from right to left', JSON.stringify(wrong.length ? wrong : lit['arabic color']));

/* ---- letters that move one by one stand as in the whole word; what is behind words goes below the signs that hang from them */
const set = await page.evaluate(async () => {
  const { model: m, ops, fonts } = K, out = {}, bg = { shape: 'line', c: '#000000', a: 1, r: 0.22, px: 0.3, py: 0.14 }, box = { karaoke: { c: '#000000', mode: 'box' } };
  await fonts.loadFonts([['raleway', ''], ['cairo', 'الله'], ['manjari', '']].map(([id, text]) => ({ id, weight: 700, text })));
  const pic = async (text, style = {}, over = {}, c = '#00ff00') => (await shots(ops.addLayer(m.newProject({ w: 640, h: 360, bg: { t: 'color', c } }), m.newText(text, 0, 4, { ...over, style: { ...structuredClone(m.TEXT0), font: 'manjari', weight: 700, size: 20, width: 1.5, shadow: undefined, ...style } })), [1], 640))[0];
  // the highlight that fills the letters draws each on its own, here in the colour that they have anyway
  for (const [text, font] of [['Today Tour', 'raleway'], ['إن شاء الله', 'cairo'], ['കൂട്ടുകാർ', 'manjari']]) {
    const x = (await pic(text, { font }, {}, '#000000')).px, y = (await pic(text, { font }, { karaoke: { c: '#ffffff', mode: 'fill' } }, '#000000')).px; let n = 0, d = 0;
    for (let i = 0; i < x.length; i += 4) { if (x[i] > 128) n++; if (Math.abs(x[i] - y[i]) > 100) d++; }
    (out.moved ??= {})[text] = +(d / n).toFixed(3);
  }
  const rows = ({ px, w }) => { const l = [999, -1], g = [999, -1]; for (let i = 0; i < px.length; i += 4) { const o = Math.min(px[i], px[i + 1], px[i + 2]) > 200 ? l : Math.max(px[i], px[i + 1], px[i + 2]) < 60 ? g : null, y = Math.floor(i / 4 / w); if (o) { o[0] = Math.min(o[0], y); o[1] = Math.max(o[1], y); } } return { letters: l, ground: g }; };
  out.behind = { line: rows(await pic('കൂട്ടുകാർ', { bg })), word: rows(await pic('കൂട്ടുകാർ', {}, { marks: [{ a: 0, b: 1, bg: '#000000' }] })), highlight: rows(await pic('കൂട്ടുകാർ', {}, box)), 'letters below each other': rows(await pic('കേരളം', { vert: true, size: 14 }, box)) };
  const high = async (over) => { const { letters: [a, b] } = rows(await pic('കരകരകര', { vert: true, size: 8 }, over, '#000000')); return b - a; };
  out.grows = [await high({}), await high({ karaoke: { c: '#ffffff', mode: 'pop' } })];
  return out;
});
check(Object.values(set.moved).every((d) => d < 0.03), 'letters that move one by one stand as in the whole word', JSON.stringify(set.moved));
check(Object.values(set.behind).every(({ letters: l, ground: g }) => g[0] < l[0] && g[1] > l[1]), 'the ground and the highlight box hold all of the letters', JSON.stringify(set.behind));
check(set.grows[1] > set.grows[0] + 1 && set.grows[1] < set.grows[0] + 14, 'a lit word whose letters stand below each other does not grow into the next one', set.grows.join(' to '));

/* ---- combined clips look and sound like their parts */
const nest = await page.evaluate(async () => {
  const { model: m, ops } = K;
  let p = ops.insertMain(m.newProject({ w: 1280, h: 720 }), [m.newMedia(A.count, 2, { id: 'a', in: 1, trans: { id: 'push', dur: 0.4 } }), m.newMedia(A.cuts, 2, { id: 'b', in: 0.5, speed: 1 }), m.newMedia(A.photo, 1, { id: 'c', fit: 'fill' })], 0);
  p = ops.addLayer(p, m.newText('കേരളം', 0.4, 2, { id: 't' }));
  p = ops.addLayer(p, { ...m.newMedia(A.shaky, 1.5, { id: 'o', tf: { x: 0.25, y: 0.2, scale: 0.4, rot: 10, opacity: 0.8 } }), start: 0.8 });
  p = ops.addAudio(p, m.newAudio(A.song, 'song', 0.2, 3, { id: 's', vol: 0.5, fadeIn: 0.3 }));
  const r = ops.combine(p, ['a', 'b', 't', 'o', 's']), times = [0.1, 1, 1.75, 2.2, 3.4, 4.2], a = await shots(p, times), b = await shots(r.p, times);
  for (const x of [p, r.p]) { K.pcm.hold('test', K.mixer.sounds(x)); await K.mixer.prepareSounds(x); }
  const x = K.mixer.mix(K.mixer.sounds(p), 0, 48000 * 4)[0], y = K.mixer.mix(K.mixer.sounds(r.p), 0, 48000 * 4)[0];
  let e = 0, n = 0; for (let i = 480; i < x.length; i++) { e += (x[i] - y[i]) ** 2; n += x[i] ** 2; }
  window.N = r.p;
  // twice as fast, trimmed and inside another combined clip
  const id = r.id, q = ops.settle(r.p, { ...r.p, main: r.p.main.map((c) => (c.id === id ? { ...c, in: 0.5, dur: 1.2, speed: 2 } : c)) }), deep = ops.combine(q, q.main.map((c) => c.id)), t2 = [0.05, 0.4, 0.8];
  const u = await shots(p, t2.map((t) => 0.5 + t * 2)), v = await shots(deep.p, t2);
  return { ok: b.every((s) => s.ok), d: a.map((s, i) => diff(s, b[i])), deep: u.map((s, i) => diff(s, v[i])), err: Math.sqrt(e / n), kinds: r.p.main.map((c) => c.asset.slice(0, 5)), layers: r.p.layers.length + r.p.audio.length };
});
check(nest.ok && nest.d.every((d) => d.mean < 1.2), 'a combined clip looks like its parts', JSON.stringify(nest.d));
check(nest.deep.every((d) => d.mean < 2.5), 'also when trimmed, sped up and combined again', JSON.stringify(nest.deep));
check(nest.err < 0.02 && nest.layers === 0, 'and sounds the same', nest.err.toFixed(4));

/* ---- masks */
const masks = await page.evaluate(async () => {
  const base = { x: 0, y: 0, w: 0.5, h: 0.8, rot: 0, feather: 0, round: 0, invert: false }, one = async (mask, extra) => (await shots(photo({ mask: { ...base, ...mask }, ...extra }), [0.5]))[0];
  const out = {}, look = (s, pts) => pts.map(([x, y]) => at(s, x, y));
  out.pen = look(await one({ type: 'pen', pts: [[-0.5, -0.5, 0], [0.5, -0.5, 0], [-0.5, 0.5, 0]] }), [[0.35, 0.25], [0.68, 0.8], [0.5, 0.45]]);
  out.penOut = look(await one({ type: 'pen', invert: true, pts: [[-0.5, -0.5, 0], [0.5, -0.5, 0], [-0.5, 0.5, 0]] }), [[0.35, 0.25], [0.68, 0.8]]);
  out.shape = look(await one({ type: 'shape', id: 'plus' }), [[0.5, 0.5], [0.5, 0.15], [0.3, 0.2], [0.27, 0.5]]);
  out.brush = look(await one({ type: 'brush', w: 1, h: 1, strokes: [{ p: [-0.4, 0, 0.4, 0], w: 0.3 }, { p: [0, -0.4, 0, 0.4], w: 0.1, rub: true }] }), [[0.2, 0.5], [0.5, 0.5], [0.8, 0.5], [0.2, 0.8]]);
  const text = await one({ type: 'text', text: 'ക', font: 'manjari', weight: 700, w: 0.4, h: 0.7 });
  let n = 0; for (let i = 0; i < text.px.length; i += 4) if (text.px[i + 1] > 100) n++;
  out.text = n / (text.px.length / 4);
  // words from right to left stand in the middle of the box like all others
  const from = await one({ type: 'text', text: 'خوش آمدید', font: 'manjari', weight: 700, w: 0.8, h: 0.5 }), lit = [...Array(from.w).keys()].filter((x) => [...Array(from.h).keys()].some((y) => from.px[(y * from.w + x) * 4 + 1] > 100));
  out.arabic = [lit[0] / from.w, 1 - lit.at(-1) / from.w].map((v) => +v.toFixed(2));
  const soft = await one({ type: 'shape', id: 'hexagon', feather: 0.5 }), hard = await one({ type: 'shape', id: 'hexagon' }), edge = (q) => { let k = 0; for (let i = 1; i < q.px.length; i += 4) if (q.px[i] > 24 && q.px[i] < 136) k++; return k; };
  out.soft = [edge(hard), edge(soft)];
  // grows with keyframes
  const kf = { mw: [{ t: 0, v: 0.2, e: 'linear' }, { t: 2, v: 1, e: 'linear' }] }, g = await shots(photo({ mask: { ...base, type: 'rect', h: 1 }, kf }), [0.05, 1, 1.95]);
  out.grow = g.map((q) => { let k = 0; for (let x = 0; x < q.w; x++) if (at(q, (x + 0.5) / q.w, 0.5)[1] > 80) k++; return +(k / q.w).toFixed(2); });
  // a border follows the outline
  const ring = await one({ type: 'shape', id: 'hexagon', w: 0.45, h: 0.8 }, { edge: { c: '#ff0000', w: 4 } });
  out.ring = look(ring, [[0.5, 0.5]]).concat([[...Array(ring.w).keys()].map((x) => at(ring, (x + 0.5) / ring.w, 0.5)).filter((p) => p[0] > 180 && p[1] < 80).length]);
  return out;
});
check(near(masks.pen[0], GREEN) && near(masks.pen[1], BLACK) && near(masks.pen[2], GREEN), 'pen outline cuts', JSON.stringify(masks.pen));
check(near(masks.penOut[0], BLACK) && near(masks.penOut[1], GREEN), 'and turned inside out');
check(near(masks.shape[0], GREEN) && near(masks.shape[1], GREEN) && near(masks.shape[2], BLACK) && near(masks.shape[3], GREEN), 'plus shape', JSON.stringify(masks.shape));
check(near(masks.brush[0], GREEN) && near(masks.brush[1], BLACK) && near(masks.brush[2], GREEN) && near(masks.brush[3], BLACK), 'brush paints and rubs out', JSON.stringify(masks.brush));
check(masks.text > 0.03 && masks.text < 0.3, 'text as a mask', `${(masks.text * 100).toFixed(1)}% of the picture`);
check(masks.arabic[0] > 0.05 && Math.abs(masks.arabic[0] - masks.arabic[1]) < 0.05, 'also in a language that runs from right to left', `room ${masks.arabic}`);
check(masks.soft[1] > masks.soft[0] * 5, 'soft edge', masks.soft.join(' -> '));
check(Math.abs(masks.grow[0] - 0.22) < 0.03 && Math.abs(masks.grow[1] - 0.6) < 0.03 && Math.abs(masks.grow[2] - 0.98) < 0.03, 'mask keyframes', masks.grow.join(' '));
check(near(masks.ring[0], GREEN) && masks.ring[1] >= 8 && masks.ring[1] <= 26, 'border follows a drawn outline', JSON.stringify(masks.ring));

/* ---- effects in one place, the crop frame, pictures that move */
const spots = await page.evaluate(async () => {
  const { model: m, ops, assets, file } = K, out = {}, box = (o) => ({ type: 'rect', x: 0.2, y: 0, w: 0.3, h: 0.5, rot: 0, feather: 0, round: 0, invert: false, ...o });
  const over = (l) => ops.addLayer(photo(), l), cover = (o) => m.newFx('cover', 0, 2, { fx: { id: 'cover', amt: 1, speed: 1, color: '#ff0000' }, ...o }), look = (s) => [[0.7, 0.5], [0.3, 0.5], [0.7, 0.9]].map(([x, y]) => at(s, x, y));
  out.fx = look((await shots(over(cover({ mask: box() })), [0.5]))[0]);
  out.around = look((await shots(over(cover({ mask: box({ invert: true }) })), [0.5]))[0]);
  out.grey = look((await shots(over(m.newAdjust(0, 2, { adj: { sat: -100 }, mask: box({ type: 'circle' }) })), [0.5]))[0]);
  out.moves = (await shots(over(cover({ mask: box({ x: -0.3 }), kf: { mx: [{ t: 0, v: -0.3, e: 'linear' }, { t: 2, v: 0.3, e: 'linear' }] } })), [0.05, 1.95])).map((s) => [0.2, 0.8].map((x) => at(s, x, 0.5)[0] > 200));
  // the same part of a leaning picture, cut out by the crop and looked up in the whole
  const c = { x: 0.2, y: 0.3, w: 0.5, h: 0.5 }, bent = { turn: 0, tilt: 9, ky: -40, kx: 15 }, pic = (crop, o) => { const p = m.newProject({ w: 640, h: 360 }); return ops.insertMain(p, [m.newMedia(A.count, 2, { in: 1, crop, ...o })], 0); };
  for (const o of [{}, { tf: { ...m.TF0, flipX: true } }]) {
    const all = (await shots(pic({ x: 0, y: 0, w: 1, h: 1, ...bent }, o), [0.5], 640))[0], cut = (await shots(pic({ ...c, ...bent }, o), [0.5], 640))[0];
    let d = 0, n = 0;
    for (let y = 0.05; y < 1; y += 0.1) for (let x = 0.05; x < 1; x += 0.1) { const a = at(cut, x, y), b = at(all, (o.tf ? 1 - c.x - c.w : c.x) + x * c.w, c.y + y * c.h); d += Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]); n += 3; }
    (out.crop ??= []).push(+(d / n).toFixed(1));
  }
  // red for 0.2 s, then blue for 0.3 s, with a see-through left half
  const g = document.createElement('canvas'); g.width = 40; g.height = 20;
  const px = (r, gr, b) => { const d = new Uint8Array(3200); for (let i = 0; i < 800; i++) d.set([r, gr, b, 255], i * 4); return d; };
  const w = new K.GifWriter(40, 20); w.add(px(250, 0, 0), 20); w.add(px(0, 0, 250), 30);
  const a = await assets.importFile(file(await K.b64(w.finish()), 'two.gif', 'image/gif'));
  out.loop = a.loop;
  let p = ops.insertMain(m.newProject({ w: 640, h: 320 }), [m.newMedia(a.id, 3, { id: 'g', fit: 'fill' })], 0);
  const see = async (q, l) => (await shots(q, l)).map((s) => { const v = at(s, 0.5, 0.5); return v[0] > 150 ? 'r' : v[2] > 150 ? 'b' : '?'; }).join('');
  out.gif = await see(p, [0.1, 0.3, 0.6, 0.8, 2.55]);
  out.fast = await see(ops.setSpeed(p, 'g', 2), [0.05, 0.15, 0.3, 0.4]);
  const cutAt = ops.split(p, 'g', 0.3); out.split = await see(cutAt.p, [0.31, 0.45, 0.55, 0.75]);
  return out;
});
const RED = [255, 0, 0], PLAIN = (c) => Math.max(...c.slice(0, 3)) - Math.min(...c.slice(0, 3)) < 10;
check(near(spots.fx[0], RED) && near(spots.fx[1], GREEN) && near(spots.fx[2], GREEN), 'an effect only in one place', JSON.stringify(spots.fx));
check(near(spots.around[0], GREEN) && near(spots.around[1], RED) && near(spots.around[2], RED), 'or everywhere else');
check(PLAIN(spots.grey[0]) && near(spots.grey[1], GREEN), 'colours only in one place', JSON.stringify(spots.grey));
check(JSON.stringify(spots.moves) === '[[true,false],[false,true]]', 'and the place can move', JSON.stringify(spots.moves));
check(spots.crop.every((d) => d < 14), 'the crop frame shows what comes out, also when leaning and mirrored', spots.crop.join(' '));
check(Math.abs(spots.loop - 0.5) < 1e-6 && spots.gif === 'rbrbr' && spots.fast === 'rbrb' && spots.split === 'bbrb', 'GIF pictures come at their time, faster, and go on after a cut', JSON.stringify([spots.loop, spots.gif, spots.fast, spots.split]));

/* ---- pictures that are see-through in places, colours taken out, combined clips cut to another shape, light from above */
const holes = await page.evaluate(async () => {
  const { model: m, ops, assets, file } = K, out = {};
  const paint = async (w, h, f) => { const c = new OffscreenCanvas(w, h); f(c.getContext('2d')); return (await assets.importFile(file(await K.b64(await c.convertToBlob()), `${w}x${h}.png`, 'image/png'))).id; };
  const disc = (c, r, w = 400, h = 400) => paint(w, h, (x) => { x.fillStyle = c; x.beginPath(); x.arc(w / 2, h / 2, r, 0, 7); x.fill(); });
  const film = (asset, over, w = 400, h = 400, c = '#808080') => ops.insertMain(m.newProject({ w, h, bg: { t: 'color', c } }), [m.newMedia(asset, 8, { id: 'a', ...over })], 0), see = async (p, t = 0.5) => (await shots(p, [t], Math.max(p.w, p.h)))[0];
  // a grey disc on the same grey: what brings out its details must not draw a line around it
  const grey = await disc('#808080', 100);
  out.rim = []; for (const adj of [{ sharp: 70 }, { clar: 70 }, { dehaze: 70 }]) { const s = await see(film(grey, { adj })), a = at(s, 0.5, 0.5)[0]; let d = 0; for (let i = 0; i < s.px.length; i += 4) d = Math.max(d, Math.min(a, 128) - s.px[i], s.px[i] - Math.max(a, 128)); out.rim.push(d); }
  const s = await see(film(await disc('#c53030', 100), { edge: { c: '#ffffff', w: 0, shadow: 100 }, tf: { ...m.TF0, scale: 0.8 } }, 400, 400, '#dddddd'));
  out.shadow = [at(s, 0.13, 0.13), at(s, 0.5, 0.705)]; // a corner where the picture is empty, and right below the disc
  const TONES = ['#ffffff', '#2a211c', '#808080', '#c53030', '#00b140'], strip = await paint(250, 50, (x) => TONES.forEach((c, i) => { x.fillStyle = c; x.fillRect(i * 50, 0, 50, 50); }));
  for (const c of ['#ffffff', '#000000', '#00b140']) { const k = await see(film(strip, { fit: 'fill', chroma: { color: c, sim: 0.32, smooth: 0.12, spill: 0.5 } }, 250, 50, '#0000ff')); (out.keys ??= []).push(TONES.map((_, i) => at(k, (i + 0.5) / 5, 0.5).slice(0, 3))); }
  // a face with some of the green ground's light on it: sharpness finds nothing to do on an even place
  const face = await paint(400, 400, (x) => { x.fillStyle = '#00b140'; x.fillRect(0, 0, 400, 400); x.fillStyle = '#a8a878'; x.fillRect(100, 100, 200, 200); }), even = async (adj) => at(await see(film(face, { adj, chroma: { color: '#00b140', sim: 0.32, smooth: 0.12, spill: 1 } })), 0.5, 0.5).slice(0, 3);
  out.even = [await even(undefined), await even({ sharp: 100 })];
  // grain on an even grey: sharpness does not bring back what was calmed, and the picture stays where it is
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5, sand = await paint(400, 400, (x) => { const d = x.createImageData(400, 400); for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = 128 + rnd() * 36; d.data[i + 3] = 255; } x.putImageData(d, 0, 0); });
  const grain = async (adj) => { const k = await see(film(sand, { adj })); let a = 0, b = 0, n = 0; for (let i = 0; i < k.px.length; i += 4) { a += k.px[i]; b += k.px[i] ** 2; n++; } return +Math.sqrt(b / n - (a / n) ** 2).toFixed(2); };
  out.grain = [await grain({ nr: 80 }), await grain({ nr: 80, sharp: 60 }), await grain({ sharp: 60 })];
  // hair before a green cloth in a file smaller than the film: at the export every point of the film gets an edge of its own, also with noise reduction and sharpness together
  const hair = await paint(480, 270, (x) => { x.fillStyle = '#18a848'; x.fillRect(0, 0, 480, 270); x.strokeStyle = '#403038'; x.lineWidth = 1.4; for (let k = 0; k < 60; k++) { x.beginPath(); x.moveTo(40 + k * 7, 270); x.lineTo(20 + k * 7.6, 0); x.stroke(); } });
  const fine = async (adj, over = {}) => { const p = film(hair, { fit: 'fill', adj, ...over }, 1280, 720, '#ffffff'), k = (await shots(p, [0.5], 1280, { fine: true }))[0]; let d = 0, n = 0; for (let y = 100; y < 620; y += 20) for (let x = 200; x < 1080; x++, n++) d += Math.abs(k.px[(y * k.w + x) * 4 + 1] - k.px[(y * k.w + x + 1) * 4 + 1]); return +(d / n).toFixed(2); };
  const green = { chroma: { color: '#18a848', sim: 0.32, smooth: 0.12, spill: 0.5 } }; out.fine = []; for (const o of [{}, green]) for (const adj of [{ nr: 20 }, { nr: 20, sharp: 20 }]) out.fine.push(await fine(adj, o));
  const four = await paint(400, 400, (x) => ['#c53030', '#00b140', '#2a211c', '#e0c060'].forEach((c, i) => { x.fillStyle = c; x.fillRect((i % 2) * 200, i > 1 ? 200 : 0, 200, 200); })), over = { crop: { x: 0.1, y: 0, w: 0.8, h: 0.8, turn: 1 } };
  out.stays = diff(await see(film(four, { ...over, adj: { nr: 10, sharp: 10 } })), await see(film(four, over))); out.turns = diff(await see(film(four, over)), await see(film(four, { crop: { ...over.crop, turn: 3 } }))).mean;
  const sub = film(await disc('#ffffff', 90, 640, 360), {}, 640, 360, '#204030');
  out.round = []; for (const crop of [{ x: 0.21875, y: 0, w: 0.5625, h: 1, turn: 0 }, { x: 0, y: 0.2, w: 1, h: 0.6, turn: 1 }]) { const k = await see(ops.insertMain(m.newProject({ w: 640, h: 360 }), [m.newMedia(m.compId(sub, false), 4, { id: 'c', sub, crop })], 0)); let l = 9e3, r = 0, t = 9e3, b = 0; for (let y = 0; y < k.h; y++) for (let x = 0; x < k.w; x++) if (k.px[(y * k.w + x) * 4] > 160) { l = Math.min(l, x); r = Math.max(r, x + 1); t = Math.min(t, y); b = Math.max(b, y + 1); } out.round.push([r - l, b - t]); }
  const lamp = film(await paint(640, 360, (x) => { x.fillStyle = '#808080'; x.fillRect(0, 0, 640, 360); }), { fit: 'fill', fx: [{ id: 'spotlight', amt: 1, speed: 1 }] }, 640, 360);
  out.dark = []; for (const t of [2, 5.5]) { const k = await see(lamp, t); out.dark.push([[0.004, 0.01], [0.996, 0.01], [0.004, 0.99], [0.996, 0.99]].map(([x, y]) => at(k, x, y)[0])); }
  return out;
});
check(holes.fine[1] > holes.fine[0] * 1.2 && holes.fine[3] > holes.fine[2] * 0.97, 'a small file is made larger as finely with noise reduction and sharpness together, and so is the edge of its key colour', holes.fine.join(' '));
const INK = [[255, 255, 255], [42, 33, 28], [128, 128, 128], [197, 48, 48], [0, 177, 64]], keyed = (k, gone) => k.every((v, i) => near(v, gone.includes(i) ? [0, 0, 255] : INK[i], 6));
check(holes.rim.every((d) => d <= 3), 'sharpness and clarity draw no line around a see-through picture', holes.rim.join(' '));
check(near(holes.shadow[0], [221, 221, 221], 6) && holes.shadow[1][0] < 150, 'and its shadow has its shape', JSON.stringify(holes.shadow));
check(keyed(holes.keys[0], [0]) && keyed(holes.keys[1], [1]) && keyed(holes.keys[2], [4]), 'white, black and green can be taken out, and only they', JSON.stringify(holes.keys));
check(near(holes.even[0], holes.even[1], 1), 'sharpness gives no other tint to what stands before a ground that is taken out', JSON.stringify(holes.even));
check(holes.grain[1] < holes.grain[0] * 2.1 && holes.grain[1] < holes.grain[2] * 0.3 && holes.stays.mean < 0.5 && holes.turns > 20, 'sharpness does not bring the noise back that was taken out', `${holes.grain.join(' ')}, ${JSON.stringify(holes.stays)} against ${holes.turns}`);
check(holes.round.every(([w, h]) => Math.abs(w / h - 1) < 0.03), 'a combined clip that is cropped and turned keeps its shape', JSON.stringify(holes.round));
check(holes.dark.every((l) => Math.max(...l) - Math.min(...l) < 8), 'the light of the spotlight does not shine behind the lamp', JSON.stringify(holes.dark));

/* ---- strength, straighten, background, motion blur, drawing */
const looks = await page.evaluate(async () => {
  const { model: m, ops } = K, out = {};
  const g = async (over, times = [0.5]) => (await shots(photo(over), times)).map((s) => at(s, 0.5, 0.5));
  out.str = await g({ adj: { sat: -100 }, str: 0.5 }); out.full = await g({ adj: { sat: -100 } }); out.none = await g({ adj: { sat: -100 }, str: 0 });
  out.keyed = await g({ adj: { sat: -100 }, kf: { str: [{ t: 0, v: 0, e: 'linear' }, { t: 2, v: 1, e: 'linear' }] } }, [0, 1, 1.97]);
  const tilt = (await shots(photo({ crop: { x: 0, y: 0, w: 1, h: 1, turn: 0, tilt: 14 } }), [0.5]))[0];
  out.corners = [[0.003, 0.003], [0.997, 0.003], [0.003, 0.997], [0.997, 0.997]].map(([x, y]) => at(tilt, x, y)[1]);
  let p = m.newProject({ w: 640, h: 360, bg: { t: 'color', c: '#000000' } });
  p = ops.insertMain(p, [m.newMedia(A.photo, 1, { fit: 'fit', tf: { ...m.TF0, scale: 0.5 }, bg: { t: 'color', c: '#ff0000' } }), m.newMedia(A.photo, 1, { tf: { ...m.TF0, scale: 0.5 } })], 0);
  const b = await shots(p, [0.5, 1.5]); out.bg = b.map((s) => at(s, 0.05, 0.05));
  const move = { x: [{ t: 0, v: -0.6, e: 'linear' }, { t: 0.5, v: 0.6, e: 'linear' }] }, still = photo({ fit: 'fit', tf: { ...m.TF0, scale: 0.4 }, kf: move }), blur = photo({ fit: 'fit', tf: { ...m.TF0, scale: 0.4 }, kf: move, mblur: 100 });
  const part = (s) => { let k = 0; for (let x = 0; x < s.w; x++) { const v = at(s, (x + 0.5) / s.w, 0.5)[1]; if (v > 12 && v < 148) k++; } return k; };
  out.blur = [part((await shots(still, [0.25]))[0]), part((await shots(blur, [0.25]))[0])];
  const art = { w: 60, h: 40, strokes: [{ p: [-25, 0, 25, 0], w: 6, c: '#ffcc00', pen: 'pen' }] }, d = (write) => { let q = m.newProject({ w: 640, h: 360, bg: { t: 'color', c: '#000000' } }); q = ops.insertMain(q, [m.newMedia('color:#202020', 2)], 0); return ops.addLayer(q, m.newSticker('', 0, 2, { art: { ...art, ...(write ? { write: 1 } : {}) } })); };
  const row = (s) => { let k = 0; for (let x = 0; x < s.w; x++) { const v = at(s, (x + 0.5) / s.w, 0.5); if (v[0] > 200 && v[1] > 150 && v[2] < 90) k++; } return +(k / s.w).toFixed(3); };
  out.art = [row((await shots(d(false), [0.5]))[0]), ...(await shots(d(true), [0.25, 0.5, 1.5])).map(row)];
  return out;
});
const grey = (c) => Math.max(...c.slice(0, 3)) - Math.min(...c.slice(0, 3));
check(grey(looks.full[0]) < 6 && near(looks.none[0], GREEN, 6) && Math.abs(grey(looks.str[0]) - grey(looks.none[0]) / 2) < 16, 'strength of the look', JSON.stringify([looks.none[0], looks.str[0], looks.full[0]]));
check(grey(looks.keyed[0]) > 100 && grey(looks.keyed[2]) < 12 && grey(looks.keyed[1]) > 40 && grey(looks.keyed[1]) < 90, 'strength keyframes', looks.keyed.map(grey).join(' '));
check(looks.corners.every((v) => v > 140), 'straightening leaves no empty corners', looks.corners.join(' '));
check(near(looks.bg[0], [255, 0, 0], 4) && near(looks.bg[1], BLACK, 4), 'background of one clip', JSON.stringify(looks.bg));
check(looks.blur[1] > looks.blur[0] + 12, 'motion blur', looks.blur.join(' -> '));

/* ---- transitions people make themselves: whatever is chosen, they start on the old picture and end on the new one */
const joins = await page.evaluate(async () => {
  const { model: m, ops } = K, T = await import('/src/data/transitions.ts'), bad = [], flat = [];
  let n = 12345; const rnd = () => { n = (n + 0x6d2b79f5) | 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const two = (own) => ops.insertMain(m.newProject({ w: 360, h: 640 }), [m.newMedia('scene:tea-hills', 2, { fit: 'fill', ...(own ? { trans: { id: 'own', dur: 1, own } } : {}) }), m.newMedia('scene:city-night', 2, { fit: 'fill' })], 0);
  const plain = await shots(two(null), [1, 3], 128), all = [...T.HOWS.map((how) => ({ ...T.OWN0, how })), ...Array.from({ length: 30 }, () => T.ownRandom(rnd))];
  for (const own of all) {
    const [a, mid, b] = await shots(two(own), [1.00001, 1.5, 1.99999], 128), ends = [diff(a, plain[0]), diff(b, plain[1])];
    if (ends.some((d) => d.mean > 1.2)) bad.push([own.how, ends.map((d) => d.mean), JSON.stringify(own)]);
    if (diff(mid, plain[0]).mean < 3) flat.push(own.how);
  }
  return { n: all.length, bad, flat, apart: diff(plain[0], plain[1]).mean };
});
check(joins.apart > 20 && !joins.bad.length && !joins.flat.length, 'own transitions go from one picture to the other', `${joins.n} tried, ${JSON.stringify(joins.bad.length ? joins.bad.slice(0, 3) : joins.flat)}`);
check(Math.abs(looks.art[0] - 0.315) < 0.03 && looks.art[1] < looks.art[2] && looks.art[2] < looks.art[3] && Math.abs(looks.art[3] - looks.art[0]) < 0.01, 'drawing, and drawing itself', looks.art.join(' '));

/* ---- steady picture, light, slow motion */
const steady = await page.evaluate(async () => {
  const { model: m, watch, follow } = K, one = (asset, dur, over) => K.ops.insertMain(m.newProject({ w: 640, h: 360 }), [m.newMedia(asset, dur, { id: 'v', ...over })], 0), out = {};
  const t0 = performance.now();
  const jerk = async (over) => { const p = one(A.shaky, 2.9, over), r = await follow.followOn(p, new Set(), { x: 0.05, y: 0.05, w: 0.3, h: 0.4 }, 0.1, 2.4, job); return r; };
  // the second derivative of a fixed point's path tells how much the picture shakes
  const shake = (r) => { let s = 0; for (let i = 1; i < r.steps.length - 1; i++) s += Math.hypot(r.steps[i + 1].x - 2 * r.steps[i].x + r.steps[i - 1].x, r.steps[i + 1].y - 2 * r.steps[i].y + r.steps[i - 1].y); return +(1000 * s / r.steps.length).toFixed(3); };
  await watch.watchClip(one(A.shaky, 2.9, { steady: 2 }).main[0], job); out.ms = Math.round(performance.now() - t0);
  out.before = shake(await jerk({})); out.after = shake(await jerk({ steady: 2 }));
  out.zoom = watch.readings(one(A.shaky, 2.9, { steady: 2 }).main[0], 1).stab[3];
  const s = (await shots(one(A.shaky, 2.9, { steady: 2 }), [0.3, 1, 2])); out.edges = s.map((q) => [at(q, 0.002, 0.5), at(q, 0.998, 0.5), at(q, 0.5, 0.004), at(q, 0.5, 0.996)].map((v) => Math.max(...v.slice(0, 3))));
  const light = async (over) => { const q = await shots(one(A.flicker, 2.9, over), Array.from({ length: 24 }, (_, i) => 0.5 + i / 30), 80); const v = q.map((x) => { let a = 0; for (let i = 0; i < x.px.length; i += 4) a += x.px[i + 1]; return a / (x.px.length / 4); }); return +(Math.max(...v) - Math.min(...v)).toFixed(1); };
  await watch.watchClip(one(A.flicker, 2.9, { flicker: true }).main[0], job);
  out.light = [await light({}), await light({ flicker: true })];
  const adj = { sharp: 100, clar: 100 }; out.sharp = [await light({ adj }), await light({ adj, flicker: true })];
  // light evened out in front of a blurred background: both have to become brighter, whatever else is done to the picture
  const wall = new OffscreenCanvas(64, 64), x = wall.getContext('2d'); x.fillStyle = '#646464'; x.fillRect(0, 0, 64, 64); const half = new Uint8Array(64 * 64).map((_, i) => (i % 64 < 32 ? 255 : 0));
  K.player.comp.resize(320, 320); out.lit = [undefined, { nr: 60 }, { sharp: 40 }, { nr: 60, sharp: 40 }].map((adj) => { const s = K.player.comp.pixels(K.ops.insertMain(m.newProject({ w: 320, h: 320 }), [m.newMedia('own', 2, { id: 'a', adj, cut: { what: 'auto', back: { how: 'blur', amt: 0.5 } } })], 0), 0.5, () => ({ key: 'wall', w: 64, h: 64, src: wall, ver: 1, gain: 1.4, cut: { w: 64, h: 64, v: half, ver: 'half' } }), {}, 160); return [0.1, 0.45, 0.55, 0.9].map((v) => at(s, v, 0.5)[0]); });
  // a quarter of the speed: frames between two pictures are mixes of them
  const slow = async (smooth) => { const q = await shots(one(A.count, 2, { in: 1, speed: 0.25, ...(smooth ? { smooth } : {}) }), Array.from({ length: 16 }, (_, i) => i / 30), 320); let same = 0; for (let i = 1; i < q.length; i++) if (diff(q[i], q[i - 1]).mean < 0.02) same++; return same; };
  out.repeats = [await slow(false), await slow(true)];
  // forty times as fast: every picture comes from its own place in the file
  const fast = await shots(one(A.count, 0.15, { speed: 40 }), [0, 1, 2, 3].map((i) => i / 30), 320), plain = []; for (const i of [0, 1, 2, 3]) plain.push((await shots(one(A.count, 6), [i * 40 / 30], 320))[0]);
  out.fast = fast.map((q, i) => diff(q, plain[i]).mean); out.apart = diff(plain[1], plain[2]).mean;
  return out;
});
check(steady.after < steady.before * 0.3, 'stabiliser', `shake ${steady.before} -> ${steady.after}, zoom ${steady.zoom.toFixed(3)}, measured in ${steady.ms} ms`);
check(steady.light[1] < steady.light[0] * 0.25, 'flicker is evened out', steady.light.join(' -> '));
check(steady.sharp[1] < steady.sharp[0] * 0.25, 'also in a picture that is made sharper', steady.sharp.join(' -> '));
check(steady.lit.flat().every((v) => Math.abs(v - 140) <= 2), 'and in a blurred background as much as in who stands before it', JSON.stringify(steady.lit));
check(steady.repeats[0] >= 10 && steady.repeats[1] <= 1, 'slow motion fades between frames', `${steady.repeats[0]} repeated pictures -> ${steady.repeats[1]}`);

check(steady.fast.every((d) => d < 0.6) && steady.apart > 2, 'forty times the speed', `${steady.fast.join(' ')}, different moments ${steady.apart}`);

/* ---- following, scene cuts */
const seen = await page.evaluate(async () => {
  const { model: m, watch, follow } = K, one = (asset, dur, over) => K.ops.insertMain(m.newProject({ w: 640, h: 360 }), [m.newMedia(asset, dur, { id: 'v', ...over })], 0);
  const t0 = performance.now(), r = await follow.followOn(one(A.thing, 2.9), new Set(), { x: 145 / 640 - 0.5, y: 195 / 360 - 0.5, w: 90 / 640, h: 90 / 360 }, 0, 2.8, job), ms = performance.now() - t0;
  const far = r.steps.map((q) => Math.hypot((q.x + 0.5) * 640 - (145 + 100 * q.t), (q.y + 0.5) * 360 - (195 + 60 * Math.sin(2 * q.t))));
  const cuts = await watch.scenesIn(one(A.cuts, 3.3).main[0], 0.5, job);
  return { lost: r.lost, n: r.steps.length, far: Math.max(...far), k: r.steps.at(-1).k, cuts, ms };
});
check(!seen.lost && seen.far < 4 && Math.abs(seen.k - 1) < 0.08, 'follows a thing across the picture', `at most ${seen.far.toFixed(2)} px off, size ${seen.k.toFixed(3)}, ${seen.n} frames in ${Math.round(seen.ms)} ms`);
check(seen.cuts.length === 2 && Math.abs(seen.cuts[0] - 1) < 0.02 && Math.abs(seen.cuts[1] - 2.4) < 0.02, 'finds the shots', seen.cuts.map((x) => x.toFixed(3)).join(' '));

/* ---- sound tools */
const sound = await page.evaluate(async () => {
  const { model: m, ops, mixer, pcm } = K, SR = 48000;
  const run = async (over) => { const p = ops.addAudio(ops.insertMain(m.newProject(), [m.newMedia('color:#000000', 4)], 0), m.newAudio(A.song, 's', 0, 4, { vol: 1, ...over })); K.pcm.hold('test', mixer.sounds(p)); await mixer.prepareSounds(p); return mixer.mix(mixer.sounds(p), SR, SR)[0]; };
  const tone = (x, f) => { let a = 0, b = 0; for (let i = 0; i < x.length; i++) { a += x[i] * Math.cos((2 * Math.PI * f * i) / SR); b += x[i] * Math.sin((2 * Math.PI * f * i) / SR); } return +((2 * Math.hypot(a, b)) / x.length).toFixed(4); };
  const plain = await run({}), up = await run({ pitch: 7 }), eq = await run({ eq: [0, 12, 0, 0, 0] }), cut = await run({ eq: [0, -12, 0, 0, 0] }), rms = (x) => { let s = 0; for (const v of x) s += v * v; return Math.sqrt(s / x.length); };
  const even = await run({ even: true }), low = await run({ off: true });
  // applause is no voice: the way for voices takes it away, the other one leaves it
  const claps = async (over) => { const p = ops.addAudio(ops.insertMain(m.newProject(), [m.newMedia('color:#000000', 4)], 0), m.newAudio('sfx:e-applause-audience', 'w', 0, 4, over)); K.pcm.hold('test', mixer.sounds(p)); await mixer.prepareSounds(p); return rms(mixer.mix(mixer.sounds(p), SR, SR * 2)[0]); };
  const clapped = [await claps({}), await claps({ denoise: 100, clean: 'voice' }), await claps({ denoise: 50, clean: 'voice' }), await claps({ denoise: 100 })];
  return { plain: tone(plain, 220), up: [tone(up, 220), tone(up, 220 * 2 ** (7 / 12))], eq: tone(eq, 220) / tone(plain, 220), cut: tone(cut, 220) / tone(plain, 220), even: rms(even), was: rms(plain), off: rms(low), clapped };
});
check(sound.up[1] > sound.plain * 0.8 && sound.up[0] < sound.plain * 0.1, 'pitch', JSON.stringify(sound.up));
check(Math.abs(20 * Math.log10(sound.eq) - 12) < 1.5 && Math.abs(20 * Math.log10(sound.cut) + 12) < 1.5, 'equaliser', `${(20 * Math.log10(sound.eq)).toFixed(1)} dB, ${(20 * Math.log10(sound.cut)).toFixed(1)} dB`);
check(Math.abs(sound.even - 0.13) < 0.01 && sound.off === 0, 'even loudness, and hidden items are silent', `${sound.was.toFixed(3)} -> ${sound.even.toFixed(3)}`);
{ const [was, voice, half, other] = sound.clapped; check(was > 0.005 && voice < was * 0.1 && Math.abs(half / was - 0.5) < 0.1 && other > was * 0.8, 'cleaning for voices takes applause away, the way for other sounds leaves it', sound.clapped.map((x) => x.toFixed(4)).join(' ')); }

/* ---- recorded sounds: a sample from every part of the library must be the recording itself, whole, from its first moment, at the loudness the list says */
const packs = (await page.evaluate(() => K.pcm.soundLibrary().then((l) => l.sfx.filter((s) => s.at)))).filter((_, i) => i % 83 === 7), heard = [];
for (const s of packs) {
  writeFileSync(c.at('one.mp3'), readFileSync(`${root}/public/sounds/${s.at.file}.mp3`).subarray(s.at.from, s.at.from + s.at.bytes));
  const [own, chans] = await page.evaluate(async (id) => { const p = await K.pcm.ensurePcm('sfx:' + id); return [[...p.ch[0]].map((v, i) => (v + p.ch.at(-1)[i]) / 65536), p.ch.length]; }, s.id);
  const want = pcm(c.at('one.mp3')), g = 10 ** (s.at.gain / 20) * (chans > 1 ? Math.SQRT1_2 : 1); // ffmpeg adds two sides up to 1.41 times their middle
  let off = 0, all = 0;
  for (let i = 0; i < own.length; i++) { const w = Math.max(-1, Math.min(1, want[i] * g)); off += (own[i] - w) ** 2; all += w * w; }
  heard.push([s.id, +(off / all).toFixed(4), own.length - want.length]);
}
check(heard.length === 15 && heard.every(([, off, n]) => off < 0.02 && Math.abs(n) <= 24), 'recorded sounds are whole and begin at once', JSON.stringify(heard.sort((a, b) => b[1] - a[1]).slice(0, 3)));
// inside an iPhone app a sound file only comes when a piece of it is asked for
const piece = await page.evaluate(async () => {
  const get = window.fetch, s = (await K.pcm.soundLibrary()).sfx.filter((x) => x.at)[1];
  window.fetch = (what, how) => (/\/sounds\//.test(what) && !how?.headers?.range ? Promise.reject(new TypeError('Load failed')) : get(what, how));
  const p = await K.pcm.ensurePcm('sfx:' + s.id).catch((e) => e.message); window.fetch = get;
  return [s.dur, p.len ? p.len / p.sr : p];
});
check(Math.abs(piece[0] - piece[1]) < 0.01, 'they also come where only pieces of files can be had, as inside an iPhone app', piece.join(' '));

/* ---- a film with more light than a screen shows, from the front camera of a phone: whatever its pictures are used for, they show the same */
/** The colours of its black edge and of its four bars, from the left to the right, in each way in which the app reads a film. */
const ways = async ([b, lying]) => {
  const { assets, model: m, player, ExportFrames } = K, { remake } = await import('/src/engine/media/remake.ts'), tools = await import('/src/engine/media/tools.ts'), light = await import('/src/engine/media/light.ts');
  const { db } = await import('/src/lib/db.ts'), wait = (ms) => new Promise((r) => setTimeout(r, ms)), stop = new AbortController().signal, out = {};
  const bars = ({ px, w, h }) => [[0.5, 0.1], ...[0, 1, 2, 3].map((i) => [(i + 0.5) / 4, 0.6])].map((at) => { const [x, y] = w > h ? at : [at[1], at[0]], i = (Math.floor(y * h) * w + Math.floor(x * w)) * 4; return [...px.slice(i, i + 3)]; });
  const picture = async (src) => { const im = new Image(); im.src = src; await im.decode(); const x = Object.assign(document.createElement('canvas'), { width: im.width, height: im.height }).getContext('2d'); x.drawImage(im, 0, 0); return bars({ px: x.getImageData(0, 0, im.width, im.height).data, w: im.width, h: im.height }); };
  const project = (id, over) => m.newProject({ w: 640, h: 360, fps: 30, main: [m.newMedia(id, 1, over)] });
  const shown = async (id) => { const p = project(id); player.setBox(640, 360); player.setProject(p); player.seek(0.4); let r; for (let i = 0; i < 40; i++) { await wait(50); r = bars(player.comp.pixels(p, 0.4, player.frames.provider, {}, 320)); if (i > 5 && r[3][0] > 60) break; } return r; };
  // several brought in at once are read at the same moment, and none may get a picture of another one
  const [a, flat, twin] = await Promise.all([b, lying, b].map((x, i) => assets.importFile(K.file(x, `bright${i}.mp4`, 'video/mp4'))));
  out.cover = await picture(a.thumb); out['one that lies on its side'] = await picture(flat.thumb); out.twin = await picture(twin.thumb);
  out.preview = await shown(a.id);
  const strip = async () => { const s = assets.stripOf(a.id); for (let i = 0; i < 100 && [...s.frames].some((f) => !f); i++) await wait(50); const f = s.frames[1]; return bars({ px: f.getContext('2d').getImageData(0, 0, f.width, f.height).data, w: f.width, h: f.height }); };
  out.timeline = await strip();
  const p = project(a.id), e = new ExportFrames(p, 30, 0.4, 0.8);
  await e.stills(); await e.prepare(0.4); out.film = bars(player.comp.pixels(p, 0.4, e.provider, {}, 320)); const how = e.how; e.close();
  // slowed down so much that a picture fades into the next one
  const calm = project(a.id, { speed: 0.25, smooth: true }), pairs = new ExportFrames(calm, 30, 0.45, 0.8); await pairs.stills(); await pairs.prepare(0.45); out['smooth slow motion'] = bars(player.comp.pixels(calm, 0.45, pairs.provider, {}, 320)); how.add([...pairs.how].join()); pairs.close();
  const small = await remake(await assets.blobOf(a.id), { w: 640, h: 360, fps: 30, bitrate: 4e6, every: 0.3, asIs: true }, () => {}, stop);
  out['small copy'] = await shown((await assets.importFile(new File([small], 'small.mp4', { type: small.type }))).id);
  out.reversed = await shown((await tools.reverseClip(a.id, 0, 1, () => {}, stop)).id);
  out.still = await picture(URL.createObjectURL(await assets.blobOf((await tools.grabStill(a.id, 0.4)).id)));
  // a phone that cannot decode the file has its player show one picture after the other
  const can = VideoDecoder.isConfigSupported; VideoDecoder.isConfigSupported = async (config) => ({ supported: false, config });
  assets.keepStrips(new Set()); await db.del('kv', 'strip:' + a.id); out['timeline, by the player'] = await strip(); out['cover, by the player'] = await picture((await assets.importFile(K.file(b, 'bright3.mp4', 'video/mp4'))).thumb);
  out['still, by the player'] = await picture(URL.createObjectURL(await assets.blobOf((await tools.grabStill(a.id, 0.5)).id)));
  const sought = new ExportFrames(p, 30, 0.4, 0.8); await sought.stills(); await sought.prepare(0.5); out['film, by the player'] = bars(player.comp.pixels(p, 0.5, sought.provider, {}, 320)); const slow = String([...sought.how]); sought.close();
  VideoDecoder.isConfigSupported = can;
  // brought in before the app knew of such films: a small copy that was made then is darker than the clip, and must not be played any more
  const { hdr, ...older } = assets.assetOf(a.id), id = 'older'; void hdr;
  await db.put('blobs', id, await assets.blobOf(a.id)); await db.put('blobs', 'light:' + id, small); await db.put('kv', 'strip:' + id, { n: 0, w: 0, sheets: [] }); await db.put('assets', id, { ...older, id, film: 1 }); assets.assets.value = new Map(assets.assets.value).set(id, { ...older, id });
  await light.useLight(true);
  const from = await light.playUrl(id), kept = await db.get('assets', id);
  return { out, size: [a.w, a.h], how: String([...how]), slow, hdr: a.hdr, older: [from.light, kept.hdr, kept.film, !!(await db.get('blobs', 'light:' + id)), !!(await db.get('kv', 'strip:' + id))], plain: window.A && assets.assetOf(A.count).hdr };
};
const TRUE = [[0, 0, 0], [222, 222, 222], [219, 18, 18], [128, 128, 128], [255, 255, 255]], all = (o, f) => Object.values(o).every((l) => l.every(f)), told = (o) => Object.entries(o).map(([n, l]) => `${n} ${l.map((v) => v.join(' ')).join(', ')}`).join(' | ');
const both = [c.b64('bright.mp4'), c.b64('bright-flat.mp4')], hlg = await page.evaluate(ways, both);
check(all(hlg.out, (v, i) => near(v, TRUE[i], 7)) && hlg.size.join() === '640,360' && hlg.hdr === 'hlg' && hlg.plain === 'no' && /decoded.*in pairs/.test(hlg.how) && /player/.test(hlg.slow), 'a film with more light than a screen shows looks the same everywhere, upright and in its mirror', `${told(hlg.out)} | ${hlg.how} | ${hlg.slow}`);
check(JSON.stringify(hlg.older) === '[false,"hlg",1,false,false]', 'a small copy of it and timeline pictures that an earlier version made are not used any more', JSON.stringify(hlg.older));
// one that gets lighter with every picture keeps their order, in the timeline and when it is turned round
const dawn = await page.evaluate(async (b) => {
  const { assets, model: m } = K, tools = await import('/src/engine/media/tools.ts'), a = await assets.importFile(K.file(b, 'dawn.mp4', 'video/mp4')), back = await tools.reverseClip(a.id, 0, 1.2, () => {}, job.stop), grey = (s) => at(s, 0.5, 0.5)[0], l = [3, 9, 15, 16, 21, 27, 32];
  const look = async (id, k) => (await shots(m.newProject({ w: 320, h: 180, fps: 30, main: [m.newMedia(id, 1.2)] }), k.map((x) => (x + 0.5) / 30))).map(grey), s = assets.stripOf(a.id);
  for (let i = 0; i < 100 && [...s.frames].some((f) => !f); i++) await new Promise((r) => setTimeout(r, 50));
  return { on: await look(a.id, l), back: await look(back.id, l.map((x) => 35 - x)), strip: s.frames.map((f) => f.getContext('2d').getImageData(f.width / 2, f.height / 2, 1, 1).data[0]) };
}, c.b64('dawn.mp4')), up = (l) => l.every((v, i) => !i || v > l[i - 1]);
check(up(dawn.on) && up(dawn.strip) && dawn.on.every((v, i) => Math.abs(v - dawn.back[i]) < 5), 'its pictures come in their order, also backwards', JSON.stringify(dawn));
// A browser that hands out nothing but colours it has changed itself: it cannot be said what they are, but they have to be the same everywhere. On Android the library paints every decoded picture first,
// and there may be decoders that name the light of a film whatever they were told
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-A155F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36';
const OWN = () => { const P = WebGL2RenderingContext.prototype, set = P.pixelStorei; P.pixelStorei = function (k, v) { if (k !== 0x9243) set.call(this, k, v); }; };
const KNOWS = () => { const P = VideoDecoder.prototype, set = P.configure; P.configure = function (c) { return set.call(this, c.colorSpace?.matrix === 'bt2020-ncl' ? { ...c, colorSpace: { ...c.colorSpace, primaries: 'bt2020', transfer: 'hlg' } } : c); }; };
for (const [what, userAgent, act, right] of [['where a browser changes the colours of such films itself', undefined, OWN], ['in the browser of an Android phone', ANDROID, null, true], ['in one that changes the colours itself', ANDROID, OWN], ['in one whose decoder changes them', ANDROID, KNOWS]]) {
  const other = await browser.newPage({ userAgent }); other.on('pageerror', (e) => errors.push(e.message));
  if (act) await other.addInitScript(act);
  await other.goto(`${s.url}/tests/e2e/engine.html`); await other.waitForFunction(() => window.K, null, { timeout: 60000 });
  const { out } = await other.evaluate(ways, both); await other.close();
  check(all(out, (v, i) => near(v, (right ? TRUE : out.preview)[i], 7)) && (right || (out.preview[3][0] > 80 && out.preview[1][0] > 180)), `also ${what}`, told(out));
}

// Whoever has such a film saved and goes to another app at once: there a phone's player shows nothing, and nobody may wait for it. The clips lie there since yesterday, so this time it was not asked yet:
// what it said then counts, or a film would be lighter than its preview where the player changes the colours. It has such a clip at both ends, and in between the person comes back
const film = async ([ids, hide]) => {
  const { assets, model: m, exp, stop } = K, t0 = performance.now(); await assets.loadAssets(); stop.dutyIs(() => 'stop');
  if (hide) leave(true);
  const r = await Promise.race([exp.exportProject(K.ops.insertMain(m.newProject({ w: 640, h: 360, fps: 30 }), ids.map((id) => m.newMedia(id, 1)), 0), { kind: 'video', short: 360, fps: 30, quality: 'high' }, ({ stage, done }) => { if (hide && stage === 'render' && done > 0.5) { hide = false; leave(false); } }, new AbortController().signal), new Promise((ok) => setTimeout(ok, 25000))]);
  return r ? { b: await K.b64(r.blob), missing: r.missing, ms: Math.round(performance.now() - t0), came: !hide } : null;
};
const LEAVE = () => { window.leave = (away) => { for (const [k, v] of [['hidden', away], ['visibilityState', away ? 'hidden' : 'visible']]) Object.defineProperty(document, k, { configurable: true, get: () => v }); document.dispatchEvent(new Event('visibilitychange')); }; };
for (const [what, act] of [['it gets into a film that is made behind another app', null], ['and is as light there as in front, where the player changes its colours', OWN]]) {
  const away = await browser.newPage({ userAgent: ANDROID }), ready = async () => { await away.goto(`${s.url}/tests/e2e/engine.html`); await away.waitForFunction(() => window.K, null, { timeout: 60000 }); }; away.on('pageerror', (e) => errors.push(e.message));
  await away.addInitScript(LEAVE); if (act) await away.addInitScript(act);
  await ready(); const two = await away.evaluate((l) => Promise.all(l.map(async (b, i) => { const { id } = await K.assets.importFile(K.file(b, `clip${i}.mp4`, 'video/mp4')); await K.assets.settled(id); return id; })), [c.b64('bright.mp4'), c.b64('count.mp4')]), ids = [...two, two[0]];
  const four = (r) => { if (!r) return []; writeFileSync(c.at('behind.mp4'), Buffer.from(r.b, 'base64')); return [0.5, 2.5].flatMap((t) => { const f = rgb(c.at('behind.mp4'), t, 640, 360); return [0, 1, 2, 3].map((i) => [...f.subarray((216 * 640 + 80 + i * 160) * 3).subarray(0, 3)]); }); };
  const front = act ? four(await away.evaluate(film, [ids, false])) : [...TRUE.slice(1), ...TRUE.slice(1)]; await ready();
  const r = await away.evaluate(film, [ids, true]), back = four(r); await away.close();
  check(!!r && r.came && !r.missing.length && front.length === 8 && back.every((v, i) => near(v, front[i], 9)) && (!act || front[2][0] < 110), what, r ? `${r.ms} ms, ${r.missing.join() || 'nothing'} missing, ${back.map((v) => v.join(' ')).join(', ')}, in front ${front.map((v) => v.join(' ')).join(', ')}` : 'it waited for the person to come back');
}
// The first one of all, brought in while another app is open: its timeline pictures are kept for good, so they wait until the player can be asked. And nothing at all is given to a player there
const first = await browser.newPage({ userAgent: ANDROID }); first.on('pageerror', (e) => errors.push(e.message)); await first.addInitScript(LEAVE); await first.addInitScript(OWN);
await first.goto(`${s.url}/tests/e2e/engine.html`); await first.waitForFunction(() => window.K, null, { timeout: 60000 });
const behind = await first.evaluate(async ([bright, count]) => {
  const { assets, model: m, stop, exp } = K, wait = (ms) => new Promise((r) => setTimeout(r, ms)), P = HTMLMediaElement.prototype, d = Object.getOwnPropertyDescriptor(P, 'src'); let given = 0;
  Object.defineProperty(P, 'src', { ...d, set(v) { if (document.hidden) given++; d.set.call(this, v); } });
  leave(true); stop.dutyIs(() => 'stop'); const a = await assets.importFile(K.file(bright, 'bright.mp4', 'video/mp4')); stop.dutyIs(() => '');
  const s = assets.stripOf(a.id); await wait(600); leave(false); for (let i = 0; i < 100 && [...s.frames].some((f) => !f); i++) await wait(50);
  const f = s.frames[1], x = f.getContext('2d'), strip = [1, 3, 5].map((k) => x.getImageData(Math.round((f.width * k) / 8), Math.round(f.height * 0.6), 1, 1).data[0]);
  // films that only the player reads
  VideoDecoder.isConfigSupported = async (config) => ({ supported: false, config }); const back = () => { leave(true); setTimeout(() => leave(false), 600); };
  back(); const b = await assets.importFile(K.file(count, 'count.mp4', 'video/mp4'));
  back(); const r = await exp.exportProject(m.newProject({ w: 640, h: 360, fps: 30, main: [m.newMedia(b.id, 0.5)] }), { kind: 'video', short: 360, fps: 30, quality: 'normal' }, () => {}, new AbortController().signal);
  return { strip, given, w: b.w, missing: r.missing.length };
}, [c.b64('bright.mp4'), c.b64('count.mp4')]); await first.close();
check(near(behind.strip, [187, 180, 92], 9), 'timeline pictures of one that is brought in behind another app wait until the player can be asked', behind.strip.join());
// or the person goes away just while it is asked, and comes back a moment later
const gone = await browser.newPage({ userAgent: ANDROID }); gone.on('pageerror', (e) => errors.push(e.message)); await gone.addInitScript(LEAVE); await gone.addInitScript(OWN);
await gone.goto(`${s.url}/tests/e2e/engine.html`); await gone.waitForFunction(() => window.K, null, { timeout: 60000 });
const left = await gone.evaluate(async (bright) => {
  const { assets } = K, P = HTMLMediaElement.prototype, d = Object.getOwnPropertyDescriptor(P, 'src'); let times = 0;
  Object.defineProperty(P, 'src', { ...d, set(v) { if (this.style.width === '2px' && !times++) { leave(true); setTimeout(() => leave(false), 600); } if (document.hidden) setTimeout(() => this.onerror?.()); else d.set.call(this, v); } });
  const a = await assets.importFile(K.file(bright, 'bright.mp4', 'video/mp4')), s = assets.stripOf(a.id); for (let i = 0; i < 100 && [...s.frames].some((f) => !f); i++) await new Promise((r) => setTimeout(r, 50));
  const f = s.frames[1], x = f.getContext('2d'); return { times, strip: [1, 3, 5].map((k) => x.getImageData(Math.round((f.width * k) / 8), Math.round(f.height * 0.6), 1, 1).data[0]) };
}, c.b64('bright.mp4')); await gone.close();
check(left.times > 1 && near(left.strip, [187, 180, 92], 9), 'and those of one that is brought in when somebody leaves the app just while the player is asked', JSON.stringify(left));
check(!behind.given && behind.w === 1280 && !behind.missing, 'films that only the player reads are opened there when the person is back, for the project and for the finished film', JSON.stringify(behind));

/* ---- a nested project exports exactly, and plays */
const ex = await page.evaluate(async () => { const r = await K.exp.exportProject(N, { kind: 'video', short: 360, fps: 30, quality: 'normal' }, () => {}, new AbortController().signal); return { b: await K.b64(r.blob), missing: r.missing }; });
writeFileSync(c.at('nest.mp4'), Buffer.from(ex.b, 'base64'));
const bits = (t) => { const w = 640, h = 360, f = rgb(c.at('nest.mp4'), t + 0.001, w, h); let n = 0; for (let b = 0; b < 8; b++) if (f[(315 * w + 35 + b * 30) * 3] > 128) n |= 1 << b; return n; };
const got = [0, 0.3, 0.7].map((t) => [t, bits(t), Math.round((1 + t) * 30)]);
check(got.every(([, a, b]) => a === b) && !ex.missing.length, 'frames inside a combined clip export exactly', JSON.stringify(got));
check(pcm(c.at('nest.mp4')).length > 48000 * 4.4, 'with sound');
const play = await page.evaluate(async () => {
  const { player } = K; player.setBox(320, 180); player.setProject(N); player.seek(0.2); await new Promise((r) => setTimeout(r, 700)); await player.play(0.2);
  const log = []; while (player.playing.value && player.time.value < 1.3) { await new Promise((r) => setTimeout(r, 150)); const g = player.comp.pixels(N, player.time.value, player.frames.provider, {}, 640); let n = 0; for (let b = 0; b < 8; b++) if (at(g, (70 + b * 60) / 1280, 630 / 720)[0] > 128) n |= 1 << b; log.push(+(((1 + player.time.value) * 30 - n) / 30).toFixed(3)); }
  player.pause(); return log;
});
check(play.length > 3 && play.every((x) => Math.abs(x) < 0.25), 'a combined clip plays in time', play.join(' '));

for (const [n, b] of Object.entries(await page.evaluate(() => K.saved ?? {}))) writeFileSync(c.at(n), Buffer.from(b, 'base64'));
check(!errors.length, 'no page errors', errors.slice(0, 5).join(' | '));
await browser.close(); await s.close();
finish();
