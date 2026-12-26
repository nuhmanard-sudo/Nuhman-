#!/usr/bin/env node
/**
 * The phone ends its graphics process while the app is open, as iPhones do with apps behind another one. Whatever lay on a canvas is empty then, and no error says so.
 * What is on the screen has to look as before, and what is saved must not have black pictures. Each case has a browser of its own: after a second crash one draws nothing any more.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { bright, check, chromium, clips, devices, finish, odd, rgb, serve } from './lib.mjs';

const f = clips(), s = await serve();
odd(f.dir); bright(f.dir);
if (!existsSync(f.at('minute.mp4'))) execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=640x360:r=30:d=60', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '30', '-g', '60', '-pix_fmt', 'yuv420p', f.at('minute.mp4')]);

/** The app with these files in its library. `crash` ends the graphics process, `slow` holds the first picture of the next clip back until it has ended and is back since so many ms. */
async function open(names, first) {
  const b = await chromium.launch(), page = await (await b.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 1 })).newPage(), wrong = [], cdp = await b.newBrowserCDPSession();
  page.on('console', (m) => { if (m.type() === 'error' && !/^Error: gpu\b/.test(m.text())) wrong.push(m.text().slice(0, 200)); }); // a picture may fail in the moment in which it happens
  page.on('pageerror', (e) => wrong.push(`uncaught ${e.message.slice(0, 200)}`));
  await page.exposeFunction('crash', () => cdp.send('Browser.crashGpuProcess').catch(() => {}));
  await page.addInitScript(() => {
    window.slow = 0;
    window.VideoDecoder = class extends VideoDecoder {
      constructor(init) { const o = { q: Promise.resolve() }; super({ ...init, output: (x) => { o.q = o.q.then(async () => { const ms = window.slow; if (ms) { window.slow = 0; await window.crash(); await new Promise((r) => setTimeout(r, ms)); } init.output(x); }); } }); this.o = o; }
      async flush() { await super.flush(); await this.o.q; }
    };
  });
  if (first) await page.addInitScript(first);
  await page.goto(`${s.url}/`); await page.waitForSelector('.hero', { timeout: 60000 });
  await page.evaluate(async (files) => {
    const get = (l) => Promise.all(l.map((x) => import(x))), [st, m, A, D, T, H, P, X, { db }] = await get(['/src/ui/state.ts', '/src/engine/model.ts', '/src/engine/media/assets.ts', '/src/data/index.ts', '/src/engine/media/tools.ts', '/src/engine/media/hdr.ts', '/src/engine/media/pictures.ts', '/src/engine/export/export.ts', '/src/lib/db.ts']);
    const id = {}, wait = (ms) => new Promise((r) => setTimeout(r, ms)), small = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d', { willReadFrequently: true }); };
    /** The colours of a picture, or of a part of it, at 16 places. */
    const tones = (x, ...part) => { const g = small(4, 4); g.drawImage(x, ...part, 0, 0, 4, 4); return [...g.getImageData(0, 0, 4, 4).data].filter((_, i) => i % 4 < 3); };
    const film = async (blob) => { const v = await A.videoIn(A.openInput(blob)), l = []; for await (const c of P.canvasesIn(v, 64, 36, 2).range(0, 1e9)) l.push(tones(c.canvas)); return l; };
    /** The same film once more, as another file. */
    const twin = async (n) => (await A.importFile(new File([await A.blobOf(id[n]), new Uint8Array(1)], 'twin.mp4', { type: 'video/mp4' }))).id;
    for (const [n, d, type] of files) id[n] = (await A.importFile(new File([Uint8Array.from(atob(d), (c) => c.charCodeAt(0))], n, { type }))).id;
    const mask = (o) => ({ type: 'shape', x: 0, y: 0, w: 0.6, h: 0.6, rot: 0, feather: 0, round: 0, invert: false, ...o }), painted = mask({ type: 'brush', strokes: [{ p: [-0.3, 0, 0.3, 0], w: 0.5 }] });
    Object.assign(window, { st, m, A, D, T, H, X, db, id, wait, tones, film, twin, mask, painted, quiet: new AbortController().signal });
  }, names.map((n) => [n, readFileSync(f.at(n)).toString('base64'), { mp4: 'video/mp4', jpg: 'image/jpeg', png: 'image/png' }[n.split('.')[1]]]));
  return { page, crash: () => cdp.send('Browser.crashGpuProcess').catch(() => {}), close: async () => { check(!wrong.length, 'nothing went wrong on the page', [...new Set(wrong)].join(' | ')); await b.close(); } };
}
/** The furthest that the colours of two pictures are apart. */
const apart = (a, b) => (a && b && a.length === b.length ? Math.max(...a.map((v, i) => Math.abs(v - b[i]))) : 255);
const off = (l, m) => (l.length === m.length ? l.filter((x, i) => apart(x, m[i]) > 24).length : Infinity);

