#!/usr/bin/env node
/** Checks the background removal on a drawn thing that moves over a noisy ground, and whose place is known. Run: node tests/e2e/cutout.mjs */
import { check, chromium, clips, finish, footage, NETS, rgb, serve } from './lib.mjs';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const c = clips();
footage(c.dir);
const s = await serve(NETS), browser = await chromium.launch(), errors = [];
const open = async (before, about) => {
  const page = await browser.newPage();
  if (before) await page.addInitScript(before, about);
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${s.url}/tests/e2e/engine.html`);
  await page.waitForFunction(() => window.K, null, { timeout: 60000 });
  await page.evaluate(async (clip) => {
    const { assets, file, model: m, ops, player } = K, C = await import('/src/engine/cut/cut.ts'), M = await import('/src/engine/cut/mask.ts');
    window.C = C; window.asset = (await assets.importFile(file(clip, 'thing.mp4', 'video/mp4'))).id;
    window.quiet = { on: () => {}, stop: new AbortController().signal };
    /** One second of the clip on green. */
    window.film = (cut, over = {}) => ops.insertMain(m.newProject({ w: 640, h: 360, bg: { t: 'color', c: '#00ff00' } }), [m.newMedia(asset, 1, { id: 'v', in: 0.8, cut, ...over })], 0);
    /** How well a mask agrees with the drawn thing at a time of the file: what is in both, as a share of what is in either. */
    window.right = (k, t) => { const n = Math.floor(t * 30 + 1e-3) / 30, w = 160, h = 90, v = M.resize(k.v, k.w, k.h, w, h), x = (100 + 100 * n) / 4, y = (150 + 60 * Math.sin(2 * n)) / 4; return +M.alike(v, Float32Array.from({ length: w * h }, (_, i) => { const a = (i % w) + 0.5, b = Math.floor(i / w) + 0.5; return a > x && a < x + 22.5 && b > y && b < y + 22.5 ? 255 : 0; }), 127).toFixed(3); };
    window.masks = (i) => [0.02, 0.3, 0.5, 0.7, 0.95].map((t) => { const k = C.cutAt(i, i.in + t); return k ? right(k, i.in + t) : -1; });
    /** Colours of the drawn picture: at the middle of the thing and well away from it. */
    window.drawn = async (p, t, o = {}) => {
      const f = new K.ExportFrames(p, 30, t, t + 1 / 30); await f.stills(); player.comp.resize(640, 360);
      await f.prepare(t);
      for (let k = 0; k < 6 && !player.comp.render(p, t, f.provider, o); k++) await new Promise((r) => setTimeout(r, 40));
      const r = player.comp.pixels(p, t, f.provider, o, 640), n = p.main[0].in + t, x = 145 + 100 * n, y = 195 + 60 * Math.sin(2 * n), at = (x, y) => [...r.px.slice((Math.round(y) * r.w + Math.round(x)) * 4, (Math.round(y) * r.w + Math.round(x)) * 4 + 3)];
      f.close(); return { thing: at(x + 6, y - 10), ground: at(x + 150, y - 60), far: at(40, 330) };
    };
  }, c.b64('thing.mp4'));
  return page;
};
const near = (a, b, d = 24) => a.every((v, i) => Math.abs(v - b[i]) <= d), GREEN = [0, 255, 0];
const page = await open();

/* ---- found by itself, followed, stopped and gone on with */
const auto = await page.evaluate(async () => {
  const p = film({ what: 'auto' }), i = p.main[0], stop = new AbortController(), out = { lacks: await C.lacksCut(i) };
  let seen = 0;
  out.stopped = await C.cutClip(i, { on: (x) => { if (x > 0.4) stop.abort(); }, stop: stop.signal, first: 1.3, seen: () => { seen++; } }).then(() => 'went on', (e) => (C.cutInfo(i) ? 'all there' : e.message || e.constructor.name));
  out.early = right(C.cutAt(i, 1.3), 1.3); out.seen = seen;
  const r = await C.cutClip(i, quiet);
  return { ...out, what: r.what, share: +r.share.toFixed(3), masks: masks(i), done: !(await C.lacksCut(i)) };
});
check(page.workers().length > 0, 'the networks run beside the page', `${page.workers().length} helpers`);
check(auto.lacks && auto.stopped !== 'went on' && auto.stopped !== 'all there' && auto.early > 0.8 && auto.seen > 0, 'what one looks at comes first and stays when the work is stopped', JSON.stringify(auto));
check(auto.done && auto.masks.every((v) => v > 0.85), 'what stands out is found and followed through the clip', JSON.stringify(auto.masks));

/* ---- drawn */
const looks = await page.evaluate(async () => {
  const one = (cut, over) => drawn(film({ what: 'auto', ...cut }, over), 0.5), out = { whole: await drawn(film(undefined), 0.5), clear: await one({}), inside: await one({ invert: true }), blur: await one({ back: { how: 'blur', amt: 0.6 } }), grey: await one({ back: { how: 'grey', amt: 1 } }), color: await one({ back: { how: 'color', amt: 1, c: '#2040ff' } }), dark: await one({ back: { how: 'dark', amt: 1 } }) };
  out.brush = await one({ brush: [{ add: true, w: 0.06, p: [40 / 640, 330 / 360, 60 / 640, 330 / 360] }] });
  out.ghost = await drawn(film({ what: 'auto' }), 0.5, { ghost: 'v' });
  return out;
});
const same = Object.entries(looks).filter(([k]) => k !== 'inside').every(([, l]) => near(l.thing, looks.whole.thing, 30));
check(same && near(looks.clear.ground, GREEN, 4) && near(looks.clear.far, GREEN, 4) && near(looks.inside.thing, GREEN, 4) && near(looks.inside.far, looks.whole.far), 'one sees through where the background was, or through the thing', JSON.stringify([looks.whole, looks.clear, looks.inside]));
check(near(looks.color.far, [32, 64, 255], 6) && near(looks.dark.far, [0, 0, 0], 6) && Math.max(...looks.grey.far) - Math.min(...looks.grey.far) < 6 && !near(looks.blur.far, GREEN, 60), 'the background can be blurred, grey, dark or a colour', JSON.stringify([looks.blur.far, looks.grey.far, looks.dark.far, looks.color.far]));
check(near(looks.brush.far, looks.whole.far) && near(looks.brush.ground, GREEN, 4), 'the brush brings back what it goes over', JSON.stringify(looks.brush));
check(looks.ghost.far[0] > looks.ghost.far[1] + 40 && looks.ghost.far[0] > looks.ghost.far[2] + 40, 'while somebody taps or paints, what goes away is still seen in red', JSON.stringify(looks.ghost.far));

/* ---- tapped */
const tap = await page.evaluate(async () => {
  const t = 1.3, x = (145 + 100 * t) / 640, y = (195 + 60 * Math.sin(2 * t)) / 360, i = film({ what: 'tap', at: [[x, y, t]] }).main[0], t0 = performance.now(), share = await C.cutHere(i, t, null, quiet.stop), ms = Math.round(performance.now() - t0), at = C.cutAt(i, t);
  const first = { ms, share: +share.toFixed(3), right: at && right(at, t), rest: await C.lacksCut(i) };
  await C.cutClip(i, quiet);
  // nothing is there without a point
  return { first, masks: masks(i), none: await C.lacksCut(film({ what: 'tap', at: [] }).main[0]), whole: C.cutAt(film({ what: 'tap', at: [] }).main[0], t) === undefined };
});
check(tap.first.right > 0.85 && tap.first.rest, 'a tap is answered from one picture', JSON.stringify(tap.first));
check(tap.masks.every((v) => v > 0.85) && !tap.none && tap.whole, 'and what was tapped is followed both ways', JSON.stringify(tap.masks));

/* ---- a picture taken out of the clip, and copies */
const still = await page.evaluate(async () => {
  const { model: m, ops } = K, T = await import('/src/engine/media/tools.ts'), p = film({ what: 'auto', soft: 10 }), i = p.main[0], pic = await T.grabStill(asset, 1.3), cut = await C.stillCut(i, 1.3, pic.id), f = ops.freeze(p, 'v', 0.5, pic.id, 1, cut), s = ops.find(f.p, f.id).item, k = C.cutAt(s, 0.2);
  return { cut, there: !(await C.lacksCut(s)), right: k && right(k, 1.3) };
});
check(still.there && still.right > 0.85 && still.cut.soft === 10, 'a frozen picture is cut out like the clip it comes from', JSON.stringify(still));

/* ---- a film made of it; what is missing is worked out first */
const dir = process.env.KATHRIKA_TMP || mkdtempSync(join(tmpdir(), 'kathrika-cut-')), file = join(dir, 'cut.mp4');
const film = await page.evaluate(async () => {
  const p = window.film({ what: 'thing' }, { dur: 0.6 }), stages = new Set(), r = await K.exp.exportProject(p, { short: 360, fps: 30, kind: 'video', quality: 'normal' }, (x) => stages.add(x.stage), quiet.stop);
  return { b: await K.b64(r.blob), stages: [...stages], uncut: r.uncut, left: await C.lacksCut(p.main[0]) };
}).catch((e) => ({ err: String(e) }));
if (film.b) writeFileSync(file, Buffer.from(film.b, 'base64'));
const frame = film.b ? rgb(file, 0.3, 640, 360) : null, px = (x, y) => [...frame.subarray((Math.round(y) * 640 + Math.round(x)) * 3, (Math.round(y) * 640 + Math.round(x)) * 3 + 3)], n = 1.1;
check(film.b && film.stages.includes('cut') && !film.uncut.length && !film.left && near(px(40, 330), GREEN, 40) && near(px(500, 60), GREEN, 40) && !near(px(145 + 100 * n, 195 + 60 * Math.sin(2 * n)), GREEN, 90), 'a film is cut out before it is made', film.err ?? JSON.stringify({ stages: film.stages, uncut: film.uncut, far: frame && px(40, 330), thing: frame && px(145 + 100 * n, 195 + 60 * Math.sin(2 * n)) }));
await page.close();

/* ---- a graphics chip that hangs takes its helper with it: at the first trial, or on a phone where it used to work. The processor goes on */
const hangs = async (knows, dead = false) => {
  const page = await open(([knows, dead]) => {
    if (knows) localStorage.setItem('kathrika.cut.way', 'gpu');
    const W = Worker, later = setTimeout.bind(window);
    window.asked = [];
    let made = 0;
    window.setTimeout = (f, ms, ...a) => later(f, ms === 90000 ? 9000 : ms === 30000 ? 2000 : dead && ms === 20000 ? 1500 : ms, ...a);
    window.Worker = class extends W {
      // `dead`: every helper after the first never gets going, as it went on a simulated iPhone
      postMessage(m, ...a) { if (m.op === 'start') { this.chip = m.way === 'gpu'; this.late = ++made > 1; } asked.push(m.op + (this.chip ? ' with the chip' : '')); if (m.op !== 'trial' && !(m.op === 'find' && this.chip) && !(dead && this.late)) super.postMessage(m, ...a); }
    };
  }, [knows, dead]);
  const r = await page.evaluate(async () => {
    const i = film({ what: 'thing' }, { dur: 0.5 }).main[0], c = await C.cutClip(i, quiet);
    return { what: c.what, masks: [0.05, 0.25, 0.45].map((t) => right(C.cutAt(i, i.in + t), i.in + t)), way: localStorage.getItem('kathrika.cut.way'), facts: C.cutFacts(), asked: [...new Set(asked)], starts: asked.filter((x) => x.startsWith('start')).length };
  }).catch((e) => ({ err: String(e) }));
  await page.close();
  return r;
};
const [fresh, known] = await Promise.all([hangs(false), hangs(true)]);
check(fresh.masks?.every((v) => v > 0.8) && fresh.way === 'cpu' && fresh.asked.includes('trial') && fresh.starts > 1 && /^processor \(.*processor \d+ ms/.test(fresh.facts), 'a graphics chip that hangs when it is tried does not stop it', JSON.stringify(fresh));
check(known.masks?.every((v) => v > 0.8) && known.way === 'cpu' && known.asked.includes('find with the chip') && known.asked.includes('find') && !known.asked.includes('trial'), 'nor one that hangs later on', JSON.stringify(known));
// the helper that is to go on with the processor does not get going either: then the page does the work itself, and the background still comes off
const lone = await hangs(true, true);
check(lone.masks?.every((v) => v > 0.8) && lone.way === 'cpu' && lone.asked.includes('find with the chip') && lone.starts > 1 && !lone.asked.includes('find'), 'nor when the next helper does not start: the page goes on by itself', JSON.stringify(lone));

/* ---- where the networks cannot be had, the clip stays whole and is named */
const poor = await open();
await poor.route('**/nets/**', (r) => r.fulfill({ status: 404, body: '' }));
const without = await poor.evaluate(async () => {
  const p = film({ what: 'thing', fine: true }, { dur: 0.2, in: 2 }), r = await K.exp.exportProject(p, { short: 360, fps: 30, kind: 'video', quality: 'normal' }, () => {}, quiet.stop);
  return { uncut: r.uncut, size: r.blob.size };
}).catch((e) => ({ err: String(e) }));
check(without.uncut?.[0] === 'thing' && without.size > 1000, 'without the networks the film is made all the same, and the clip is named', JSON.stringify(without));

check(!errors.length, 'no errors', errors.slice(0, 3).join(' | '));
await browser.close(); await s.close();
finish();
