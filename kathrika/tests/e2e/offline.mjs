#!/usr/bin/env node
/** Checks the installed web version (public/sw.js) on finished builds: starts without a network, never shows an old page, tidies up, leaves video alone, and has helpers that work in Safari. Run: node tests/e2e/offline.mjs */
import { build } from 'vite';
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { check, chromium, clips, finish, root } from './lib.mjs';

const dir = mkdtempSync(join(tmpdir(), 'kathrika-offline-')), at = (n) => join(dir, n), clip = readFileSync(clips().at('count.mp4'));
/** A finished build; `mark` changes one script, as a new version would, and `sound` one of the recorded sounds. */
const SOUND = `sounds/${readdirSync(join(root, 'public/sounds')).filter((f) => f.endsWith('.mp3'))[0]}`, FONT = 'fonts/LICENSES.txt', LICENCES = 'licenses.txt';
const make = (name, mark, sound) => build({
  root, logLevel: 'error', build: { outDir: at(name), emptyOutDir: true },
  plugins: [{ name: 'mark', enforce: 'pre', transform: (code, id) => (id.endsWith('/src/main.tsx') ? `${code}\nwindow.mark = '${mark}';` : null), writeBundle: () => { if (sound) appendFileSync(at(`${name}/${SOUND}`), sound); } }],
});
await make('one', 'one');
await make('two', 'two', 'louder');

/** A web host with the usual habits (files may be reused for ten minutes, video in pieces) that can be updated, get stuck and go away. */
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json' };
const host = { files: 'one', page: null, answer: null, asked: [] }, open = new Set();
const http = createServer((q, r) => {
  const path = decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/^\/app\//, ''), send = (code, head, body) => r.writeHead(code, { 'cache-control': 'max-age=600', vary: path.startsWith('assets/') ? 'Origin' : 'Accept-Encoding', ...head }).end(body);
  host.asked.push(path || 'index.html');
  if (host.answer?.(path, r)) return;
  if (path === 'clip.mp4') { // as hosts do: whole without a Range header, else the piece
    const m = /bytes=(\d+)-(\d*)/.exec(q.headers.range ?? ''), a = m ? +m[1] : 0, z = m?.[2] ? +m[2] : clip.length - 1;
    return send(m ? 206 : 200, { 'content-type': 'video/mp4', 'accept-ranges': 'bytes', 'content-length': z - a + 1, ...(m ? { 'content-range': `bytes ${a}-${z}/${clip.length}` } : {}) }, clip.subarray(a, z + 1));
  }
  const file = join(at(path === '' ? host.page ?? host.files : host.files), path || 'index.html');
  try { if (!statSync(file).isFile()) throw 0; } catch { return send(404, { 'content-type': 'text/plain' }, 'no such file'); }
  const body = readFileSync(file), etag = `"${createHash('sha1').update(body).digest('hex')}"`;
  if (q.headers['if-none-match'] === etag) return send(304, { etag });
  send(200, { 'content-type': TYPE[extname(file)] ?? 'application/octet-stream', etag }, body);
});
http.on('connection', (c) => open.add(c.on('close', () => open.delete(c))));
const start = (port = 0) => new Promise((ok) => http.listen(port, '127.0.0.1', ok));
const stop = () => new Promise((ok) => { http.close(ok); for (const c of open) c.destroy(); });
await start();
const { port } = http.address(), url = `http://localhost:${port}/app/`;

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), context = await browser.newContext({ viewport: { width: 400, height: 860 } });
const fresh = async () => {
  const page = await context.newPage();
  page.faults = []; page.seen = [];
  page.on('pageerror', (e) => page.faults.push(e.message));
  page.on('requestfailed', (r) => page.faults.push(`${r.url()} ${r.failure()?.errorText}`));
  page.on('response', (r) => page.seen.push({ path: r.url().replace(url, ''), worker: r.fromServiceWorker(), code: r.status() }));
  return page;
};
const started = (page) => page.getByText('New project').first().waitFor({ timeout: 15000 }).then(() => page.evaluate(() => window.mark), () => 'did not start');
/** Forgets the browser's own cache, so that only the worker can answer. */
const forget = async (page) => { const c = await context.newCDPSession(page); await c.send('Network.clearBrowserCache'); await c.detach(); };
/** Waits until the browser has seen that no window with the old version is open any more, and has let the new one take over. A busy computer needs a moment for it. */
const takenOver = async (page) => {
  const c = await context.newCDPSession(page), all = new Map();
  c.on('ServiceWorker.workerVersionUpdated', ({ versions }) => versions.forEach((v) => all.set(v.versionId, v.status)));
  await c.send('ServiceWorker.enable');
  for (let i = 0; i < 200 && (!all.size || [...all.values()].includes('installed')); i++) await page.waitForTimeout(100);
  await c.detach();
  return [...all.values()].join(', ');
};
const kept = (page) => page.evaluate(async () => Object.fromEntries(await Promise.all((await caches.keys()).map(async (n) => [n, (await (await caches.open(n)).keys()).map((r) => r.url.slice(document.baseURI.length).replace(/\?.*/, ''))])))); // without the mark of what is in a file
const list = (all, kind) => Object.entries(all).filter(([n]) => n.startsWith(`kathrika-${kind}`));