/* ------------------------------------------------------------------ what is on the screen */

/**
 * Safari keeps decoded photos in the process that ends, and tells no small canvas that its picture is gone. It loads the videos anew by itself, and says no word about a jump that was under way.
 * The sound is played from there as well: here its clock stands still from then on. And no canvas for drawings that was there before takes anything any more, as in Chrome 133 those on the page.
 */
const asSafari = () => {
  window.GestureEvent = class {}; // so the app knows it, and copies its small pictures
  let age = 0; const born = new WeakMap(), D = CanvasRenderingContext2D.prototype, given = HTMLCanvasElement.prototype.getContext, C = window.createImageBitmap.bind(window);
  HTMLCanvasElement.prototype.getContext = function (...a) { const c = given.apply(this, a); if (a[0] === '2d' && c && !born.has(c)) born.set(c, age); return c; };
  const B = BaseAudioContext.prototype, now = Object.getOwnPropertyDescriptor(B, 'currentTime').get, cards = (window.cards = new Map());
  Object.defineProperty(B, 'currentTime', { get() { if (!cards.has(this)) cards.set(this, null); return cards.get(this) ?? now.call(this); } });
  for (const e of ['contextlost', 'contextrestored']) window.addEventListener(e, (x) => x.stopImmediatePropagation(), true);
  const made = new Set(), dead = new WeakSet(), none = (x) => { window.empties = (window.empties ?? 0) + 1; const c = document.createElement('canvas'); c.width = x.width || 1; c.height = x.height || 1; return c; };
  window.createImageBitmap = async (...a) => { if (dead.has(a[0])) a[0] = none(a[0]); const x = await C(...a); if (age && a[0] instanceof Blob) await new Promise((r) => setTimeout(r, 300)); made.add(x); return x; }; // as long as a phone needs for a large photo
  window.kill = () => { age++; for (const x of made) dead.add(x); made.clear(); for (const c of cards.keys()) cards.set(c, now.call(c)); for (const v of document.querySelectorAll('video')) v.load(); };
  for (const [P, l] of [[WebGL2RenderingContext.prototype, ['texImage2D', 'texSubImage2D']], [D, ['drawImage']]]) for (const k of l) { const F = P[k]; P[k] = function (...a) { return F.apply(this, a.map((x) => (x && typeof x === 'object' && dead.has(x) ? none(x) : x))); }; }
  D.isContextLost = undefined;
  for (const k of ['fill', 'fillRect', 'fillText', 'stroke', 'strokeRect', 'strokeText', 'drawImage', 'putImageData']) { const F = D[k]; D[k] = function (...a) { if ((born.get(this) ?? age) === age) return F.apply(this, a); }; }
};
for (const [how, first] of [['', undefined], [', where photos go with it and small canvases hear nothing', asSafari]]) {
  const { page, crash, close } = await open(['photo.jpg', 'count.mp4', 'sticker2.png', 'bright.mp4'], first), TIMES = [0.8, 3.7, 6.2, 8.7, 11.2, 13.7];
  const light = () => page.evaluate(async () => { const el = await A.videoElement(id['bright.mp4']); await A.seekTo(el, 0.5, true); return H.ordinary(el, 'hlg', 90, 160, (c) => tones(c)); });
  const sky = await light();
  await page.evaluate(() => {
    const at = (a, i, o = {}) => ({ ...m.newMedia(a, 2.5, { fit: 'fill', ...o }), start: i * 2.5 }), inner = m.newProject({ w: 1080, h: 1920, main: [at(id['photo.jpg'], 0, { fit: 'fit' })], layers: [{ ...m.newText('ഉള്ളിൽ', 0, 9), lane: 0 }] });
    st.openProject(m.newProject({ w: 1080, h: 1920, main: [at('scene:sunset', 0), at(id['photo.jpg'], 1, { filter: { id: D.FILTERS[5].id, amt: 1 }, mask: painted }), at(id['count.mp4'], 2), { ...at('sub:x', 3), sub: inner }, at(id['sticker2.png'], 4, { fit: 'fit' }), at('color:#e08030', 5)],
      layers: [m.newSticker(D.STICKERS[3].id, 0, 15), { ...m.newText('കത്രിക 25', 0, 15), lane: 1 }], audio: [m.newAudio('sfx:pop', 'pop', 0, 3)] }));
  });
  await page.waitForSelector('.ed'); await page.waitForTimeout(5000);
  let n = 0;
  const seen = async (i) => { // the preview above, the timeline below
    if (i !== undefined) { await page.evaluate((t) => st.thePlayer().seek(t), TIMES[i]); await page.waitForTimeout(800); }
    const l = [];
    for (const q of ['.pv-c', '.tl']) { const path = f.at(`seen-${n++}.png`), clip = await page.locator(q).first().boundingBox(); await page.screenshot({ path, clip }); l.push(rgb(path, 0, 200, 200)); }
    return l;
  };
  const far = (a, b) => a.map((x, k) => { let sum = 0; for (let i = 0; i < x.length; i++) sum += Math.abs(x[i] - b[k][i]); return sum / x.length; });
  /** Plays the video from its beginning: how far the line comes, in seconds, and how many different pictures there are. They can only be read in the moment in which they were drawn. */
  const plays = () => page.evaluate(async () => {
    const pl = st.thePlayer(), c = document.querySelector('.pv-c canvas'), g = c.getContext('webgl2'), l = new Set(), at = [];
    pl.seek(5.1); await wait(600); void pl.play(5.1);
    for (const t0 = performance.now(); performance.now() - t0 < 6000 && pl.time.peek() < 7.3;) {
      await wait(3); await new Promise((r) => requestAnimationFrame(r)); // asked for between two pictures, this comes after the app's own turn in the next one. The canvas is empty where the app had nothing new to draw
      const d = new Uint8Array(c.width * 4), was = g.getParameter(g.FRAMEBUFFER_BINDING); // not copied to another canvas: Chrome gives nothing out that way any more after a crash
      g.bindFramebuffer(g.FRAMEBUFFER, null); g.readPixels(0, c.height >> 1, c.width, 1, g.RGBA, g.UNSIGNED_BYTE, d); g.bindFramebuffer(g.FRAMEBUFFER, was);
      if (d.some((v) => v)) l.add(d.join()); at.push(pl.time.peek());
    }
    pl.pause(); return { to: at.at(-1), pictures: l.size, cards: window.cards && [...window.cards.keys()].map((c) => c.state).join() };
  });
  const before = []; for (const i of TIMES.keys()) before.push(await seen(i));
  const played = await plays(); await seen(1);
  if (first) check(await page.evaluate(async () => {
    const pl = st.thePlayer(), t = pl.time.peek(), jumps = () => [...document.querySelectorAll('video')].some((v) => v.seeking);
    pl.seek(6.9); for (let i = 0; i < 400 && !jumps(); i++) await wait(1);
    const right = jumps(); window.kill(); pl.seek(t); return right;
  }), '(the process ends in the middle of a jump to another place of the video)');
  await crash(); await page.waitForTimeout(4000);
  const still = far(before[1], await seen()), after = []; for (const i of TIMES.keys()) after.push(far(before[i], await seen(i)));
  check(still.every((v) => v < 0.8), `when the graphics process has ended the picture and the timeline are back by themselves${how}`, `${still.map((v) => v.toFixed(2)).join(' and ')} apart`);
  check(after.every((l) => l.every((v) => v < 0.8)), 'and so is every clip that is looked at later: a scene, a photo with a filter and a painted mask, a video, a combined clip, a moving sticker, a colour', after.map((l) => l.map((v) => v.toFixed(2)).join('/')).join(' '));
  if (first) check((await page.evaluate(() => window.empties ?? 0)) === 0, 'no photo that went with it is drawn');
  const again = await plays();
  check([played, again].every((r) => r.to > 7 && r.pictures > 5) && (!first || again.cards === 'closed,running'), `it plays as before${first ? ', also when the clock of the sound stands still: a new sound card takes over' : ''}`, `${JSON.stringify(played)}, then ${JSON.stringify(again)}`);
  const now = await light(), top = (l) => Math.max(...l); check(top(sky) > 100 && apart(sky, now) < 6, 'a film with more light than the screen shows gives its pictures as before', `up to ${top(sky)} and ${top(now)}, ${apart(sky, now)} apart`);
  await close();
}

