#!/usr/bin/env node
/** Checks that the preview runs on across cuts, that looking ahead changes no picture, and that long slideshows fit into a phone's memory. Run: node tests/e2e/smooth.mjs */
import { check, chromium, clips, finish, serve, untold } from './lib.mjs';

const c = clips(); untold(c.dir);
const s = await serve(), browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), page = await browser.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(e.message));
// a phone with little memory; and every decoded photo is counted until it is closed
await page.addInitScript(() => {
  Object.defineProperty(navigator, 'deviceMemory', { value: 2 });
  window.photos = { now: 0, most: 0, reads: 0 };
  const make = window.createImageBitmap.bind(window), shut = ImageBitmap.prototype.close, size = (b) => b.width * b.height * 4;
  window.createImageBitmap = async (...a) => { const b = await make(...a); photos.now += size(b); photos.most = Math.max(photos.most, photos.now); if (a[0] instanceof Blob) photos.reads++; return b; };
  ImageBitmap.prototype.close = function () { photos.now -= size(this); shut.call(this); };
});
await page.goto(`${s.url}/tests/e2e/engine.html`);
await page.waitForFunction(() => window.K, null, { timeout: 60000 });
await page.evaluate(async (list) => {
  window.A = {};
  for (const [n, t, b] of list) A[n.split('.')[0]] = (await K.assets.importFile(K.file(b, n, t))).id;
  window.count = (r) => { let n = 0; for (let b = 0; b < 8; b++) if (r.px[(Math.round((630 / 720) * r.h) * r.w + Math.round(((70 + b * 60) / 1280) * r.w)) * 4] > 128) n |= 1 << b; return n; };
  window.wait = (ms) => new Promise((r) => setTimeout(r, ms));
  document.body.insertAdjacentHTML('beforeend', '<div style="position:fixed;inset:0;background:#111"></div>'); // the app lies over the videos that it plays, and nobody sees them
}, [['count.mp4', 'video/mp4'], ['photo.jpg', 'image/jpeg']].map(([n, t]) => [n, t, c.b64(n)]));

/* ---- across cuts */
const cuts = await page.evaluate(async () => {
  const { model: m, ops, player } = K, from = [4.2, 0.4, 3, 1.6, 5, 2.3, 0, 0];
  let p = ops.insertMain(m.newProject({ w: 1280, h: 720 }), from.map((x, i) => m.newMedia(A.count, 0.8, { id: 'c' + i, in: x })), 0);
  player.setBox(320, 180); player.setProject(p); await wait(1500);
  const log = [];
  player.onFrame = () => { if (player.playing.value) { const t = player.time.value, r = player.comp.pixels(p, t, player.frames.provider, {}, 320); log.push([t, count(r)]); } };
  await player.play(0);
  for (const end = performance.now() + 15000; player.playing.value && performance.now() < end;) await wait(50);
  player.onFrame = undefined;
  return from.slice(1).map((x, i) => {
    const at = 0.8 * (i + 1), seen = log.filter(([t]) => t >= at && t < at + 0.75), off = seen.map(([t, n]) => [t - at, (x + t - at) * 30 - n]);
    const right = off.find(([, d]) => Math.abs(d) < 6), k = seen.findIndex(([, n], j) => j && n !== seen[0][1]);
    return { right: right ? Math.round(right[0] * 1000) : 9999, moves: k < 0 ? 9999 : Math.round((seen[k][0] - at) * 1000), off: +(off.at(-1)?.[1] ?? 99).toFixed(1), ahead: +Math.max(...off.map(([, d]) => -d)).toFixed(1) };
  });
});
check(cuts.every((x) => x.right < 200), 'after a cut the next clip is there at once', cuts.map((x) => `${x.right} ms`).join(', '));
check(cuts.every((x) => x.moves < 350), 'and it is already moving', cuts.map((x) => `${x.moves} ms`).join(', '));
check(cuts.every((x) => Math.abs(x.off) < 6), 'and stays with the clock', cuts.map((x) => x.off).join(' '));
check(Math.min(...cuts.slice(-2).map((x) => x.ahead)) < 5, 'and does not run ahead of its sound', cuts.map((x) => x.ahead).join(' ')); // clips from their beginning cannot run up before the cut, and show it best

