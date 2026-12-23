/** Every look of the app beside how it was: nothing changes its looks by accident. When one is meant to look different: KEEP=1 npm run e2e -- looks takes what is drawn now as the new measure. */
import { writeFileSync } from 'node:fs';
import { check, chromium, finish, serve } from './lib.mjs';
import { drawAll, FILE, judge, wanted } from '../looks/looks.mjs';

const s = await serve(['tests/looks/looks.html']), browser = await chromium.launch(), page = await browser.newPage();
page.on('pageerror', (e) => check(false, 'the page runs without errors', e.message));
await page.goto(`${s.url}/tests/looks/looks.html`);
await page.waitForFunction(() => window.looks, null, { timeout: 60000 });
const got = await drawAll((f, ...a) => page.evaluate(`(${f})(...${JSON.stringify(a)})`)), all = Object.keys(got), wrong = all.filter((id) => got[id][0] === '!');
check(!wrong.length, `each of ${all.length} looks can be drawn`, wrong.slice(0, 20).map((id) => `${id}: ${got[id].slice(1)}`).join(' | '));
if (process.env.KEEP && !wrong.length) { writeFileSync(FILE, `{\n${all.map((id) => `${JSON.stringify(id)}: ${JSON.stringify(got[id])}`).join(',\n')}\n}\n`); console.log(`kept in ${FILE}`); }
// another graphics driver is at most 1.3 off, another version of the browser 0.1
const bad = judge(wanted(), got, 2, 8);
check(!bad.length, 'and looks as before', bad.slice(0, 30).map((x) => `${x.id}: ${x.why}`).join(' | '));
await browser.close(); await s.close();
finish();
