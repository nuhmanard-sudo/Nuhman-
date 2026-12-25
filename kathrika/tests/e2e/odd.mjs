#!/usr/bin/env node
/** Files as other apps and cameras write them, files that are gone, and exports that are stopped or cannot be written in the usual way. Run: node tests/e2e/odd.mjs */
import { readFileSync, writeFileSync } from 'node:fs';
import { check, chromium, clips, finish, odd, probe, rgb, serve } from './lib.mjs';

const c = clips(), s = await serve();
odd(c.dir);
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errors = [];
const open = async (before, ...args) => {
  const page = await browser.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  if (before) await page.addInitScript(before, ...args);
  await page.goto(`${s.url}/tests/e2e/engine.html`);
  await page.waitForFunction(() => window.K, null, { timeout: 60000 });
  await page.evaluate(() => {
    window.add = async (b, name, type = 'video/mp4') => K.assets.importFile(K.file(b, name, type));
    window.film = async (p, o = {}, stop = new AbortController().signal, on = () => {}) => {
      const t = performance.now();
      try { const r = await K.exp.exportProject(p, { kind: 'video', short: 360, fps: 30, quality: 'normal', ...o }, on, stop); return { b: await K.b64(r.blob), ext: r.ext, missing: r.missing, silent: r.silent, way: r.way, ms: Math.round(performance.now() - t) }; }
      catch (e) { return { error: e.constructor.name === 'Cancelled' ? 'stopped' : String(e?.message ?? e), ms: Math.round(performance.now() - t) }; }
    };
  });
  return page;
};
const save = (r, name) => { const f = c.at(`${name}.${r.ext ?? 'mp4'}`); writeFileSync(f, Buffer.from(r.b, 'base64')); delete r.b; return f; };
const numberIn = (px, w, h) => { let n = 0; for (let b = 0; b < 10; b++) if (px[(Math.round(h * 0.87) * w + Math.round(w * (0.0535 + b * 0.047))) * 3] > 128) n |= 1 << b; return n; };
const number = (f, t, w = 640, h = 360) => numberIn(rgb(f, t, w, h), w, h), times = (f) => JSON.parse(probe(f, '-select_streams', 'v', '-show_entries', 'packet=pts_time')).packets.map((x) => +x.pts_time);