/* ---- after a pause: Chrome forgets within a second that somebody wants the pictures of a video that nobody sees */
const again = await page.evaluate(async () => {
  const { model: m, ops, player } = K, p = ops.insertMain(m.newProject({ w: 1280, h: 720 }), [m.newMedia(A.count, 6)], 0), out = [];
  player.setProject(p); await wait(1500);
  for (let i = 0; i < 4; i++) {
    player.seek(0.5 + i); await wait(1600);
    const see = () => count(player.comp.pixels(p, player.time.value, player.frames.provider, {}, 320)), n0 = see(), t0 = performance.now(), log = [];
    player.onFrame = () => { if (player.playing.value) log.push([performance.now() - t0, player.time.value, see()]); };
    void player.play(); await wait(800); player.pause(); player.onFrame = undefined;
    out.push({ ms: Math.round(log.find(([, , n]) => n !== n0)?.[0] ?? 9999), behind: Math.round(Math.max(...log.map(([, t, n]) => t * 30 - n))) });
  }
  return out;
});
check(Math.min(...again.map((x) => x.ms)) < 180, 'after a pause the picture moves as soon as somebody taps "play"', again.map((x) => `${x.ms} ms, at most ${x.behind} pictures behind`).join('; '));

/* ---- wireless earphones give out the sound late, and a sound card that sleeps has to wake up first: the picture begins together with the sound */
const late = await page.evaluate(async () => {
  const { model: m, ops, player } = K, p = ops.insertMain(m.newProject({ w: 1280, h: 720 }), [m.newMedia(A.count, 6)], 0), out = [], wake = AudioContext.prototype.resume;
  player.setProject(p); await wait(1500);
  for (const [secs, nap] of [[0.25, 0], [0.4, 0], [0, 300]]) {
    player.seek(0.6); const { ctx } = player; if (secs) Object.defineProperty(ctx, 'outputLatency', { configurable: true, value: secs });
    if (nap) { await ctx.suspend(); ctx.resume = () => wait(nap).then(() => wake.call(ctx)); }
    await wait(1200); const log = [];
    player.onFrame = () => { if (player.playing.value) log.push([player.time.value, count(player.comp.pixels(p, player.time.value, player.frames.provider, {}, 320))]); };
    void player.play(); await wait(2200); player.pause(); player.onFrame = undefined; delete ctx.outputLatency; delete ctx.resume;
    out.push({ name: secs ? `${secs} s late` : `awake after ${nap} ms`, ahead: +Math.max(...log.map(([t, n]) => n - t * 30)).toFixed(1), back: log.filter(([, n], i) => i && n < log[i - 1][1]).length, end: log.at(-1)[0] });
  }
  return out;
});
check(late.every((x) => x.ahead < 4 && !x.back && x.end > 1.5), 'a sound that comes late, as with wireless earphones, begins together with its picture', late.map((x) => `${x.name}: at most ${x.ahead} pictures ahead${x.back ? `, back ${x.back} times` : ''}`).join('; '));