for (const [what, sheet, close] of [['the looks of a photo in an open panel', 'filter', 6], ['the stickers to choose from', 'sticker', Infinity]]) {
  const { page, crash, close: end } = await open(['photo.jpg'], asSafari);
  await page.evaluate((sheet) => {
    st.openProject(m.newProject({ w: 1080, h: 1920, main: [m.newMedia(id['photo.jpg'], 3, { fit: 'fill' })], layers: [{ ...m.newSticker(D.STICKERS[3].id, 0, 3), lane: 0 }] }));
    const { main, layers } = st.project.value; st.sel.value = (sheet === 'filter' ? main : layers)[0].id; setTimeout(() => { st.panel.value = { id: sheet, tab: sheet === 'sticker' ? 'swap' : undefined }; }, 1500);
  }, sheet);
  /** The small pictures that lie on the screen. */
  const tiles = () => page.evaluate(() => [...document.querySelectorAll('.sheet canvas')].filter((c) => { const r = c.getBoundingClientRect(); return r.top >= 0 && r.bottom < innerHeight && r.left >= 0 && r.right < innerWidth; }).map((c) => tones(c)));
  await page.waitForSelector('.sheet canvas', { timeout: 20000 }); await page.waitForTimeout(3000);
  const was = await tiles(); await page.evaluate(() => window.kill()); await crash(); await page.waitForTimeout(4000);
  const now = await tiles(), far = was.map((x, i) => apart(x, now[i] ?? [])), empty = (l) => l.filter((x) => !x.some((v) => v)).length;
  check(was.length > 5 && !empty(was) && now.length === was.length && !empty(now) && (close === Infinity || far.every((v) => v <= close)), `and so are ${what}`, `${was.length} pictures, ${empty(now)} empty, ${Math.max(...far)} apart`); // stickers move
  await end();
}