const clipsAsTheyCome = async () => {
  const page = await open();
  /* ---- a layer whose file is not there any more, or a scene that this version does not have */
  const moving = async (extra) => {
    const r = await page.evaluate((extra) => {
      const { model: m } = K, word = m.newText('OOO', 0, 2, { tf: { x: 0, y: 0, scale: 1, rot: 0, opacity: 1 }, kf: { x: [{ t: 0, v: -0.35, e: 'linear' }, { t: 2, v: 0.35 }] } });
      return film(m.newProject({ w: 640, h: 360, main: [m.newMedia('color:#2050c0', 2)], layers: [word, m.newMedia(extra, 2, { tf: { x: 0.4, y: -0.4, scale: 0.1, rot: 0, opacity: 1 } })] }));
    }, extra);
    if (r.error) return r;
    const f = save(r, 'gone'), where = (t) => { const d = rgb(f, t, 640, 360); let n = 0, x = 0; for (let i = 0; i < 640 * 360; i++) if (Math.min(d[i * 3], d[i * 3 + 1], d[i * 3 + 2]) > 180) { n++; x += i % 640; } return n ? Math.round(x / n) : -1; };
    return { ...r, at: [0.02, 0.7, 1.4, 1.9].map(where) };
  };
  for (const [extra, what] of [['x-gone', 'a layer whose file is gone'], ['scene:nope', 'a scene that this version does not have']]) {
    const r = await moving(extra);
    check(!r.error && r.at.every((x, i, l) => !i || x > l[i - 1] + 60) && r.missing.length === 1 && !/wrong/.test(r.way) && r.ms < 6000, `${what} does not make the film stand still, and is told`, JSON.stringify(r));
  }

  /* ---- films of the front camera that say they are to be shown mirrored */
  for (const n of ['halves.mp4', 'mirror.mov', 'selfie.mov']) {
    const upright = n !== 'selfie.mov', [w, h] = upright ? [64, 36] : [36, 64], spots = [[0.1, 0.5], [0.9, 0.5], [0.5, 0.08], [0.5, 0.92], [0.1, 0.92], [0.9, 0.08]];
    const name = (d, i) => ['red', 'green', 'blue'][[0, 1, 2].reduce((a, k) => (d[i + k] > d[i + a] ? k : a), 0)], look = (d, step) => spots.map(([x, y]) => name(d, (Math.floor(y * h) * w + Math.floor(x * w)) * step)).join();
    const r = await page.evaluate(async ([b, n, w, h]) => {
      const { model: m, player } = K, a = await add(b, n), p = m.newProject({ w: a.w, h: a.h, main: [m.newMedia(a.id, 1)] }), slow = m.newProject({ w: a.w, h: a.h, main: [m.newMedia(a.id, 1, { speed: 0.5, smooth: true })] });
      player.setBox(a.w, a.h); player.setProject(p); player.seek(0.5);
      let px;
      for (let i = 0; i < 8; i++) { await new Promise((f) => setTimeout(f, 100)); px = player.comp.pixels(p, 0.5, player.frames.provider, {}, Math.max(w, h)); }
      return { size: `${a.w}x${a.h}`, live: [...px.px], as: [px.w, px.h], film: await film(p, { to: 0.3 }), slow: await film(slow, { to: 0.3 }) };
    }, [c.b64(n), n, w, h]);
    const want = look(rgb(c.at(n), 0.1, w, h), 3), got = [look(r.live, 4), look(rgb(save(r.film, 'mirrored'), 0.1, w, h), 3), look(rgb(save(r.slow, 'mirrored-slow'), 0.1, w, h), 3)];
    check(got.every((g) => g === want), `${n}: the preview and the film show it the right way round`, `${r.size}: ${want}${got.every((g) => g === want) ? '' : ` but ${got.join(' | ')}`}`);
  }

  /* ---- a film whose description has the flags of its kind the wrong way round, and a phone whose encoder writes such ones */
  const flags = await page.evaluate(async (b) => {
    const { model: m } = K, file = K.file(b, 'flags.mp4', 'video/mp4'), plain = await K.assets.openInput(file).getPrimaryVideoTrack(), v = await K.assets.videoIn(K.assets.openInput(file)), a = await add(b, 'flags.mp4'), said = [], warn = console.warn, Real = VideoEncoder;
    let turned = 0;
    window.VideoEncoder = class extends Real { constructor(i) { super({ ...i, output: (p, x) => { const d = x?.decoderConfig?.description; if (d) { const b = new Uint8Array(d).slice(); b[2] = 3; turned++; x = { ...x, decoderConfig: { ...x.decoderConfig, description: b } }; } i.output(p, x); } }); } };
    console.warn = (...l) => { said.push(l.join(' ')); warn(...l); };
    const film2 = await film(m.newProject({ w: 640, h: 360, main: [m.newMedia(a.id, 1)] })); window.VideoEncoder = Real; console.warn = warn;
    return { as: (await plain.getDecoderConfig()).codec, was: await plain.canDecode(), now: (await v.getDecoderConfig()).codec, can: await v.canDecode(), turned, said, ...film2 };
  }, c.b64('flags.mp4'));
  const flagged = flags.error ? '' : save(flags, 'flags-film'), body = flagged && readFileSync(flagged), box = flagged ? body.indexOf('avcC') + 4 : 0;
  check(!flags.was && flags.can && /^avc1\.42c0/.test(flags.now), 'a film whose flags stand the wrong way round is read by the decoder', `${flags.as} ${flags.now}`);
  check(!!flagged && flags.turned > 0 && !(body[box + 2] & 3) && body[box + 2] === (body[box + 10] & 0xfc) && !flags.said.some((x) => /cannot be read back/.test(x)) && number(flagged, 0.5) === 15, 'and a phone that writes them so gets a right film, which can be checked', JSON.stringify([flags.error ?? body.subarray(box, box + 12).toString('hex'), flags.turned, flags.said]));

  /* ---- a file that begins between two key pictures */
  const head = await page.evaluate(async (b) => { const { model: m } = K, a = await add(b, 'headless.mp4'); return { dur: a.dur, ...(await film(m.newProject({ w: 640, h: 360, main: [m.newMedia(a.id, 2)] }))) }; }, c.b64('headless.mp4'));
  const headFile = head.error ? '' : save(head, 'headless-film'), firstOnes = headFile && [0.02, 0.5, 1.5].map((t) => number(headFile, t));
  check(!head.error && !head.missing.length && head.ms < 6000 && firstOnes[0] === 30 && firstOnes[1] === 30 && firstOnes[2] > 40, 'a file that begins between two key pictures shows its first readable one until the others come', JSON.stringify({ ...head, firstOnes }));
  await page.close();
};