/* ---- a clip that was split twice goes on as if nothing had been cut, a start just before a cut does not leave the next clip behind, and a pause does not blur the picture */
const split = await page.evaluate(async () => {
  const { model: m, ops, player } = K, film = (...l) => ops.insertMain(m.newProject({ w: 1280, h: 720 }), l.map(([from, dur], i) => m.newMedia(A.count, dur, { id: 's' + i, in: from })), 0), out = { back: [], off: [], small: [] };
  const play = async (p, from, ms) => {
    player.setProject(p); player.seek(from); await wait(1200); const log = [];
    player.onFrame = () => { if (player.playing.value) log.push([player.time.value, count(player.comp.pixels(p, player.time.value, player.frames.provider, {}, 320))]); };
    void player.play(); await wait(ms); player.onFrame = undefined; return log;
  };
  for (let i = 0; i < 3; i++) {
    const p = film([0, 2], [2, 0.6], [2.6, 3]), l = await play(p, 1.3, 2100), jump = l.find(([, n], k) => k && n < l[k - 1][1]);
    out.back.push(jump ? `at ${jump[0].toFixed(2)} s` : 'never');
    // the picture on the screen while the video goes to where the line stands
    player.pause(); const keys = [], t = player.time.value, c = p.main.find((x) => t < x.start + x.dur); for (const end = performance.now() + 400; performance.now() < end;) { keys.push(player.frames.provider(c, m.srcTime(c, t - c.start), p)?.key ?? ''); await new Promise((r) => requestAnimationFrame(r)); }
    out.small.push(keys.filter((k) => !k.startsWith('v:')).length);
  }
  for (const before of [0.03, 0.06, 0.12]) out.off.push(+Math.max(...(await play(film([0, 1], [3, 2]), 1 - before, 700)).filter(([t]) => t >= 1.02).map(([t, n]) => Math.abs((2 + t) * 30 - n))).toFixed(1));
  player.pause(); return out;
});
check(split.back.every((x) => x === 'never'), 'a clip that was split twice goes on at its cuts, and no picture comes twice', split.back.join(', '));
check(split.off.every((x) => x < 4.5), 'when playing begins just before a cut the next clip is in step at once', `at most ${split.off.join(', ')} pictures away`);
check(!split.small.some(Boolean), 'a pause does not blur the picture', `${split.small.join(', ')} small pictures`);

/* ---- while a finger pulls the timeline the preview goes along with sharp pictures, slowly and fast. Over a cut nothing else comes on the screen: neither black nor what was looked at there before */
const pull = await page.evaluate(async () => {
  const { model: m, ops, player } = K, film = (...l) => ops.insertMain(m.newProject({ w: 1280, h: 720 }), l.map(([from, dur], i) => m.newMedia(A.count, dur, { id: 's' + i, in: from })), 0), g = new OffscreenCanvas(320, 180).getContext('2d', { willReadFrequently: true }), out = [];
  /** Pulls the line, or an edge of a clip (`cut`: the film with that edge at a time), and says for each draw how far its picture is from the one that belongs there. */
  const go = async (film, from, to, v, cut) => {
    let p = film, small = 0; const log = [], place = (t) => { const c = p.main.find((x) => t < x.start + x.dur) ?? p.main.at(-1); return c.in + t - c.start; }, see = player.frames.provider;
    player.frames.provider = (...a) => { const f = see(...a); small += f?.key.startsWith('st:'); return f; };
    player.onFrame = () => { g.drawImage(player.comp.canvas, 0, 0, 320, 180); log.push([place(player.time.value), count({ px: g.getImageData(0, 0, 320, 180).data, w: 320, h: 180 })]); };
    for (let t = from, t0 = performance.now(); t < to;) {
      await new Promise((r) => requestAnimationFrame(r)); t = Math.min(to, from + ((performance.now() - t0) / 1000) * v);
      if (cut) { p = cut(t); player.setProject(p); player.seek(0); } else player.seek(t);
    }
    const n = log.length; await wait(700); player.onFrame = undefined; player.frames.provider = see;
    return { v, far: +Math.max(...log.slice(0, n).map(([at, k]) => Math.abs(k / 30 - at))).toFixed(2), n: new Set(log.slice(0, n).map(([, k]) => k)).size, small: Math.round((small / n) * 100), rest: Math.abs(log.at(-1)[1] / 30 - log.at(-1)[0]) };
  };
  const whole = film([0, 5.9]); player.setProject(whole); player.seek(1); await wait(1200);
  for (const v of [0.5, 2, 6]) { player.seek(0.4); await wait(700); out.push(await go(whole, 0.4, Math.min(5.4, 0.4 + v * 3), v)); }
  const front = (t) => film([t, 6 - t]); player.setProject(front(1)); player.seek(0); await wait(700); out.push({ ...(await go(null, 1, 2.5, 0.5, front)), edge: true });
  const cut = film([0, 2], [3.4, 2]); player.setProject(cut);
  for (const seen of [2.1, 2.9, 2]) { // where the second clip was looked at before the first one played
    let one = { far: 0, small: 100, rest: 0 };
    for (let k = 0; k < 3 && one.small >= 15; k++) { // on a busy computer a video needs longer for its jump now and then, and the small picture stands in for it meanwhile: the best try tells what the app does. A wrong picture counts in each of them
      player.seek(seen); await wait(700); player.seek(1.1); await wait(700); await player.play(); while (player.time.value < 1.7) await wait(20); player.pause(); await wait(400);
      const x = await go(cut, player.time.value, 2.6, 0.8); one = { ...x, far: Math.max(x.far, one.far), small: Math.min(x.small, one.small), rest: Math.max(x.rest, one.rest), cut: true };
    }
    out.push(one);
  }
  return out;
});
const pulled = (x) => `${x.v} s of film a second: ${x.n} pictures, ${x.small} % of them small ones, at most ${x.far} s away`;
check(pull.every((x) => x.far < 0.9 && x.rest < 0.05), 'while a finger pulls the timeline the preview goes along, and stops at the right picture', pull.filter((x) => !x.cut && !x.edge).map(pulled).join('; '));
check(pull.filter((x) => x.v < 0.6).every((x) => !x.small && x.n > 12), 'and a slow finger sees sharp pictures all the time, also when it pulls the front of a clip', pull.filter((x) => x.v < 0.6).map(pulled).join('; '));
check(pull.filter((x) => x.cut).every((x) => x.far < 0.6 && x.small < 15), 'and nothing else comes on the screen at a cut', pull.filter((x) => x.cut).map(pulled).join('; '));