/* ------------------------------------------------------------------ what is saved */

for (const [what, name, make] of [
  ['a saved film', 'count.mp4', async () => { const r = await X.exportProject(m.newProject({ w: 640, h: 360, main: [m.newMedia('color:#e08030', 0.5), { ...m.newMedia(id['count.mp4'], 1.5, { fit: 'fill' }), start: 0.5 }] }), { kind: 'video', short: 360, fps: 30, quality: 'high' }, () => {}, quiet); window.way = r.way; return film(r.blob); }],
  ['a single picture', 'count.mp4', async () => { const b = await createImageBitmap(await X.exportFrame(m.newProject({ w: 640, h: 360, main: [m.newMedia(id['count.mp4'], 1, { fit: 'fill' })] }), 0.5, 360)); return [tones(b)]; }],
  ['a freeze frame', 'count.mp4', async () => { const a = await T.grabStill(id['count.mp4'], 1); return [tones(await createImageBitmap(await A.blobOf(a.id)))]; }],
]) {
  const { page, close } = await open([name]);
  await page.waitForTimeout(1500);
  const good = await page.evaluate(make), bad = await page.evaluate(`(async () => { window.slow = 1500; return (${make})(); })()`);
  check(good.length > 0 && off(good, bad) === 0, `${what} is right although the process ended while a clip was waited for`, `${off(good, bad)} of ${good.length} pictures wrong ${await page.evaluate(() => window.way ?? '')}`);
  await close();
}
{ // what is painted while a film is made: masks, a sticker and words. They are kept until its end, so an empty one would be missing in all that follows
  const { page, close } = await open(['photo.jpg']);
  const { good, bad, way } = await page.evaluate(async () => {
    const over = (asset, lane, o) => ({ ...m.newMedia(asset, 3, { fit: 'fill', ...o }), lane }), p = m.newProject({ w: 640, h: 360, main: [m.newMedia('color:#203040', 3)], layers: [
      over(id['photo.jpg'], 0, { mask: painted }), over('color:#e08030', 1, { mask: mask({ id: 'heart', x: -0.3, y: 0.25, w: 0.2, h: 0.3 }) }), { ...m.newSticker(D.STICKERS[3].id, 0, 3), lane: 2 }, { ...m.newText('കത്രിക 25', 0, 3), lane: 3 }] });
    const make = async (dark) => { const r = await X.exportProject(p, { kind: 'video', short: 360, fps: 30, quality: 'high' }, (x) => { if (dark && x.stage === 'render' && x.done > 0.4) { dark = false; void window.crash(); } }, quiet); return [await film(r.blob), r.way]; };
    const [good] = await make(false), [bad, way] = await make(true); return { good, bad, way };
  });
  check(good.length === 90 && off(good, bad) === 0, 'a film with masks, a sticker and words that is half done when the process ends has all of them until its end', `${off(good, bad)} of ${good.length} pictures wrong`);
  check(/begun anew/.test(way) && !/standing/.test(way), 'and it goes on from there: what was made before is still taken for good', way);
  await close();
}
{ // without an encoder a film is recorded while it plays
  const { page, close } = await open(['count.mp4']);
  const r = await page.evaluate(async () => {
    window.VideoEncoder = undefined; let at = 0;
    const p = m.newProject({ w: 360, h: 640, main: [m.newMedia(id['count.mp4'], 4, { fit: 'fill' })] }), says = await X.exportProject(p, { kind: 'video', short: 360, fps: 30, quality: 'low' }, (x) => { if (x.stage === 'render' && x.done > 0.2 && !at) { at = performance.now(); void window.crash(); } }, quiet).then(() => 'a film came', (e) => e.message);
    return { says, ms: Math.round(performance.now() - at) };
  });
  check(r.says === 'gpu' && r.ms < 2000, 'a film that is recorded while it plays ends at once when the process does, and not with black pictures', JSON.stringify(r));
  await close();
}
{ // what is kept for the timeline, and a clip that is turned round: their pictures lie on canvases for a while
  const { page, close } = await open(['minute.mp4']);
  const r = await page.evaluate(async () => {
    const strip = async (key, dark) => {
      st.openProject(m.newProject({ w: 1080, h: 1920, main: [{ ...m.newMedia(key, 60, { fit: 'fill' }), start: 0 }] }));
      if (dark) { while ((A.stripOf(key)?.frames ?? []).filter(Boolean).length < 30) await wait(20); await window.crash(); }
      let k; for (let i = 0; i < 200 && !(k = await db.get('kv', 'strip:' + key)); i++) await wait(150);
      const l = []; for (let i = 0; i < (k?.n ?? 0); i++) { const b = await createImageBitmap(k.sheets[Math.floor(i / 48)]), q = i % 48; l.push(tones(b, (q % 8) * k.w, Math.floor(q / 8) * 112, k.w, 112)); b.close(); }
      return { kept: l, shown: (A.stripOf(key)?.frames ?? []).map((c) => (c ? tones(c, 0, 0, c.width, c.height) : null)) };
    };
    return { good: await strip(id['minute.mp4']), bad: await strip(await twin('minute.mp4'), true) };
  });
  for (const k of ['kept', 'shown']) check(r.good[k].length === 80 && off(r.good[k], r.bad[k]) === 0, `the small pictures of the timeline that are ${k} have no black ones among them`, `${off(r.good[k], r.bad[k])} of ${r.good[k].length} wrong`);
  await close();
}
{ // what is found in a clip is found once, and kept: how light it is, and how the camera shakes
  const { page, close } = await open(['minute.mp4']);
  const [good, bad] = await page.evaluate(async () => {
    const W = await import('/src/engine/media/watch.ts'), seen = async (key, dark) => {
      await W.measure(key, 0, 20, true, { on: (d) => { if (dark && d > 0.4) { dark = false; void window.crash(); } }, stop: quiet });
      let k; while (!(k = (await db.get('kv', 'watch:' + key))?.[0])) await wait(50);
      return ['t', 'light', 'dx', 'dy', 'rot'].map((x) => [...k[x]]);
    };
    return [await seen(id['minute.mp4']), await seen(await twin('minute.mp4'), true)];
  });
  const far = good.map((l, k) => (l.length === bad[k].length ? Math.max(...l.map((v, i) => Math.abs(v - bad[k][i]))) : Infinity));
  check(good[0].length > 600 && far[0] === 0 && far[1] < 1 && far.slice(2).every((v) => v < 0.01), 'nor is anything wrong that is found in a clip: its light, and how the camera shakes', `${good[0].length} pictures, ${far.map((v) => v.toFixed(3)).join(' ')} apart`);
  await close();
}
{
  const { page, close } = await open(['count.mp4']);
  const [good, bad] = await page.evaluate(async () => {
    const turned = async (to, dark) => { let done = !dark; const a = await T.reverseClip(id['count.mp4'], 0, to, (d) => { if (!done && d >= 0.4) { done = true; void window.crash(); } }, quiet); return film(await A.blobOf(a.id)); };
    return [await turned(4), (await turned(4.1, true)).slice(3)];
  });
  check(good.length === 120 && off(good, bad) === 0, 'a clip that is turned round has none either', `${off(good, bad)} of ${good.length} wrong`);
  await close();
}
await s.close();
finish();