const backwards = async () => {
  const page = await open();
  /* ---- played backwards */
  const back = (n, from, to) => page.evaluate(async ([b, n, from, to]) => {
    const T = await import('/src/engine/media/tools.ts'), a = await add(b, n), make = document.createElement.bind(document), Off = window.OffscreenCanvas, E = VideoEncoder.prototype, encode = E.encode;
    let made = 0, pictures = 0, most = 0;
    document.createElement = (t, ...x) => { if (t === 'canvas') made++; return make(t, ...x); };
    window.OffscreenCanvas = new Proxy(Off, { construct: (C, x) => { made++; return new C(...x); } });
    E.encode = function (...x) { if (!pictures++) most = made; return encode.apply(this, x); };
    try { const r = await T.reverseClip(a.id, from, to, () => {}, new AbortController().signal); return { most, made, pictures, fps: r.fps, dur: r.dur, b: await K.b64(await K.assets.blobOf(r.id)) }; } finally { document.createElement = make; window.OffscreenCanvas = Off; E.encode = encode; }
  }, [c.b64(n), n, from, to]);
  const fast = await back('fast.mp4', 0, 1), fastFile = save(fast, 'fast-back'), ft = times(fastFile);
  check(new Set(ft).size >= 238 && fast.made < 80 && Math.abs(number(fastFile, 0.3, 540, 960) - 167) < 3, 'a clip with 240 pictures a second keeps them all when it is played backwards, a few at a time in memory', JSON.stringify({ ...fast, different: new Set(ft).size }));
  const latepic = await back('latepic.mp4', 0, 6), lateFile = save(latepic, 'latepic-back'), lateAt = [0.51, 1.01, 2.01, 3.01, 4.01, 4.81].map((t) => [number(lateFile, t), Math.floor((6 - t - 1) * 30)]);
  check(lateAt.every(([got, want]) => Math.abs(got - want) < 3), 'backwards, pictures that begin later than the sound stay with it', JSON.stringify(lateAt));
  const calm = await back('calm.mp4', 25, 30), calmFile = save(calm, 'calm-back'), ct = times(calmFile), seen = [0.1, 1, 2, 3, 4, 4.9].map((t) => [number(calmFile, t), Math.floor((30 - t) * 30)]);
  check(new Set(ct).size >= 149 && seen.every(([got, want]) => Math.abs(got - want) < 3), 'a recording that was calm at first keeps every picture of its lively part', JSON.stringify({ ...calm, different: new Set(ct).size, seen }));
  await page.close();
};