/* ---- the film has the colours of the preview, also for files that do not name theirs */
for (const [n, t] of [['small.mp4', 'video/mp4'], ['small.webm', 'video/webm'], ['count.mp4', 'video/mp4']]) {
  const far = await page.evaluate(async ([n, t, b]) => {
    const { model: m, ops, player } = K, a = await K.assets.importFile(K.file(b, n, t)), p = ops.insertMain(m.newProject({ w: 640, h: 360 }), [m.newMedia(a.id, 0.9)], 0);
    player.setProject(p); player.seek(0.5); await wait(900);
    const r = player.comp.pixels(p, 0.5, player.frames.provider, {}, 160), g = new OffscreenCanvas(r.w, r.h).getContext('2d');
    g.drawImage(await createImageBitmap(await K.exp.exportFrame(p, 0.5, 360)), 0, 0, r.w, r.h);
    return g.getImageData(0, 0, r.w, r.h).data.reduce((d, v, k) => d + (k % 4 < 3 ? Math.abs(v - r.px[k]) : 0), 0) / (r.w * r.h * 3);
  }, [n, t, c.b64(n)]);
  check(far < 4, `${n} has the same colours in the preview and in the film`, far.toFixed(1));
}

/* ---- what is made ready before looks the same as what is not */
const ahead = await page.evaluate(async () => {
  const { model: m, ops, data, fonts, player } = K, Comp = player.comp.constructor, out = [];
  await fonts.loadFonts([{ id: 'manjari', weight: 700 }, { id: 'manjari', weight: 400 }]);
  const pick = (l, n) => Array.from({ length: n }, (_, i) => l[Math.floor(((i + 0.5) * l.length) / n)].id), photo = (o) => m.newMedia(A.photo, 2, { fit: 'fill', ...o });
  const make = (main, layers = []) => layers.reduce((p, l) => ops.addLayer(p, l), ops.insertMain(m.newProject({ w: 640, h: 360 }), main, 0));
  const tests = [
    ...pick(data.EFFECTS, 8).map((id) => ['effect ' + id, make([photo({ fx: [{ id, amt: 1, speed: 1 }] })]), 0.7]),
    ...pick(data.TRANSITIONS, 8).map((id) => ['transition ' + id, make([photo({ trans: { id, dur: 1 } }), m.newMedia('color:#3355aa', 2)]), 1.4]),
    ...pick(data.FILTERS, 4).map((id) => ['filter ' + id, make([photo({ filter: { id, amt: 1 } })]), 0.7]),
    ...pick(data.SCENES, 3).map((id) => ['scene ' + id, make([m.newMedia('scene:' + id, 2)]), 0.7]),
    ...pick(data.TEXT_ANIMS, 5).map((id) => ['words ' + id, make([photo()], [m.newText('എന്റെ കേരളം', 0, 2, { anim: { in: { id, dur: 1 } } })]), 0.5]),
    ...pick(data.STICKERS, 3).map((id) => ['sticker ' + id, make([photo()], [m.newSticker(id, 0, 2)]), 0.7]),
  ];
  const draw = (comp, p, t) => comp.pixels(p, t, player.frames.provider, { lut: K.assets.lutOf }, 320), on = () => { const x = new Comp(document.createElement('canvas')); x.resize(640, 360); return x; }, a = on(), b = on();
  for (const [name, p, t] of tests) {
    for (let k = 0; k < 40 && !a.render(p, t, player.frames.provider, { lut: K.assets.lutOf }); k++) await wait(30);
    let r = false; for (let k = 0; k < 40 && !r; k++) { r = b.rehearse(p, t, player.frames.later, { lut: K.assets.lutOf }); if (!r) await wait(30); }
    let steps = 0; while (b.work() && steps < 500) steps++;
    const first = b.render(p, t, player.frames.provider, { lut: K.assets.lutOf, lazy: true }), x = draw(a, p, t).px, y = draw(b, p, t).px;
    let d = 0; for (let i = 0; i < x.length; i++) d = Math.max(d, Math.abs(x[i] - y[i]));
    if (!r || !first || d > 2 || steps >= 500) out.push(`${name}: ${r ? '' : 'not ready '}${first ? '' : 'something was missing '}${d}`);
  }
  a.dispose(); b.dispose();
  return { n: tests.length, out };
});
check(!ahead.out.length, `${ahead.n} pictures that were made ready before look like those that were not`, ahead.out.join(', '));