/* ---- first visit */
let page = await fresh();
await page.goto(url);
check((await started(page)) === 'one', 'the app opens on the first visit');
await page.waitForTimeout(400); // the home screen is still drawing its templates with their fonts while the worker gets ready
await page.evaluate(async () => { await navigator.serviceWorker.register('./sw.js'); if (!navigator.serviceWorker.controller) await new Promise((ok) => navigator.serviceWorker.addEventListener('controllerchange', ok, { once: true })); });
const settled = async (ms) => { for (let n = -1; n !== page.seen.length;) { n = page.seen.length; await page.waitForTimeout(ms); } }; // the home screen has everything it needs
await settled(2000);
const letters = () => page.seen.filter((r) => r.path.startsWith('fonts/')), missing = () => [...new Set(letters().map((r) => r.path))].filter((f) => !list(store, 'files')[0][1].includes(f));
let store = await kept(page);
for (let k = 0; k < 16 && missing().length; k++) { await page.waitForTimeout(500); store = await kept(page); }
// what runs the speech models is 15 MB that only captions from speech need: it is kept when it is first used, like a font
const large = (f) => /ort-wasm[\w.-]*\.wasm$/.test(f), scripts = readdirSync(at('one/assets')).map((f) => `assets/${f}`).filter((f) => !large(f)), used = new Set(letters().map((r) => r.path));
check(list(store, 'build').length === 1 && scripts.every((f) => list(store, 'build')[0][1].includes(f)), 'every script of the build is kept', `${scripts.length} files`);
const runtime = readdirSync(at('one/assets')).filter(large).map((f) => `assets/${f}`);
check(runtime.length === 1 && !list(store, 'build')[0][1].some(large) && !list(store, 'files')[0][1].some(large), 'but not what only captions from speech need', runtime.join());
check(used.size > 1 && letters().some((r) => !r.worker) && !missing().length, 'fonts of the first visit are kept, also those from before the worker', `${used.size} fonts, ${letters().filter((r) => !r.worker).length} from before${missing().length ? `, missing: ${missing().join(' ')}` : ''}`);

// later somebody chooses another font, hears a sound and opens the licences
const more = [SOUND, LICENCES, FONT, `fonts/${readdirSync(join(root, 'public/fonts')).find((f) => f.endsWith('.woff2') && !used.has(`fonts/${f}`))}`];
const had = (l) => page.evaluate((l) => Promise.all(l.map((f) => fetch(`./${f}`).then(async (r) => `${f} ${r.status} ${(await r.arrayBuffer()).byteLength}`, () => `${f} is missing`))), l), sizes = (build, l) => l.map((f) => `${f} 200 ${statSync(at(`${build}/${f}`)).size}`);
await had(more);
for (let k = 0; k < 16 && !more.every((f) => list(store, 'files')[0][1].includes(f)); k++) { await page.waitForTimeout(500); store = await kept(page); }

/* ---- no network */
await stop();
await forget(page);
page.seen.length = 0;
await page.reload();
check((await started(page)) === 'one', 'the app opens without a network');
await page.waitForTimeout(1500);
check(page.seen.every((r) => r.worker && r.code === 200) && !page.faults.length, 'and nothing it asks for is missing', page.faults.join(' | ') || `${page.seen.length} files`);
check(await page.evaluate(async (f) => { const m = await import(new URL(f, document.baseURI).href); return Object.keys(m).length > 0; }, scripts.find((f) => f.includes('aac-encoder'))), 'the sound encoder, loaded only for some exports, is there too');
check(`${await had(more)}` === `${sizes('one', more)}`, 'a font, a sound and the licences are there too, once they have been used', `${await had(more)}`);
await page.close();
page = await fresh();
await page.goto(url + '?from=home');
check((await started(page)) === 'one', 'it also opens in a new window without a network');

