#!/usr/bin/env node
/** Imports real files, plays them, exports a video and inspects the result with ffprobe/ffmpeg. Run: node tests/e2e/engine.mjs */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { check, chromium, clips, finish, heavy, pcm, probe, rgb, serve } from './lib.mjs';

const c = clips(), s = await serve();
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${s.url}/tests/e2e/engine.html`);
await page.waitForFunction(() => window.K, null, { timeout: 60000 });
const save = async (h, name) => { writeFileSync(c.at(name), Buffer.from(h, 'base64')); return c.at(name); };

/* ---- import */
const info = await page.evaluate(async (f) => {
  const { assets, file } = K; const out = {};
  for (const [n, t] of [['count.mp4', 'video/mp4'], ['phone.mov', 'video/quicktime'], ['photo.jpg', 'image/jpeg'], ['song.mp3', 'audio/mpeg']]) { const a = await assets.importFile(file(f[n], n, t)); out[n] = { ...a, thumb: (a.thumb ?? '').length }; }
  window.A = out; return out;
}, { 'count.mp4': c.b64('count.mp4'), 'phone.mov': c.b64('phone.mov'), 'photo.jpg': c.b64('photo.jpg'), 'song.mp3': c.b64('song.mp3') });
const v = info['count.mp4'], ph = info['phone.mov'];
check(v.w === 1280 && v.h === 720 && Math.abs(v.dur - 6) < 0.05 && v.audio && v.thumb > 500, 'video import', JSON.stringify({ w: v.w, h: v.h, dur: v.dur, fps: v.fps, audio: v.audio }));
check(ph.w === 1080 && ph.h === 1920, 'sideways phone clip is seen upright', `${ph.w}x${ph.h}`);
check(info['photo.jpg'].w === 1500 && info['photo.jpg'].kind === 'image', 'photo import');
check(Math.abs(info['song.mp3'].dur - 12) < 0.1, 'song import', info['song.mp3'].dur.toFixed(2));

/* ---- project: counter from 1 s, transition into the phone clip, title, music under it */
await page.evaluate(() => {
  const { model: m, ops, player } = K;
  let p = ops.insertMain(m.newProject({ w: 1280, h: 720 }), [m.newMedia(A['count.mp4'].id, 3, { id: 'a', in: 1, trans: { id: 'dissolve', dur: 0.5 } }), m.newMedia(A['phone.mov'].id, 2, { id: 'b', in: 0.5 }), m.newMedia(A['photo.jpg'].id, 1.5, { id: 'c', fit: 'fill' })], 0);
  p = ops.addLayer(p, m.newText('എന്റെ കേരളം', 0.5, 2, { tf: { x: 0, y: -0.2, scale: 1, rot: 0, opacity: 1 } }));
  p = ops.addAudio(p, m.newAudio(A['song.mp3'].id, 'song', 0, 6, { duck: true, vol: 0.5, fadeIn: 0.5, fadeOut: 1 }));
  window.P = p; player.setBox(640, 360); player.setProject(p);
});
await page.evaluate(() => K.mixer.prepareSounds(P));

/* ---- preview: seeking shows exactly the right frame, playback keeps time */
/** Reads the binary frame counter from a picture of the 1280x720 canvas. */
const readBits = (px, w, h, ch) => { let n = 0; for (let b = 0; b < 8; b++) { const x = Math.round(((70 + b * 60) / 1280) * w), y = Math.round((630 / 720) * h); if (px[(y * w + x) * ch] > 128) n |= 1 << b; } return n; };
const grab = () => page.evaluate(async () => {
  const { player } = K, r = player.comp.pixels(P, player.time.value, player.frames.provider, {}, 640); return { px: [...r.px], w: r.w, h: r.h };
});
const seeks = [];
for (const t of [0.02, 0.5, 1.234, 1.9, 0.7]) {
  await page.evaluate((x) => K.player.seek(x), t);
  const want = Math.floor((1 + t) * 30 + 1e-6);
  let got = -1;
  for (let i = 0; i < 12 && Math.abs(got - want) > 1; i++) { await page.waitForTimeout(350); const g = await grab(); got = readBits(g.px, g.w, g.h, 4); } // a busy machine needs longer
  seeks.push([t, got, want]);
}
check(seeks.every(([, got, want]) => Math.abs(got - want) <= 1), 'paused preview shows the right source frame', JSON.stringify(seeks));
const anew = await page.evaluate(() => [301, 302, 303].map((n) => { const { player } = K, { px } = player.comp.pixels(P, player.time.value, player.frames.provider, {}, n); let l = 0; for (let i = 0; i < px.length; i += 4) l += px[i]; return Math.round((l * 4) / px.length); }));
check(anew.every((l) => l > 40), 'what is drawn first in a new size is there', anew.join(' ')); // Chrome 133 forgot it
const run = await page.evaluate(async () => {
  const { player } = K; player.seek(0); await player.play(0);
  const w0 = performance.now(), t0 = player.time.value, log = [];
  while (player.playing.value && performance.now() - w0 < 2200) { await new Promise((r) => setTimeout(r, 200)); const g = player.comp.pixels(P, player.time.value, player.frames.provider, {}, 640); let n = 0; for (let b = 0; b < 8; b++) { const x = Math.round(((70 + b * 60) / 1280) * g.w), y = Math.round((630 / 720) * g.h); if (g.px[(y * g.w + x) * 4] > 128) n |= 1 << b; } log.push([+player.time.value.toFixed(3), n]); }
  const ran = player.time.value - t0, wall = (performance.now() - w0) / 1000; player.pause();
  return { ran, wall, log };
});
check(Math.abs(run.ran - run.wall) < 0.15, 'playback runs in real time', `${run.ran.toFixed(2)} s in ${run.wall.toFixed(2)} s`);
const lagMs = run.log.filter(([t]) => t < 2.4).map(([t, n]) => ((1 + t) * 30 - n) / 30);
check(lagMs.every((x) => Math.abs(x) < 0.2), 'picture follows the clock while playing', lagMs.map((x) => x.toFixed(3)).join(' '));

/* ---- export */
const ex = await page.evaluate(async () => {
  const t = performance.now(), stages = new Set();
  const r = await K.exp.exportProject(P, { kind: 'video', short: 720, fps: 30, quality: 'normal' }, (x) => stages.add(x.stage), new AbortController().signal);
  return { b: await K.b64(r.blob), ext: r.ext, w: r.w, h: r.h, missing: r.missing, ms: performance.now() - t, stages: [...stages] };
});
const out = await save(ex.b, 'out.' + ex.ext);
const pr = JSON.parse(probe(out, '-show_streams', '-show_format', '-count_frames'));
const vs = pr.streams.find((x) => x.codec_type === 'video'), as = pr.streams.find((x) => x.codec_type === 'audio');
check(vs.codec_name === 'h264' && vs.width === 1280 && vs.height === 720 && vs.r_frame_rate === '30/1', 'exported H.264 1280x720 30 fps', `${(ex.ms / 1000).toFixed(1)} s, ${(pr.format.size / 1e6).toFixed(2)} MB, stages ${ex.stages}`);
check(+vs.nb_read_frames === 180, 'frame count', vs.nb_read_frames);
check(as?.codec_name === 'aac' && Math.abs(as.duration - 6) < 0.05, 'exported AAC sound', `${as?.codec_name} ${as?.duration}`);
const seen = [0, 0.5, 1, 1.5, 2, 2.3].map((t) => [t, readBits(rgb(out, t + 0.001, 1280, 720), 1280, 720, 3), Math.round((1 + t) * 30)]);
check(seen.every(([, a, b]) => a === b), 'every exported frame is the exact source frame', JSON.stringify(seen));
const px = (t, x, y) => { const f = rgb(out, t, 1280, 720), i = (y * 1280 + x) * 3; return [f[i], f[i + 1], f[i + 2]]; };
const top = px(3.5, 640, 60), low = px(3.5, 640, 500);
check(top[0] > 180 && top[2] < 90, 'phone clip exports upright (red band on top)', `${top} / ${low}`);
check(px(5.2, 640, 400)[1] > 120, 'photo fills the frame', String(px(5.2, 640, 400)));
const a = pcm(out), sr = 48000;
const band = (from, len, f) => { let re = 0, im = 0; const n = Math.round(len * sr), o = Math.round(from * sr); for (let i = 0; i < n; i++) { const w = (2 * Math.PI * f * i) / sr; re += a[o + i] * Math.cos(w); im += a[o + i] * Math.sin(w); } return (2 * Math.hypot(re, im)) / n; };
const on = []; for (let i = 0; i < 2.6 * sr; i += 48) { const q = band(i / sr, 0.004, 1000); if (q > 0.25 && (!on.length || i / sr - on.at(-1) > 0.5)) on.push(i / sr); }
check(on.length === 3 && on.every((t, i) => Math.abs(t - i) < 0.012), 'beeps land on their seconds', on.map((x) => x.toFixed(3)).join(' '));
check(band(1.05, 0.04, 220) < band(1.6, 0.1, 220) * 0.6, 'music ducks under the beep', `${band(1.05, 0.04, 220).toFixed(3)} vs ${band(1.6, 0.1, 220).toFixed(3)}`);

/* ---- 2K and 4K, and encoders that are particular */
const large = async (short, o = {}) => { const r = await page.evaluate(async ([short, o]) => { const t = performance.now(), r = await K.exp.exportProject(P, { kind: 'video', short, fps: 30, quality: 'normal', from: 1, to: 1.2, ...o }, () => {}, new AbortController().signal); return { b: await K.b64(r.blob), ext: r.ext, ms: performance.now() - t }; }, [short, o]), f = await save(r.b, `${short}.${r.ext}`); return { f, ms: r.ms, v: JSON.parse(probe(f, '-show_streams', '-count_frames')).streams.find((x) => x.codec_type === 'video') }; };
for (const [short, name] of [[1440, '2K'], [2160, '4K']]) {
  const { f, ms, v } = await large(short), w = short * 16 / 9;
  check(v.codec_name === 'h264' && v.width === w && v.height === short && +v.nb_read_frames === 6 && readBits(rgb(f, 0.001, w, short), w, short, 3) === 60, `${name} export`, `${v.width}x${v.height} ${v.codec_name}, ${v.nb_read_frames} frames, ${Math.round(ms / 6)} ms each`);
}
// Where a phone's encoder chip takes upright pictures only lying on their side, the film is written so, with a mark by which players turn it: as a phone's
// camera writes an upright video. Here it is asked for by hand. To whoever plays it, it has to be the same film: ffmpeg turns it by that mark
const lying = await large(720, { side: true }), mark = lying.v.side_data_list?.find((x) => x.rotation !== undefined)?.rotation, counted = readBits(rgb(lying.f, 0.001, 1280, 720), 1280, 720, 3);
check(lying.v.codec_name === 'h264' && lying.v.width === 720 && lying.v.height === 1280 && Math.abs(mark) === 90 && +lying.v.nb_read_frames === 6 && counted === 60, 'a film written on its side plays upright, with the right pictures', `${lying.v.width}x${lying.v.height} in the file, to be turned by ${mark}, ${lying.v.nb_read_frames} frames, the first counts ${counted}`);
const side = await page.evaluate(async () => { const r = await K.exp.exportProject(P, { kind: 'video', short: 480, fps: 30, quality: 'normal', from: 1, to: 1.5, side: true }, () => {}, new AbortController().signal); return { way: r.way, w: r.w, h: r.h, pace: r.pace }; });
check(/, on its side/.test(side.way.split(' (before that')[0]) && side.w === 854 && side.h === 480, 'and the app says so, and knows its size as it is shown', JSON.stringify(side).slice(0, 200));
// A chip that says no to the film as it is and yes to its pictures on their side, and then does not take them: this machine has no encoder chip at all, so
// whatever is asked of one alone fails. The film is made as it always was, and says what was tried before
await page.evaluate(() => { const V = VideoEncoder, ask = V.isConfigSupported.bind(V); window.ASK0 = V.isConfigSupported; V.isConfigSupported = async (c) => (c.hardwareAcceleration === 'prefer-hardware' ? { supported: c.height > c.width, config: c } : ask(c)); });
const lied = await page.evaluate(async () => { const r = await K.exp.exportProject(P, { kind: 'video', short: 480, fps: 30, quality: 'normal', from: 1, to: 1.5, mbps: 1.37 }, () => {}, new AbortController().signal); return { way: r.way, b: await K.b64(r.blob), ext: r.ext, pace: r.pace }; });
await page.evaluate(() => { VideoEncoder.isConfigSupported = window.ASK0; });
const liedAt = await save(lied.b, `lied.${lied.ext}`), liedV = JSON.parse(probe(liedAt, '-show_streams', '-count_frames')).streams.find((x) => x.codec_type === 'video');
check(/^[^(]*\(before that [^)]*on its side for the chip: /.test(lied.way) && !/on its side/.test(lied.way.split(' (before that')[0]) && liedV.width === 854 && liedV.height === 480 && !liedV.side_data_list?.some((x) => x.rotation) && +liedV.nb_read_frames === 15 && readBits(rgb(liedAt, 0.001, 1280, 720), 1280, 720, 3) === 60 && /encoder chip for this size: no, but for pictures on their side/.test(lied.pace), 'a chip that takes pictures on their side only in words leaves the film as it was', `${lied.way.slice(0, 260)}; ${liedV.width}x${liedV.height}, ${liedV.nb_read_frames} frames; ${lied.pace.split('; ').find((x) => x.startsWith('encoder chip'))}`);
// A phone that has no encoder for the film as it is, only a chip that says yes to its pictures on their side and then does not take them. Before films could
// lie on their side such a phone had no way at all, and the film was recorded while it played. That is what becomes of it now as well
await page.evaluate(() => { const V = VideoEncoder; window.ASK3 = V.isConfigSupported; V.isConfigSupported = async (c) => ({ supported: c.hardwareAcceleration === 'prefer-hardware' && c.height > c.width, config: c }); });
const taped = await page.evaluate(async () => { try { const r = await K.exp.exportProject(P, { kind: 'video', short: 480, fps: 30, quality: 'normal', from: 1, to: 2.5, mbps: 1.91 }, () => {}, new AbortController().signal); return { way: r.way ?? null, b: await K.b64(r.blob), ext: r.ext, w: r.w, h: r.h }; } catch (e) { return { error: String(e?.message ?? e) }; } });
await page.evaluate(() => { VideoEncoder.isConfigSupported = window.ASK3; });
const tapedV = taped.error ? null : JSON.parse(probe(await save(taped.b, `taped.${taped.ext}`), '-show_streams')).streams.find((x) => x.codec_type === 'video');
check(!taped.error && taped.way === null && tapedV?.width === 854 && tapedV?.height === 480, 'where only a chip for pictures on their side is there, and it does not take them, the film is recorded while it plays, as before', taped.error ?? `${tapedV?.codec_name} ${tapedV?.width}x${tapedV?.height} in a ${taped.ext}`);
// many Android phones offer H.264 in its Baseline profile only, and some say yes to one that then does not start
await page.evaluate(() => { const V = VideoEncoder, ask = V.isConfigSupported.bind(V); window.ASK = V.isConfigSupported; V.isConfigSupported = async (config) => (/^avc1\.(64|4d)/.test(config.codec) ? { supported: false, config } : ask(config)); });
const plain = await large(480, { fps: 24 });
check(plain.v.codec_name === 'h264' && /Baseline/.test(plain.v.profile), 'a phone with only the Baseline profile makes an MP4', plain.v.profile);
await page.evaluate(() => { VideoEncoder.isConfigSupported = window.ASK; const V = VideoEncoder.prototype, start = window.START = V.configure; V.configure = function (c) { if (c.codec.startsWith('avc1.64')) throw new DOMException('Encoder creation error', 'EncodingError'); return start.call(this, c); }; });
const second = await large(480, { fps: 25 });
check(second.v.codec_name === 'h264' && !/High/.test(second.v.profile), 'when an encoder does not start after all, the next one writes the film', second.v.profile);
await page.evaluate(() => { VideoEncoder.prototype.configure = window.START; });
/* ---- another app takes the chips away, or this one is not on the screen for a while */
/** How far two films are apart, picture by picture: the worst one in decibels (more is better), and how many there are. */
const apart = (one, two) => { const l = execFileSync('ffmpeg', ['-v', 'error', '-i', one, '-i', two, '-lavfi', '[0:v][1:v]psnr=stats_file=-', '-f', 'null', '-'], { maxBuffer: 1e8 }).toString().trim().split('\n').map((x) => (/psnr_y:(\S+)/.exec(x)[1] === 'inf' ? 99 : +/psnr_y:(\S+)/.exec(x)[1])); return { n: l.length, worst: Math.min(...l), at: l.indexOf(Math.min(...l)) }; };
/** Exports the film while `bad` breaks things. It gets the number of the picture on its way to the encoder. */
const under = async (name, bad, o = {}, prep = () => {}) => {
  await page.evaluate(`window.BAD = ${bad}; (${prep})()`);
  const r = await page.evaluate(async (o) => {
    const V = window.VideoEncoder, G = HTMLCanvasElement.prototype.getContext;
    const S = (window.X = { n: 0, encoders: 0, decoders: [], gl: null, hidden: false, shown: 0 });
    window.VideoEncoder = class extends V {
      constructor(init) { super(init); S.encoders++; this.tell = init.error; }
      encode(...a) { S.n++; if (window.BAD(S.n, this) !== 'gone') super.encode(...a); }
      take() { this.close(); this.tell(new DOMException('taken away', 'EncodingError')); return 'gone'; }
    };
    const D = window.VideoDecoder;
    window.VideoDecoder = class extends D { constructor(init) { super(init); S.decoders.push(this); this.tell = init.error; } take() { if (this.state !== 'closed') { this.close(); this.tell(new DOMException('taken away', 'EncodingError')); } } };
    HTMLCanvasElement.prototype.getContext = function (...a) { const x = G.apply(this, a); if (a[0] === 'webgl2') S.gl = x; return x; };
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => S.hidden });
    S.go = (ms) => { S.hidden = true; document.dispatchEvent(new Event('visibilitychange')); const n = S.n; setTimeout(() => { S.shown = S.n - n; S.hidden = false; document.dispatchEvent(new Event('visibilitychange')); }, ms); };
    const t = performance.now();
    try {
      const r = await K.exp.exportProject(P, { kind: 'video', short: 720, fps: 30, quality: 'normal', ...o }, () => {}, new AbortController().signal);
      return { b: await K.b64(r.blob), ext: r.ext, n: S.n, encoders: S.encoders, decoders: S.decoders.length, shown: S.shown, missing: r.missing, way: r.way, ms: performance.now() - t };
    } catch (e) { return { error: String(e?.message ?? e), n: S.n, encoders: S.encoders }; } finally { window.VideoEncoder = V; window.VideoDecoder = D; HTMLCanvasElement.prototype.getContext = G; delete document.hidden; }
  }, o);
  if (r.error) return r;
  const f = await save(r.b, `${name}.${r.ext}`), s = JSON.parse(probe(f, '-show_streams')).streams;
  delete r.b;
  return { ...r, f, ...apart(f, out), sound: +(s.find((x) => x.codec_type === 'audio')?.duration ?? JSON.parse(probe(f, '-show_format')).format.duration) };
};
const whole = (r, least = 30) => !r.error && r.n > 0 && r.worst > least && Math.abs(r.sound - 6) < 0.06 && !r.missing.length, tell = (r) => r.error ?? `${r.encoders} encoders, ${r.decoders} decoders, worst picture ${r.at} with ${r.worst.toFixed(1)} dB, sound ${r.sound.toFixed(2)} s, ${(r.ms / 1000).toFixed(1)} s`;
const same = await under('same', '() => {}');
check(whole(same) && same.encoders === 1, 'the same film once more, to compare with', tell(same));
const torn = await under('torn', '(n, e) => (n === 45 || n === 60 ? e.take() : undefined)');
check(whole(torn, same.worst - 6) && torn.encoders === 3, 'an encoder that is taken away twice is replaced, and no picture is missing, doubled or wrong', tell(torn));
const dark = await under('dark', "(n) => { if (n === 70) X.gl.getExtension('WEBGL_lose_context').loseContext(); }");
check(whole(dark, same.worst - 6), 'the same when the graphics chip is gone for a moment', tell(dark));
// A phone whose encoder chip takes films only with the bits kept constant, and whose encoder program takes every wording: the chip is asked first, in its
// own wording. Here that chip says yes, takes the pictures and never gives one back. The program made this phone's films until now, and it has to get its
// turn: the silence of the chip is not its own
const stuck = await under('stuck', "(n, e) => { if (e.cfg?.bitrateMode !== 'constant') return undefined; e.held = (e.held ?? 0) + 1; if (e.held === 1) Object.defineProperty(e, 'encodeQueueSize', { get: () => e.held }); return 'gone'; }", { mbps: 2.71 }, () => {
  const V = VideoEncoder, ask = V.isConfigSupported.bind(V);
  window.ASK1 = V.isConfigSupported; window.START1 = V.prototype.configure;
  V.isConfigSupported = async (c) => (c.hardwareAcceleration === 'prefer-hardware' ? { supported: c.bitrateMode === 'constant', config: c } : ask(c));
  V.prototype.configure = function (c) { this.cfg = c; return window.START1.call(this, c); };
});
await page.evaluate(() => { VideoEncoder.isConfigSupported = window.ASK1; VideoEncoder.prototype.configure = window.START1; });
check(whole(stuck, same.worst - 8) && stuck.ext === 'mp4' && /^avc \(before that avc \(constant\): [^;]*no answer[^;)]*\)$/.test(stuck.way ?? ''), "a chip that takes the pictures and never answers does not keep the encoder program from its turn", `${tell(stuck)}; ${stuck.ext}; ${(stuck.way ?? '').slice(0, 220)}`);
// the same while a film is written with its pictures on their side: the new drawer has to lay them on their side again
const LOSE = "(n) => { if (n === 70) X.gl.getExtension('WEBGL_lose_context').loseContext(); }";
const darkSide = await under('dark-side', LOSE, { side: true });
check(whole(darkSide, same.worst - 6) && /on its side.*begun anew/.test((darkSide.way ?? '').split(' (before that')[0]), 'and when it is gone for a moment while a film is written on its side', `${tell(darkSide)}; ${darkSide.way ?? ''}`);
// A chip that is gone before the first picture, when the canvas is made: that is no canvas that came out too small, which would end the film at once.
// The first drawer of the film loses its chip as it is made, upright and on its side
const fromStart = () => { const G0 = (window.G0 = HTMLCanvasElement.prototype.getContext); let done = false; HTMLCanvasElement.prototype.getContext = function (...a) { const x = G0.apply(this, a); if (a[0] === 'webgl2' && x && !done) { done = true; x.getExtension('WEBGL_lose_context').loseContext(); } return x; }; };
for (const [name, o] of [['upright', {}], ['on its side', { side: true }]]) {
  const r = await under(`dark-start-${o.side ? 'side' : 'up'}`, '() => {}', o, fromStart);
  await page.evaluate(() => { HTMLCanvasElement.prototype.getContext = window.G0; });
  check(whole(r, same.worst - 6) && /begun anew/.test(r.way ?? '') && !!o.side === /on its side/.test((r.way ?? '').split(' (before that')[0]), `and when it is gone before the first picture of a film written ${name}`, `${tell(r)}; ${r.way ?? ''}`);
}
/** The colour of a clip that is one colour, as a new drawer has it. */
const card = () => page.evaluate(async () => {
  const [{ Compositor }, { stillFrame }] = await Promise.all([import('/src/engine/gl/compositor.ts'), import('/src/engine/media/live.ts')]), p = K.model.newProject({ w: 64, h: 64, main: [K.model.newMedia('color:#e08030', 2, { fit: 'fill' })] });
  const c = new Compositor(document.createElement('canvas')), { px } = c.pixels(p, 1, (m, t, q) => stillFrame(q, m, t, () => {}), {}, 64); c.dispose(); return [...px.slice(0, 4)].join();
});
const cards = [await card()];
const cdp = await browser.newBrowserCDPSession();
await page.exposeFunction('crash', () => cdp.send('Browser.crashGpuProcess').catch((e) => String(e)));
const crashed = await under('crashed', '(n) => { if (n === 65) void window.crash(); }');
check(whole(crashed, same.worst - 6), 'and when the whole graphics process crashes', tell(crashed));
cards.push(await card());
check(cards.every((x) => x === '224,128,48,255'), 'clips of one colour keep it then', cards.join(' | '));
const deaf = await under('deaf', '(n) => { if (n === 50) for (const d of X.decoders) d.take(); }');
check(whole(deaf, same.worst - 6) && deaf.decoders > same.decoders, 'and when the video chip stops reading the clips', tell(deaf));
const left = await under('left', '(n) => { if (n === 40) X.go(900); }', {}, () => K.stop.needsScreen(true));
check(whole(left, same.worst - 6) && left.shown <= 5 && left.ms > 900, 'where only the app on the screen may draw, the film waits and goes on when it is back', `${tell(left)}, ${left.shown} pictures meanwhile`);
const free = await under('free', '(n) => { if (n === 40) X.go(900); }', {}, () => K.stop.needsScreen(false));
check(whole(free, same.worst - 6) && free.shown > 5, 'elsewhere it goes on behind other apps', `${tell(free)}, ${free.shown} pictures meanwhile`);

/** Encoders that write something else than they were given, without a word. `how`: black, standing or mixed colours; `which` of them do it, and from which second on. */
const wrongly = async (name, how, which, o = {}, late = 0) => {
  await page.evaluate(([how, which, late]) => {
    const E = VideoEncoder.prototype, { encode, configure } = E, is = new RegExp(which); let kept = null;
    window.RIGHT = () => { Object.assign(E, { encode, configure }); kept?.close(); };
    E.configure = function (c) { this.bad = is.test(c.codec); return configure.call(this, c); };
    E.encode = function (f, opts) {
      if (!this.bad || f.timestamp < late * 1e6) return encode.call(this, f, opts);
      const w = f.displayWidth, h = f.displayHeight, x = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
      if (how === 'black') x.fillRect(0, 0, w, h);
      else if (how === 'standing') { if (opts?.keyFrame || !kept) { kept?.close(); kept = f.clone(); } x.drawImage(kept, 0, 0); }
      else { x.drawImage(f, 0, 0); const d = x.getImageData(0, 0, w, h); for (let i = 0; i < d.data.length; i += 4) [d.data[i], d.data[i + 2]] = [d.data[i + 2], d.data[i]]; x.putImageData(d, 0, 0); }
      const g = new VideoFrame(x.canvas, { timestamp: f.timestamp, duration: f.duration ?? undefined }); encode.call(this, g, opts); g.close();
    };
  }, [how, which, late]);
  try { return await under(name, '() => {}', o); } finally { await page.evaluate(() => window.RIGHT()); }
};
for (const [how, says] of [['black', 'empty pictures'], ['standing', 'standing pictures'], ['mixed', 'other colours']]) {
  const r = await wrongly(how, how, '^avc1.64');
  check(whole(r, same.worst - 6) && r.way.includes(says) && !/^avc1\.64/.test(r.way), `an encoder that writes ${how === 'mixed' ? 'mixed up colours' : `${how} pictures`} is found out, and the next one makes the film`, `${tell(r)}, ${r.way}`);
}
const none = await wrongly('none', 'black', '.');
check(!none.error && none.n === 180 && /look wrong/.test(none.way), 'when all of them seem to be wrong there is a film nevertheless', `${none.error ?? none.way}`);
const turns = (none.way?.match(/empty pictures/g) ?? []).length, others = (none.way?.match(/vp\d[^:;]*: empty/g) ?? []).map((x) => x.slice(0, 3));
check(turns > 2 && others.length > 1 && new Set(others).size === others.length, 'and once two kinds of film looked wrong, each other kind gets one turn', `${turns} turns: ${others}`);

/* ---- templates from other people that are damaged, or made to do harm: the same ones each time */
const hurt = await page.evaluate(async () => {
  const [{ goodProject }, { TEMPLATES }] = await Promise.all([import('/src/engine/check.ts'), import('/src/data/templates.ts')]), { player, mixer, model } = K, bad = [];
  let seed = 11, n = 0, none = 0;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648, of = (l) => l[Math.floor(rnd() * l.length)];
  const odd = [null, '', 'constructor', '__proto__', -1, 0, 1e300, 5.5, [], {}, [[]], [null], { length: 5 }, true, 1e9, -1e9, 0.0001, 'none'], spots = (x, l = []) => { if (x && typeof x === 'object') for (const k of Object.keys(x)) { l.push([x, k]); spots(x[k], l); } return l; };
  for (let i = 0; i < 90; i++) {
    const from = seed, p = JSON.parse(JSON.stringify(of(TEMPLATES).make())), l = spots(p);
    for (let c = 1 + Math.floor(rnd() * 8); c > 0; c--) { const [at, key] = of(l); if (rnd() < 0.2) delete at[key]; else at[key] = rnd() < 0.3 ? JSON.parse(JSON.stringify(of(l)[0])) : of(odd); }
    try {
      const q = goodProject(JSON.parse(JSON.stringify(p)));
      if (!q) { none++; continue; }
      const end = model.duration(q), t = performance.now();
      for (const at of [0, end * 0.3, end * 0.77]) player.comp.pixels(q, at, player.frames.provider, {}, 120);
      mixer.mix(mixer.sounds(q), Math.round(end * 24000), 4800);
      n++;
      if (performance.now() - t > 5000) bad.push(`${from}: slow`);
    } catch (e) { bad.push(`${from}: ${e?.stack ?? e}`.slice(0, 300)); }
  }
  return { n, none, bad };
});
check(hurt.n > 60 && !hurt.bad.length, 'damaged templates are drawn and mixed without a fault', hurt.bad.join(' | ') || `${hurt.n} drawn, ${hurt.none} refused`);

/* ---- parts of the phone that never answer, as happens now and then on Android. The long waits are 20 times shorter here */
const BREAK = (how) => {
  const T = window.setTimeout.bind(window), I = window.setInterval.bind(window), never = () => new Promise(() => {});
  window.setTimeout = (f, ms, ...a) => T(f, ms >= 5000 ? ms / 20 : ms, ...a); window.setInterval = (f, ms, ...a) => I(f, ms >= 5000 ? ms / 20 : ms, ...a);
  /** Says yes to everything, takes what it is given, and that is the last that is heard of it. */
  const deaf = (name, ask, then = () => {}) => { window[name] = class { static isConfigSupported(c) { return ask(c); } state = 'unconfigured'; encodeQueueSize = 0; decodeQueueSize = 0; constructor(init) { this.init = init; } configure() { this.state = 'configured'; } addEventListener() {} removeEventListener() {} reset() {} close() { this.state = 'closed'; } encode() { this.encodeQueueSize++; then(this); } decode() { this.decodeQueueSize++; } flush() { return never(); } }; };
  const real = (name) => { const X = window[name]; return (c) => X.isConfigSupported(c); }, aac = async (config) => ({ supported: true, config });
  if (how === 'song') deaf('AudioEncoder', aac);
  if (how === 'song dies') deaf('AudioEncoder', aac, (e) => { e.state = 'closed'; e.init.error(new DOMException('taken away', 'EncodingError')); });
  if (how === 'song unknown') deaf('AudioEncoder', never);
  if (how === 'film') deaf('VideoEncoder', real('VideoEncoder'));
  if (how === 'clip' || how === 'clip and player') deaf('VideoDecoder', real('VideoDecoder'));
  if (how === 'clip and player') window.LATER = () => { Object.defineProperty(HTMLMediaElement.prototype, 'src', { get: () => '', set() {} }); };
  if (how === 'clip unknown') VideoDecoder.isConfigSupported = never;
  // A chip that refuses the file, or gives up after some pictures, while the web view has a decoder of its own. The page's player is no way out here either
  if (how.startsWith('chip')) {
    const D = window.VideoDecoder, most = how === 'chip late' ? 40 : 0, asked = (window.asked = []);
    window.VideoDecoder = class extends D {
      constructor(init) { super(init); this.tell = init.error; this.left = most; }
      configure(c) { this.chip = c.hardwareAcceleration !== 'prefer-software'; asked.push(this.chip ? 'chip' : 'own'); super.configure(c); }
      decode(...a) { if (!this.chip || this.left-- > 0) return super.decode(...a); if (this.state !== 'closed') { this.close(); T(() => this.tell(new DOMException('Decoding error.', 'EncodingError'))); } }
    };
    Object.defineProperty(HTMLMediaElement.prototype, 'src', { get: () => '', set() {} });
  }
  if (how === 'no sound') { AudioDecoder.isConfigSupported = async () => ({ supported: false }); OfflineAudioContext.prototype.decodeAudioData = () => Promise.reject(new Error('no')); }
};
const broken = async (how) => {
  const q = await browser.newPage(), warned = [];
  q.on('console', (m) => { if (m.type() === 'warning') warned.push(m.text().slice(0, 200)); });
  await q.addInitScript(BREAK, how);
  await q.goto(`${s.url}/tests/e2e/engine.html`);
  await q.waitForFunction(() => window.K, null, { timeout: 60000 });
  const r = await q.evaluate(async (f) => {
    const a = await K.assets.importFile(K.file(f, 'count.mp4', 'video/mp4')), { model: m } = K, p = m.newProject({ w: 1280, h: 720, main: [m.newMedia(a.id, 3)] });
    window.LATER?.();
    try { const r = await K.exp.exportProject(p, { kind: 'video', short: 360, fps: 30, quality: 'normal' }, () => {}, new AbortController().signal); const x = { b: await K.b64(r.blob), ext: r.ext, missing: r.missing, silent: r.silent, pace: r.pace, thumb: a.thumb?.length ?? 0 };
      if (!window.asked) return x;
      // everything else that looks at the pictures of a clip
      const { grabStill, reverseClip } = await import('/src/engine/media/tools.ts'), { look } = await import('/src/engine/media/watch.ts'), { stripOf } = await import('/src/engine/media/assets.ts'), no = new AbortController().signal, seen = [];
      await look(a.id, 1, 2, 160, () => (d, t) => { seen.push(Math.round(t * 30)); }, { on: () => {}, stop: no });
      const still = await grabStill(a.id, 1), back = await reverseClip(a.id, 0, 1, () => {}, no), one = stripOf(a.id);
      for (let i = 0; i < 100 && one.frames.filter(Boolean).length < one.frames.length; i++) await new Promise((ok) => setTimeout(ok, 100));
      return { ...x, asked: window.asked.join(' '), seen: `${seen[0]}-${seen.at(-1)}, ${seen.length}`, still: still.w, back: back.dur, strip: `${one.frames.filter(Boolean).length} of ${one.frames.length}` };
    } catch (e) { return { error: String(e?.message ?? e) }; }
  }, c.b64('count.mp4'));
  r.warned = warned; await q.close();
  if (r.error) return r;
  const f = await save(r.b, `${how.replace(/ /g, '-')}.${r.ext}`), l = JSON.parse(probe(f, '-show_streams', '-count_frames')).streams, v = l.find((x) => x.codec_type === 'video'), a = l.find((x) => x.codec_type === 'audio');
  delete r.b;
  return { ...r, frames: +v.nb_read_frames, right: [0, 1, 2.5].every((t) => readBits(rgb(f, t + 0.001, 640, 360), 640, 360, 3) === Math.round(t * 30)), sound: a ? `${a.codec_name} ${(+a.duration).toFixed(1)}` : '' };
};
const good = (r) => !r.error && r.frames === 90 && r.right && r.sound === 'aac 3.0' && !r.missing.length, all = async (l) => { const o = []; for (let i = 0; i < l.length; i += 4) o.push(...(await Promise.all(l.slice(i, i + 4).map(broken)))); return o; };
const [song, dies, unknown, clip, askClip, film, dead, mute, chip, chipLate] = await all(['song', 'song dies', 'song unknown', 'clip', 'clip unknown', 'film', 'clip and player', 'no sound', 'chip', 'chip late']);
check([song, dies, unknown].every((r) => good(r) && !r.silent.length), "when the phone's sound encoder does not answer, breaks or cannot be asked, the app writes the sound itself", [song, dies, unknown].map((r) => r.error ?? r.sound).join(' | '));
check([clip, askClip].every((r) => good(r) && !r.silent.length), "when the video decoder does not answer, the phone's own player reads the clip", [clip, askClip].map((r) => r.error ?? `${r.frames} frames`).join(' | '));
const byItself = (r) => good(r) && !r.warned.some((x) => /read back/.test(x)) && r.thumb > 500 && r.seen === '30-59, 30' && r.still === 1280 && Math.abs(r.back - 1) < 0.05 && /^(\d+) of \1$/.test(r.strip);
check(byItself(chip) && /avc 1280x720 [^;]*, decoded by the program/.test(chip.pace) && !/sought/.test(chip.pace) && chip.asked.startsWith('chip own'), 'where the decoder chip refuses a clip, the web view decodes it by itself, for the film and for every tool', JSON.stringify(chip));
check(byItself(chipLate) && !/sought/.test(chipLate.pace) && /chip chip/.test(chipLate.asked), 'and one that gives up after a while is asked once more', JSON.stringify(chipLate));
check(film.error === 'no answer from the video encoder', 'when no video encoder answers, the export ends and says so', film.error);
check(dead.error === 'no answer from the video decoder', 'when nothing on the phone reads videos any more, it ends as well, and makes no black film', dead.error);
check(good(mute) && mute.silent.join() === 'count', 'a clip whose sound cannot be read is named', JSON.stringify(mute));

/* ---- in a private window a file of its own would be no use, as everything there is only memory */
const secret = await page.evaluate(async () => { const F = await import('/src/engine/export/filmFile.ts'), f = await F.filmFile(); return [!!f, await F.clearFilms()].join(); });
check(secret === 'false,0', 'a private window gets no files for films', secret);

/* ---- a long film is written into a file of its own while it is made. `hit` is what that file says from the third piece on */
const room = c.at(`browser-${Date.now()}`), disk = await chromium.launchPersistentContext(room, { args: ['--autoplay-policy=no-user-gesture-required'] }), own = await disk.newPage();
await own.addInitScript(() => {
  const Real = window.Worker, T = window.setTimeout.bind(window);
  window.setTimeout = (f, ms, ...a) => T(f, ms > 60000 && ms < 90000 ? 200 : ms, ...a); // so long a file that was stored elsewhere stays, for those who still read it
  window.Worker = class extends Real {
    constructor(u, o) { super(u, o); this.film = /filmFile/.test(String(u)); }
    postMessage(m, t) { if (this.film && m.op === 'write' && ++window.pieces > 2 && window.hit) setTimeout(() => this.onmessage({ data: { ...window.hit, n: m.n } })); else super.postMessage(m, t); }
  };
  window.films = async () => { const l = []; try { for await (const [k, f] of (await (await navigator.storage.getDirectory()).getDirectoryHandle('films')).entries()) l.push([k, (await f.getFile()).size]); } catch { /* none yet */ } return l; };
});
await own.goto(`${s.url}/tests/e2e/engine.html`);
await own.waitForFunction(() => window.K, null, { timeout: 60000 });
await own.evaluate(async (f) => {
  const a = await K.assets.importFile(K.file(f, 'count.mp4', 'video/mp4')), { model: m } = K;
  window.LONG = m.newProject({ w: 1280, h: 720, main: [m.newMedia(a.id, 3)], layers: [m.newFx('static', 0, 3, { fx: { id: 'static', amt: 0.25, speed: 1 } })] });
}, c.b64('count.mp4'));
const long = async (name, hit = null, free, mbps = 80) => {
  const r = await own.evaluate(async ([hit, free, mbps]) => {
    Object.assign(window, { hit, pieces: 0 }); (await import('/src/lib/db.ts')).roomRules({ left: async () => free ?? undefined });
    const { inFile, letGo } = await import('/src/engine/export/filmFile.ts');
    let seen, r;
    try { r = await K.exp.exportProject(LONG, { kind: 'video', short: 720, fps: 30, quality: 'normal', mbps }, (x) => { if (x.stage === 'render' && x.done > 0.7) seen ??= films(); }, new AbortController().signal); } catch (e) { return { error: e.message, pieces, left: (await films()).length }; }
    const b = await K.b64(r.blob), was = pieces, before = (await films()).length, own = inFile(r.blob); await letGo(r.blob);
    return { b, own, size: r.blob.size, type: r.blob.type, pieces: was, during: await seen, before, left: (await films()).length, gone: await r.blob.slice(0, 9).arrayBuffer().then(() => false, () => true) };
  }, [hit, free, mbps]);
  if (r.error) return r;
  const f = await save(r.b, `${name}.mp4`), l = JSON.parse(probe(f, '-show_streams', '-count_frames')).streams, v = l.find((x) => x.codec_type === 'video'), a = l.find((x) => x.codec_type === 'audio'); delete r.b;
  return { ...r, whole: +v.nb_read_frames === 90 && [0, 1, 2.5].every((t) => readBits(rgb(f, t + 0.001, 1280, 720), 1280, 720, 3) === Math.round(t * 30)) && Math.abs(a.duration - 3) < 0.03 };
};
const file = await long('own');
const late = await own.evaluate(async () => {
  Object.assign(window, { hit: null, pieces: 0 });
  const c = new AbortController(), said = await K.exp.exportProject(LONG, { kind: 'video', short: 720, fps: 30, quality: 'normal', mbps: 80 }, (x) => { if (x.stage === 'finish') c.abort(); }, c.signal).then(() => 'a film', (e) => (e instanceof K.exp.Cancelled ? 'stopped' : e.message)), there = (await films()).length;
  for (let i = 0; i < 100 && (await films()).length; i++) await new Promise((ok) => setTimeout(ok, 100));
  return { said, there, left: (await films()).length };
});
const noFile = await long('own-short', null, 70e6), brim = await long('own-brim', null, 50e6, 400), fills = await long('own-full', { full: true, err: 'QuotaExceededError' }), breaks = await long('own-broken', { err: 'NotReadableError' }), later = await long('own-later');
check(file.whole && file.pieces > 3 && file.during.length === 1 && file.during[0][1] > 4e6 && file.type === 'video/mp4', 'a long film is written into a file while it is made, and comes out whole', JSON.stringify(file));
check(file.own && file.before === 1 && file.left === 0 && file.gone, 'that file goes when nobody needs the film any more', JSON.stringify(file));
check(noFile.whole && !noFile.pieces && !noFile.own, 'one that memory can hold does not take the last room of a phone', JSON.stringify(noFile));
check([brim, fills].every((r) => r.error === 'no room' && r.left === 0) && brim.pieces === 0, 'when the room runs out it stops, and gives back what it had', JSON.stringify([brim, fills]));
check(late.said === 'stopped' && late.there === 1 && late.left === 0, 'stopped while its end was written, a film leaves no file behind', JSON.stringify(late));
check(breaks.whole && breaks.pieces === 3 && breaks.left === 0 && later.whole && !later.pieces, 'when that file breaks, the film begins again without one', JSON.stringify([breaks, later]));
const old = await own.evaluate(async () => {
  const F = await import('/src/engine/export/filmFile.ts'), d = await (await navigator.storage.getDirectory()).getDirectoryHandle('films', { create: true });
  for (const n of ['1000-1', `${Date.now()}-7`]) await d.getFileHandle(n, { create: true });
  return [await F.clearFilms(864e5), (await films()).length, await F.clearFilms(), (await films()).length].join();
});
check(old === '1,1,1,0', 'what was left behind when the app was closed goes at the next start', old);

/* the same for small copies, clips that play backwards, and recordings of the camera */
await own.reload(); await own.waitForFunction(() => window.K, null, { timeout: 60000 });
heavy(c.dir);
const made = await own.evaluate(async (f) => {
  const [F, T, R, A] = await Promise.all(['export/filmFile', 'media/tools', 'media/remake', 'media/assets'].map((x) => import(`/src/engine/${x}.ts`))), src = K.file(f, 'heavy.mov', 'video/quicktime'), stop = new AbortController().signal;
  window.hit = null; F.rules.from = 1e5;
  const at = [], copy = await R.remake(src, { w: 640, h: 360, fps: 30, bitrate: 2e6, every: 0.4, asIs: true }, (d) => at.push(d), stop), one = { own: F.inFile(copy), b: await K.b64(copy), at };
  await F.letGo(copy); one.left = (await films()).length;
  const a = await A.importFile(src), r = await T.reverseClip(a.id, 1, 4, () => {}, stop), first = F.inFile(await A.blobOf(r.id)); await A.settled(r.id);
  const b = await A.blobOf(r.id), two = { first, own: F.inFile(b), type: b.type };
  for (let i = 0; i < 20 && (await films()).length; i++) await new Promise((ok) => setTimeout(ok, 100));
  return { copy: one, back: { ...two, left: (await films()).length, b: await K.b64(b) } };
}, c.b64('heavy.mov'));
const small = await save(made.copy.b, 'own-copy.mp4'), back = await save(made.back.b, 'own-back.mp4'), shows = (f, l) => l.map(([t, n]) => Math.abs(readBits(rgb(f, t + 0.001, 1280, 720), 1280, 720, 3) - n)); delete made.copy.b; delete made.back.b;
check(made.copy.own && made.copy.left === 0 && made.copy.at[0] === 0 && made.copy.at.every((x, i, l) => !i || x > l[i - 1]) && Math.max(...shows(small, [[0, 0], [2, 60], [5, 150]])) <= 1, 'a small copy of a heavy video is made in such a file', JSON.stringify([made.copy, shows(small, [[0, 0], [2, 60], [5, 150]])]));
check(made.back.first && !made.back.own && made.back.left === 0 && Math.max(...shows(back, [[0.1, 116], [1.5, 74], [2.8, 35]])) <= 1, 'a clip that plays backwards as well, and it stays when it is stored', JSON.stringify([made.back, shows(back, [[0.1, 116], [1.5, 74], [2.8, 35]])]));
const filmed = (hit) => own.evaluate(async ([f, hit]) => {
  const [F, C, A] = await Promise.all(['export/filmFile', 'media/camera', 'media/assets'].map((x) => import(`/src/engine/${x}.ts`))), all = await K.file(f, 'x.mp4', 'video/mp4').arrayBuffer(); let full = 0;
  Object.assign(window, { hit, pieces: 0 }); F.rules.from = 8e6;
  const r = new C.Roll(() => { full++; });
  for (let i = 0; i < all.byteLength; i += 1.7e6) { r.add(new Blob([all.slice(i, i + 1.7e6)])); await new Promise((ok) => setTimeout(ok, 40)); }
  const b = await r.end('video/mp4'), was = pieces, got = new Uint8Array(await b.arrayBuffer()), want = new Uint8Array(all), same = got.length === want.length && got.every((x, i) => x === want[i]), own = F.inFile(b), during = (await films()).length;
  window.hit = null;
  const fewer = async (n) => { for (let i = 0; i < 20 && (await films()).length > n; i++) await new Promise((ok) => setTimeout(ok, 100)); return (await films()).length; }; // a file goes a moment after it was let go
  const whole = await C.mend(b), then = await fewer(1), a = await A.importFile(whole, 'take.mp4'); await A.settled(a.id); await fewer(0);
  return { size: all.byteLength, pieces: was, same, own, during, new: whole !== b, then, dur: a.dur, full, kept: (await A.blobOf(a.id)).size === whole.size, left: (await films()).length };
}, [c.b64('own.mp4'), hit]);
const takes = [await filmed(null), await filmed({ full: true }), await filmed({ err: 'NotReadableError' })], [fine, noRoom, torn2] = takes;
check(takes.every((r) => r.same && r.own && r.during === 1 && r.new && Math.abs(r.dur - 3) < 0.05 && r.kept && r.left === 0), 'a long recording of the camera goes into such a file, and nothing of it is lost', JSON.stringify(takes));
check(fine.pieces > 5 && !fine.full && fine.then === 1 && noRoom.full === 1 && noRoom.pieces === 3 && !torn2.full && torn2.pieces === 3, 'the camera hears when the room runs out', JSON.stringify(takes.map((r) => [r.pieces, r.full])));
await disk.close();
/* Chrome has a list of how much a page has stored, and does not count everything that goes into these files. The list must not say less than nothing: Chrome 133 reads that as 4 GB,
   and then stores nothing more on a small phone. What happens to it is only seen after a new start: a film that was made and let go, one that was left behind, and one that the browser has counted. */
const list = () => { const d = join(room, 'Default/File System'), l = readdirSync(d).map((x) => join(d, x, 't/.usage')).filter((x) => existsSync(x)); return { file: l[0], n: l.length === 1 && readFileSync(l[0]).length > 23 ? Number(readFileSync(l[0]).readBigInt64LE(16)) : NaN }; };
const again = async (what) => { const d = await chromium.launchPersistentContext(room), p = await d.newPage(); await p.goto(`${s.url}/tests/e2e/engine.html`); await p.waitForFunction(() => window.K, null, { timeout: 60000 }); const r = await p.evaluate(what); await d.close(); return [r, list().n].join(' '); };
const nine = async () => { const F = await import('/src/engine/export/filmFile.ts'), f = await F.filmFile(); await f.write(new Uint8Array(9e6), 0); return { F, f }; };
const over = [
  await again(`(${nine})().then(async ({ F, f }) => { await F.letGo(await f.blob('video/mp4')); return 'let go'; })`),
  await again(`(${nine})().then(async ({ f }) => { await f.blob('video/mp4'); return 'left'; })`),
  await again(async () => { const F = await import('/src/engine/export/filmFile.ts'); return `cleared ${await F.clearFilms()}`; }),
  await again(`(${nine})().then(async ({ f }) => { await f.blob('video/mp4'); return 'left'; })`),
];
rmSync(list().file);
over.push(await again(async () => { const F = await import('/src/engine/export/filmFile.ts'); return `counted, cleared ${await F.clearFilms()}`; }));
check(over.length === 5 && over.every((x) => { const n = +x.split(' ').pop(); return n >= 0 && n < 1e4; }) && over.filter((x) => /cleared 1/.test(x)).length === 2, "the browser's own count of what is stored stays right", over.join(' | '));
rmSync(room, { recursive: true, force: true });

/* ---- other formats */
const gif = await save((await page.evaluate(async () => { const r = await K.exp.exportProject(P, { kind: 'gif', short: 240, fps: 10, quality: 'normal', from: 0.5, to: 2 }, () => {}, new AbortController().signal); return K.b64(r.blob); })), 'out.gif');
const gp = JSON.parse(probe(gif, '-show_streams', '-count_frames')).streams[0];
check(gp.codec_name === 'gif' && +gp.nb_read_frames === 15 && gp.height === 240, 'GIF export', `${gp.width}x${gp.height}, ${gp.nb_read_frames} frames`);
const m4a = await save((await page.evaluate(async () => { const r = await K.exp.exportProject(P, { kind: 'audio', short: 0, fps: 30, quality: 'normal' }, () => {}, new AbortController().signal); return K.b64(r.blob); })), 'out.m4a');
check(Math.abs(JSON.parse(probe(m4a, '-show_format')).format.duration - 6) < 0.06, 'sound-only export');
await save((await page.evaluate(async () => K.b64(await K.exp.exportFrame(P, 1.5, 720, true)))), 'text.png');
const pf = JSON.parse(probe(c.at('text.png'), '-show_streams')).streams[0];
check(pf.pix_fmt.includes('a') && pf.width === 1280, 'text as see-through PNG', pf.pix_fmt);
const cancelled = await page.evaluate(async () => { const c = new AbortController(); setTimeout(() => c.abort(), 250); try { await K.exp.exportProject(P, { kind: 'video', short: 720, fps: 30, quality: 'normal' }, () => {}, c.signal); return false; } catch (e) { return e instanceof K.exp.Cancelled; } });
check(cancelled, 'export can be cancelled');
check(!errors.length, 'no page errors', errors.slice(0, 5).join(' | '));
console.log('files in', c.dir);
await browser.close(); await s.close();
finish();