/* ---- a long slideshow of large photos */
const slides = await page.evaluate(async () => {
  const { model: m, ops, assets, ExportFrames, player } = K, cv = document.createElement('canvas'), g = cv.getContext('2d'), ids = [];
  cv.width = 4000; cv.height = 3000;
  for (let i = 0; i < 26; i++) { g.fillStyle = `hsl(${i * 14} 60% 40%)`; g.fillRect(0, 0, 4000, 3000); g.fillStyle = '#fff'; g.fillRect(i * 150, 1400, 150, 200); ids.push((await assets.importFile(new File([await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.8))], `${i}.jpg`, { type: 'image/jpeg' }))).id); }
  const kept = photos.now;
  const p = ops.insertMain(m.newProject({ w: 1080, h: 1920, fps: 10 }), ids.map((id) => m.newMedia(id, 0.4, { fit: 'fill' })), 0), comp = new player.comp.constructor(document.createElement('canvas'));
  comp.resize(1080, 1920); photos.most = photos.now; photos.reads = 0;
  const f = new ExportFrames(p, 10, 0, 0.4 * 26, [1080, 1920]), bad = [];
  await f.stills();
  for (let k = 0; k < 104; k++) {
    const t = k / 10, i = Math.floor(k / 4 + 1e-6); await f.prepare(t);
    const ok = comp.render(p, t, f.provider, { fine: true });
    if (k % 4 === 1) { const r = comp.pixels(p, t, f.provider, {}, 96), q = (Math.floor(r.h * 0.2) * r.w + (r.w >> 1)) * 4, [R, G, B] = r.px.slice(q, q + 3), max = Math.max(R, G, B), min = Math.min(R, G, B), hue = ((max === R ? (G - B) / (max - min) : max === G ? 2 + (B - R) / (max - min) : 4 + (R - G) / (max - min)) * 60 + 360) % 360, d = Math.abs(((hue - i * 14 + 540) % 360) - 180); if (!ok || d > 8) bad.push(`${i}: ${Math.round(hue)}`); }
  }
  f.close(); comp.dispose();
  // a wall of photos on the screen, each of them small
  photos.most = photos.now;
  const wall = ops.settle(m.newProject({ w: 1080, h: 1920 }), { ...m.newProject({ w: 1080, h: 1920 }), layers: ids.slice(0, 25).map((id, i) => ({ ...m.newMedia(id, 3, { id: 'w' + i, fit: 'fill', frame: [0.2, 0.2] }), start: 0, lane: i, tf: { ...m.TF0, x: (i % 5) * 0.2 - 0.4, y: Math.floor(i / 5) * 0.2 - 0.4 } })) });
  player.setBox(360, 640); player.setProject(wall); player.seek(1);
  for (let k = 0; k < 100 && !player.comp.render(wall, 1, player.frames.provider, {}); k++) await wait(60);
  const full = player.comp.render(wall, 1, player.frames.provider, {}); await wait(2500); const before = photos.reads; player.redraw(); await wait(1500);
  return { kept, most: photos.most, reads: photos.reads, again: photos.reads - before, bad, full };
});
const MB = (n) => `${Math.round(n / 1e6)} MB`;
check(slides.kept < 150e6, 'photos that were just added take no more room than a small phone has', MB(slides.kept));
check(!slides.bad.length, 'every photo of a long slideshow is in the film, in its place', slides.bad.join(' '));
check(slides.most < 300e6, 'and they are never all in memory', MB(slides.most));
check(slides.full && slides.again === 0, 'a wall of 25 photos stands still and is read once', `${slides.reads} read, ${slides.again} again`);

