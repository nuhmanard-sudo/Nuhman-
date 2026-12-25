#!/usr/bin/env node
/** Reads real sound files the way the app does and measures what comes out of them. Run: node tests/e2e/sounds.mjs */
import { check, chromium, clips, finish, serve, tones } from './lib.mjs';

const c = clips(), s = await serve();
tones(c.dir);
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errors = [];
const open = async (before) => {
  const page = await browser.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  if (before) await page.addInitScript(before);
  await page.goto(`${s.url}/tests/e2e/engine.html`);
  await page.waitForFunction(() => window.K, null, { timeout: 60000 });
  return page;
};
/** What is in a file as the app has it: how loud each side is, everything that is not the tone against the tone, and when the sound begins. */
const read = (page, name, type, hz) => page.evaluate(async ([b, name, type, hz]) => {
  const a = await K.assets.importFile(K.file(b, name, type)), p = await K.pcm.ensurePcm(a.id), y = p.ch[0], w = (2 * Math.PI * hz) / p.sr, from = Math.round(p.sr), to = Math.round(p.sr * 1.9);
  let x = 0, z = 0, off = 0;
  for (let i = from; i < to; i++) { x += y[i] * Math.sin(w * i); z += y[i] * Math.cos(w * i); }
  x *= 2 / (to - from); z *= 2 / (to - from);
  for (let i = from; i < to; i++) off += (y[i] - x * Math.sin(w * i) - z * Math.cos(w * i)) ** 2;
  const size = p.ch.map((c) => { let t = 0; for (let i = from; i < to; i++) t += c[i] * c[i]; return Math.sqrt(t / (to - from)) / 32768; });
  return { id: a.id, sr: p.sr, dur: p.len / p.sr, size, noise: 10 * Math.log10(off / (to - from) / ((x * x + z * z) / 2)), begins: y.findIndex((v) => Math.abs(v) > 1600) / p.sr };
}, [c.b64(name), name, type, hz]);
const db = (r) => `everything else ${r.noise.toFixed(1)} dB, sides ${r.size.map((v) => v.toFixed(3)).join(' and ')}, from ${r.begins.toFixed(3)} s`, LOUD = 0.5 / Math.SQRT2;

const page = await open();
for (const [n, t] of [['tone.m4a', 'audio/mp4'], ['tone.mp3', 'audio/mpeg']]) { const r = await read(page, n, t, 5000); check(r.sr === 48000 && r.noise < -45 && r.size.every((v) => Math.abs(v / LOUD - 1) < 0.03), `${n}, with 44100 samples a second, has no noise of ours in it`, db(r)); }
const mid = await read(page, 'middle.m4a', 'audio/mp4', 440);
check(mid.size.length === 2 && mid.size.every((v) => v > LOUD * 0.45), 'the voice in the middle of a film with six channels is heard on both sides', db(mid));
const late = await read(page, 'late.mp4', 'video/mp4', 440);
check(Math.abs(late.begins - 0.5) < 0.03 && late.noise < -35, 'sound that begins later than the picture does so in the app', db(late));

/* ---- a phone that cannot take the sound out of a film itself: the browser reads it whole */
const old = await open(() => { AudioDecoder.isConfigSupported = async () => ({ supported: false }); });
const whole = await read(old, 'late.mp4', 'video/mp4', 440);
check(Math.abs(whole.begins - 0.5) < 0.03 && Math.abs(whole.dur - 3) < 0.1, 'also where the browser reads the whole sound at once', db(whole));
await old.close();

/* ---- sounds that have to be prepared */
const work = await page.evaluate(async (song) => {
  const { model: m, ops, mixer, pcm, assets } = K, post = Worker.prototype.postMessage; let jobs = 0, late = 0, want = 0;
  Worker.prototype.postMessage = function (x, ...a) { if (x?.op === 'process') { jobs++; if (x.job.pitch !== want) late++; } return post.call(this, x, ...a); };
  const a = await assets.importFile(K.file(song, 'song.mp3', 'audio/mpeg')), film = (pitch) => ops.addAudio(m.newProject(), m.newAudio(a.id, 'song', 0, 6, { id: 's', pitch }));
  await pcm.ensurePcm(a.id);
  // a finger on the slider: forty heights of the voice within a second
  const asked = [];
  for (let k = 1; k <= 40; k++) { const p = film((want = k / 4)); pcm.hold('test', mixer.sounds(p)); asked.push(mixer.prepareSounds(p)); await new Promise((f) => setTimeout(f, 16)); }
  await Promise.all(asked);
  const out = { jobs, late, last: mixer.soundsReady(film(10)), lost: mixer.lostSounds(film(10)).length };
  // the same one, wanted again after it had been given up
  const again = film(5.25); pcm.hold('test', mixer.sounds(again)); await mixer.prepareSounds(again); out.again = mixer.soundsReady(again);
  // a voice on a clip inside a combined clip, and one on the combined clip
  let p = ops.addAudio(m.newProject({ main: [m.newMedia('color:#000000', 6, { id: 'c' })] }), m.newAudio(a.id, 'song', 0, 6, { id: 'in', pitch: 3 }));
  const r = ops.combine(p, ['c', 'in']); p = ops.patch(r.p, r.id, (i) => ({ ...i, pitch: -3 }));
  pcm.hold('test', mixer.sounds(p));
  await Promise.race([mixer.prepareSounds(p), new Promise((f) => setTimeout(f, 20000))]);
  out.nested = mixer.soundsReady(p) && !mixer.lostSounds(p).length;
  const [l] = mixer.mix(mixer.sounds(p), 48000, 48000); out.loud = Math.sqrt(l.reduce((s, v) => s + v * v, 0) / l.length);
  return out;
}, c.b64('song.mp3'));
check(!work.late && work.last && !work.lost && work.again, 'a finger on a slider: only what is still wanted is prepared, and the last one is there', JSON.stringify(work));
check(work.nested && work.loud > 0.02, 'a voice inside a combined clip and one on it', work.loud.toFixed(3));

check(!errors.length, 'no errors', errors.join('\n'));
await browser.close(); await s.close();
finish();
