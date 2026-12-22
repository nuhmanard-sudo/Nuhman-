#!/usr/bin/env node
/**
 * Contact sheets of the content libraries (development aid).
 *   node tools/sheet.mjs <fx|trans|anim|textanim|filter|sticker|scene|textpreset|template> <out.png> [--from 0] [--count 40] [--cat x] [--only a,b] [--w 180] [--h 240] [--times 0.5,1]
 */
import { createServer } from 'vite';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const [kind, file, ...rest] = process.argv.slice(2);
const o = { kind };
for (let i = 0; i < rest.length; i += 2) {
  const k = rest[i].replace(/^--/, ''), v = rest[i + 1];
  o[k] = k === 'times' ? v.split(',').map(Number) : /^-?[\d.]+$/.test(v) ? +v : v;
}
// its own cache, so several sheets can be made at the same time
const cacheDir = mkdtempSync(join(tmpdir(), 'kathrika-sheet-'));
process.on('exit', () => rmSync(cacheDir, { recursive: true, force: true }));
const server = await createServer({ root: new URL('..', import.meta.url).pathname, cacheDir, server: { port: 0, hmr: false, watch: null }, logLevel: 'error' });
await server.listen();
const { port } = server.httpServer.address();
const browser = await chromium.launch();
const page = await browser.newPage();
page.on('console', (m) => { if (m.type() === 'error') console.error('page:', m.text()); });
page.on('pageerror', (e) => console.error('page error:', e.message));
await page.goto(`http://localhost:${port}/tools/sheet/index.html`);
await page.waitForFunction(() => window.sheet, null, { timeout: 30000 });
const data = await page.evaluate((opts) => window.sheet(opts), o);
writeFileSync(file, Buffer.from(data.split(',')[1], 'base64'));
console.log(JSON.stringify(await page.evaluate(() => window.sheetInfo)));
await browser.close();
await server.close();
process.exit(0);
