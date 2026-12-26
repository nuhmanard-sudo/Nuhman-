#!/usr/bin/env node
/**
 * Uses the app on a phone screen the way a person does: taps, types, films, exports, and looks at the files that come out.
 * Run all: node tests/e2e/phone.mjs    Only some: node tests/e2e/phone.mjs camera backup
 * SHOTS=<folder> also saves a picture of every step. URL=<address> uses a dev server that is already running.
 */
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { copyFileSync, createReadStream, existsSync, mkdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unzipSync, zipSync } from 'fflate';
import { check as note, chromium, clips, devices, finish, footage, heavy, NETS, pcm, probe, rgb, serve } from './lib.mjs';

const c = clips(), { SHOTS, URL: given } = process.env;
/** How long the report of a problem may take to gather what it knows. Each fact has a few seconds, and a slow machine uses them up: 15 were too few on GitHub's. */
const REPORT = 45000;
/** How long a film may take that is made whole before the test goes on: seconds on a free machine, minutes on a slow one beside two other tests. */
const FILM = 180000;
/** How long a tap may take. GitHub's machines draw without a graphics chip and have other browsers at work beside this one: there a page once took 15 s to notice one. */
const PATIENCE = process.env.CI ? 45000 : 15000;
footage(c.dir);
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const s = given ? { url: given, close() {} } : await serve(process.argv.length < 3 || process.argv.includes('cutout') ? NETS : []);
const how = { args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] }, browser = await chromium.launch(how);
const near = (a, b, d) => Math.abs(a - b) <= d;

/** One phone with the app open. With `keep` it stores things in that folder, as a real one does. */
async function phone(name, device = 'Pixel 7', lang = 'en', keep = '') {
  const as = { ...devices[device], deviceScaleFactor: 1, permissions: ['microphone', 'camera'], acceptDownloads: true }, ctx = keep ? await chromium.launchPersistentContext(keep, { ...how, ...as }) : await browser.newContext(as), page = await ctx.newPage(), errors = [];
  let n = 0;
  page.setDefaultTimeout(PATIENCE);
  page.on('pageerror', (e) => errors.push(String(e.stack || e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const u = {
    page, ctx, errors, name,
    wait: (ms) => page.waitForTimeout(ms),
    shot: async (what) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, `${name}-${String(++n).padStart(2, '0')}-${what}.png`) }); },
    check: (ok, what, extra) => note(ok, `${name}: ${what}`, extra),
    /** The project as it is now, or something about the state: `u.S((S) => S.sel.value)`. */
    S: (f, a) => page.evaluate(`(async () => { window.S ??= await import('/src/ui/state.ts'); return (${f})(window.S, ${JSON.stringify(a) ?? 'undefined'}); })()`),
    project: () => u.S((S) => JSON.parse(JSON.stringify(S.project.value))),
    seek: async (t) => { await u.S((S, t) => { S.thePlayer().pause(); S.thePlayer().seek(t); }, t); await u.wait(250); },
    /** Waits until something about the state is true. */
    until: async (f, a, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const v = await u.S(f, a); if (v) return v; await u.wait(120); } throw new Error(`${name}: waited in vain for ${f}`); },
    /** A tool at the bottom, by its words. */
    tool: async (label) => { const b = page.locator('.tool', { has: page.locator(`span:text-is("${label}")`) }).first(); await b.scrollIntoViewIfNeeded(); await b.click(); await u.wait(350); },
    tab: async (label) => { await page.locator('.sheet :is(.chips,.seg) button', { hasText: new RegExp(`^${label}`) }).first().click(); await u.wait(350); },
    press: async (label, at = page) => { await at.getByRole('button', { name: label, exact: true }).first().click(); await u.wait(300); },
    done: async () => { if (await page.locator('.sheet header .ok').count()) { await page.locator('.sheet header .ok').first().click(); await u.wait(250); } },
    /** Chooses a clip on the timeline. */
    clip: async (k = 0) => { await page.locator('.it.m').nth(k).dispatchEvent('click'); await u.wait(250); },
    /** Waits a moment for that many of something on the page. */
    count: async (what, n) => { for (let k = 0; k < 60; k++) { if (await page.locator(what).count() === n) return true; await u.wait(100); } return false; },
    none: async () => { await u.S((S) => { S.panel.value = null; S.chooseNone(); }); await u.wait(150); },
    /** Files for the next thing that asks for some. */
    files: async (list, act) => { const [f] = await Promise.all([page.waitForEvent('filechooser'), act()]); await f.setFiles(list.map((x) => (typeof x === 'string' ? c.at(x) : x))); },
    saved: async (act, as) => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), act()]), to = c.at(`${name}-${as}`); await d.saveAs(to); return { file: to, name: d.suggestedFilename() }; },
    hold: async (l) => { await l.scrollIntoViewIfNeeded(); const b = await l.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await u.wait(750); await page.mouse.up(); await u.wait(300); },
    slide: async (label, share) => { const b = await page.locator(`.sheet .sl[aria-label="${label}"] .sl-t`).first().boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(b.x + b.width * share, b.y + b.height / 2, { steps: 4 }); await page.mouse.up(); await u.wait(250); },
    home: async () => { await page.goto(s.url + '/'); await page.waitForSelector('.hero', { timeout: 30000 }); if (lang) await page.click(`.brand .seg button[lang=${lang}]`); },
    start: async (list) => { await u.home(); await u.files(list, () => page.click('.hero')); await page.waitForSelector('.ed .it.m'); await u.wait(500); },
    back: async () => { await page.locator('.top .ib').first().click(); await page.waitForSelector('.hero'); await u.wait(500); },
    /** Exports with the settings on the screen and saves the file. */
    export: async (as, setup = async () => {}) => {
      await u.none();
      await page.locator('.top .btn.pri').click(); await page.waitForSelector('.xp');
      await setup();
      await page.locator('.xp-f .btn.pri').click();
      await page.waitForSelector('.xp-a', { timeout: 150000 });
      await u.shot('exported');
      const f = await u.saved(() => page.locator('.xp-a .btn.pri').click(), as);
      return f;
    },
    /** Leaves the export page, also with a file on it that is not saved. */
    shut: async () => { await page.locator('.xp header .ib').click(); await u.wait(200); await u.leave(); },
    /** Says yes, should the app ask whether a file may be thrown away. */
    leave: async () => { const b = page.locator('.veil .btn', { hasText: /^Leave$/ }); if (await b.count()) { await b.click(); await u.wait(200); } },
  };
  return u;
}

/** What the app has kept, sent through the check for files from other people: everything that a person can make has to come out of it unchanged. */
const strict = async (u) => [u.page, ...(u.ctx.pages?.() ?? [])].find((p) => p && !p.isClosed())?.evaluate(async () => {
  const [{ db }, { goodProject }] = await Promise.all([import('/src/lib/db.ts'), import('/src/engine/check.ts')]), odd = [], copy = (x) => JSON.parse(JSON.stringify(x));
  const apart = (a, b, at) => { if (a === b || odd.length > 5) return; if (a && b && typeof a === 'object' && typeof b === 'object') for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) apart(a[k], b[k], `${at}.${k}`); else odd.push(`${at}: ${JSON.stringify(a)} became ${JSON.stringify(b)}`.slice(0, 200)); };
  const all = [...await db.all('projects'), ...((await db.get('kv', 'templates')) ?? []).map((t) => t.p)];
  for (const p of all) apart(copy(p), goodProject(copy(p)), p.name || p.id);
  return { n: all.length, odd };
});

const FLOWS = {};

/* ---- cut, write, colour, music, export */
FLOWS.edit = async () => {
  const u = await phone('edit'), { page, check } = u;
  // the list of Malayalam words takes its time, as on a slow connection
  let come; const list = new Promise((r) => { come = r; }); await page.route('**/ml-words.txt', async (r) => { await list; await r.continue(); });
  await u.start(['count.mp4', 'phone.mov']);
  let p = await u.project();
  check(p.main.length === 2 && near(p.main[0].dur, 6, 0.05) && near(p.main[1].dur, 4, 0.05), 'a new project starts with the chosen clips', p.main.map((m) => m.dur.toFixed(2)).join(' '));
  await u.seek(2); await u.tool('Edit'); await u.tool('Split');
  check((await u.project()).main.length === 3, 'split at the line');
  await u.press('Undo'); const less = (await u.project()).main.length; await u.press('Redo');
  check(less === 2 && (await u.project()).main.length === 3, 'undo and redo');
  await u.none(); await u.clip(1); await u.tool('Delete');
  p = await u.project();
  check(p.main.length === 2 && near(p.main[0].dur, 2, 0.05), 'delete a part', p.main.map((m) => m.dur.toFixed(2)).join(' '));
  await u.none();
  await page.locator('.tr').first().click(); await u.wait(900); await u.shot('transitions');
  await page.locator('.sheet .grid .cell').nth(2).click(); await u.wait(400); await u.done();
  check(!!(await u.project()).main[0].trans?.id, 'a transition between the clips', (await u.project()).main[0].trans?.id);
  // one of their own: chosen, tuned, saved, and put to use again after another one
  await page.locator('.tr').first().click(); await u.tab('Own'); await page.locator('.sheet .pickbig').click(); await page.locator('.hows .cell', { hasText: 'Heart' }).click();
  await page.getByRole('slider', { name: 'Zoom' }).focus(); for (let k = 0; k < 4; k++) await page.keyboard.press('Shift+ArrowRight');
  await u.wait(150); await u.shot('own-transition');
  await u.press('Save', page.locator('.maker')); await page.waitForSelector('.box'); await page.locator('.box input').fill('Love'); await page.locator('.box .btn.pri').click(); await u.wait(200);
  await u.press('Surprise me'); const odd = (await u.project()).main[0].trans.own;
  await page.locator('.sheet .grid .cell', { hasText: 'Love' }).click(); await u.wait(300);
  const own = (await u.project()).main[0].trans;
  check(own.id === 'own' && own.own.how === 'heart' && own.own.zoom === 0.4 && JSON.stringify(odd) !== JSON.stringify(own.own), 'a transition of their own, saved and used again', JSON.stringify(own));
  await u.done();

  // text three ways: built-in keyboard, English letters, the phone's own keyboard; then old FML code
  await u.none(); await u.seek(0.5); await u.tool('Text');
  await u.tab('മലയാളം');
  const key = async (k) => { await page.locator('.kbd .k', { hasText: new RegExp(`^${k}$`) }).first().dispatchEvent('pointerdown'); await u.wait(60); };
  for (const k of ['ക', '◌േ', 'ര', 'ള', 'ം']) await key(k);
  const words = async () => (await u.project()).layers.find((l) => l.kind === 'text')?.text;
  check(await words() === 'കേരളം', 'the built-in keyboard writes Malayalam', await words());
  await u.shot('keyboard');
  await page.locator('.kbd .k.bk').dispatchEvent('pointerdown'); await page.locator('.kbd .k.bk').dispatchEvent('pointerup');
  check(await words() === 'കേരള', 'and deletes', await words());
  const field = page.locator('.sheet textarea'), del = () => page.locator('.kbd .k.bk').evaluate((e) => { for (const t of ['pointerdown', 'pointerup']) e.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true })); });
  await field.click(); await page.keyboard.press('Home'); await u.wait(150);
  const vowel = await page.locator('.kbd .k.v').nth(1).textContent();
  check(vowel === 'ആ', 'its keys follow the caret: in front of the first letter there is nothing for a sign to join', vowel);
  await page.keyboard.press('Control+A'); await page.keyboard.insertText('👍🏽ഒന്ന്\nരണ്ട്\nമൂന്ന്\nനാല്\nഅഞ്ച്\nആറ്\nഏഴ്\nഎട്ട്'); await page.keyboard.press('Control+Home'); await page.keyboard.press('ArrowRight'); await u.wait(150); await del(); await u.wait(150);
  const at = await field.evaluate((e) => ({ line: e.value.split('\n')[0], caret: e.selectionStart, top: e.scrollTop }));
  const named = await page.locator('.kbd .fn').evaluateAll((l) => l.map((b) => b.getAttribute('aria-label')));
  check(named.join() === 'More letters,Delete,Numbers and signs,New line', 'its other keys have names that can be read out', named.join());
  check(at.line === 'ഒന്ന്', 'it deletes an emoji whole', JSON.stringify(at)); check(at.caret === 0 && at.top === 0, 'and the field stays at the line that is written in', JSON.stringify(at));
  const wipe = async () => { await page.locator('.sheet textarea').click(); await page.keyboard.press('Control+A'); await page.keyboard.press('Delete'); await u.wait(120); };
  await wipe(); await u.tab('Manglish'); await field.click(); await page.keyboard.type('ORU NALLA DIVASAM, ente keralam ', { delay: 25 }); await u.wait(200); const early = await words();
  await field.evaluate((e) => e.blur()); come(); await u.until(async () => !!(await import('/src/ui/malayalam.ts')).words.value, undefined, 20000); await u.wait(200); const late = await words();
  await field.click(); await page.keyboard.press('Control+End'); await page.keyboard.type('oru ', { delay: 25 }); await u.wait(300);
  check(early === 'ORU NALLA DIVASAM, ente keralam ' && late === 'ഒരു നല്ല ദിവസം, എന്റെ കേരളം ' && await words() === 'ഒരു നല്ല ദിവസം, എന്റെ കേരളം ഒരു ', 'what was typed before the word list was here becomes Malayalam as well, also when the field was left by then', [early, late, await words()].join('| '));
  await u.tab('മലയാളം'); await wipe(); await field.click(); await page.keyboard.insertText('കേ ഓണം'); await field.evaluate((e) => e.setSelectionRange(2, 2)); await u.wait(500);
  const offer = await page.locator('.kbd .kb-s button:not(.j)').first().textContent(); await page.locator('.kbd .kb-s button:not(.j)').first().click(); await u.wait(150); await key('ക');
  check(offer.startsWith('കേ') && await words() === `${offer} കഓണം`, 'a word that it offers brings no second space', JSON.stringify(await words()));
  const pick = (a, b) => field.evaluate((e, [a, b]) => { e.focus(); e.setSelectionRange(a, b); }, [a, b]), over = [];
  for (const how of ['◌ാ', '']) { await wipe(); await page.keyboard.insertText('കേരളം'); await pick(2, 5); await u.wait(150); if (how) await key(how); else await del(); await u.wait(150); over.push(await words()); }
  check(over.join() === 'കാ,കേ', 'a sign over what is selected takes the place of the sign before it, and Delete takes only what is selected', over.join());
  await wipe(); await u.tab('Manglish'); await page.locator('.sheet textarea').click();
  await page.keyboard.type('ente keralam ', { delay: 25 }); await u.wait(500);
  check((await words())?.trim() === 'എന്റെ കേരളം', 'English letters become Malayalam', await words());
  // letters that are already waiting while the page is still busy with the one before
  await wipe(); await Promise.all([...'ente keralam '].map((k) => page.keyboard.press(k === ' ' ? 'Space' : k))); await u.wait(500);
  check((await words())?.trim() === 'എന്റെ കേരളം', 'also when somebody types faster than the phone can draw', await words());
  const paste = async (t, typed, at = -1) => { await field.evaluate((el, [t, typed, at]) => { if (at >= 0) el.setSelectionRange(at, at); const d = new DataTransfer(); d.setData('text/plain', t); el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); if (typed) { el.setRangeText(typed, el.selectionStart, el.selectionEnd, 'end'); el.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true })); } }, [t, typed, at]); await u.wait(500); };
  await wipe(); await paste('www.youtube.com');
  check(await words() === 'www.youtube.com', 'but not those that are pasted', await words());
  await wipe(); await page.keyboard.type("don't oru me@gmail ", { delay: 25 }); await u.wait(200); const mixed = await words(); await wipe(); await page.keyboard.type('ente', { delay: 25 }); await page.keyboard.press('Home'); await page.keyboard.type('oru ', { delay: 25 }); await u.wait(200);
  check(mixed === "don't ഒരു me@gmail " && await words() === 'ഒരു എന്റെ', "don't and addresses stay, and a word that the caret has left is finished", [mixed, await words()].join('| '));
  await wipe(); await page.keyboard.type('ente', { delay: 25 }); await paste('!! 2025'); check(await words() === 'എന്റെ!! 2025', 'also one behind which something is pasted', await words());
  // each is typed, a function in between does something else, and then the field is left
  const types = async (...l) => { await wipe(); for (const x of l) if (typeof x === 'string') await page.keyboard.type(x, { delay: 20 }); else await x(); await u.wait(150); await field.evaluate((e) => e.blur()); await u.wait(150); return words(); }, keys = (...l) => async () => { for (const k of l) await page.keyboard.press(k); };
  const wrote = [], should = ['എന്റെ കേരളം💛 ഒരു (നല്ല) ഓണം', 'me@gmail.com #kerala_vibes www.onam.in ', 'A+ LED Rs 500 എന്റെ ', 'hello എന്റെ നല്ല ', 'എന്റെ Happy കേരളം', "don't"];
  wrote.push(await types('ente keralam', () => page.keyboard.insertText('💛'), ' oru (nalla) onam'), await types('me@gmail.com #kerala_vibes www.onam.in '), await types('A+ LED Rs 500 ente '));
  wrote.push(await types('helo', () => page.locator('.kb-s .en').click(), 'ente ', keys('Control+Home', 'ArrowRight', 'ArrowRight', 'ArrowRight'), 'l', keys('Control+End'), 'nalla '));
  wrote.push(await types('entekeralam', keys(...Array(7).fill('ArrowLeft')), () => paste(' Happy ')), await types("dn't", keys('Home', 'ArrowRight'), 'o'));
  check(wrote.join('|') === should.join('|'), 'words in front of an emoji are finished; addresses, short forms, words that were chosen in English and mended ones stay whole', wrote.join(' | '));
  await wipe(); await page.keyboard.type('5 kg', { delay: 25 }); await u.wait(150); const kg = [await page.locator('.kb-s .best').textContent(), await page.locator('.kb-s button').first().textContent()];
  await wipe(); await page.keyboard.type('onm', { delay: 25 }); await page.keyboard.press('ArrowLeft'); await page.keyboard.type('a'); await u.wait(150); const inside = await words();
  await wipe(); await page.keyboard.type('keralam', { delay: 25 }); await paste('Happy', '', 0); // at once, before the page has heard that the caret is in front of the word now
  check(kg.join() === 'kg,കെജി' && inside === 'ഓണം' && await words() === 'Happyകേരളം', 'a short form can still be had in Malayalam, and a word is whole on the film while its middle is mended or something is pasted in front of it', [...kg, inside, await words()].join(' | '));
  const helps = async () => field.getAttribute('autocorrect'), sure = [await helps()]; await u.tab('Phone keyboard'); sure.push(await helps()); await u.tab('Manglish'); check(sure.join() === 'off,on', 'the phone is told not to make English words of them', sure.join());
  await wipe(); await paste('tIcfw FsâtIcfw', ' ente');
  check(await words() === 'കേരളം എന്റെകേരളം എന്റെ', 'and what is typed behind pasted FML code before that is Malayalam does not count as pasted', await words());
  await wipe(); await u.tab('Phone keyboard'); await page.locator('.sheet textarea').click();
  await page.keyboard.insertText('നമസ്കാരം'); await u.wait(150);
  check(await words() === 'നമസ്കാരം', 'the phone keyboard writes straight in', await words());
  await wipe(); await paste('tIcfw FsâtIcfw');
  const fml = await words();
  check(/കേരളം/.test(fml ?? ''), 'pasted FML code is recognised', fml);
  await wipe(); await paste('In the end we are the family');
  check(await words() === 'In the end we are the family', 'and English is not taken for it', await words());
  await wipe(); await page.keyboard.type('HmWw', { delay: 20 }); await u.wait(400); const typed = await words(); await u.press('Change FML code to Malayalam'); await u.wait(200); const read = await words(), then = await page.locator('.kbm .ib').getAttribute('aria-label');
  await page.locator('.toast button').click(); await u.wait(200);
  check(typed === 'HmWw' && read === 'ഓണം' && then === 'Copy as FML code' && await words() === 'HmWw', 'code that was typed becomes Malayalam with one tap, and again what it was', [typed, read, then, await words()].join(' | '));
  await u.press('Undo'); await u.wait(200); const undone = await words(); await wipe(); await page.keyboard.insertText('എന്റെ HmWw'); await pick(6, 10); await u.wait(200); await u.press('Change FML code to Malayalam'); await u.wait(200);
  check(undone !== 'HmWw' && await words() === 'എന്റെ ഓണം', 'that leaves nothing behind for Undo, and a piece that is selected can be changed by itself', [undone, await words()].join(' | '));
  await wipe(); await paste(Array.from({ length: 14 }, (_, k) => `line ${k + 1}`).join('\n')); const rolled = await field.evaluate((e) => e.scrollHeight - e.clientHeight - e.scrollTop); check(rolled < 3 && (await words()).endsWith('line 14'), 'a field shows the end of a long text that was pasted', `${rolled} px`);
  await wipe(); await page.keyboard.insertText('എന്റെ കേരളം'); await u.wait(200);
  await u.tab('Looks'); await u.wait(700); await page.locator('.sheet .grid .cell').nth(6).click(); await u.wait(300); await u.shot('looks');
  await u.tab('Font'); await u.wait(500); await page.locator('.sheet .fonts .font').nth(5).click(); await u.wait(400); await u.shot('font');
  await u.done();
  await u.tool('Animation'); await u.wait(700); await page.locator('.sheet .grid .cell').nth(3).click(); await u.wait(300); await u.done();
  const text = (await u.project()).layers.find((l) => l.kind === 'text');
  check(!!text.anim?.in?.id && text.text === 'എന്റെ കേരളം', 'a text animation', text.anim?.in?.id);
  const told = await u.S((S) => { const i = document.querySelector('.it.k-text'), r = i.querySelector('.rmp.l'); return { long: r?.getBoundingClientRect().width, scale: S.pps.value, signs: i.querySelector('.sg')?.getAttribute('aria-label'), tool: !!document.querySelector('.tool:has(svg + i)') && [...document.querySelectorAll('.tool')].find((x) => x.textContent === 'Animation').querySelector('i') !== null }; });
  check(Math.abs(told.long - text.anim.in.dur * told.scale) < 1.5 && /Animation/.test(told.signs) && told.tool, 'which its layer shows on the timeline for as long as it runs, and its tool with a dot', JSON.stringify(told));
  // a sticker comes in front of the words, goes behind them with one tap, and both are cut at the line together
  await u.none(); await u.seek(text.start + 1); await u.tool('Stickers'); await page.locator('.sheet .emo button').first().click(); await u.wait(300); await u.done();
  const rows = async () => { const l = (await u.project()).layers, of = (k) => l.find((x) => x.kind === k); return [of('text'), of('sticker')].map((x) => [x.lane, +(x.start + x.dur).toFixed(2)]); }, r0 = await rows();
  await u.tool('Send back'); const r1 = await rows(); await u.tool('Bring forward'); const r2 = await rows();
  check(r0[0][0] < r0[1][0] && r1[0][0] > r1[1][0] && JSON.stringify(r2) === JSON.stringify(r0), 'a sticker goes behind the words and comes to the front again', [r0, r1, r2].map((r) => r.map((x) => x[0]).join('/')).join(' '));
  await u.tool('Select several'); await page.locator('.it.k-text').first().click(); await u.seek(text.start + 2); await u.tool('Cut off after'); const r3 = await rows(), line = await u.S((S) => S.thePlayer().time.value); await u.press('Undo'); const r4 = await rows();
  check(r3.every((x) => near(x[1], line, 0.02)) && JSON.stringify(r4) === JSON.stringify(r0), 'several chosen things are cut at the line together, and one Undo brings all of it back', `${JSON.stringify(r3)} at ${line.toFixed(2)}`);
  await u.none(); await u.S((S) => { S.sel.value = S.project.value.layers.find((l) => l.kind === 'sticker').id; }); await u.wait(300); await u.tool('Delete');

  await u.none(); await u.clip(1); await u.tool('Filters'); await u.wait(900); await page.locator('.sheet .grid .cell').nth(4).click(); await u.wait(300); await u.shot('filters');
  // the next time the panel opens where the chosen one is, not at its first page
  await u.tab('Creative'); await u.press('Frost', page.locator('.sheet .grid')); await u.wait(200); await u.done(); await u.tool('Filters'); await u.wait(500);
  check(await page.locator('.sheet .grid .cell.on', { hasText: 'Frost' }).isVisible() && (await page.locator('.sheet .chips .on').textContent()) === 'Creative', 'a panel opens at what is chosen'); await u.done();
  check(!!(await u.project()).main[1].filter?.id, 'a filter on one clip');
  const shows = await page.evaluate(() => [...document.querySelectorAll('.it.m')].filter((e) => /Filters/.test(e.querySelector('.sg')?.getAttribute('aria-label'))).map((e) => e.classList.contains('on')));
  check(shows.join() === 'true', 'and only that clip shows it', shows.join());
  // a job that lies over the screen: no key reaches what is behind it, and who only taps sees no ring anywhere afterwards
  const clips = (await u.project()).main.length, met = []; await u.none(); await u.clip(1); await u.S((S) => { S.busy.value = { text: 'x' }; }); await u.wait(100);
  await page.keyboard.press('Delete'); await page.keyboard.press(' '); const went = [(await u.project()).main.length - clips, await u.S((S) => S.thePlayer().playing.value)];
  for (let i = 0; i < 8; i++) { await page.keyboard.press('Tab'); met.push(await page.evaluate(() => document.activeElement === document.body || !!document.activeElement.closest('.veil'))); }
  await u.S((S) => { S.busy.value = null; }); await u.wait(100); went.push(await page.locator(':focus-visible').count(), await page.locator('[inert]').count());
  check(went.join() === '0,false,0,0' && !met.includes(false), 'nothing behind a job can be reached with keys', `${went.join()} ${met.join()}`);
  await u.none(); await u.seek(0); await u.tool('Sound'); await page.waitForSelector('.snds .snd'); await page.locator('.snds .snd .add').first().click(); await u.until((S) => S.project.value.audio.length === 1);
  check((await u.project()).audio[0].asset.startsWith('music:'), 'music from the library', (await u.project()).audio[0].asset);
  await u.none(); await u.shot('timeline');

  const f = await u.export('video.mp4', async () => { await page.locator('.xp .seg button', { hasText: /^480p$/ }).click(); await page.locator('.xp .seg button', { hasText: /^24$/ }).click(); await u.shot('export'); }), info = JSON.parse(probe(f.file, '-show_streams', '-show_format')), v = info.streams.find((x) => x.codec_type === 'video'), a = info.streams.find((x) => x.codec_type === 'audio');
  p = await u.project();
  const end = await u.S(async (S) => { const m = await import('/src/engine/model.ts'); return m.duration(S.project.value); });
  check(v.codec_name === 'h264' && a?.codec_name === 'aac' && Math.min(v.width, v.height) === 480 && near(+info.format.duration, end, 0.12), 'the exported video', `${v.width}x${v.height} ${v.codec_name}+${a?.codec_name} ${info.format.duration}s of ${end.toFixed(2)}s, ${f.name}`);
  const loud = pcm(f.file), rms = Math.sqrt(loud.reduce((q, x) => q + x * x, 0) / loud.length), pic = rgb(f.file, end - 0.6, 48, 27);
  check(rms > 0.01 && new Set(pic).size > 8, 'has sound and a picture', rms.toFixed(3));
  await u.shut();
  await u.back();
  check(await page.locator('.draft').count() === 1, 'the project is kept as a draft');
  await page.reload(); await page.waitForSelector('.draft'); await page.locator('.draft .dr-o').first().click(); await page.waitForSelector('.ed .it.m');
  const again = await u.project();
  check(again.main.length === p.main.length && again.layers.length === p.layers.length && again.audio.length === 1, 'and opens again after a restart');
  return u;
};

/* ---- film, take a photo, use the teleprompter */
FLOWS.camera = async () => {
  let u = await phone('camera'), { page, check } = u;
  await u.home();
  await u.press('Camera'); await page.waitForSelector('.cam-go:not([disabled])');
  await u.wait(500); await u.shot('open');
  await u.press('Teleprompter'); await page.locator('.cam-p textarea').fill('നമസ്കാരം കൂട്ടുകാരേ, ഇന്ന് നമുക്ക് ഒരു യാത്ര പോകാം.'); await page.locator('.cam-p header .ok').click(); await u.wait(300);
  await page.locator('.cam-go').click(); await u.wait(2300); await u.shot('filming'); await page.locator('.cam-go').click();
  await page.waitForSelector('.cam-ok:not([disabled])', { timeout: 30000 });
  await page.locator('.cam .seg button', { hasText: 'Photo' }).click(); await u.wait(300);
  await page.locator('.cam-go').click(); await u.until(() => document.querySelector('.cam-s small')?.textContent && document.querySelector('.cam-ok:not([disabled])') && /^2/.test(document.querySelector('.cam-b .cam-s:nth-child(2) small').textContent)); await u.shot('two-takes');
  // the way back asks before anything is thrown away
  await page.locator('.cam header [aria-label="Close"]').click(); await page.waitForSelector('.box'); await u.press('Cancel', page.locator('.box'));
  check(await page.locator('.cam').count() === 1, 'leaving asks before takes are thrown away');
  await page.locator('.cam-ok').click(); await page.waitForSelector('.ed .it.m');
  const p = await u.project(), [take, still] = p.main;
  check(p.main.length === 2 && take.dur > 1.5 && take.dur < 4 && near(still.dur, 3, 0.01), 'a take and a photo become clips', p.main.map((m) => m.dur.toFixed(2)).join(' '));
  const a = await u.S(async (S, id) => { const { assetOf } = await import('/src/engine/media/assets.ts'); const { w, h, dur, audio, kind } = assetOf(id); return { w, h, dur, audio, kind }; }, take.asset);
  check(a.kind === 'video' && a.audio && a.dur > 1.5, 'the recording has a length and sound', JSON.stringify(a));
  // a recording straight from the camera can be jumped in: the picture at two moments differs
  const at = async (t) => { await u.seek(t); await u.wait(700); return u.S((S) => { const pl = S.thePlayer(); return [...pl.comp.pixels(S.project.value, pl.time.value, pl.frames.provider, {}, 64).px]; }); };
  const x = await at(0.2), y = await at(take.dur - 0.3), d = x.reduce((n, v, i) => n + Math.abs(v - y[i]), 0) / x.length;
  check(d > 0.3 && x.some((v, i) => i % 4 < 3 && v > 40), 'and can be jumped in', d.toFixed(2));
  await u.shot('in-the-editor');
  // for a background only a photo is of use: a film would vanish without a word, so none is offered
  await u.none(); await u.tool('Background'); await u.tab('Picture'); await u.press('Camera', page.locator('.sheet')); await page.waitForSelector('.cam-go:not([disabled])'); await u.shot('for-a-background');
  const only = await page.evaluate(() => [document.querySelector('.cam-go').getAttribute('aria-label'), document.querySelectorAll('.cam footer .seg').length]);
  await page.locator('.cam-go').click(); await page.waitForSelector('.cam-ok:not([disabled])', { timeout: 30000 }); await page.locator('.cam-ok').click(); await page.waitForSelector('.cam', { state: 'detached' });
  const bg = (await u.project()).bg, lies = bg.t === 'image' && await u.S(async (S, id) => (await import('/src/engine/media/assets.ts')).assetOf(id).kind, bg.asset);
  check(only.join() === 'Take photo,0' && lies === 'image', 'the camera for a background takes photos only, and the photo becomes the background', JSON.stringify([only, bg.t, lies]));
  // a phone that says yes to kinds of film and then cannot write them: one gives an error, the next one nothing at all
  await u.home();
  await page.evaluate(() => {
    const Real = MediaRecorder; window.asked = []; window.recs = [];
    window.MediaRecorder = class extends Real {
      constructor(s, o) { super(s, o); window.recs.push(this); if (!window.asked.includes(o.mimeType)) window.asked.push(o.mimeType); this.turn = window.asked.indexOf(o.mimeType); }
      set ondataavailable(f) { super.ondataavailable = this.turn < 2 ? null : f; }
      set onerror(f) { super.onerror = f; if (!this.turn && f) setTimeout(() => f(new Event('error')), 60); }
    };
  });
  await u.press('Camera'); await page.waitForSelector('.cam-go:not([disabled])');
  const takes = (n) => u.until((_, n) => document.querySelector('.cam-ok:not([disabled])') && document.querySelector('.cam-b .cam-s:nth-child(2) small')?.textContent.startsWith(n), n);
  await page.locator('.cam-go').click(); await u.wait(1700); await page.locator('.cam-go').click(); await takes('1'); // stopped before anybody could know that nothing comes
  await page.locator('.cam-go').click(); await u.wait(6200); await page.locator('.cam-go').click(); await takes('2');
  await page.locator('.cam-go').click(); await u.wait(2500); await page.evaluate(() => { for (const r of window.recs) if (r.state !== 'inactive') r.stop(); }); await takes('3'); // the phone takes the camera away
  check(/camera has stopped/.test(await page.locator('.toast').textContent()) && !await page.locator('.cam-go.live').count(), 'a recording that breaks off is kept, and the app says so');
  await page.locator('.cam-ok').click(); await page.waitForSelector('.ed .it.m');
  const [short, long, cut] = (await u.project()).main, kinds = await page.evaluate(() => window.asked);
  check(kinds.length > 2 && short.dur > 0.9 && long.dur > 5.2 && cut.dur > 1.5, 'nothing is lost when a recorder writes nothing', `${[short, long, cut].map((m) => m.dur.toFixed(1)).join(' s, ')} s, ${kinds.join(' > ')}`);
  // another app takes the camera: its picture ends by itself, and with it the microphone goes off, or an iPhone would keep it on until the app is closed
  await u.home(); await u.press('Camera'); await page.waitForSelector('.cam-go:not([disabled])');
  const taken = await page.evaluate(async () => { const s = document.querySelector('.cam video').srcObject, on = () => s.getTracks().filter((t) => t.readyState === 'live').map((t) => t.kind).sort().join('+'), [t] = s.getVideoTracks(), l = [on()]; t.stop(); t.onended(); await new Promise((r) => setTimeout(r, 300)); return [...l, on()]; });
  await u.press('Try again'); await page.waitForSelector('.cam-go:not([disabled])');
  check(taken.join('|') === 'audio+video|', 'when another app takes the camera, the microphone goes off with it, and it can be opened again', taken.join(' | '));
  // the phone closes the app while somebody is filming, once the recording is long enough to go into a file. A browser that forgets everything at its end makes no such files
  const before = u.errors; await u.ctx.close(); rmSync(c.at('camera-data'), { recursive: true, force: true }); u = await phone('camera', 'Pixel 7', 'en', c.at('camera-data')); ({ page } = u);
  await u.home(); const films = () => u.S(async () => [...(await import('/src/engine/media/assets.ts')).assets.value.values()].filter((a) => a.kind === 'video').map((a) => ({ id: a.id, name: a.name, dur: a.dur }))), had = (await films()).map((a) => a.id);
  await page.evaluate(async () => {
    (await import('/src/engine/export/filmFile.ts')).rules.from = 1000;
    const Real = MediaRecorder; window.pieces = 0; window.MediaRecorder = class extends Real { constructor(...x) { super(...x); let n = 0; this.addEventListener('dataavailable', (e) => { if (e.data.size) window.pieces = Math.max(window.pieces, ++n); }); } }; // of one of them: a plainer one may run beside it
  });
  await u.press('Camera'); await page.waitForSelector('.cam-go:not([disabled])'); await page.locator('.cam-go').click();
  await page.waitForFunction(() => window.pieces > 3, null, { timeout: 40000 }); await u.wait(400); // one a second, on a busy machine later
  await page.reload(); await page.waitForSelector('.hero'); const word = await u.until((S) => S.toast.value && String(S.toast.value.text ?? S.toast.value.key ?? S.toast.value), undefined, 20000);
  await u.wait(300); const back = (await films()).filter((a) => !had.includes(a.id)), left = () => u.S(async () => (await (await import('/src/lib/db.ts')).db.keys('kv')).filter((k) => k.startsWith('take:')).length);
  check(back.length === 1 && back[0].dur > 1.8 && back[0].dur < 6 && /closed while you were filming|cam_back/.test(word) && await left() === 0, 'a recording over which the phone closes the app is in the library after the next start', JSON.stringify([back, word, await left()]));
  await page.reload(); await page.waitForSelector('.hero'); await u.wait(1200); check((await films()).length === had.length + 1, 'once');
  return { ...u, errors: [...before, ...u.errors] };
};

/* ---- everything a person made survives a move to another phone */
FLOWS.backup = async () => {
  const u = await phone('backup'), { page, check } = u, font = readFileSync(execFileSync('fc-match', ['-f', '%{file}', 'sans:fontformat=TrueType']).toString());
  await u.start(['count.mp4']);
  // an own sticker, an own font, an own look and an own template
  await u.tool('Stickers'); await u.wait(500); await u.tab('My files'); await u.files(['photo.jpg'], () => page.locator('.sheet .pickbig').first().click()); await u.until((S) => S.project.value.layers.length === 1);
  await u.none(); await u.tool('Text'); await u.tab('Phone keyboard'); await page.locator('.sheet textarea').fill('കേരളം'); await u.tab('Font'); await u.wait(400);
  // a file that lies in a cloud and cannot be read just now
  await page.evaluate(() => { const read = Blob.prototype.arrayBuffer; File.prototype.arrayBuffer = function () { return this.name === 'Away.ttf' ? Promise.reject(new DOMException('gone', 'NotReadableError')) : read.call(this); }; });
  await u.files([{ name: 'Away.ttf', mimeType: 'font/ttf', buffer: font }], () => page.locator('.sheet .fonts button').first().click());
  const told = await u.until((S) => S.toast.value !== null, undefined, 8000).then(() => u.S((S) => { const l = [String(S.toast.value?.text), S.busy.value]; S.toast.value = null; return l; }), String);
  check(/Away\.ttf/.test(told[0]) && told[1] === null, 'a font file that cannot be read is told, and nothing stays in the way', JSON.stringify(told));
  await u.files([{ name: 'My font.ttf', mimeType: 'font/ttf', buffer: font }], () => page.locator('.sheet .fonts button').first().click());
  await u.until((S) => S.toast.value !== null, undefined, 30000); await u.wait(500); await u.shot('own-font');
  await u.tab('My fonts').catch(() => {}); await page.locator('.sheet .fonts .font').last().click(); await u.wait(300);
  await u.tab('Looks'); await u.tab('My looks'); await page.locator('.sheet .pickbig').first().click(); await page.waitForSelector('.box'); await page.locator('.box input').fill('Mine'); await page.locator('.box .btn.pri').click(); await u.wait(300);
  await u.done();
  await u.S((S) => import('/src/ui/mine.ts').then((m) => m.addLooks({ trans: [{ id: 'mine-1', name: 'Love', dur: 0.8, own: { how: 'heart' } }] })));
  const before = await u.project();
  await u.back();
  const menu = async (label) => { await page.locator('.draft .ib').first().click(); await u.press(label, page.locator('.menu')); };
  await menu('Save as template'); await page.waitForSelector('.shr'); await page.locator('.shr input').first().fill('My trip'); await u.press('Save', page.locator('.shr'));
  await menu('Duplicate');
  check(await u.count('.draft', 2), 'duplicate a project');
  await page.locator('.draft .ib').first().click(); await u.press('Delete', page.locator('.menu'));
  check(await u.count('.draft', 1) && await u.count('.bin', 1), 'a deleted project goes to Recently deleted');
  await page.locator('.bin > .tx').click(); await u.wait(200); await u.shot('bin'); await page.locator('.bin-i .pill').first().click();
  check(await u.count('.draft', 2), 'and comes back');
  await u.press('Settings'); await u.wait(500); await u.shot('settings');
  const f = await u.saved(() => page.locator('.li', { hasText: 'Back up everything' }).click(), 'all.zip');
  check(readFileSync(f.file).subarray(0, 2).toString() === 'PK', 'back up everything into one file', `${f.name} ${(readFileSync(f.file).length / 1e6).toFixed(1)} MB`);

  const v = await phone('restored'), q = v.page;
  await v.home(); await v.press('Settings');
  await v.files(['backup-all.zip'], () => q.locator('.li', { hasText: 'Open project file' }).click());
  await v.until((S) => !S.busy.value && S.drafts.value.length === 2, undefined, 30000);
  const got = await v.S(async (S) => { const [m, f, p, a] = await Promise.all(['/src/ui/mine.ts', '/src/ui/fontstore.ts', '/src/ui/projects.ts', '/src/engine/media/assets.ts'].map((x) => import(x))); return { stickers: m.myStickers.value.length, looks: [...m.myLooks.value.text, ...m.myLooks.value.trans].map((x) => x.name), fonts: f.myFonts.value.map((x) => x.name), tpl: p.ownTemplates.value.map((x) => x.name), files: [...a.assets.value.values()].filter((x) => /^(video|image)$/.test(x.kind) && !x.id.includes(':')).length }; });
  check(got.stickers === 1 && got.looks.join() === 'Mine,Love' && got.fonts.length === 1 && got.tpl[0] === 'My trip' && got.files >= 2, 'stickers, looks, fonts, templates and files arrive on another phone', JSON.stringify(got));
  await v.press('Back'); await q.locator('.draft .dr-o').first().click(); await q.waitForSelector('.ed .it.m'); await v.wait(900); await v.shot('project');
  const after = await v.project();
  check(after.layers.length === before.layers.length && after.main[0].asset === before.main[0].asset && after.layers.find((l) => l.kind === 'text').style.font === before.layers.find((l) => l.kind === 'text').style.font, 'the project is the same');
  await v.back(); await q.locator('section h2 .tx').first().click(); await v.wait(500); await q.locator('.chips button', { hasText: 'My templates' }).click(); await v.wait(600); await v.shot('own-template');
  { // a finger that is lifted before the phone itself calls it a long press is a tap for it, on what has opened under it: here on "Delete"
    const own = () => v.S(async () => (await import('/src/ui/projects.ts')).ownTemplates.value.length), box = q.locator('.box'), cdp = await v.ctx.newCDPSession(q), touch = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    await v.S(async () => { await (await import('/src/ui/projects.ts')).changeTemplates(([d]) => [1, 2, 3, 4].map((n) => ({ ...d, id: `${d.id}${n}`, name: `Trip ${n}` }))); }); await v.wait(600);
    await v.hold(q.locator('.tcard').first()); const b = await box.getByRole('button', { name: 'Delete' }).boundingBox(), at = { x: b.x + b.width / 2, y: b.y + 8 }; await v.press('Cancel', box); await v.wait(300);
    const card = await q.evaluate(({ x, y }) => !!document.elementFromPoint(x, y).closest('.tcard'), at); await touch('touchStart', at); await v.wait(650); const asked = await box.count(); await touch('touchEnd'); await v.wait(400);
    check(card && asked === 1 && await box.count() === 1 && await own() === 4, 'a question that opens under a finger waits for an answer when that one is lifted', `${card} ${asked} ${await box.count()}, ${await own()} of 4`);
    if (await box.count()) await v.press('Delete', box); await v.wait(400); check(await own() === 3, 'an own template can be deleted', `${await own()} of 4`);
    await v.S(async () => { await (await import('/src/ui/projects.ts')).changeTemplates(() => []); });
  }
  await v.press('Back'); await v.wait(300);
  await q.locator('.draft .ib').first().click(); await v.press('Delete', q.locator('.menu')); await q.locator('.draft .ib').first().click(); await v.press('Delete', q.locator('.menu'));
  await q.locator('.bin > .tx').click(); await v.wait(200);
  for (let k = 0; k < 2; k++) { await q.locator('.bin-i .ib').first().click(); await q.waitForSelector('.box'); await v.press('Delete', q.locator('.box')); await v.wait(400); }
  const left = await v.S(async () => { const a = await import('/src/engine/media/assets.ts'); return [...a.assets.value.values()].filter((x) => !x.id.includes(':')).length; });
  check(left === 1, 'deleting for good frees the files, but keeps the own sticker', `${left} left`);
  await u.ctx.close();
  v.errors.push(...u.errors);
  return v;
};

/* ---- the browser of an iPhone: a storage that lasts a week, a share sheet that opens only right after a tap, little room for one page, and one that is too old */
FLOWS.safari = async () => {
  const u = await phone('safari', 'iPhone 14'), { page, check } = u, says = (at) => page.locator(at).allInnerTexts().then((l) => l.join(' ').replace(/\s+/g, ' '));
  await page.addInitScript(() => {
    window.sheet = { late: false, had: [] };
    navigator.canShare = () => true;
    navigator.share = async ({ files: [f] }) => { window.sheet.had.push(`${f.name.split('.').pop()} ${window.sheet.late ? 'refused' : 'taken'}`); if (window.sheet.late) throw new DOMException('not right after a tap', 'NotAllowedError'); };
    navigator.storage.persist = async () => false;
    if (sessionStorage.old) window.CompressionStream = undefined;
  });
  await u.home();
  check(/when the page is not opened for a week/.test(await says('.hero ~ .hint, .page .hint')), 'the first page says how long an iPhone keeps what a page has stored', await says('.page .hint'));
  await u.files(['count.mp4'], () => page.click('.hero')); await page.waitForSelector('.ed .it.m'); await u.wait(500); await u.back();
  await u.press('Settings'); await page.waitForSelector('.page.set'); await u.wait(400); await u.shot('settings');
  check(/when the page is not opened for a week/.test(await says('.page.set .hint')), 'and so do the settings');
  const all = page.locator('.li', { hasText: 'Back up everything' }), had = () => page.evaluate(() => window.sheet.had.splice(0).join());
  await all.click(); await u.until((S) => !S.busy.value && S.toast.value);
  check(await had() === 'zip taken', 'a small backup goes to the share sheet', await says('.toast'));
  await u.until((S) => !S.toast.value); await page.evaluate(() => { window.sheet.late = true; });
  const f = await u.saved(() => all.click(), 'late.zip'); await u.wait(200);
  check(await had() === 'zip refused' && readFileSync(f.file).subarray(0, 2).toString() === 'PK' && !/did not work/.test(await says('.toast')), 'one that took longer than the tap counts is downloaded instead', await says('.toast'));
  await u.press('Back'); await page.locator('.draft .dr-o').first().click(); await page.waitForSelector('.ed .it.m');
  await page.evaluate(() => import('/src/lib/db.ts').then((m) => m.roomRules({ left: async () => 3e6 })));
  await page.locator('.top .btn.pri').click(); await page.waitForSelector('.xp .hint.bad'); await u.shot('little-room');
  check(/^It needs about .* Kathrika has only 3\.0 MB left on this iPhone\.$/.test(await says('.xp .hint.bad')), 'when the room is short, it does not say that the iPhone is full', await says('.xp .hint.bad'));
  await u.shut(); await u.back();
  await page.evaluate(() => { sessionStorage.old = '1'; }); await page.reload();
  const go = page.getByRole('button', { name: /Go on anyway/ }); await go.waitFor(); await u.shot('too-old');
  const over = await page.evaluate(() => { const at = document.elementFromPoint(innerWidth / 2, innerHeight / 2); return !document.getElementById('app').contains(at) && !!document.querySelector('.hero'); });
  check(over && /Kathrika needs iOS 16\.4 or later/.test(await says('body > div')), 'who has an iPhone that is too old reads what to do, although the app starts');
  await go.click(); await page.click('.hero', { trial: true });
  check(await go.count() === 0, 'and can go on all the same');
  return u;
};

/* ---- a template goes to other people as a file: what is in it, what another phone makes of it, and files that are none */
FLOWS.send = async () => {
  const u = await phone('send'), { page, check } = u, font = readFileSync(execFileSync('fc-match', ['-f', '%{file}', 'sans:fontformat=TrueType']).toString());
  // a photo and a clip that tell where they were taken, as those from a phone do
  const says = Buffer.from('Exif\0\0MM\0*\0\0\0\x08\0\x01\x01\x0e\0\x02\0\0\0\x0d\0\0\0\x1a\0\0\0\0Secret place\0', 'latin1'), jpg = readFileSync(c.at('photo.jpg'));
  const house = Buffer.concat([jpg.subarray(0, 2), Buffer.from([0xff, 0xe1, 0, says.length + 2]), says, jpg.subarray(2)]);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', c.at('phone.mov'), '-c', 'copy', '-metadata', 'location=+10.5276+076.2144/', '-metadata', 'comment=Secret place', '-movflags', 'use_metadata_tags', c.at('My street.mp4')]); writeFileSync(c.at('My house.jpg'), house);
  const tells = (b) => /Secret place|\+10\.5276/.test(b.toString('latin1'));
  // a logo that moves, with nothing behind it
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', "color=0xE5482D:s=240x240:r=10:d=1.2,format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='255*lt(hypot(X-120-70*sin(5*T),Y-120),30)'", '-plays', '0', '-f', 'apng', c.at('ball.png')]);
  check(tells(house) && tells(readFileSync(c.at('My street.mp4'))), 'to begin with, a photo and a clip tell where they were taken');
  await u.start(['count.mp4', 'My house.jpg', 'My street.mp4']);
  // a logo on top, the sound of a video, words in a font of their own
  await page.evaluate(async ({ logo, hall, font }) => {
    const [S, O, A, M, F] = await Promise.all(['ui/state', 'engine/ops', 'ui/actions', 'engine/model', 'ui/fontstore'].map((x) => import(`/src/${x}.ts`))), file = (b64, name, type) => new File([Uint8Array.from(atob(b64), (x) => x.charCodeAt(0))], name, { type });
    const [a, b] = await A.importAll([file(logo, 'My logo.png', 'image/png'), file(hall, 'Wedding hall.mp4', 'video/mp4')], A.SEEN), { added: [f] } = await F.addFontFiles([file(font, 'Our own font.ttf', 'font/ttf')], () => {}), p = S.project.value;
    S.edit({ ...O.addLayer(O.addLayer(p, M.newMedia(a.id, 6, { tf: { x: 0.3, y: -0.35, scale: 0.3, rot: 0, opacity: 1 } })), M.newText('കേരളം', 1, 3, { style: { ...M.newText('x', 0, 1).style, font: f.id } })), name: 'Trip: ഓണം', audio: [M.newAudio(b.id, b.name, 0, 4)] }, 'made'); S.seal();
  }, { logo: c.b64('ball.png'), hall: c.b64('flat.mp4'), font: font.toString('base64') });
  await u.wait(700); await u.back();

  // it becomes a template: a name, a maker, and which pictures belong to it
  await page.locator('.draft .ib').first().click(); await u.press('Save as template', page.locator('.menu')); await page.waitForSelector('.shr-g'); await u.wait(300); await u.shot('keep');
  const pics = () => page.locator('.shr-g button').evaluateAll((l) => l.map((b) => `${b.getAttribute('aria-label')}`).join(' | '));
  check(await pics() === 'count: Changes | My logo: Stays | My house: Changes | My street: Changes', 'the person sees which of their pictures others will change', await pics());
  for (const n of ['My house', 'My street']) await page.locator(`.shr-g button[aria-label^="${n}"]`).click();
  await page.locator('.shr input').nth(1).fill('Anu Studio'); await u.shot('keep-filled');
  await u.press('Save', page.locator('.shr')); await page.locator('.toast button').click(); await page.waitForSelector('.tgrid .tcard'); await u.wait(400); await u.shot('mine');
  check(/Anu Studio/.test(await page.locator('.tgrid .tcard').first().textContent()), 'the template shows who made it', await page.locator('.tgrid .tcard').first().textContent());

  // what goes along is shown before anything goes
  await page.locator('.tgrid .tcard').first().click(); await page.waitForSelector('.tview'); await u.wait(400); await u.press('Send template', page.locator('.tview .top')); await page.waitForSelector('.shr .btn.pri:not([disabled])', { timeout: 30000 }); await u.shot('send');
  const told = await page.locator('.shr .xp-b').innerText();
  check(['My house', 'My street', 'My logo', 'Wedding hall', 'Fonts you added are not sent'].every((x) => told.includes(x)) && /Your own photos and videos stay with you/.test(told) && !told.includes('count'), 'before it goes, the page says what goes along and what stays', told.replaceAll('\n', ' / '));
  const f = await u.saved(() => page.locator('.shr .btn.pri').click(), 'template.zip'), got = Object.fromEntries(Object.entries(unzipSync(readFileSync(f.file))).map(([k, v]) => [k, Buffer.from(v)])), text = got['kathrika.json'].toString(), head = JSON.parse(text);
  check(head.templates?.length === 1 && head.templates[0].by === 'Anu Studio' && !head.projects.length && head.assets.length === 4 && Object.keys(got).length === 5, 'the file holds that one template and four files', `${f.name}: ${Object.keys(got).length} files, ${(readFileSync(f.file).length / 1e6).toFixed(2)} MB`);
  check(!Object.values(got).some(tells) && !/"count/.test(text) && !Object.values(got).some((b) => b.includes(font.subarray(1000, 1400))), 'and neither the place, nor the clip that others replace, nor the own font');
  const heard = head.assets.find((a) => /Wedding/.test(a.name)); writeFileSync(c.at('heard.m4a'), got[`files/${heard.id}`] ?? got[Object.keys(got).find((k) => k.includes(heard.id))]);
  const tracks = JSON.parse(probe(c.at('heard.m4a'), '-show_streams')).streams;
  check(heard.kind === 'audio' && tracks.length === 1 && tracks[0].codec_name === 'aac', 'of a video that is only heard, only the sound goes along', tracks.map((x) => x.codec_name).join());

  // another phone
  const v = await phone('sent'), q = v.page, out = [];
  q.on('request', (r) => { if (/example\.com/.test(r.url())) out.push(r.url()); });
  const pick = async (file) => { await v.files([file], () => q.locator('.page .li', { hasText: 'Open a template file' }).click()); }, mine = () => v.S(async () => (await import('/src/ui/projects.ts')).ownTemplates.value.map((x) => `${x.name}, ${x.by}${x.got ? ', got' : ''}`));
  const toast = async (re) => { for (let k = 0; k < 80; k++) { const w = await q.locator('.toast').textContent({ timeout: 100 }).catch(() => ''); if (re.test(w)) return w; await v.wait(60); } return ''; };
  await v.home(); await q.locator('section h2 .tx').first().click(); await q.locator('.shf .chips button', { hasText: 'My templates' }).click(); await v.wait(300); await v.shot('empty');
  await pick(f.file.split('/').pop()); await q.waitForSelector('.tview'); await v.wait(900); await v.shot('opened');
  check(/Made by Anu Studio/.test((await q.locator('.tview .top').innerText()).replace(/\s+/g, ' ')) && (await mine()).join() === 'Trip: ഓണം, Anu Studio, got', 'the other phone shows it with the name of its maker', (await mine()).join());
  await v.files(['photo.jpg'], () => q.locator('.tview .btn.pri').click()); await q.waitForSelector('.ed .it.m'); await v.wait(900); await v.shot('filled');
  const p = await v.project(), names = await v.S(async (S) => { const { assetOf } = await import('/src/engine/media/assets.ts'), p = S.project.value; return [...p.main, ...p.layers.filter((l) => l.kind === 'media'), ...p.audio].map((i) => assetOf(i.asset)?.name ?? 'missing'); });
  check(names.join() === 'photo,My house,My street,My logo,Wedding hall', 'filled with a photo of theirs, and the rest is as it was made', names.join());
  const loud = await v.S(async (S) => { const { ensurePcm } = await import('/src/engine/audio/pcm.ts'), x = await ensurePcm(S.project.value.audio[0].asset); return x.ch[0].reduce((m, y) => Math.max(m, Math.abs(y)), 0) / 32768; });
  check(loud > 0.05 && p.layers.some((l) => l.text === 'കേരളം'), 'with its sound and its words', loud.toFixed(2));
  await v.back(); await q.locator('section h2 .tx').first().click(); await q.locator('.shf .chips button', { hasText: 'My templates' }).click(); await pick(f.file.split('/').pop());
  check(await toast(/already/i) && (await mine()).length === 1, 'the same file once more adds nothing'); await v.press('Back');

  // files that are none, or worse
  const json = (o) => zipSync({ 'kathrika.json': Buffer.from(JSON.stringify(o)) }), bad = (name, buffer) => ({ name, mimeType: 'application/zip', buffer: Buffer.from(buffer) }), whole = readFileSync(f.file);
  for (const [what, file, re] of [
    ['half a file', bad('half.zip', whole.subarray(0, whole.length >> 1)), /cannot be opened|damaged|not/i], ['another program’s file', bad('other.zip', zipSync({ 'letter.txt': Buffer.from('hello') })), /not/i],
    ['one from a later version', bad('later.zip', json({ ...head, v: 99 })), /newer/i], ['one that is only a name', bad('empty.zip', json({ app: 'kathrika', v: 1, shared: true, templates: [{ id: 'x', name: 'x' }] })), /not/i],
  ]) { await pick(file); const w = await toast(re); check(!!w && (await mine()).length === 1, `${what} is refused in plain words`, w); await v.S((S) => { S.toast.value = null; }); }
  const evil = JSON.parse(text), e = evil.templates[0]; e.id = 't-evil'; e.name = '<img src=x onerror=alert(1)>'; e.by = 'x'.repeat(5000); e.p.main[0].asset = 'https://example.com/a.mp4'; e.p.main[1].dur = 1e300; e.p.layers[0].tf.scale = 1e300; e.p.bg = { t: 'image', asset: 'https://example.com/b.png' };
  e.p.layers.push({ kind: 'text', id: 't9', start: 0, dur: 5, lane: 9, text: '<script>alert(1)</script>', style: { font: '"),url(https://example.com/f.woff2', fill: { t: 'solid', c: 'url(https://example.com/c.png)' } } });
  await pick(bad('evil.zip', zipSync({ 'kathrika.json': Buffer.from(JSON.stringify(evil)) }))); await q.waitForSelector('.tview'); await v.wait(1200); await v.shot('evil');
  check(!out.length && (await q.locator('.tview .top').innerText()).length < 120 && await q.locator('.tview img[src=x]').count() === 0, 'a file made to do harm asks no other computer for anything and is shown as plain words', out.join());
  await v.press('Back'); await v.wait(300); check(await q.locator('.tgrid .tcard').count() === 2, 'and the app goes on');
  await u.ctx.close(); v.errors.push(...u.errors);
  v.errors = v.errors.filter((x) => !/Foreign|parcel/.test(x)); // the refusals above
  return v;
};

/* ---- FML code out of the strip of a phone's keyboard, in every field whose words are seen in the film */
FLOWS.code = async () => {
  const u = await phone('code'), { page, check } = u;
  await u.start(['photo.jpg']);
  // what a phone's keyboard keeps on a strip of its own comes as something typed: no paste, and all of it at once
  const strip = async (field, s, all = true) => { await field.click(); await page.keyboard.press(all ? 'Control+A' : 'Control+End'); await page.keyboard.insertText(s); };
  const soon = async (field, want) => { for (let k = 0; k < 60 && await field.inputValue() !== want; k++) await u.wait(100); return field.inputValue(); };
  const text = async () => (await u.project()).layers.find((l) => l.kind === 'text')?.text;
  await u.none(); await u.tool('Text'); await u.tab('Phone keyboard');
  const field = page.locator('.sheet textarea').first();
  await strip(field, 'AhÄ hoSv');
  let shown = await soon(field, 'അവൾ വീട്'); const told = await page.locator('.toast').innerText().catch(() => '');
  check(shown === 'അവൾ വീട്' && await text() === shown && /FML/.test(told), "FML code from the strip of a phone's keyboard becomes Malayalam like something pasted", `${shown}, ${told}`);
  await u.press('Keep as typed'); check(await text() === 'AhÄ hoSv' && await field.inputValue() === 'AhÄ hoSv', 'or stays as it was if somebody wants it so', await text());
  await u.tab('Manglish'); await strip(field, 'tIcfw '); await soon(field, 'കേരളം '); await page.keyboard.type('ente ', { delay: 25 }); shown = await soon(field, 'കേരളം എന്റെ ');
  check(shown === 'കേരളം എന്റെ ', 'also where English letters become Malayalam, which goes on behind it', shown);
  // each time one step to undo
  const other = async (what, f, code, want) => {
    const was = await f.inputValue(); await strip(f, code); const now = await soon(f, want); await u.press('Undo'); const back = await f.inputValue(); await u.press('Redo');
    check(now === want && back === was && await f.inputValue() === want, what, `${was} > ${now} > ${back}`);
  };
  await u.none(); await u.tool('Titles'); await u.wait(600); await page.locator('.sheet .grid .cell').first().click(); await page.waitForSelector('.wf textarea');
  await other('in the words of a title', page.locator('.wf textarea').first(), 'Fsâ tIcfw', 'എന്റെ കേരളം');
  await u.none(); await u.tool('Captions'); const lines = page.locator('.sheet textarea').first(); await strip(lines, 'AhÄ hoSv\ntIcfw'); shown = await soon(lines, 'അവൾ വീട്\nകേരളം');
  check(shown === 'അവൾ വീട്\nകേരളം', 'in the lines that become captions, several at once', shown);
  await u.press('Spread evenly'); await page.waitForSelector('.cues textarea');
  await other('in a line of the captions', page.locator('.cues textarea').nth(1), 'Fsâ tIcfw', 'എന്റെ കേരളം');
  await u.none(); await u.tool('Stickers'); await u.tab('Speech bubbles'); await u.wait(500); await page.locator('.sheet .grid .cell').first().click(); await u.wait(300);
  await u.S((S) => { const s = S.project.value.layers.find((l) => l.kind === 'sticker'); S.panel.value = null; S.sel.value = s.id; }); await u.wait(200); await u.tool('Edit');
  await other('in the words on a sticker', page.locator('.sheet .fl input').first(), 'hoSv', 'വീട്');
  await u.none(); await u.clip(0); await u.tool('Mask'); await u.tab('Text'); await page.waitForSelector('.sheet .fl input');
  await other('and in words that a picture is cut out with', page.locator('.sheet .fl input').first(), 'hoSv', 'വീട്'); await u.shot('mask');
  return u;
};

/* ---- languages: fonts that help out, adding one from the list and one that is not in it */
FLOWS.langs = async () => {
  const u = await phone('langs'), { page, check } = u, font = readFileSync(execFileSync('fc-match', ['-f', '%{file}', 'sans:fontformat=TrueType']).toString());
  await u.start(['photo.jpg']); await u.tool('Text'); await u.tab('Phone keyboard'); await page.locator('.sheet textarea').fill('नमस्ते दुनिया'); await u.tab('Font'); await u.wait(500);
  /** The font that the first letter is really written with. */
  const writes = () => u.S(async (S) => {
    const [{ layoutText }, { fonts, loadFonts }] = await Promise.all(['layout', 'fonts'].map((x) => import(`/src/engine/text/${x}.ts`))), { text, style } = S.project.value.layers[0];
    await loadFonts([{ id: style.font, weight: style.weight, text }]);
    const l = layoutText(text, style, 1080, 1080), id = l.syls[0].font.match(/"k-([\w-]+)"/)[1];
    return { id, script: fonts.get(id).script, chosen: style.font, ready: l.ready && document.fonts.check(l.syls[0].font, text) };
  });
  const a = await writes(); await u.shot('helper');
  check(a.ready && a.script === 'deva' && a.chosen !== a.id, 'a Malayalam font has Hindi written by a font that can', JSON.stringify(a));
  await page.locator('.miss').click(); await u.until((S) => S.prefs.value.langs.includes('hi')); await u.wait(600);
  await page.locator('.sheet .fonts .font:not(.add)').nth(4).click(); await u.wait(400);
  const b = await writes(); await u.shot('hindi');
  check(b.script === 'deva' && b.chosen === b.id, 'the language of the text is offered, and its fonts can be chosen', JSON.stringify(b));
  const add = () => page.locator('.sheet .ib[aria-label="Add a language"]').click();
  await add(); await page.locator('.lgs .find input').fill('japan'); await page.locator('.lg').first().click(); await u.wait(500);
  check(await page.locator('.sheet .fonts .font:not(.add)').count() >= 5 && (await u.S((S) => S.prefs.value.langs.join())) === 'hi,ja', 'a language is added from the list');
  await add(); await page.locator('.lgx .btn').click(); await page.locator('.lgs.form input').first().fill('Kodava'); await page.locator('.lgs.form input').nth(1).fill('ಕೊಡವ');
  await u.files([{ name: 'My font.ttf', mimeType: 'font/ttf', buffer: font }], () => page.locator('.lgs.form > .btn').click()); await page.waitForSelector('.lgs.form .hint', { timeout: 30000 });
  await page.locator('.lgs.form .btn.pri').click(); await u.wait(600); await u.shot('own-language');
  const own = await u.S(async (S) => { const { tabs, fontsFor } = await import('/src/ui/langs.ts'), l = tabs.value.at(-1), f = fontsFor(l); return { name: l.name, first: !!f[0].custom, knda: f.filter((x) => x.script === 'knda').length }; });
  check(own.name === 'Kodava' && own.first && own.knda >= 8, 'and one that is not in the list, with a font file', JSON.stringify(own));
  await u.done(); await u.back(); await u.press('Settings'); await page.locator('.li', { hasText: 'Languages' }).click(); await u.wait(400); await u.shot('languages');
  const before = await page.locator('.lg.on').count(); await page.locator('.lg.on', { hasText: 'Hindi' }).click(); await u.wait(200);
  await page.reload(); await page.waitForSelector('.hero');
  const kept = await u.S((S) => [S.prefs.value.langs.join(), S.prefs.value.ownLangs.length]);
  check(before === 3 && kept[0] === 'ja' && kept[1] === 1, 'they can be taken away again, and are still there the next time', JSON.stringify([before, kept]));
  return u;
};

/* ---- voice recording, captions, silences, matching sound */
FLOWS.sound = async () => {
  const u = await phone('sound'), { page, check } = u;
  // the screen of the phone, played: how many want it to stay on just now. And whether the page is on the screen
  await page.addInitScript(() => {
    window.lamps = 0; let away = false;
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => { window.lamps++; return { released: false, async release() { if (!this.released) { this.released = true; window.lamps--; } } }; } } });
    Object.defineProperty(document, 'hidden', { get: () => away });
    window.leave = (on) => { away = on; document.dispatchEvent(new Event('visibilitychange')); };
  });
  const lamps = () => page.evaluate(() => window.lamps), sounds = async () => (await u.project()).audio.length;
  await u.start(['count.mp4']);
  const dark = [await lamps()]; await page.locator('.tp .play').click(); await u.until((S) => S.thePlayer().playing.value); await u.wait(200); dark.push(await lamps()); await page.locator('.tp .play').click(); await u.until((S) => !S.thePlayer().playing.value); await u.wait(200); dark.push(await lamps());
  check(dark.join() === '0,1,0', 'the screen stays on while the film plays, and no longer', dark.join());
  await u.seek(1); await u.tool('Sound'); await u.tab('Record'); await page.locator('.rec button').click(); await u.wait(1700); await u.shot('recording'); const lit = await lamps();
  await page.locator('.rec button').evaluate((b) => { b.click(); b.click(); }); // a double tap
  await u.until((S) => S.project.value.audio.length === 1, undefined, 20000);
  let p = await u.project();
  check(near(p.audio[0].start, 1, 0.1) && p.audio[0].dur > 1 && p.audio[0].dur < 3.5, 'a voice recording lands at the line', `${p.audio[0].start.toFixed(2)} + ${p.audio[0].dur.toFixed(2)}s`);
  await u.wait(700); check(lit === 1 && await lamps() === 0 && await sounds() === 1 && await u.count('.rec', 0), 'the screen stays on meanwhile, and a double tap at the end begins no second one', `${lit} ${await lamps()}, ${await sounds()} sounds`);
  await u.none(); await u.seek(3); await u.tool('Sound'); await u.tab('Record'); await page.locator('.rec button').click(); await u.wait(1500); await page.evaluate(() => window.leave(true));
  await u.until((S) => S.project.value.audio.length === 2, undefined, 20000); await u.wait(300); const quiet = await page.locator('.toast').count(); await page.evaluate(() => window.leave(false)); await u.wait(300);
  const cut0 = (await u.project()).audio[1];
  check(!quiet && /microphone has stopped/.test(await page.locator('.toast').innerText()) && cut0.dur > 0.8 && cut0.dur < 3 && await u.S((S) => !S.thePlayer().playing.value), 'when the screen goes dark, what was said is kept, and the app says so when it is looked at again', `${cut0.dur.toFixed(2)}s`);
  await u.S((S) => S.edit((x) => ({ ...x, audio: x.audio.slice(0, 1) })));
  await u.none(); await u.tool('Sound'); await u.tab('Music'); await page.locator('.snds .snd .snd-p').first().click();
  const hears = () => page.evaluate(async () => { const l = await import('/src/ui/listen.ts'); return [l.hearing.value, l.heard.value > 0.2]; }); let song; for (let i = 0; i < 80 && !song?.[1]; i++) { await u.wait(250); song = await hears(); }
  const lamp = [await lamps()]; await page.evaluate(() => window.leave(true)); const left = await hears(); await page.evaluate(() => window.leave(false)); await u.wait(200); lamp.push(await lamps());
  check(/^music:/.test(song[0]) && song[1] && left.join() === ',false', 'a song that somebody listens to is not heard any more when they leave the app', `${song} | ${left}`);
  check(lamp.join() === '1,0', 'and as long as it is heard the screen stays on: a phone that goes dark would end it', lamp.join());
  await u.none(); await u.seek(0); await u.tool('Captions');
  await page.locator('.sheet textarea').fill('ഒന്നാം വരി\nരണ്ടാം വരി\nമൂന്നാം വരി');
  // no captions yet, and the panel is closed: with the tick, with the back button, with the whole app
  await u.done(); await u.tool('Captions'); const typed = [await page.locator('.sheet textarea').inputValue()]; await page.goBack(); await u.count('.sheet', 0); await u.tool('Captions'); typed.push(await page.locator('.sheet textarea').inputValue());
  await u.wait(1300); await page.reload(); await page.locator('.draft .dr-o').first().click(); await page.waitForSelector('.ed .it.m'); await u.tool('Captions'); typed.push(await page.locator('.sheet textarea').inputValue());
  check(typed.every((x) => x === 'ഒന്നാം വരി\nരണ്ടാം വരി\nമൂന്നാം വരി'), 'lines that were typed stay until captions are made of them', typed.join(' | '));
  await u.seek(1.5); await u.press('Tap in time'); await page.waitForSelector('.tapbig'); await u.wait(500);
  for (let k = 0; k < 3; k++) { await page.locator('.tapbig').dispatchEvent('pointerdown'); await u.wait(700); if (k === 1) await u.shot('tapping'); }
  await page.waitForSelector('.cues'); p = await u.project(); check(await page.evaluate(() => { const l = JSON.parse(localStorage.getItem('kathrika.lines')); return l.length === 1 && l[0].made === true; }), 'and are only kept for this film then, as lines that have been used');
  const cues = p.layers.filter((l) => l.cap).sort((a, b) => a.start - b.start);
  check(cues.length === 3 && cues[1].start - cues[0].start > 0.4 && cues[2].start > cues[1].start && cues[2].text === 'മൂന്നാം വരി', 'captions tapped in time', cues.map((x) => x.start.toFixed(2)).join(' '));
  check(cues.every((x) => x.start + x.dur < p.main[0].dur + 0.01), 'and none of them goes on after the film', `${(cues[2].start + cues[2].dur).toFixed(2)} of ${p.main[0].dur.toFixed(2)}`);
  await u.shot('captions');
  // the style for all lines is one for all of them, also when one of them is moved on the picture meanwhile, and each of it is one step of Undo
  const styled = async () => (await u.project()).layers.filter((l) => l.cap), kinds = (l) => new Set(l.map((x) => JSON.stringify([x.style, x.blend, x.tf]))).size, plain = await styled();
  await u.press('Style for all lines'); await u.tab('Cinema'); await page.locator('.sheet .cell', { hasText: 'Burnt' }).click(); await u.wait(300); await u.shot('style'); const burnt = await styled(), sheet = await page.locator('.sheet header').innerText();
  const hold = await page.locator('.touch .hd').boundingBox(), [hx, hy] = [hold.x + hold.width / 2, hold.y + hold.height / 2]; await page.mouse.move(hx, hy); await page.mouse.down(); await page.mouse.move(hx, hy - 60, { steps: 6 }); await page.mouse.up(); await u.wait(200);
  await page.mouse.click(hx, hy - 60); await u.wait(200); const tapped = await page.locator('.sheet header').innerText(); // the words are chosen already
  const moved = await styled(), before = []; for (let k = 0; k < 2; k++) { await u.S((S) => { S.undo(); }); before.push(JSON.stringify(await styled())); }
  check(sheet.startsWith('Style for all lines') && !/Edit|Words|Apply/.test(sheet) && tapped === sheet && [burnt, moved].every((l) => l.length === 3 && kinds(l) === 1 && l.every((x, k) => x.blend === 'screen' && x.text === plain[k].text)) && moved[0].tf.y < burnt[0].tf.y - 0.05 && before.join() === [burnt, plain].map((l) => JSON.stringify(l)).join(), 'one style for all lines, and one place', `${kinds(burnt)} ${kinds(moved)} ${sheet.replace(/\s+/g, ' ')}`);
  { // a tool that this panel has beside those for words, and two fingers while another line than the chosen one is in the picture: both are for all lines, and never for the film
    const cdp = await u.ctx.newCDPSession(page), pic = await page.locator('.pv-c').boundingBox(), [mx, my] = [pic.x + pic.width / 2, pic.y + pic.height * 0.3], touch = (type, r) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: r ? [mx - r, mx + r].map((x, id) => ({ x, y: my, id })) : [] });
    await u.tab('Style'); await u.slide('Opacity', 0.4); const pale = await styled(), film = JSON.stringify((await u.project()).main); await u.seek(cues[1].start + 0.2);
    await touch('touchStart', 40); for (let r = 45; r <= 80; r += 5) { await touch('touchMove', r); await u.wait(20); } await touch('touchEnd'); await u.wait(300); const large = await styled();
    check([pale, large].every((l) => kinds(l) === 1) && near(pale[0].tf.opacity, 0.4, 0.05) && large[0].tf.scale > plain[0].tf.scale * 1.5 && JSON.stringify((await u.project()).main) === film && (await page.locator('.sheet header').innerText()).startsWith('Style for all lines'), 'also how see-through they are, and how large two fingers make them, whichever line is in the picture', `${pale[0].tf.opacity} ${large.map((l) => l.tf.scale.toFixed(2)).join(' ')}`);
    // what is no line, or a line more, is by itself: the panel for all of them closes, and the others stay as they are
    const again = async () => { await u.none(); await u.seek(cues[0].start + 0.2); await u.tool('Captions'); await u.press('Style for all lines'); }, open = () => page.locator('.sheet').count(), others = async (id) => JSON.stringify((await styled()).filter((l) => l.id !== id)), was = await others(), by = {};
    const pull = async (dy) => { const b = await page.locator('.touch .hd').boundingBox(), [x, y] = [b.x + b.width / 2, b.y + b.height / 2]; await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y + dy, { steps: 6 }); await page.mouse.up(); await u.wait(200); };
    await again(); await u.press('Duplicate', page.locator('.touch')); const copy = await u.S((S) => S.sel.value); await pull(-40); by.copy = [await open(), await others(copy) === was, (await styled()).length]; await u.press('Undo'); await u.press('Undo');
    await again(); await page.keyboard.press('Control+c'); await page.keyboard.press('Control+v'); await u.wait(300); by.pasted = [await open(), (await styled()).length]; await u.press('Undo');
    const id = await u.S(async (S) => { const { newText } = await import('/src/engine/model.ts'), { addLayer } = await import('/src/engine/ops.ts'), i = newText('TITLE', 0, 6, { tf: { x: 0, y: -0.12, scale: 1, rot: 0, opacity: 1 } }); S.edit((p) => addLayer(p, i)); return i.id; });
    await again(); const [tx, ty] = await u.S(async (S, id) => { const { boxOf } = await import('/src/ui/geometry.ts'), p = S.project.value, b = boxOf(p, p.layers.find((l) => l.id === id), S.thePlayer().time.value), r = document.querySelector('.touch').getBoundingClientRect(), k = r.width / p.w; return [r.left + b.cx * k, r.top + b.cy * k]; }, id); await page.mouse.move(tx, ty); await page.mouse.down(); await page.mouse.move(tx, ty - 30, { steps: 6 }); await page.mouse.up(); await u.wait(200);
    by.title = [await open(), await others(id) === was, await u.S((S, id) => S.sel.value === id && S.project.value.layers.find((l) => l.id === id).tf.y !== -0.12, id)]; await u.shot('beside'); await u.press('Undo'); await u.press('Undo');
    { // on a large screen the row of tools can be used beside the panel. There is no room behind the last line, so its copy lies aside
      const small = page.viewportSize(); await u.none(); await u.seek(cues[2].start + 0.2); await u.tool('Captions'); await u.press('Style for all lines'); await page.setViewportSize({ width: 820, height: 1180 }); await u.wait(300);
      await u.tool('Duplicate'); const copy = await u.S((S) => S.sel.value), l = await styled(); by.large = [await open(), kinds(l), await others(copy) === was, l.length]; await page.setViewportSize(small); await u.wait(300); await u.press('Undo');
    }
    check(JSON.stringify(by) === '{"copy":[0,true,4],"pasted":[0,4],"title":[0,true,true],"large":[0,2,true,4]}' && await others() === was, 'a copy of a line, and a title beside them, are not taken for all lines', JSON.stringify(by));
    { // a line that is cut in two meanwhile (with S on a keyboard) moves in at its first part and out at its second, and what is changed for all lines leaves that
      await u.S((S) => S.edit((p) => ({ ...p, layers: p.layers.map((l) => (l.cap ? { ...l, anim: { in: { id: 'fade', dur: 0.2 }, out: { id: 'fade', dur: 0.2 } } } : l)) }))); await again(); await page.keyboard.press('s'); await u.tab('Style'); await u.slide('Opacity', 0.7);
      const l = (await styled()).sort((a, b) => a.start - b.start), moves = l.map((x) => `${x.anim?.in?.id ?? ''}/${x.anim?.out?.id ?? ''}`).join(' '); check(moves === 'fade/ /fade fade/fade fade/fade' && kinds(l) === 1 && near(l[3].tf.opacity, 0.7, 0.05), 'a line that is cut in two meanwhile does not take the movement of the others', `${moves}, ${l[3].tf.opacity}`);
      for (let k = 0; k < 3; k++) await u.press('Undo');
    }
    for (let k = 0; k < 2; k++) await u.S((S) => { S.undo(); }); check(JSON.stringify(await styled()) === JSON.stringify(plain), 'each of it was one step'); await again();
  }
  await page.locator('.touch').getByRole('button', { name: 'Edit', exact: true }).click(); await page.waitForSelector('.sheet textarea');
  const one = [await page.locator('.sheet textarea').inputValue(), await u.S((S) => S.selected.value.text), (await page.locator('.sheet header').innerText()).replace(/\s+/g, ' ')]; check(one[0] === one[1] && /Apply to all/.test(one[2]), 'the pencil at the words is for that line again', one.join(' | '));
  await u.none(); await u.tool('Captions');
  // the list: a line is cut at the cursor, joined again, all lines move together, words change everywhere
  const lines = async () => (await u.project()).layers.filter((l) => l.cap).sort((a, b) => a.start - b.start), last = page.locator('.cues textarea').last();
  await last.click(); await last.evaluate((e) => e.setSelectionRange(8, 8)); await u.press('Split here');
  let cut = await lines();
  check(cut.length === 4 && cut[2].text === 'മൂന്നാം' && cut[3].text === 'വരി' && near(cut[2].start + cut[2].dur, cut[3].start, 0.001) && await page.evaluate(() => document.activeElement.value === 'വരി'), 'a line is cut in two at the cursor', cut.map((l) => l.text).join(' | '));
  await page.locator('.cues textarea').nth(2).click(); await u.press('Join with next'); await u.press('+0.1 s'); await u.press('+0.1 s');
  cut = await lines();
  check(cut.length === 3 && cut[2].text === cues[2].text && cut.every((l, k) => near(l.start, cues[k].start + 0.2, 0.001)), 'joined again, and all lines move together', cut.map((l) => l.start.toFixed(2)).join(' '));
  // one line is heard alone; a new one starts empty after another, and goes again when nothing is written in it
  await page.locator('.cues>div>button').nth(1).click(); await u.until((S) => S.thePlayer().playing.value); await u.until((S) => !S.thePlayer().playing.value, undefined, 8000);
  const heard = await u.S((S) => S.thePlayer().time.value), end = cut[1].start + cut[1].dur;
  check(heard > cut[1].start && Math.abs(heard - end) < 0.12, 'one line is played alone', `${cut[1].start.toFixed(2)}-${end.toFixed(2)}: ${heard.toFixed(2)}`);
  await page.locator('.cues textarea').nth(1).click(); await u.press('Add a line'); await u.wait(150); await page.keyboard.type('പുതിയത്'); await u.press('Add a line'); await u.wait(150);
  const more = (await lines()).map((l) => l.text); await page.locator('.cues textarea').nth(2).click(); await u.wait(150);
  const less = (await lines()).map((l) => l.text); await u.press('Delete'); await u.wait(150);
  check(more.length === 5 && more[2] === 'പുതിയത്' && more[3] === '' && less.length === 4 && less[2] === 'പുതിയത്' && (await lines()).length === 3, 'lines are added and taken away', `${more.length} ${less.length}`);
  await u.press('Find and replace'); await page.locator('.cue-f input').first().fill('വരി'); await page.locator('.cue-f input').last().fill('പാദം'); await page.locator('.cue-f button').click(); await u.wait(200);
  check((await lines()).every((l) => l.text.endsWith('പാദം')), 'words are replaced in every line');
  await u.press('Undo');
  // what was typed is never lost with the captions: when only some lines were tapped, when words were mended or lines joined in the list, when a file or Undo came between, and each film has its own
  const six = ['one line', 'two lines', 'three lines', 'four lines', 'five lines', 'six lines'], pad = page.locator('.sheet textarea.tallta'), there = (n) => page.locator('.sheet').getByRole('button', { name: n, exact: true }), pen = there('Edit'), back = there('Back'), came = {};
  const typeIn = async (l) => { if (await page.locator('.cues').count()) await u.press('Clear'); await pad.fill(l.join('\n')); }, now = async () => (await pad.inputValue()).split('\n').map((l) => l.split(' ')[0]).join(' '), all = six.map((l) => l.split(' ')[0]).join(' ');
  const two = async () => { await typeIn(six); await u.seek(0); await u.press('Tap in time'); await page.waitForSelector('.tapbig'); for (let k = 0; k < 2; k++) { await u.wait(400); await page.locator('.tapbig').dispatchEvent('pointerdown'); } await u.wait(400); await u.press('Done', page.locator('.tap')); await page.waitForSelector('.cues'); };
  await two(); await pen.click(); came.pencil = await now(); await back.click(); await u.press('Clear'); came.part = await now();
  await two(); await u.press('Undo'); await page.waitForSelector('.tallta'); came.undo = await now();
  await u.press('Spread evenly'); await page.waitForSelector('.cues'); await page.locator('.cues textarea').nth(1).click(); await u.press('Join with next'); await page.locator('.cues textarea').first().fill('ONE line'); await u.press('Clear'); came.mended = await now();
  await u.press('Spread evenly'); await page.waitForSelector('.cues'); writeFileSync(c.at('other.srt'), '1\n00:00:00,500 --> 00:00:01,500\nfrom the file\n'); await u.files(['other.srt'], () => u.press('Open caption file')); await u.until((S) => S.project.value.layers.filter((l) => l.cap).length === 1); await u.press('Clear'); came.file = await now();
  check(came.pencil === all && came.part === all && came.undo === all && came.mended === 'ONE two four five six' && came.file === came.mended, 'lines that were typed come back when the captions made of them go, also those that were not tapped', JSON.stringify(came));
  // the pencil shows the captions as they are now: what was deleted stays away and what was mended stays mended, also when Undo brought them back from under a file that was opened by mistake
  const other = async () => { await u.files(['other.srt'], () => u.press('Open caption file')); await u.until((S) => S.project.value.layers.filter((l) => l.cap).length === 1); }, is = {}, five = 'two lines\nthree more lines\nfour lines\nfive lines';
  await typeIn(six); await u.press('Spread evenly'); await page.waitForSelector('.cues'); await page.locator('.cues textarea').nth(2).fill('three more lines'); for (const k of [5, 0]) { await page.locator('.cues textarea').nth(k).click(); await u.press('Delete'); }
  await pen.click(); is.pencil = await pad.inputValue(); await back.click(); await other(); await pen.click(); is.file = await pad.inputValue(); await u.press('Undo'); await u.wait(150); is.undo = await pad.inputValue(); await back.click(); await u.press('Clear'); is.clear = await pad.inputValue();
  check(is.pencil === five && is.file === 'from the file' && is.undo === five && is.clear === five, 'the pencil shows the lines without those that were deleted, and with what was mended', JSON.stringify(is));
  // lines that were not used yet, and a file is opened: what somebody mends in its words does not write over the lines, which nobody sees then
  await pad.fill(six.join('\n')); await other(); await pen.click(); await pad.focus(); await page.keyboard.press('Control+End'); await page.keyboard.type('!'); await u.done(); await u.tool('Captions'); const both = [await pad.inputValue()]; await back.click(); await u.press('Clear'); both.push(await pad.inputValue());
  check(both[0] === 'from the file!' && both[1] === ['from the file!', ...six].join('\n'), 'and lines that wait are there again when the captions of a file go', JSON.stringify(both));
  // a letter that is typed and taken away again beside the captions, and then a word mended in the list: the field has the mended word, also after the panel was closed
  await pad.fill('first lyne\nsecond lyne'); await u.press('Spread evenly'); await page.waitForSelector('.cues'); await pen.click(); await pad.focus(); await page.keyboard.press('Control+End'); await page.keyboard.type('x'); await page.keyboard.press('Backspace'); await back.click();
  await page.locator('.cues textarea').nth(1).fill('second line'); await pen.click(); const right = [await pad.inputValue()]; await page.keyboard.press('Control+End'); await pad.fill(`${right[0]}\nthird line`); await back.click(); await page.locator('.cues textarea').first().fill('first line'); await u.done(); await u.tool('Captions'); right.push(await pad.inputValue());
  check(right[0] === 'first lyne\nsecond line' && right[1] === 'first line\nsecond line\nthird line', 'and the field has the words as they were mended in the list, with what was written since', JSON.stringify(right));
  // more lines than anybody could read in that film go on after it. A few that take their place are over the film again, and not over what the many had taken
  const spread = async (n) => { await pad.fill(Array.from({ length: n }, (_, k) => `line ${k + 1}`).join('\n')); await u.press('Spread evenly'); await page.waitForSelector('.cues'); const l = (await lines()).at(-1); return l.start + l.dur; }, many = await spread(40); await pen.click(); const few = await spread(3); await pen.click(); const some = await spread(6); await pen.click();
  check(near(many, 48, 0.1) && near(few, p.main[0].dur, 0.1) && near(some, p.main[0].dur, 0.1), 'lines are spread over the film as it is without them', `${many.toFixed(2)}, ${few.toFixed(2)}, ${some.toFixed(2)} of ${p.main[0].dur.toFixed(2)}`);
  await back.click(); await u.press('Clear'); await pad.fill('ഒന്നാം വരി\nരണ്ടാം വരി\nമൂന്നാം വരി'); await u.press('Spread evenly'); await page.waitForSelector('.cues');
  const srt = await u.saved(() => u.press('Save SRT'), 'out.srt'), txt = readFileSync(srt.file, 'utf8');
  check((txt.match(/-->/g) ?? []).length === 3 && txt.includes('രണ്ടാം വരി'), 'are saved as SRT', srt.name);
  writeFileSync(c.at('in.srt'), '1\n00:00:00,500 --> 00:00:01,500\nഹലോ\n\n2\n00:00:02,000 --> 00:00:03,000\nവീണ്ടും\nകാണാം\n');
  await u.files(['in.srt'], () => u.press('Open caption file')); await u.wait(500);
  const read = (await u.project()).layers.filter((l) => l.cap);
  check(read.length === 2 && read.some((l) => l.text === 'വീണ്ടും\nകാണാം'), 'and read from a file', `${read.length}`);
  const wrong = []; for (const f of ['photo.jpg', 'count.mp4', 'phone.mov', 'song.mp3']) { await u.S((S) => { S.toast.value = null; }); await u.files([f], () => u.press('Open caption file')); wrong.push(await u.until((S) => S.toast.value?.text)); }
  check(wrong.every((x) => x === 'This file type cannot be opened') && JSON.stringify((await u.project()).layers.filter((l) => l.cap)) === JSON.stringify(read), 'a photo, a film or a song that was chosen by mistake is not read as text', wrong.join(' | '));
  // a file from an old program: one byte for every letter, typed for the FML fonts, and its last line stays longer than the film
  const film = (await u.project()).main[0].dur, at = (t) => `00:00:0${Math.floor(t)},${String(Math.round((t % 1) * 1000)).padStart(3, '0')}`, caps = async () => (await u.project()).layers.filter((l) => l.cap).sort((a, b) => a.start - b.start);
  writeFileSync(c.at('old.srt'), `1\n${at(0.5)} --> ${at(1.5)}\n<i>Fsâ tIcfw F{X kpµcw</i>\n\n2\n${at(film - 1)} --> ${at(film + 2)}\n{]nbs¸«htc, kzmKXw\n`, 'latin1');
  await u.files(['old.srt'], () => u.press('Open caption file')); await u.until((S) => /FML/.test(S.toast.value?.text ?? '')); const old = await caps(); await u.shot('fmlfile');
  check(old.map((l) => l.text).join(' | ') === 'എന്റെ കേരളം എത്ര സുന്ദരം | പ്രിയപ്പെട്ടവരേ, സ്വാഗതം' && Math.abs(old[1].start + old[1].dur - film) < 0.01, 'also one with FML code in it, and its last line ends with the film', `${old.map((l) => l.text).join(' | ')}, ${(old[1].start + old[1].dur).toFixed(2)} of ${film.toFixed(2)}`);
  await u.press('Keep as typed'); await u.wait(300); const kept0 = (await caps()).map((l) => l.text).join(' | '); await u.press('Undo');
  check(kept0 === 'Fsâ tIcfw F{X kpµcw | {]nbs¸«htc, kzmKXw' && (await caps())[0].text === 'എന്റെ കേരളം എത്ര സുന്ദരം', 'which stays as it was typed if somebody wants it so', kept0);
  // clean sound: one tap does it for voices, another one for everything else, and the third puts it back
  await u.none(); await u.clip(0); await u.tool('Clean sound');
  const dirt = async () => { await u.wait(150); const m = (await u.project()).main[0]; return `${m.clean ?? '-'} ${m.denoise ?? '-'}`; }, did = [];
  await u.tab('For voices'); did.push(await dirt()); await u.until((S) => S.thePlayer().playing.value); await u.shot('clean'); await u.tab('For other sounds'); did.push(await dirt()); await u.press('Undo'); did.push(await dirt()); await u.press('Undo'); did.push(await dirt());
  check(did.join(', ') === 'voice 90, - 90, voice 90, - -', 'sound is cleaned with one tap', did.join(', '));
  // the clip beeps for 0.1 s every second: everything between is silence
  await u.none(); await u.clip(0); await u.tool('Remove silences'); await u.until(() => !document.querySelector('.sheet .btn.pri').disabled); await u.wait(300); await u.shot('silence');
  await page.locator('.sheet .btn.pri').click(); await u.wait(500);
  p = await u.project();
  const kept = p.main.reduce((n, m) => n + m.dur, 0);
  check(p.main.length >= 5 && kept < 2.6, 'silences are cut out', `${p.main.length} parts, ${kept.toFixed(2)}s`);
  // the same recording as separate sound finds its place
  await u.start(['count.mp4']); await u.seek(1.3); await u.tool('Sound'); await u.tab('My files'); await u.files(['count.mp4'], () => u.press('From video')); await u.until((S) => S.project.value.audio.length === 1); await u.wait(300);
  await u.tool('Match sound'); await u.until((S) => !S.busy.value, undefined, 30000); await u.wait(500);
  p = await u.project();
  check(near(p.audio[0].start - p.audio[0].in, 0, 0.03), 'separate sound is matched with the video', `${(p.audio[0].start - p.audio[0].in).toFixed(3)}s off`);
  // sound that was split off a combined clip is a mix that is made anew each time the app starts
  await u.none(); await u.S(async (S) => { const { combine } = await import('/src/engine/ops.ts'), r = combine(S.project.value, [S.project.value.main[0].id]); S.edit(r.p); S.sel.value = r.id; }); await u.tool('Take sound'); await u.until((S) => S.project.value.audio.some((a) => a.sub)); await u.wait(1300);
  await page.reload(); await page.waitForSelector('.draft'); await page.locator('.draft .dr-o').first().click(); await page.waitForSelector('.ed .it.m'); await u.wait(600);
  const loud = await u.S(async (S) => { const { ensurePcm } = await import('/src/engine/audio/pcm.ts'), x = await ensurePcm(S.project.value.audio.find((a) => a.sub).asset).catch(() => null); return x ? x.ch[0].reduce((m, v) => Math.max(m, Math.abs(v)), 0) : 0; });
  check(loud > 5000, 'the sound of a combined clip is still there after a restart', `${loud}`);
  return u;
};

/* ---- a film that was only just made: the phone's gallery is still filing it away, which gives it a new date, and then the web view refuses to read what was chosen */
FLOWS.fresh = async () => {
  rmSync(c.at('phone-data'), { recursive: true, force: true });
  const u = await phone('fresh', 'Pixel 7', 'en', c.at('phone-data')), { page, check } = u, film = c.at('fresh.mp4'), same = readFileSync(c.at('count.mp4'));
  let turn = 0;
  copyFileSync(c.at('count.mp4'), film);
  await page.exposeFunction('refile', () => utimesSync(film, new Date(), new Date(Date.now() + ++turn * 5000)));
  await page.route(/\/_capacitor_content_\//, (r) => r.fulfill({ body: same }));
  await page.addInitScript(() => {
    const none = async () => ({});
    window.Capacitor = {
      isNativePlatform: () => true, getPlatform: () => 'android', convertFileSrc: (x) => location.origin + x.replace('content:/', '/_capacitor_content_'),
      Plugins: { Kathrika: { tick: none, awake: none, leave: none, given: async () => ({ files: [] }), chosen: async () => ({ files: [{ url: 'content://media/fresh', name: '17.mp4', type: 'video/mp4' }] }), addListener: () => {} } },
    };
  });
  for (const when of ['it is looked at', 'it is stored', 'it is edited']) {
    await u.home();
    await page.evaluate(async (when) => {
      let n = 0;
      if (when === 'it is looked at') { const read = Blob.prototype.arrayBuffer; Blob.prototype.arrayBuffer = async function () { const b = await read.call(this); if (this.size === 1 && !n++) await window.refile(); return b; }; }
      if (when === 'it is stored') { const { db } = await import('/src/lib/db.ts'), put = db.put; db.put = async (at, k, v) => { if (at === 'blobs' && !n++) await window.refile(); return put(at, k, v); }; }
    }, when);
    const [box] = await Promise.all([page.waitForEvent('filechooser'), page.click('.hero')]);
    await box.setFiles(film); await page.waitForSelector('.ed .it.m'); await u.wait(1500);
    if (when === 'it is edited') await page.evaluate(() => window.refile());
    await u.seek(4.2); await u.wait(900); await u.shot(when.replaceAll(' ', '-'));
    const { asset } = (await u.project()).main[0], got = await page.evaluate(async (id) => { const { db } = await import('/src/lib/db.ts'), { assetOf, blobOf } = await import('/src/engine/media/assets.ts'), size = async (b) => (await b.arrayBuffer().catch(() => null))?.byteLength; return { kept: await size(await db.get('blobs', id)), used: await size(await blobOf(id)), temp: !!assetOf(id).temp }; }, asset);
    const lit = await u.S((S) => { const pl = S.thePlayer(); return Math.max(...pl.comp.pixels(S.project.value, pl.time.value, pl.frames.provider, {}, 64).px.filter((_, i) => i % 4 < 3)); });
    check(turn > 0 && got.kept === same.length && got.used === same.length && !got.temp && lit > 60, `a film stays readable when its date changes while ${when}`, JSON.stringify({ ...got, lit }));
  }
  return { ...u, errors: u.errors.filter((e) => !/ERR_UPLOAD_FILE_CHANGED/.test(e)) }; // the browser's own note about the file that it refused
};

/* ---- "Share" in the phone's gallery: the finished apps get addresses of files from the phone's side, which is played here */
FLOWS.given = async () => {
  const all = [];
  let u;
  for (const os of ['android', 'ios']) {
    await u?.ctx.close();
    u = await phone('given', os === 'ios' ? 'iPhone 14' : 'Pixel 7');
    const { page, check } = u, free = Buffer.alloc(9 << 20), files = { 'my clip.mp4': Buffer.concat([readFileSync(c.at('count.mp4')), free]), 'photo.jpg': readFileSync(c.at('photo.jpg')), 'song.mp3': readFileSync(c.at('song.mp3')) };
    free.writeUInt32BE(free.length); free.write('free', 4, 'latin1'); free.copy(files['my clip.mp4'], files['my clip.mp4'].length - free.length); // more than an iPhone reads at once
    const asked = [];
    await page.route(/\/_capacitor_(file|content)_\//, (r) => {
      const name = decodeURIComponent(new URL(r.request().url()).pathname.split('/').pop()), body = files[name], range = r.request().headers().range?.match(/(\d+)-(\d+)/);
      asked.push(range ? range[0] : 'all');
      if (!body) return r.fulfill({ status: 404 });
      return range ? r.fulfill({ status: 206, body: body.subarray(+range[1], +range[2] + 1), headers: { 'content-range': `bytes ${range[0]}/${body.length}` } }) : r.fulfill({ body });
    });
    await page.addInitScript((os) => {
      const at = (n) => (os === 'ios' ? 'file:///private/var/Documents/Inbox/' : 'content://media/external/') + encodeURIComponent(n), waiting = [], heard = [], none = async () => ({});
      window.give = (...l) => { waiting.push(...l.map(([name, type]) => ({ url: at(name), name, type }))); heard.forEach((f) => f()); };
      window.Capacitor = {
        isNativePlatform: () => true, getPlatform: () => os, convertFileSrc: (x) => location.origin + x.replace('content:/', '/_capacitor_content_').replace('file://', '/_capacitor_file_'),
        Plugins: { Kathrika: { tick: none, awake: none, leave: none, given: async () => ({ files: waiting.splice(0) }), ...(os === 'android' && { chosen: async () => ({ files: [{ url: at('my clip.mp4'), name: '17.mp4', type: 'video/mp4' }] }) }), addListener: (e, f) => { if (e === 'given') heard.push(f); } } },
      };
      const slice = Blob.prototype.slice;
      Blob.prototype.slice = function (...a) { return this.name === '17.mp4' && this.size < 99 ? { arrayBuffer: () => Promise.reject(new DOMException('no', 'NotReadableError')) } : slice.apply(this, a); };
      if (!sessionStorage.once) { sessionStorage.once = 1; window.give(['my clip.mp4', 'video/mp4'], ['photo.jpg', 'image/jpeg']); }
    }, os);
    await page.goto(s.url + '/'); await page.waitForSelector('.ed .it.m', { timeout: 30000 }); await u.wait(500); await u.shot(os);
    let p = await u.project();
    const size = await page.evaluate(async (id) => (await (await import('/src/engine/media/assets.ts')).blobOf(id)).size, p.main[0].asset);
    check(p.main.length === 2 && near(p.main[0].dur, 6, 0.1) && size === files['my clip.mp4'].length, `${os}: what the gallery shares opens as a new video`, `${size} bytes, read as ${asked.join(' ')}`);
    await page.evaluate(() => window.give(['song.mp3', 'audio/mpeg'], ['gone.mp4', 'video/mp4'])); await u.until((S, id) => S.project.value && S.project.value.id !== id, p.id); await u.wait(500); await u.shot(os + '-song');
    p = await u.project();
    check(p.audio.length === 1 && await u.S((S) => S.panel.value?.id) === 'captions', `${os}: a song shared while another video is open becomes a lyric video`);
    check(await page.locator('.toast').textContent().then((x) => /gone\.mp4/.test(x), () => false), `${os}: a file that cannot be read is named`);
    await u.none(); await u.back(); check(await page.locator('.draft').count() === 2, `${os}: both are in the drafts`);
    // a template and a project that somebody sent
    const film = { v: 1, id: 'sent', name: 'Boat trip', created: 1, updated: 1, w: 1080, h: 1920, fps: 30, main: [{ kind: 'media', id: 'm0', asset: 'scene:backwater', start: 0, dur: 2, lane: 0, in: 0, speed: 1, keepPitch: true, vol: 1, fit: 'fill', tf: { x: 0, y: 0, scale: 1, rot: 0, opacity: 1 }, slot: 0 }], layers: [], audio: [] };
    const pack = (x) => Buffer.from(zipSync({ 'kathrika.json': Buffer.from(JSON.stringify({ app: 'kathrika', v: 1, projects: [], thumbs: {}, assets: [], fonts: [], templates: [], ...x })) })), own = () => page.evaluate(async () => (await import('/src/ui/projects.ts')).ownTemplates.value.map((x) => x.name).join());
    files['Boat trip by Anu.zip'] = pack({ shared: true, templates: [{ id: 't-sent', name: 'Boat trip', by: 'Anu', p: film }] }); files['everything.zip'] = pack({ projects: [film] });
    await page.evaluate(() => window.give(['Boat trip by Anu.zip', 'application/zip'])); await page.waitForSelector('.tview'); await u.wait(500); await u.shot(os + '-template');
    const top = (await page.locator('.tview .top').innerText()).replace(/\s+/g, ' ').trim();
    check(top === 'Boat trip Made by Anu' && await own() === 'Boat trip', `${os}: a template that somebody sent opens, with the name of its maker`, `${top} | ${await own()}`);
    await page.locator('.tview .top .ib').first().click(); await page.evaluate(() => window.give(['everything.zip', 'application/octet-stream'])); await page.waitForSelector('.box'); await u.shot(os + '-ask');
    const was = await u.S((S) => S.drafts.value.length); await u.press('Open', page.locator('.box'));
    check(was === 2 && await u.count('.draft', 3), `${os}: projects from another app only come in after a yes`);
    if (os === 'android') {
      await u.files([{ name: '17.mp4', mimeType: 'video/mp4', buffer: Buffer.from('cannot be read') }], () => page.click('.hero')); await page.waitForSelector('.ed .it.m'); p = await u.project();
      const got = await page.evaluate(async (id) => (await (await import('/src/engine/media/assets.ts')).blobOf(id)).size, p.main[0].asset);
      check(got === files['my clip.mp4'].length && near(p.main[0].dur, 6, 0.1), `${os}: a chosen file that the web view cannot read is read by the app`, `${got} bytes`);
      // the film cannot be made, and a song waits for its page: nobody hears of that anywhere else, so it is read first
      await page.evaluate(() => { VideoEncoder.prototype.encode = () => { throw new DOMException('Out of memory', 'OperationError'); }; }); await page.locator('.top .btn.pri').click(); await page.waitForSelector('.xp-t');
      await page.locator('.xp-f .btn.pri').click(); await page.evaluate(() => window.give(['song.mp3', 'audio/mpeg'])); await page.waitForSelector('.xp-e', { timeout: 60000 }); await u.wait(1300); await u.shot(os + '-failed');
      const same = async (what) => await page.locator(what).count() === 1 && (await u.project()).id === p.id, stays = await same('.xp-e'), says = await page.locator('.toast').textContent().catch(() => '');
      await page.locator('.xp .seg button', { hasText: 'GIF' }).click(); await u.wait(1300); const other = await same('.xp-t'); await page.locator('.xp header .ib').click();
      const opens = await u.until((S, id) => S.project.value && S.project.value.id !== id && S.project.value.audio.length === 1, p.id).then(() => true, () => false);
      check(stays && other && opens && says === 'What you shared opens when you save this or close it', `${os}: what is shared meanwhile leaves the word that the film could not be made until its page is closed`, JSON.stringify({ stays, other, opens, says }));
    }
    all.push(...u.errors.filter((e) => !/404|Out of memory/.test(e)));
  }
  return { errors: all, name: 'given', ctx: u.ctx };
};

/* ---- a phone without any room left, the way Chromium behaves on one: a file is refused, and anything small breaks the storage until it is opened anew */
FLOWS.full = async () => {
  const u = await phone('full'), { page, check } = u, sign = '.top .unk', card = '.unk-c', toast = async () => (await page.locator('.toast').textContent({ timeout: 1500 }).catch(() => '')).replace(/\s+/g, ' ').trim();
  await page.addInitScript(() => {
    const p = IDBObjectStore.prototype, { put, delete: del, get } = p, { transaction } = IDBDatabase.prototype, open = indexedDB.open.bind(indexedDB), broken = new WeakSet(), dead = new WeakSet(), { slice } = Blob.prototype;
    const all = new Set(); let read = [];
    Object.assign(window, { full: false, tried: [], opened: 0, breakNow: false, tooBig: false });
    // files that were read from it before cannot be read any more once it has broken, and a film that does not fit cannot be read back
    p.get = function (k) { const r = get.call(this, k); r.addEventListener('success', () => { if (r.result instanceof Blob) read.push(r.result); }); return r; };
    Blob.prototype.slice = function (...a) { const b = slice.apply(this, a); if (dead.has(this) || (window.tooBig && this.type.startsWith('video/') && a[0] === this.size - 1)) b.arrayBuffer = () => Promise.reject(new DOMException('The requested file could not be read', 'NotReadableError')); return b; };
    window.die = () => { for (const b of read) dead.add(b); read = []; };
    window.quit = () => { window.die(); for (const d of all) if (d.onclose) { all.delete(d); broken.add(d); d.dispatchEvent(new Event('close')); } }; // the app's own, not the test's
    IDBDatabase.prototype.transaction = function (...a) { if (window.breakNow) { window.breakNow = false; broken.add(this); } if (broken.has(this)) throw new DOMException('The database connection is closing.', 'InvalidStateError'); return transaction.apply(this, a); };
    p.put = function (v, k) {
      const r = put.call(this, v, k), t = this.transaction;
      if (!window.full) return r;
      window.tried.push(`${this.name}/${k}`);
      if (!(v instanceof Blob)) { broken.add(t.db); window.die(); }
      Object.defineProperty(t, 'error', { value: v instanceof Blob ? new DOMException('Failed to write blobs (IOError)', 'DataError') : new DOMException('Connection is closing because of: IO error: FILE_ERROR_NO_SPACE', 'UnknownError') });
      t.abort();
      return r;
    };
    p.delete = function (k) { if (window.full === 'until a file goes' && this.name === 'blobs') window.full = false; return del.call(this, k); };
    IDBFactory.prototype.open = function (...a) {
      window.opened++;
      if (!localStorage.getItem('shut') && window.full !== 'to the brim') { const r = open(...a); r.addEventListener('success', () => all.add(r.result)); return r; }
      const r = {}; setTimeout(() => { r.error = new DOMException('Internal error opening backing store for indexedDB.open.', 'UnknownError'); r.onerror?.(); }, 5); return r;
    };
  });
  const rename = async (name) => { await u.S((S, name) => { S.edit((p) => ({ ...p, name })); }, name); await u.wait(1300); }, there = () => page.evaluate(async () => (await new Promise((ok) => { const r = indexedDB.open('kathrika', 1); r.onsuccess = () => { const q = r.result.transaction('projects').objectStore('projects').getAll(); q.onsuccess = () => { ok(q.result); r.result.close(); }; }; })).map((p) => p.name).sort().join());
  await u.start(['count.mp4']); await rename('Before'); for (let i = 0; i < 40 && await there() !== 'Before'; i++) await u.wait(250); // a busy machine takes its time
  check(await there() === 'Before' && !(await page.locator(sign).count()), 'with room everything is as always', `${await there()} ${await page.locator(sign).count()}`);
  // a change that cannot be stored
  await page.evaluate(() => { window.full = true; }); await rename('While it was full'); await u.shot('sign');
  check(await u.count(sign, 1) && /no room left on this phone.*What now\?$/.test(await toast()), 'it says at once that a change is not saved', await toast());
  check(await there() === 'Before', 'and it is not, as on a real phone', await there());
  await page.locator(sign).click(); await page.waitForSelector('.box'); await u.shot('what-now');
  check(/^Not saved yet.*Free some space on the phone.*Try again$/.test((await page.locator('.box').innerText()).replace(/\s+/g, ' ').replace('Cancel ', '')), 'what can be done about it', (await page.locator('.box').innerText()).replace(/\s+/g, ' '));
  await page.locator('.box .btn.pri').click(); await u.wait(500); check(await toast() === 'There is still no room' && await page.locator(sign).count() === 1, 'whoever tries again too early is told', await toast());
  await u.back(); await u.shot('card');
  check(await page.locator(card).count() === 1 && /While it was full/.test(await page.locator('.draft').first().innerText()), 'the first page has the sign as well, and the newest version', (await page.locator('.draft').first().innerText()).replace(/\s+/g, ' '));
  await page.locator('.draft .dr-o').click(); await page.waitForSelector('.ed .it.m'); check((await u.project()).name === 'While it was full', 'opening it again gives the newest version');
  await page.evaluate(() => { window.full = false; }); check(await u.count(sign, 0) && await toast() === 'Everything is saved now' && await there() === 'While it was full', 'as soon as there is room it is saved by itself', `${await toast()} | ${await there()}`);
  // the browser has closed it, and says nothing about it but this. The clip was read from it
  await page.evaluate(() => { window.full = 'to the brim'; window.quit(); }); check(await u.count(sign, 1), 'a storage that was closed quietly is noticed as well'); const readable = () => u.S(async (S) => (await import('/src/engine/media/assets.ts')).blobOf(S.project.value.main[0].asset).then((b) => b.slice(0, 1).arrayBuffer()).then((b) => b.byteLength, (e) => e.name)), dark = await readable();
  await page.evaluate(() => { window.full = false; }); await u.count(sign, 0); await u.wait(500); check(dark === 'NotReadableError' && await readable() === 1, 'files that were read before it broke are fetched once more', `${dark}, then ${await readable()}`);
  // it breaks again and again, also while files are being fetched once more
  const storm = await page.evaluate(async () => {
    const { assets, blobOf } = await import('/src/engine/media/assets.ts'), wait = (ms) => new Promise((ok) => setTimeout(ok, ms)); let bad = 0;
    for (let k = 0; k < 20; k++) {
      for (let i = 0; i < 6; i++) { window.quit(); await wait(Math.random() * 8); }
      await wait(100);
      for (const id of assets.value.keys()) if (!(await (await blobOf(id)).slice(0, 1).arrayBuffer().then(() => true, () => false))) bad++;
    }
    return bad;
  });
  check(storm === 0, 'also when it breaks again and again', `${storm} files that cannot be read`);
  // an export without room for the film
  await page.evaluate(() => { window.tooBig = true; }); await page.locator('.top .btn.pri').click(); await page.waitForSelector('.xp-t'); await page.locator('.xp .btn.pri.big').click(); await page.waitForSelector('.xp-e', { timeout: FILM }); await u.shot('film');
  check(/^There is not enough free space on this phone Your project is safe\. Free some space/.test((await page.locator('.xp-e').innerText()).replace(/\s+/g, ' ')), 'a film that does not fit is not called ready', (await page.locator('.xp-e').innerText()).replace(/\s+/g, ' '));
  await page.evaluate(() => { window.tooBig = false; }); await page.locator('.xp-t .btn.big').first().click(); await page.waitForSelector('.xp-a', { timeout: FILM }); check(!(await page.locator('.xp .bad').count()), 'with room it is'); await u.shut();
  // where the free room is known, the last of it is left alone, and there is some that was put aside
  const aside = await page.evaluate(async () => {
    const { db, roomRules, waiting } = await import('/src/lib/db.ts'), stored = () => new Promise((ok) => { const r = indexedDB.open('kathrika', 1); r.onsuccess = () => { const q = r.result.transaction('kv').objectStore('kv').getAllKeys(); q.onsuccess = () => { ok(q.result.filter((x) => x.length === 3).join()); r.result.close(); }; }; });
    let left = 3e6, kept = 16e6;
    roomRules({ left: async () => left, reserve: async () => { const had = kept > 0; left += kept; kept = 0; return had; } });
    await db.put('kv', 'one', 1); await new Promise((ok) => setTimeout(ok, 100)); const a = [waiting.value, await stored(), document.querySelector('.toast')?.textContent]; left = 3e6;
    await db.put('kv', 'two', 2); a.push(waiting.value, await stored()); left = 5e9; for (const k of ['one', 'two']) await db.del('kv', k); return a.join(' | ');
  });
  check(aside === ' | one | This phone is almost full. Free some space soon, so that your work stays safe. | work | one', 'the last changes go into room that was put aside, and one is told', aside);
  await page.evaluate(async () => { (await import('/src/lib/db.ts')).roomRules({ left: async () => 30e6, reserve: async () => false }); }); await page.locator('.top .btn.pri').click(); await page.waitForSelector('.xp-t'); await u.wait(300); await u.shot('film-short');
  check(/needs about \d+ MB of free space until it is saved\. This phone has only 30 MB left/.test(await page.locator('.xp .bad').innerText({ timeout: 3000 }).catch(() => '')), 'an export says beforehand when the room will not do', await page.locator('.xp-b .hint').first().innerText({ timeout: 500 }).catch(() => 'nothing said')); await u.shut();
  await page.evaluate(async () => { (await import('/src/lib/db.ts')).roomRules({ left: async () => undefined }); });
  // a clip that has no room
  await page.evaluate(() => { window.full = true; }); await u.none();
  await page.locator('.plus').first().click(); await u.wait(400); await u.files(['phone.mov'], () => page.locator('.sheet .from .btn').first().click());
  await u.until((S) => S.project.value.main.length === 2, undefined, 20000).catch(() => {}); await u.done(); await u.wait(1300); await page.locator(sign).click(); await page.waitForSelector('.box');
  check((await u.project()).main.length === 2 && /do not delete the videos and photos/.test(await page.locator('.box').innerText()), 'a clip that has no room can be used, and one is told to keep the original', (await page.locator('.box').innerText()).replace(/\s+/g, ' '));
  await u.seek(7); const plays = await u.S(async (S) => { const pl = S.thePlayer(); pl.pause(); await pl.play(6.5); await new Promise((r) => setTimeout(r, 700)); pl.pause(); return pl.time.value ?? S.now(); }); check(plays > 6.6, 'and played', String(plays));
  await page.evaluate(() => { window.full = false; }); await page.locator('.box .btn.pri').click(); check(await u.count(sign, 0), 'it is stored when there is room');
  await page.reload(); await page.waitForSelector('.draft'); await page.locator('.draft .dr-o').first().click(); await page.waitForSelector('.ed .it.m');
  const size = await u.S(async (S) => (await (await import('/src/engine/media/assets.ts')).blobOf(S.project.value.main[1].asset)).size); check((await u.project()).main.length === 2 && size > 1000, 'and still there after the app was closed', `${size} bytes`);
  // things the app can make anew go first, without a word
  await page.evaluate(async () => { const { db } = await import('/src/lib/db.ts'); await db.put('blobs', 'light:old', new Blob(['small copy'])); document.querySelector('.toast')?.remove(); window.full = 'until a file goes'; });
  await rename('Without its small copies'); for (let i = 0; i < 20 && await there() !== 'Without its small copies'; i++) await u.wait(200); // a busy computer needs longer
  check(await there() === 'Without its small copies' && await page.locator(sign).count() === 0 && !/no room/.test(await toast()) && !(await page.evaluate(async () => (await (await import('/src/lib/db.ts')).db.keys('blobs')).includes('light:old'))), 'the app first throws away what it can make anew', `${await there()} | ${await toast()}`);
  // files that nobody uses any more. One that has only just come may be on its way into a project, so this one is made to be some minutes old
  await page.evaluate(async (b64) => { const { importFile, assets } = await import('/src/engine/media/assets.ts'), a = await importFile(new File([Uint8Array.from(atob(b64), (x) => x.charCodeAt(0))], 'left over.mp4', { type: 'video/mp4' })); assets.value = new Map(assets.value).set(a.id, { ...a, created: a.created - 300e3 }); window.full = 'until a file goes'; }, readFileSync(c.at('count.mp4')).toString('base64'));
  await rename('With room again'); await page.locator(sign).click(); await page.waitForSelector('.box'); await u.shot('unused');
  const offer = await page.locator('.box .btn').last().innerText(); await page.locator('.box .btn').last().click();
  check(/^Delete \(2(\.\d)? MB\)$/.test(offer) && await u.count(sign, 0) && await there() === 'With room again' && (await u.project()).main.length === 2, 'and it offers to clear files that no project uses', `${offer} | ${await there()}`);
  await u.back();
  // a backup that does not fit
  const back = await page.evaluate(async () => {
    const { backup } = await import('/src/ui/parcel.ts'), { openFile } = await import('/src/ui/share.tsx'), { deleteForever } = await import('/src/ui/projects.ts'), { assets } = await import('/src/engine/media/assets.ts'), { db, roomRules } = await import('/src/lib/db.ts'), allProjects = () => db.all('projects');
    const ids = (await allProjects()).map((p) => p.id), { file: zip } = await backup(ids, () => {}), says = () => document.querySelector('.toast')?.textContent, soon = () => new Promise((ok) => setTimeout(ok, 300)), now = async () => [(await allProjects()).length, assets.value.size, (await db.keys('blobs')).length].join(), all = [await now()];
    await deleteForever(ids); all.push(await now());
    window.full = true; await openFile(zip); await soon(); all.push(await now(), says()); window.full = false; // nobody knows how much is free
    roomRules({ giveUp: async () => false, left: async () => 51e6 }); await openFile(zip); await soon(); all.push(await now(), says());
    roomRules({ giveUp: async () => false, left: async () => 5e9 }); await openFile(zip); await soon(); all.push(await now(), says());
    return all.join(' | ');
  });
  check(back === '1,2,2 | 0,0,0 | 0,0,0 | There is not enough free space on this phone | 0,0,0 | There is not enough free space on this phone | 1,2,2 | Projects brought back: 1', 'a backup that does not fit stays out as a whole, and comes in when it does', back);
  // the browser closes the storage for reasons of its own
  await page.locator('.draft .dr-o').first().click(); await page.waitForSelector('.ed .it.m'); const was = await page.evaluate(() => { window.breakNow = true; return window.opened; }); await rename('Opened anew');
  check(await there() === 'Opened anew' && await page.evaluate(() => window.opened) > was && await page.locator(sign).count() === 0, 'a storage that the browser has closed is opened anew', await there());
  // it does not open at all
  await page.evaluate(() => localStorage.setItem('shut', '1')); await page.reload(); await page.waitForSelector('.empty h2'); await u.shot('shut');
  check(/cannot be opened right now/.test(await page.locator('.empty').innerText()) && await page.locator('.hero').count() === 0, 'when it does not open, nobody is shown an empty list', (await page.locator('.empty').innerText()).replace(/\s+/g, ' '));
  await page.evaluate(() => localStorage.removeItem('shut')); await page.locator('.empty .btn.pri').click(); await page.waitForSelector('.draft'); check(/Opened anew/.test(await page.locator('.draft').first().innerText()), 'and everything is there again as soon as it does');
  await page.evaluate(() => localStorage.setItem('shut', '1')); await page.reload(); await page.waitForSelector('.empty h2'); await page.locator('.empty .tx').click(); await page.waitForSelector('.hero'); check(await page.locator('.draft').count() === 0, 'one can go on without the drafts');
  await page.evaluate(() => localStorage.removeItem('shut')); await page.goto(s.url + '/'); await page.waitForSelector('.draft'); check(await there() === 'Opened anew', 'which leaves them as they are');
  u.errors.splice(0, u.errors.length, ...u.errors.filter((e) => !/no room|Internal error opening/.test(e)));
  return u;
};

/* ---- an export that is too much for the phone, and one that gets ready behind another app. The phone's messages and its gallery are played here */
FLOWS.behind = async () => {
  const u = await phone('behind'), { page, check } = u;
  await page.addInitScript(() => {
    const none = async () => ({}), told = (window.told = []), gallery = (window.gallery = []), way = (window.way = []);
    let file;
    window.Capacitor = {
      isNativePlatform: () => true, getPlatform: () => 'android', convertFileSrc: (x) => x,
      Plugins: { Kathrika: {
        tick: none, awake: none, leave: none, given: async () => ({ files: [] }), addListener: () => {}, messages: async () => { told.push('asked'); return {}; }, working: async (o) => { told.push(o); return {}; },
        room: async () => ({ free: window.free ?? 9e9, all: 64e9, copies: 2, kept: true, how: 'played' }),
        begin: async (o) => { file = []; way.push(o); return { path: o.name }; }, saveToGallery: async (o) => { gallery.push({ ...o, file: new Blob(file) }); return { uri: 'content://gallery/' + gallery.length }; },
        append: async ({ data }) => { await new Promise((r) => setTimeout(r, window.slow ?? 0)); if (window.noMore) throw Object.assign(new Error('no'), { code: 'NO_SPACE' }); way.push('piece'); file.push(Uint8Array.from(atob(data), (c) => c.charCodeAt(0))); return {}; },
        forget: async () => { way.push('forget'); return {}; }, share: async (o) => { way.push({ share: o }); if (o.uri === window.gone) throw Object.assign(new Error('no'), { code: 'GONE' }); return {}; },
      } },
    };
    // encoders that say yes to every size and then give up on large pictures, as those of some phones do
    const { configure, encode } = VideoEncoder.prototype;
    VideoEncoder.prototype.configure = function (c) { this.big = Math.min(c.width, c.height) > 720; return configure.call(this, c); };
    VideoEncoder.prototype.encode = function (...a) { if (this.big) throw new DOMException('Out of memory', 'OperationError'); return encode.apply(this, a); };
    let away = false;
    Object.defineProperty(document, 'hidden', { get: () => away });
    window.leave = (on) => { away = on; document.dispatchEvent(new Event('visibilitychange')); };
  });
  await u.start(['count.mp4']);
  const told = () => page.evaluate(() => window.told.splice(0)), foot = () => page.locator('.xp-f .btn').allTextContents();
  await page.evaluate(() => { window.free = 22e6; }); await page.locator('.top .btn.pri').click(); await page.waitForSelector('.xp .bad'); await page.evaluate(() => { window.free = undefined; });
  const says = await page.locator('.xp').innerText(), [big, room] = [/About ([\d.]+) MB/, /about (\d+) MB of/].map((x) => +x.exec(says)?.[1]);
  check(Math.abs(big * 2 + 20 - room) <= 2, 'a phone that takes the film straight into its gallery needs room for it twice', `${big} MB, ${room} MB`);
  await page.locator('.xp .seg button', { hasText: /^1080p$/ }).click(); await page.locator('.xp .seg button', { hasText: /^60$/ }).click(); await told();
  await page.locator('.xp-f .btn.pri').click(); await page.waitForSelector('.xp-e', { timeout: 60000 }); await u.shot('too-much');
  let said = await told(), words = await page.locator('.xp-e').textContent();
  check(/could not finish the video in 1080p\s60/.test(words) && /project is safe/.test(words) && /^Try again,Try in 1080p\s30$/.test(await foot()), 'a size that is too much for the phone is named, and an easier one offered', `${words} ${await foot()}`);
  check(said.filter((x) => x === 'asked').length === 1 && said.at(-1).on === false && said.at(-1).title === 'The export stopped', 'the phone is told that it stopped', JSON.stringify(said.at(-1)));
  await page.locator('.xp .seg button', { hasText: /^480p$/ }).click(); check((await foot()).join() === 'Export', 'whoever chooses a size by hand gets the usual button'); await page.locator('.xp .seg button', { hasText: /^1080p$/ }).click();
  await page.locator('.xp-f .btn.pri').click(); await page.waitForSelector('.xp-e:has-text("in 1080p"):not(:has-text("60"))', { timeout: 60000 }); await told();
  await page.locator('.xp-f .btn.pri', { hasText: 'Try in 720p' }).click(); await page.waitForSelector('.xp-r'); await u.shot('making');
  check(/open other apps meanwhile/.test(await page.locator('.xp-r .hint').textContent()), 'the screen says that other apps can be opened');
  const asked = () => page.locator('.veil .box').innerText({ timeout: 3000 }).then((x) => x.replace(/\s+/g, ' '), () => 'no question');
  await page.goBack(); let q = await asked(); await u.shot('stop'); check(q === 'Stop now? What has been made so far is lost. Go on Stop', 'the back button asks before it throws away a film that is being made', q);
  await page.goBack(); check(await u.count('.veil', 0) && await page.locator('.xp-r').count() === 1, 'pressed once more it only takes the question away'); await page.goBack(); await u.press('Go on'); check(await page.locator('.xp-r').count() === 1, 'and whoever wants it goes on');
  await page.evaluate(() => window.leave(true)); await page.waitForSelector('.xp-a', { timeout: 60000 }); await u.shot('ready');
  said = await told();
  const got = await page.evaluate(async () => window.gallery.map((x) => ({ name: x.name, mime: x.mime, size: x.file.size }))), steps = said.filter((x) => x.percent >= 0).map((x) => x.percent), film = c.at('behind.mp4');
  writeFileSync(film, Buffer.from(await page.evaluate(async () => { const r = new FileReader(); r.readAsDataURL(window.gallery[0].file); await new Promise((ok) => { r.onload = ok; }); return r.result.split(',')[1]; }), 'base64'));
  const v = JSON.parse(probe(film, '-show_streams')).streams.find((x) => x.codec_type === 'video');
  check(said[0].on && said[0].title === 'Making your video' && !!said[0].text && steps.length > 2 && steps.at(-1) > 60 && steps.every((x, i) => !i || x > steps[i - 1]), 'the messages of the phone show how far it is', JSON.stringify(said));
  check(got.length === 1 && Math.min(v.width, v.height) === 720 && +v.nb_frames === 180, 'a film that gets ready behind another app is in the gallery already', `${JSON.stringify(got)} ${v.width}x${v.height} ${v.nb_frames}`);
  check(said.at(-1).title === 'Your video is ready' && /saved in the gallery/.test(said.at(-1).text), 'and the phone says so', JSON.stringify(said.at(-1)));
  await page.evaluate(() => window.leave(false)); check((await foot()).at(-1) === 'Saved', 'back in the app it is marked as saved');
  await page.locator('.xp-v').click(); await page.waitForFunction(() => document.querySelector('.xp-v video').currentTime > 0.2); await page.evaluate(() => window.leave(true)); await u.wait(150);
  const goesOn = await page.evaluate(() => !document.querySelector('.xp-v video').paused); await page.evaluate(() => window.leave(false)); check(!goesOn && await page.locator('.xp-o').count() === 1, 'the finished film does not go on behind another app');
  // on its way there, and on to another app
  const way = () => page.evaluate(() => window.way.splice(0)), sum = got[0].size;
  let gone = await way();
  check(gone[0].save === true && gone[0].size === sum && gone[0].mime === 'video/mp4' && gone.slice(1).every((x) => x === 'piece') && gone.length > 2, 'it goes to the gallery piece by piece, and the phone knows beforehand how much comes', JSON.stringify(gone));
  await u.press('Share'); await u.wait(300); gone = await way();
  check(gone.length === 1 && gone[0].share.uri === 'content://gallery/1' && /\.mp4$/.test(gone[0].share.name), 'what is in the gallery is shared from there, without a second copy', JSON.stringify(gone));
  await page.evaluate(() => { window.gone = 'content://gallery/1'; window.slow = 500; }); await page.locator('.xp-a .btn', { hasText: 'Share' }).click();
  const count = await page.waitForFunction(() => /^\d+%$/.exec(document.querySelector('.xp-a .btn').textContent)?.[0], undefined, { polling: 50 }).then((x) => x.jsonValue(), () => ''), both = await page.locator('.xp-a .btn:disabled').count(); await u.shot('on-its-way');
  await page.waitForSelector('.xp-a .btn:has-text("Share"):enabled'); gone = await way();
  check(+/\d+/.exec(count)?.[0] > 10 && both === 2, 'on a long way the button counts along', `${count} ${both}`);
  check(gone[0].share?.uri && gone[1].save === false && gone.at(-1).share?.path === gone[1].name && gone.length > 4, 'when somebody has deleted it there, it is sent as a copy', JSON.stringify(gone));
  await page.evaluate(() => { window.slow = 0; window.noMore = true; }); await page.locator('.xp-a .btn.pri').click(); await u.wait(500); gone = await way();
  check(gone.at(-1) === 'forget' && /not enough free space/.test(await page.locator('.toast').textContent()), 'when the room runs out on the way, the phone throws the rest away', JSON.stringify(gone)); await page.evaluate(() => { window.noMore = false; });
  // the second tap of a double tap meets the button that has come up in the same place
  await page.locator('.xp-b .tx').click(); await page.locator('.xp-f .btn.pri').click(); await page.locator('.xp-r').waitFor(); await page.locator('.xp-f .btn').click(); await u.wait(300); const goes = await page.locator('.xp-r').count(); await u.wait(900);
  await u.press('Cancel'); await page.waitForSelector('.xp-t'); said = await told();
  check(goes === 1, 'a double tap on Export does not stop it again');
  check(said.at(-1).on === false && !said.at(-1).title && await page.locator('.xp-e').count() === 0, 'whoever stops it hears nothing more', JSON.stringify(said.at(-1)));
  // the gallery does not take it: for want of space, or of the right to
  for (const [code, text] of [['NO_SPACE', /not enough free space/], ['DENIED', /may not save files/]]) {
    await page.evaluate((code) => { window.Capacitor.Plugins.Kathrika.saveToGallery = async () => { throw Object.assign(new Error('no'), { code }); }; }, code);
    let late;
    if (!await page.locator('.xp-a').count()) { await page.locator('.xp-f .btn.pri').click(); await page.waitForSelector('.xp-r'); await page.goBack(); await page.waitForSelector('.veil'); await page.waitForSelector('.xp-a', { timeout: 60000 }); late = await page.locator('.veil').count(); }
    await page.locator('.xp-a .btn.pri').click();
    // until the way to the phone is over and the app has said its word: beside other tests on a slow machine a fixed moment is too short. Once this
    // check failed on GitHub with the right words on the screen, so it now says what the buttons read and what was asked of the phone
    await page.waitForFunction((want) => new RegExp(want).test(document.querySelector('.toast')?.textContent ?? '') && !document.querySelector('.xp-a .btn:disabled'), text.source, { timeout: 15000 }).catch(() => {});
    const says = await page.locator('.toast').textContent().catch(() => ''), buttons = await foot();
    if (code === 'NO_SPACE') check(late === 0, 'a question about stopping goes away when the film gets ready', `${late}`);
    check(text.test(says) && buttons.at(-1) !== 'Saved', `a file that cannot be saved says why (${code})`, `${says} | the buttons: ${buttons.join(', ')} | asked of the phone: ${JSON.stringify(await way()).slice(0, 300)}`);
  }
  // it is not saved, so it is not thrown away without a word
  await page.goBack(); q = await asked(); check(q === 'This is not saved yet. Leave without it? Cancel Leave', 'a finished film that is not saved is not thrown away without a word', q); await u.press('Cancel', page.locator('.veil')); check(await page.locator('.xp-a').count() === 1, 'and stays when the person thinks better of it');
  await page.locator('.xp-m .tx').click(); q = await asked(); await u.press('Cancel', page.locator('.veil')); check(q === 'This is not saved yet. Leave without it? Cancel Leave' && await page.locator('.xp-a').count() === 1, 'nor for other settings', q);
  await u.press('Share'); await u.wait(400); await page.goBack(); q = await asked(); await u.press('Cancel', page.locator('.veil')); check(/^This is not saved yet/.test(q), 'the sheet with the other apps says nothing about what was done in it, so the film does not count as sent', q);
  // on its way to the gallery while the next film is made already
  const hold = () => page.evaluate(() => { const kept = new Promise((ok) => { window.keep = ok; }); window.Capacitor.Plugins.Kathrika.saveToGallery = async () => { await kept; return { uri: 'content://gallery/9' }; }; });
  await hold(); await page.locator('.xp-a .btn.pri').click(); await page.locator('.xp-m .tx').click(); await u.press('Leave', page.locator('.veil')); await page.locator('.xp-f .btn.pri').click(); await page.waitForSelector('.xp-a', { timeout: 60000 });
  await page.evaluate(() => window.keep()); await page.waitForSelector('.xp-a .btn.pri:enabled'); await u.wait(300); const next = (await foot()).at(-1); await page.goBack(); q = await asked(); await u.press('Cancel', page.locator('.veil'));
  check(next !== 'Saved' && /^This is not saved yet/.test(q), 'a film counts as saved when it was saved itself, not when the one before it was', `${next} | ${q}`);
  await page.locator('.xp-a .btn.pri').click(); await page.waitForSelector('.xp-a .btn.pri:has-text("Saved")'); await page.goBack(); check(await u.count('.xp', 0) && await page.locator('.veil').count() === 0 && await page.locator('.ed').count() === 1, 'saved, the page closes at once');
  // stopped when every picture is written already and only the end of the file is missing
  await page.evaluate(() => { const { flush } = VideoEncoder.prototype; VideoEncoder.prototype.flush = async function () { await flush.call(this); if (+/\d+/.exec(document.querySelector('.xp-r')?.textContent ?? '')?.[0] > 90) { window.ending = true; await new Promise((r) => setTimeout(r, 1500)); } }; });
  await page.locator('.top .btn.pri').click(); await page.waitForSelector('.xp-t'); await page.locator('.xp-f .btn.pri').click(); await page.waitForFunction(() => window.ending, null, { timeout: 60000 }); await way();
  await page.goBack(); await u.press('Stop', page.locator('.veil')); await u.wait(2600); said = await told();
  check(await page.locator('.xp').count() === 0 && said.at(-1).on === false && !said.at(-1).title && !(await way()).length, 'stopped at the very end, nobody hears of a film that is not there', JSON.stringify(said.at(-1)));
  // somebody wants to leave while it is still on its way to the gallery
  await page.locator('.top .btn.pri').click(); await page.waitForSelector('.xp-t'); await page.locator('.xp-f .btn.pri').click(); await page.waitForSelector('.xp-a', { timeout: 60000 }); await hold(); await page.locator('.xp-a .btn.pri').click(); await page.goBack(); q = await asked(); await page.evaluate(() => window.keep());
  check(/^This is not saved yet/.test(q) && await u.count('.xp', 0) && await page.locator('.veil').count() === 0, 'the question about leaving goes away when the film has got there meanwhile, and the page closes', q);
  return { ...u, errors: u.errors.filter((e) => !/Out of memory|Error: no\b/.test(e)) };
};

/* ---- ads in the phone apps: where they may be, and where never. Google's side is played here: its pictures lie over the page, and the page cannot see them */
FLOWS.ads = async () => {
  const u = await phone('ads'), { page, check } = u;
  await page.addInitScript(() => {
    const none = async () => ({}), log = (window.log = []), google = (window.google = { ask: true, full: true, small: true, w: 0 }), say = (what, o) => { log.push({ what, ...o, at: performance.now() }); };
    const state = () => ({ has: true, small: google.small, ask: google.ask, may: !google.ask, choices: true });
    let hear = () => {};
    const draw = (id, style, words) => { document.getElementById(id)?.remove(); if (!style) return; const d = document.createElement('div'); d.id = id; d.textContent = words; d.style.cssText = `position:fixed;z-index:9999;pointer-events:none;background:#fff;color:#111;display:grid;place-items:center;font:600 15px sans-serif;${style}`; document.documentElement.append(d); };
    google.refuse = () => { google.w = 0; draw('small'); hear({ here: false, why: 'No fill.' }); };
    window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', convertFileSrc: (x) => x, Plugins: {
      Kathrika: { tick: none, awake: none, leave: none, given: async () => ({ files: [] }), addListener: () => {}, messages: none, working: none, ends: async () => ({ ends: [] }) },
      KathrikaAds: {
        addListener: (_, f) => { hear = f; }, begin: async () => { say('begin'); return {}; }, choices: async () => { say('choices'); return state(); },
        look: async () => { say('look'); return state(); },
        ask: async () => { say('ask', { home: !!document.querySelector('.home') && !document.querySelector('.veil,.xp,.ed') }); google.ask = false; return state(); },
        size: async ({ w }) => { say('size', { w }); return { h: w > 500 ? 50 : 64 }; },
        banner: async (o) => {
          say('banner', o);
          if (!google.small) return {}; // a build without the number of the small ad fetches none and says nothing, whatever it is asked
          if (!o.on || (o.seen && o.w !== google.w)) { google.w = 0; draw('small'); }
          if (o.on && o.seen && !google.w) { google.w = o.w; say('fetch'); setTimeout(() => { if (google.w) hear({ here: true }); }, 200); }
          if (o.on) draw('small', o.seen ? `left:${o.x}px;top:${o.y}px;width:${o.w}px;height:${o.h}px` : '', 'Test ad');
          return {};
        },
        fetchFull: async () => { say('fetchFull'); await new Promise((r) => setTimeout(r, 300)); return { ready: google.full }; }, dropFull: async () => { say('dropFull'); return {}; },
        showFull: () => new Promise((r) => { say('showFull'); draw('big', 'inset:0', 'Test ad over the whole screen'); google.close = () => { draw('big'); say('closed'); r({ shown: true }); }; }),
      },
    } };
  });
  const log = () => page.evaluate(() => window.log.splice(0)), what = (l) => l.map((x) => x.what).join(' '), last = () => page.evaluate(() => window.log.findLast((x) => x.what === 'banner')), seen = async (want, ms = 6000) => { for (const t0 = Date.now(); Date.now() - t0 < ms; await u.wait(80)) { const b = await last(); if (b && !!b.seen === want) return true; } return false; };
  const places = () => page.evaluate(() => { const r = (x) => { const b = document.querySelector(x)?.getBoundingClientRect(); return b && { top: b.top, bottom: b.bottom, left: b.left, w: b.width }; }; return { page: r('.page'), ad: r('#small'), h: innerHeight, w: innerWidth }; });
  // the first page
  await u.home(); await u.shot('start'); check(await page.locator('.adr').count() === 0, 'the app opens without an ad');
  check(await seen(true), 'then there is a small one on the first page'); await u.wait(400); await u.shot('home');
  let l = await log(), p = await places();
  check(what(l.filter((x) => x.what !== 'banner')) === 'look ask begin size fetch' && l[0].at > 1400 && l[1].home, 'after Google has been asked whether it may be, and the person where that is the law', `${what(l)} ${l[0].at.toFixed(0)}`);
  check(p.ad.left === 0 && near(p.ad.w, p.w, 1) && near(p.ad.bottom, p.h, 1) && p.page.bottom <= p.ad.top - 8, 'it has a room of its own, with a gap, and covers nothing of the page', JSON.stringify(p));
  // the list of templates keeps the same one. A template itself has none
  await page.locator('.home .tx', { hasText: 'See all' }).click(); await page.waitForSelector('.tgrid'); await u.wait(1300); await u.shot('templates');
  l = await log(); p = await places(); check(!/fetch/.test(what(l)) && l.every((x) => x.on !== false && x.seen !== false) && p.ad && p.page.bottom <= p.ad.top - 8, 'the list of templates keeps the same one', JSON.stringify(l));
  // somebody types: the phone's keyboard takes the room
  const { width, height } = page.viewportSize();
  await u.press('Search'); await page.locator('.page input').first().focus(); await page.setViewportSize({ width, height: height - 300 }); check(await seen(false), 'it goes when somebody types'); await u.wait(200); p = await places(); check(!p.ad && near(p.page.bottom, p.h, 1), 'and leaves its room to the page', JSON.stringify(p));
  await page.evaluate(() => document.activeElement.blur()); await page.setViewportSize({ width, height }); check(await seen(true) && !/fetch/.test(what(await log())), 'and comes back afterwards, still the same');
  await page.locator('.chips button', { hasText: 'All' }).first().click(); await page.locator('.tcard').first().click(); await page.waitForSelector('.tview'); check(await seen(false, 1000), 'a template has none'); await u.wait(1300); l = await log(); p = await places(); check(l.at(-1).on === false && near(p.page.bottom, p.h, 1), 'and it is taken away for good', JSON.stringify(l));
  await page.goBack(); check(await seen(true), 'back in the list there is one again'); await page.goBack(); await page.waitForSelector('.hero'); await log();
  // editing: no ad at all, whatever somebody does
  await u.files(['count.mp4'], () => page.click('.hero')); await page.waitForSelector('.ed .it.m'); await u.wait(1500);
  l = await log(); check(l.length && l.at(-1).on === false, 'it is gone when a project opens', JSON.stringify(l));
  await u.tool('Text'); await u.done(); await u.none(); await page.locator('.top .btn.pri').click(); await page.waitForSelector('.xp'); await page.locator('.xp .seg button', { hasText: /^480p$/ }).click(); await u.wait(400); await page.locator('.xp-f .btn.pri').click(); await page.waitForSelector('.xp-r');
  l = await log(); check(!l.length, 'nothing about ads while somebody edits, or taps Export', JSON.stringify(l));
  // after the film
  await page.waitForSelector('.xp-a', { timeout: 90000 }); await u.wait(800); l = await log(); check(what(l) === 'fetchFull', 'the big one is only fetched when the film is finished', what(l));
  check(await page.locator('#big').count() === 0 && await page.locator('.xp-a .btn.pri').isEnabled(), 'and does not show by itself: the film can be watched, saved and shared first');
  await page.locator('.xp-v').click(); await u.wait(300); await u.shut(); await page.waitForSelector('#big'); await u.shot('after-film');
  check(await page.locator('.xp-a').count() === 1 && await page.evaluate(() => document.querySelector('.xp video').paused), 'it comes when the person leaves the finished film, which is quiet then');
  await page.evaluate(() => window.google.close()); check(await u.count('.xp', 0) && await page.locator('.ed').count() === 1, 'and then the project is there again'); await u.wait(300); l = await log(); check(what(l) === 'showFull closed dropFull', 'one, and nothing is kept for later', what(l));
  // another film, made again because something was to be changed
  const film = async () => { await page.locator('.xp-f .btn.pri').click(); await page.waitForSelector('.xp-a', { timeout: 90000 }); await u.wait(500); };
  await page.locator('.top .btn.pri').click(); await page.waitForSelector('.xp'); await film(); await page.locator('.xp-b .tx', { hasText: 'Change' }).click(); await page.waitForSelector('.veil'); await u.leave(); await page.waitForSelector('.xp-t'); l = await log(); check(what(l) === 'fetchFull dropFull', 'whoever goes on to change something gets none', what(l));
  await film(); await log(); await page.goBack(); await page.waitForSelector('.veil'); check(await page.locator('#big').count() === 0, 'first it asks about the film, which is not saved'); await u.leave(); await page.waitForSelector('#big'); check(what(await log()) === 'showFull', 'the back button of the phone goes the same way');
  await page.goBack(); check(await u.count('.xp', 0), 'pressed once more it leaves at once, should Google never answer'); await page.evaluate(() => window.google.close()); await u.wait(200); check(await page.locator('.ed').count() === 1, 'and an answer that comes late does no harm'); await log();
  await page.evaluate(() => { window.google.full = false; }); await page.locator('.top .btn.pri').click(); await page.waitForSelector('.xp'); await film(); await u.shut(); l = await log(); check(await page.locator('.xp, #big').count() === 0 && what(l) === 'fetchFull dropFull', 'without an ad the page just closes', what(l));
  await page.evaluate(() => { window.google.full = true; }); await page.locator('.top .btn.pri').click(); await page.waitForSelector('.xp'); await page.locator('.xp-k button', { hasText: 'GIF' }).click(); await film(); await u.shut(); l = await log(); check(!/fetchFull|showFull/.test(what(l)) && await page.locator('.xp').count() === 0, 'a GIF, a sound or a picture brings none', what(l));
  // back on the first page: hidden under whatever lies over its room
  await u.back(); check(await seen(true), 'back on the first page there is a small one again'); await u.press('More: ', page.locator('.draft').first()).catch(() => page.locator('.draft .ib').first().click()); await page.locator('.draft .menu button', { hasText: 'Rename' }).click(); await page.waitForSelector('.veil');
  check(await seen(false, 1500), 'it is out of sight under a question'); await u.shot('question'); await page.locator('.veil .btn', { hasText: 'Cancel' }).click(); check(await seen(true, 1500), 'and back when that is answered'); l = await log(); check(what(l).split('fetch').length === 2, 'without fetching another one', what(l));
  await page.locator('.quick button', { hasText: 'Camera' }).click(); await page.waitForSelector('.cam'); await u.wait(1300); check((await last()).on === false, 'the camera has none'); await page.goBack(); await page.waitForSelector('.cam', { state: 'detached' }); await seen(true); await log();
  // the phone is turned
  await page.setViewportSize({ width: height, height: width }); await page.waitForFunction((w) => window.google.w === w, height); await u.wait(300); await u.shot('turned'); p = await places(); l = await log();
  check(l.some((x) => x.seen === false) && what(l.filter((x) => x.what !== 'banner')) === 'size fetch' && near(p.ad.w, height, 1) && near(p.ad.bottom, width, 1) && p.page.bottom <= p.ad.top - 8, 'turned, the phone gets one that fits', `${JSON.stringify(p)} ${what(l)}`);
  await page.setViewportSize({ width, height }); await page.waitForFunction((w) => window.google.w === w, width); await log();
  await page.evaluate(() => window.google.refuse()); await u.wait(400); p = await places(); check(await page.locator('.adr').count() === 0 && near(p.page.bottom, p.h, 1), 'when Google has none the page gets the room back', JSON.stringify(p));
  // the settings, and the report
  await page.locator('.quick button', { hasText: 'Settings' }).click(); await page.locator('.li', { hasText: 'Privacy choices for ads' }).click(); await u.shot('settings'); l = await log(); check(what(l.filter((x) => x.what !== 'banner')) === 'choices' && await page.locator('#small').count() === 0, 'the answers about privacy can be changed in the settings, which have no ad', what(l));
  await page.locator('.li', { hasText: 'Report a problem' }).click(); await page.waitForSelector('.rep .btn.pri:enabled', { timeout: REPORT }); const text = await page.locator('.rep pre').textContent(); check(/^Ads: on; small ones: none, No fill\.; after a film: none/m.test(text), 'and the report says how it went with the ads', text.match(/^Ads.*$/m)?.[0]);
  // a build with the number of the full-screen ad only: its phone says that it has no small one. Asked for one all the same, it would measure as ever, fetch nothing and say nothing
  await page.addInitScript(() => { window.google.small = false; });
  await u.home(); await page.waitForFunction(() => window.log.some((x) => x.what === 'begin')); await u.wait(600); await u.shot('no-small'); l = await log(); p = await places();
  check(what(l) === 'look ask begin' && l[1].home && await page.locator('.adr').count() === 0 && near(p.page.bottom, p.h, 1), 'a build without the number of the small ad keeps no room for one, and asks the person as ever', `${what(l)} ${JSON.stringify(p)}`);
  await page.locator('.home .tx', { hasText: 'See all' }).click(); await page.waitForSelector('.tgrid'); await u.wait(600); p = await places(); check(!(await log()).length && await page.locator('.adr').count() === 0 && near(p.page.bottom, p.h, 1), 'nor does its list of templates', JSON.stringify(p));
  await page.goBack(); await page.waitForSelector('.hero'); await page.locator('.quick button', { hasText: 'Settings' }).click(); await page.locator('.li', { hasText: 'Report a problem' }).click(); await page.waitForSelector('.rep .btn.pri:enabled', { timeout: REPORT });
  const told = await page.locator('.rep pre').textContent(); check(/^Ads: on; small ones: no number in this build$/m.test(told), 'and the report says that there is none in this build', told.match(/^Ads.*$/m)?.[0]);
  return u;
};

/* ---- the phone stops the app while something is open, or in the middle of an export; and what can be told about it */
FLOWS.closed = async () => {
  const u = await phone('closed'), { ctx, check } = u, faults = [];
  let page = u.page;
  await ctx.addInitScript(() => {
    const none = async () => ({});
    window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', convertFileSrc: (x) => x, Plugins: { Kathrika: {
      tick: none, awake: none, leave: none, given: async () => ({ files: [] }), addListener: () => {}, messages: none, working: none, begin: async () => { window.sent = ''; return { path: 'x' }; }, append: async ({ data }) => { window.sent += new TextDecoder().decode(Uint8Array.from(atob(data), (c) => c.charCodeAt(0))); return {}; },
      share: async (o) => { window.shared = o; return {}; }, ends: async () => ({ ends: [{ at: Date.UTC(2026, 11, 1), why: 'too little memory on the phone', mb: 812, part: 'sandboxed_process0', text: '' }] }),
    } } };
  });
  /** The page dies as it does when a phone needs its memory: no last word, nothing tidied up. Then the app is opened again. */
  const die = async () => {
    const gone = page.waitForEvent('crash'); void page.goto('chrome://crash').catch(() => {}); await gone; await page.close();
    page = await ctx.newPage(); page.setDefaultTimeout(PATIENCE); page.on('pageerror', (e) => faults.push(String(e.stack || e)));
    await page.goto(s.url + '/'); await page.waitForSelector('.hero'); await page.waitForTimeout(700);
  };
  const S = (f, a) => page.evaluate(`(async () => { const S = await import('/src/ui/state.ts'); return (${f})(S, ${JSON.stringify(a) ?? 'undefined'}); })()`), shot = async (what) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, `closed-${what}.png`) }); }, count = (x) => page.locator(x).count();
  await u.home(); check(await count('.back') === 0, 'at the first start there is nothing to go back to');
  await u.start(['count.mp4']);
  await S((S) => { S.edit((p) => ({ ...p, name: 'Our secret trip' })); S.thePlayer().seek(1.2); }); await u.wait(400); await S((S) => S.edit((p) => ({ ...p, main: p.main.map((m) => ({ ...m, vol: 0.4 })) }))); await u.wait(1300);
  await die(); await shot('back');
  check(/^Continue where you left offOur secret trip$/.test(await page.locator('.back').textContent()) && await count('.back img') === 1, 'after the phone has stopped the app it offers to go on', await page.locator('.back').textContent());
  await page.locator('.bk-o').click(); await page.waitForSelector('.ed .it.m'); await page.waitForTimeout(500);
  const got = await S((S) => ({ at: S.now(), vol: S.project.value.main[0].vol, name: S.project.value.name }));
  check(Math.abs(got.at - 1.2) < 0.05 && got.vol === 0.4 && got.name === 'Our secret trip', 'at the same place, with the last change', JSON.stringify(got));
  await page.locator('.top .ib').first().click(); await page.waitForSelector('.hero'); await page.waitForTimeout(400); await page.reload(); await page.waitForSelector('.draft'); check(await count('.back') === 0, 'whoever has closed it by hand is not asked');
  // in the middle of an export
  await page.locator('.draft .dr-o').click(); await page.waitForSelector('.ed .it.m'); await page.locator('.top .btn.pri').click(); await page.waitForSelector('.xp'); await page.locator('.xp .seg button', { hasText: /^1080p$/ }).click(); await page.locator('.xp .seg button', { hasText: /^60$/ }).click();
  await page.locator('.xp-f .btn.pri').click(); await page.waitForFunction(() => parseInt(document.querySelector('.xp-r > b')?.textContent ?? '0', 10) >= 12, undefined, { timeout: 60000 });
  await die(); await shot('back-film');
  check(/^The video was not finished\d+% · Our secret trip$/.test(await page.locator('.back').textContent()), 'a film that was cut short is named', await page.locator('.back').textContent());
  await page.locator('.bk-o').click(); await page.waitForSelector('.xp-e'); await shot('cut-short');
  const words = await page.locator('.xp-e').textContent(), foot = await page.locator('.xp-f .btn').allTextContents();
  check(/closed before/.test(words) && /1080p\s60 · (9|[1-9]\d)%/.test(words) && /^Try again,Try in 1080p\s30$/.test(foot.join()), 'the export screen offers the same once more, or an easier size', `${words} | ${foot}`);
  await page.locator('.xp .seg button', { hasText: /^480p$/ }).click(); await page.locator('.xp-f .btn.pri').click(); await page.waitForSelector('.xp-a', { timeout: 90000 }); await shot('made');
  check(/854 × 480.*Made in \d+:\d\d/.test(await page.locator('.xp-b .hint').first().textContent()), 'the finished film says how long it took', await page.locator('.xp-b .hint').first().textContent());
  await page.locator('.xp header .ib').click(); await page.waitForTimeout(300);
  await die(); await page.locator('.back > .ib').click(); check(await count('.back') === 0, 'it can be put away'); await page.reload(); await page.waitForSelector('.draft'); check(await count('.back') === 0, 'and does not come back');
  // what lies in the bin is not offered. Only while that very project cannot be read nobody knows whether it does
  const cards = await page.evaluate(async () => { const S = await import('/src/ui/state.ts'), L = await import('/src/ui/left.ts'), out = [], was = S.unread.value, rest = () => new Promise((r) => setTimeout(r, 60)); L.left.value = { id: 'px', name: 'Thrown away', at: 0 }; for (const l of [[], ['py'], ['py', 'px'], null]) { S.unread.value = l; await rest(); out.push(document.querySelectorAll('.back').length); } S.unread.value = was; L.left.value = null; await rest(); return out; });
  check(cards.join() === '0,0,1,1', 'a project in the bin is not offered, also when another one is damaged', cards.join());
  // what the app knows about it
  await page.evaluate(() => { console.error(new Error('Nothing to be read in Our secret trip (count.mp4)')); });
  await page.getByRole('button', { name: 'Settings', exact: true }).click(); await page.locator('.li', { hasText: 'Report a problem' }).click(); await page.waitForSelector('.rep .btn.pri:enabled', { timeout: REPORT }); await page.locator('.rep textarea').fill('It closed\nwhen I tapped Export'); await shot('report');
  const text = await page.locator('.rep pre').textContent();
  check(/Kathrika \d+\.\d+\.\d+, Android app/.test(text) && /closed at \d+ % of a film, 1080p 60/.test(text) && /480p 60, \d+ s long, made in [\d.]+ s with avc/.test(text) && /too little memory on the phone, 812 MB/.test(text) && /The last one: 1080 x 1920, \d+ s, 1 video, 1 effect|The last one: \d+ x \d+, \d+ s, 1 video/.test(text), 'the report tells what happened', text);
  check(/Nothing to be read in \(name\) \(\(name\)(\.mp4)?\)/.test(text) && !/secret|count\.mp4/.test(text), 'but no names of files and projects');
  await page.locator('.rep .btn.pri').click(); await page.waitForFunction(() => window.shared);
  const sent = await page.evaluate(() => ({ ...window.shared, text: window.sent })); check(sent.mime === 'text/plain' && sent.text.startsWith('It closed\nwhen I tapped Export\n\nKathrika') && sent.text.endsWith(text), 'it goes to whom the person chooses, with their own words in front', sent.text.slice(0, 60));
  await page.goBack(); await page.waitForTimeout(300); check(await count('.rep') === 0 && await count('.page.set') === 1, 'the back button closes it');
  // Google Play wants the privacy policy inside the app, under that name. It says what stays on the phone, and it has to fit a narrow screen in both languages
  const policy = page.locator('details.pol'), read = async () => { const said = await policy.evaluate((d) => ({ name: d.querySelector('summary').textContent, parts: d.querySelectorAll('p').length, text: d.textContent, fits: d.scrollWidth <= d.clientWidth + 1 && d.getBoundingClientRect().right <= innerWidth })); return said; };
  const speak = (l) => page.evaluate(async (l) => { (await import('/src/ui/i18n.ts')).setLang(l); }, l);
  await policy.locator('summary').click(); await page.waitForTimeout(200); await shot('policy');
  const en = await read(); await speak('ml'); await page.waitForTimeout(300); const ml = await read();
  check(en.name === 'Privacy policy' && en.parts >= 6 && /stay on it/.test(en.text) && /camera and the microphone/.test(en.text) && /You can delete projects and files/.test(en.text) && !/Google gets/.test(en.text) && !/iPhone/.test(en.text) && en.fits, 'the privacy policy is inside the app, says how things are deleted, and says nothing of ads in an app without them', `${en.name}: ${en.parts} parts`);
  check(ml.name === 'സ്വകാര്യതാ നയം' && ml.parts === en.parts && /ഈ ഫോണിൽ തന്നെ/.test(ml.text) && ml.fits, 'in Malayalam too', `${ml.name}: ${ml.parts} parts`);
  await speak('en');
  return { ...u, errors: [...u.errors.filter((e) => !/Out of memory/.test(e)), ...faults] };
};

/* ---- photo editor, collage, beat video, slideshow */
/** "Test this phone": the app draws all it can, makes a film and reads it back, and says what it found. */
FLOWS.trial = async () => {
  const u = await phone('trial'), { page, check } = u;
  // an Android phone that tells how warm it is, and gets a little warmer
  await page.addInitScript(() => {
    const none = async () => ({}); let asked = 0;
    window.told = [];
    window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', convertFileSrc: (x) => x, Plugins: { Kathrika: {
      tick: none, awake: none, leave: none, given: async () => ({ files: [] }), addListener: () => {}, messages: none, ends: async () => ({ ends: [] }), working: async (o) => { window.told.push(o); return {}; },
      condition: async () => ({ battery: 31 + Math.min(6, asked++ * 2), heat: asked > 3 ? 1 : 0, level: 80 - Math.min(3, asked), plugged: false, free: 2.1e9, memory: 6e9 }),
    } } };
  });
  const kept = () => page.evaluate(() => JSON.parse(localStorage.getItem('kathrika.trial') ?? 'null')), rows = () => page.locator('.trl li').evaluateAll((l) => l.map((e) => `${e.className ? 'WRONG ' : ''}${e.innerText.replace(/\s+/g, ' ')}`));
  await u.home(); await u.press('Settings'); await page.locator('.li', { hasText: 'Test this phone' }).click(); await page.waitForSelector('.trl-b .btn'); await u.shot('before');
  check(await page.locator('.trl-b .btn').allInnerTexts().then((l) => l.join()) === 'Short test,With a 10-minute video' && await u.count('.trl li', 0), 'there is a short test and one with a long video');
  // begun and stopped: nothing counts
  await page.locator('.trl-b .btn').first().click(); await page.waitForSelector('.trl-n'); await u.wait(1500); await u.shot('going');
  check(/^Drawing every effect\s*\d+%/.test(await page.locator('.trl-n').innerText()) && (await kept())?.took === undefined, 'it says what it is doing', await page.locator('.trl-n').innerText());
  await u.press('Stop'); await page.waitForSelector('.trl-b .btn');
  check(await kept() === null && await u.count('.trl li, .trl-r', 0), 'stopped, it leaves nothing behind');
  // all of it. The way to the encoder is not measured where a graphics chip is only played, as it is here, unless that is asked for
  await page.evaluate(() => localStorage.setItem('kathrika.trial.pace', 'always'));
  const t0 = Date.now();
  await page.locator('.trl-b .btn').first().click(); await page.waitForSelector('.trl-n');
  await page.waitForFunction(() => /every effect\s*([5-9]|\d\d)%/.test(document.querySelector('.trl-n')?.innerText ?? ''), undefined, { timeout: 120000 });
  // the browser's graphics process ends, as it can on a phone: all that was painted is gone with it, and the page hears of it a moment later
  await (await u.ctx.browser().newBrowserCDPSession()).send('Browser.crashGpuProcess').catch(() => {});
  await page.waitForSelector('.trl-n >> text=Making the test video', { timeout: 300000 });
  check(await page.evaluate(() => window.told.some((o) => o.on && o.title === 'Making the test video')), 'the phone is told that a film is being made, so that it lets the app go on', JSON.stringify(await page.evaluate(() => window.told.slice(0, 2))));
  await page.waitForSelector('.trl-r', { timeout: 420000 }); await u.shot('after');
  const x = await kept(), l = await rows(), by = (id) => x.parts.find((p) => p.id === id), text = await page.locator('.rep pre').innerText();
  check(await page.locator('.trl-r').innerText() === 'Everything that was tested is right.' && l.length === 6 && !l.some((r) => r.startsWith('WRONG')), 'at the end it says that all is right', `${l.join(' | ')} (${Math.round((Date.now() - t0) / 1000)} s)`);
  check(by('looks').n.all > 1500 && by('looks').n.close === by('looks').n.all && /^Effects, filters and text that are right \d+ \/ \d+$/.test(l[0]), 'every look was drawn, and is as it should be', by('looks').more);
  check(by('looks').n.gone === 1 && /\. The graphics chip gave up 1 time, and what it was drawing was drawn again\./.test(by('looks').more), 'also when the graphics chip gives up on the way, and that is said', by('looks').more);
  check(by('film').ok && /^A video of 00:16 was made in \d\d:\d\d$/.test(l[1]) && by('film').n.bytes > 3e6, 'a film was made, with the time it took', by('film').more);
  check(by('pictures').n.there === 480 && by('pictures').n.looked === 8 && by('pictures').n.right === 8 && by('pictures').n.colours < 16, 'its pictures are the ones that belong there, in their colours', by('pictures').more);
  check(by('sound').n.found === by('sound').n.beeps && by('sound').n.beeps >= 12 && by('sound').n.off < 10 && Math.abs(by('sound').n.long - 16) < 0.05, 'and its sound is where its pictures are', by('sound').more);
  check(l[4] === 'Warmth of the phone 31° → 37°' && /battery 31\.0° before, at most 37\.0°; the phone calls its warmth fine before, light at most; battery 79 % full, then 77 %; 2\.1 GB of 6\.0 GB memory free/.test(by('heat').more), 'it says how warm the phone became', by('heat').more);
  // how fast pictures get to the encoder, in three ways: it only tells, for the makers to choose the way films take on a phone. Here all three can be done
  check(/^Pictures a second to the encoder, three ways \d+ · \d+ · \d+$/.test(l[5]) && by('pace').n.today > 1 && by('pace').n.handed > 1 && by('pace').n.colours > 1 && /^pictures of 1080 x 1920 to the encoder \(\S+\): [\d.]+ a second as films are made today; [\d.]+ a second with the picture handed over and not copied; [\d.]+ a second in the encoder's own colours/.test(by('pace').more), 'it measures three ways of handing pictures to the encoder', by('pace').more);
  // and the encoder by itself, with what this machine has for encoding: a phone may have a chip for it that says no to upright pictures, and then a program does it, far more slowly
  check(by('pace').n.alone > 1 && /\. The encoder by itself, with pictures from memory: [\d.]+ a second as films ask for it(; [\d.]+ a second [a-z ]+)*\. Encoders for this size: a chip (yes|no), a chip for pictures on their side (yes|no), a program (yes|no)$/.test(by('pace').more) && [by('pace').n.hasChip, by('pace').n.hasLying, by('pace').n.hasProgram].every((x) => x === 0 || x === 1), 'and the encoder by itself, and says which encoders there are', by('pace').more.slice(by('pace').more.indexOf('The encoder')));
  check(/; [\d.]+ pictures a second; of each [\d.]+ ms for the clips, [\d.]+ to draw, [\d.]+ off the chip, [\d.]+ at the encoder, [\d.]+ for the sound; encoder chip for this size: (yes|no, but for pictures on their side|no, nor for pictures on their side|not known); clips: avc 1080x1920 of 30 a second, decoded/.test(by('film').more), 'and says where the time of the film went, whether a chip encoded it, and how its clip was read', by('film').more);
  check(/^Test of this phone, 20\d\d-.*\n {2}ok {5}looks: .*\n {2}ok {5}film: .*\n {2}ok {5}pictures: .*\n {2}ok {5}sound: .*\n {2}ok {5}heat: .*\n {2}ok {5}pace: .*\n {2}all of it took \d+ s$/m.test(text), 'all of that stands in the report', text.slice(text.indexOf('Test of this phone')).slice(0, 300));
  check(await page.evaluate(() => window.told.at(-1).on === false) && await page.evaluate(async () => { const a = await import('/src/engine/media/assets.ts'), f = await import('/src/engine/export/filmFile.ts'); return a.assets.value.size + (await f.clearFilms(0) ?? 0); }) === 0, 'nothing of the test stays on the phone');
  // iPhones before iOS 26 cannot decode sound piece by piece: there every stretch is decoded as a small file of its own
  const heard = await page.evaluate(async () => {
    const T = await import('/src/trial/trial.ts'), clip = await (await fetch('data/trial.mp4')).blob(), A = window.AudioDecoder, out = [];
    for (const old of [false, true]) { if (old) delete window.AudioDecoder; try { out.push(await T.beepsAt(clip, [1, 2, 3, 4, 5, 6, 7, 7.5])); } finally { window.AudioDecoder = A; } }
    return out;
  });
  check(heard.every((x) => x.late.length === 7 && x.none.join() === '7.5' && x.late.every((v) => Math.abs(v) < 3)), 'a phone that cannot decode sound piece by piece finds the beeps just as well', JSON.stringify(heard.map((x) => x.late.map((v) => +v.toFixed(2)))));
  // the filters and effects of the test film must leave the number of a picture readable: the vignette is the darkest of them
  const read = await page.evaluate(async () => {
    const F = await import('/src/trial/film.ts'), A = await import('/src/engine/media/assets.ts'), E = await import('/src/engine/export/export.ts'), M = await import('/src/engine/model.ts'), out = [];
    const clip = await A.importFile(new File([await (await fetch('data/trial.mp4')).arrayBuffer()], 'trial.mp4', { type: 'video/mp4' }), 'trial.mp4', {}, false), c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
    c.width = 64; c.height = 24;
    for (const id of F.MILD) {
      const p = M.newProject({ w: 1080, h: 1920, main: [M.newMedia(clip.id, 4, { in: 3.5, fit: 'fill', filter: { id, amt: 1 } })], layers: [M.newFx('vignette', 0, 4, { fx: { id: 'vignette', amt: 0.6, speed: 1 } })] });
      const b = await createImageBitmap(await E.exportFrame(p, 0, 360, false, 'image/png')); x.drawImage(b, 0, 0, b.width, b.height / 8, 0, 0, 64, 24); b.close();
      const d = x.getImageData(0, 0, 64, 24).data, field = (k, y) => { let s = 0; for (let j = 2; j < 6; j++) for (let i = 2; i < 6; i++) s += (d[((y * 8 + j) * 64 + k * 8 + i) * 4] + d[((y * 8 + j) * 64 + k * 8 + i) * 4 + 1] + d[((y * 8 + j) * 64 + k * 8 + i) * 4 + 2]) / 48; return s; };
      out.push([id, F.strip(d).n, Math.round(Math.min(...[0, 1, 2, 3, 4, 5, 6, 7].map((k) => Math.abs(field(k, 0) - field(k, 1)))))]);
    }
    await A.deleteAsset(clip.id);
    return out;
  });
  check(read.length > 20 && read.every(([, n, apart]) => n === 105 && apart > 60), 'under every filter of the test film the number of a picture is read with room to spare', read.filter(([, n, apart]) => n !== 105 || apart <= 60).map((r) => r.join(' ')).join(' | ') || `at least ${Math.min(...read.map((r) => r[2]))} of 255 between white and black`);
  // a phone that closes the app in the middle of it
  await page.evaluate(() => localStorage.setItem('kathrika.trial', JSON.stringify({ at: Date.now(), secs: 600, step: 'film', done: 0.42, parts: [JSON.parse(localStorage.getItem('kathrika.trial')).parts[0]] })));
  await u.home(); await u.press('Settings'); await page.locator('.li', { hasText: 'Report a problem' }).click(); await page.waitForSelector('.rep .btn.pri:enabled', { timeout: REPORT }); await u.shot('closed');
  check(await page.locator('.trl-r.bad').innerText() === 'The app was closed during the last test. The report says where.' && await u.count('.trl li', 1) && /WRONG {2}the app was closed at 42 % of the film of 600 s/.test(await page.locator('.rep pre').innerText()), 'when the app was closed during a test, it says where', await page.locator('.rep pre').innerText().then((t) => t.slice(t.indexOf('Test of this phone')).slice(0, 400)));
  return u;
};

/**
 * Captions from speech. The models are not in the repository, so here only what happens around them: the choice, and what the app does with a file that
 * is not the one it knows, with a second tap, and on a phone without room. With SPEECH=<folder> (see the README) both models really listen to a recording.
 */
FLOWS.speech = async () => {
  const u = await phone('speech'), { page, check } = u, KIT = process.env.SPEECH, asked = [];
  let there = true, late;
  // the place of the models, played: it has files of the right size, but they are not the ones that were tested
  await page.addInitScript(() => { localStorage.setItem('kathrika.speech.at', localStorage.getItem('kathrika.speech.at') ?? 'https://models.test/'); });
  await page.route('https://models.test/**', async (r) => { const path = new URL(r.request().url()).pathname; asked.push(path); await late; return r.fulfill(there ? { status: 200, contentType: 'application/octet-stream', headers: { 'access-control-allow-origin': '*' }, body: Buffer.alloc(path.endsWith('shruti.json') ? 103823 : 6378, 32) } : { status: 404, headers: { 'access-control-allow-origin': '*' } }); });
  const kept = () => page.evaluate(async () => { const D = await import('/src/lib/db.ts'); return (await D.db.keys('blobs')).filter((k) => k.startsWith('speech:')).sort().join(); });
  const rows = () => page.locator('.hear .li').evaluateAll((l) => l.map((e) => `${e.getAttribute('aria-checked') === 'true' ? '> ' : ''}${e.innerText.replace(/\s+/g, ' ')}`));
  const said = async () => { await page.waitForSelector('.toast', { timeout: 60000 }); const s = await page.locator('.toast').innerText(); for (let i = 0; i < 40 && await page.locator('.toast').count(); i++) { await u.S((S) => S.hush()); await u.wait(150); } return s; }; // a message can only be put away when it has been there for a moment
  // what the app has written down as a fault of its own (src/lib/notes.ts)
  const faults = () => page.evaluate(async () => (await import('/src/lib/notes.ts')).notes('fault').map((x) => `${x.n} x ${x.text}`));
  await u.start(['count.mp4']); await u.tool('Captions'); await u.press('From the speech'); await page.waitForSelector('.hear'); await u.shot('choice');
  let l = await rows();
  check(l.length === 3 && /^> Malayalam The most accurate.* Downloads once: 201 MB\.$/.test(l[0]) && /^Malayalam, small .* Downloads once: 53 MB\.$/.test(l[1]) && /^English .* Downloads once: 53 MB\.$/.test(l[2]), 'three ways to choose from, each with what it downloads', l.join(' | '));
  check(await page.locator('.hear .btn.pri').innerText() === 'Download and write the lines' && await u.count('.hear .hint.bad', 0), 'on a phone with much memory the accurate one is offered first');
  await page.locator('.hear .li').nth(1).click(); await page.locator('.hear .btn.pri').click();
  check(/could not be loaded/.test(await said()) && await kept() === '' && asked.join() === '/shruti/shruti.json', 'a file that is not the one the app knows is not kept, and nothing more is fetched', asked.join());
  const other = (await faults()).filter((x) => /speech model/.test(x)).join(' | ');
  check(other === '1 x not the file of the speech model that was tested: shruti shruti.json 103823 bytes', 'and that such a file came is written down as a fault', other);
  there = false; asked.length = 0;
  await page.locator('.hear .btn.pri').click();
  const told = await said();
  check(/could not be loaded/.test(told) && asked.length === 1 && await u.count('.hear-n', 0), 'a place that has no such file is told as well', `${told} | ${asked.join()} | ${await page.locator('.sheet').innerText().then((x) => x.replace(/\s+/g, ' ').slice(0, 120))}`);
  check((await rows())[1].startsWith('> '), 'and the choice stays');
  // two taps before the first one has taken effect, as on a page that was busy for a moment
  asked.length = 0;
  await page.locator('.hear .btn.pri').evaluate((b) => { b.click(); b.click(); });
  check(/could not be loaded/.test(await said()) && asked.length === 1 && await u.count('.hear-n', 0), 'a second tap at the same moment starts nothing of its own', asked.join());
  check(!(await faults()).some((x) => /gone|NetError/.test(x)), 'a file that cannot be fetched is trouble of the network, and is not written down as a fault of the app', (await faults()).join(' | '));
  // Stop while the phone is still being asked how much room it has: the run ends there, and nothing is fetched
  // the played phone answers when the test says so, after Stop: however slow the machine is, Stop comes during that wait
  await page.evaluate(async () => { (await import('/src/lib/db.ts')).roomRules({ left: () => new Promise((ok) => { window.leftNow = () => ok(undefined); }) }); });
  asked.length = 0; await page.locator('.hear .btn.pri').click(); await page.locator('.hear-n .btn').click(); await page.waitForFunction(() => window.leftNow); await page.evaluate(() => window.leftNow()); await u.wait(1000);
  check(!asked.length && await u.count('.hear-n', 0) && await page.locator('.hear .btn.pri').count() === 1 && !await page.locator('.toast').count(), 'Stop during the first wait ends the run before anything is fetched', asked.join());
  // what it has done so far would be gone with the panel, so the panel does not close without a word: neither with the phone's back button nor with the tick
  const wants = () => page.locator('.veil .box').innerText({ timeout: 3000 }).then((x) => x.replace(/\s+/g, ' '), () => 'no question'), busy = () => page.locator('.hear-n').count();
  await page.evaluate(() => { window.leftNow = undefined; }); await page.locator('.hear .btn.pri').click(); await page.waitForFunction(() => window.leftNow);
  await page.goBack(); const first = await wants(); await u.press('Go on'); const on = await busy(); await page.locator('.sheet header .ok').first().click(); const second = await wants();
  await u.press('Stop', page.locator('.veil')); await page.evaluate(() => window.leftNow());
  check(first === 'Stop now? What has been made so far is lost. Go on Stop' && second === first && on === 1 && await u.count('.sheet', 0) && !asked.length, 'closing the panel asks before it stops what is being written down', `${first} | ${second} | ${on}`);
  // a tap or a key beside the panel is no tap on what is there. Only the film may be played, and what another app shares waits. The model is on its way all the time
  let come; there = false; late = new Promise((ok) => { come = ok; }); await page.evaluate(async () => { (await import('/src/lib/db.ts')).roomRules({ left: async () => undefined }); });
  await u.tool('Captions'); await u.press('From the speech'); await page.waitForSelector('.hear'); await page.locator('.hear .btn.pri').click(); for (let i = 0; i < 60 && !asked.length; i++) await u.wait(100);
  const at = async (what) => { const b = await page.locator(what).first().boundingBox(); await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await u.wait(200); }, went = [], first0 = (await u.project()).main[0].id;
  for (const [what, act] of Object.entries({ picture: () => at('.pv'), 'view options': () => at('.tp [aria-label="View and timing"]'), Export: () => at('.top .btn.pri'), arrow: () => at('.top [aria-label="Back"]'), 'back in the sheet': () => at('.sheet .sa:has-text("Back")') })) { await act(); const q = await wants(); if (q !== first) went.push(`${what}: ${q}`); else await u.press('Go on'); if (!await busy()) went.push(`${what} ends it`); }
  await u.S((S, id) => { S.sel.value = id; }, first0); await page.keyboard.press('Delete'); await page.keyboard.press('Control+z'); if (!await busy() || (await u.project()).main[0]?.id !== first0) went.push('a key deletes the clip'); await u.S((S) => { S.sel.value = null; });
  // with a keyboard, or a screen reader, what lies behind the cover is out of reach too, and with the question open no key goes past it
  const met = []; for (let i = 0; i < 24; i++) { await page.keyboard.press('Tab'); met.push(await page.evaluate(() => { const e = document.activeElement; return e === document.body ? '' : e.closest('.sheet') ? 'panel' : (e.getAttribute('aria-label') ?? e.textContent).trim(); })); }
  const reached = [...new Set(met)].filter(Boolean).sort().join(); if (reached !== 'One frame back,One frame on,Play,panel') went.push(`the Tab key reaches ${reached}`);
  await page.keyboard.press('Escape'); const asks = await wants(); await page.keyboard.press(' '); const plays = await u.S((S) => S.thePlayer().playing.value); await page.keyboard.press('Tab'); await page.keyboard.press('Enter'); const goesOn = await u.count('.veil', 0);
  // nothing behind the question can be reached with it, and afterwards the keyboard is where it was
  await page.evaluate(() => { window.was = document.activeElement; }); await page.keyboard.press('Escape'); await wants();
  for (let i = 0; i < 6; i++) { await page.keyboard.press('Tab'); if (!await page.evaluate(() => document.activeElement === document.body || !!document.activeElement.closest('.veil'))) went.push('the Tab key leaves the question'); }
  await page.keyboard.press('Escape'); if (asks !== first || plays || !goesOn || !await u.count('.veil', 0) || !await busy()) went.push(`keys and the question: ${asks} ${plays} ${goesOn}`);
  if (!await page.evaluate(() => window.was !== document.body && document.activeElement === window.was)) went.push(`after the question the keyboard is at ${await page.evaluate(() => document.activeElement.outerHTML.slice(0, 80))}`);
  let leaves = ''; page.once('dialog', (d) => { leaves = d.type(); void d.dismiss(); }); await page.evaluate(() => { setTimeout(() => location.reload()); }); await u.wait(600); if (leaves !== 'beforeunload' || !await busy()) went.push(`the page is loaded anew without a word${leaves}`);
  await page.evaluate(async () => { window.read = 0; void (await import('/src/ui/receive.ts')).receive(async () => { window.read++; return []; }); });
  await at('.tp .play'); if (!await u.S((S) => S.thePlayer().playing.value) || await page.locator('.veil').count() || !await busy()) went.push('it cannot be played'); await at('.tp .play'); await u.wait(700);
  check(!went.length && await page.evaluate(() => window.read) === 0, 'every other way out asks as well, the film can be played meanwhile, and what another app shares waits', went.join(' | '));
  // and the question goes away when there is nothing to stop any more
  await page.goBack(); const third = await wants(); come(); late = undefined; check(/^Stop now/.test(third) && await u.count('.veil', 0) && await page.locator('.hear').count() === 1 && /could not be loaded/.test(await said()) && !await page.locator('[inert]').count(), 'a question about stopping goes away when that has ended by itself', third);
  await page.waitForFunction(() => window.read === 1);
  // a phone that has no room for a model
  there = true; asked.length = 0;
  await page.evaluate(async () => { (await import('/src/lib/db.ts')).roomRules({ left: async () => 150e6 }); });
  await page.locator('.hear .btn.pri').click();
  check(/not enough free space/.test(await said()) && !asked.length, 'a phone without the room for a model is told so before anything is fetched', asked.join());
  await page.evaluate(async () => { (await import('/src/lib/db.ts')).roomRules({ left: async () => undefined }); });
  // a browser that has no room left for a file, although the phone seemed to have it. For this the played file is the one that was tested, and the
  // storage refuses it the way Chromium does: with a fault that has a name and no words
  await page.evaluate(async () => {
    const M = await import('/src/engine/recognise/models.ts'), { sha256Of } = await import('/src/lib/sha256.ts'), f = M.MODELS.shruti.files[0], was = f.sha256, put = IDBObjectStore.prototype.put;
    f.sha256 = await sha256Of(new Blob([new Uint8Array(f.bytes).fill(32)]));
    IDBObjectStore.prototype.put = function (v, k) { if (String(k).startsWith('speech:')) throw new DOMException('', 'QuotaExceededError'); return put.call(this, v, k); };
    window.asBefore = () => { f.sha256 = was; IDBObjectStore.prototype.put = put; };
  });
  asked.length = 0; await page.locator('.hear .btn.pri').click();
  const full = await said(), last = await page.evaluate(() => localStorage.getItem('kathrika.speech.last'));
  check(/not enough free space/.test(full) && /shruti: failed after [\d.]+ s while get at \d+ %: QuotaExceededError$/.test(last) && asked.length === 1 && await kept() === '', 'a browser that has no room for a model is told as a full phone, and the report has its word for it', `${full} | ${last}`);
  await page.evaluate(() => window.asBefore());
  // a phone with little memory
  await page.addInitScript(() => { Object.defineProperty(navigator, 'deviceMemory', { get: () => 3, configurable: true }); localStorage.removeItem('kathrika.speech'); });
  await u.home(); await page.locator('.draft .dr-o').first().click(); await page.waitForSelector('.ed .it.m'); await u.tool('Captions'); await u.press('From the speech'); await page.waitForSelector('.hear');
  l = await rows();
  check(l[1].startsWith('> ') && await u.count('.hear .hint.bad', 0), 'a phone with little memory is offered the small one', l.join(' | '));
  await page.locator('.hear .li').first().click();
  check(/too little memory/.test(await page.locator('.hear .hint.bad').innerText()), 'and warned when the large one is chosen all the same');
  await u.shot('little-memory');
  // Somebody has recorded what they say, and laid another voice under it: that is taken for a song. The app says so, and writes it down too when asked to, also with the panel closed.
  // The model is played: it hears three words a second
  const long = 'ElevenLabs_2026-12-25T10_11_12_Adam_pre_sp100_s50_sb75_se0_b_m2', bits = [['Voice 1', 300, 1.6], [long, 500, 0.9]].map(([name, f, on]) => { execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `sine=f=${f}:d=8:r=16000`, '-af', `volume='if(lt(mod(t,2),${on}),1,0.002)':eval=frame`, '-c:a', 'pcm_s16le', c.at(`${name}.wav`)]); return [name, c.b64(`${name}.wav`)]; });
  await page.evaluate(async (bits) => {
    const [A, S, O, M, { Listener }, { sha256Of }] = await Promise.all(['media/assets', '../ui/state', 'model', 'recognise/models', 'recognise/listener', '../lib/sha256'].map((f) => import(new URL(`/src/engine/${f}.ts`, location).pathname))), l = [], files = M.MODELS.shruti.files;
    for (const [name, b64] of bits) l.push(await A.importFile(new File([Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0))], `${name}.wav`, { type: 'audio/wav' }), name));
    S.edit((p) => ({ ...p, main: p.main.map((m) => ({ ...m, muted: true })), audio: l.map((a, k) => O.newAudio(a.id, bits[k][0], 0, a.dur)) }));
    files.length = 1; files[0].sha256 = await sha256Of(new Blob([new Uint8Array(files[0].bytes).fill(32)]));
    let n = 0; Listener.prototype.start = async () => {}; Listener.prototype.hear = async (wav) => { await new Promise((ok) => setTimeout(ok, 150)); return Array.from({ length: Math.ceil(wav.length / 5333) }, (_, k) => ({ text: `word${++n}`, from: k / 3, to: k / 3 + 0.3, sure: 1 })); };
  }, bits);
  const lines = () => u.S(async (S) => (await import('/src/engine/captions.ts')).captionsOf(S.project.value).length), song = page.locator('.toast', { hasText: 'Left out as a song' });
  await page.locator('.hear .li').nth(1).click(); await page.locator('.hear .btn.pri').click(); await song.waitFor({ timeout: 20000 }); const named = (await song.innerText()).replace(/\s+/g, ' '), had = await lines(), within = await song.evaluate((e) => { // from its first moment on, while it still comes in
    e.style.animation = 'none'; e.getBoundingClientRect(); e.style.animation = ''; const a = e.getAnimations()[0]; a.pause(); a.currentTime = 0;
    const b = e.querySelector('button').getBoundingClientRect(), x = e.getBoundingClientRect(); a.finish(); return b.right <= x.right + 1 && x.left >= 0 && x.right <= innerWidth && Math.abs(x.left + x.right - innerWidth) < 2; }); await u.shot('left-out');
  await u.done(); await song.locator('button').click(); await page.waitForSelector('.hear-n'); const more = await said();
  check(within && named === `Lines added: ${had}. Left out as a song: ${long} Write it too` && await lines() > had && more === `Lines added: ${await lines() - had}` && await page.locator('.cues textarea').count() === await lines(), 'a sound that was taken for a song is named, and written down as well when somebody wants it, by a button that a long name does not push off the screen', `${named} | ${more} | ${within}`);
  await page.evaluate(async () => { const { db } = await import('/src/lib/db.ts'); for (const k of await db.keys('blobs')) if (k.startsWith('speech:')) await db.del('blobs', k); }); // it is not the real one
  u.errors.splice(0, u.errors.length, ...u.errors.filter((e) => !/the speech model that was tested|status of 404|no room|QuotaExceededError/.test(e))); // the refusals above
  if (!KIT) return u;

  // the real thing: the models and a recording from a folder on this computer
  const want = readFileSync(join(KIT, 'sample.txt'), 'utf8').split(/\s+/).filter((w) => w.length > 6), wav = readFileSync(join(KIT, 'sample.wav')), got = [];
  const site = createServer((q, r) => { const f = join(KIT, decodeURIComponent(q.url.split('?')[0])); got.push(q.url); if (!existsSync(f)) { r.writeHead(404, { 'access-control-allow-origin': '*' }); return r.end(); } r.writeHead(200, { 'access-control-allow-origin': '*', 'content-length': statSync(f).size, 'content-type': 'application/octet-stream' }); createReadStream(f).pipe(r); });
  await new Promise((ok) => site.listen(0, '127.0.0.1', ok));
  try {
    await page.addInitScript((at) => { localStorage.setItem('kathrika.speech.at', at); Object.defineProperty(navigator, 'deviceMemory', { get: () => 8, configurable: true }); }, `http://127.0.0.1:${site.address().port}/`);
    await u.start(['count.mp4']);
    await page.evaluate(async (b64) => { const A = await import('/src/engine/media/assets.ts'), S = await import('/src/ui/state.ts'), O = await import('/src/engine/model.ts'), a = await A.importFile(new File([Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0))], 'Ammu at home.wav', { type: 'audio/wav' }), 'Ammu at home.wav'); S.edit((p) => ({ ...p, main: [], audio: [O.newAudio(a.id, 'Ammu at home', 0.5, a.dur)] })); }, wav.toString('base64')); // no clip: a film ends with its clips, and what is said later is not written down
    for (const [k, name, files] of [[1, 'the small model', 4], [0, 'the accurate model', 3]]) {
      await u.none(); await u.tool('Captions'); await u.press('From the speech'); await page.waitForSelector('.hear');
      got.length = 0;
      const t0 = Date.now();
      await page.locator('.hear .li').nth(k).click(); await page.locator('.hear .btn.pri').click(); await page.waitForSelector('.hear-n');
      check(/^Lines added: \d+$/.test(await said()), `${name} writes lines`, `${((Date.now() - t0) / 1000).toFixed(1)} s`);
      const lines = await u.S(async (S) => { const C = await import('/src/engine/captions.ts'); return C.captionsOf(S.project.value).map((x) => ({ at: x.start, to: x.start + x.dur, text: x.text })); }), text = lines.map((x) => x.text).join(' ');
      const found = want.filter((w) => text.includes(w));
      // how well is measured elsewhere, on 400 recordings (see models.ts). Here: that it is this recording's words at all
      check(lines.length >= 3 && found.length >= want.length * 0.6, `${name} understands the recording`, `${found.length} of ${want.length} long words: ${text.slice(0, 160)}`);
      check(lines[0].at > 0.6 && lines.at(-1).to < 0.5 + 26 && lines.every((x, i) => x.to > x.at && (!i || x.at >= lines[i - 1].to - 0.01)), `${name}: the lines stand where the words are said, one after the other`, lines.map((x) => `${x.at.toFixed(1)}-${x.to.toFixed(1)}`).join(' '));
      check(got.length === files && await page.locator('.cues textarea').count() === lines.length, `${name} was fetched once, file by file, and the lines can be mended in the list`, got.join(' '));
      await u.done();
    }
    // the start of the recording on the right side alone, a few words of it in a minute of silence, and all of it too fast to have sound
    const usual = (await u.project()).audio;
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', join(KIT, 'sample.wav'), '-af', 'atrim=0:8,pan=stereo|c0=0*c0|c1=c0', '-c:a', 'pcm_s16le', c.at('right.wav')]);
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', join(KIT, 'sample.wav'), '-af', 'atrim=0:4,adelay=20000:all=1,apad=whole_dur=60', '-c:a', 'pcm_s16le', c.at('few.wav')]);
    await page.evaluate(async ([files, whole]) => {
      const A = await import('/src/engine/media/assets.ts'), S = await import('/src/ui/state.ts'), O = await import('/src/engine/model.ts'), l = [];
      for (const [name, b64] of files) l.push(await A.importFile(new File([Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0))], name, { type: 'audio/wav' }), name));
      S.edit((p) => ({ ...p, audio: [O.newAudio(l[0].id, 'right', 0.5, l[0].dur), O.newAudio(l[1].id, 'few', 10, l[1].dur), O.newAudio(whole.asset, 'fast', 80, whole.dur / 30, { speed: 30 })] }));
    }, [[['right.wav', c.b64('right.wav')], ['few.wav', c.b64('few.wav')]], usual[0]]);
    await u.none(); await u.tool('Captions'); await u.press('From the speech'); await page.waitForSelector('.hear');
    await page.locator('.hear .li').first().click(); await page.locator('.hear .btn.pri').click();
    const heard = await said(), at = await u.S(async (S) => { const C = await import('/src/engine/captions.ts'); return C.captionsOf(S.project.value).map((x) => x.start); });
    check(/^Lines added/.test(heard) && at.some((t) => t > 0.5 && t < 9) && at.some((t) => t > 30 && t < 35) && at.every((t) => t < 35.5), 'a voice on the right side alone and a few words in a long silence are written down, a clip too fast for sound is not', `${heard}, at ${at.map((t) => t.toFixed(1)).join(' ')}`);
    await u.done(); await u.S((S, audio) => S.edit((p) => ({ ...p, audio })), usual);
    // the second time nothing is fetched, and two taps at the same moment are one run
    await u.none(); await u.tool('Captions'); await u.press('From the speech'); await page.waitForSelector('.hear');
    check((await rows()).filter((r) => r.includes('Is on this phone.')).length === 3 && await page.locator('.hear .btn.pri').innerText() === 'Write the lines', 'what is on the phone is not offered for download again', (await rows()).join(' | '));
    const models = () => page.workers().filter((w) => /recognise\/worker/.test(w.url())).length;
    got.length = 0; await page.locator('.hear .btn.pri').evaluate((b) => { b.click(); b.click(); });
    let most = 0; for (let k = 0; k < 2400 && !await page.locator('.toast').count(); k++) { most = Math.max(most, models()); await u.wait(50); }
    check(/^Lines added/.test(await said()) && !got.length, 'and is not fetched again');
    for (let k = 0; k < 30 && models(); k++) await u.wait(100);
    check(most === 1 && !models(), 'two taps at the same moment are one run, and no model stays loaded behind it', `${most} at work at once, ${models()} still there`);
    await u.done();
    // in the settings a model can be deleted
    await page.locator('.top .ib').first().click(); await page.waitForSelector('.hero'); await u.press('Settings'); await page.waitForSelector('.page.set');
    check(await page.locator('.li', { hasText: 'Speech models' }).count() === 2, 'the settings list the models that are kept');
    await page.locator('.li', { hasText: 'Report a problem' }).click(); await page.waitForSelector('.rep .btn.pri:enabled', { timeout: REPORT });
    const report = /^Captions from speech: .*$/m.exec(await page.locator('.rep pre').innerText())?.[0] ?? '';
    check(/^Captions from speech: 20\d\d-\d\d-\d\d \d\d:\d\d koyal: ready in [\d.]+ s, [1-9]\d* s of speech heard in [\d.]+ s, \d+ lines; on the phone: koyal \(201 MB\), shruti \(53 MB\)$/.test(report), 'a report of a problem says how fast the phone listened, and what is kept', report);
    await page.locator('.rep header .ib').click(); await u.wait(300);
    await page.locator('.li', { hasText: 'Speech models: Malayalam, small' }).click(); await page.locator('.box button[type=submit]').click(); await u.wait(600);
    check(await page.locator('.li', { hasText: 'Speech models' }).count() === 1 && !(await kept()).includes('shruti'), 'and one can be deleted', await kept());
  } finally { site.close(); }
  return u;
};

/**
 * A song of the online library in the phone apps. incompetech.com does not let pages read its files (it sends no permission for that, and calls them
 * "application/octet-stream"), so there the phone's own downloader fetches them, piece by piece. This plays what Capacitor's downloader answers.
 */
FLOWS.fetched = async () => {
  const u = await phone('fetched'), { page, check } = u, mp3 = readFileSync(c.at('song.mp3'));
  await page.addInitScript((b64) => {
    const none = async () => ({}), all = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0)), asked = (window.asked = []);
    // `odd`: what the site does with the other songs. Nothing: it does not have them. 'slow': a piece only comes when `come` is called. 'star': it does not say how long the file is,
    // 'bare': it says nothing about the piece at all. 'again': it sends the first piece, whichever is asked for. 'whole': after the first piece it sends the whole file
    window.net = { there: true, odd: '' };
    window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', convertFileSrc: (x) => x, Plugins: {
      Kathrika: { tick: none, awake: none, leave: none, given: async () => ({ files: [] }), addListener: () => {}, messages: none, working: none, ends: async () => ({ ends: [] }) },
      // as HttpRequestHandler.java answers: the status, the headers, and the bytes in base64 with a line break every 76 letters. This site gives 64 KB at most at a time
      CapacitorHttp: { get: async ({ url, headers, responseType }) => {
        const odd = url.endsWith('Carefree.mp3') ? '' : window.net.odd || 'none';
        asked.push({ url, range: headers?.Range, responseType });
        if (!window.net.there) throw new Error('Unable to resolve host');
        if (odd === 'none') return { status: 404, url, headers: { 'Content-Type': 'text/html' }, data: '' };
        if (odd === 'slow') await new Promise((ok) => { window.net.come = ok; });
        const range = /bytes=(\d+)-(\d+)/.exec(headers?.Range ?? ''), m = odd === 'whole' && +range?.[1] ? null : range, from = m && odd !== 'again' ? +m[1] : 0, to = m ? Math.min(+m[2], from + 65535, all.length - 1) : all.length - 1, part = all.subarray(from, to + 1);
        let s = ''; for (let i = 0; i < part.length; i += 8192) s += String.fromCharCode(...part.subarray(i, i + 8192));
        return { status: m ? 206 : 200, url, headers: { 'Content-Type': 'application/octet-stream', 'Accept-Ranges': 'bytes', ...(m && odd !== 'bare' ? { 'Content-Range': `bytes ${from}-${to}/${odd === 'star' ? '*' : all.length}` } : {}) }, data: btoa(s).replace(/(.{76})/g, '$1\n') };
      } },
    } };
  }, mp3.toString('base64'));
  // the page itself may not read the file, as on the real site: no permission, and not called sound
  await page.route('https://incompetech.com/**', (r) => { const part = /bytes=(\d+)-(\d*)/.exec(r.request().headers().range ?? ''), from = +(part?.[1] ?? 0), to = part?.[2] ? +part[2] : mp3.length - 1, body = mp3.subarray(from, to + 1); return r.fulfill({ status: part ? 206 : 200, contentType: 'application/octet-stream', headers: { 'access-control-allow-origin': 'https://example.com', 'accept-ranges': 'bytes', 'content-length': String(body.length), ...(part ? { 'content-range': `bytes ${from}-${to}/${mp3.length}` } : {}) }, body }); }); // without that header the test tool would add a permission by itself
  const row = (name) => page.locator('.snd', { has: page.locator(`b:text-is("${name}")`) }), asked = () => page.evaluate(() => window.asked.splice(0));
  await u.start(['count.mp4']); await u.tool('Sound'); await u.tab('Happy'); await row('Carefree').waitFor();
  await row('Carefree').locator('.add').click(); await u.until((S) => S.project.value.audio.length === 1, undefined, 30000); await u.wait(300); await u.shot('added');
  const p = await u.project(), a = await u.S(async (S, id) => { const A = await import('/src/engine/media/assets.ts'), x = A.assetOf(id), b = await A.blobOf(id); return { mime: x.mime, size: b.size, type: b.type, by: x.credit?.by, lic: x.credit?.lic }; }, p.audio[0].asset), l = await asked();
  check(p.audio[0].name === 'Carefree' && near(p.audio[0].dur, 12, 0.1), 'a song that pages may not read comes through the phone\'s own downloader', `${p.audio[0].name}, ${p.audio[0].dur.toFixed(1)} s`);
  check(a.size === mp3.length && l.length === Math.ceil(mp3.length / 65536) && l.every((x, i) => x.range === `bytes=${i * 65536}-${i * 65536 + (2 << 20) - 1}` && x.responseType === 'blob'), 'piece by piece, every byte of it once', `${a.size} of ${mp3.length} bytes in ${l.length} pieces`);
  check(a.mime === 'audio/mpeg' && a.type === 'audio/mpeg' && a.by === 'Kevin MacLeod' && a.lic === 'CC BY 4.0', 'it is kept as sound, with the name of its maker', JSON.stringify(a));
  // a second one that is not there, and one while the phone has no network
  const again = async () => { for (let i = 0; i < 40 && await page.locator('.toast').count(); i++) { await u.S((S) => S.hush()); await u.wait(150); } await u.none(); await u.tool('Sound'); await u.tab('Happy'); await row('Carefree').waitFor(); };
  await again();
  const name = await page.locator('.songs-n ~ .snd b').nth(1).innerText();
  await row(name).locator('.add').click(); await page.waitForSelector('.toast');
  check(/could not be loaded/.test(await page.locator('.toast').innerText()) && (await u.project()).audio.length === 1, 'a song that is not there any more is said so', `${name}: ${await page.locator('.toast').innerText()}`);
  // A piece that is long on its way. The phone's downloader cannot be stopped, but whoever taps "Cancel" does not have to wait for it
  const site = async (odd) => { await again(); await asked(); await page.evaluate((odd) => { window.net.odd = odd; }, odd); };
  await site('slow');
  await row(name).locator('.add').click(); await page.waitForFunction(() => window.net.come); await u.shot('on-its-way');
  await u.press('Cancel', page.locator('.box.busy'));
  const shut = await u.count('.box.busy', 0);
  await page.evaluate(() => window.net.come()); await u.wait(500);
  check(shut && (await asked()).length === 1 && (await u.project()).audio.length === 1 && !(await page.locator('.toast').count()), '"Cancel" ends it while a piece is still on its way, and nothing more is asked for');
  // a site that does not say how long the file is or which piece it sends, and one that sends the first piece again: what came is no song, and is not kept as one
  for (const [odd, pieces] of [['star', 1], ['bare', 1], ['again', 2]]) {
    await site(odd);
    await row(name).locator('.add').click(); await page.waitForSelector('.toast');
    check(/could not be loaded/.test(await page.locator('.toast').innerText()) && (await u.project()).audio.length === 1 && (await asked()).length === pieces, `pieces that do not make up the song are not kept as the song (${odd})`, await page.locator('.toast').innerText());
  }
  // and one that sends the whole file in place of the second piece: that file is the song, not the first piece with the file behind it
  await site('whole');
  const third = await page.locator('.songs-n ~ .snd b').nth(2).innerText();
  await row(third).locator('.add').click(); await u.until((S, name) => S.project.value.audio.some((i) => i.name === name), third, 30000); await u.wait(300);
  const whole = await u.S(async (S, name) => { const A = await import('/src/engine/media/assets.ts'), x = S.project.value.audio.find((i) => i.name === name); return { dur: x.dur, size: (await A.blobOf(x.asset)).size }; }, third);
  check(whole.size === mp3.length && near(whole.dur, 12, 0.1) && (await asked()).length === 2, 'a whole file that comes in place of a piece is the song', `${third}: ${whole.size} of ${mp3.length} bytes, ${whole.dur.toFixed(1)} s`);
  await u.press('Undo');
  await again();
  await page.evaluate(() => { window.net.there = false; }); await page.route('https://incompetech.com/**', (r) => r.abort('internetdisconnected'));
  await row(name).locator('.add').click(); await page.waitForSelector('.toast');
  check(/needs the internet/.test(await page.locator('.toast').innerText()) && (await u.project()).audio.length === 1, 'and without a network it says that it needs the internet', await page.locator('.toast').innerText());
  for (let i = 0; i < 40 && await page.locator('.toast').count(); i++) { await u.S((S) => S.hush()); await u.wait(150); }
  // Where photos and videos come from. The Android app takes them from the phone's gallery, and is told by a word after the kinds when somebody wants
  // the file browser or Android's own picker (FilePicker.java)
  const asks = async (act) => { const [f] = await Promise.all([page.waitForEvent('filechooser'), act()]), a = await f.element().evaluate((e) => `${e.accept}${e.multiple ? ' (several)' : ''}`); await f.setFiles([]); await u.wait(200); return a; };
  await u.none(); await page.locator('.plus').first().click(); await page.waitForSelector('.sheet .from'); await u.shot('from');
  const names = await page.locator('.sheet .from .btn').allInnerTexts(), fits = await page.locator('.sheet .from .btn').evaluateAll((l) => l.every((e) => e.scrollWidth <= e.clientWidth + 1 && e.getBoundingClientRect().right <= innerWidth));
  check(names.join() === 'Gallery,Files,Camera' && fits, 'the Android app offers the gallery, the file browser and the camera', names.join());
  const gallery = await asks(() => page.locator('.sheet .from .btn').nth(0).click()), files = await asks(() => page.locator('.sheet .from .btn').nth(1).click());
  check(gallery === 'image/*,video/* (several)' && files === 'image/*,video/*,.files (several)', 'and tells the phone which of the two is wanted', `${gallery} | ${files}`);
  await page.locator('.top .ib').first().click(); await page.waitForSelector('.hero'); await u.press('Settings'); await page.waitForSelector('.page.set');
  await page.locator('.seg button', { hasText: 'Android\'s picker' }).click(); await u.wait(200); await u.shot('setting');
  check(await page.locator('.seg', { hasText: 'Android\'s picker' }).locator('button').evaluateAll((l) => l.length === 2 && l.every((e) => e.scrollWidth <= e.clientWidth + 1)), 'both choices can be read in full');
  await page.goBack(); await page.waitForSelector('.hero');
  check(await asks(() => page.click('.hero')) === 'image/*,video/*,.picker (several)', 'who likes Android\'s own picker better gets it, after saying so in the settings');
  await u.S((S) => S.setPref({ from: 'gallery' }));
  check(await asks(() => page.click('.hero')) === 'image/*,video/* (several)', 'and the gallery again afterwards');
  // Some galleries hand over one file a visit, too few for a collage or a split screen. The app says then where several can be taken
  const one = async () => { await u.wait(700); const said = await page.locator('.toast').count() ? await page.locator('.toast').innerText() : ''; for (let i = 0; i < 80 && await page.locator('.toast').count(); i++) { await u.S((S) => S.hush()); await u.wait(150); } return said; };
  await u.files(['photo.jpg'], () => u.press('Collage')); await page.waitForSelector('.ed');
  let said = await one();
  check(/^This needs two or more files.* choose "Android's picker" in the settings\.$/.test(said) && !(await u.project()).collage, 'a collage that gets one file says that it needs more, and where several can be taken', said || 'not a word');
  await u.back(); await u.S((S) => S.setPref({ from: 'android' }));
  await u.files(['photo.jpg'], () => u.press('Collage')); await page.waitForSelector('.ed');
  said = await one();
  check(said === '', 'and nothing of the kind with Android\'s picker, which takes several', said);
  await u.back(); await u.S((S) => S.setPref({ from: 'gallery' }));
  await u.files(['count.mp4'], () => page.click('.hero')); await page.waitForSelector('.ed .it.m'); await u.wait(400);
  await u.files(['phone.mov'], () => u.tool('Split screen')); await u.until((S) => S.project.value.main.length === 2);
  said = await one();
  check(/^This needs two or more files.* choose "Android's picker" in the settings\.$/.test(said), 'a split screen that gets one file says the same', said || 'not a word');
  await u.back();
  // Galleries of some phones hand a file over without an ending to its name and without a kind. The app looks into the file then
  const bare = (file, name) => ({ name, mimeType: '', buffer: readFileSync(c.at(file)) });
  await u.files([bare('count.mp4', '1000012345'), bare('photo.jpg', 'IMG-20261223-WA0007'), bare('phone.mov', 'trim.3F2A61C4')], () => page.click('.hero'));
  await page.waitForSelector('.ed .it.m', { timeout: 30000 }); await u.wait(1200); await u.shot('bare');
  const came = await u.S(async (S) => { const { assetOf } = await import('/src/engine/media/assets.ts'); return S.project.value.main.map((i) => { const a = assetOf(i.asset); return `${a.name}: ${a.kind} ${a.mime} ${a.w}x${a.h}`; }); });
  check(came.length === 3 && /^1000012345: video video\/mp4 1280x720$/.test(came[0]) && /^IMG-20261223-WA0007: image image\/jpeg \d+x\d+$/.test(came[1]) && /^trim\.3F2A61C4: video video\/quicktime \d+x\d+$/.test(came[2]),
    'a video and a photo that come without an ending to their names and without a kind are opened all the same', came.join(' | ') || await page.locator('.toast').innerText().catch(() => 'nothing came'));
  u.errors = u.errors.filter((e) => !/CORS|ERR_FAILED|ERR_INTERNET|net::|NetError/.test(e)); // the refusals above
  return u;
};

FLOWS.photo = async () => {
  const u = await phone('photo', 'iPhone 14'), { page, check } = u, size = (f) => { const { width, height } = JSON.parse(probe(f, '-show_streams')).streams[0]; return `${width}x${height}`; };
  await u.home(); await u.files(['photo.jpg'], () => u.press('Photo editor')); await page.waitForSelector('.ed.photo'); await u.wait(700);
  await u.tool('Text'); await u.tab('Phone keyboard'); await page.locator('.sheet textarea').fill('ഓണാശംസകൾ'); await u.done(); await u.none(); await u.shot('photo');
  let f = await u.export('jpg.jpg', async () => { await u.shot('photo-export'); });
  check(size(f.file) === '1500x1000' && f.name.endsWith('.jpg'), 'a photo comes out in its own size', size(f.file));
  await page.locator('.xp-b .tx').click(); await u.wait(200); await page.locator('.xp .seg button', { hasText: /^PNG$/ }).click(); await page.locator('.xp-f .btn.pri').click(); await page.waitForSelector('.xp-a');
  f = await u.saved(() => page.locator('.xp-a .btn.pri').click(), 'png.png');
  check(size(f.file) === '1500x1000' && readFileSync(f.file).subarray(1, 4).toString() === 'PNG', 'also as PNG', size(f.file));
  await u.shut();
  await u.home(); await u.files(['photo.jpg', 'count.mp4', 'phone.mov'], () => u.press('Collage')); await page.waitForSelector('.ed'); await u.wait(1200); await u.shot('collage');
  let p = await u.project();
  check(!!p.collage && p.layers.filter((l) => l.cell !== undefined).length + p.main.filter((l) => l.cell !== undefined).length === 3, 'a collage of a photo and two videos', p.collage?.id);
  await u.S(async (S) => { const q = S.project.value; S.panel.value = null; S.sel.value = [...q.main, ...q.layers].find((l) => l.cell !== undefined).id; await new Promise((r) => setTimeout(r, 250)); });
  const cell = await page.evaluate(DELETE_AT);
  check(!cell, 'Delete is there without a swipe for a cell of a collage', cell);
  await u.S((S) => { S.sel.value = null; });
  await u.home(); await u.files(['photo.jpg', 'count.mp4', 'phone.mov'], () => u.press('Beat video')); await page.waitForSelector('.ed .it.m', { timeout: 40000 }); await u.wait(900); await u.shot('beat');
  p = await u.project();
  check(!!p.beat && p.main.length >= 3 && p.audio.length === 1, 'a beat video', `${p.main.length} clips on ${p.audio[0]?.asset}`);
  await u.home(); await u.files(['photo.jpg', 'count.mp4'], () => u.press('Slideshow')); await page.waitForSelector('.ed .it.m'); await u.wait(600);
  p = await u.project();
  check(p.main.length === 2 && !!p.main[0].trans, 'a slideshow with transitions', p.main[0].trans?.id);
  // own canvas size, background for one clip and for all
  await u.none(); await u.tool('Canvas'); await u.wait(300); await page.locator('.ratios button').first().click(); await u.wait(400); await u.shot('canvas');
  await page.locator('.ratios button', { hasText: 'Own size' }).click(); await page.waitForSelector('.box'); await page.locator('.box input').fill('1000 x 700'); await page.locator('.box .btn.pri').click(); await u.wait(400);
  p = await u.project();
  check(p.w === 1000 && p.h === 700, 'an own canvas size', `${p.w}x${p.h}`);
  await u.none(); await u.tool('Background'); await u.wait(300); await u.tab('Colour'); await page.locator('.sheet .sw').nth(4).click(); await u.wait(200); await u.shot('background');
  check(!!(await u.project()).bg, 'a background', JSON.stringify((await u.project()).bg));
  await u.none(); await u.clip(0); await u.tool('Adjust');
  const auto = async (w, h) => { await u.S((S, [w, h]) => S.edit((q) => ({ ...q, w, h, bg: { t: 'color', c: '#000000' } })), [w, h]); await u.wait(500); await u.press('Auto', page.locator('.sheet')); return (await u.project()).main[0].adj ?? {}; }, full = await auto(1500, 1000), bars = await auto(1000, 2000);
  await u.S(async (S) => { const { combine } = await import('/src/engine/ops.ts'), q = S.project.value, r = combine({ ...q, main: q.main.map((m) => ({ ...m, adj: undefined })) }, [q.main[0].id]); S.edit(r.p); S.sel.value = r.id; });
  const within = await auto(1000, 2000);
  check(Object.keys(full).length > 2 && [bars, within].every((a) => Object.keys({ ...full, ...a }).every((k) => near(full[k] ?? 0, a[k] ?? 0, 3))), 'colours are set by themselves for the clip, not for the bars beside it, also when it is combined with them', JSON.stringify([full, bars, within])); await u.shot('auto-colour');
  // the colours of another picture, on a clip that has a filter and sliders of its own
  writeFileSync(c.at('amber.png'), Buffer.from(await page.evaluate(() => { const c = Object.assign(document.createElement('canvas'), { width: 90, height: 60 }), g = c.getContext('2d'); g.fillStyle = 'rgb(176,128,64)'; g.fillRect(0, 0, 90, 60); return c.toDataURL('image/png').split(',')[1]; }), 'base64'));
  await u.S((S) => S.edit((q) => ({ ...q, main: q.main.map((m) => ({ ...m, adj: { exp: 45, con: 30, vig: 80 }, filter: { id: 'warm', amt: 0.7 } })) }))); await u.tab('LUT');
  await u.files(['amber.png'], () => u.press('Match', page.locator('.sheet'))); await u.until((S) => S.project.value.main[0].lut); await u.wait(400);
  const drawn = await u.S(async (S) => { const { lutOf: lut } = await import('/src/engine/media/assets.ts'), pl = S.thePlayer(), r = pl.comp.pixels(S.project.value, 0.5, pl.frames.provider, { lut }, 200), k = (Math.floor(r.h / 2) * r.w + Math.floor(r.w / 2)) * 4; return [...r.px.slice(k, k + 3)]; });
  check(near(drawn[0], 176, 8) && near(drawn[1], 128, 8) && near(drawn[2], 64, 8), 'a clip takes on the colours of a picture, with a filter and sliders of its own too', drawn.join(' ')); await u.shot('match');
  return u;
};

/* ---- templates, favourites, and Malayalam outside of videos */
FLOWS.templates = async () => {
  const u = await phone('templates', 'iPhone 14', 'ml'), { page, check } = u;
  await u.home(); await u.wait(600); await u.shot('home');
  await page.locator('section h2 .tx').first().click(); await page.waitForSelector('.tgrid .tcard'); const t0 = Date.now(); await u.wait(700); await u.shot('gallery');
  await u.hold(page.locator('.tgrid .tcard').nth(1)); check(await page.locator('.tgrid .tcard').nth(1).locator('.cell-s').count() === 1, 'press and hold keeps a template as favourite');
  { // a phone that is busy when the finger comes down
    const b = await page.locator('.tgrid .tcard').nth(2).boundingBox(), stars = () => page.locator('.tgrid .tcard').nth(2).locator('.cell-s').count(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.evaluate(() => { setTimeout(() => { for (const t = performance.now(); performance.now() - t < 550;); }, 20); }); await u.wait(60);
    const down = page.mouse.down(); await u.wait(620); await Promise.all([down, page.mouse.up()]); await u.wait(400);
    check(await stars() === 1 && await page.locator('.tgrid').count() === 1, 'also when the phone was busy just then'); if (await stars()) { await u.hold(page.locator('.tgrid .tcard').nth(2)); }
  }
  { // the menu key asks for the same as a finger that stays: as often as it is pressed, once when it is held down, and also right after a finger
    const card = page.locator('.tgrid .tcard').nth(2), l = [], see = async () => { await u.wait(150); l.push(await card.locator('.cell-s').count()); }; await card.focus();
    for (let k = 0; k < 3; k++) { await page.keyboard.press('ContextMenu'); await see(); } for (let k = 0; k < 4; k++) await page.keyboard.down('ContextMenu'); await page.keyboard.up('ContextMenu'); await see();
    check(l.join() === '1,0,1,0' && await page.locator('.tgrid').count() === 1, 'and so does the menu key, each time it is pressed', l.join());
  }
  await page.locator('.page .shf .chips button').first().click(); await u.wait(400); check(await page.locator('.tgrid .tcard').count() === 1, 'favourites have their own list');
  await page.locator('.tgrid .tcard').first().click(); await page.waitForSelector('.tview'); await u.wait(1500); await u.shot('preview');
  const play = await u.S((S) => S.thePlayer().time.value);
  check(play > 0.2, 'the preview plays', `${play.toFixed(1)}s after ${Date.now() - t0} ms`);
  const slots = await page.locator('.tview footer .tx').count(), places = slots ? await page.locator('.tview .hint').innerText() : '';
  if (slots) {
    const [f] = await Promise.all([page.waitForEvent('filechooser'), page.locator('.tview .btn.pri').click()]);
    check(f.isMultiple() === /·\s*\d/.test(places), 'a template asks for one file when it has room for one, and for several when it has more', `${places}: ${f.isMultiple()}`); // others would be lost without a word
    await f.setFiles((f.isMultiple() ? ['count.mp4', 'photo.jpg'] : ['count.mp4']).map((x) => c.at(x)));
  } else await page.locator('.tview .btn.pri').click();
  await page.waitForSelector('.ed .tl'); await u.wait(900); await u.shot('filled');
  const p = await u.project(), own = [...p.main, ...p.layers].filter((m) => m.kind === 'media' && !m.asset.includes(':'));
  check(!slots || own.length > 0, 'own clips fill the places', `${p.name}: ${own.length}`);
  await u.back();
  await page.locator('.quick button').nth(7).click(); await u.wait(300);
  await page.locator('textarea').first().fill('കേരളം'); await u.wait(150); const code = await page.locator('textarea').nth(1).inputValue(); await u.shot('fml');
  check(code === 'tIcfw', 'Malayalam to FML code', code);
  await page.locator('textarea').first().fill('tIcfw'); await u.wait(150); check(await page.locator('textarea').nth(1).inputValue() === 'കേരളം', 'and back');
  await page.locator('.top .ib').first().click(); await page.locator('.quick button').nth(8).click(); await u.wait(300); await u.shot('fonts');
  await page.locator('.top .ib').first().click(); await page.locator('.quick button').nth(9).click(); await u.wait(500); await u.shot('settings');
  return u;
};

/* ---- speaking over the film, and hearing a voice before choosing it */
FLOWS.voice = async () => {
  const u = await phone('voice'), { page, check } = u;
  await u.start(['count.mp4']);
  // a microphone that needs a moment, and is counted
  await page.evaluate(() => {
    const m = navigator.mediaDevices, ask = m.getUserMedia.bind(m);
    window.mics = []; m.getUserMedia = async (o) => { await new Promise((f) => setTimeout(f, 400)); const s = await ask(o); window.mics.push(s); return s; };
  });
  const open = async () => { await u.none(); await u.tool('Sound'); await u.tab('Record'); await page.waitForSelector('.rec button'); }, red = () => page.locator('.rec button').click(), live = () => page.evaluate(() => window.mics.filter((s) => s.active).length);
  const on = () => page.waitForSelector('.rec button.on'), kept = (n) => u.until((S, n) => S.project.value.audio.length === n, n, 20000).then(() => u.project()).then((p) => p.audio[n - 1]);
  const clock = () => page.evaluate(() => performance.now() / 1000);
  await u.seek(1); await open(); const t0 = await clock(); await red(); await page.waitForTimeout(120); await red(); await on(); await u.wait(1700); await u.shot('recording');
  const two = await page.evaluate(() => window.mics.length);
  await u.done(); const long = await clock() - t0; let a = await kept(1); // "Done" in place of the red button: they have said everything
  const pl = await u.S((S) => { const pl = S.thePlayer(); return { hush: pl.hush, on: pl.playing.value }; });
  check(two === 1 && a.dur > 0.9 && a.dur < long && near(a.start, 1, 0.05) && !pl.hush && !pl.on && await live() === 0, 'a voice is kept when its screen is closed with Done, two taps start one recorder', `${two} started, ${a.dur.toFixed(2)} of ${long.toFixed(2)} s from ${a.start.toFixed(2)}, in ${a.in.toFixed(2)}`);
  await u.S((S) => { S.thePlayer().seek(2); }); await open(); await red(); await u.done(); await u.wait(900);
  check(await live() === 0 && !(await u.S((S) => S.thePlayer().hush)) && (await u.project()).audio.length === 1, 'closed before the microphone was there: it goes off, and the film has its sound');
  await open(); await red(); await on(); await u.wait(1500); await page.evaluate(() => window.mics.at(-1).getTracks().forEach((t) => t.stop())); a = await kept(2);
  check(a.dur > 0.8 && /microphone has stopped/.test(await page.locator('.toast').textContent()) && await page.locator('.rec').count() === 0, 'a microphone that is pulled out: what was said is kept, and the app says so', `${a.dur.toFixed(2)} s`);
  // while somebody speaks: the arrow at the top and the phone's own button, and the film is stopped. Each ends the voice, and it is in the film
  await u.S((S) => { S.edit((p) => ({ ...p, audio: [] })); });
  const ways = { arrow: () => u.press('Back'), 'the phone goes back twice': async () => { await page.goBack(); await page.waitForFunction(() => history.state?.k === 1); await page.goBack(); }, pause: () => page.locator('.tp .play').click() }, ends = []; let n = 0;
  for (const [name, way] of Object.entries(ways)) {
    await u.seek(1); await open(); await red(); await on(); await u.wait(1200);
    await u.S((S) => { const pl = S.thePlayer(), f = () => { window.left ??= pl.time.peek(); }; window.left = undefined; for (const k of ['pointerup', 'popstate']) window.addEventListener(k, f, { capture: true, once: true }); }); // the line in the moment when the page is told, which may be a good while after it was asked for here
    await way(); a = await kept(++n); await u.wait(300); const line = await page.evaluate(() => window.left);
    const at = await u.S((S) => ({ screen: S.screen.value, plays: S.thePlayer().playing.value })); ends.push([name, a.start + a.dur - line, at.screen === 'edit' && !at.plays && await live() === 0 && await page.locator('.rec').count() === 0]);
  }
  check(ends.every(([, d, ok]) => ok && Math.abs(d) < 0.35), 'who leaves or stops the film while speaking has the voice in the film', ends.map(([w, d, ok]) => `${w}: ends ${d.toFixed(2)} s from the line${ok ? '' : ', NOT RIGHT'}`).join('; '));
  await u.S((S) => { S.edit((p) => ({ ...p, audio: [p.audio[0], p.audio[1]] })); });
  // a phone that says yes to a kind of sound and then writes nothing of it
  await page.evaluate(() => { const Real = MediaRecorder; let first = ''; window.MediaRecorder = class extends Real { constructor(s, o) { super(s, o); first ||= o.mimeType; this.dumb = o.mimeType === first; window.dumb = first; } set ondataavailable(f) { super.ondataavailable = this.dumb ? null : f; } }; });
  await open(); await red(); await on(); await u.wait(1700); await red(); a = await kept(3);
  check(a.dur > 0.9, 'nothing is lost when a recorder writes nothing', `${await page.evaluate(() => window.dumb)}: ${a.dur.toFixed(2)} s`);
  // where a voice lies: the microphone hears a short tone at the moment when the picture of second T is on the screen, and there it has to be heard in the film
  const tone = async (T, out, play) => {
    await u.none(); await u.S((S) => S.edit((p) => ({ ...p, audio: [] }))); await u.seek(1); await open();
    await page.evaluate(async (out) => {
      const S = await import('/src/ui/state.ts'), pl = S.thePlayer(), c = new AudioContext(), to = c.createMediaStreamDestination(), quiet = c.createConstantSource(); await c.resume(); window.mouth = [c, to];
      quiet.offset.value = 0; quiet.connect(to); quiet.start(); // a microphone goes on where nothing is said, this one would give nothing at all
      window.real ??= navigator.mediaDevices.getUserMedia; navigator.mediaDevices.getUserMedia = async () => { await new Promise((f) => setTimeout(f, 300)); return to.stream; };
      pl.wake(); Object.defineProperty(pl.ctx, 'outputLatency', { configurable: true, get: () => out });
    }, out);
    if (play) { await page.locator('.tp .play').click(); await u.wait(700); }
    await red(); await on(); await u.S((S, T) => new Promise((done) => {
      const pl = S.thePlayer(), [c, to] = window.mouth, f = () => { if (pl.time.peek() < T || !pl.playing.peek()) return requestAnimationFrame(f); const o = c.createOscillator(); o.frequency.value = 900; o.connect(to); o.start(); o.stop(c.currentTime + 0.06); window.said = pl.time.peek(); done(); }; f();
    }), T);
    await u.wait(500); await red(); const v = await kept(1);
    return page.evaluate(async ([id, start, from]) => { const { ensurePcm } = await import('/src/engine/audio/pcm.ts'), p = await ensurePcm(id), s = p.ch[0], k = s.findIndex((x) => Math.abs(x * (p.gain ?? 1)) > 3000); void window.mouth[0].close(); return Math.round((start + k / p.sr - from - window.said) * 1000); }, [v.asset, v.start, v.in]);
  };
  // where a computer has much else to do the tone itself comes late now and then: a voice that seems to lie wrong is spoken up to twice more. One that really does lie wrong does so every time
  const lies = [], room = process.env.CI ? 90 : 40; for (const [out, play] of [[0.03, false], [0.03, true], [0.25, false], [0.25, true]]) { let ms = await tone(3, out, play); for (let k = 0; k < 2 && Math.abs(ms) >= room; k++) ms = await tone(3, out, play); lies.push([`${out} s${play ? ', the film plays' : ''}`, ms]); }
  check(lies.every(([, ms]) => Math.abs(ms) < room), 'a voice lies where it was spoken, also with wireless earphones and when the film was playing already', lies.map(([n, ms]) => `${n}: ${ms} ms`).join('; '));
  await page.evaluate(() => { navigator.mediaDevices.getUserMedia = window.real; });
  await u.none(); await u.S((S) => S.edit((p) => ({ ...p, audio: [] }))); await u.seek(1); await open(); await red(); await on(); await u.wait(900); await red(); a = await kept(1);
  // a voice is played once it is ready, not before
  await u.none(); await u.S((S, id) => { S.sel.value = id; }, a.id); await u.wait(200); await u.tool('Voice');
  await u.S((S, id) => { const pl = S.thePlayer(); window.began = []; pl.playing.subscribe((v) => { if (v) window.began.push(pl.heard(id)); }); }, a.id);
  await page.locator('.sheet .grid .cell').nth(3).click(); await u.until(() => window.began.length > 0, undefined, 20000);
  check((await page.evaluate(() => window.began)).join() === 'true' && !!(await u.project()).audio[0].voice, 'a voice is tried out when its sound is ready'); await u.S((S) => S.thePlayer().pause()); await u.none();
  // the end of the last clip, with the line at the end of the film
  const cdp = await u.ctx.newCDPSession(page), touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  await u.S((S) => { S.edit((p) => ({ ...p, audio: [] })); S.pps.value = 80; }); const was = (await u.project()).main[0].dur;
  await u.seek(was); await u.S((S) => { S.sel.value = S.project.value.main[0].id; }); await u.wait(300);
  const h = await page.locator('.it.m.on .h.r').first().boundingBox(), x = h.x + h.width / 2, y = h.y + h.height / 2;
  await touch('touchStart', [[x, y]]); for (let k = 1; k <= 12; k++) { await touch('touchMove', [[x - k * 5, y]]); await u.wait(30); }
  const under = await page.locator('.it.m.on .h.r').first().boundingBox(); await touch('touchEnd', []); await u.wait(400);
  const now = (await u.project()).main[0].dur, line = await u.S((S) => ({ t: S.thePlayer().time.value, at: document.querySelector('.tl-s').scrollLeft / S.pps.value }));
  check(near(was - now, 0.75, 0.13) && Math.abs(under.x - (h.x - 60)) < 10 && near(line.t, now, 0.05) && near(line.at, now, 0.05), 'the end of the last clip follows the finger', `${was.toFixed(2)} to ${now.toFixed(2)} s for 60 px at 80 px a second, the line at ${line.t.toFixed(2)}`); await u.shot('shorter');
  return u;
};

/* ---- fingers on the picture and the timeline */
FLOWS.touch = async () => {
  const u = await phone('touch'), { page, check } = u, box = (q) => page.locator(q).first().boundingBox();
  await u.start(['count.mp4', 'phone.mov', 'photo.jpg']);
  const cdp = await u.ctx.newCDPSession(page), touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  const drag = async (a, b, steps = 8) => { await touch('touchStart', [a]); for (let k = 1; k <= steps; k++) { await touch('touchMove', [[a[0] + ((b[0] - a[0]) * k) / steps, a[1] + ((b[1] - a[1]) * k) / steps]]); await u.wait(16); } await touch('touchEnd', []); await u.wait(300); };
  // sliding the timeline moves the line
  const tl = await box('.tl-s'), y = tl.y + 60, w = tl.width;
  await drag([w * 0.8, y + 150], [w * 0.3, y + 150]); await u.wait(700);
  const t = await u.S((S) => S.thePlayer().time.value);
  check(t > 1, 'sliding the timeline moves the line', `${t.toFixed(2)}s`);
  // two fingers make the timeline longer
  const k0 = await u.S((S) => S.pps.value);
  await touch('touchStart', [[w * 0.4, y + 120], [w * 0.6, y + 120]]); for (let k = 1; k <= 8; k++) { await touch('touchMove', [[w * (0.4 - k * 0.03), y + 120], [w * (0.6 + k * 0.03), y + 120]]); await u.wait(20); } await touch('touchEnd', []); await u.wait(300);
  const k1 = await u.S((S) => S.pps.value);
  check(k1 > k0 * 1.5, 'two fingers zoom the timeline', `${k0} to ${k1.toFixed(0)}`);
  await u.S((S) => { S.pps.value = 60; }); await u.seek(1);
  // a tap while the timeline still glides after a flick. Chrome keeps that one to itself
  // with its own times: the browser reckons from them how fast the finger was
  const flick = async (from = [w * 0.85, y + 150], by = [-12, 0]) => { const t = Date.now() - 80, at = (ms, type, k) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: k < 0 ? [] : [{ x: from[0] + k * by[0], y: from[1] + k * by[1], id: 0 }], timestamp: (t + ms) / 1000 }); await at(0, 'touchStart', 0); for (let k = 1; k <= 8; k++) await at(k * 8, 'touchMove', k); await at(66, 'touchEnd', -1); };
  /** Flicks, and says a moment later whether something glides: whether it moves once more. On a slow computer that may take longer than a picture should. */
  const glides = async (...a) => { await flick(...a); await u.wait(150); return page.evaluate(() => new Promise((ok) => { const end = (yes) => { removeEventListener('scroll', on, true); ok(yes); }, on = () => end(true); addEventListener('scroll', on, true); setTimeout(end, 400, false); })); };
  await page.evaluate(() => { window.heard = []; document.addEventListener('click', (e) => { const b = e.target.closest('button,.it'); window.heard.push(b?.getAttribute('aria-label') ?? b?.textContent ?? ''); }, true); });
  const tap = async (q) => { const b = await box(q), p = [[b.x + b.width / 2, b.y + b.height / 2]]; await touch('touchStart', p); await u.wait(50); await touch('touchEnd', []); };
  {
    /** Whether the film plays, where it is, and where the line stands in the timeline. */
    const now = () => u.S((S) => { const pl = S.thePlayer(); return [pl.playing.value, pl.time.value, document.querySelector('.tl-s').scrollLeft / S.pps.value]; });
    /** What the page has heard of, and what `now` says a moment later and once more, after a flick and a tap on something while it glides, or after the tap alone. A slow computer may need a second and more until a film goes on. */
    const after = async (q, still = true) => {
      const from = await u.S((S) => { window.heard = []; return S.thePlayer().time.value; }); let moved = false;
      if (still) moved = await glides();
      await tap(q); await u.wait(400); const one = await now(); if (one[0]) await u.until((S, t) => S.thePlayer().time.value > t + 0.3, one[1], 6000).catch(() => {}); else await u.wait(500);
      return { from, moved, one, two: await now(), heard: await page.evaluate(() => window.heard) };
    };
    const p = await after('.tp .play'); check(p.moved && p.heard.join() === 'Play' && p.one[0] && p.two[0] && p.two[1] - p.one[1] > 0.3 && p.one[1] > p.from + 1.5 && near(p.two[2], p.two[1], 0.1), '"play" tapped while the timeline still glides after a flick plays, once', JSON.stringify(p));
    const s = await after('.tp .play', false); check(s.heard.join() === 'Pause' && !s.one[0] && !s.two[0], 'and stops with one tap while the film moves the timeline', JSON.stringify(s)); await u.seek(1);
    const l = await after('.tool:has(span:text-is("Sound"))'); check(l.moved && l.heard.join() === 'Sound' && await page.locator('.sheet').count() === 1, 'a tool opens that way too', JSON.stringify(l)); await u.shot('glide');
    // a field of a panel, while the row of kinds above it glides, and out of it again
    await page.locator('.shf .ib').click(); await u.wait(300); const at = () => page.evaluate(() => document.activeElement.type ?? ''), kinds = await box('.shf .chips'), into = async (q) => { const m = await glides([w * 0.85, kinds.y + kinds.height / 2]); await tap(q); await u.wait(400); return [m, await at()]; };
    await page.evaluate(() => document.activeElement.blur()); const f = await into('.find input'), o = await into('.sheet-t');
    check(f[0] && f[1] === 'search' && o[0] && o[1] !== 'search', 'and a finger goes into a field, and out of it', JSON.stringify([f, o])); await u.none(); await u.seek(1);
    const g = await after('[aria-label="Redo"]'); check(g.moved && !g.heard.length, 'a button that is switched off stays so', JSON.stringify(g)); await u.seek(1);
    const i = await after('.it.m'); check(i.moved && !i.heard.length && await u.S((S) => !S.sel.value) && near(i.one[1], i.two[1], 0.001), 'in the timeline itself a tap only stops it', JSON.stringify(i)); await u.none(); await u.seek(1);
  }
  // the button for one frame goes to the next cut when a finger stays on it, and one frame on with a key right after that
  { const b = page.getByRole('button', { name: 'One frame on' }), at = () => u.S((S) => S.thePlayer().time.value), l = []; await u.hold(b); l.push(await at()); await b.focus(); for (let k = 0; k < 2; k++) { await page.keyboard.press('Enter'); await u.wait(150); l.push(await at()); } await b.click(); await u.wait(150); l.push(await at());
    check(near(l[0], 6, 0.05) && l.slice(1).every((x, k) => near(x - l[k], 1 / 30, 0.012)), 'a key goes on by a frame also after a finger has held that button', l.map((x) => x.toFixed(3)).join(' ')); await u.seek(1); }
  // a finger moves text, two fingers turn and enlarge it
  await u.tool('Text'); await u.tab('Phone keyboard'); await page.locator('.sheet textarea').fill('കേരളം'); await u.done();
  const hd = await box('.hd'), cx = hd.x + hd.width / 2, cy = hd.y + hd.height / 2;
  await drag([cx, cy], [cx + 40, cy - 50]);
  let l = (await u.project()).layers[0];
  check(l.tf.x > 0.05 && l.tf.y < -0.05, 'a finger moves text', `${l.tf.x.toFixed(2)} ${l.tf.y.toFixed(2)}`);
  const h2 = await box('.hd'), x2 = h2.x + h2.width / 2, y2 = h2.y + h2.height / 2;
  await touch('touchStart', [[x2 - 30, y2], [x2 + 30, y2]]); for (let k = 1; k <= 10; k++) { const r = 30 + k * 4, a = (k * 3 * Math.PI) / 180; await touch('touchMove', [[x2 - r * Math.cos(a), y2 - r * Math.sin(a)], [x2 + r * Math.cos(a), y2 + r * Math.sin(a)]]); await u.wait(20); } await touch('touchEnd', []); await u.wait(300);
  l = (await u.project()).layers[0];
  check(l.tf.scale > 1.6 && near(l.tf.rot, 30, 6), 'two fingers enlarge and turn it', `${l.tf.scale.toFixed(2)}× ${l.tf.rot.toFixed(0)}°`); await u.shot('text');
  // the ends of a clip
  await u.none(); await u.clip(0); await u.wait(200);
  const r = await box('.it.m.on .h.l'); await drag([r.x + r.width / 2, r.y + 20], [r.x + r.width / 2 + 60, r.y + 20]);
  let p = await u.project();
  check(near(p.main[0].in, 1, 0.2) && near(p.main[0].dur, 5, 0.2), 'the edge of a clip trims it', `in ${p.main[0].in.toFixed(2)}, ${p.main[0].dur.toFixed(2)}s long`);
  // a locked layer stays, a hidden one is gone
  await u.none(); await u.S((S) => { S.sel.value = S.project.value.layers[0].id; }); await u.wait(200); await u.tool('Lock'); await u.none();
  const pv = await box('.pv-c'), px = pv.x + pv.width / 2, py = pv.y + pv.height / 2; await drag([px + 30, py - 40], [px - 60, py + 30]);
  p = await u.project();
  check(p.layers[0].lock && near(p.layers[0].tf.x, l.tf.x, 1e-6), 'a locked layer does not move');
  await u.S((S) => { S.sel.value = S.project.value.layers[0].id; }); await u.wait(200); await u.tool('Hide'); check((await u.project()).layers[0].off === true, 'a layer can be hidden'); await u.none();
  // reverse and freeze
  await u.seek(1); await u.clip(0); await u.tool('Freeze'); await u.until((S) => !S.busy.value && S.project.value.main.length === 5, undefined, 20000); check(true, 'freeze puts a still between two parts');
  await u.none(); await u.clip(2); const whole = JSON.stringify((await u.project()).main); await page.locator('.tool', { hasText: 'Reverse' }).first().click(); await u.until((S) => !!S.busy.value); await page.goBack(); await u.until((S) => !S.busy.value, undefined, 60000); await u.wait(200);
  check(await page.locator('.ed .it.m.on').count() === 1 && JSON.stringify((await u.project()).main) === whole, 'back while something is made stops that, and nothing under it');
  await u.none(); await u.clip(0); await u.tool('Reverse'); await u.wait(300); await u.until((S) => !S.busy.value, undefined, 60000); await u.wait(300);
  const rev = await u.S(async (S) => { const { assetOf } = await import('/src/engine/media/assets.ts'); return assetOf(S.project.value.main[0].asset)?.rev; }); check(!!rev, 'a clip can be turned round'); await u.shot('timeline');
  await u.none(); await u.S(async (S) => { const O = await import('/src/engine/ops.ts'), { TF0 } = await import('/src/engine/model.ts'); S.edit((p) => O.patch(p, p.main[0].id, (i) => ({ ...i, tf: { ...TF0 } }))); }); await u.seek(0.3); await u.wait(700);
  const back = (await u.project()).main[0], n = await u.S((S) => { const pl = S.thePlayer(), r = pl.comp.pixels(S.project.value, pl.time.value, pl.frames.provider, {}, 640); let n = 0; for (let b = 0; b < 8; b++) if (r.px[(Math.round((630 / 720) * r.h) * r.w + Math.round(((70 + b * 60) / 1280) * r.w)) * 4] > 128) n |= 1 << b; return n; });
  check(near(n / 30, rev.to - back.in - 0.3, 0.05), 'and is seen backwards', `${n} at ${(rev.to - back.in - 0.3).toFixed(2)} s of the clip`);
  // another file in its place: what is on the screen is what would be saved
  await u.clip(0); await u.tool('Replace'); await u.files(['phone.mov'], () => page.locator('.sheet .from .btn').first().click()); await u.until((S, was) => !S.busy.value && S.project.value.main[0].asset !== was, back.asset, 20000); await u.none(); await u.seek(0.3); await u.wait(700);
  const far = await u.S(async (S) => { const { exportFrame } = await import('/src/engine/export/export.ts'), pl = S.thePlayer(), p = S.project.value, t = pl.time.value, r = pl.comp.pixels(p, t, pl.frames.provider, {}, 320), g = new OffscreenCanvas(r.w, r.h).getContext('2d'); g.drawImage(await createImageBitmap(await exportFrame(p, t, 360)), 0, 0, r.w, r.h); return g.getImageData(0, 0, r.w, r.h).data.reduce((d, v, k) => d + (k % 4 < 3 ? Math.abs(v - r.px[k]) : 0), 0) / (r.w * r.h * 3); });
  check(far < 8, 'a clip put in its place is seen at once', far.toFixed(1)); await u.shot('replaced');
  // where the film is over its last picture is still there, and so is what lies in it
  const end = await u.S(async (S) => (await import('/src/engine/model.ts')).duration(S.project.value)), look = () => u.S((S) => ({ t: S.thePlayer().time.value, i: S.selected.value, on: S.panel.value?.id ?? '' }));
  await u.none(); await u.seek(end); await u.tool('Text'); await u.tab('Phone keyboard'); await page.locator('.sheet textarea').fill('ഓണം'); await u.done(); await u.none(); await u.wait(300);
  const mid = async () => { const q = await box('.pv-c'); return [q.x + q.width / 2, q.y + q.height / 2]; }, m0 = await mid(); await page.touchscreen.tap(...m0); await u.wait(400); const got = await look(), held = await page.locator('.hd').count();
  check(got.i?.text === 'ഓണം' && near(got.i.start + got.i.dur, end, 0.01) && held === 1 && near(got.t, end, 0.01), 'where the film is over, a text goes onto its last seconds and a tap finds it', `${got.i?.start?.toFixed(2)} + ${got.i?.dur?.toFixed(2)} of ${end.toFixed(2)}`);
  await drag(m0, [m0[0] + 40, m0[1] - 50]); const moved = await look(); check(moved.i.tf.x > 0.05 && moved.i.tf.y < -0.05 && near(moved.t, end, 0.01), 'and a finger moves it', `${moved.i.tf.x.toFixed(2)} ${moved.i.tf.y.toFixed(2)}`); await u.shot('over');
  await u.none(); await page.touchscreen.tap(m0[0], m0[1] + 60); await u.wait(400); const clip = await look(); await u.tool('Crop'); await u.wait(400); const crop = await look(); await u.none();
  check(clip.i?.kind === 'media' && crop.on === 'crop' && near(crop.t, end, 0.01), 'so does the clip, whose tools leave the line where it is', `${clip.i?.kind} ${crop.on} ${crop.t.toFixed(2)}`);
  // back closes the panel first, then the project
  await page.locator('.tp-r button').last().click(); await u.wait(300);
  const bare = await page.evaluate(() => !document.querySelector('.hs,.bx,.hd') && document.querySelector('.low').getBoundingClientRect().height === 0), pic = await page.locator('.pv-c').boundingBox();
  await page.touchscreen.tap(pic.x + pic.width / 2, pic.y + pic.height / 2); await u.wait(900); const on = await page.locator('.tp .play').getAttribute('aria-label');
  await page.touchscreen.tap(pic.x + pic.width / 2, pic.y + pic.height / 2); await u.wait(200); await page.goBack(); await u.wait(300);
  check(bare && on === 'Pause' && await page.locator('.ed.full').count() === 0 && await page.locator('.ed').count() === 1, 'full screen shows only the picture, a tap plays it, back leaves', `${bare} ${on}`);
  await u.none(); await u.tool('Sound'); await page.goBack(); await u.wait(300); check(await page.locator('.sheet').count() === 0 && await page.locator('.ed').count() === 1, 'the back button closes a panel first');
  await page.goBack(); await page.waitForSelector('.hero'); check(true, 'then the project');
  // a message stands over what somebody wants to tap again for some seconds. One without a button of its own is in nobody's way
  const under = async (act) => {
    await u.S((S, act) => S.say(['A file that', 'cannot be opened', 'on this phone', 'for a reason', 'that takes', 'some lines'].join('\n'), act ? { label: 'Undo', run: () => { window.undone = true; } } : undefined, 9000), act); await u.wait(400);
    const [m, card, b] = [await box('.toast'), await box('.hero'), act && await box('.toast button')], y0 = Math.max(m.y, card.y), y1 = Math.min(m.y + m.height, card.y + card.height); if (y1 - y0 < 8) return `it does not lie over the card: ${m.y} + ${m.height}, ${card.y}`;
    const list = page.waitForEvent('filechooser', { timeout: 2500 }).then(() => 'the list of files opens', () => 'nothing opens');
    await (b ? page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2) : page.touchscreen.tap(m.x + m.width / 2, (y0 + y1) / 2));
    const what = await list; await u.S((S) => { S.toast.value = null; }); return what + (await page.evaluate(() => window.undone ? ', undone' : ''));
  }, plain = await under(false), own = await under(true);
  check(plain === 'the list of files opens' && own === 'nothing opens, undone', 'what lies under a message can be tapped, and so can the message’s own button', `${plain}; ${own}`);
  // the head of a page stays where it is while the page glides
  await page.locator('.home .tx', { hasText: 'See all' }).click(); await page.waitForSelector('.tgrid'); await u.wait(500); const long = await glides([w / 2, 620], [0, -30]); await tap('.page .top [aria-label="Back"]'); await u.wait(500);
  check(long && await page.locator('.hero').count() === 1, 'the arrow at the top of a page that still glides leads back', `it glides: ${long}`);
  // the phone's own back button, while a finger still lies on a clip that would be picked up a moment later
  const open = async () => { await page.locator('.draft .dr-o').first().click(); await page.waitForSelector('.ed .it.m'); await u.wait(800); }, line = () => u.S((S) => S.thePlayer().time.value);
  await open(); await u.seek(0); await u.wait(400); const lies = await box('.ed .it.m');
  await touch('touchStart', [[lies.x + 40, lies.y + lies.height / 2]]); await u.wait(60); await page.goBack(); await page.waitForSelector('.hero'); await u.wait(600); await touch('touchCancel', []); // lifted, it would tap what lies there now
  await open(); await u.seek(0); await u.wait(400); await drag([w * 0.8, y + 150], [w * 0.3, y + 150]); await u.wait(700); const slid = await line();
  check(slid > 1, 'a project that is closed with a finger on a clip leaves nothing behind: the next one can be swiped', `${slid.toFixed(2)}s`);
  return u;
};

/* ---- fingers on the picture while a sheet is open */
FLOWS.sheets = async () => {
  const u = await phone('sheets'), { page, check } = u, cdp = await u.ctx.newCDPSession(page), touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  /** One finger from one place to another, in shares of the picture. */
  const drag = async (x0, y0, x1, y1) => { const b = await page.locator('.pv-c').boundingBox(), at = (k) => [[b.x + b.width * (x0 + (x1 - x0) * k), b.y + b.height * (y0 + (y1 - y0) * k)]]; await touch('touchStart', at(0)); for (let k = 1; k <= 8; k++) { await touch('touchMove', at(k / 8)); await u.wait(16); } await touch('touchEnd', []); await u.wait(300); };
  await u.start(['count.mp4']); await u.tool('Canvas'); await page.locator('.ratios button', { hasText: '9:16' }).first().click(); await u.none();
  await u.S(async (S) => { const { addLayer } = await import('/src/engine/ops.ts'), { newSticker, newText, TF0 } = await import('/src/engine/model.ts'); S.edit((p) => addLayer(addLayer(p, newText('കേരളം', 0, 3, { id: 'words', tf: { ...TF0, y: -0.33 } })), newSticker('boom', 0, 3, { id: 'boom', tf: { ...TF0, y: 0.33 } }))); });
  await u.seek(1);
  // a text on the black above the clip, while the sheet that is open knows only clips and sounds
  await u.clip(0); await u.tool('Speed'); await drag(0.5, 0.17, 0.6, 0.25);
  const x = (await u.project()).layers.find((l) => l.id === 'words').tf.x, now = await u.S((S) => [S.sel.value, S.panel.value?.id, ...['.sheet', '.oops', '.plus'].map((q) => document.querySelectorAll(q).length)].join(' '));
  check(x > 0.05 && now === 'words  0 0 1', 'a text can be moved while the Speed sheet of a clip is open, which goes then', `${x.toFixed(2)}, ${now}`);
  await u.none(); await u.clip(0); await u.tool('Remove colour'); await drag(0.3, 0.5, 0.36, 0.53);
  const c = (await u.project()).main[0]; check(!!c.chroma && !c.tf.x && !c.tf.y, 'as soon as its sheet is open, the finger picks the colour to remove', `${c.chroma?.color}, the clip at ${c.tf.x} ${c.tf.y}`); await u.shot('colour');
  // the line has left the first drawing when the third stroke is drawn
  await u.none(); await u.seek(0.5); await u.tool('Draw'); await drag(0.3, 0.3, 0.6, 0.35); await drag(0.3, 0.4, 0.6, 0.45); await u.seek(4.5); await drag(0.3, 0.6, 0.6, 0.65);
  const d = (await u.project()).layers.filter((l) => l.art).map((l) => `${l.start.toFixed(1)}: ${l.art.strokes.length}`).sort().join(', '); check(d === '0.5: 2, 4.5: 1', 'a stroke goes to the drawing that is in the picture, or begins a new one', d); await u.shot('drawn');
  // every keyframe of its place holds how much one can see through an item
  for (const [id, tab] of [['boom', 'edit'], ['words', 'style']]) {
    await u.none(); await u.seek(0.5); await u.S((S, id) => { S.sel.value = id; }, id); await u.wait(200); await u.press('Keyframe'); await u.seek(1.5);
    await u.S((S, o) => { S.panel.value = o; }, { id: id === 'boom' ? 'sticker' : 'text', tab }); await u.wait(400); await u.slide('Opacity', 0.2);
    const v = await u.S(async (S) => (await import('/src/engine/model.ts')).tfAt(S.selected.value, 1).opacity); check(v > 0.3 && v < 0.9, `the opacity slider of ${id === 'boom' ? 'a sticker' : 'a text'} with keyframes changes what is seen`, `${v.toFixed(2)} on the way to 0.2`);
  }
  return u;
};

/* ---- fingers that carry, slip, rest, come twice or are still there when all is over: only what was meant happens, and nothing goes on without them */
FLOWS.carry = async () => {
  const u = await phone('carry'), { page, check } = u, EID = 'عيد مبارك وكل عام وأنتم بخير يا أصدقائي الأعزاء (2026)';
  const cdp = await u.ctx.newCDPSession(page), touch = (type, pts, at) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })), ...(at && { timestamp: at / 1000 }) }); // `at`: by the clock of the finger, however slow this machine is
  /** One finger that comes down at `a`, waits, and goes along by so much. It stays down until `touch('touchEnd', [])`. */
  const carry = async (a, dx, dy = 0, rest = 400, steps = 10) => { await touch('touchStart', [a]); await u.wait(rest); for (let k = 1; k <= steps; k++) { await touch('touchMove', [[a[0] + (dx * k) / steps, a[1] + (dy * k) / steps]]); await u.wait(16); } };
  const lift = async (ms = 300) => { await touch('touchEnd', []); await u.wait(ms); }, box = async (q, n = 0) => { const b = await page.locator(q).nth(n).boundingBox(); return { ...b, cx: b.x + b.width / 2, cy: b.y + b.height / 2 }; };
  /** Opens a project of `n` plain clips, with two titles one after the other. */
  const open = async (n, dur = 3) => { await u.S(async (S, [n, dur, name]) => { const M = await import('/src/engine/model.ts'), O = await import('/src/engine/ops.ts'), c = ['#e5482d', '#2fa36b', '#3aa0ff', '#ffd23f', '#8a4fff']; S.openProject([['ഓണം', 0.4], ['വിഷു', 3.2]].reduce((p, [w, at]) => O.addLayer(p, M.newText(w, at, 2.5)), O.insertMain(M.newProject({ name, w: 1080, h: 1920, markers: [{ t: 3.4, c: '#ffd23f', name }] }), Array.from({ length: n }, (_, k) => M.newMedia('color:' + c[k % 5], dur)), 0))); }, [n, dur, EID]); await page.waitForSelector('.ed .it.m'); await u.wait(300); };
  const main = async () => (await u.project()).main.map((m) => m.id), line = () => u.S((S) => S.thePlayer().time.value), title = async () => (await u.project()).layers[1];
  await u.home();

  // The app around the page is busy, with an ad that opens for example: the page hears late that the finger has gone, though with the right time, and no picture is drawn until then either. A tap stays a tap
  const late = async (q, n = 0) => {
    const b = await box(q, n), t = Date.now();
    await page.evaluate(() => { const real = [window.requestAnimationFrame, window.cancelAnimationFrame], l = new Map(); let n = 1e9; window.requestAnimationFrame = (f) => { l.set(++n, f); return n; }; window.cancelAnimationFrame = (k) => { if (!l.delete(k)) real[1].call(window, k); }; window.goOn = () => { [window.requestAnimationFrame, window.cancelAnimationFrame] = real; for (const f of l.values()) requestAnimationFrame(f); }; });
    await touch('touchStart', [[b.cx, b.cy]], t); await u.wait(700); await touch('touchEnd', [], t + 60); await page.evaluate(() => window.goOn()); await u.wait(400);
  };
  {
    const wrong = [], see = (ok, what) => { if (!ok) wrong.push(what); }; await u.wait(600);
    await late('.tstrip .tcard', 1); see(await page.locator('.tview').count() === 1 && !(await page.evaluate(() => localStorage.getItem('kathrika.stars'))), 'a template became a favourite and did not open');
    await u.home(); await open(5); await u.seek(1); await u.clip(0); await late('.it.m'); see(await u.S((S) => !S.sel.value), 'a clip was picked up and not let go');
    await u.none(); await u.seek(1); await late('.fr', 1); see(near(await line(), 1 + 1 / 30, 0.005), `one frame on went to ${(await line()).toFixed(2)} s`);
    await u.tool('Text'); await u.tab('മലയാളം'); await page.locator('.sheet textarea').fill('പൂക്കളം'); await u.wait(200); await late('.kbd .k.bk'); const word = await page.locator('.sheet textarea').inputValue(); see(word === 'പൂക്കള', `of a word was left "${word}"`);
    check(!wrong.length, 'a tap stays a tap when the page hears late that the finger has gone: on a template, a clip, "One frame on" and the delete key', wrong.join(', '));
  }
  await u.home(); await open(5);

  // a title pulled over the one before it goes into a row of its own, under the finger all the way, and that is the end of it
  await u.seek(3); let b = await box('.it.k-text', 1); await carry([b.x + 60, b.cy], -70); const on = await box('.it.k-text', 1); await lift();
  let l = await title(), t = await line();
  check(l.lane === 1 && near(l.start, 3.2 - 70 / 80, 0.05) && Math.abs(on.x - (b.x - 70)) < 6 && !(await page.locator('.it.mv').count()), 'a title carried into another row stays under the finger, and stays where it is let go', `row ${l.lane + 1}, ${l.start.toFixed(2)} s, ${(on.x - b.x).toFixed(0)} px`);
  b = await box('.tl-s'); await carry([b.x + b.width * 0.8, b.y + b.height - 12], -160, 0, 0); await lift(700); check(await line() > t + 1, 'after that the timeline follows a finger again', `${t.toFixed(2)} to ${(await line()).toFixed(2)} s`);
  // the project closed and opened again while a finger still holds a title: what is done then stays
  await u.seek(2.5); b = await box('.it.k-text', 1); await carry([b.x + 40, b.cy], 24); await u.back(); await page.locator('.dr-o').first().click(); await page.waitForSelector('.ed .it.m'); l = await title();
  await u.S((S) => S.edit((p) => ({ ...p, layers: p.layers.map((x, k) => (k ? { ...x, text: 'ക്രിസ്മസ്' } : x)) }))); await u.wait(400); const wrote = (await title()).text; await lift(); await u.press('Undo');
  check(wrote === 'ക്രിസ്മസ്' && (await title()).text === 'വിഷു' && near((await title()).start, l.start, 1e-6), 'a project closed under a finger that holds something is not touched by it any more', `${wrote}, ${(await title()).text}`);
  b = await box('.it.k-text', 1); await carry([b.x + 40, b.cy], 24); await u.S((S) => S.edit((p) => ({ ...p, layers: p.layers.slice(0, 1) }))); await u.wait(100); await touch('touchMove', [[b.x + 68, b.cy]]); await u.wait(60); const left = (await u.project()).layers.length; await lift();
  check(left === 1 && (await u.project()).layers.length === 1, 'a title that is taken away while a finger holds it does not come back'); await u.press('Undo');

  // what comes into the film by itself, such as a voice that was still on its way, waits until the finger has let go, whose next step would throw it out again
  const stays = [];
  for (const how of ['carried', 'made shorter']) {
    await u.none(); await u.seek(3); l = await title(); await u.S((S) => { window.before = S.project.value; });
    if (how === 'carried') { b = await box('.it.k-text', 1); b.cx = b.x + 40; await carry([b.cx, b.cy], 24); } else { await u.S((S) => { S.sel.value = S.project.value.layers[1].id; }); await u.wait(200); b = await box('.it.k-text.on .h.r'); await touch('touchStart', [[b.cx, b.cy]]); await touch('touchMove', [[b.cx - 12, b.cy]]); }
    await page.evaluate(async () => { const S = await import('/src/ui/state.ts'), M = await import('/src/engine/model.ts'), O = await import('/src/engine/ops.ts'); void S.calm().then(() => S.edit((p) => O.addAudio(p, { ...M.newAudio('sfx:pop', 'n', 1, 1), id: 'late' }))); });
    const came = async () => (await u.project()).audio.some((a) => a.id === 'late'); await u.wait(200); const early = await came(); await touch('touchMove', [[b.cx - 40, b.cy]]); await u.wait(60); await lift(); const now = await title(); stays.push(!early && await came() && (now.start !== l.start || now.dur !== l.dur));
    await u.none(); await u.S((S) => S.edit(window.before)); await u.wait(200);
  }
  check(stays.every(Boolean), 'a sound that comes by itself while a finger carries a title, or makes it shorter, is in the film after that', stays.join());

  // two fingers that rest before they spread zoom, and carry nothing
  await u.none(); await u.S((S) => { S.pps.value = 80; }); await u.seek(4); b = await box('.tl-m'); let was = await main();
  await touch('touchStart', [[150, b.cy], [262, b.cy]]); await u.wait(400); const opened = await page.locator('.lift').count(); for (let k = 1; k <= 8; k++) { await touch('touchMove', [[150 - k * 10, b.cy], [262 + k * 10, b.cy]]); await u.wait(20); } await lift();
  const wide = await u.S((S) => S.pps.value); check(wide > 120 && !opened && (await main()).join() === was.join(), 'two fingers that rest before they spread only zoom', `${wide.toFixed(0)} px a second`);
  // a clip that is held and let go again stays where it was, also when the finger trembles. Carried to the edge of the screen it is the last one, also of more clips than have room there
  await u.S((S) => { S.pps.value = 80; }); await u.none(); await u.seek(1.5); await carry([300, b.cy], 3, 1); const held = await page.locator('.lift').count(); await lift(); check(held === 1 && (await main()).join() === was.join(), 'a clip that is only held stays at its place');
  await open(30, 2); await u.seek(1); was = await main(); b = await box('.it.m'); await carry([b.cx, b.cy], page.viewportSize().width - 4 - b.cx, 0, 400, 20); await u.wait(250); const seen = await page.locator('.lt').last().evaluate((e) => [...e.parentElement.children].filter((x) => x.getBoundingClientRect().right > innerWidth).length); await u.shot('carried'); await lift();
  check((await main()).at(-1) === was[0] && !seen, 'a clip can be carried to the end of a long film', `now number ${(await main()).indexOf(was[0]) + 1} of 30, ${seen} pictures beyond the edge`);

  // a handle gets the finger that comes down on it, not the item beside it, which can be tapped on too
  await open(3); await u.S((S) => { S.pps.value = 40; }); await u.seek(1.4); await page.evaluate(() => { window.got = []; window.addEventListener('pointerdown', (e) => window.got.push(e.target.className), true); });
  for (const q of ['.it.m', '.it.k-text']) { await u.none(); await page.locator(q).first().dispatchEvent('click'); await u.wait(200); for (const side of ['.h.l', '.h.r']) { b = await box(`${q}.on ${side}`); await touch('touchStart', [[b.cx, b.cy]]); await touch('touchCancel', []); await u.wait(60); } }
  const got = await page.evaluate(() => window.got.join()); check(got === 'h l,h r,h l,h r', 'a finger on a handle of what is chosen gets that handle', got);
  // two fingers zoom also when one of them comes down on a handle or a keyframe, even if that one has set off already. Nothing is cut or moved by it. Beside a thumb that only rests on the picture a finger trims
  await u.S((S) => S.edit((p) => ({ ...p, main: p.main.map((m, k) => (k ? m : { ...m, kf: { opacity: [{ t: 1, v: 1 }] } })) }))); const cut = [], now = () => u.S((S) => ({ k: S.pps.value, all: JSON.stringify([S.project.value.main, S.project.value.layers]), dur: S.project.value.main[0].dur, t: S.thePlayer().time.value }));
  const hold = async (q, part, k = 0) => { await u.none(); await u.S((S) => { S.pps.value = 40; }); await page.locator(q).nth(k).dispatchEvent('click'); await u.seek(1.4); const e = await box(`${q}.on ${part}`); return [e.cx, e.cy]; };
  for (const [q, part, k, first, early] of [['.it.k-text', '.h.r', 0, true], ['.it.m', '.h.r', 0, false], ['.it.m', '.h.l', 1, true, true], ['.it.m', '.kf', 0, true]]) {
    const a = await hold(q, part, k), s = await box('.tl-s'), way = a[0] > 206 ? 1 : -1, z = [a[0] - way * 80, s.y + s.height - 12], f = (d) => { const l = [[a[0] + way * d, a[1]], [z[0] - way * d, z[1]]]; return first ? l : l.reverse(); }, w = await now(); let at = Date.now();
    await touch('touchStart', f(0).slice(0, 1), at); if (early) for (const d of [8, 15]) await touch('touchMove', [[a[0] - way * d, a[1]]], at += 20);
    await touch('touchStart', f(0), at += 20); for (let n = 1; n <= 8; n++) { await touch('touchMove', f(n * 8), at += 20); await u.wait(20); } await lift(); const is = await now(); if (is.k < 46 || is.all !== w.all || !near(is.t, w.t, 0.05)) cut.push(`${q} ${part} ${first ? 'first' : 'second'}${early ? ', on its way' : ''}: ${is.k.toFixed(0)} px a second, ${is.dur.toFixed(2)} s, line ${is.t.toFixed(2)}`);
  }
  check(!cut.length, 'two fingers zoom also on a handle or a keyframe, and change nothing', cut.join(' | '));
  const h = await hold('.it.m', '.h.r'), q = await box('.pv-c'), thumb = [q.x - 20, q.cy], before = await now(); await touch('touchStart', [thumb]); await u.wait(300); await touch('touchStart', [thumb, h]); for (let n = 1; n <= 8; n++) { await touch('touchMove', [thumb, [h[0] - n * 5, h[1]]]); await u.wait(20); } await lift(); const cutTo = await now();
  check(near(cutTo.dur, before.dur - 1, 0.1) && cutTo.k === before.k, 'a clip can be cut beside a thumb that rests on the picture', `${before.dur} to ${cutTo.dur.toFixed(2)} s`);
  // The big plus button lies over the clips, where a finger comes from to zoom out. A clip that is carried already is put down again, and somebody who had gone back can still go forward after it
  await open(3); await u.S((S) => { S.sel.value = S.project.value.main[0].id; }); await u.seek(1.4); await u.press('Split'); await u.press('Undo'); const together = async (a, b, rest) => { const w = await now(), way = Math.sign(b[0] - a[0]), f = (d) => [[a[0] + way * d, a[1]], [b[0] - way * d, b[1]]]; let at = Date.now(); await touch('touchStart', f(0).slice(0, 1), at); await u.wait(rest); await touch('touchStart', f(0), at += rest); for (let n = 1; n <= 8; n++) { await touch('touchMove', f(n * 6), at += 20); await u.wait(20); } await lift(); const is = await now(); return is.k < w.k * 0.8 && is.all === w.all ? '' : `${w.k.toFixed(0)} to ${is.k.toFixed(0)} px a second${is.all === w.all ? '' : ', changed'}`; };
  const zoomed = []; for (const [what, q, part, k, over, rest] of [['a handle', '.it.m', '.h.l', 1, true, 90], ['the end of a title', '.it.k-text', '.h.r', 0, true, 90], ['a handle, the plus first', '.it.m', '.h.l', 1, false, 90], ['a clip that is held', '.it.m', '', 0, true, 400]]) {
    const a = await hold(q, part || '.h.l', k), plus = await box('.plus'), at = part ? a : [a[0] + 60, a[1]], P = [plus.cx, plus.cy]; if (!part) await u.none(); zoomed.push([what, await (over ? together(at, P, rest) : together(P, at, rest))]);
  }
  check(!zoomed.some(([, x]) => x) && await u.S((S) => S.canRedo.value), 'two fingers zoom also when one of them is on the big plus button, and what was undone can still be done again', zoomed.filter(([, x]) => x).map((x) => x.join(': ')).join(' | ') || `Redo ${await u.S((S) => S.canRedo.value)}`);
  // One finger on each end of a clip, or on its keyframe and an end: neither of them moves anything. A pinch that the phone broke off does not go on beside a thumb on the picture
  await u.S((S) => S.edit((p) => ({ ...p, main: p.main.map((m, k) => (k !== 1 ? m : { ...m, kf: { opacity: [{ t: 1, v: 1 }] } })) }))); const both = [];
  for (const [a, b] of [['.h.l', '.h.r'], ['.kf', '.h.r'], ['.h.l', '.kf']]) { await hold('.it.m', '.h.l', 1); const A = await box(`.it.on ${a}`), B = await box(`.it.on ${b}`), w = await now(); let at = Date.now(); await touch('touchStart', [[A.cx, A.cy]], at); await touch('touchStart', [[A.cx, A.cy], [B.cx, B.cy]], at += 40); for (let n = 1; n <= 8; n++) { await touch('touchMove', [[A.cx - n * 5, A.cy], [B.cx + n * 5, B.cy]], at += 20); await u.wait(20); } await lift(); if ((await now()).all !== w.all) both.push(a + b); }
  { const s = await box('.tl-s'), y = s.y + s.height - 12, h = await hold('.it.m', '.h.r'); await touch('touchStart', [[120, y], [260, y]]); await touch('touchCancel', []); await u.wait(60); const w = await now(); await touch('touchStart', [thumb]); await u.wait(300); await touch('touchStart', [thumb, h]); for (let n = 1; n <= 8; n++) { await touch('touchMove', [thumb, [h[0] - n * 5, h[1]]]); await u.wait(20); } await lift(); if ((await now()).k !== w.k) both.push('a broken pinch zooms on'); }
  check(!both.length, 'a finger on each end of a clip moves neither, and a pinch that was broken off is over', both.join(' | '));
  // At the edge of the screen what is taken goes the way of the finger, and nowhere by itself. A swipe back from there, which the phone takes from the page after some moments, changes nothing
  const width = page.viewportSize().width, went = [];
  for (const [what, q, side, x, way, want, rest] of [['inwards from the left', '.it.k-text', 'l', 16, 60, 1.2, 0], ['inwards from the right', '.it.m', 'r', width - 16, -60, -1.2, 0], ['only touched', '.it.m', 'r', width - 16, 0, 0, 200], ['towards the right edge', '.it.m', 'r', width - 84, 68, Infinity, 500], ['swiped back', '.it.k-text', 'l', 14, 20, 0, -1]]) {
    await open(3, 9); await u.S((S, [side, x, W]) => { const p = S.project.value, i = side === 'l' ? { ...p.layers[1], start: 5 } : p.main[0]; S.edit((p) => ({ ...p, layers: p.layers.map((l, k) => (k ? { ...l, start: 5, dur: 6 } : l)) })); S.pps.value = 50; S.sel.value = i.id; S.thePlayer().seek((side === 'l' ? i.start : i.start + i.dur) + (W / 2 - x) / 50); }, [side, x, width]); await u.wait(250);
    const h = await box(`${q}.on .h.${side}`), end = async () => { const p = await u.project(), i = side === 'l' ? p.layers[1] : p.main[0]; return side === 'l' ? i.start : i.start + i.dur; }, was = await end(), undo = await u.S((S) => S.canUndo.value); let at = Date.now(); await touch('touchStart', [[h.cx, h.cy]], at);
    const n = rest < 0 ? 5 : 12; for (let k = 1; way && k <= n; k++) { await u.wait(16); await touch('touchMove', [[h.cx + (way * k) / n, h.cy]], at += 16); } if (rest > 0) await u.wait(rest); if (rest < 0) { await touch('touchCancel', [], at += 16); await u.wait(300); } else await lift();
    const by = (await end()) - was; if (want === Infinity ? by < 1.36 + 0.4 : Math.abs(by - want) > 0.08) went.push(`${what}: ${by.toFixed(2)} for ${want}`);
  }
  check(!went.length, 'at the edge of the screen a handle goes the way of the finger, and nowhere by itself', went.join(' | '));
  // the front of a clip that has been cut stands under the line, where the clock says it is
  await open(3, 4); { const h = await hold('.it.m', '.h.l', 1); await u.seek(5); const g = await box('.it.on .h.l'); void h; await touch('touchStart', [[g.cx, g.cy]]); for (let k = 1; k <= 10; k++) { await touch('touchMove', [[g.cx + k * 4, g.cy]]); await u.wait(20); } await lift(); }
  const stands = await page.locator('.tl-s').evaluate(async (e) => { const S = await import('/src/ui/state.ts'); return [e.scrollLeft / S.pps.value, S.thePlayer().time.value, S.project.value.main[1].start]; });
  check(near(stands[0], stands[1], 0.03) && near(stands[1], stands[2], 0.03), 'when the front of a clip has been cut, the line stands where the clock says', stands.map((x) => x.toFixed(2)).join(', '));
  // The timeline slides when the front of a clip is touched near the beginning of the film. What comes under the finger by that is not pressed: Cover, or the button that takes the sound of all clips off
  await u.start(['count.mp4']); const pressed = []; for (const [at, by] of [[0.4, 0], [0.4, 2], [0.8, 2]]) {
    await u.none(); await u.clip(0); await u.seek(at); await u.wait(150); const h = await box('.it.on .h.l'); await touch('touchStart', [[h.cx, h.cy]]); if (by) await touch('touchMove', [[h.cx + by, h.cy]]); await u.wait(70); await lift(400);
    const is = await u.S((S) => [S.panel.value?.id, S.project.value.main[0].muted && 'sound off', S.canUndo.value && 'something to undo', S.selected.value?.kind !== 'media' && 'let go'].filter(Boolean).join(', ')); if (is) pressed.push(`${at} s, ${by} px: ${is}`);
  }
  check(!pressed.length && await page.locator('.mall').count() === 2, 'a finger that only touches the front of a clip presses nothing that slides under it', pressed.join(' | '));

  // a locked clip stays as it is under two fingers, and another one does not
  await open(5); const spread = async () => { const q = await box('.pv-c'); await touch('touchStart', [[q.cx - 30, q.cy], [q.cx + 30, q.cy]]); for (let k = 1; k <= 8; k++) { await touch('touchMove', [[q.cx - 30 - k * 5, q.cy - k], [q.cx + 30 + k * 5, q.cy + k]]); await u.wait(20); } await lift(); return (await u.project()).main[0].tf.scale; };
  await u.seek(0.2); await u.S((S) => S.edit((p) => ({ ...p, main: p.main.map((m, k) => (k ? m : { ...m, lock: true })) }))); const still = await spread(); await u.none(); await u.press('Undo'); const grown = await spread();
  check(still === 1 && grown > 1.5, 'two fingers do not enlarge a locked clip', `${still}, unlocked ${grown.toFixed(2)}`);
  // what is chosen may lie elsewhere in the film: then the clip that is seen grows, and not that one. A locked title that is seen keeps the clip under it from growing
  await u.clip(0); await u.seek(7); await spread(); let sizes = (await u.project()).main.map((m) => m.tf.scale); const far = sizes[0] === grown && sizes[2] > 1.5;
  await u.S((S) => { S.edit((p) => ({ ...p, layers: p.layers.map((l, k) => (k ? { ...l, lock: true } : l)) })); S.sel.value = S.project.value.layers[1].id; }); await u.seek(4); const sure = sizes.join(); await spread(); sizes = (await u.project()).main.map((m) => m.tf.scale);
  check(far && sizes.join() === sure, 'two fingers change only what is seen, and nothing under a locked title', sizes.map((x) => x.toFixed(1)).join());
  // colour and songs lie at no place in the picture: a chosen one that is locked keeps nothing from growing
  await page.evaluate(async () => { const S = await import('/src/ui/state.ts'), { newAdjust } = await import('/src/engine/model.ts'); S.edit((p) => ({ ...p, main: p.main.map((m) => ({ ...m, lock: undefined })), layers: [{ ...newAdjust(0, 20), id: 'tint', lock: true }] })); S.sel.value = 'tint'; });
  const shown = async () => (await u.project()).main.map((m) => m.tf.scale).join(), plain = await shown(); await spread(); check((await shown()) !== plain, 'and a locked colour layer keeps no clip from growing', `${plain} to ${await shown()}`);

  // where the end of a title sticks to a cut, the phone ticks once
  await open(3); await u.seek(2.5); await page.evaluate(() => { window.ticks = []; navigator.vibrate = (ms) => { window.ticks.push(ms); return true; }; });
  b = await box('.it.k-text', 1); await carry([b.x + 40, b.cy], 20, 0, 400, 4); await page.evaluate(() => { window.ticks = []; }); for (let k = 21; k <= 28; k++) { await touch('touchMove', [[b.x + 40 + k, b.cy]]); await u.wait(20); } await lift();
  l = await title(); const ticks = await page.evaluate(() => window.ticks.join()); check(near(l.start + l.dur, 6, 1e-6) && ticks === '8', 'the end of a title sticks to a cut with one tick', `ends at ${(l.start + l.dur).toFixed(3)}, ticks ${ticks}`);

  // up and down over the sliders scrolls the panel, sideways moves one, a tap sets it, and two quick ones put it back
  await open(5); await u.seek(1); await u.clip(0); await u.tool('Adjust'); const adj = async () => (await u.project()).main[0].adj ?? {}, top = () => page.locator('.sheet-b').evaluate((e) => e.scrollTop), row = async () => { const q = await box('.sheet .sl[aria-label="Contrast"] .sl-t'); return { ...q, at: (v) => [q.x + (q.width * (v + 100)) / 200, q.cy] }; };
  let r = await row(); await carry(r.at(30), 5, -130, 0); await lift(500); const down = await top(), none = JSON.stringify(await adj()); await page.locator('.sheet-b').evaluate((e) => { e.scrollTop = 0; }); await u.wait(150);
  check(down > 60 && none === '{}', 'a swipe that begins on a slider scrolls the panel', `${down} px, ${none}`);
  r = await row(); await carry(r.at(0), r.width * 0.2, 6, 0); await lift(); const slid = (await adj()).con; await page.touchscreen.tap(...r.at(-60)); await u.wait(450); const tapped = (await adj()).con; await page.touchscreen.tap(...r.at(50)); await page.touchscreen.tap(...r.at(50)); await u.wait(300); const zero = (await adj()).con ?? 0;
  check(near(slid, 40, 4) && near(tapped, -60, 4) && zero === 0, 'sideways it moves, a tap sets it, two quick ones put it back', `${slid} ${tapped} ${zero}`);
  const heard = Date.now(); for (const [v, ago] of [[-60, 700], [30, 50]]) { await touch('touchStart', [r.at(v)], heard - ago); await touch('touchEnd', [], heard - ago + 40); } await u.wait(300); const last = (await adj()).con;
  check(near(last, 30, 4), 'two slow ones that a busy phone tells of together are no quick ones', `${last}`); await u.done();

  // Delete tapped twice in a hurry deletes once, and does nothing with what stands there next
  await u.none(); await u.clip(1); b = await box('.tool.warn'); await page.touchscreen.tap(b.cx, b.cy); await u.wait(90); await page.touchscreen.tap(b.cx, b.cy); await u.wait(400);
  let p = await u.project(); check(p.main.length === 4 && p.layers.length === 2 && !(await page.locator('.sheet').count()), 'Delete tapped twice in a hurry deletes one clip and nothing else', `${p.main.length} clips, ${p.layers.length} titles`);
  // Undo that takes away what the open panel belongs to closes it. A library stays open, there is more to choose from
  await u.none(); await u.tool('Text'); const typing = await page.locator('.ed.open .sheet').count(); await u.press('Undo'); check(typing === 1 && !(await page.locator('.ed.open').count()) && await page.locator('.plus').isVisible() && (await u.project()).layers.length === 2, 'Undo of a new title closes its panel too');
  await u.none(); await u.seek(1.5); await u.clip(0); await u.tool('Split'); await u.tool('Crop'); await page.locator('.sheet .chips button, .sheet .seg button', { hasText: '1:1' }).first().click(); await u.wait(200); const cropping = await u.S((S) => !!S.view.value); await u.press('Undo'); await u.press('Undo');
  check(cropping && await u.S((S) => !S.view.value && !S.panel.value && S.project.value.main.length === 4), 'Undo of the clip that is being cropped shows the film again');
  await u.none(); await u.seek(1.5); await u.clip(0); await u.tool('Split'); await u.tool('Replace'); const pictures = await page.locator('.ed.open .sheet').count(); await u.press('Undo');
  check(pictures === 1 && !(await page.locator('.ed.open').count()) && await page.locator('.plus').isVisible(), 'Undo of the clip that is being replaced closes the pictures');
  await u.none(); await u.tool('Stickers'); await page.locator('.sheet .emo button').first().click(); await u.wait(200); const stuck = (await u.project()).layers.length; await u.press('Undo'); check(stuck === 3 && (await u.project()).layers.length === 2 && await page.locator('.sheet').isVisible(), 'Undo of a sticker leaves the stickers open'); await u.done();

  // a search whose keyboard was put away does not fetch it back
  await u.none(); await u.tool('Filters'); await u.press('Search'); const at = () => page.evaluate(() => document.activeElement.tagName), first = await at(); await page.keyboard.type('a'); await page.evaluate(() => document.activeElement.blur()); await page.locator('.sheet .grid .cell').nth(1).click(); await u.wait(300);
  check(first === 'INPUT' && await at() !== 'INPUT' && (await u.project()).layers.some((x) => x.filter), 'trying what a search has found leaves the keyboard away', await at()); await u.done();

  // names that run from right to left show their beginning, and whoever hears the screen hears of every item, in the language of the app
  await open(3); const begins = (q) => page.locator(q).first().evaluate((e) => { const r = document.createRange(), n = [...e.childNodes].find((x) => x.nodeType === 3), b = e.getBoundingClientRect(); r.setStart(n, 0); r.setEnd(n, 1); const a = r.getBoundingClientRect(); return e.scrollWidth > e.clientWidth && a.left > b.left - 1 && a.right < b.right + 1; });
  const read = [await begins('.top .title'), await begins('.mkr span')];
  await u.S(async () => (await import('/src/ui/i18n.ts')).setLang('ml')); await u.wait(200);
  const names = await page.evaluate(() => [...document.querySelectorAll('.ed button, .ed [role=button]')].map((e) => e.getAttribute('aria-label') ?? e.textContent)), items = await page.locator('.it [role=button]').count();
  check(items === 5 && names.includes('പ്ലേ ചെയ്യുക') && names.includes('നിറം, 00:00 മുതൽ 3.0 സെക്കൻഡ്') && names.includes('എഴുത്ത്: വിഷു, 00:03 മുതൽ 2.5 സെക്കൻഡ്') && !names.some((x) => !x || /[a-z]{2}/i.test(x)) && new Set(names.filter((x) => x?.startsWith('ട്രാൻസിഷൻ'))).size === 2, 'every button and every item has a name, and none is English in Malayalam', names.filter((x) => !x || /[a-z]{2}/i.test(x)).join(' | '));
  await page.getByRole('button', { name: 'നിറം, 00:03 മുതൽ 3.0 സെക്കൻഡ്', exact: true }).dispatchEvent('click'); await u.wait(200); check(await u.S((S) => S.sel.value === S.project.value.main[1].id) && await page.locator('.it.m [aria-pressed=true]').count() === 1, 'and can be chosen by its name');
  await u.S(async (S, name) => { const M = await import('/src/engine/model.ts'), O = await import('/src/engine/ops.ts'); S.edit((p) => O.addAudio({ ...p, layers: p.layers.map((l) => ({ ...l, text: name })) }, M.newAudio('own', name, 0, 2))); }, EID); await u.wait(300); read.push(await begins('.it.k-text bdi'), await begins('.it.k-audio bdi'));
  await u.S(async () => (await import('/src/ui/i18n.ts')).setLang('en')); await u.back(); read.push(await begins('.dr-o b')); check(!read.includes(false), 'a long Arabic name shows its first words', read.join());
  return u;
};

/* ---- the background taken away: by itself, tapped on, painted, undone, and in the finished film */
FLOWS.cutout = async () => {
  const u = await phone('cutout'), { page, check } = u;
  await u.start(['thing.mp4', 'photo.jpg']);
  await u.S(async (S) => { const O = await import('/src/engine/ops.ts'); S.edit((p) => O.patch(p, p.main[0].id, (i) => ({ ...i, in: 0.8, dur: 1 }))); });
  const cut = async () => (await u.project()).main[0].cut, cell = (name) => page.locator('.sheet .five .cell', { hasText: name }).click();
  /** All of the first clip is done. */
  const ready = () => u.until(async (S) => { const { cutting, asked } = await import('/src/ui/cutting.ts'), { lacksCut } = await import('/src/engine/cut/cut.ts'), m = S.project.value.main[0]; return !cutting.value && !asked.value && m.cut && !(await lacksCut(m)); }, undefined, 60000);
  /** Where a point of the clip lies on the screen, and the colours there and beside the thing. The thing moves; `t` is the time of the project. */
  const thing = (t) => [(145 + 100 * (0.8 + t)) / 640, (195 + 60 * Math.sin(2 * (0.8 + t))) / 360];
  const spot = async (x, y) => { const q = await u.S(async (S, [x, y]) => { const { fileWay } = await import('/src/ui/geometry.ts'), p = S.project.value, [a, b] = fileWay(p, p.main[0], S.thePlayer().time.value).from(x, y), r = document.querySelector('.stage canvas, canvas').getBoundingClientRect(); return [r.left + (a / p.w) * r.width, r.top + (b / p.h) * r.height]; }, [x, y]); return q; };
  const seen = (l) => u.S(async (S, l) => { const { fileWay } = await import('/src/ui/geometry.ts'), pl = S.thePlayer(), p = S.project.value, t = pl.time.value, way = fileWay(p, p.main[0], t), r = pl.comp.pixels(p, t, pl.frames.provider, {}, 640); return l.map(([u, v]) => { const [x, y] = way.from(u, v), i = (Math.floor((y / p.h) * r.h) * r.w + Math.floor((x / p.w) * r.w)) * 4; return [...r.px.slice(i, i + 3)]; }); }, l);
  const is = (a, b, d = 40) => a.every((v, i) => Math.abs(v - b[i]) <= d), FAR = [0.06, 0.92];

  await u.none(); await u.seek(0.5); await u.clip(0); await u.tool('Remove background'); await u.shot('panel');
  const whole = await seen([thing(0.5), FAR]);
  await cell('Tap');
  const [still, moves] = await u.S((S) => { // the same clip with a movement on it
    const pl = S.thePlayer(), p = S.project.value, q = { ...p, main: p.main.map((i, k) => (k ? i : { ...i, anim: { loop: { id: 'l-pan', dur: 1 } } })) }, look = (p, o) => pl.comp.pixels(p, pl.time.value, pl.frames.provider, o, 160).px.join();
    return [look(q, pl.opts) === look(p, pl.opts), look(q, {}) !== look(p, {})];
  });
  check(still && moves, 'a picture that moves stands still for the finger, before the first tap as well', `${still} ${moves}`);
  // nothing is found before the network is here: until then nobody knows what the other clips would be given
  let come; const net = new Promise((r) => { come = r; }), every = page.locator('.sheet header').getByRole('button', { name: 'Apply to all' }); await page.route('**/nets/**', async (r) => { await net; await r.continue().catch(() => {}); });
  await cell('Auto'); await page.waitForSelector('.cutp'); await u.shot('at-work'); const early = await every.isDisabled(); come(); await ready(); await u.wait(300);
  { const late = await every.isEnabled(); await every.click(); await u.wait(200); const all = (await u.project()).main.map((m) => m.cut?.what).join(); await u.press('Undo'); await u.wait(200); check(early && late && all === 'auto,auto' && !(await u.project()).main[1].cut && (await cut()).what === 'auto', '"Apply to all" waits until something was found, and gives the others that', `${early} ${late} ${all}`); await ready(); await u.wait(300); }
  let now = await seen([thing(0.5), FAR]);
  check((await cut()).what === 'auto' && is(now[0], whole[0]) && is(now[1], [0, 0, 0], 6) && !is(whole[1], [0, 0, 0]), 'what stands out stays, the background goes', JSON.stringify([whole, now]));
  check(await page.locator('.cutp').count() === 0 && await page.locator('.it.m .sg').first().isVisible(), 'the timeline shows that the clip has a cut-out');

  await u.tab('Behind'); await cell('Colour'); await u.wait(300); now = await seen([thing(0.5), FAR]);
  check(is(now[1], [255, 255, 255], 6) && is(now[0], whole[0]), 'a colour behind it', JSON.stringify(now));
  await cell('Blurred'); await u.wait(300); await u.slide('Strength', 0.8); now = await seen([thing(0.5), FAR]);
  check((await cut()).back.how === 'blur' && (await cut()).back.amt > 0.7 && !is(now[1], [0, 0, 0]), 'or the background, blurred', JSON.stringify((await cut()).back));
  await cell('See-through'); await u.tab('Edge'); await u.slide('Tighter, wider', 0.8); check((await cut()).grow > 40, 'its edge moves', `${(await cut()).grow}`); await u.shot('edge'); await u.press('Undo');

  // painted: what the finger goes over comes back
  await u.tab('Brush');
  const [ax, ay] = await spot(0.05, 0.92), [bx, by] = await spot(0.2, 0.92);
  await page.mouse.move(ax, ay); await page.mouse.down(); await page.mouse.move(bx, by, { steps: 8 }); await u.shot('painting'); await page.mouse.up(); await u.wait(300);
  await u.done(); now = await seen([FAR, [0.5, 0.08]]);
  check((await cut()).brush?.length === 1 && is(now[0], whole[1]) && is(now[1], [0, 0, 0], 6), 'what is painted over comes back', JSON.stringify(now));

  // tapped: only what was touched, and away again with another tap
  await u.tool('Remove background'); await u.tab('Brush'); await u.press('Clear', page.locator('.sheet')); await u.tab('Keep'); await cell('Tap');
  await page.mouse.click(...(await spot(...thing(0.5)))); await u.until((S) => S.project.value.main[0].cut?.at?.length === 1); await page.waitForSelector('.tpt:not(.wait)'); await u.shot('tapped');
  const pt = (await cut()).at[0]; now = thing(0.5);
  check(near(pt[0], now[0], 0.01) && near(pt[1], now[1], 0.01) && near(pt[2], 1.3, 0.03), 'a tap lands where it was meant', JSON.stringify([pt, now]));
  await ready(); await page.locator('.tpt').click(); await u.until((S) => S.project.value.main[0].cut?.at?.length === 0);
  check(is((await seen([FAR]))[0], whole[1]), 'the point can be taken away again, and the clip is whole');
  for (let k = 0; k < 20 && (await cut()); k++) await u.press('Undo');
  check(!(await cut()), 'undone step by step');
  await u.done();

  // a picture in which nothing stands out stays as it is
  await u.none(); await u.S((S) => S.thePlayer().seek(1.6)); await u.clip(1); await u.tool('Remove background'); await cell('Object'); await page.waitForSelector('.toast', { timeout: 40000 });
  check(!(await u.project()).main[1].cut && /stands out/.test(await page.locator('.toast').textContent()), 'where nothing stands out, it says so', await page.locator('.toast').textContent()); await u.shot('nothing');
  await u.done();

  // saved
  await u.none(); await u.S(async (S) => { const O = await import('/src/engine/ops.ts'); S.edit((p) => O.remove(p, [p.main[1].id])); S.edit((p) => O.patch(p, p.main[0].id, (i) => ({ ...i, dur: 0.5, cut: { what: 'auto', back: { how: 'color', amt: 1, c: '#ffffff' } } }))); });
  const f = await u.export('cutout', async () => { await page.locator('.xp .seg button', { hasText: '480p' }).first().click(); }), v = JSON.parse(probe(f.file, '-show_streams')).streams.find((x) => x.codec_type === 'video'), px = rgb(f.file, 0.2, 640, 360), at = (x, y) => [...px.subarray((Math.round(y * 359) * 640 + Math.round(x * 639)) * 3).subarray(0, 3)];
  check(v.width === 854 && is(at(...FAR), [255, 255, 255], 12) && !is(at(...thing(0.2)), [255, 255, 255], 12), 'the film has it too', JSON.stringify([v.width, at(...FAR), at(...thing(0.2))]));
  await u.shut(); await u.home(); await page.waitForSelector('.draft img');
  const small = await page.evaluate(async (l) => { const i = document.querySelector('.draft img'), g = document.createElement('canvas').getContext('2d'); await i.decode(); g.canvas.width = i.naturalWidth; g.canvas.height = i.naturalHeight; g.drawImage(i, 0, 0); return l.map(([x, y]) => [...g.getImageData(Math.floor(x * i.naturalWidth), Math.floor(y * i.naturalHeight), 1, 1).data.slice(0, 3)]); }, [FAR, thing(0.15)]);
  check(is(small[0], [255, 255, 255], 12) && !is(small[1], [255, 255, 255], 12), 'and so has its picture on the home screen', JSON.stringify(small)); await u.shot('home');
  return u;
};

/* ---- every panel fits on small and large screens, in both languages */
/** In the page: where Delete is in the row of tools of what is chosen, in words when it is not on the screen without a swipe. */
const DELETE_AT = () => {
  const row = document.querySelector('.bar-s'), all = [...(row?.querySelectorAll('.tool') ?? [])], del = all.find((e) => e.classList.contains('warn')), q = del?.getBoundingClientRect(), r = row?.getBoundingClientRect();
  if (!q) return 'no Delete at all';
  return row.scrollLeft === 0 && q.left >= r.left - 1 && q.right <= r.right + 1 ? '' : `number ${all.indexOf(del) + 1} in the row, from ${Math.round(q.left)} to ${Math.round(q.right)} in a row that ends at ${Math.round(r.right)}`;
};
/** Android draws every letter larger when somebody has set the phone so, and the app lets it go up to 115 %. A browser cannot do that by itself, so the page's own rules are changed. */
const large = (k) => {
  const go = (l) => { for (const r of l) { if (r.cssRules?.length) go(r.cssRules); const f = r.style?.fontSize; if (f && !/em|%|inherit/.test(f)) r.style.fontSize = `calc((${f})*${k})`; } };
  for (const s of document.styleSheets) go(s.cssRules);
};
FLOWS.fits = async () => {
  const all = [];
  const run = async (device, lang, letters = 1) => {
    const as = lang + (letters > 1 ? `, letters at ${Math.round(letters * 100)} %` : ''), u = await phone(`${device} ${lang}${letters > 1 ? ' large' : ''}`, device, lang), { page } = u;
    await u.start(['count.mp4', 'photo.jpg']); if (letters > 1) await page.evaluate(large, letters);
    await u.S(async (S) => { const a = await import('/src/ui/actions.ts'); window.AC = a; a.addText(undefined, 'കേരളം സുന്ദരം'); a.addSticker('emoji', '😊'); a.addFxLayer('vhs', 0.5); a.addSound('music:house', 'House', 8); a.setCaptions([{ start: 0, end: 1, text: 'ഒന്ന്' }, { start: 1, end: 2, text: 'രണ്ട്' }], true); S.sel.value = null; S.panel.value = null; });
    // a cut-out that waits for somebody to go on with it
    await u.S(async (S) => { const { paused } = await import('/src/ui/cutting.ts'), { cutKey } = await import('/src/engine/cut/cut.ts'), O = await import('/src/engine/ops.ts'), m = S.project.value.main[0], cut = { what: 'tap', at: [[0.5, 0.5, 0]], back: { how: 'blur', amt: 0.4 }, brush: [{ add: true, w: 0.1, p: [0.1, 0.1, 0.2, 0.2] }] }; paused.value = new Set([cutKey({ ...m, cut })]); S.edit((p) => O.patch(p, m.id, (i) => ({ ...i, cut }))); });
    const PANELS = [['clip', 'speed volume filter adjust fx anim crop mask edge cutout cutout:back cutout:edge cutout:brush chroma blend place steady mblur voice eq denoise silence scenes'.split(' ')], ['text', ['text:kb', 'text:look', 'text:look:all', 'text:font', 'text:style', 'text:words', 'text:hi', 'track']], ['sticker', ['sticker']], ['fx', ['fx', 'area', 'strength']], ['sound', ['beats', 'volume']], ['none', ['canvas:ratio', 'canvas:bg', 'media:main', 'sound:music', 'sound:sfx sound:net', 'sound:mine', 'sound:rec', 'titles', 'captions', 'draw', 'cover', 'markers', 'view', 'tools']]];
    const bad = [];
    for (const [kind, list] of PANELS) for (const id of list) {
      const wrong = await u.S(async (S, [kind, id]) => {
        const p = S.project.value, i = { clip: p.main[0], text: p.layers.find((l) => l.kind === 'text' && !l.cap), sticker: p.layers.find((l) => l.kind === 'sticker'), fx: p.layers.find((l) => l.kind === 'fx'), sound: p.audio[0] }[kind], [a, tab, more] = id.split(':');
        S.panel.value = null; S.sel.value = i?.id ?? null; await new Promise((r) => setTimeout(r, 30));
        S.panel.value = { id: a, tab, all: !!more }; await new Promise((r) => setTimeout(r, 160)); await Promise.all((document.querySelector('.sheet')?.getAnimations() ?? []).map((x) => x.finished.catch(() => {})));
        const out = [], W = innerWidth, H = innerHeight, slides = (e) => { for (let q = e.parentElement; q && q !== sheet; q = q.parentElement) if (/auto|scroll/.test(getComputedStyle(q).overflowX) && q.scrollWidth > q.clientWidth) return true; return false; }, sheet = document.querySelector('.sheet'), name = (e) => `${e.className || e.tagName}`.slice(0, 24) + ' ' + (e.textContent || e.getAttribute('aria-label') || '').slice(0, 18);
        if (!sheet) return ['no panel'];
        if (document.scrollingElement.scrollWidth > W || document.scrollingElement.scrollHeight > H + 1) out.push('the page scrolls');
        const r = sheet.getBoundingClientRect(), ok = sheet.querySelector('header .ok')?.getBoundingClientRect();
        if (r.bottom > H + 1 || r.right > W + 1 || r.left < -1) out.push(`panel ${Math.round(r.left)}..${Math.round(r.right)} x ${Math.round(r.top)}..${Math.round(r.bottom)} in ${W}x${H}`);
        if (!ok || ok.right > W || ok.top < 0 || ok.width < 30) out.push('no way to finish');
        const body = sheet.querySelector('.sheet-b'), b = body?.getBoundingClientRect();
        if (body && body.scrollWidth > body.clientWidth + 1) out.push(`slides sideways by ${body.scrollWidth - body.clientWidth}`);
        // rows that scroll: Android's simulated phone stands still for good when one with a mask moves, so their ends fade under a shade that sticks there
        for (const e of document.querySelectorAll('.ed *')) if (/auto|scroll/.test(getComputedStyle(e).overflowX) && getComputedStyle(e).maskImage !== 'none') { out.push('a mask on a row that scrolls: ' + name(e)); break; }
        for (const e of document.querySelectorAll('.ed [data-more]')) {
          const q = e.getBoundingClientRect(), [l, r] = [...e.querySelectorAll(':scope > .tk > .fd > b')].map((b) => b.getBoundingClientRect()), more = e.dataset.more;
          if (more.includes('l') && Math.abs(l.left - q.left) > 1 || more.includes('r') && Math.abs(r.right - q.right) > 1) { out.push(`the shade is not at the end (${more}, ${Math.round(l.left - q.left)}, ${Math.round(q.right - r.right)}): ` + name(e)); break; }
        }
        for (const e of document.querySelectorAll('.ed .fd')) if (!/, 0\)$|^transparent$/.test(getComputedStyle(e).backgroundColor)) { out.push('the shade of a row covers it: ' + name(e.parentElement.parentElement)); break; }
        // a word in a button of a row has no box of its own: that is what it looks like when it shares its name with something else
        for (const e of sheet.querySelectorAll('.seg button *, .chips button *')) if (!/, 0\)$|^transparent$/.test(getComputedStyle(e).backgroundColor) && e.getBoundingClientRect().width > 12) { out.push('a box in a button: ' + name(e.closest('button'))); break; }
        for (const v of sheet.querySelectorAll('.sl-v')) { const r = document.createRange(); r.selectNodeContents(v); if (r.getBoundingClientRect().right > v.getBoundingClientRect().right + 1) { out.push('a value reaches out of its slider: ' + name(v.parentElement)); break; } }
        for (const k of sheet.querySelectorAll('.kbd .k')) { const q = k.getBoundingClientRect(); if (q.bottom > H || q.right > W + 1 || q.left < -1) { out.push('a key is cut off: ' + name(k)); break; } }
        // the letters on the keys: at the start, after a consonant, then the other two pages of keys
        const press = async (q) => { const e = [...sheet.querySelectorAll('.kbd .k')].find((e) => (q[0] === '.' ? e.matches(q) : e.textContent === q)); e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); e.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })); await new Promise((r) => setTimeout(r, 90)); };
        const places = new Set(), cut = new Set();
        if (tab === 'kb' && sheet.querySelector('.kbd')) for (const q of ['', 'ക', '.bk', '.fn:not(.bk, .w2)', '.fn:not(.bk, .w2)', '.w2', '.w2']) {
          if (q) await press(q);
          for (const k of sheet.querySelectorAll('.kbd .k')) { const r = document.createRange(); r.selectNodeContents(k); if (r.getBoundingClientRect().width > k.clientWidth + 0.6) cut.add(k.textContent); }
          const v = [...sheet.querySelectorAll('.kbd .k.v')]; if (v.length === 11) places.add(v.map((k) => Math.round(k.getBoundingClientRect().left)).join());
        }
        if (cut.size) out.push('letters cut off on their keys: ' + [...cut].join(' ')); if (places.size > 1) out.push('keys move while somebody types');
        const field = sheet.querySelector('.wr .ta'); if (field && field.clientWidth < 120) out.push(`only ${field.clientWidth} px to write in`);
        const under = document.querySelector('.ed .tp')?.getBoundingClientRect(); if (under?.width) for (const e of document.querySelectorAll('.ed .tp button')) { const q = e.getBoundingClientRect(); if (q.width && (q.right > under.right + 1 || q.left < under.left - 1)) { out.push('under the picture, cut off: ' + name(e)); break; } }
        // words that are cut off inside a button or label
        for (const e of sheet.querySelectorAll('.pill, .btn, .sl-l, .tg span, h2, .seg button, .tool span, .sa span')) { if (e.closest('.chips') || getComputedStyle(e).overflow === 'visible' && !e.matches('.sl-l')) continue; if (e.scrollWidth > e.clientWidth + 2 && e.clientWidth) out.push('cut off: ' + name(e)); }
        for (const e of sheet.querySelectorAll('button, .sl')) { const q = e.getBoundingClientRect(); if (!q.width) continue; if ((q.right > W + 1 || q.left < -1) && !slides(e)) { out.push('sticks out: ' + name(e)); break; } if (q.height < 24 && !e.closest('.cues')) { out.push('too small to hit: ' + name(e)); break; } }
        return out;
      }, [kind, id]);
      if (SHOTS && wrong.length) await u.shot(id.replace(':', '-'));
      for (const w of wrong) bad.push(`${id}: ${w}`);
    }
    // Delete has to be on the screen as soon as something is chosen: nobody should have to swipe through the tools for it
    const far = [];
    await u.S(() => { window.AC.addColorLayer({ adj: { con: 20 } }); }); // a layer that changes the colours has a row of its own, so the project gets one too
    for (const kind of ['clip', 'text', 'sticker', 'fx', 'adjust', 'sound', 'caption']) {
      const at = await u.S(async (S, kind) => {
        const p = S.project.value, i = { clip: p.main[0], text: p.layers.find((l) => l.kind === 'text' && !l.cap), caption: p.layers.find((l) => l.kind === 'text' && l.cap), sticker: p.layers.find((l) => l.kind === 'sticker'), fx: p.layers.find((l) => l.kind === 'fx'), adjust: p.layers.find((l) => l.kind === 'adjust'), sound: p.audio[0] }[kind];
        if (!i) return 'nothing of this kind in the project';
        S.panel.value = null; S.sel.value = null; await new Promise((r) => setTimeout(r, 60)); S.sel.value = i.id; await new Promise((r) => setTimeout(r, 250));
        return '';
      }, kind) || await page.evaluate(DELETE_AT);
      if (at) far.push(`${kind}: ${at}`);
    }
    // several things chosen at once have a row of their own (a cell of a collage has one too: the flow `photo` looks at that)
    await u.S(async (S) => { const p = S.project.value; S.panel.value = null; S.sel.value = null; S.multi.value = new Set([p.main[0].id, p.layers[0].id]); await new Promise((r) => setTimeout(r, 250)); });
    const several = await page.evaluate(DELETE_AT);
    if (several) far.push(`several things: ${several}`);
    await u.S((S) => { S.multi.value = null; });
    note(!far.length, `fits: Delete is there without a swipe on ${device} (${as})`, far.join(' | '));
    await u.none(); await page.locator('.top .btn.pri').click(); await u.wait(300);
    bad.push(...await page.evaluate(() => {
      const out = [], b = [...document.querySelectorAll('.xp .seg button')], go = document.querySelector('.xp-f .btn.pri')?.getBoundingClientRect(), flat = b.filter((e) => e.getBoundingClientRect().height < 26).length, cut = b.find((e) => e.scrollWidth > e.clientWidth + 2 || e.getBoundingClientRect().right > e.closest('.seg').getBoundingClientRect().right);
      if (flat) out.push(`export: ${flat} flat buttons`);
      if (cut) out.push(`export: cut off: ${cut.textContent}`);
      if (!go || go.bottom > innerHeight || go.right > innerWidth) out.push('export: no way to start');
      return out;
    })); await u.shot('export');
    note(!bad.length, `fits: every panel on ${device} (${as})`, bad.slice(0, 12).join(' | '));
    all.push(...u.errors);
    await u.ctx.close();
  };
  /** A tablet wide enough for a panel beside the picture, while the phone's own keyboard takes up the lower part of the screen. */
  const typing = async () => {
    const u = await phone('tablet typing', 'iPad Pro 11'), { page } = u, { width, height } = page.viewportSize();
    await u.start(['photo.jpg']); await u.tool('Text'); await u.tab('Phone keyboard'); await page.locator('.sheet textarea').click(); await page.setViewportSize({ width, height: height - 400 }); await u.wait(400);
    const r = await page.evaluate(() => { const [s, f, ok] = ['.sheet', '.sheet textarea', '.sheet header .ok'].map((q) => document.querySelector(q).getBoundingClientRect()); return { kb: document.body.classList.contains('kb'), sheet: [s.left, s.top, s.right, s.bottom].map(Math.round), field: [f.top, f.bottom].map(Math.round), ok: Math.round(ok.bottom), page: [innerWidth, innerHeight] }; });
    note(r.kb && r.sheet[2] === width && r.sheet[3] - r.sheet[1] > 400 && r.sheet[3] <= height - 400 && r.field[0] > r.sheet[1] && r.field[1] < r.sheet[3] && r.ok < r.field[0], 'fits: a tablet keeps the panel in its place while somebody types', JSON.stringify(r)); await u.shot('typing');
    all.push(...u.errors); await u.ctx.close();
  };
  /** An iPhone held sideways with the camera at its right: nothing to touch lies under that. */
  const notch = async () => {
    const u = await phone('notch', 'iPhone 14 landscape', 'ml'), { page } = u, bad = [];
    await u.start(['count.mp4']); await page.setViewportSize({ width: 844, height: 390 }); await page.evaluate(() => document.documentElement.style.setProperty('--sar', '59px'));
    await u.S(async (S) => (await import('/src/ui/actions.ts')).addText(undefined, 'കേരളം'));
    for (const [layer, id, tab] of [[true, 'text', 'kb'], [true, 'text', 'style'], [false, 'adjust'], [false, 'filter'], [false, 'speed'], [false, 'sound', 'music']]) bad.push(...await u.S(async (S, [layer, id, tab]) => {
      const p = S.project.value; S.panel.value = null; S.sel.value = (layer ? p.layers : p.main)[0].id; await new Promise((r) => setTimeout(r, 60)); S.panel.value = { id, tab }; await new Promise((r) => setTimeout(r, 400));
      // what stands in a row that scrolls ends where the row ends
      const end = (e) => { let x = e.getBoundingClientRect().right; for (let q = e.parentElement; q && !q.matches('.sheet'); q = q.parentElement) if (/auto|scroll/.test(getComputedStyle(q).overflowX)) x = Math.min(x, q.getBoundingClientRect().right); return x; };
      return [...document.querySelectorAll('.sheet :is(button, input, textarea, .sl-t, .sl-v)')].filter((e) => e.getClientRects().length && end(e) > innerWidth - 58).map((e) => `${id}: ${(e.getAttribute('aria-label') ?? e.textContent).slice(0, 14)}`);
    }, [layer, id, tab]));
    note(!bad.length, 'fits: nothing of a panel lies under the camera of a phone held sideways', bad.slice(0, 8).join(' | ')); await u.shot('notch');
    all.push(...u.errors); await u.ctx.close();
  };
  const list = [['Moto G4', 'ml', 1.15], ['Moto G4', 'ml'], ['iPhone SE (3rd gen)', 'ml'], ['iPhone 14', 'en'], ['Pixel 7', 'ml'], ['iPhone SE landscape', 'ml'], ['iPhone 14 landscape', 'en'], ['iPad Mini', 'ml'], ['Galaxy S9+', 'en'], typing, notch], next = async () => { for (let d = list.shift(); d; d = list.shift()) await (typeof d === 'function' ? d() : run(...d)); };
  await Promise.all([next(), next()]);
  return { errors: all, name: 'fits', ctx: { close() {} } };
};

/* ---- a film that is slow to search through gets a small copy for the preview */
FLOWS.light = async () => {
  const u = await phone('light'), { page, check } = u;
  heavy(c.dir);
  /** What is in the small moving pictures on the screen, as one number each: 0 for a plain one. */
  const small = () => page.evaluate(() => [...document.querySelectorAll('canvas')].filter((x) => { const r = x.getBoundingClientRect(); return r.width > 30 && r.top < innerHeight - 20 && r.bottom > 20 && r.left < innerWidth - 20 && r.right > 20; }).map((x) => {
    const g = Object.assign(document.createElement('canvas'), { width: 24, height: 24 }).getContext('2d', { willReadFrequently: true });
    g.drawImage(x, 0, 0, 24, 24);
    const d = g.getImageData(0, 0, 24, 24).data;
    let n = 0, plain = true;
    for (let i = 0; i < d.length; i++) { n = (n * 31 + d[i]) | 0; if (d[i] !== d[i % 4]) plain = false; }
    return plain ? 0 : n;
  }));
  const alive = async (what) => {
    let a = [], b = [];
    for (let k = 0; k < 30; k++) { a = await small(); if (a.length > 2 && a.every((x) => x)) break; await u.wait(200); }
    for (let k = 0; k < 10; k++) { await u.wait(200); b = await small(); if (b.some((x, i) => x !== a[i])) break; }
    check(a.length > 2 && a.every((x) => x) && b.some((x, i) => x !== a[i]), `${what}: every small picture is drawn, and they move`, `${a.filter((x) => x).length} of ${a.length}, ${b.filter((x, i) => x !== a[i]).length} have moved`);
  };
  await u.home(); await alive('home');
  await page.locator('h2 .tx', { hasText: 'See all' }).first().click(); await page.waitForSelector('.page'); await u.wait(500);
  await alive('templates');
  await u.back(); await page.waitForSelector('.hero'); await u.wait(300);
  await u.start(['heavy.mov']);
  const id = (await u.project()).main[0].asset;
  /** The number in the picture at `t`, and which copy it was read from. */
  const look = async (t) => { await u.seek(t); await u.wait(450); return u.S((S) => { const pl = S.thePlayer(), r = pl.comp.pixels(S.project.value, pl.time.value, pl.frames.provider, {}, 640); let n = 0; for (let b = 0; b < 8; b++) if (r.px[(Math.round((630 / 720) * r.h) * r.w + Math.round(((70 + b * 60) / 1280) * r.w)) * 4] > 128) n |= 1 << b; return { n, light: pl.frames.slots.some((s) => s.light) }; }); };
  const right = (l) => l.every(([t, g]) => near(g.n, Math.floor(t * 30 + 1e-6), 1)), told = (l) => l.map(([t, g]) => `${t}s: ${g.n}${g.light ? ' small' : ''}`).join(', '), TIMES = [0.3, 4.1, 1.7, 5.8];
  const first = await look(2.5); check(near(first.n, 75, 1), 'right away the preview plays the file itself', told([[2.5, first]]));
  // the copy is made behind the scenes, and beside other tests on a slow machine that takes minutes. When it does not come at all, the failure says how far it got
  await u.until(async (S, id) => { window.L ??= await import('/src/engine/media/light.ts'); return window.L.lightened.value?.id === id; }, id, FILM).catch(async (e) => {
    throw new Error(`${e.message.slice(0, 60)}: no small copy after ${FILM / 1000} s. ${JSON.stringify(await u.S(async () => ({ making: window.L.lightening.value, held: (await import('/src/engine/stop.ts')).onDuty() || 'by nothing' })).catch((x) => String(x)))}`);
  });
  const seen = []; for (const t of TIMES) seen.push([t, await look(t)]);
  check(right(seen) && seen.every(([, g]) => g.light), 'soon it plays a small copy, upright and at the same times', told(seen));
  const b64 = await u.S(async (S, id) => { const { db } = await import('/src/lib/db.ts'), b = new Uint8Array(await (await db.get('blobs', 'light:' + id)).arrayBuffer()); let s = ''; for (let k = 0; k < b.length; k += 8192) s += String.fromCharCode(...b.subarray(k, k + 8192)); return btoa(s); }, id);
  writeFileSync(c.at('small.mp4'), Buffer.from(b64, 'base64'));
  const v = JSON.parse(probe(c.at('small.mp4'), '-select_streams', 'v', '-show_streams', '-show_entries', 'packet=pts_time,flags')), keys = v.packets.filter((x) => x.flags.startsWith('K')).map((x) => +x.pts_time).sort((a, b) => a - b);
  check(v.packets.length === 180 && v.streams[0].width === 1280 && Math.max(...keys.slice(1).map((k, i) => k - keys[i])) < 0.6, 'with a picture to jump to twice a second', `${v.streams[0].width}x${v.streams[0].height}, ${v.packets.length} pictures, ${keys.length} to jump to`);
  await u.S(async (S) => { S.thePlayer().play(1); }); await u.wait(900);
  const runs = await u.S((S) => { const pl = S.thePlayer(), t = pl.time.value, r = pl.comp.pixels(S.project.value, t, pl.frames.provider, {}, 640); let n = 0; for (let b = 0; b < 8; b++) if (r.px[(Math.round((630 / 720) * r.h) * r.w + Math.round(((70 + b * 60) / 1280) * r.w)) * 4] > 128) n |= 1 << b; pl.pause(); return { t, n }; });
  check(near(runs.n / 30, runs.t, 0.2) && runs.t > 1.2, 'and it plays', `${runs.n} at ${runs.t.toFixed(2)} s`);

  // as sharp as the person wants
  await u.none(); await u.press('View and timing'); await page.waitForSelector('.sheet .seg');
  const dots = {}, pick = async (q) => { await page.locator('.sheet .seg button', { hasText: new RegExp(`^${q}$`) }).click(); await u.wait(400); dots[q] = await u.S((S) => { const { width, height } = S.thePlayer().comp.g.gl.canvas; return Math.min(width, height); }); };
  for (const q of ['Low', 'Medium', 'High']) await pick(q);
  const sharp = await look(4.1); await u.shot('quality'); await pick('Auto');
  check(dots.Low < dots.Medium && dots.Medium < dots.High && dots.High >= dots.Auto, 'the preview is as sharp as the person wants', JSON.stringify(dots));
  const back = await look(4.1); check(near(sharp.n, 123, 1) && !sharp.light && near(back.n, 123, 1) && back.light, 'only for the sharpest it plays the file itself', told([[4.1, sharp], [4.1, back]]));

  await u.back(); await u.press('Settings'); await page.waitForSelector('.page.set'); await u.wait(400);
  const row = page.locator('.set .tg', { hasText: 'Smooth preview' }), says = await row.textContent();
  await u.shot('settings');
  check(/Copies: \d/.test(says), 'Settings tells how much room the copies take', says);
  await row.click(); await u.wait(700);
  const left = await u.S(async () => { const { db } = await import('/src/lib/db.ts'); return (await db.keys('blobs')).filter((k) => k.startsWith('light:')).length; });
  check(left === 0 && !/Copies/.test(await row.textContent()), 'switched off, they are gone', left);
  await page.locator('.page.set .top .ib').first().click(); await page.waitForSelector('.hero'); await page.locator('.draft, .dr, .card').first().click(); await page.waitForSelector('.ed .it.m'); await u.wait(500);
  const again = await look(3.3); check(near(again.n, 99, 1) && !again.light, 'and the preview plays the file itself again', told([[3.3, again]]));

  // the pictures in the timeline come from the phone's memory the next time: here the file itself is gone
  const strip = (id) => u.S(async (S, id) => {
    const { stripOf } = await import('/src/engine/media/assets.ts'), s = stripOf(id), read = (f) => { const d = f.getContext('2d').getImageData(0, 0, f.width, f.height).data; let n = 0; for (let b = 0; b < 8; b++) if (d[(Math.round((630 / 720) * f.height) * f.width + Math.round(((70 + b * 60) / 1280) * f.width)) * 4] > 128) n |= 1 << b; return n; };
    return s.frames.map((f, i) => (f ? Math.abs(read(f) - (((i + 0.3) * s.step * 30) & 255)) : 99));
  }, id);
  const made = await strip(id);
  await u.S(async (S, id) => { const { db } = await import('/src/lib/db.ts'); await db.del('blobs', id); }, id);
  await page.reload(); await page.waitForSelector('.draft'); await page.locator('.draft .dr-o').first().click(); await page.waitForSelector('.ed .it.m'); await u.wait(600); await u.shot('kept-pictures');
  const kept = await strip(id); check(made.length > 5 && made.every((d) => d <= 2) && kept.length === made.length && kept.every((d) => d <= 2), 'the pictures in the timeline are kept, each in its place', `off by ${made.join(' ')} when made, ${kept.join(' ')} afterwards`);
  u.errors.splice(0, u.errors.length, ...u.errors.filter((e) => !/file|blob|missing|gone/i.test(e)));
  return u;
};

/* ---- music and sounds from the internet, with answers in place of the real sites */
FLOWS.online = async () => {
  const u = await phone('online'), { page, check, ctx } = u, mp3 = readFileSync(c.at('song.mp3')), asked = [];
  let readable = true, there = true;
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  // `there`: the site answers. `readable`: it says that pages may read its files.
  const file = (r) => {
    const q = r.request(), part = /bytes=(\d+)-(\d*)/.exec(q.headers().range ?? ''), from = +(part?.[1] ?? 0), to = part?.[2] ? +part[2] : mp3.length - 1, body = mp3.subarray(from, to + 1);
    asked.push(q.url());
    if (!there) return r.abort('internetdisconnected');
    // incompetech.com calls its music "some file", as it really does
    return r.fulfill({ status: part ? 206 : 200, contentType: new URL(q.url()).host === 'incompetech.com' ? 'application/octet-stream' : 'audio/mpeg', headers: { 'access-control-allow-origin': readable ? '*' : 'https://example.com', 'accept-ranges': 'bytes', 'content-length': String(body.length), ...(part ? { 'content-range': `bytes ${from}-${to}/${mp3.length}` } : {}) }, body: q.method() === 'HEAD' ? '' : body });
  };
  for (const site of ['incompetech.com', 'upload.wikimedia.org', 'cdn.freesound.org']) await page.route(`https://${site}/**`, file);
  const work = (index, name, License, over = {}) => ({ index, title: `File:${name}.ogg`, videoinfo: [{ url: `https://upload.wikimedia.org/${name}.ogg`, descriptionurl: `https://commons.wikimedia.org/wiki/File:${name.replace(/ /g, '_')}.ogg`, duration: 24, mime: 'application/ogg', derivatives: [{ src: `https://upload.wikimedia.org/${name}.ogg.mp3`, type: 'audio/mpeg' }], extmetadata: { License: { value: License }, LicenseShortName: { value: License === 'cc0' ? 'CC0' : 'CC BY 3.0' }, LicenseUrl: { value: 'https://creativecommons.org/licenses/by/3.0' }, Artist: { value: '<a href="//x">Asha</a>' } }, ...over }] });
  const json = (r, body) => { asked.push(r.request().url()); return r.fulfill({ json: body, headers: { 'access-control-allow-origin': '*' } }); };
  await page.route('https://commons.wikimedia.org/**', (r) => json(r, { query: { pages: [work(2, 'Bell in Thrissur', 'cc-by-3.0'), work(1, 'Bell nearby', 'cc0'), work(3, 'Shared bell', 'cc-by-sa-4.0'), work(4, 'En-us-bell', 'cc0', { duration: 1 })] } }));
  await page.route('https://api.openverse.org/**', (r) => json(r, { page: 1, page_count: 1, results: [{ id: 'a', title: 'Bell.wav', url: 'https://cdn.freesound.org/bell.mp3', creator: 'ringer', license: 'by', license_version: '4.0', license_url: 'https://creativecommons.org/licenses/by/4.0/', foreign_landing_url: 'https://freesound.org/s/1/', duration: 3000 }] }));
  const row = (name) => page.locator('.snd', { has: page.locator(`b:text-is("${name}")`) }), names = () => page.locator('.snds .snd b').allTextContents();

  await u.start(['count.mp4']); await u.S((S) => { S.edit((p) => ({ ...p, main: p.main.map((m) => ({ ...m, muted: true })) })); }); await u.tool('Sound');
  await page.waitForSelector('.songs-n, .snds .snd'); await u.tab('Happy'); await page.waitForSelector('.songs-n');
  const list = await names(), order = await page.evaluate(() => [...document.querySelectorAll('.snds > *')].findIndex((e) => e.matches('.songs-n')));
  check(order > 0 && list.indexOf('Carefree') === order && !asked.length, 'the app\'s own songs, then the online ones, with nothing loaded yet', `${order} own, then ${list[order]}`);
  await row('Carefree').locator('.snd-p').click(); await page.waitForFunction(() => { const s = document.querySelector('.snd.on small')?.textContent ?? ''; return /^00:0[1-9]/.test(s); }, null, { timeout: 9000 });
  await u.shot('playing');
  const at = async () => +(await page.locator('.snd-b').inputValue());
  await page.locator('.snd-b').evaluate((e) => { e.value = '8'; e.dispatchEvent(new Event('input', { bubbles: true })); }); await u.wait(500);
  check(asked[0] === 'https://incompetech.com/music/royalty-free/mp3-royaltyfree/Carefree.mp3' && await at() > 7.9 && await at() < 10, 'an online song plays, also from another moment', `${await at()}`);
  await row('Carefree').locator('.add').click(); await u.until((S) => S.project.value.audio.length === 1); await u.wait(300);
  let p = await u.project(); const loaded = asked.length;
  check(p.audio[0].name === 'Carefree' && near(p.audio[0].dur, 12, 0.1), 'and lies under the video', `${p.audio[0].name}, ${p.audio[0].dur.toFixed(1)} s`);
  await u.none(); await u.tool('Sound'); await u.tab('Happy'); await row('Carefree').locator('.add').click(); await u.until((S) => S.project.value.audio.length === 2);
  p = await u.project(); check(p.audio[0].asset === p.audio[1].asset && asked.length === loaded, 'a second time it is not loaded again');
  await u.press('Undo');

  // searching: only what every video may use, and the second site is asked only when the person wants it
  await u.none(); await u.tool('Sound'); await u.tab('Music'); await page.locator('.sheet-b .shf > .ib').click(); await page.locator('.sheet .find input').fill('bell'); await u.wait(200);
  await page.locator('.seek').click(); await page.waitForSelector('.net-f'); await row('Bell nearby').waitFor();
  check(JSON.stringify(await names()) === '["Bell nearby","Bell in Thrissur"]' && !asked.some((a) => a.includes('openverse')), 'a search finds free works only', (await names()).join(', '));
  check(/gsrsearch=filetype%3Aaudio\+bell\+/.test(asked.find((a) => a.includes('commons.wiki'))), 'with the typed words');
  await u.shot('found'); await u.press('Search Openverse too'); await row('Bell').waitFor();
  check((await row('Bell').locator('small').textContent()).includes('CC BY 4.0 · ringer'), 'more of them from Openverse, with licence and maker', await row('Bell').locator('small').textContent());
  await row('Bell in Thrissur').locator('.add').click(); await u.until((S) => S.project.value.audio.length === 2);
  check(await page.locator('.toast').textContent().then((x) => /named/.test(x)), 'the person is told that its maker has to be named');

  // a browser that may play the file but not read it
  readable = false;
  await u.none(); await u.tool('Sound'); await u.tab('Funny'); await row('Sneaky Snitch').locator('.add').click(); await page.waitForSelector('.box a'); await u.shot('by-hand');
  check(await page.locator('.box a').getAttribute('href') === 'https://incompetech.com/music/royalty-free/mp3-royaltyfree/Sneaky%20Snitch.mp3', 'a file the browser may not read is opened by hand');
  await u.files(['song.mp3'], () => page.locator('.box .btn.pri').click()); await u.until((S) => S.project.value.audio.length === 3);
  const hand = await u.S(async (S) => { const { assetOf } = await import('/src/engine/media/assets.ts'), a = assetOf(S.project.value.audio[2].asset); return [a.name, a.credit?.by]; });
  check(hand.join() === 'Sneaky Snitch,Kevin MacLeod', 'and keeps its name and maker', hand.join());
  await u.press('Undo');
  there = false;
  await u.none(); await u.tool('Sound'); await u.tab('Funny'); await row('Fluffing a Duck').locator('.add').click(); await page.waitForSelector('.toast:has-text("internet")');
  check((await u.project()).audio.length === 2, 'without a connection it says so');
  await u.none();

  // the finished video: who has to be named
  const words = '"Carefree" Kevin MacLeod (incompetech.com)\nLicensed under Creative Commons: By Attribution 4.0 License\nhttp://creativecommons.org/licenses/by/4.0/\n\n"Bell in Thrissur" by Asha, edited\nhttps://commons.wikimedia.org/wiki/File:Bell_in_Thrissur.ogg\nLicensed under CC BY 3.0 https://creativecommons.org/licenses/by/3.0';
  const out = await u.export('credits', async () => {
    await page.locator('.xp .seg button', { hasText: 'Sound' }).click(); await page.waitForSelector('.xp-c'); await u.press('Show in the video'); await u.shot('names');
  });
  const line = (await u.project()).layers.find((l) => l.kind === 'text'), wave = pcm(out.file);
  check(line?.text === '"Carefree" Kevin MacLeod (incompetech.com), CC BY 4.0\n"Bell in Thrissur" Asha, CC BY 3.0' && near(line.start + line.dur, 6, 0.1), 'a line with the names can be shown at the end', line?.text);
  check(await page.locator('.xp-c p').textContent() === words, 'the words for the description stand next to the finished file', await page.locator('.xp-c p').textContent());
  await u.press('Copy', page.locator('.xp-c')); check(await page.evaluate(() => navigator.clipboard.readText()) === words, 'and can be copied');
  let re = 0, im = 0; for (let i = 48000; i < 96000; i++) { re += wave[i] * Math.cos((2 * Math.PI * 220 * i) / 48000); im += wave[i] * Math.sin((2 * Math.PI * 220 * i) / 48000); }
  check((2 * Math.hypot(re, im)) / 48000 > 0.02, 'the songs are in the file', ((2 * Math.hypot(re, im)) / 48000).toFixed(3));
  u.errors = u.errors.filter((e) => !/CORS|ERR_FAILED|ERR_INTERNET|net::|NetError/.test(e)); // the two refusals above
  return u;
};

/* ---- the app's own gallery (gallery.tsx), on a phone that is played here: its photos and videos, its folders, and an owner who allows all of it, some of it or nothing */
FLOWS.gallery = async () => {
  const u = await phone('gallery'), { page, check } = u, film = readFileSync(c.at('count.mp4')), leaf = readFileSync(c.at('photo.jpg'));
  await page.route(/\/_capacitor_content_\//, (r) => r.fulfill(/\/made\//.test(r.request().url()) ? { body: leaf, contentType: 'image/jpeg' } : { body: film, contentType: 'video/mp4' }));
  await page.addInitScript(() => {
    const none = async () => ({}), was = JSON.parse(localStorage.getItem('t') ?? '{}'), n = was.n ?? 20000, wait = (ms) => new Promise((r) => setTimeout(r, ms)), FOLD = ['Camera', 'WhatsApp Video', 'ഓണം', 'Download'];
    // every third is a video of 10 to 39 seconds; most lie in the camera's folder
    const all = Array.from({ length: n }, (_, i) => ({ id: `${i % 3 ? 'i' : 'v'}${50000 - i}`, secs: i % 3 ? -1 : 10 + (i % 30), at: 1798140000 - i * 3000, folder: i % 4 === 3 ? 1 + ((i >> 2) % 3) : 0 }));
    const t = (window.T = { right: was.right ?? { access: 'no' }, answers: was.answers ?? [], calls: [], small: [], broken: false, all, fails: new Set(), given: [], late: 0, slow: 0, full: false }), c = document.createElement('canvas'), x = c.getContext('2d');
    c.width = c.height = 8;
    const seen = (kinds, folder) => (t.right.access === 'some' ? all.slice(0, 4) : all).filter((q) => (kinds === 'all' || (kinds === 'video') === (q.secs >= 0)) && (!folder || `f${q.folder}` === folder));
    const paint = (id) => { x.fillStyle = `hsl(${(+id.slice(1) * 47) % 360} 60% 50%)`; x.fillRect(0, 0, 8, 8); return c.toDataURL('image/jpeg').split(',')[1]; };
    window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', convertFileSrc: (a) => location.origin + a.replace('content:/', '/_capacitor_content_'), Plugins: {
      Kathrika: { tick: none, awake: none, leave: async () => { t.calls.push('leave'); return {}; }, given: async () => ({ files: [] }), pictures: async () => ({ says: 'com.sec.android.gallery3d, asked for files' }), addListener: () => {},
        chosen: async () => { await wait(t.late); return { files: t.given }; }, shown: async ({ url }) => { t.calls.push(`shown ${url}`); await wait(t.slow); if (t.full) throw Object.assign(new Error('full'), { code: 'NO_SPACE' }); return { files: [{ url: 'content://made/leaf.jpg', name: 'leaf.jpg', type: 'image/jpeg' }] }; } },
      KathrikaPhotos: {
        access: async () => t.right, settings: async () => { t.calls.push('settings'); return {}; }, ask: async () => { t.calls.push('ask'); await wait(60); t.right = t.answers.shift() ?? { access: 'all' }; return t.right; },
        list: async (o) => { t.calls.push(`list ${o.kinds} ${o.folder || '-'} ${o.from}`); await wait(20); if (t.broken) throw new Error('the list is broken'); const l = seen(o.kinds, o.folder), p = l.slice(o.from, o.from + o.count); return { all: l.length, ids: p.map((q) => q.id), secs: p.map((q) => q.secs), at: p.map((q) => q.at) }; },
        folders: async ({ kinds }) => ({ folders: FOLD.map((name, i) => { const l = seen(kinds, `f${i}`); return { id: `f${i}`, name, n: l.length, cover: l[0]?.id }; }).filter((f) => f.n) }),
        small: async ({ id, side }) => { t.small.push(id); t.side = side; await wait(15); if (t.fails.has(id)) throw new Error('no picture of it'); return { data: paint(id) }; },
        large: async ({ id, side }) => { t.calls.push(`large ${id} ${side}`); return { data: paint(id) }; },
      },
    } };
  });
  const set = async (o) => { await page.goto(s.url + '/'); await page.evaluate((o) => localStorage.setItem('t', JSON.stringify(o)), o); await u.home(); };
  const calls = () => page.evaluate(() => T.calls), tile = (i) => page.locator('.gt-b').nth(i), text = async (at) => (await page.locator(at).innerText()).replace(/\s+/g, ' ').trim();
  /** What the page asks the phone for, and what it gets. */
  const gives = async (list, act) => { const [f] = await Promise.all([page.waitForEvent('filechooser'), act()]), a = await f.element().evaluate((e) => `${e.accept}${e.multiple ? ' (several)' : ''}`); await f.setFiles(list.map((x) => c.at(x))); return a; };
  const add = () => page.locator('.gal-f .btn.pri').click(), shut = async () => { await page.locator('.gal header .ib').click(); await u.wait(100); };

  // the first time: what for, before the phone asks anything, and a way without it
  await set({ answers: [{ access: 'no' }, { access: 'no', never: true, name: 'Photos and videos of the test' }] });
  await page.click('.hero'); await page.waitForSelector('.gal-m .btn.pri'); await u.wait(200); await u.shot('why');
  check(/^Your photos and videos, right here .*They stay on the phone, and only what you choose goes into your video\. Allow Or choose without allowing it: Phone's gallery Files$/.test(await text('.gal-m')) && !(await calls()).length, 'before anything is asked, the app says what it wants to show and that there is another way', `${await text('.gal-m')} ${await calls()}`);
  check(await gives(['count.mp4'], () => u.press("Phone's gallery")) === 'image/*,video/* (several)', "the phone's own gallery opens without any permission"); await page.waitForSelector('.ed .it.m'); await u.back();
  await page.click('.hero'); check(await gives(['photo.jpg'], () => u.press('Files')) === 'image/*,video/*,.files (several)', 'and so does the file browser'); await page.waitForSelector('.ed .it.m'); await u.back();
  await page.click('.hero'); await u.press('Allow'); await u.wait(300);
  check(await page.locator('.gal-m .btn.pri').innerText() === 'Allow' && !(await page.locator('.gt').count()), 'refused once, it can be allowed later');
  await u.press('Allow'); await page.waitForSelector('.gal-m .btn.pri:has-text("Open the settings")'); await u.shot('never');
  check(/If the phone does not ask any more, allow "Photos and videos of the test" for Kathrika in its settings\. Open the settings Allow Or choose/.test(await text('.gal-m')), 'refused for good, it says where it can still be allowed, by the name that the phone gives it', await text('.gal-m')); await u.press('Open the settings');
  check((await calls()).join() === 'ask,ask,settings', "and leads to the phone's settings", (await calls()).join());
  await page.evaluate(() => { T.right = { access: 'all' }; document.dispatchEvent(new Event('visibilitychange')); }); await page.waitForSelector('.gt img');
  check(true, 'allowed there, everything is shown as soon as the app is back');

  // twenty thousand of them
  await u.until(async () => window.T.calls.some((c) => c.startsWith('list all - 16'))); await u.wait(400); await u.shot('grid');
  const grid = await page.evaluate(() => { const l = [...document.querySelectorAll('.gt')], b = document.querySelector('.gal-s'), r = l[0].getBoundingClientRect(); return { tiles: l.length, pictures: document.querySelectorAll('.gt img').length, tall: b.scrollHeight, wide: b.scrollWidth - b.clientWidth, first: l[0].querySelector('button').ariaLabel, side: Math.round(r.width), asked: T.small.length, px: T.side }; });
  check(grid.tiles < 60 && grid.pictures === grid.tiles && grid.asked < 60 && Math.abs(grid.tall - Math.ceil(20000 / 3) * (grid.side + 3)) < 6700 && !grid.wide, 'twenty thousand photos and videos: only those on the screen are there, and only their pictures are asked for', JSON.stringify(grid));
  check(/^Video, 00:10, (2\d December|December 2\d)(,? 2026)?$/.test(grid.first), 'the newest comes first, with its kind, its length and its day', grid.first);
  await page.evaluate(() => { T.small.length = 0; }); // a long way in one pull: what flies past is not asked for
  const bar = await page.locator('.gal-h').evaluate((e) => { document.querySelector('.gal-s').scrollTop = 1; return new Promise((r) => setTimeout(() => { const b = e.getBoundingClientRect(); r([b.x + b.width - 8, b.y + 20]); }, 300)); });
  await page.mouse.move(...bar); await page.mouse.down(); for (let i = 1; i <= 30; i++) await page.mouse.move(bar[0], bar[1] + i * 12); await u.shot('pulled'); const month = await page.locator('.gal-h b').textContent(); await page.mouse.up(); await u.wait(900);
  const far = await page.evaluate(() => ({ top: document.querySelector('.gal-s').scrollTop, asked: T.small.length, now: [...document.querySelectorAll('.gt img')].length, tiles: document.querySelectorAll('.gt').length, on: document.querySelector('.gal-h').classList.contains('on') }));
  check(far.top > 200000 && far.asked < 330 && far.now === far.tiles && /^[A-Z][a-z]+ 202[4-6]$/.test(month), 'the handle at the side goes through years in one pull, says which month it is, and of what flies past only a little is asked for', JSON.stringify({ ...far, month }));
  // the phone is turned there, and back: the list has other columns then
  const onTop = () => page.evaluate(() => {
    const b = document.querySelector('.gal-s').getBoundingClientRect(), at = (x, y) => document.elementFromPoint(b.x + x, b.y + y)?.closest('.gt'), e = at(20, 20), row = e ? e.getBoundingClientRect().width + 3 : 0, m = e && new DOMMatrix(getComputedStyle(e).transform);
    return { n: e ? Math.round(m.m42 / row) * Math.round((b.width + 3) / row) + Math.round(m.m41 / row) : -1, cols: e ? Math.round((b.width + 3) / row) : 0, below: !!at(b.width / 2, b.height - 10) };
  });
  const size = page.viewportSize(), up = await onTop(); await page.setViewportSize({ width: size.height, height: size.width }); await u.wait(400); const over = await onTop(); await page.setViewportSize(size); await u.wait(400); const again = await onTop();
  check(up.n > 1000 && over.cols > up.cols && over.below && again.below && Math.abs(over.n - up.n) < over.cols && Math.abs(again.n - up.n) < over.cols, 'when the phone is turned, the same ones stay in sight', JSON.stringify([up, over, again]));

  await page.click('.gal-t'); await u.wait(150); await page.click('.gal-t'); await u.wait(700); const kept = await onTop(); check(Math.abs(kept.n - again.n) < again.cols, 'and after a look at the folders, too', JSON.stringify([again, kept]));

  // the first tap lifts the button "Add" to where the finger is: a second quick one there must not press it
  await page.evaluate(() => { document.querySelector('.gal-s').scrollTop = 0; }); await u.wait(400);
  let asked = 0; const counts = () => { asked++; }; page.on('filechooser', counts); const low = await page.locator('.gal-s').evaluate((e) => { const b = e.getBoundingClientRect(); return [b.right - 60, b.bottom - 30]; });
  await page.touchscreen.tap(...low); await u.wait(120); await page.touchscreen.tap(...low); await u.wait(400);
  check(!asked && await page.locator('.gt.on').count() === 1 && await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('.gal-f .btn'), low), 'two quick taps choose one, and do not press what has come up under the finger', `${asked} questions to the phone, ${await page.locator('.gt.on').count()} chosen`); page.off('filechooser', counts);
  await page.locator('.gal-c button').first().click(); await u.wait(500);

  // choosing, in the order of the taps
  await page.evaluate(() => { document.querySelector('.gal-s').scrollTop = 0; }); await u.wait(400);
  for (const i of [3, 1, 0, 1, 2]) { await tile(i).click(); await u.wait(60); }
  const order = await page.evaluate(() => [...document.querySelectorAll('.gt.on')].map((e) => `${e.querySelector('.gt-n').textContent}:${e.querySelector('button').ariaLabel.split(',')[0]}`));
  check(order.join() === '2:Video,3:Photo,1:Video' && await page.locator('.gal-c button').count() === 3, 'what is tapped gets its number, and tapped again it is out and the others move up', order.join()); await u.shot('chosen');
  check(await text('.gal-f > div:last-child') === '3 chosen · 00:23 Add (3)', 'below stands how many and how long', await text('.gal-f > div:last-child'));
  const want3 = await gives(['phone.mov', 'count.mp4', 'photo.jpg'], add); await page.waitForSelector('.ed .it.m'); await u.wait(500);
  check(want3 === 'image/*,video/*,.here-v49997,.here-v50000,.here-i49998 (several)', 'the phone is asked for exactly these, in that order', want3);
  const names = await u.S(async (S) => { const { assetOf } = await import('/src/engine/media/assets.ts'); return S.project.value.main.map((i) => assetOf(i.asset).name).join(); });
  check(names === 'phone,count,photo' && !(await page.locator('.gal').count()), 'and they follow each other on the timeline', names);

  // some from here and more from elsewhere: what is chosen already comes with them, and stays when nothing comes
  await page.locator('.plus').first().click(); await page.locator('.sheet .from .btn').first().click(); await page.waitForSelector('.gt img');
  for (const i of [1, 0]) { await tile(i).click(); await u.wait(60); }
  await page.click('.gal-t'); await u.wait(500); await u.shot('elsewhere');
  check(/Not here\? Look elsewhere\. The 2 you have chosen are added as well: Phone's gallery Files$/.test(await text('.gal-l')) && await text('.gal-f > div:last-child') === '2 chosen · 00:10 Add (2)', 'in the list of folders stands that what is chosen comes with those from elsewhere', await text('.gal-l'));
  const gallery = await gives([], () => u.press("Phone's gallery")), files = await gives([], () => u.press('Files', page.locator('.gal'))); await u.wait(150);
  check(gallery === 'image/*,video/*,.gallery,.here-i49999,.here-v50000 (several)' && files === 'image/*,video/*,.files,.here-i49999,.here-v50000 (several)', 'the phone hears which ones, and where to look', `${gallery} | ${files}`);
  check(await page.locator('.gal-f').innerText().then((x) => /2 chosen/.test(x)) && !(await page.locator('.busy, .toast').count()), 'who comes back without any still has the two');
  // beneath it nothing can be reached: not with keys, and not by what reads the screen
  const before = await u.S((S) => S.project.value.main.length); await u.S((S) => { S.sel.value = S.project.value.main[0].id; }); for (const k of ['Space', 'Delete', 'Backspace', 'ArrowRight']) await page.keyboard.press(k); await u.wait(200);
  check(await u.S((S) => S.project.value.main.length) === before && !await u.S((S) => S.thePlayer().playing.value) && await page.evaluate(() => !!document.querySelector('.under').inert && !!document.activeElement.closest('.gal')), 'keys do nothing to the video beneath the gallery');
  await gives(['photo.jpg', 'count.mp4', 'phone.mov'], () => u.press('Files', page.locator('.gal'))); await u.until((S, n) => S.project.value.main.length === n + 3 && !S.busy.value, before);
  check(!(await page.locator('.gal').count()), 'and with those from elsewhere all of them come into the video');
  await u.none();

  // kinds and folders, and what was open the last time
  await page.locator('.plus').first().click(); await page.locator('.sheet .from .btn').first().click(); await page.waitForSelector('.gt img');
  const tab = async (name) => { await page.locator('.gal .seg button', { hasText: name }).click(); await u.wait(300); };
  await tab('Videos');
  check((await page.locator('.gt-b').evaluateAll((l) => l.map((e) => e.ariaLabel.split(',')[0]))).every((x) => x === 'Video'), 'videos alone');
  await page.click('.gal-t'); await u.wait(250); await u.shot('folders');
  const rows = await page.locator('.gal-r').evaluateAll((l) => l.map((e) => `${e.querySelector('b').textContent} ${e.querySelector('small').textContent}`));
  check(rows.join('|') === 'All 6667|Camera 5000|WhatsApp Video 1667', 'the folders of the phone that hold videos, with how many', rows.join('|'));
  await page.locator('.gal-r', { hasText: 'WhatsApp' }).click(); await u.wait(300);
  check((await calls()).includes('list video f1 0') && await text('.gal-t') === 'WhatsApp Video', 'one of them, still with videos alone', `${(await calls()).slice(-2)}, ${await text('.gal-t')}`);
  await page.locator('.gal header .ib').click(); await page.locator('.sheet .from .btn').first().click(); await page.waitForSelector('.gt img');
  check(await text('.gal-t') === 'WhatsApp Video' && await page.locator('.gal .seg .on').innerText() === 'Videos', 'the next time it opens where one was');
  await page.click('.gal-t'); await page.locator('.gal-r').first().click(); await tab('All'); await page.click('.gal-t'); await u.wait(250);
  const every = await page.locator('.gal-r').evaluateAll((l) => l.map((e) => `${e.querySelector('b').textContent} ${e.querySelector('small').textContent}`));
  check(every.join('|') === 'All 20000|Camera 15000|WhatsApp Video 1667|ഓണം 1667|Download 1666', 'and all of them for photos and videos', every.join('|'));
  // a folder without any video, and then only videos are wanted
  await page.locator('.gal-r', { hasText: 'Download' }).click(); await page.waitForSelector('.gt img'); await shut(); await u.none(); await u.tool('Sound'); await u.tab('My files'); await u.press('From video'); await page.waitForSelector('.gt img');
  check(await text('.gal-t') === 'Gallery' && !(await page.locator('.gal .seg').count()), 'where the folder of the last time holds nothing of what is wanted, all are shown', await text('.gal-t'));
  await shut(); await u.none(); await page.locator('.plus').first().click(); await page.locator('.sheet .from .btn').first().click(); await page.waitForSelector('.gt img'); check(await text('.gal-t') === 'Download', 'and the next time it is that folder again', await text('.gal-t'));
  await page.click('.gal-t'); await page.locator('.gal-r').first().click(); await page.waitForSelector('.gt img'); await u.wait(500);

  // one of them, large
  await u.hold(tile(1)); await page.waitForSelector('.gal-p img'); await u.wait(200); await u.shot('large');
  check((await calls()).some((x) => x === 'large i49999 1600'), 'held, a photo opens large');
  await u.press('Choose', page.locator('.gal-p')); check(await page.locator('.gt.on').count() === 1 && !(await page.locator('.gal-p').count()), 'and can be chosen there');
  await page.locator('.gt-l').first().click(); await page.waitForSelector('.gal-p video'); await page.waitForFunction(() => document.querySelector('.gal-p video').currentTime > 0.2, null, { timeout: 15000 });
  check(/\/_capacitor_content_\/media\/external\/video\/media\/50000$/.test(await page.locator('.gal-p video').getAttribute('src')), 'a video plays from where it lies on the phone'); await u.shot('playing');
  // the back button closes one thing at a time
  const open = () => page.evaluate(() => ['.gal-p', '.gal-l', '.gal', '.sheet', '.ed'].filter((x) => document.querySelector(x)).join(' ')), seen = [await open()];
  await page.goBack(); await u.wait(200); seen.push(await open()); await page.click('.gal-t'); await page.goBack(); await u.wait(200); seen.push(await open()); await page.goBack(); await u.wait(200); seen.push(await open());
  check(seen.join(' | ') === '.gal-p .gal .sheet .ed | .gal .sheet .ed | .gal .sheet .ed | .sheet .ed', "the phone's back button closes one thing at a time", seen.join(' | '));

  // a single one, and no more than can be used
  await u.none(); await u.clip(0); await u.tool('Replace'); await page.locator('.sheet .from .btn').first().click(); await page.waitForSelector('.gt img');
  check(!(await page.locator('.gt-n').count()), 'where one is wanted there are no numbers');
  const single = await gives(['count.mp4'], () => tile(4).click()); await u.until((S) => !S.busy.value && !document.querySelector('.gal')); check(single === 'image/*,video/*,.here-i49996', 'and one tap takes it', single);
  await u.none(); await u.back(); await u.press('Collage'); await page.waitForSelector('.gt img'); for (let i = 0; i < 11; i++) { await tile(i).click(); await u.wait(30); } await u.shot('limit');
  check(/^9 \/ 9 chosen/.test(await text('.gal-f > div:last-child')) && await page.locator('.toast').innerText() === 'No more than 9 fit here', 'a collage takes nine, and says so', await text('.gal-f > div:last-child'));
  await shut(); check(await page.locator('.hero').isVisible(), 'closed, nothing is taken');
  const hint = async () => { await u.wait(700); const x = await page.locator('.toast').count() ? await page.locator('.toast').innerText() : ''; for (let i = 0; i < 80 && await page.locator('.toast').count(); i++) { await u.S((S) => S.hush()); await u.wait(150); } return x; };
  await u.press('Collage'); await page.click('.gal-t'); await gives(['photo.jpg'], () => u.press("Phone's gallery")); await page.waitForSelector('.ed'); const first = await hint(); await u.back();
  await u.S((S) => S.setPref({ from: 'gallery' })); await gives(['photo.jpg'], () => u.press('Collage')); await page.waitForSelector('.ed'); const second = await hint(); await u.back(); await u.S((S) => S.setPref({ from: 'app' }));
  check(/^This needs two or more files.*Android's picker/.test(first) && /^This needs two or more files.*In the app/.test(second), "one file for a collage: the app names the place where several can be taken, and not the one that is chosen already", `${first} | ${second}`);
  // files that do not come
  await page.click('.hero'); await page.waitForSelector('.gt img'); await tile(0).click(); await gives([], add); await page.waitForSelector('.toast:has-text("could not be opened")');
  check(await page.locator('.gt.on').count() === 1, 'when the phone hands nothing over it says so, and what was chosen is still chosen');
  // photos of a kind that web views cannot show are made anew by the phone, which takes a while (Shown.java): the page says that it is at work, and nobody has to wait for it
  await hint();
  const strange = async (o) => {
    await page.evaluate((o) => Object.assign(T, { given: [{ url: 'content://media/external/images/media/7', name: 'leaf.heic', type: 'image/heic' }] }, o), o); if (!(await page.locator('.gal').count())) { await page.click('.hero'); await page.waitForSelector('.gt img'); await u.wait(500); await tile(0).click(); }
    const [f] = await Promise.all([page.waitForEvent('filechooser'), add()]); await f.setFiles(fileURLToPath(new URL('../phones/photo.heic', import.meta.url)));
  }, kept7 = () => page.evaluate(async () => (await import('/src/engine/media/assets.ts')).assets.value.size), had = await kept7();
  await strange({ slow: 2500 }); await page.waitForSelector('.busy'); await u.shot('making');
  check(await page.evaluate(() => { const r = document.querySelector('.busy').getBoundingClientRect(); return !!document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('.busy'); }), 'while the phone makes a photo anew, the page says that it is at work');
  await u.press('Cancel', page.locator('.busy')); await u.wait(3000);
  check(await page.locator('.hero').isVisible() && !(await page.locator('.busy, .toast, .ed').count()) && await kept7() === had, 'nobody has to wait for it, and what comes too late is not kept', `${await kept7() - had} more files`);
  await strange({ slow: 2500 }); await page.waitForSelector('.busy'); await page.goBack(); await u.wait(200); check(await page.locator('.hero').isVisible() && !(await page.locator('.busy').count()), "the phone's back button stops it as well"); await u.wait(2600);
  await strange({ slow: 0, full: true }); await page.waitForSelector('.toast'); const full = await hint(); check(/^There is not enough free space on this phone/.test(full), 'a phone without any room for it says so', full);
  await strange({ slow: 0, full: false }); await page.waitForSelector('.ed .it.m');
  const made = await u.S(async (S) => { const { assetOf } = await import('/src/engine/media/assets.ts'), a = assetOf(S.project.value.main[0].asset); return `${a.name} ${a.kind} ${a.mime} ${a.w > 0}`; });
  check(made === 'photo image image/jpeg true' && (await calls()).includes('shown content://media/external/images/media/7'), 'and when it comes, it goes into the video under its own name', made); await u.back();
  // the app that has the files may take its time as well, as with a film that lies on the internet
  const later = async (late) => { await page.evaluate((late) => { T.late = late; }, late); await gives(['count.mp4'], add); await page.waitForSelector('.busy', { timeout: 5000 }); };
  await page.click('.hero'); await page.waitForSelector('.gt img'); await u.wait(500); await tile(0).click(); await later(4000); await u.shot('late');
  check(/^Opening files/.test(await text('.busy')), 'when whoever has the files keeps the page waiting, it says that it is at work', await text('.busy'));
  await u.press('Cancel', page.locator('.busy')); await u.wait(4000); check(await page.locator('.gt.on').count() === 1 && !(await page.locator('.busy, .toast, .ed').count()), 'nobody has to wait for that either, and what was chosen is still chosen');
  await later(2500); await page.waitForSelector('.ed .it.m'); check(!(await page.locator('.busy').count()), 'and when they come, they open'); await page.evaluate(() => { T.late = 0; }); await u.back();

  // another app hands over a video while somebody is choosing: that was for what is closed now
  await page.click('.hero'); await page.waitForSelector('.gt img'); await u.wait(500); await tile(0).click();
  await page.evaluate(async () => { const b = await (await fetch('/_capacitor_content_/made/x.jpg')).blob(), { receive } = await import('/src/ui/receive.ts'); await receive(async () => [new File([b], 'shared.jpg', { type: 'image/jpeg' })]); });
  await page.waitForSelector('.ed .it.m'); check(!(await page.locator('.gal').count()), 'what another app hands over meanwhile opens, and the gallery is closed'); await u.back();

  // only what the owner has picked for the app, a picture that cannot be made, a list that cannot be read
  await set({ right: { access: 'some' }, answers: [{ access: 'all' }] }); await page.click('.hero'); await page.waitForSelector('.gt img'); await u.wait(200); await u.shot('some');
  check(await page.locator('.gt').count() === 4 && /^You see only what you have picked for Kathrika\. Change$/.test(await text('.gal-a')), 'who shows the app only some sees that, and how to change it', await text('.gal-a'));
  await tab('Photos'); await tab('Videos'); await u.wait(200); const none1 = await page.locator('.gal .gt').count(); await tab('All');
  check(none1 === 2, 'of those only the videos', none1);
  await u.press('Change'); await u.until(() => document.querySelectorAll('.gt').length > 20); check(!(await page.locator('.gal-a').count()), 'and it can be all of them after that');
  await page.locator('.gal header .ib').click(); await set({ right: { access: 'all' }, n: 7 }); await page.evaluate(() => { T.fails.add('i49999'); }); await page.click('.hero'); await page.waitForSelector('.gt img'); await u.wait(300);
  check(await page.locator('.gt').nth(1).locator('.gt-b > svg').count() === 1 && await page.locator('.gt').count() === 7, 'one without a picture shows what it is, and can be chosen like the others'); await page.locator('.gal header .ib').click();
  await set({ right: { access: 'all' }, n: 0 }); await page.click('.hero'); await page.waitForSelector('.gal-m p'); check(/^Nothing is here Phone's gallery Files$/.test(await text('.gal-m')), 'an empty phone', await text('.gal-m')); await page.locator('.gal header .ib').click();
  await page.evaluate(() => { T.broken = true; }); await page.click('.hero'); await page.waitForSelector('.gal-m p'); check(/could not be read\. Phone's gallery Files$/.test(await text('.gal-m')), 'a list that cannot be read, and the other ways', await text('.gal-m')); await page.locator('.gal header .ib').click();

  // the settings, the privacy policy, the report
  await u.press('Settings'); await page.waitForSelector('.page.set'); const from = page.locator('.seg', { hasText: "Android's picker" }); await from.scrollIntoViewIfNeeded(); await u.shot('setting');
  check((await from.locator('button').allInnerTexts()).join() === "In the app,Gallery,Android's picker" && await from.locator('.on').innerText() === 'In the app', 'the settings offer all three ways');
  await page.locator('details.pol summary').click(); check(/If you allow it, the app shows the photos and videos of this phone in its own gallery.*neither copies nor sends the others/.test(await text('details.pol')), 'the privacy policy says what the app may see');
  await from.locator('button').nth(1).click(); await page.goBack(); await page.waitForSelector('.hero');
  check(await gives(['photo.jpg'], () => page.click('.hero')) === 'image/*,video/* (several)', "who likes the phone's gallery better gets it"); await page.waitForSelector('.ed .it.m'); await u.back();
  // an earlier version kept another word for that choice
  await page.evaluate(() => localStorage.setItem('kathrika.prefs', JSON.stringify({ pick: 'android', photo: 5 }))); await u.home();
  check(await gives(['photo.jpg'], () => page.click('.hero')) === 'image/*,video/*,.picker (several)' && await u.S((S) => S.prefs.value.photo) === 5, "who had chosen Android's picker before the update still gets it"); await page.waitForSelector('.ed .it.m'); await u.back();
  await page.evaluate(() => localStorage.setItem('kathrika.prefs', JSON.stringify({ pick: 'gallery' }))); await u.home(); await page.click('.hero'); await page.waitForSelector('.gal'); check(true, "and what everybody had is the app's own gallery now"); await page.locator('.gal header .ib').click();

  // a build that does not ask for any of this (kathrika.gallery=false)
  await set({ right: { access: 'none' } }); await u.wait(300);
  check(await gives(['photo.jpg'], () => page.click('.hero')) === 'image/*,video/* (several)', "without the right to look, the phone's gallery opens at once"); await page.waitForSelector('.ed .it.m'); await u.back();
  await u.press('Settings'); await page.waitForSelector('.page.set'); await page.locator('details.pol summary').click();
  check((await from.locator('button').allInnerTexts()).join() === "Gallery,Android's picker" && await from.locator('.on').innerText() === 'Gallery' && /The app sees only the photos and videos that you choose/.test(await text('details.pol')), 'and neither the settings nor the privacy policy speak of it');
  u.errors = u.errors.filter((e) => !/the list is broken/.test(e));
  return u;
};

const want = process.argv.slice(2), names = Object.keys(FLOWS).filter((n) => !want.length || want.includes(n));
if (names.length < want.length) throw new Error(`There are: ${Object.keys(FLOWS).join(', ')}`);
const queue = [...names], worker = async () => {
  for (let n = queue.shift(); n; n = queue.shift()) {
    const t0 = Date.now();
    try { const u = await FLOWS[n](), kept = await strict(u); if (kept) note(!kept.odd.length, `${n}: what it kept passes the check for files from other people`, kept.odd.join('\n') || `${kept.n} projects and templates`); note(!u.errors.length, `${n}: no errors on the way (${((Date.now() - t0) / 1000).toFixed(0)}s)`, [...new Set(u.errors)].slice(0, 4).join('\n')); await u.ctx.close(); } catch (e) { note(false, `${n}: ${e.message.split('\n').slice(0, 5).join(' ')}`, (e.stack ?? '').split('\n').filter((l) => l.includes('phone.mjs')).slice(0, 3).join(' ')); if (SHOTS) for (const x of browser.contexts()) for (const p of x.pages()) await p.screenshot({ path: join(SHOTS, `failed-${n}.png`) }).catch(() => {}); }
  }
};
await Promise.all([worker(), worker(), worker()]);
await browser.close(); await s.close();
finish();