const stopped = async () => {
  const page = await open();
  /* ---- GIF */
  const gif = await page.evaluate(async () => {
    const { model: m } = K, { Gif } = await import('/src/engine/media/loops.ts'), p = m.newProject({ w: 320, h: 180, main: [m.newMedia('scene:nila', 6)] }), out = {};
    for (const fps of [10, 12, 15, 24]) { const r = await K.exp.exportProject(p, { kind: 'gif', short: 90, fps, quality: 'normal', from: 0, to: 6 }, () => {}, new AbortController().signal), g = new Gif(new Uint8Array(await r.blob.arrayBuffer())); out[fps] = +g.dur.toFixed(2); }
    return out;
  });
  check(Object.values(gif).every((d) => Math.abs(d - 6) < 0.011), 'a GIF lasts as long as it should', JSON.stringify(gif));

  /* ---- somebody stops it */
  const halt = await page.evaluate(async (song) => {
    const { model: m } = K, a = await add(song, 'song.mp3', 'audio/mpeg'), out = {}, stop = async (p, when) => {
      const ac = new AbortController(), l = { late: 0 }; let at = 0;
      when(() => { at = performance.now(); ac.abort(); });
      const r = await film(p, {}, ac.signal, () => { if (ac.signal.aborted) l.late++; });
      return Object.assign(l, { after: Math.round(performance.now() - at), got: r.error ?? 'a film' });
    };
    const long = m.newProject({ w: 320, h: 180, main: [m.newMedia('color:#2050c0', 48)], audio: [0, 1, 2, 3].map((i) => m.newAudio(a.id, 'n', i * 12, 12, { denoise: 60 + i, clean: 'voice', pitch: 2 + i })) });
    out.sounds = await stop(long, (f) => setTimeout(f, 250));
    // a browser without a video encoder records the film while it plays, and is stopped while the clips are still getting ready
    const P = K.player.constructor.prototype, play = P.play, V = window.VideoEncoder, M = window.MediaRecorder, all = [];
    window.VideoEncoder = undefined; window.MediaRecorder = class extends M { constructor(...x) { super(...x); all.push(this); } };
    const short = m.newProject({ w: 320, h: 180, main: [m.newMedia('color:#2050c0', 5)] });
    out.tape = await stop(short, (f) => { P.play = function (...x) { f(); return play.apply(this, x); }; });
    P.play = play;
    out.later = await stop(short, (f) => setTimeout(f, 1500));
    await new Promise((f) => setTimeout(f, 300));
    out.recorders = all.map((r) => r.state).join();
    window.VideoEncoder = V; window.MediaRecorder = M;
    await new Promise((f) => setTimeout(f, 2500)); // the sounds of the first one still get cleaned meanwhile
    return out;
  }, c.b64('song.mp3'));
  // without that it would go on for seconds. Three other pages are at work here, so it is not as quick as in the app
  check([halt.sounds, halt.tape, halt.later].every((r) => r.got === 'stopped' && r.after < 1500) && /^inactive(,inactive)*$/.test(halt.recorders), 'an export that is stopped ends at once: while sounds are read, while a recording starts and while it runs', JSON.stringify(halt));
  check(![halt.sounds, halt.tape, halt.later].some((r) => r.late), 'and nothing more is heard of it, or the screen that shows how far it is would come back', JSON.stringify(halt));
  await page.close();
};

const quietly = async () => {
  /* ---- a phone that can only write WebM, and no sound for it */
  const quiet = async (how) => {
    const q = await open((how) => {
      window.AudioEncoder = undefined;
      const ask = VideoEncoder.isConfigSupported.bind(VideoEncoder), configure = VideoEncoder.prototype.configure;
      VideoEncoder.isConfigSupported = async (x) => (/^avc|^hvc|^hev/.test(x.codec) ? { supported: how === 'usual one fails' && /^avc/.test(x.codec), config: x } : ask(x));
      if (how === 'usual one fails') VideoEncoder.prototype.configure = function (x) { if (/^avc/.test(x.codec)) throw new DOMException('not today', 'EncodingError'); return configure.call(this, x); };
      if (how === 'no recorder') window.MediaRecorder = undefined;
    }, how);
    const r = await q.evaluate(async ([b, how]) => { const { model: m } = K, a = await add(b, 'count.mp4'), p = m.newProject({ w: 1280, h: 720, main: [m.newMedia(a.id, 2)] }); return film(p, { short: how === 'usual one fails' ? 720 : 480 }); }, [c.b64('count.mp4'), how]);
    await q.close();
    if (r.error) return r;
    const f = save(r, `quiet-${how.replace(/ /g, '-')}`);
    return { ...r, tracks: JSON.parse(probe(f, '-show_streams')).streams.map((x) => x.codec_type).sort().join() };
  };
  const [taped, silent, usual] = await Promise.all(['recorder', 'no recorder', 'usual one fails'].map(quiet));
  check(!taped.error && taped.tracks === 'audio,video' && !taped.silent.length, 'where the only kind of film would have no sound, it is recorded with its sound', JSON.stringify(taped));
  check(!silent.error && silent.tracks === 'video' && silent.silent.join() === 'count', 'where that is not possible either, the page can say which sounds are missing', JSON.stringify(silent));
  check(/not today/.test(usual.error ?? ''), 'where the usual kind fails only in this size, that is told, so that a smaller one can be offered', JSON.stringify(usual));
};