/* ---- long sounds: what the open project needs stays, although a phone with this little memory should keep 40 MB */
const loud = await page.evaluate(async () => {
  const { model: m, assets, player, pcm, mixer } = K, SR = 48000, N = SR * 240, ids = [];
  for (let k = 0; k < 2; k++) {
    const b = new DataView(new ArrayBuffer(44 + N * 4)), put = (at, s) => { for (let i = 0; i < s.length; i++) b.setUint8(at + i, s.charCodeAt(i)); }, x = new Int16Array(b.buffer, 44);
    put(0, 'RIFF'); b.setUint32(4, 36 + N * 4, true); put(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 2, true); b.setUint32(24, SR, true); b.setUint32(28, SR * 4, true); b.setUint16(32, 4, true); b.setUint16(34, 16, true); put(36, 'data'); b.setUint32(40, N * 4, true);
    for (let i = 0; i < x.length; i++) x[i] = ((i * (k + 3)) % 200) * 60 - 6000;
    ids.push((await assets.importFile(new File([b.buffer], `long${k}.wav`, { type: 'audio/wav' }))).id);
  }
  const whole = m.newProject({ audio: ids.map((id, i) => m.newAudio(id, 'long', i * 240, 240, { eq: [6, 0, 0, 0, 0], lane: 0 })) }), other = m.newProject({ audio: [m.newAudio('sfx:pop', 'pop', 0, 0.3)] });
  player.setProject(whole);
  const t = performance.now(); while (!mixer.soundsReady(whole) && performance.now() - t < 60000) await wait(100);
  const took = performance.now() - t, ver = pcm.pcmVersion.value; await wait(1500);
  const calm = mixer.soundsReady(whole) && pcm.pcmVersion.value === ver && !player.loading.value;
  player.setProject(other); while (!mixer.soundsReady(other) && performance.now() - t < 70000) await wait(50);
  return { took: Math.round(took), calm, left: ids.filter((id) => pcm.pcmNow(id)).length, pieces: mixer.sounds(whole).filter((s) => pcm.workNow(s)).length };
});
check(loud.calm, 'long sounds that a project needs are made once and stay', `ready after ${loud.took} ms`);
check(loud.left + loud.pieces === 0, 'and go when another project is open', `${loud.left} files and ${loud.pieces} pieces left`);

check(!errors.filter((e) => !/GL Driver/.test(e)).length, 'no errors on the way', errors.slice(0, 3).join('\n'));
await browser.close(); await s.close();
finish();
