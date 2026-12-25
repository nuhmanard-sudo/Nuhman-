// What Safari's engine makes of the words of the editor. BROWSER=webkit: Playwright's engine on this Mac, BROWSER=iphone: Safari on a simulated iPhone, BROWSER=chromium: for comparison.
// The pictures are written into the log, because the log can be read everywhere.
import { chromium, root, serve } from '../../kathrika/tests/e2e/lib.mjs';
import { copyFileSync, cpSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
const which = process.env.BROWSER ?? 'webkit', page = root + 'tests/e2e/zz-safari', t0 = Date.now(), log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)} s]`, ...a);
cpSync(new URL('over', import.meta.url), root, { recursive: true }); // what is to be tried, over the editor's own files
copyFileSync(new URL('page.js', import.meta.url), page + '.js'); writeFileSync(page + '.html', '<!DOCTYPE html><meta charset="utf-8"><base href="/"><title>words</title><script type="module" src="/tests/e2e/zz-safari.js"></script>');
let over; const done = new Promise((ok) => { over = ok; });
const home = createServer((q, r) => { const l = []; q.on('data', (d) => l.push(d)).on('end', () => {
  r.end(); const what = decodeURIComponent(q.url.slice(1)), v = Buffer.concat(l).toString(); if (!v) return;
  if (what.startsWith('picture/')) console.log('PICTURE', what.slice(8), v); else if (what === 'sizes') for (const x of JSON.parse(v)) console.log('SIZE', JSON.stringify(x)); else log(what + ':', v);
  if (what === 'over') over(); }); });
await new Promise((ok) => home.listen(0, '127.0.0.1', ok));
const s = await serve(['tests/e2e/looks.html', 'tests/e2e/zz-safari.html']), url = `${s.url}/tests/e2e/zz-safari.html?to=http://127.0.0.1:${home.address().port}${which === 'webkit' ? '&flat=1' : ''}`; let b;
if (which === 'iphone') {
  const simctl = (...a) => execFileSync('xcrun', ['simctl', ...a], { encoding: 'utf8', maxBuffer: 1 << 28, timeout: 900000 }).trim(), version = ([name]) => { const [, a, b] = /iOS-(\d+)-(\d+)/.exec(name) ?? [0, 0, 0]; return a * 100 + +b; };
  const all = Object.entries(JSON.parse(simctl('list', 'devices', 'available', '--json')).devices).sort((a, b) => version(a) - version(b)).flatMap(([k, l]) => l.map((d) => ({ ...d, k }))), phone = all.filter((d) => /^iPhone \d+$/.test(d.name)).pop();
  if (phone.state !== 'Booted') simctl('bootstatus', phone.udid, '-b'); log(phone.name, phone.k, 'is on');
  for (let i = 0; i < 5; i++) try { simctl('openurl', phone.udid, url); break; } catch (e) { log(String(e.message).slice(0, 300)); await new Promise((ok) => setTimeout(ok, 15000)); }
} else {
  b = which === 'chromium' ? await chromium.launch() : await createRequire(new URL('../../kathrika/package.json', import.meta.url))('playwright')[which].launch(); log(which, b.version());
  const p = await b.newPage(); p.on('pageerror', (e) => log('page:', e.message)); await p.goto(url);
}
const late = setTimeout(() => { log('no end after 15 minutes'); process.exitCode = 1; over(); }, 900000); await done; clearTimeout(late);
await b?.close(); await s.close(); home.close(); rmSync(page + '.js'); rmSync(page + '.html'); process.exit();
