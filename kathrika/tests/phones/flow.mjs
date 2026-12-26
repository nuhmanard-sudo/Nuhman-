/**
 * What a person does with the finished app, step by step. The same for both kinds of phones: `u` is one of the drivers beside this file.
 * Unlike the tests in ../e2e this uses the real app: its own web view, the phone's keyboard, picker, camera and gallery.
 */
import { zipSync } from 'fflate';

let failed = 0;
export const check = (ok, what, extra = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${extra !== '' ? `  (${extra})` : ''}`); return ok; };
export const failures = () => failed;
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** In the page: where to put the finger for a button, in the phone's own points or in the dots of its screen. */
export const FIND = (sel, text, dots) => { // `text` is all that stands there, or the title of a row that says more below it
  const seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
  const e = [...document.querySelectorAll(sel)].find((x) => seen(x) && (!text || x.textContent.trim() === text || x.getAttribute('aria-label') === text || [...x.querySelectorAll('span')].some((s) => s.textContent.trim() === text || (s.firstChild?.nodeType === 3 && s.firstChild.nodeValue.trim() === text))));
  if (!e) return null;
  e.scrollIntoView({ block: 'nearest', inline: 'center' });
  const r = e.getBoundingClientRect(), k = dots ? devicePixelRatio : 1, v = visualViewport;
  return [(r.left + r.width / 2 - v.offsetLeft) * k, (r.top + r.height / 2 - v.offsetTop) * k];
};
/** A small template, as the app on another phone would send it. */
const sent = () => {
  const clip = (slot, asset) => ({ kind: 'media', id: `m${slot}`, asset, start: slot * 2, dur: 2, lane: 0, in: 0, speed: 1, keepPitch: true, vol: 1, fit: 'fill', tf: { x: 0, y: 0, scale: 1, rot: 0, opacity: 1 }, slot });
  const p = { v: 1, id: 'p1', name: 'Sunset', created: 1, updated: 1, w: 1080, h: 1920, fps: 30, main: [clip(0, 'scene:sunset'), clip(1, 'scene:backwater')], layers: [], audio: [] };
  return zipSync({ 'kathrika.json': new TextEncoder().encode(JSON.stringify({ app: 'kathrika', v: 1, shared: true, projects: [], thumbs: {}, assets: [], fonts: [], templates: [{ id: 't-sunset', name: 'Sunset', by: 'Anu', p }] })) });
};
/** In the page: the next time the app asks for files it gets a photo of twelve colours, as if somebody had chosen it. */
const HANDS_OVER = async () => {
  const c = Object.assign(document.createElement('canvas'), { width: 1200, height: 1600 }), x = c.getContext('2d'), P = HTMLInputElement.prototype, click = P.click;
  for (let i = 0; i < 12; i++) { x.fillStyle = `hsl(${i * 30} 80% 50%)`; x.fillRect((i % 3) * 400, Math.floor(i / 3) * 400, 400, 400); }
  const photo = new File([await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9))], 'colours.jpg', { type: 'image/jpeg' });
  P.click = function () { if (this.type !== 'file') return click.call(this); P.click = click; const d = new DataTransfer(); d.items.add(photo); this.files = d.files; this.dispatchEvent(new Event('change', { bubbles: true })); };
};
/** In the page: where the picture and the clip in the timeline lie on the screen. Of several clips it is the one of which most can be seen. */
const LIES = () => {
  const at = (q) => [...document.querySelectorAll(q)].map((e) => { const r = e.getBoundingClientRect(), x = Math.max(0, r.x), y = Math.max(0, r.y); return [x, y, Math.min(innerWidth, r.right) - x, Math.min(innerHeight, r.bottom) - y]; }).sort((a, b) => b[2] - a[2])[0];
  return { width: innerWidth, parts: [at('.pv-c'), at('.ed .it.m')] };
};
/** In the page: one of each kind of thing that a page can keep a picture in, all of one colour, and who is told when it is gone. Only for the report. */
const KEEPS = async () => {
  const make = () => Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), paint = (c) => { const x = c.getContext('2d'); x.fillStyle = '#e08030'; x.fillRect(0, 0, 64, 64); return c; }, told = [], t0 = performance.now();
  const alone = paint(make()), shown = paint(make()), chip = make(), gl = chip.getContext('webgl2', { preserveDrawingBuffer: true });
  for (const c of [shown, chip]) { c.style.cssText = 'position:fixed;left:-90px;top:0'; document.body.append(c); }
  gl.clearColor(0.88, 0.5, 0.19, 1); gl.clear(gl.COLOR_BUFFER_BIT);
  const heed = (e) => told.push(`${e.type} ${e.target === shown || e.target === chip ? 'here' : `${e.target.width}x${e.target.height}`} ${Math.round(performance.now() - t0)} ms`), kinds = ['contextlost', 'contextrestored', 'webglcontextlost', 'webglcontextrestored'];
  for (const k of kinds) addEventListener(k, heed, true);
  window.keeps = { alone, shown, photo: await createImageBitmap(await new Promise((r) => alone.toBlob(r))), chip, gl, told, end: () => { for (const k of kinds) removeEventListener(k, heed, true); shown.remove(); chip.remove(); } };
};
const KEPT_THEN = () => {
  const { alone, shown, photo, chip, gl, told, end } = window.keeps, x = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
  const see = (src) => { try { x.clearRect(0, 0, 1, 1); x.drawImage(src, 0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data].join() === '0,0,0,0' ? 'empty' : 'still there'; } catch (e) { return String(e); } };
  const l = { 'a decoded photo': see(photo), 'a canvas of its own': see(alone), 'a canvas on the page': see(shown), 'a canvas with a chip': gl.isContextLost() ? 'without its chip' : see(chip), told };
  end(); delete window.keeps; return l;
};
/** In the page: what this phone can do. */
const FACTS = async () => {
  const g = document.createElement('canvas').getContext('webgl2'), d = g?.getExtension('WEBGL_debug_renderer_info');
  const video = async (codec, width, height) => { try { return !!(await VideoEncoder.isConfigSupported({ codec, width, height, framerate: 30, bitrate: 8e6 })).supported; } catch (e) { return String(e).slice(0, 80); } };
  const sound = async () => { try { return !!(await AudioEncoder.isConfigSupported({ codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 2, bitrate: 192000 })).supported; } catch (e) { return String(e).slice(0, 80); } };
  // the app's own files come from a small server inside the app, which does not treat all kinds alike
  const own = async (file, ask) => fetch(new URL(file, document.baseURI), ask).then(async (r) => `${r.status} ${r.type}, ${(await r.arrayBuffer()).byteLength} bytes`, String);
  const inset = (side) => { const e = document.createElement('div'); e.style.cssText = `position:fixed;height:env(safe-area-inset-${side})`; document.body.append(e); const h = e.getBoundingClientRect().height; e.remove(); return h; };
  return {
    browser: navigator.userAgent, screen: [innerWidth, innerHeight, devicePixelRatio], edges: [inset('top'), inset('bottom')], drawing: g ? g.getParameter(d ? d.UNMASKED_RENDERER_WEBGL : g.RENDERER) : 'no WebGL2', points: g?.getParameter(g.MAX_TEXTURE_SIZE),
    h264: [await video('avc1.42001f', 480, 854), await video('avc1.640028', 1080, 1920), await video('avc1.640033', 2160, 3840)], hevc: await video('hvc1.1.6.L120.B0', 1080, 1920), aac: await sound(), cores: navigator.hardwareConcurrency,
    files: { text: await own('data/ml-words.txt'), sound: await own('sounds/pop-1.mp3'), 'sound, as a piece': await own('sounds/pop-1.mp3', { headers: { range: 'bytes=0-' } }) },
  };
};
/**
 * In the page, with a finished film on it: its pictures beside those of the clip that it was made of. For some moments it says how far the two are apart, how far the film is from another
 * moment of the clip, how bright it is, and how much red, green and blue there is in it: 0 is the same or black, 255 the opposite or white. A film that is black or stands still shows at once.
 */
const PICTURES = async (times) => {
  const W = 36, H = 64, c = Object.assign(document.createElement('canvas'), { width: W, height: H }), x = c.getContext('2d', { willReadFrequently: true }), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const ask = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }), db = await ask(indexedDB.open('kathrika', 1)), from = (s) => db.transaction(s).objectStore(s);
  const own = await ask(from('assets').getAll()).then((l) => ask(from('blobs').get(l.find((a) => a.kind === 'video').id))); db.close();
  const stills = async (src) => {
    const v = document.createElement('video'), l = []; v.muted = v.playsInline = true; v.preload = 'auto'; v.src = src; v.load(); // unless it is told to, an iPhone reads no further than how long a video is
    await Promise.race([new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error(`the player says: ${v.error?.code} ${v.error?.message}`)); }), wait(20000).then(() => { throw new Error('the video does not open'); })]);
    await Promise.race([v.play().then(() => v.pause(), () => {}), wait(4000)]); // an iPhone draws nothing of a video that has never played
    for (const t of times) for (let k = 0, d; ; k++) {
      await Promise.race([new Promise((ok) => { v.onseeked = ok; v.currentTime = t + k / 1000; }), wait(8000)]); await wait(250 + k * 1500);
      x.drawImage(v, 0, 0, W, H); d = x.getImageData(0, 0, W, H).data;
      // on a phone with too much to do the player may still show the moment before: it is asked twice more. A film that really stands still looks the same after that too
      if (k < 2 && l.length && d.every((n, i) => n === l.at(-1).d[i])) continue;
      l.push(Object.assign(Array.from({ length: W * H }, (_, i) => d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11), { d, rgb: [0, 1, 2].map((c) => { let s = 0; for (let i = c; i < d.length; i += 4) s += d[i]; return Math.round(s / W / H); }) })); break;
    }
    v.removeAttribute('src'); v.load();
    return l;
  };
  const mean = (l) => Math.round((l.reduce((s, n) => s + n, 0) / l.length) * 10) / 10, apart = (a, b) => mean(a.map((n, i) => Math.abs(n - b[i])));
  const film = await stills(document.querySelector('.xp-v video').src), url = URL.createObjectURL(own), clip = await stills(url); URL.revokeObjectURL(url);
  return times.map((t, i) => ({ t, apart: apart(film[i], clip[i]), other: apart(film[i], clip[(i + 2) % times.length]), bright: mean(film[i]), clip: mean(clip[i]), rgb: film[i].rgb.join() }));
};
/**
 * In the page, for films whose pictures are wrong: what the phone's encoder makes of forty moving fields, drawn by the processor and by the graphics chip, asked in several ways.
 * First how bright the picture is that it is given, then the size of each picture in bytes, with k before those that stand for themselves.
 */
const ENCODES = async (w, h, bitrate) => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)), out = {}, make = () => Object.assign(document.createElement('canvas'), { width: w, height: h });
  const names = ['avc1.640028', 'avc1.4d0028', 'avc1.42e028'], can = await Promise.all(names.map((codec) => VideoEncoder.isConfigSupported({ codec, width: w, height: h, bitrate, framerate: 30 }).then((r) => r.supported, () => false))), codec = names[can.indexOf(true)] ?? names[0];
  const flat = make(), x = flat.getContext('2d'), deep = make(), g = deep.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false });
  const draw = (chip, i) => {
    for (let n = 0; n < 40; n++) {
      const a = ((n * 67 + i * 9) % 100) / 100, b = ((n * 37 + i * 5) % 100) / 100, c = [n / 40, ((n * 7 + i) % 10) / 10, 1 - n / 40], q = [a * w, b * h, w / 7, h / 9].map(Math.round);
      if (chip) { g.enable(g.SCISSOR_TEST); g.scissor(...q); g.clearColor(...c, 1); g.clear(g.COLOR_BUFFER_BIT); } else { x.fillStyle = `rgb(${c.map((v) => v * 255).join()})`; x.fillRect(...q); }
    }
    return chip ? deep : flat;
  };
  for (const [how, chip, more] of [['by the processor', 0, {}], ['by the chip', 1, {}], ['by the chip, live', 1, { latencyMode: 'realtime' }], ['by the chip, constant', 1, { bitrateMode: 'constant' }], ['by the chip, half the bits', 1, { bitrate: bitrate / 2 }]]) {
    const sizes = [], t = performance.now(); let says = '', bright = 0;
    try {
      const e = new VideoEncoder({ output: (k) => sizes.push(`${k.type === 'key' ? 'k' : ''}${k.byteLength}`), error: (y) => { says = String(y); } });
      e.configure({ codec, width: w, height: h, bitrate, framerate: 30, latencyMode: 'quality', avc: { format: 'avc' }, ...more });
      for (let i = 0; i < 16 && !says; i++) {
        const f = new VideoFrame(draw(chip, i), { timestamp: i * 33333, alpha: 'discard' });
        // some browsers cannot hand a picture's points over this way: that is noted, and the encoder is tried all the same
        if (i === 9) try { const all = new Uint8Array(f.allocationSize()); await f.copyTo(all); let s = 0, n = 0; for (let k = 0; k < all.length; k += 997) { s += all[k]; n++; } bright = Math.round(s / n); } catch (y) { bright = `nothing (${String(y).slice(0, 60)})`; }
        e.encode(f, { keyFrame: !(i % 8) }); f.close(); while (e.encodeQueueSize > 3 && performance.now() - t < 20000) await wait(10);
      }
      await Promise.race([e.flush(), wait(20000).then(() => { throw new Error('no answer'); })]); e.close();
    } catch (y) { says ||= String(y); }
    out[how] = `${codec}, ${says || 'fine'}, given ${bright}, ${Math.round(performance.now() - t)} ms: ${sizes.join(' ')}`;
  }
  g.getExtension('WEBGL_lose_context')?.loseContext();
  return out;
};
/** In the page: how large the files are in which the app keeps longer films while they are made and looked at. */
const KEPT = async () => { try { const l = []; for await (const f of (await (await navigator.storage.getDirectory()).getDirectoryHandle('films')).values()) l.push((await f.getFile()).size); return l; } catch (e) { return String(e); } };
/** In the page: what can be done with such a file, step by step and in the way of src/engine/export/filmFile.ts, for a phone on which no film gets one. */
const FILES = async () => {
  const l = [], t0 = performance.now(), note = (x) => l.push(`${x} (${Math.round(performance.now() - t0)} ms)`), wish = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  try {
    const { quota, usage } = (await navigator.storage.estimate?.()) ?? {}; note(`${Math.round(usage / 1e6)} of ${Math.round(quota / 1e6)} MB used`);
    const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('tried', { create: true }), f = await d.getFileHandle('one', { create: true }); note(`a file, writable ${typeof f.createWritable}`);
    if (f.createWritable) { const w = await f.createWritable(); await w.write('1'); await w.close(); note('written'); }
    const file = await f.getFile(); note(`it says "${await file.text()}"`);
    const open = indexedDB.open('tried', 1); open.onupgradeneeded = () => open.result.createObjectStore('s');
    const b = await wish(open), s = (how) => b.transaction('s', how).objectStore('s');
    await wish(s('readwrite').put(file, 'one')); note('stored elsewhere');
    await d.removeEntry('one'); note('the file is gone');
    note(`what was stored says "${await (await wish(s('readonly').get('one'))).text()}"`);
    b.close(); indexedDB.deleteDatabase('tried');
  } catch (e) { note(`${e?.name}: ${e?.message}`); }
  return l.join(', ');
};
/** In the page: keeps what the app notes about things that went wrong and were made good, and hands out what came since the last time. */
const HEAR = () => {
  if (!window.warned) { const w = console.warn.bind(console), l = (window.warned = []); console.warn = (...a) => { l.push(a.map(String).join(' ').slice(0, 300)); w(...a); }; }
  return window.warned.splice(0);
};
/**
 * In the page: keeps from now on what the clock shows while it plays. On a slow machine the tap itself can take longer than the film, so this begins before it.
 * Also counts the pictures that the app takes from a playing video, and when the first of them come: while one is not ready it shows small pictures from the timeline, and the clock runs all the same.
 */
const TIMEKEEPER = () => {
  const l = (window.clockwork = []), t0 = performance.now(), P = WebGL2RenderingContext.prototype, F = P.texImage2D;
  if (window.taken === undefined) P.texImage2D = function (...a) { const x = a.at(-1); if (x instanceof HTMLVideoElement && !x.paused) { window.taken++; if (window.firsts.length < 4) window.firsts.push(performance.now()); } return F.apply(this, a); };
  window.taken = 0; window.firsts = [];
  const f = () => { if (document.querySelector('.tp .play[aria-label="Pause"]')) l.push([performance.now(), document.querySelector('.tm b').textContent]); if (performance.now() - t0 < 120000) requestAnimationFrame(f); };
  requestAnimationFrame(f);
};
/** In the page: how many pictures a second were drawn while it played, whether the clock ran, how many pictures came from the videos, where there are any, and how many ms after the start the first of them. */
const PLAYED = () => {
  const l = window.clockwork, a = l[0], b = l.at(-1), film = [...document.querySelectorAll('video')].some((v) => v.getAttribute('src'));
  return { from: a?.[1] ?? 'nothing', to: b?.[1] ?? 'nothing', pictures: l.length > 1 ? Math.round(((l.length - 1) * 1000) / (b[0] - a[0])) : 0, taken: film ? window.taken : null, firsts: window.firsts.map((t) => Math.round(t - (a?.[0] ?? t))) };
};
/**
 * In the page: how the clock of the app's sound card goes in the first two seconds after the next touch. A phone lets its speaker sleep when nothing was heard for half a minute, and the clock
 * stands while it wakes up. Has to be called once before the app plays anything, to know its sound card, and gives what came of the last touch.
 */
const SPEAKER = () => {
  if (!window.cards) { const A = AudioContext, l = (window.cards = []); window.AudioContext = function (o) { const c = new A(o); if (o?.latencyHint) l.push(c); return c; }; window.AudioContext.prototype = A.prototype; }
  const c = window.cards.at(-1), was = window.woke; window.woke = undefined;
  if (c && !was) addEventListener('pointerdown', () => {
    const t0 = performance.now(), l = [[0, c.currentTime]]; let busy = 0, last = t0;
    const n = setInterval(() => {
      const t = performance.now(); busy = Math.max(busy, t - last); last = t;
      if (c.currentTime !== l.at(-1)[1]) l.push([t - t0, c.currentTime]);
      if (t - t0 < 2000) return;
      clearInterval(n); const [ms, from] = l.slice(1).map((x, i) => [x[0] - l[i][0], l[i][0]]).sort((a, b) => b[0] - a[0])[0] ?? [2000, 0];
      window.woke = `the clock of the sound stood for ${Math.round(ms)} ms at most, from ${Math.round(from)} ms after the touch. The page itself was busy for up to ${Math.round(busy)} ms, and the sound is heard ${Math.round((c.outputLatency || c.baseLatency || 0) * 1000)} ms late`;
    }, 4);
  }, { capture: true, once: true });
  return was;
};
/** In the page: how long the phone's decoder needs for one picture, asked in each way that an app can ask it. `frame` is that picture, in H.264. */
const DECODES = async (frame) => {
  const data = Uint8Array.from(atob(frame), (c) => c.charCodeAt(0)), out = {};
  for (const hardwareAcceleration of ['no-preference', 'prefer-hardware', 'prefer-software']) {
    const config = { codec: 'avc1.42c01f', codedWidth: 480, codedHeight: 854, hardwareAcceleration };
    const can = await VideoDecoder.isConfigSupported(config).then((r) => r.supported, String), t = performance.now();
    out[hardwareAcceleration] = can !== true ? `not possible (${can})` : await new Promise((say) => {
      const d = new VideoDecoder({ output: (f) => { f.close(); say(`${Math.round(performance.now() - t)} ms`); }, error: (e) => say(String(e)) });
      setTimeout(() => say('no answer'), 8000);
      d.configure(config); d.decode(new EncodedVideoChunk({ type: 'key', timestamp: 0, data })); d.flush().catch(() => {});
    });
  }
  return out;
};
/** In the page: remembers the file that the phone hands over, and what was touched, for a tap that does nothing. A busy phone tells the page of a finger later than it came: that is kept too. */
export const WATCH = () => {
  if (window.touched) return;
  window.touched = [];
  document.addEventListener('change', (e) => { const l = [...(e.target.files ?? [])]; window.picked = l[0] ?? window.picked; }, true);
  for (const what of ['pointerdown', 'pointerup', 'pointercancel', 'contextmenu', 'click']) document.addEventListener(what, (e) => window.touched.push([what, String(e.target.closest('[class]')?.className).slice(0, 40), Math.round(performance.now()), Math.round(performance.now() - e.timeStamp), e.isTrusted ? e.pointerId : null]), true);
};
/** In the page: what it was, how long reading and showing it takes, and what the app says about it. */
const PICKED = async () => {
  const f = window.picked, says = [...document.querySelectorAll('.toast, .busy')].map((e) => e.textContent).join(' | ');
  if (!f) return { says, file: 'none came' };
  const timed = (job) => { const t = performance.now(); return Promise.race([job.then((x) => `${x} after ${Math.round(performance.now() - t)} ms`, String), new Promise((r) => setTimeout(() => r('no answer'), 10000))]); };
  const read = await timed(f.arrayBuffer().then((b) => `${b.byteLength} bytes`)), v = document.createElement('video');
  v.muted = v.playsInline = true; v.preload = 'auto';
  const shown = await timed(new Promise((ok, no) => { v.onloadeddata = () => ok('a picture'); v.onerror = () => no(new Error(v.error?.message)); v.src = URL.createObjectURL(f); v.load(); }));
  return { says, name: f.name, type: f.type, size: f.size, read, shown };
};
/** In the page: the files behind the clips of the newest video as the app has stored them, and of a photo its size and the colours of its four quarters. Waits until so many are stored. */
const CAME = async (n) => {
  const ask = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }), db = await ask(indexedDB.open('kathrika', 1)), of = (s) => db.transaction(s).objectStore(s);
  let out = [];
  for (let i = 0; i < 40 && !(out.length === n && out.every((x) => x.size)); i++, await new Promise((r) => setTimeout(r, 500))) {
    const p = (await ask(of('projects').getAll())).sort((a, b) => b.updated - a.updated)[0], all = await ask(of('assets').getAll()); out = [];
    for (const { asset } of p?.main ?? []) { const a = all.find((x) => x.id === asset), file = await ask(of('blobs').get(asset)); out.push({ name: a?.name, kind: a?.kind, type: a?.mime, size: file?.size, file }); }
  }
  db.close();
  return Promise.all(out.map(async ({ file, ...one }) => {
    if (one.kind !== 'image' || !file) return one;
    const b = await createImageBitmap(file).catch((e) => String(e));
    if (typeof b === 'string') return { ...one, picture: b };
    const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = b.width; c.height = b.height; x.drawImage(b, 0, 0);
    return { ...one, picture: `${b.width}x${b.height}`, colours: [[0.2, 0.2], [0.8, 0.2], [0.2, 0.8], [0.8, 0.8]].map(([a, d]) => [...x.getImageData(Math.round(a * b.width), Math.round(d * b.height), 1, 1).data].slice(0, 3)) };
  }));
};
/** The colours of the photo that the test puts on the phone (photo.heic): red and green above, blue and yellow below. */
const QUARTERS = [[214, 40, 40], [40, 170, 70], [40, 80, 210], [240, 200, 40]];
/** In the page: what the app's own gallery may see of the phone, in an app that has one: the Android app. */
const SIGHT = async () => (await window.Capacitor?.Plugins?.KathrikaPhotos?.access?.())?.access ?? '';
/** In the page, with the camera open: how much a recorder writes in two seconds, for each kind of film that it says yes to. */
const FILMS = async () => {
  const s = document.querySelector('.cam video')?.srcObject, out = { picture: s?.getVideoTracks()[0]?.getSettings() };
  for (const type of ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E,opus', 'video/mp4', 'video/webm;codecs=h264,opus', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus']) {
    if (!s || !MediaRecorder.isTypeSupported(type)) { out[type] = 'no'; continue; }
    out[type] = await new Promise((say) => {
      let size = 0;
      try {
        const r = new MediaRecorder(s, { mimeType: type });
        r.ondataavailable = (e) => { size += e.data.size; }; r.onerror = (e) => say(`${e.error?.name}: ${e.error?.message}`.slice(0, 120)); r.onstop = () => say(`${size} bytes`);
        r.start(500); setTimeout(() => { if (r.state !== 'inactive') r.stop(); }, 2000); setTimeout(() => say('no answer'), 6000);
      } catch (e) { say(String(e).slice(0, 120)); }
    });
  }
  return out;
};
/** In the page: rows that scroll and have more to see, whose end is not under its shade. */
const UNSHADED = () => [...document.querySelectorAll('[data-more]')].flatMap((e) => {
  const q = e.getBoundingClientRect(), [l, r] = [...e.querySelectorAll(':scope > .tk > .fd > b')].map((b) => b.getBoundingClientRect()), more = e.dataset.more;
  return !q.width || e.closest('.cam') || !((more.includes('l') && Math.abs(l.left - q.left) > 1.5) || (more.includes('r') && Math.abs(r.right - q.right) > 1.5) || r.height < 10) ? [] : [`${e.className} ${more} ${Math.round(l.left - q.left)} ${Math.round(q.right - r.right)}`];
});
/** In the page: remembers all that the app says for a moment. */
const LISTEN = () => {
  window.said = [];
  // what is on the screen already belongs to the step before: it counts only once it says something else
  window.stale = new Map([...document.querySelectorAll('.toast')].map((e) => [e, e.textContent]));
  window.ears ??= new MutationObserver(() => { for (const e of document.querySelectorAll('.toast')) if (window.stale.get(e) !== e.textContent && window.said.at(-1) !== e.textContent) { window.stale.delete(e); window.said.push(e.textContent); } });
  window.ears.observe(document.body, { childList: true, subtree: true, characterData: true });
};
/** In the page: from now on writes down what the app asks Google's side about ads, and what that answers. False in an app that can have none. */
const GOOGLE = () => {
  const a = window.Capacitor?.Plugins?.KathrikaAds, now = () => Math.round(performance.now());
  if (!a || window.asked) return !!a;
  window.asked = [];
  for (const what of ['look', 'ask', 'begin', 'size', 'banner', 'fetchFull', 'dropFull', 'showFull']) {
    const f = a[what];
    a[what] = async (o) => { const e = { what, ...o, at: now() }; window.asked.push(e); try { return (e.says = await f.call(a, o)); } catch (x) { e.says = String(x?.message ?? x); throw x; } finally { e.took = now() - e.at; } };
  }
  a.addListener('banner', (e) => window.asked.push({ what: e.here ? 'there is a small one' : 'no small one', why: e.why, at: now() }));
  return true;
};
/**
 * In the page: what this build has of ads, as its own side says. One without ad numbers, as the Play Store build until its owner enters them, has none;
 * one with only the number of the ad over the whole screen has no small ones.
 */
const HAS = async () => {
  // no answer is not "no ads": a build with small ads that is taken for one without would be asked to show none. So the words of a refusal, or of the
  // wait that ran out, are handed back in place of an answer
  const s = await Promise.race([window.Capacitor?.Plugins?.KathrikaAds?.look().catch((e) => `it refused: ${e?.message ?? e}`), new Promise((r) => setTimeout(r, 30000, 'no answer in 30 s'))]);
  return s && typeof s === 'object' ? { any: !!s.has, small: !!s.has && s.small !== false } : String(s);
};
/** In the page: the ad over the whole screen that the app has asked for and neither shown nor let go of since. Only such a one can come when a finished film is left. */
const WAITS = () => { const l = window.asked ?? [], i = l.findLastIndex((e) => e.what === 'fetchFull'); return i < 0 || l.slice(i).some((e) => e.what === 'showFull' || e.what === 'dropFull') ? null : l[i]; };
/** In the page: what was written down since the last time. */
const ASKED = () => { const from = window.told ?? 0; window.told = window.asked?.length ?? 0; return (window.asked ?? []).slice(from).map(({ at, took, ...e }) => `${(at / 1000).toFixed(1)} s ${JSON.stringify(e)}${took > 500 ? ` after ${(took / 1000).toFixed(1)} s` : ''}`).join('\n       '); };
/** In the page: the room for the small ad, once it is there. */
const STRIP = () => { const r = document.querySelector('.adr > div')?.getBoundingClientRect(); return r?.height > 10 ? [r.left, r.top, r.width, r.height].map(Math.round) : null; };
const count = (sel) => document.querySelectorAll(sel).length;
/**
 * In the page: how the timeline moves, what is tapped and how long the film plays, from now on. The next call ends that, and tells whether the timeline still glided when "play" was tapped, how much
 * of it was left then, for how many ms the film played, and the rest in words, counted from that tap. In brackets: when the phone says that it was, where the page hears of it much later.
 */
const GLIDE = () => {
  if (window.glide) { const f = window.glide; window.glide = undefined; return f(); }
  const el = document.querySelector('.tl-s'), t0 = performance.now(), slid = [], told = [], KINDS = ['pointerdown', 'pointerup', 'pointercancel', 'click'];
  let played = 0, last = t0, frame = 0;
  const at = () => Math.round(performance.now() - t0), slide = (e) => { if (e.target === el) slid.push([at(), Math.round(el.scrollLeft)]); }, hear = (e) => told.push([at(), e.type, !!e.target.closest?.('.tp'), Math.round(e.timeStamp - t0)]);
  const look = () => { const n = performance.now(); if (document.querySelector('.tp .play[aria-label="Pause"]')) played += n - last; last = n; frame = requestAnimationFrame(look); };
  addEventListener('scroll', slide, true); for (const k of KINDS) addEventListener(k, hear, true); look();
  window.glide = () => {
    cancelAnimationFrame(frame); removeEventListener('scroll', slide, true); for (const k of KINDS) removeEventListener(k, hear, true);
    const tap = told.find(([, k, play]) => k === 'pointerdown' && play)?.[0], before = slid.filter(([t]) => t <= tap), after = slid.filter(([t]) => t > tap && t < tap + 700);
    if (tap === undefined) return { glided: false, played: Math.round(played), says: `no finger came to "play": ${JSON.stringify(told)}` };
    return { glided: tap - (before.at(-1)?.[0] ?? -9999) < 250, left: el.scrollWidth - el.clientWidth - (before.at(-1)?.[1] ?? 0), played: Math.round(played), says: `${told.map(([t, k, , by]) => `${k} ${t - tap}${t - by > 30 ? ` (${by - tap})` : ''}`).join(', ')}; the timeline before it ${before.slice(-6).map(([t, x]) => `${t - tap}: ${x}`).join(', ')}; after it ${after.filter((_, i) => i < 12 || i % 6 === 0).map(([t, x]) => `${t - tap}: ${x}`).join(', ')}` };
  };
};
const there = (sel) => !!document.querySelector(sel);
/** In the page: what can be seen, in words, and how long the page takes to answer and to draw. */
export const SEEN = async () => {
  const words = (sel) => [...document.querySelectorAll(sel)].filter((e) => e.getBoundingClientRect().height).map((e) => (e.innerText || e.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim()).filter(Boolean).join(' | ').slice(0, 300), v = visualViewport, t = performance.now();
  await new Promise((r) => requestAnimationFrame(() => setTimeout(r)));
  return { drawn: `${Math.round(performance.now() - t)} ms`, page: document.querySelector('.hero') ? 'home' : document.querySelector('.ed') ? 'editor' : document.body.innerText.slice(0, 80), clips: document.querySelectorAll('.it').length, tools: words('.tool'), sheet: words('.sheet'), over: words('.veil, .xp, .cam, .toast'), touched: window.touched?.slice(-6).map(([what, on, at, late]) => `${what} on ${on}, ${((performance.now() - at) / 1000).toFixed(1)} s ago${late > 100 ? `, ${(late / 1000).toFixed(1)} s late` : ''}`), field: document.activeElement?.tagName, room: [innerHeight, Math.round(v.height), Math.round(v.offsetTop)] };
};

/** In the page: how many seconds the app found in a work from the internet, once it has stored it. */
const LENGTH = async (src) => { const ask = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }), db = await ask(indexedDB.open('kathrika', 1)), l = await ask(db.transaction('assets').objectStore('assets').getAll()); db.close(); return l.find((a) => a.credit?.src === src)?.dur ?? 0; };
/** Where the song and the small speech model lie that the steps below fetch, as src/data/audio/online.ts and src/engine/recognise/models.ts name them. */
const SONG = 'https://incompetech.com/music/royalty-free/mp3-royaltyfree/Carefree.mp3';
const MODEL = ['shruti.json', 'frontend.onnx', 'encoder.onnx', 'decoder.onnx'].map((f) => `https://huggingface.co/udgamlabs/Shruti-ONNX/resolve/a15d53d46583a36213432797e4f5318d9f552437/ml/onnx-int8/${f}`);
const ACCURATE = ['vocab.txt', 'decoder_joint-model.int8.onnx', 'encoder-model.int8.onnx'].map((f) => `https://huggingface.co/adalat-ai/koyal-ml-120m-1.0-onnx/resolve/ed18dec018d95dd099ce22dbd6e951dd1e28bf55/${f}`);
/**
 * Whether the network is to blame when the app says that something could not be fetched. A site that lets only a few requests through says so itself. Other words that blame the
 * network are only believed when this machine, whose network the simulated phones use, does not get the first byte of those files either: no answer, or one that turns it away.
 * When the site hands them out, or says that they are not there, it was the app: its downloader, its own checks of what came, or the place where it asks.
 */
const network = async (said, files) => {
  if (!/needs the internet|could not be loaded/.test(said)) return { down: /few requests/.test(said), got: '' };
  const l = await Promise.all(files.map((url) => fetch(url, { headers: { range: 'bytes=0-0' }, signal: AbortSignal.timeout(30000) }).then((r) => { void r.body?.cancel(); return r.status; }, (e) => `no answer (${e.cause?.code ?? e.name})`)));
  return { down: l.some((x) => typeof x !== 'number' || x === 403 || x === 429 || x >= 500), got: ` This machine gets from that site: ${[...new Set(l)].join(', ')}` };
};

export async function use(u) {
  const seen = async (why) => console.log(`     ${why}:`, JSON.stringify(await u.run(SEEN).catch((e) => e.message)));
  /** One thing that people do. When it goes wrong the report says what is on the screen, and the next thing is tried all the same. */
  /** A film that the part before gave up waiting for is still being made, and nothing but "Cancel" leads out of that. */
  const calm = async () => { if (!await u.run(there, '.xp-r').catch(() => false)) return; await u.tap('.xp-f .btn', 'Cancel'); await u.until(() => !document.querySelector('.xp-r'), undefined, 60000); };
  const part = async (what, from, f) => {
    const t = Date.now(), was = failed, warned = () => u.run(HEAR).catch(() => []);
    try { await calm(); await from(); await warned(); await f(); } catch (e) {
      check(false, what, e.message.slice(0, 300));
      if (u.gone?.()) throw e;
      await Promise.resolve(u.shot('stuck')).catch(() => {});
      if (u.gone?.()) throw e; // it stands still as a whole
      if (u.why) console.log(u.why());
      if (/page is gone|cannot be reached/.test(e.message)) await u.restart().catch((x) => console.log('     and it does not start again:', x.message)); else await seen('on the screen'); // the rest can be tried all the same
    }
    const l = await warned();
    if (l.length) console.log(`     ${failed > was ? 'the app noted' : 'made good by the app'}:`, l.slice(-8).join(' | '));
    const weight = u.weight?.();
    console.log(`     (${what}: ${Math.round((Date.now() - t) / 1000)} s${weight ? `, ${weight}` : ''})`);
  };
  /** Taps until the next thing is there, as people do, and says so when once was not enough. */
  const open = async (next, sel, text) => {
    for (let i = 1; i < 4; i++) {
      await u.tap(sel, text);
      if (await u.until(there, next, 12000).catch(() => false)) return;
      await seen(`${text ?? sel} was tapped ${i}×, but ${next} is not there`);
    }
    throw new Error(`${text ?? sel} does not open ${next}`);
  };
  /** One step back: the phone's own button where there is one. Waits until something has changed, so that a slow phone is not sent out of the app. */
  const back = async () => {
    const shown = () => u.run(() => ['.hero', '.ed', '.sheet', '.xp', '.cam', '.veil', '.tool', '.gal', '.gal-l', '.gal-p'].map((x) => document.querySelectorAll(x).length).join()), was = await shown();
    if (u.back) await u.back(); else await u.run(() => { history.back(); });
    for (let i = 0; i < 16 && await shown() === was; i++) await sleep(250);
    await sleep(400);
  };
  /** The video of this test, with nothing chosen and nothing open. */
  const editor = async () => {
    if (await u.run(there, '.xp')) await leave(); // something went wrong there
    for (let i = 0; i < 4 && await u.run(there, '.sheet'); i++) await back(); // a list that the step before left open lies over the tools
    for (let i = 0; i < 8 && !await u.run(FIND, '.ed .tool', 'Text'); i++) if (await u.run(there, '.hero')) await open('.ed .it', '.draft .dr-o'); else await back();
  };
  const home = async () => { for (let i = 0; i < 10 && !await u.run(() => !!document.querySelector('.hero') && !document.querySelector('.ed, .cam, .gal')); i++) await back(); };

  await u.until(there, '.hero');
  const facts = await u.run(FACTS);
  console.log(JSON.stringify(facts, null, 1));
  check(!/no WebGL/.test(facts.drawing), 'the app opens and can draw', facts.drawing);
  await u.tap('.brand .seg button', 'മലയാളം'); await u.shot('home-malayalam');
  // a tap can get lost when the phone itself asks something just then, and everything after this looks for English words
  for (let i = 0; i < 5; i++) { await u.tap('.brand .seg button', 'English'); if (await u.until(() => document.documentElement.lang === 'en', undefined, 5000).catch(() => false)) break; console.log('     the app is not in English yet'); }
  await u.shot('home');
  if (u.frame) console.log('     the decoder answers:', JSON.stringify(await u.run(DECODES, u.frame)));

  /** Google's side of the ads. Its views are no part of the page, so the phone itself is asked where they are. Test builds get Google's test ads. */
  const google = { asked: () => u.run(WAITS), note: async () => { const l = await u.run(ASKED).catch((e) => e.message); if (l) console.log(`       ${l}`); } };
  const small = async () => {
    const said = (what) => u.run((w) => window.asked.findLast((e) => e.what === w) ?? null, what), word = () => u.run(() => window.asked.findLast((e) => e.what.endsWith('small one')) ?? null);
    /** The room for the small ad, and what of Google's lies on the phone: in that room, if all is well. */
    const look = async () => { const room = await u.run(STRIP); return [room, room ? await u.ads() : []]; };
    const within = ([room, l]) => { const [x, y, w, h] = room ?? []; return !!room && l.some(({ at: [a, b, c, d] }) => a >= x - 3 && b >= y - 3 && a + c <= x + w + 3 && b + d <= y + h + 3 && c > w / 2); };
    // The app asks for its first ad a moment after its start, and Google's word about that one has mostly come before this test listens. So an ad that is seen to lie there ends the wait as well
    const wait = async (ms) => { for (let i = 0, t0 = Date.now(); Date.now() - t0 < ms && !await word() && !within(await look()); i++) { if (i % 8 === 7 || (await said('ask'))?.took === undefined && await said('ask')) await u.agree?.(); await sleep(1500); } };
    await wait(90000);
    // Neither a word nor a room: Google may have said no before the test listened. The app asks once more when somebody comes back to the first page, a minute after that no at the earliest
    if (!await word() && !await u.run(STRIP)) { await open('.page.set', '.quick button', 'Settings'); await home(); await wait(40000); }
    await sleep(1500); await u.shot('small-ad');
    const [room, l] = await look(), last = await word();
    await google.note();
    if (last?.what === 'no small one') return console.log('     Google has no ad right now, so this was not tried:', last.why);
    const [, y, , h] = room ?? [0, 0, 0, 0], page = await u.run(() => { const r = document.querySelector('.page').getBoundingClientRect(); return [Math.round(r.bottom), innerWidth, innerHeight]; });
    check(within([room, l]), 'a small ad lies in the room that the first page keeps for it', `room ${room}, on the phone ${JSON.stringify(l).slice(0, 400)}`);
    check(room && page[0] <= y - 8 && y + h <= page[2] + 1, 'and covers nothing of the page', `the page ends at ${page[0]}, the ad begins at ${y}, the screen ends at ${page[2]}`);
  };
  /** Leaves the page of a finished film. That is the only moment for an ad over the whole screen. `made`: the film has just been made there, so the app has asked for that ad if it has any. */
  const leave = async (made) => {
    const gone = () => !document.querySelector('.xp'), size = () => u.run(() => [innerWidth, innerHeight].join('×')), was = await size(), ad = await google.asked();
    // an app that has asked for small ads has Google's part awake, and nothing but a fault keeps it from asking for this one. Without small ones the test knows from the build whether it has ads (has, below), but not whether Google's part is awake: so a request that is missing is only noted, also in a build that has only the ad after a film
    const strips = made && !ad ? await u.run(() => window.asked?.some((e) => e.what === 'banner')) : undefined;
    // what the app last asked of the phone's side says whether it never asked for this ad, or asked and let it go again
    if (strips) check(false, 'the app asks for an ad over the whole screen when a film is finished', `it has asked for small ones, but no such ad waits now. The last it asked: ${await u.run(() => (window.asked ?? []).slice(-10).map((e) => `${e.what}${e.says === undefined ? '' : ` → ${JSON.stringify(e.says)}`.slice(0, 80)}`).join(' | ')).catch((e) => e.message)}; the page is ${await u.run(() => (document.hidden ? 'hidden' : 'on the screen')).catch((e) => e.message)}`);
    else if (strips === false) console.log(has?.any && !has.small ? "     this build has only the ad after a film, and the app has not asked Google for it since the test listens. Whether Google's part was awake cannot be seen from here, so this is only noted" : '     the app has asked Google for no ad since the test listens, so none was looked for after the film');
    await u.tap('.xp header .ib');
    // when something went wrong before, the film is not saved, or is still being made. The app does not let it go without a question then
    if (!made && await u.until(() => !document.querySelector('.xp') || !!document.querySelector('.veil .box'), undefined, 4000).catch(() => false) && await u.run(there, '.veil .box .bad')) await u.tap('.veil .box .bad');
    if (!ad?.says?.ready) { if (ad) console.log('     Google has no ad for after the film:', JSON.stringify(ad.says)); return void await u.until(gone, undefined, 6000); }
    const seen = await u.closeAd();
    check(seen.there, 'one ad over the whole screen comes when the finished video is left', seen.says);
    const back = await u.until(gone, undefined, 15000).catch(() => false);
    await sleep(1500); await u.shot('after-the-ad'); await google.note();
    const now = await size();
    check(back && await u.run(there, '.ed') && now === was, 'it can be closed, and then the project is there again and fills the screen', `${now}${now === was ? '' : `, before it ${was}`}`);
    if (!back) await u.tap('.xp header .ib'); // pressed once more it leaves at once
  };
  /** Goes on to change something after a film, which brings no ad, and leaves then. */
  const goOn = async () => {
    await u.tap('.xp-b .tx', 'Change the settings'); await u.until(there, '.xp-t'); await u.tap('.xp header .ib');
    check(await u.until(() => !document.querySelector('.xp'), undefined, 6000).catch(() => false), 'whoever goes on working on it gets no ad');
  };

  // What a build has of ads is asked of the build itself. One without them must show none and keep no room for one, and that is looked at as well
  const ads = await u.run(GOOGLE), said = ads ? await u.run(HAS).catch((e) => e.message) : null, has = said && typeof said === 'object' ? said : null;
  if (ads) check(!!has, "the app's side for ads says what this build has", has ? '' : `${said}, so nothing about ads is looked at`);
  // what the build is meant to have, where whoever starts the test knows it: a test app always has Google's test ads, a store build has none until its owner enters the numbers
  if (u.adsMeant && (has || !ads)) check(u.adsMeant === 'none' ? !has?.any : !!has?.small, `this build has the ads that it is meant to have (${u.adsMeant === 'none' ? 'none' : 'small ones'})`, has ? JSON.stringify(has) : 'this app has no side for ads at all');
  if (has) console.log(`     ads in this build: ${has.small ? 'small ones (whether also one after a film, the build does not say)' : has.any ? 'only the one after a film' : 'none'}`);
  if (has?.small) await part('a small ad on the first page', home, small); // also because Google may have to ask something before all else
  else if (has) await part('no ad on the first page', home, async () => {
    await sleep(4000); await u.shot('no-ad');
    const l = u.ads ? await u.ads() : [], room = await u.run(STRIP);
    check(!room && !l.length, 'a build without small ads shows none on the first page and keeps no room for one', `room ${room}, on the phone ${JSON.stringify(l).slice(0, 300)}`);
  });

  // The Android app shows the phone's photos and videos itself (src/ui/gallery.tsx), once its owner allows that. A build that must not ask for them has "none" there
  const sight = await u.run(SIGHT), own = !!sight && sight !== 'none';
  if (sight) console.log(`     the app's own gallery: ${{ no: 'the phone has not been asked yet', none: 'this build may not have one' }[sight] ?? `may see ${sight}`}`);
  if (u.meant !== undefined) check(own === u.meant, u.meant ? 'this build has a gallery of its own, as it is meant to' : 'this build does not ask for photos and videos, as it is meant to', `the app says "${sight}"`);
  /** Opens it, and says yes when the phone asks. Before that the app has to say what for. True when photos and videos are there. */
  const inside = async () => {
    await open('.gal', '.hero');
    await u.until(there, '.gal-m .btn.pri, .gal .gt img, .gal-m p', 20000).catch(() => {});
    if (await u.run(there, '.gal-m .btn.pri')) {
      const says = await u.run(() => document.querySelector('.gal-m').innerText.replace(/\s+/g, ' ')); await u.shot('gallery-why');
      check(/They stay on the phone/.test(says) && /Phone's gallery/.test(says), 'before the phone asks, the app says what it wants to show, and that there is another way', says);
      await u.tap('.gal-m .btn.pri'); await u.allow('.gal .gt img', 40000);
    }
    return u.until(there, '.gal .gt img', 20000).catch(() => false);
  };
  /** Before something is chosen outside the app: what was chosen and said until then is forgotten. */
  const ready = async () => { await u.run(WATCH); await u.run(LISTEN); await u.run(() => { window.picked = null; }); };
  /** What was chosen there opens in the editor. If not, the report says what the phone gave to the page, and what the app said about it. */
  const opened = async (what, more = async () => {}) => {
    const came = Date.now(), here = await u.until(there, '.ed .it.m', 60000).catch(() => false);
    if (check(here, what, `${((Date.now() - came) / 1000).toFixed(1)} s`)) { await more(); return true; }
    await u.shot('not-opened');
    console.log('     the phone gave:', JSON.stringify(await u.run(PICKED).catch((e) => e.message)), 'and the app said:', JSON.stringify(await u.run(() => window.said).catch((e) => e.message)));
    await seen('on the screen'); if (u.why) console.log(u.why());
    return false;
  };
  /** "New project" with a clip: out of the app's own gallery where it has one, or out of the phone's own picker. */
  const picked = async () => {
    await ready();
    let chosen = false;
    if (own) {
      if (check(await inside(), "the app's own gallery shows the photos and videos of the phone", await u.run(() => (document.querySelector('.gal') ? `${document.querySelectorAll('.gt').length} of them` : 'it is not there')))) {
        await sleep(600);
        if (u.ads && ads) { const l = await u.ads(); check(!l.length && !await u.run(STRIP), 'and no ad lies over them', JSON.stringify(l).slice(0, 300)); }
        await u.tap('.gt-b[aria-label^="Video"]'); await u.shot('gallery');
        chosen = await u.until(there, '.gt.on', 8000).catch(() => false);
        if (chosen) await u.tap('.gal-f .btn.pri');
      }
      check(chosen, 'and a clip can be chosen in it');
    } else {
      chosen = await u.pick('.hero', 'clip.mp4');
      // An iPhone's picker that does not come lies unseen over the page, where no finger reaches anything any more, until the app is closed
      const clear = async () => { if (u.late) { await u.restart(); await u.until(there, '.hero', 40000); } await home(); };
      if (!chosen) { console.log("     the phone's picker did not get anywhere, so it is opened once more"); await clear(); await ready(); chosen = await u.pick('.hero', 'clip.mp4'); if (!chosen && u.late) await clear(); }
      check(chosen, "a clip can be chosen in the phone's own picker");
    }
    return opened('a clip from the phone opens in the editor', async () => console.log('     the page itself gets from that file:', JSON.stringify(await u.run(PICKED).catch((e) => e.message))));
  };
  /** A clip that another app hands over. */
  const handed = async () => {
    if (await u.give('clip.mp4') === false) return void console.log('     (nothing here can hand over a file, so this was not tried)');
    const here = check(await u.until(there, '.ed .it.m', 60000).catch(() => false), 'a video shared from the gallery opens in the app');
    if (!here) await seen('after it was handed over');
    await sleep(1500); await u.shot('shared-in');
    return here;
  };

  await part('a new video', home, async () => {
    if (!(u.late && await handed()) && !await picked()) { await home(); await open('.ed', '.quick button', 'Text video'); } // the other things can be tried without it
    await sleep(1500); await u.shot('editor'); await seen('the editor');
    if (u.ads && await u.run(GOOGLE)) { const l = await u.ads(); check(!l.length && !await u.run(STRIP), 'and there is no ad while somebody edits', JSON.stringify(l).slice(0, 300)); }
  });

  await part("words, with the phone's keyboard and the one that turns English letters into Malayalam", editor, async () => {
    // the page marks itself when it knows of a keyboard, which can take a while on a slow machine. Without one the check fails: any field is above a keyboard that is not there, so nothing would have been tried
    const keys = (ms) => u.until(() => document.body.classList.contains('kb'), undefined, ms).catch(() => false);
    await open('.sheet textarea', '.ed .tool', 'Text'); await u.tap('.sheet .seg button', 'Phone keyboard');
    // it comes by itself, and moves everything up as it does: a finger on its way to the field would land beside it
    await keys(6000); await sleep(800); await u.tap('.sheet textarea');
    if (!await keys(8000)) { await u.tap('.sheet textarea'); await keys(8000); } // the phone itself may have asked something just then
    await sleep(1500);
    const room = await u.run(() => { const r = document.querySelector('.sheet textarea').getBoundingClientRect(), v = visualViewport; return { bottom: Math.round(r.bottom), seen: Math.round(v.offsetTop + v.height), page: innerHeight, open: document.body.classList.contains('kb') }; });
    await u.shot('keyboard');
    check(room.open && room.bottom <= room.seen + 1, 'the words stay above the keyboard', `${room.open ? '' : 'the page knows of no keyboard: '}${JSON.stringify(room)}`);
    await u.tap('.sheet .seg button', 'Manglish'); await u.tap('.sheet textarea');
    // on a slow machine the letters arrive one by one for a long while after they were sent: the field is read when the last word is there, or when nothing has come for a long time
    const typed = async () => { await u.type('ente keralam '); return u.until(() => /കേരളം/.test(document.querySelector('.sheet textarea')?.value ?? ''), undefined, 45000).catch(() => false); }, before = u.boxes?.() ?? 0;
    if (!await typed() && (u.boxes?.() ?? 0) > before) {
      console.log('     the phone said that something does not respond, and took the letters: they are typed once more');
      await u.run(() => { const e = document.querySelector('.sheet textarea'); e.value = ''; e.dispatchEvent(new Event('input', { bubbles: true })); });
      await u.tap('.sheet textarea'); await typed();
    }
    await sleep(1500);
    const words = await u.run(() => document.querySelector('.sheet textarea').value.trim());
    await u.shot('malayalam');
    check(/എന്റെ കേരളം/.test(words), 'English letters become Malayalam', words);
    if (u.back) {
      for (let i = 0; i < 3 && await u.run(there, '.sheet'); i++) { await u.back(); await sleep(900); }
      check(await u.run(there, '.ed') && !await u.run(there, '.sheet'), "the phone's back button closes the open tool, and the video stays");
    } else await u.tap('.sheet header .ok');
  });

  /** Back to the beginning of the film. */
  const begin = async () => { await u.run(() => { document.querySelector('.tl-s').scrollLeft = 0; }); await sleep(900); };
  /** Plays what is open from its beginning until the clock has moved and a video in it as well, and stops it again. On a slow phone that may be shortly before its end. */
  const plays = async (what, shot) => {
    await begin(); await u.run(TIMEKEEPER); await u.tap('.tp .play');
    const fine = (p) => p.from !== p.to && (p.taken ?? 9) > 2;
    // the clock shows whole seconds, and on a slow machine the film may have begun only just now
    let play; for (let i = 0; i < 8 && !(i && fine(play)); i++) {
      if (i && play.from !== play.to && !await u.run(there, '.tp .play[aria-label="Pause"]')) await u.tap('.tp .play'); // it is over, and too little of the video was seen
      await sleep(2900); play = await u.run(PLAYED);
    }
    if (shot) await u.shot(shot);
    check(fine(play), what, `${play.from} to ${play.to}, ${play.pictures} pictures a second${play.taken === null ? '' : `, ${play.taken} in all from the video, the first after ${play.firsts.join(', ')} ms`}`);
    if (await u.run(there, '.tp .play[aria-label="Pause"]')) await u.tap('.tp .play');
  };
  await part('playing', editor, async () => {
    await u.run(SPEAKER); await plays('it plays', 'playing');
    // as after a while of editing: the phone has let its speaker sleep
    await sleep(36000); await u.run(SPEAKER); await plays('it plays again after half a minute of silence');
    console.log('      ', await u.run(SPEAKER) ?? 'nothing is known about the clock of the sound');
  });
  // everybody does this: a flick to get somewhere, and "play" at once
  if (u.flick) await part('"play" while the timeline still glides after a flick', editor, async () => {
    // a slow phone may take longer from the flick to the tap than the timeline glides, or be at the end of the film by then
    let r; for (let i = 0; i < 4 && !(r?.glided && (r.played > 700 || r.left > 100)); i++) {
      if (r) console.log(`     ${r.glided ? 'the film was nearly over' : 'the timeline stood already'} when "play" was tapped:`, r.says);
      await begin();
      const [x, y] = await u.spot('.tl-s'), to = await u.spot('.tp .play');
      await u.run(GLIDE); await u.flick([x * 1.6, y], [x * 1.25, y], to); await sleep(3500); r = await u.run(GLIDE);
      if (await u.run(there, '.tp .play[aria-label="Pause"]')) await u.tap('.tp .play');
    }
    check(r.played > 700 || (r.glided && r.left <= 100), 'it plays with one tap', `for ${r.played} ms${r.glided ? '' : ', but the timeline stood already'}. ${r.says}`);
    // where the phone's own word about a tap comes late, the page knows it by the finger that it names. An iPhone needs none of that
    const [all, none] = await u.run(() => { const l = window.touched, own = l.filter(([what, , , , id]) => what === 'click' && id !== null); return [own.length, own.filter(([, , , , id]) => !l.some(([what, , , , x]) => what === 'pointerdown' && x === id)).length]; }), says = `${none} of ${all} clicks name no finger`;
    if (u.behind) check(all && !none, 'the phone says of each of its clicks which finger it was', says); else console.log(`     ${says}`);
  });

  /** Whether the finished film shows what it should. */
  const right = async (what) => {
    const l = await u.run(PICTURES, [0.5, 1.5, 2.5, 3.5, 4.5, 5.5]).catch((e) => `could not be looked at: ${String(e?.message || e?.stack || e).slice(0, 300)}`), fine = Array.isArray(l) && l.every((p) => p.apart < 30 && p.apart < p.other);
    check(fine, `the pictures in ${what} are right`, Array.isArray(l) ? l.map((p) => `${p.t} s: ${p.apart} apart, ${p.other} from another moment, bright ${p.bright} (the clip ${p.clip}), red, green, blue ${p.rgb}`).join(' | ') : l);
    console.log('     that film:', JSON.stringify(await u.look?.()));
    if (!fine) for (const [how, says] of Object.entries(await u.run(ENCODES, 1080, 1920, 11.8e6).catch((e) => ({ 'the trial': e.message })))) console.log(`     the encoder, ${how}: ${says}`);
  };
  /** How long a film from the phone's gallery is, in seconds. */
  const lasts = (file) => +(/duration=(\d+)/.exec(file)?.[1] / 1000 || /([\d.]+) s,/.exec(file)?.[1] || 0);
  /** The button that puts a film into the phone's gallery. The phone may ask first, and one that is very busy asks minutes after the tap: `until` answers it then. */
  const saved = async () => { await u.tap('.xp-a .btn.pri'); await u.allow?.(); return check(await u.until(() => document.querySelector('.xp-a .btn.pri')?.textContent === 'Saved', undefined, u.late ? 240000 : 40000).catch(() => false), 'the app says it is saved'); };
  let long = 0, took = '';
  await part("a finished video in the phone's gallery", editor, async () => {
    await open('.xp', '.top .btn.pri'); await u.tap('.xp .seg button', '480p').catch(() => {}); await u.shot('export');
    const t0 = Date.now();
    await u.tap('.xp-f .btn.pri');
    if (u.behind) await u.allow('.xp-a', 9000); // the first time Android asks whether the app may show messages
    else await sleep(3000);
    await u.shot('exporting');
    for (let i = 0; i < 16 && !await u.until(there, '.xp-a, .xp-e', 30000).catch(() => false); i++) await seen(`after ${Math.round((Date.now() - t0) / 1000)} s`);
    const made = await u.run(() => (document.querySelector('.xp-a') ? document.querySelector('.xp-b .hint').textContent : '')), bad = made ? '' : await u.run(() => document.querySelector('.xp-e')?.textContent ?? '');
    took = `${Math.round((Date.now() - t0) / 1000)} s`;
    if (!check(!!made, 'the video is made', `${made || bad}, ${took}`)) return;
    await sleep(1200); await u.shot('exported');
    await saved(); await sleep(800); await u.shot('saved');
    const file = await u.gallery();
    long = lasts(file);
    check(!!file, 'and the phone has it', file);
    await right('it');
    if (u.shared) { await u.tap('.xp-a .btn', 'Share'); await sleep(2500); await u.shot('share'); check(await u.shared(), 'the list of apps to share with opens'); }
    await leave(true); await sleep(500);
  });

  /** A film with so many bytes that the app writes it into a file of its own while it is made. */
  const larger = async () => { await open('.xp', '.top .btn.pri'); await u.tap('.xp .seg button', '1080p').catch(() => {}); await u.tap('.xp .seg button', 'Best').catch(() => {}); };
  const lies = async () => { const l = await u.run(KEPT); if (!check(l.length === 1 && l[0] > 1e5, 'a longer film lies in a file of its own', JSON.stringify(l))) console.log('     its files:', await u.run(FILES).catch((e) => String(e?.message || e))); };
  const goes = async () => { await sleep(1500); const l = await u.run(KEPT); check(Array.isArray(l) && !l.length, 'which goes when nobody needs it any more', JSON.stringify(l)); };

  if (u.behind) await part('an export behind another app', editor, async () => {
    const b = u.behind, had = (await b.films()).length, t0 = Date.now(), since = () => `${Math.round((Date.now() - t0) / 1000)} s`;
    await larger();
    await u.tap('.xp-f .btn.pri'); await u.until(there, '.xp-r, .xp-a'); await sleep(1000);
    const from = await u.run(() => document.querySelector('.xp-r > b')?.textContent ?? 'ready');
    await b.leave(); await sleep(1500);
    let now = await b.said();
    const first = JSON.stringify(now), steps = [];
    await u.shot('behind');
    check(await b.left() && now.messages.some((m) => m.title === (now.works ? 'Making your video' : 'Your video is ready')), 'while another app is open the phone shows what this one does', `${from} when it was left, then ${first}`);
    const ready = () => now.messages.find((m) => m.title === 'Your video is ready');
    for (; !ready() && Date.now() - t0 < 420000; now = await b.said()) { const d = now.messages[0]?.done; if (d >= 0 && d !== steps.at(-1)) steps.push(d); await sleep(1200); }
    check(!!ready() && (steps.length > 1 || Date.now() - t0 < 12000) && steps.every((d, i) => !i || d > steps[i - 1]), 'it goes on there, and the phone says when it is ready', `${since()}, a small one with the app on the screen took ${took}: ${steps.join(' ')} % ${JSON.stringify(now)}`);
    const l = await b.films();
    check(l.length === had + 1 && long > 0 && Math.abs(lasts(l[0]) - long) < 0.2, 'the whole film is in the gallery by then', l[0]);
    await b.open('Your video is ready');
    check(!await b.left() && await u.until(() => document.querySelector('.xp-a .btn.pri')?.textContent === 'Saved', undefined, 20000).catch(() => false), 'a tap on that message leads back to it');
    await u.shot('back'); now = await b.said();
    check(!now.works && !now.messages.length, 'and nothing is left of the messages', JSON.stringify(now));
    await right('the film that was made behind another app'); await lies(); await goOn(); await goes();
  });

  if (u.away) await part('an export with another app in between', editor, async () => {
    const at = () => u.run(() => document.querySelector('.xp-r > b')?.textContent ?? 'ready'), t0 = Date.now();
    await larger();
    await u.tap('.xp-f .btn.pri'); await u.until(there, '.xp-r, .xp-a'); await sleep(1500);
    const was = await at(); await u.away(8); const then = await at();
    await u.shot('back');
    for (let i = 0; i < 10 && !await u.until(there, '.xp-a, .xp-e', 30000).catch(() => false); i++) await seen(`after ${Math.round((Date.now() - t0) / 1000)} s`);
    const made = await u.run(() => (document.querySelector('.xp-a') ? document.querySelector('.xp-b .hint').textContent : document.querySelector('.xp-e')?.textContent ?? ''));
    if (!check(await u.run(there, '.xp-a'), 'an export goes on when the app is back', `${was} when it was left, ${then} after 8 s in another app, ${made}, ${Math.round((Date.now() - t0) / 1000)} s`)) return;
    await saved(); await sleep(800);
    const file = await u.gallery();
    check(long > 0 && Math.abs(lasts(file) - long) < 0.2, 'and nothing is missing in the film', file || 'the phone has no new film');
    await right('the film that waited for the app'); await lies(); await goOn(); await goes();
  });

  await part('a background taken away', editor, async () => {
    const shades = await u.run(UNSHADED), rows = await u.run(count, '[data-more]');
    check(rows > 0 && !shades.length, 'rows of buttons fade where they go on', shades.join(' | ') || rows);
    await u.tap('.ed .it.m'); await open('.sheet .five', '.ed .tool', 'Remove background'); await u.run(LISTEN);
    const t0 = Date.now(), took = () => `${Math.round((Date.now() - t0) / 1000)} s`;
    await u.tap('.sheet .five .cell', 'Object');
    // it is in the project as soon as something was found, and goes on quietly from there
    const found = await u.until(there, '.it.m .sg', 120000).catch(() => false);
    check(found, 'the phone finds what stands out in a video', `${took()}${found ? '' : `, it says: ${await u.run(() => window.said.join(' | '))}`}`);
    let told = Date.now();
    for (; found && Date.now() - t0 < 900000; await sleep(1500)) {
      const now = await u.run(() => document.querySelector('.cutp b')?.textContent ?? '');
      if (!now) break;
      if (Date.now() - told > 20000) { console.log(`     after ${took()}: ${now}`); told = Date.now(); }
    }
    const said = await u.run(() => window.said.join(' | '));
    await u.shot('cut-out');
    if (found) check(!await u.run(there, '.cutp') && !said, 'and takes away the background of all of it', `${took()}${said ? `, it says: ${said}` : ''}`);
    await u.tap('.sheet header .ok');
  });

  await part('a recorded sound', editor, async () => {
    await open('.sheet .snd', '.ed .tool', 'Sound'); await u.tap('.sheet .chips button', 'Sound effects'); await u.tap('.sheet .chips button', 'Nature'); await u.run(LISTEN); await sleep(800);
    await u.tap('.sheet .snd .add', 'Add: Campfire');
    const added = await u.until(there, '.it.k-audio', 20000).catch(() => false); await sleep(2500);
    const said = await u.run(() => window.said.join(' | '));
    check(added && !said, 'a recorded sound goes into the video', said);
    await u.shot('sound');
  });

  // "Files" in the list for adding opens Android's file browser, where every folder of the phone is: the way that is there on every phone
  if (u.elsewhere) await part('the file browser', editor, async () => {
    await open('.sheet .from', '.plus');
    const where = await u.elsewhere('.sheet .from .btn', 'Files');
    check(/documentsui/i.test(where), 'Files opens the file browser of the phone', where);
    check(await u.until(there, '.sheet .from', 8000).catch(() => false), 'and the way back leads to where it was');
  });

  // The music of the online library lies on a site that does not let pages read its files, so in the apps the phone's own downloader fetches it.
  // No browser on a computer has that downloader. Whether the site can be reached from this machine has nothing to do with the app, so that alone is only noted
  if (await u.run(() => !!window.Capacitor?.isNativePlatform?.())) await part('a song from the internet', editor, async () => {
    await open('.sheet .snd', '.ed .tool', 'Sound'); await u.tap('.sheet .chips button', 'Music'); await u.tap('.sheet .chips button', 'Happy'); await u.until(there, '.sheet .snd .add[aria-label="Add: Carefree"]', 20000);
    const before = await u.run(count, '.it.k-audio'), t0 = Date.now(), since = () => `${Math.round((Date.now() - t0) / 1000)} s`;
    await u.run(LISTEN); await u.tap('.sheet .snd .add', 'Add: Carefree');
    let said = '', added = false;
    for (; Date.now() - t0 < 180000 && !added && !said; await sleep(1000)) {
      added = await u.run(count, '.it.k-audio') > before;
      said = await u.run(() => window.said.find((x) => /needs the internet|could not be loaded|few requests|may not load|not enough/.test(x)) ?? ''); // also when it has gone again by now
    }
    await sleep(1500); await u.shot('song');
    const kept = added ? await u.run(() => { const e = [...document.querySelectorAll('.it.k-audio')].at(-1); return `${e.textContent.trim().slice(0, 40)}, ${Math.round(e.getBoundingClientRect().width)} points wide`; }) : '', net = await network(added ? '' : said, [SONG]);
    // the list of the music gives 205 seconds for this song. One that came only in part is shorter, and goes into the video all the same
    const secs = added ? await u.until(LENGTH, SONG, 20000).catch(() => 0) : 0;
    if (net.down) console.log(`     the song could not be fetched from here (${since()}): ${said}${net.got}`);
    else check(added && Math.abs(secs - 205) < 3, 'a song from the internet goes into the video', `${kept ? `${kept}, ${secs ? `${secs.toFixed(1)} s of it are on the phone` : 'and the app has stored nothing of it'}` : said || 'nothing happened'}${net.got} (${since()})`);
  });

  // The small speech model is fetched from where it lives, and listens to the clip. Where the test's machine has a voice, somebody talks in the clip
  // (tests/phones/clip.mjs), and words of that must be written down. Without a voice the clip has a tone, and what counts is that a phone gets that far.
  // Whether the site can be reached from this machine has nothing to do with the app, so that alone is only noted
  /** Chooses a kind of captions from speech, lets its model be fetched and listen, and gives back what the app said in the end. */
  const hearWith = async (row, shot, ms = 600000) => {
    await open('.sheet', '.ed .tool', 'Captions'); await open('.hear', '.sheet .pill', 'From the speech'); await u.shot(shot);
    // the row has to be the chosen one before the button is pressed: after a tap that got lost the row of the last time would stay, and its model would listen
    const chosen = (r) => [...document.querySelectorAll('.hear .li[aria-checked="true"] span')].some((s) => s.firstChild?.nodeValue?.trim() === r);
    for (let i = 0; i < 3 && !await u.run(chosen, row); i++) { await u.tap('.hear .li', row); await sleep(300); }
    if (!await u.run(chosen, row)) throw new Error(`${row} is not the chosen row after three taps`);
    const t0 = Date.now(), since = () => `${Math.round((Date.now() - t0) / 1000)} s`, words = () => u.run(() => [...document.querySelectorAll('.it')].map((e) => e.textContent.replace(/\s+/g, ' ').trim())), before = await words();
    await u.run(LISTEN); await u.tap('.hear .btn.pri');
    let said = '', lost = 0;
    for (let told = Date.now(), was = ''; Date.now() - t0 < ms && !said; await sleep(1200)) {
      // the good end stays on the screen for two seconds only, so it is taken from what was said meanwhile. A page that is gone, or stands still, ends
      // the step at its second question without an answer: asking it on for minutes would only print what was on the screen before
      const now = await u.run(() => ({ going: (document.querySelector('.hear-n')?.innerText ?? '').replace(/\s+/g, ' ').replace(/ Stop$/, ''), toast: window.said.find((x) => /Lines added|No speech|could not|needs the internet|few requests|may not load|not enough/.test(x)) ?? '' })).then((x) => { lost = 0; return x; }, (e) => { if (/page is gone|stands still/.test(e.message) && ++lost > 1) throw e; return { going: was, toast: '' }; });
      if (now.toast) said = now.toast;
      else if (now.going.replace(/ \d+%/, '') !== was.replace(/ \d+%/, '') || Date.now() - told > 30000) { console.log(`     after ${since()}: ${now.going || 'nothing on the screen'}`); told = Date.now(); was = now.going; }
    }
    await u.shot(`${shot}-heard`);
    return { said, since, words, before };
  };
  await part('captions from speech', editor, async () => {
    const { said, since, words, before } = await hearWith('Malayalam, small', 'speech');
    const net = await network(said, MODEL);
    if (net.down) console.log(`     the model could not be fetched from here (${since()}): ${said}${net.got}`);
    else check(/^Lines added: \d+$|^No speech was found/.test(said), 'the phone fetches a speech model and lets it listen', `${said || 'it said nothing'}${net.got} (${since()})`);
    if (!net.down && u.spoken && /^(Lines added|No speech)/.test(said)) {
      await sleep(1500);
      const lines = (await words()).filter((x) => !before.includes(x));
      check(u.spoken.test(lines.join(' ')), 'and writes down words that are said in the clip', lines.join(' | ') || said);
    }
  });

  // with a project open, as when a phone needs the memory for something else
  await part('the app closed and opened again', home, async () => {
    await sleep(800); await u.shot('drafts');
    const before = await u.run(count, '.draft');
    await open('.ed .it.m', '.draft .dr-o'); await sleep(2500);
    await u.restart(); await u.until(there, '.hero', 40000); await u.until(there, '.draft', 15000).catch(() => {});
    check(before >= 1 && await u.run(count, '.draft') === before, 'drafts are there after the app was closed', before);
    check(await u.until(there, '.back .dr-t img', 10000).catch(() => false), 'and it offers to go on where it was', await u.run(() => document.querySelector('.back')?.textContent ?? 'no card')); await u.shot('go-on');
    await open('.ed .it.m', '.bk-o'); await sleep(2000); await u.shot('opened-again');
    check(await u.run(() => [...document.querySelectorAll('.it')].some((e) => /കേരളം/.test(e.textContent))), 'with its words');
  });

  await part('the report of a problem', home, async () => {
    const ads = await u.run(GOOGLE);
    if (ads && has?.small) await u.until(STRIP, undefined, 40000).catch(() => {}); // they come again after a start
    if (ads) await google.note();
    await open('.page.set', '.quick button', 'Settings'); await open('.rep .btn.pri:not([disabled])', '.li', 'Report a problem'); await u.shot('report');
    const text = await u.run(() => document.querySelector('.rep pre').textContent);
    console.log(text.replace(/^/gm, '     | '));
    check(/^Kathrika \d/.test(text) && /480p \d+, \d+ s long, made in/.test(text) && (!u.closings || /Closed by the phone\n( {2}.*\n)*? {2}\d.*by the person/.test(text)), 'a report of a problem says what the app and the phone know');
    const room = /^Storage.*/m.exec(text)?.[0] ?? '';
    if (await u.run(() => !!window.Capacitor?.isNativePlatform?.())) check(/\b(?!0\.0 GB)\d+\.\d GB of \d+\.\d GB free on the phone/.test(room), 'and how much room there is', room);
    // Chrome once took it for 4 GB when a film's file had gone, and stored nothing any more
    check(/^Storage 0\.\d GB/.test(room) && !/no room/.test(room), 'the browser does not believe that more is stored than there is', room);
    // on a slow network Google has not answered yet at times, or its part has not even started: the report says that then with the reason, and not nothing
    if (ads && has?.small) check(/^Ads: (on; small ones: (shown|none|asked for, no answer yet)|not started(;| \().+)/m.test(text), 'and how it went with the ads', /^Ads.*/m.exec(text)?.[0] ?? 'not a word');
    else if (ads && has?.any) check(/^Ads: .*small ones: no number in this build/m.test(text), 'and that this build has no small ads', /^Ads.*/m.exec(text)?.[0] ?? 'not a word');
    else if (ads && has) check(!/^Ads:/m.test(text), 'and nothing about ads, of which this build has none', /^Ads.*/m.exec(text)?.[0]);
    if (u.elsewhere) check(u.ownGallery ? new RegExp(`^Photos and videos: ${own ? "the app's own gallery, which may see all of them; otherwise " : ''}${u.ownGallery.replaceAll('.', '\\.')}, asked for files; of `, 'm').test(text) : /^Photos and videos: \S/m.test(text), 'and where photos and videos come from on this phone', /^Photos and videos.*/m.exec(text)?.[0] ?? 'not a word');
  });

  // everything that moves in it has to be drawn
  await part('a ready template', home, async () => {
    await u.run(WATCH); await u.tap('.tstrip .tcard');
    const opened = check(await u.until(there, '.tview', 10000).catch(() => false), 'a ready template opens');
    await sleep(4000); await u.shot('template'); await seen('the template');
    // the line under its picture shows how far it has played
    if (opened) check(await u.until(() => parseFloat(document.querySelector('.tview .tbar i')?.style.width) > 0, undefined, 15000).catch(() => false), 'and plays');
  });

  // the phones themselves tell a tap from a finger that stays, each in its own way
  if (u.hold) await part('press and hold', home, async () => {
    const kept = (yes) => u.until((yes) => !!document.querySelector('.tstrip .tcard .cell-s') === yes, yes, 8000).catch(() => false);
    await u.run(WATCH); await u.hold('.tstrip .tcard'); const on = await kept(true); await u.shot('favourite'); if (!on) await seen('after a finger that stayed');
    check(on && !await u.run(there, '.tview'), 'a finger that stays on a template makes it a favourite, and does not open it');
    await u.hold('.tstrip .tcard'); check(await kept(false) && !await u.run(there, '.tview'), 'and the same once more takes that back');
  });

  if (u.give && !u.late) await part('"Share" in the gallery, with this app chosen', home, handed);

  if (u.give) await part('a template that somebody sent', home, async () => {
    if (await u.give('Sunset by Anu.zip', sent()) === false) return console.log('     (nothing here can hand over a file, so this was not tried)');
    const opened = await u.until(there, '.tview', 60000).catch(() => false);
    if (!opened) console.log('     the page says:', JSON.stringify(await u.run(() => document.querySelector('.toast, .box')?.textContent ?? '')));
    check(opened, 'a template that somebody sent opens in the app', opened ? await u.run(() => document.querySelector('.tview .top b').innerText.replaceAll('\n', ' / ')) : ''); await sleep(1500); await u.shot('sent-template');
  });

  if (u.late) await part("the phone's own picker", home, async () => { if (await picked()) { await sleep(1500); await u.shot('from-the-picker'); } });

  if (u.films) await part('the camera', home, async () => {
    await u.tap('.quick button', 'Camera'); await u.allow?.('.cam-go:not([disabled]), .cam-e', 40000);
    const ready = await u.until(there, '.cam-go:not([disabled])', 10000).catch(() => false);
    await sleep(1500); await u.shot('camera');
    if (!check(ready, 'the camera opens inside the app')) {
      console.log('     what the page may use:', JSON.stringify(await u.run(async () => ({ devices: (await navigator.mediaDevices.enumerateDevices()).map((d) => d.kind), camera: await navigator.permissions.query({ name: 'camera' }).then((r) => r.state, String), said: document.querySelector('.cam-e')?.textContent })).catch((e) => e.message)));
      return void await seen('the camera');
    }
    await u.run(WATCH); await open('.cam-r', '.cam-go'); await sleep(3500); await open('.cam-ok', '.cam-go');
    const filmed = await u.until(there, '.cam-ok:not([disabled])', 30000).catch(() => false);
    if (!filmed) console.log('     what it can film:', JSON.stringify(await u.run(FILMS).catch((e) => e.message)));
    check(filmed, 'and films'); await u.shot('filmed');
    await u.tap('.cam-ok'); check(await u.until(there, '.ed .it.m', 20000).catch(() => false), 'the recording opens in the editor'); await sleep(1500); await u.shot('recording');
  });

  /** Where photos and videos come from: the settings have that. */
  const from = async (where) => { await open('.page.set', '.quick button', 'Settings'); await u.tap('.seg button', where); await sleep(500); await u.shot('setting'); await home(); };

  // several at once, and in the order in which they were tapped. One of them is a photo as newer phones write them, which web views cannot show: the app makes it anew (Shown.java)
  let made = 0; // films that the app itself has put into the phone's gallery by then: those it always may see
  if (own && u.photo) await part("two from the app's own gallery", home, async () => {
    if (!check(await u.photo('leaf.heic'), 'the phone lists a new photo')) return;
    check(await inside(), 'once allowed, the gallery opens at once');
    const phone = await u.lists(), camera = (await u.lists('DCIM/Camera')).length, app = await u.run(async () => (await window.Capacitor.Plugins.KathrikaPhotos.list({ kinds: 'all', folder: '', from: 0, count: 500 })).ids);
    check(phone.length > 1 && app.join() === phone.slice(0, 500).join() && await u.until((n) => document.querySelectorAll('.gt').length >= n, Math.min(phone.length, 12), 8000).catch(() => false), 'it shows what is on the phone, the newest first', `the phone: ${phone.slice(0, 40).join(' ')}, the app: ${app.slice(0, 40).join(' ')}`);
    await u.tap('.gal-t'); await u.until(there, '.gal-r + .gal-r', 10000).catch(() => {}); await sleep(600); await u.shot('gallery-folders');
    const rows = await u.run(() => [...document.querySelectorAll('.gal-r')].map((e) => e.innerText.replace(/\s+/g, ' ').trim()));
    made = Number(rows.find((r) => /^Kathrika \d+$/.test(r))?.split(' ')[1] ?? 0);
    check(rows[0] === `All ${phone.length}` && rows[1] === `Camera ${camera}` && camera > 1, 'and the folders of the phone, with how much is in each', rows.join(' | '));
    await u.tap('.gal-r + .gal-r'); await u.until(() => document.querySelector('.gal-t')?.innerText.trim() === 'Camera' && document.querySelectorAll('.gt img').length > 1, undefined, 15000).catch(() => {}); await u.shot('gallery-camera');
    await u.tap('.gt-l[aria-label*="Video"]');
    const plays = await u.until(() => document.querySelector('.gal-p video')?.currentTime > 0.3, undefined, 20000).catch(() => false); await u.shot('gallery-large');
    check(plays, 'a video plays there before it is chosen', await u.run(() => { const v = document.querySelector('.gal-p video'); return v ? `${v.videoWidth}x${v.videoHeight}, at ${v.currentTime.toFixed(1)} of ${v.duration.toFixed(1)} s${v.error ? `, ${v.error.message}` : ''}` : document.querySelector('.gal-p')?.innerText ?? 'nothing opened'; }));
    await u.tap('.gal-p header .ib');
    await u.tap('.gt-b[aria-label^="Photo"]'); await u.tap('.gt-b[aria-label^="Video"]'); await u.shot('gallery-two');
    check(await u.run(() => [...document.querySelectorAll('.gt.on')].map((e) => `${e.querySelector('.gt-n').textContent} ${e.querySelector('.gt-b').getAttribute('aria-label').split(',')[0]}`).sort().join()) === '1 Photo,2 Video', 'what is tapped gets its number');
    await u.tap('.gal-f .btn.pri');
    const both = await u.until(() => document.querySelectorAll('.ed .it.m').length === 2, undefined, 60000).catch(() => false), [photo, clip] = await u.run(CAME, 2); await u.shot('both');
    check(both && clip?.name === 'clip', 'both come into the video, in the order of the taps', `${await u.run(count, '.ed .it.m')} clips: ${JSON.stringify([photo?.name, clip?.name])}`);
    check(photo?.type === 'image/jpeg' && photo.picture === '640x480' && photo.colours.every((c, i) => c.every((v, k) => Math.abs(v - QUARTERS[i][k]) < 26)), 'and a photo of the kind that web views cannot show has all its colours', JSON.stringify(photo));
  });

  // whoever has chosen one and then looks for more in the phone's own gallery gets both
  if (own && u.ownGallery) await part("one from the app's own gallery, and one more from the phone's", home, async () => {
    if (!check(await inside(), 'the gallery opens')) return;
    await u.tap('.gt-b[aria-label^="Photo"]'); await u.tap('.gal-t'); await u.until(there, '.gal-o .btn', 10000); await sleep(600); await u.shot('gallery-elsewhere');
    const chosen = await u.pick('.gal-o .btn', 'clip.mp4'), both = await u.until(() => document.querySelectorAll('.ed .it.m').length === 2, undefined, 60000).catch(() => false), came = await u.run(CAME, 2);
    check(chosen && both && came[0]?.kind === 'image' && came[1]?.name === 'clip', 'both come into the video, the one from here first', JSON.stringify(came.map((x) => [x.name, x.type, x.size])));
  });

  // who likes the phone's own gallery better says so in the settings. It is asked in the way galleries know best: for files, several at once, photos and videos
  if (u.ownGallery) await part("the phone's own gallery", home, async () => {
    if (own) await from('Gallery');
    await ready();
    // opened by mistake and closed again: nothing in the app may wait for a choice that never comes, and it has to open the next time too
    const went = await u.elsewhere('.hero');
    if (went.startsWith(u.ownGallery)) check(await u.until(() => !!document.querySelector('.hero') && !document.querySelector('.veil, .ed'), undefined, 8000).catch(() => false), "the phone's gallery can be left without choosing anything");
    else console.log('     the gallery did not come to the front in time:', went);
    let chosen = await u.pick('.hero', 'clip.mp4');
    if (!chosen) { console.log('     that did not get anywhere, so it is opened once more'); await home(); chosen = await u.pick('.hero', 'clip.mp4'); }
    check(chosen, "a clip can be chosen in the phone's gallery");
    check(/^android\.intent\.action\.GET_CONTENT, kind \*\/\*, several true, kinds \[image\/\*, video\/\*\]$/.test(u.asked()), 'the app finds the gallery that came with the phone, and asks it for several photos and videos', u.asked() || 'the gallery was not asked');
    await opened('and a clip from it opens in the editor');
  });

  // and who likes Android's own picker better gets that
  if (u.ownGallery) await part("Android's own picker, for whoever chooses it", home, async () => {
    await from("Android's picker"); await ready();
    let where = '';
    const seen = setInterval(() => { const f = u.front(); if (f && !f.startsWith('app.kathrika.editor/')) where = f; }, 700);
    const chosen = await u.pick('.hero', 'clip.mp4').finally(() => clearInterval(seen));
    check(chosen && !where.startsWith(u.ownGallery) && /picker|documentsui/i.test(where), "then Android's picker opens, and not the gallery", where || 'nothing came to the front');
    await opened('and what was chosen there opens in the editor');
  });

  // From Android 14 on people can show an app only the photos and videos that they pick for it, and can change that later
  if (own && u.forget) await part('only some photos and videos', home, async () => {
    await from('In the app');
    const some = async () => { await u.forget(); await u.until(there, '.hero'); const no = await u.run(SIGHT) === 'no'; await open('.gal', '.hero'); await u.until(there, '.gal-m .btn.pri'); return [no, await u.pick('.gal-m .btn.pri', 'clip.mp4', /^(allow limited access|select photos and videos)$/i)]; };
    let [no, chosen] = await some(); check(no, 'the phone can take the permission back');
    // Google's own list of photos for that falls over at times, on some of the simulated phones. For Android that is a no, and after two of them it asks no more: so all is taken back once again
    if (await u.run(SIGHT) === 'no') { console.log('     nothing was allowed by that, so it is asked once more'); [no, chosen] = await some(); }
    const says = await u.until(there, '.gal-a', 20000).catch(() => false); await sleep(1500); await u.shot('gallery-some');
    const n = await u.run(count, '.gal .gt');
    check(chosen && says && await u.run(SIGHT) === 'some' && n === made + 1, 'then the app shows these and the films it made itself, and says that there are more', `${n} there, ${made} made by the app, it may see "${await u.run(SIGHT)}": ${await u.run(() => document.querySelector('.gal')?.innerText.replace(/\s+/g, ' ').slice(0, 200) ?? 'no gallery')}`);
    await u.tap('.gal-a .pill'); const asked = await u.allow('.gal:not(:has(.gal-a)) .gt', 40000); await sleep(1000); await u.shot('gallery-more');
    check(await u.run(SIGHT) === 'all' && await u.run(count, '.gal .gt') > made + 1 && !await u.run(there, '.gal-a'), 'and later all of them, when the person changes their mind', `the phone asked: ${asked || 'nothing'}; ${await u.run(count, '.gal .gt')} there`);
  });

  // every phone has chips of its own. The app draws all it can once, makes a film and reads it back, as anybody can with "Test this phone"
  await part('a test of the phone by the app itself', home, async () => {
    await open('.page.set', '.quick button', 'Settings'); await open('.trl-b .btn', '.li', 'Test this phone'); await u.shot('test');
    const t0 = Date.now(), since = () => `${Math.round((Date.now() - t0) / 1000)} s`, now = () => u.run(() => (document.querySelector('.trl-n')?.innerText ?? '').replace(/\s+/g, ' ')).catch((e) => `no answer: ${e.message.slice(0, 80)}`);
    // The three ways to the encoder are measured on a real phone by themselves. On a simulated one only where whoever starts the test asks for it
    // (PACE=1): its numbers say nothing, and it is tried there once to see that the ways themselves do not break a web view
    if (u.pace) await u.run(() => { try { localStorage.setItem('kathrika.trial.pace', 'always'); } catch { /* then it is left out */ } });
    // Where a phone's encoder chip takes upright pictures only lying on their side, the app writes the film so, with a mark by which players turn it. A
    // simulated phone has no such chip, so whoever starts the test can ask for that film (SIDE=1): all of it but the chip is then tried in a real web view
    if (u.side) await u.run(() => { try { localStorage.setItem('kathrika.trial.side', 'always'); } catch { /* then the film is upright */ } });
    try {
    await u.tap('.trl-b .btn', 'Short test'); await u.until(there, '.trl-n', 20000).catch(() => {});
    for (let told = Date.now(), was = '', last = 'nothing'; Date.now() - t0 < 2700000; await sleep(3000)) {
      const says = await now();
      if (!says) break;
      // two questions in a row without an answer: the page stands still or is gone, and asking on for three quarters of an hour tells nothing more
      if (/stands still|page is gone/.test(says) && /stands still|page is gone/.test(was)) throw new Error(`${says}; the last that it said: ${last}`);
      if (!says.startsWith('no answer')) last = `${says} after ${since()}`; // where it was when a simulated phone fell over
      if (says.replace(/ \d+%$/, '') !== was.replace(/ \d+%$/, '') || Date.now() - told > 60000) { console.log(`     after ${since()}: ${says}`); told = Date.now(); was = says; }
    }
    await sleep(800); await u.shot('tested');
    const x = await u.run(() => JSON.parse(localStorage.getItem('kathrika.trial') ?? 'null')), says = await u.run(() => document.querySelector('.trl-r')?.textContent ?? 'nothing'), by = (id) => x?.parts?.find((p) => p.id === id);
    for (const p of x?.parts ?? []) console.log(`     ${p.ok ? 'ok   ' : 'WRONG'} ${p.id}: ${p.more}`);
    const looks = by('looks'), film = by('film'), pics = by('pictures'), sound = by('sound');
    // every chip reckons a little differently: a fine grid lies a fraction of a point elsewhere, something thrown at random flies another way. What the app allows for that is the measure
    check(!!looks?.ok, 'everything that the app can draw looks as it should: effects, transitions, filters, words, stickers', looks?.n ? `${looks.n.wrong} of ${looks.n.all} do not; ${looks.n.all - looks.n.close} are further off than between two computers, the furthest ${looks.n.most.toFixed(1)} of 255; drawn in ${Math.round(looks.n.secs)} s${looks.n.gone ? `, the graphics chip gave up ${looks.n.gone} time(s) meanwhile` : ''}` : looks?.more ?? says);
    check(!!film?.ok, 'it makes a film with cuts, filters, transitions, words and music', film?.more ?? says);
    // the name of the encoder that made it says so. What was tried before stands in brackets behind that name, and does not count
    if (u.side) check(/ with [^;]*, on its side/.test((film?.more ?? '').split(' (before that')[0]), 'and that film lies on its side in its file, as it was asked to', film?.more ?? says);
    check(!!pics?.ok, 'every picture of that film is the one that belongs there', pics?.more ?? says);
    check(!!sound?.ok, 'and its sound is where its pictures are', sound?.more ?? says);
    check(x?.took > 0 && says === 'Everything that was tested is right.', 'the app says what it found', `${says} (${since()})`);
    } finally {
      // on a real phone the next test, by hand or by this one, is to be the app's own again, however this one ended
      await u.run(() => { try { localStorage.removeItem('kathrika.trial.pace'); localStorage.removeItem('kathrika.trial.side'); } catch { /* nothing was set then */ } }).catch(() => {});
    }
  });

  /** Opens the project with the clip of this test, in which somebody speaks. It was the first one, so it is the last in the list: those made after it may have nothing but photos in them. */
  const spoken = async () => { await home(); await open('.ed .it.m', '.drafts .draft:last-child .dr-o'); };

  // An iPhone ends the process that draws and plays for the page when it needs the memory, mostly while the app is behind another one. What was painted or decoded is gone then, and
  // hardly anybody is told. Here it is ended on purpose, once with the video of this test and once with a photo, and the screen has to be the same again without a finger on it
  if (u.crash) {
    /**
     * How far two pictures of the same parts of the screen are apart, from 0 to 255: each part as a whole, and the one of its places that is furthest off. Words are small: without
     * them the whole is hardly 3 apart, but single places are 48.
     */
    const apart = (a, b) => a.map((l, k) => { const d = l.map((c, i) => c.reduce((s, v, j) => s + Math.abs(v - b[k][i][j]), 0) / 3); return [d.reduce((s, v) => s + v, 0) / d.length, Math.max(...d)].map((v) => Math.round(v * 10) / 10); });
    const alike = ([picture, clip] = []) => !!clip && picture[0] <= 2 && picture[1] <= 38 && clip[0] <= 4;
    const dark = async (what, moves) => {
      if (moves) {
        if (!await u.until(() => [...document.querySelectorAll('video')].some((v) => v.getAttribute('src')), undefined, 60000).catch(() => false)) throw new Error('there is no video in this project');
        await plays('it plays'); // the players and the sound have to be at work before, or there is nothing that could end
        for (let i = 0; i < 5 && await u.run(() => document.querySelector('.tm b').textContent) !== '00:00'; i++) await u.hold('.tp .fr'); // held down, it goes back to the beginning, where the words are
      }
      await sleep(4000); // before that the clip may not lie yet where it stays
      const { parts, width } = await u.run(LIES);
      /** Looks until `fine` says so: for three minutes, and until four pictures have come. One that does not come on a busy Mac takes a minute and a half, and says nothing. How many came. */
      const watch = async (fine) => { let n = 0; const t0 = Date.now(); do { await sleep(4000); const now = await u.colours(parts, width); if (now) { n++; if (fine(now)) break; } } while (Date.now() - t0 < (n < 4 ? 600000 : 180000)); return n; };
      let was = null, still = false, far = [], good = 0;
      await watch((now) => { still = !!was && apart(now, was).every(([all]) => all < 0.5); was = now; return still; }); // the clip's pictures come one after the other, and a busy phone needs a while for them
      if (!still) return void console.log(`     (${was ? 'the screen did not come to rest' : 'no picture of the screen came'}, so this was not tried)`);
      await u.run(KEEPS);
      if (!await u.crash()) return void console.log('     (the phone has no such process, so this was not tried)');
      const t0 = Date.now(), came = await watch((now) => { far = apart(now, was); good = alike(far) ? good + 1 : 0; return good > 1; }); // twice in a row: right after the end the phone may still show what it had
      await u.shot('drawn-anew'); console.log('     what the phone itself has left of what a page had painted:', JSON.stringify(await u.run(KEPT_THEN)));
      if (came) check(alike(far), `${what} and its place in the timeline look as before when the phone has ended the process that draws`, `${far.map((x) => x.join('/')).join(' and ')} apart after ${Math.round((Date.now() - t0) / 1000)} s`);
      else console.log('     (no picture of the screen came after that, so nobody knows how it looked)');
      if (!moves) return;
      await u.run(HEAR); await plays('and it plays as before'); const notes = await u.run(HEAR); // the same process has decoded the video and played the sound
      if (notes.length) console.log('     the app notes:', notes.join(' | '));
    };
    await part('the process that draws is ended by the phone', spoken, () => dark('the video and its words', true));
    await part('and once more, with a photo', home, async () => {
      await u.run(HANDS_OVER); await u.tap('.hero'); check(await u.until(there, '.ed .it.m', 40000).catch(() => false), 'a photo opens in the editor');
      await dark('a photo');
    });
  }

  // The accurate model for Malayalam is four times as large as the small one: 201 MB to fetch, and most of a gigabyte of memory while it listens. A phone
  // with too little of that ends the page without a word, and the app offers this model first only to phones with 6 GB. It is the last step, and the
  // app is started anew when the page is gone after it, so that nothing else is lost with it. It runs only where whoever starts the test asks for it
  // (ACCURATE=1): it costs a large download and minutes.
  // The voice in the clip speaks English, which this model does not know: what counts is that the phone gets through, and that the app is there afterwards
  if (u.accurate) await part('captions from speech, with the accurate model for Malayalam', spoken, async () => {
    const { said, since } = await hearWith('Malayalam', 'accurate', 900000);
    const net = await network(said, ACCURATE), there = await u.run(() => !!document.querySelector('.ed')).catch(() => false);
    // the app's own note says which model it was: a tap on the row that got lost would let the small one answer, which is on the phone already
    const last = there ? await u.run(() => { try { return localStorage.getItem('kathrika.speech.last'); } catch { return null; } }).catch(() => null) : null;
    if (net.down) console.log(`     the accurate model could not be fetched from here (${since()}): ${said}${net.got}`);
    else check(/^Lines added: \d+$|^No speech was found/.test(said) && / koyal: ready in /.test(last ?? ''), 'the phone fetches the accurate model for Malayalam and lets it listen', `${said || 'it said nothing'}${net.got} (${since()}); the app's note: ${last}`);
    check(there, 'and the app is still there afterwards', there ? '' : 'the page is gone: the phone has ended it');
    if (!there) await u.restart().catch(() => {});
  });
  await home();
}