/* ---- a new version */
await start(port);
host.files = 'two'; host.page = 'one'; // halfway through an update: new files, old page
await page.reload();
await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update().catch(() => {}); for (let i = 0; r.installing && i < 50; i++) await new Promise((ok) => setTimeout(ok, 100)); });
check(await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return r.active?.state === 'activated' && !r.waiting && !r.installing; }), 'a half-finished update is not taken over');
host.page = null; // the other half: the new page is there, and its scripts do not come
host.answer = (path, r) => path.startsWith('assets/') && !existsSync(at(`one/${path}`)) && !!r.writeHead(404).end('not yet');
const t1 = Date.now();
await page.reload();
check((await started(page)) === 'one' && Date.now() - t1 < 5000, 'a new page whose scripts are not to be had does not take the place of the app', `${((Date.now() - t1) / 1000).toFixed(1)} s`);
host.answer = null;
await page.reload();
check((await started(page)) === 'two', 'the new version shows at once, although the old one is kept and still fresh');
const past = await had([SOUND, `${SOUND}?`, `${SOUND}?1`]), was = `200 ${statSync(at(`one/${SOUND}`)).size}`, now = `200 ${statSync(at(`two/${SOUND}`)).size}`;
check(past.map((x) => x.slice(x.indexOf(' ') + 1)).join() === [was, was, now].join(), 'and can ask past the worker of the old one for sounds that have changed', past.join(', '));
const asked = host.asked.length;
const next = await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update(); for (let i = 0; !r.waiting && i < 600; i++) await new Promise((ok) => setTimeout(ok, 100)); return r.waiting?.state ?? `none, ${r.installing?.state}`; });
check(next === 'installed', 'the new version gets ready beside it', next);
await stop();
await forget(page);
await page.reload();
check((await started(page)) === 'one' && `${await had(more)}` === `${sizes('one', more)}`, 'without a network, an open window keeps the version it has in full');
await page.close();
page = await fresh();
const over = await takenOver(page);
await page.goto(url);
check((await started(page)) === 'two', 'the next start without a network has the new version', over);
const after = await kept(page), gone = scripts.filter((f) => !readdirSync(at('two/assets')).includes(f.slice(7)));
check(list(after, 'build').length === 1 && gone.length > 0 && gone.every((f) => !list(after, 'build')[0][1].includes(f)), 'the files of the old version are gone', gone.join(' '));
const lost = list(store, 'files')[0][1].filter((f) => !list(after, 'files')[0][1].includes(f)), again = host.asked.slice(asked).filter((f) => /^(fonts|sounds)\//.test(f) || f === LICENCES), same = more.slice(1);
check(`${lost}` === SOUND && !again.length && `${await had(same)}` === `${sizes('two', same)}`, 'of the fonts and sounds only the one that has changed goes, and the others are not fetched again', `gone: ${lost.join(' ')}; asked for: ${again.join(' ') || 'none'}`);

/* ---- a host in trouble */
await start(port);
host.answer = (path, r) => path === '' && !!r.writeHead(503).end('down');
await page.reload();
check((await started(page)) === 'two', 'an error of the host does not lock anyone out');
host.answer = (path) => path === ''; // never answers
const t0 = Date.now();
await page.reload();
check((await started(page)) === 'two' && Date.now() - t0 > 7000 && Date.now() - t0 < 14000, 'a network that hangs is given up on', `${((Date.now() - t0) / 1000).toFixed(1)} s`);
host.answer = null;

/* ---- video, blobs and sending go past the worker */
await page.reload();
await started(page);
host.answer = (path, r) => path === SOUND && !!r.writeHead(200, { 'content-type': 'audio/mpeg' }).end(readFileSync(at(`one/${SOUND}`))); // the host does not have all of the new version yet
const half = await had([SOUND]); await page.waitForTimeout(300); host.answer = null;
check(`${half}` === `${sizes('one', [SOUND])}` && `${await had([SOUND])}` === `${sizes('two', [SOUND])}`, 'with a network the changed sound comes in its new form, and an old one from a host that is behind is not kept for it', `${half}, ${await had([SOUND])}`);
page.seen.length = 0;
const video = await page.evaluate(async (b64) => {
  const play = async (src) => {
    const v = Object.assign(document.createElement('video'), { src, muted: true }); document.body.append(v);
    await v.play(); v.currentTime = 4; await new Promise((ok) => v.addEventListener('seeked', ok, { once: true }));
    const r = { at: v.currentTime, long: v.duration }; v.remove(); return r;
  };
  const part = await fetch('./clip.mp4', { headers: { range: 'bytes=100-199' } }), sent = await fetch('./clip.mp4', { method: 'POST', body: 'x' });
  const blob = new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: 'video/mp4' }), link = URL.createObjectURL(blob), again = await (await fetch(link)).blob();
  return { controlled: !!navigator.serviceWorker.controller, web: await play('./clip.mp4'), blob: await play(link), part: [part.status, (await part.arrayBuffer()).byteLength], sent: sent.status, same: again.size === blob.size };
}, clip.toString('base64'));
check(video.controlled && video.web.at >= 4 && video.blob.at >= 4 && video.web.long > 5 && video.blob.long > 5, 'videos play and jump, from the host and from memory', JSON.stringify(video));
check(video.part[0] === 206 && video.part[1] === 100 && video.same && page.seen.filter((r) => r.path.startsWith('clip')).every((r) => !r.worker), 'pieces of files are left to the browser');
check(!Object.values(await kept(page)).flat().some((f) => f.includes('clip')), 'and are not kept');