const bitsOfHevc = async () => {
  const page = await open();
  /* ---- HEVC needs fewer bits, and the film that is written when it fails gets all of them again */
  const bits = await page.evaluate(async () => {
    const { model: m } = K, ask = VideoEncoder.isConfigSupported, configure = VideoEncoder.prototype.configure, told = {};
    VideoEncoder.isConfigSupported = async (x) => (/^hvc|^hev/.test(x.codec) ? { supported: true, config: x } : ask.call(VideoEncoder, x));
    VideoEncoder.prototype.configure = function (x) { (told[x.codec.slice(0, 3)] ??= new Set()).add(x.bitrate); if (/^hvc|^hev/.test(x.codec)) throw new DOMException('no', 'EncodingError'); return configure.call(this, x); };
    try { const p = m.newProject({ w: 640, h: 360, main: [m.newMedia('scene:nila', 1)] }), r = await film(p, { hevc: true }); return { way: r.way ?? r.error, hvc: [...(told.hvc ?? told.hev ?? [])], avc: [...(told.avc ?? [])], full: K.exp.bitrateFor(640, 360, 30, 'normal') }; } finally { VideoEncoder.isConfigSupported = ask; VideoEncoder.prototype.configure = configure; }
  });
  check(bits.hvc.every((b) => Math.abs(b / bits.full - 0.6) < 0.01) && bits.hvc.length > 0 && bits.avc.every((b) => Math.abs(b / bits.full - 1) < 0.01) && bits.avc.length > 0, 'the H.264 film that is written when HEVC fails has the bits of an H.264 film', JSON.stringify(bits));
  await page.close();
};

const stickers = async () => {
  /* ---- moving stickers on a phone with little memory */
  const small = await open(() => {
    Object.defineProperty(Navigator.prototype, 'deviceMemory', { get: () => 2 });
    const make = window.createImageBitmap, close = ImageBitmap.prototype.close, open = new Map();
    window.createImageBitmap = async (...x) => { const b = await make.apply(window, x); open.set(b, b.width * b.height * 4); return b; };
    ImageBitmap.prototype.close = function () { open.delete(this); return close.call(this); };
    window.bytes = () => Math.round([...open.values()].reduce((s, v) => s + v, 0) / 1e6);
  });
  const many = await small.evaluate(async (files) => {
    const { model: m, player } = K, ids = [], sizes = [];
    for (const [i, b] of files.entries()) { ids.push((await add(b, `s${i}.png`, 'image/png')).id); await new Promise((f) => setTimeout(f, 1600)); sizes.push(bytes()); }
    // all of them on the screen at the same time have to be there, whatever they take
    const at = (i) => ({ tf: { x: ((i % 3) - 1) * 0.3, y: i < 3 ? -0.25 : 0.25, scale: 0.3, rot: 0, opacity: 1 }, start: 0 }), p = m.newProject({ w: 640, h: 360, main: [m.newMedia('color:#000000', 2)], layers: ids.map((id, i) => ({ ...m.newMedia(id, 2), ...at(i) })) });
    player.setBox(640, 360); player.setProject(p); player.seek(0.5);
    let still = 0, last = -1, n = 0;
    for (; n < 60 && still < 8; n++) { await new Promise((f) => setTimeout(f, 200)); const b = bytes(); still = b === last && b > 200 ? still + 1 : 0; last = b; }
    const r = await film(p, { to: 0.5 });
    return { sizes, together: last, settled: still >= 8, film: r.error ?? r.missing.length };
  }, [0, 1, 2, 3, 4, 5].map((k) => c.b64(`sticker${k}.png`)));
  check(Math.max(...many.sizes) < 150 && many.settled && many.film === 0, 'moving stickers that nobody looks at make room for others, and those on the screen stay', JSON.stringify(many));
  await small.close();
};

// what has nothing to do with each other is done at the same time
await Promise.all([clipsAsTheyCome().then(bitsOfHevc), backwards(), stopped().then(quietly), stickers()]);

check(!errors.filter((e) => !/Failed to load|not today|missing-file/.test(e)).length, 'no errors', errors.join('\n').slice(0, 600));
await browser.close(); await s.close();
finish();