/* ---- helpers in Safari: it does not know the first file of a helper by its address, and runs it once more when another file imports something from there */
const cutter = readdirSync(at('two/assets')).filter((f) => f.startsWith('worker-') && readFileSync(at(`two/assets/${f}`), 'utf8').includes('before it was started'));
const answers = await page.evaluate(async (file) => {
  const w = new Worker(`./assets/${file}?first`, { type: 'module' }), px = () => new Uint8ClampedArray(64 * 64 * 4).map((_, i) => (i % 4 === 3 ? 255 : i % 251));
  const ask = (id, r) => new Promise((ok) => {
    const late = setTimeout(() => ok('no answer'), 40000), f = ({ data }) => { if (data.id !== id) return; clearTimeout(late); w.removeEventListener('message', f); ok(data.err ?? 'answered'); };
    w.addEventListener('message', f); w.postMessage({ id, ...r });
  });
  const l = [await ask(1, { op: 'start', at: document.baseURI, way: null, gpu: false })];
  for (const id of [2, 3, 4]) l.push(await ask(id, { op: 'about', shot: { w: 64, h: 64, px: px() } }));
  w.terminate();
  return l;
}, cutter[0]);
check(cutter.length === 1 && answers.every((x) => x === 'answered'), 'what takes backgrounds away goes on after the first picture in Safari, too', answers.join(', '));

/* ---- the build for a claude.ai page */
await build({ root, mode: 'page', logLevel: 'error', build: { outDir: at('page'), emptyOutDir: true } });
const nets = readdirSync(join(root, 'public/nets')).filter((f) => f.endsWith('.net')), text = (f) => Buffer.from(JSON.parse(readFileSync(at(`page/nets/${f.replace(/net$/, 'json')}`), 'utf8')).base64, 'base64');
check(nets.length === 3 && nets.every((f) => text(f).equals(readFileSync(join(root, 'public/nets', f)))) && !readdirSync(at('page/nets')).some((f) => f.endsWith('.net')) && !existsSync(at('page/sw.js')), 'the build for a claude.ai page has the networks as text and no service worker');
const all = readdirSync(at('page'), { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).length, mark = (b) => createHash('sha1').update(b).digest('hex');
const code = readdirSync(at('page/assets')).filter((f) => /^index.*js$/.test(f)).map((f) => readFileSync(at(`page/assets/${f}`), 'utf8')).join(''), fonts = readdirSync(join(root, 'public/fonts')).filter((f) => f.endsWith('.woff2'));
const parts = new Set([...code.matchAll(/([\w-]+\.woff2)(?:#(\d+)-(\d+))?/g)].map(([, f, from = 0, to]) => mark(readFileSync(at(`page/fonts/${f}`)).subarray(+from, to && +to))));
check(all <= 512 && fonts.every((f) => parts.has(mark(readFileSync(join(root, 'public/fonts', f))))), 'and no more files than such a page may hold, with every font', `${all} files, ${fonts.length} fonts`);
host.files = 'page';
await context.close(); // with its worker, which knows the other builds
const plain = await browser.newPage({ viewport: { width: 400, height: 860 } });
await plain.goto(url);
await started(plain);
await plain.waitForTimeout(2500);
const drawn = await plain.evaluate(() => [...document.fonts].filter((f) => f.family.includes('k-')).map((f) => `${f.family} ${f.weight} ${f.status}`));
check(drawn.length > 1 && drawn.every((f) => f.endsWith('loaded')) && drawn.some((f) => / 700 /.test(f)), 'its fonts are read from there', drawn.join(', '));

await browser.close();
await stop();
rmSync(dir, { recursive: true, force: true });
finish();
