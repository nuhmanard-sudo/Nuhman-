#!/usr/bin/env node
/**
 * Uses the finished iPhone app on a simulated iPhone: real touches, the phone's own picker, keyboard, questions, share list and Photos.
 * Run on a Mac: node tests/phones/iphone.mjs <App.app> <clip.mp4> <folder for pictures and films>
 * The clip is made by tests/phones/clip.mjs on a machine that has ffmpeg. CLIP_TALKS=1 says that a voice talks in it: the captions from speech must then hold words of it.
 * ADS=small says that the build is meant to have small ads (every test app has Google's test ads), ADS=none that it is meant to have none.
 * Needs Xcode and a running Appium with its driver for iPhones, which carries the touches over (see .github/workflows/kathrika-iphone.yml).
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { cpus, homedir, loadavg } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ALL_FORMATS, FilePathSource, Input } from 'mediabunny';
import { check, failures, FIND, sleep, use } from './flow.mjs';
import { HEARD } from './clip.mjs';

const [app, clip, out] = process.argv.slice(2), APP = 'app.kathrika.editor', SERVER = process.env.APPIUM ?? 'http://127.0.0.1:4723', began = Date.now();
if (!app || !clip || !out) { console.error('node tests/phones/iphone.mjs <App.app> <clip.mp4> <folder>'); process.exit(2); }
mkdirSync(out, { recursive: true });
const simctl = (...a) => execFileSync('xcrun', ['simctl', ...a], { encoding: 'utf8', maxBuffer: 1 << 28, timeout: 900000 }).trim();
const log = (...a) => console.log(`     [${Math.round((Date.now() - began) / 1000)} s]`, ...a);

/* ---- a phone with rounded corners and an island, like most people have */
const version = ([name]) => { const [, a, b] = /iOS-(\d+)-(\d+)/.exec(name) ?? [0, 0, 0]; return a * 100 + +b; };
const all = Object.entries(JSON.parse(simctl('list', 'devices', 'available', '--json')).devices).sort((a, b) => version(a) - version(b)).flatMap(([, l]) => l); // the newest iOS last
const phone = all.filter((d) => /^iPhone \d+$/.test(d.name)).pop() ?? all.filter((d) => /^iPhone/.test(d.name)).pop();
if (phone.state !== 'Booted') simctl('bootstatus', phone.udid, '-b');
log(phone.name, 'is on');
// right after its first start it is so busy that nothing else on this Mac gets on
for (const t0 = Date.now(); loadavg()[0] > cpus().length * 1.5 && Date.now() - t0 < 420000;) await sleep(5000);
log(`work waiting on this Mac: ${loadavg()[0].toFixed(1)} on ${cpus().length} cores`);
simctl('addmedia', phone.udid, clip);
const photos = join(homedir(), 'Library/Developer/CoreSimulator/Devices', phone.udid, 'data/Media/DCIM');
const films = () => (existsSync(photos) ? readdirSync(photos, { recursive: true }).filter((f) => /\.(mp4|mov)$/i.test(f)).map((f) => join(photos, f)) : []);

/* ---- the messages to Appium */
let session = '', view = '', shots = 0, lost = false, answers = false, opened = true, anew = 0;
/** What went wrong in the page. Kept here and not in the page: the app is closed and opened on the way, and a page that is loaded anew knows nothing of the one before. */
const errors = [];
/** `fetch` gives up when there is no answer within five minutes. A slow Mac needs longer to get the helper on the phone ready. */
const post = (method, url, body) => new Promise((ok, no) => {
  const q = request(url, { method, agent: false, timeout: 1500000, headers: { 'content-type': 'application/json', ...(body && { 'content-length': Buffer.byteLength(body) }) } }, (r) => { let s = ''; r.setEncoding('utf8').on('data', (d) => { s += d; }).on('end', () => ok([r.statusCode, s])).on('error', no); });
  q.on('timeout', () => q.destroy(new Error('Appium gave no answer for 25 minutes'))).on('error', no).end(body);
});
async function ask(method, path, body) {
  // once Appium has ended its session, or is gone itself, nothing more can be asked of the phone
  const [code, said] = await post(method, SERVER + (session ? `/session/${session}` : '') + path, body && JSON.stringify(body)).catch((e) => { lost ||= e.code === 'ECONNREFUSED'; throw e; }), { value } = JSON.parse(said);
  if (code >= 400) { lost ||= value?.error === 'invalid session id'; throw new Error(`${value?.error ?? code}: ${String(value?.message ?? '').slice(0, 300)}`); }
  return value;
}
const mobile = (what, o = {}) => ask('POST', '/execute/sync', { script: `mobile: ${what}`, args: [o] });
const context = (name) => ask('POST', '/context', { name });
/** Finds the page inside the app, also after the app was closed. Right after its start it has no address yet. */
async function attach() {
  view = '';
  for (const t0 = Date.now(); !view; await sleep(2000)) {
    const l = await mobile('getContexts', { waitForWebviewMs: 60000 });
    view = l.find((c) => /^capacitor:/.test(c.url ?? ''))?.id ?? '';
    if (view || Date.now() - t0 < 240000) continue;
    log('pages that can be reached:', JSON.stringify(l).slice(0, 600));
    throw new Error('the page inside the app cannot be reached');
  }
  await context(view);
}
/**
 * In the page: writes down from now on what goes wrong there, as the Android test hears it from the web view: errors that nobody caught, and those that the app reports itself.
 * An iPhone leaves the message out of an error's stack, so both are kept. True in a page that did not do so yet.
 */
const HEED = () => {
  if (window.wrong) return false;
  const l = (window.wrong = []), told = console.error.bind(console), words = (x) => String(x?.stack ? (String(x.stack).includes(x.message) ? x.stack : `${x}\n${x.stack}`) : x).slice(0, 600);
  addEventListener('error', (e) => l.push(words(e.error ?? e.message)));
  addEventListener('unhandledrejection', (e) => l.push(words(e.reason)));
  console.error = (...a) => { l.push(a.map(words).join(' ')); told(...a); };
  return true;
};
async function run(f, ...a) {
  answers = false;
  if (!view) await attach(); // it could not be reached a moment ago
  // every call sees to it that the page keeps what goes wrong, and brings along what came since the last one: so no way of getting a new page is missed
  const s = await ask('POST', '/execute/async', { args: [JSON.stringify(a)], script: `const done = arguments[arguments.length - 1], a = JSON.parse(arguments[0]), fresh = (${HEED})(), end = (o) => done(JSON.stringify({ ...o, fresh, wrong: window.wrong.splice(0) })); Promise.resolve().then(() => (${f})(...a)).then((v) => end({ v }), (e) => end({ e: e && e.stack ? (String(e.stack).includes(e.message) ? e.stack : e + '\\n' + e.stack) : String(e) }));` });
  const r = JSON.parse(s);
  answers = true; errors.push(...r.wrong);
  // A page that did not keep its list yet is a new one. Unless the test has just opened the app, the phone has loaded the page anew by itself, which it does when the page's own process has ended
  if (r.fresh && !opened) anew++;
  opened = false;
  if (r.e) throw new Error(r.e);
  return r.v;
}
/**
 * Reads something of the page. On a busy Mac the phone's own question comes long after the tap that led to it, and nobody waits for it any more. The page cannot be asked before
 * that has an answer: it gets it here, and nothing was read this time.
 */
const read = (f, ...a) => run(f, ...a).catch(async (e) => { if (!/alert open/.test(e.message)) throw e; log('the phone asks late'); await u.allow(); return null; });
async function until(f, a, ms = 20000) {
  for (const t0 = Date.now(); Date.now() - t0 < ms * 3; await sleep(300)) { const v = await read(f, ...(a === undefined ? [] : [a])); if (v) return v; } // simulated phones are slow
  throw new Error(`waited in vain for ${a ?? f}`);
}
/** Does something with the phone itself instead of the page. */
async function outside(f) { await context('NATIVE_APP'); try { return await f(); } finally { await context(view).catch(() => {}); } }
/** Buttons, pictures and words of the phone itself. One look takes a slow Mac half a minute, so the words and the places of all of them come with the same answer (see the settings below). */
const native = (where, most = 60) => outside(async () => (await ask('POST', '/elements', { using: '-ios predicate string', value: where })).slice(0, most).map((e) => {
  const at = `/element/${e['element-6066-11e4-a52e-4f735466cecf'] ?? e.ELEMENT}`, r = e.rect;
  return { at: r && [r.x, r.y, r.width, r.height].map(Math.round), says: e.label ?? '', kind: String(e.type ?? '').replace('XCUIElementType', ''), tap: () => (r?.width ? mobile('tap', { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) }) : outside(() => ask('POST', `${at}/click`, {}))), type: (text) => outside(() => ask('POST', `${at}/value`, { text })) };
}));
/** The buttons of a question from the phone, if there is one. */
const question = () => mobile('alert', { action: 'getButtons' }).catch(() => []);

const u = {
  run, until,
  /** A picture of the screen. On a busy Mac it does not always come. That is no fault of the step, and waiting long for it leaves Appium without a word until it gives up. */
  async shot(name) {
    try { execFileSync('xcrun', ['simctl', 'io', phone.udid, 'screenshot', join(out, `${String(++shots).padStart(2, '0')}-${name}.png`)], { timeout: 60000, killSignal: 'SIGKILL' }); } catch (e) { log(`no picture of the screen this time (${name}):`, String(e.message).split('\n')[0].slice(0, 200)); }
  },
  async tap(sel, text) { const [x, y] = await u.spot(sel, text); await mobile('tap', { x, y }); await sleep(700); },
  /** A finger that stays for as long as people hold something. */
  async hold(sel, text) { const [x, y] = await u.spot(sel, text); await mobile('touchAndHold', { x, y, duration: 0.9 }); await sleep(700); },
  /**
   * A flick from one place to another, and a tap while what was flicked still glides: all in one message, because it would stand before a second one gets there. The page takes tenths of a
   * second here to answer a finger, and a flick that is over by then moves nothing. So this one takes its time. What it moves glides on for more than a second.
   */
  async flick([x0, y0], [x1, y1], [x, y]) {
    const to = (a, b, duration = 0) => ({ type: 'pointerMove', duration, x: Math.round(a), y: Math.round(b) }), down = { type: 'pointerDown', button: 0 }, up = { type: 'pointerUp', button: 0 }, wait = (duration) => ({ type: 'pause', duration });
    const actions = [to(x0, y0), down, ...Array.from({ length: 12 }, (_, k) => to(x0 + ((x1 - x0) * (k + 1)) / 12, y0 + ((y1 - y0) * (k + 1)) / 12, 16)), up, wait(350), to(x, y), down, wait(90), up];
    await outside(() => ask('POST', '/actions', { actions: [{ type: 'pointer', id: 'finger', parameters: { pointerType: 'touch' }, actions }] })); await sleep(700);
  },
  /** Where that is on the screen, once it can be touched. */
  async spot(sel, text) {
    let at = null;
    for (let i = 0; i < 40 && !at; i++) { at = await read(FIND, sel, text ?? ''); if (!at) await sleep(250); }
    if (!at) throw new Error(`nothing to tap: ${sel} ${text ?? ''}`);
    await sleep(250); // it may have scrolled into view
    return (await read(FIND, sel, text ?? '') ?? at).slice(0, 2).map(Math.round);
  },
  async type(words) {
    const [field] = await native("type IN {'XCUIElementTypeTextView', 'XCUIElementTypeTextField'} AND visible == 1");
    if (!field) throw new Error('no field to type in');
    await field.type(words); await sleep(800);
  },
  /** The menu of a file field, then Photos: the clip, and the button that says yes. True when the editor opens. */
  async pick(sel) {
    // A phone that was only just switched on can take minutes to open its picker. So each look takes in all that can be there by then, and the furthest is tapped.
    const YES = ['Add', 'Done', 'Choose', 'Select'], ITEM = "(type IN {'XCUIElementTypeImage', 'XCUIElementTypeCell'} AND (label CONTAINS[c] 'video' OR name == 'PXGGridLayout-Info'))";
    // the page below has buttons with such names as well ("Select" above the projects)
    const page = await run((l) => [...document.querySelectorAll('button')].filter((b) => l.includes(b.getAttribute('aria-label') ?? b.textContent.trim())).map((b) => { const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }), [...YES, 'Cancel']);
    const its = ({ kind, at }) => kind !== 'Button' || !at || !page.some(([x, y]) => x > at[0] && x < at[0] + at[2] && y > at[1] && y < at[1] + at[3]);
    await u.tap(sel); await sleep(2500); await u.shot('menu');
    const there = () => run(() => !!document.querySelector('.ed')), t0 = Date.now(), done = [];
    let all = '', clip = false, idle = 0, open = 0, news = Date.now();
    for (; Date.now() - t0 < 1200000 && Date.now() - news < 480000 && !await there(); await sleep(2000)) { // where nothing has happened for eight minutes, nothing will
      const l = (await native(`visible == 1 AND ((type == 'XCUIElementTypeButton' AND ((enabled == 1 AND label IN {'Photo Library', ${YES.map((n) => `'${n}'`).join(', ')}}) OR label IN {'Cancel', 'Photos', 'Collections', 'Albums'})) OR ${ITEM})`)).filter(its), items = l.filter((x) => x.kind !== 'Button');
      const now = l.map((x) => `${x.kind} ${x.says}`).join(' | ');
      if (now !== all) { news = Date.now(); log('the phone shows:', (all = now).slice(0, 600) || 'nothing of its own'); }
      const cancel = l.findIndex((x) => x.says === 'Cancel'), yes = clip && l.find((x, i) => x.kind === 'Button' && YES.includes(x.says) && i > cancel), film = !clip && (items.find((x) => /video/i.test(x.says)) ?? items[0]), menu = !items.length && cancel < 0 && l.find((x) => x.says === 'Photo Library');
      const next = yes || film || menu;
      if (!next) {
        if (clip && ++idle > 2) { clip = false; idle = 0; } // the tap on the clip had no effect
        // Every iOS has other names for what can be chosen. It is always a row of squares, so without a name some of these places are tapped. The frame with "Cancel" is there long
        // before the photos are: the two tabs above them come with them
        else if (!clip && cancel >= 0 && ++open > (l.some((x) => /^(Photos|Collections|Albums)$/.test(x.says)) ? 1 : 6)) {
          const in_ = await native("type IN {'XCUIElementTypeButton', 'XCUIElementTypeImage', 'XCUIElementTypeCell', 'XCUIElementTypeStaticText', 'XCUIElementTypeOther'}", 400), k = in_.findIndex((x) => x.says === 'Cancel'), own = in_.slice(k + 1).filter((x) => x.at);
          const tiles = own.filter(({ kind, at: [, y, w, h] }) => kind !== 'StaticText' && w > 80 && w < 215 && Math.abs(w - h) < 50 && y > 90);
          log(`what the picker shows, ${tiles.length} squares:`, own.map((x) => `${x.kind} ${x.says.slice(0, 40)} ${x.at}`).join(' | ').slice(0, 2500));
          const [w, h] = await run(() => [innerWidth, innerHeight]), at = tiles.length ? tiles.slice(-2).map((x) => [x.at[0] + x.at[2] / 2, x.at[1] + x.at[3] / 2]) : [[w / 6, h * 0.4], [w / 2, h * 0.55]];
          for (const [x, y] of at) { log('taps at', Math.round(x), Math.round(y)); await mobile('tap', { x: Math.round(x), y: Math.round(y) }); done.push('a square'); await sleep(1500); }
          clip = true; await u.shot('picked');
        }
        continue;
      }
      log('taps', next.says || next.kind); await next.tap(); done.push(next.says);
      if (film) { clip = true; await sleep(1500); await u.shot('picked'); } else if (menu) { await sleep(4000); await u.shot('picker'); }
    }
    if (await there()) return true;
    await u.shot('picker-stuck');
    log(`tapped: ${done.join(', ') || 'nothing'}. On the screen:`, (await native("type IN {'XCUIElementTypeButton', 'XCUIElementTypeImage', 'XCUIElementTypeCell', 'XCUIElementTypeStaticText'} AND visible == 1")).map((x) => `${x.kind} ${x.says}`).filter((x) => !x.endsWith(' ')).reverse().join(' | ').slice(0, 1500));
    for (const no of (await native("type == 'XCUIElementTypeButton' AND label IN {'Cancel', 'Close'} AND visible == 1")).slice(0, 1)) await no.tap();
    await sleep(2000);
    return false;
  },
  /**
   * Ends the process that draws for the page, as an iPhone does when it needs the memory. The programs on a simulated phone are ordinary ones on this Mac.
   * True when there was one.
   */
  crash() { try { execFileSync('pkill', ['-9', '-f', 'com.apple.WebKit.GPU']); return true; } catch { return false; } },
  /** The colours on the screen in these parts of the page, 12 by 12 in each. Null when no picture of the screen comes, as at times on a busy Mac. */
  colours(parts, width) {
    const png = join(out, 'seen.png'), bmp = join(out, 'seen.bmp');
    try { execFileSync('xcrun', ['simctl', 'io', phone.udid, 'screenshot', png], { timeout: 90000, killSignal: 'SIGKILL', stdio: 'pipe' }); execFileSync('sips', ['-s', 'format', 'bmp', png, '--out', bmp], { timeout: 60000, stdio: 'pipe' }); } catch (e) { log('no picture of the screen to compare:', String(e.message).split('\n')[0].slice(0, 200)); return null; }
    const b = readFileSync(bmp), at = b.readUInt32LE(10), w = b.readInt32LE(18), h = b.readInt32LE(22), n = b.readUInt16LE(28) / 8, row = Math.ceil((w * n) / 4) * 4, k = w / width;
    /** Blue, green, red. The lowest row stands first in such a file, unless its height is negative. */
    const dot = (x, y) => { const i = at + (h > 0 ? h - 1 - y : y) * row + x * n; return [b[i + 2], b[i + 1], b[i]]; };
    return parts.map(([x, y, pw, ph]) => Array.from({ length: 144 }, (_, i) => {
      const s = [0, 0, 0], [x0, y0, x1, y1] = [x + (pw * (i % 12)) / 12, y + (ph * Math.floor(i / 12)) / 12, x + (pw * ((i % 12) + 1)) / 12, y + (ph * (Math.floor(i / 12) + 1)) / 12].map((v) => v * k);
      for (let q = 0; q < 16; q++) { const c = dot(Math.min(w - 1, Math.floor(x0 + ((x1 - x0) * ((q % 4) + 0.5)) / 4)), Math.min(Math.abs(h) - 1, Math.floor(y0 + ((y1 - y0) * (Math.floor(q / 4) + 0.5)) / 4))); for (let j = 0; j < 3; j++) s[j] += c[j] / 16; }
      return s.map(Math.round);
    }));
  },
  /** Its picker has to wait until the end: the first time it can take minutes to open. Until then the clip comes in as from another app. */
  late: true,
  /** Some seconds in another app. */
  away: (seconds) => mobile('backgroundApp', { seconds }),
  /** Says yes if the phone asks for something. */
  async allow() {
    for (let i = 0; i < 6; i++) { const l = await question(), yes = l.find((x) => /^(allow|ok|allow full access|allow while using app)$/i.test(x)); if (yes) { log('the phone asks:', l.join(' | ')); await u.shot('question'); await mobile('alert', { action: 'accept', buttonLabel: yes }); return; } await sleep(1500); }
  },
  async gallery() {
    const now = films(), file = now.filter((f) => !had.has(f)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
    if (!file) return '';
    for (const f of now) had.add(f); // no film is handed out twice, and none that was there before stands in for the next one
    copyFileSync(file, join(out, 'Kathrika.mp4'));
    const input = new Input({ source: new FilePathSource(file), formats: ALL_FORMATS }), v = await input.getPrimaryVideoTrack(), a = await input.getPrimaryAudioTrack();
    return `${v?.codec} ${v?.displayWidth}x${v?.displayHeight}, sound ${a?.codec}, ${(await input.computeDuration()).toFixed(2)} s, ${(statSync(file).size / 1e6).toFixed(1)} MB`;
  },
  /** Where Google's ads lie. The phone counts as the page does. */
  async ads() { return (await native("type == 'XCUIElementTypeWebView' AND visible == 1")).filter((x) => x.at && x.at[3] < 200).map(({ at, says }) => ({ at, says })); },
  /** Says yes when Google asks about privacy, as it has to in some countries. */
  async agree() { const [yes] = await native("type == 'XCUIElementTypeButton' AND visible == 1 AND label IN[c] {'Consent', 'Accept all', 'Agree', 'I agree'}"); if (yes) { log('Google asks, and gets:', yes.says); await u.shot('privacy'); await yes.tap(); await sleep(2500); } },
  /** Waits for an ad over the whole screen and closes it. Its button may take some seconds to come. */
  async closeAd() {
    const t0 = Date.now(), done = [];
    let l = [];
    for (let i = 0; i < 6; i++) {
      await sleep(i ? 4000 : 6000); if (!i) await u.shot('large-ad');
      l = await native("type == 'XCUIElementTypeButton' AND visible == 1"); // the page below has buttons too, so the words have to be exact
      const x = l.find((e) => /^close ad/i.test(e.says)) ?? (i > 2 && l.find((e) => /\b(close|dismiss|skip)\b/i.test(e.says) && e.at?.[1] < 200));
      log('the phone shows:', l.map((e) => `${e.says} ${e.at}`).join(' | ').slice(0, 500) || 'no buttons');
      if (x) { await x.tap(); done.push(x.says); await sleep(2000); }
      if (await run(() => !document.querySelector('.xp'))) break;
    }
    return { there: done.length > 0, says: `${done.join(', ') || 'nothing'} tapped, after ${Math.round((Date.now() - t0) / 1000)} s` };
  },
  async shared() {
    const open = (await native("name == 'ActivityListView' OR label IN {'AirDrop', 'Save to Files', 'Copy'}")).length > 0;
    // the page below has a "Close" of its own. Pressed, it would leave the finished film and bring the ad that a later step waits for
    const own = await run(() => { const r = document.querySelector('.xp header .ib')?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }).catch(() => null);
    const close = (await native("type == 'XCUIElementTypeButton' AND (name == 'header.closeButton' OR label == 'Close') AND visible == 1")).filter(({ at }) => !own || !at || own[0] < at[0] || own[0] > at[0] + at[2] || own[1] < at[1] || own[1] > at[1] + at[3]);
    if (close.length) await close[0].tap(); else await mobile('dragFromToForDuration', { duration: 0.5, fromX: 195, fromY: 460, toX: 195, toY: 840 });
    await sleep(1500); return open;
  },
  /** Does what iOS does for "Copy to Kathrika" in another app: puts a copy into the app's own folder and asks the app to open it. */
  async give(name, data) {
    const inbox = join(simctl('get_app_container', phone.udid, APP, 'data'), 'Documents/Inbox'), file = join(inbox, name), url = pathToFileURL(file).href;
    mkdirSync(inbox, { recursive: true }); if (data) writeFileSync(file, data); else copyFileSync(clip, file);
    const way = await outside(async () => {
      for (const [how, f] of [['the helper', () => mobile('deepLink', { url, bundleId: APP })], ['the simulator', async () => simctl('openurl', phone.udid, url)]]) try { await f(); return how; } catch (e) { log(`${how} cannot open a file:`, String(e.stderr || e.message).trim().slice(0, 300)); }
    });
    if (way) log(`${way} handed over the file`);
    return !!way;
  },
  async restart() {
    // what went wrong in the page that goes now is fetched first, if that page still answers: one that does not would keep Appium waiting
    if (answers) await Promise.race([run(() => 0), sleep(15000)]).catch(() => {});
    answers = false;
    await context('NATIVE_APP'); await mobile('terminateApp', { bundleId: APP }); await sleep(1000); await mobile('launchApp', { bundleId: APP }); opened = true; await sleep(2000); await attach();
  },
  /** Whether Appium has let go of the phone. No step can be taken then, so the test ends instead of failing each one. */
  gone: () => lost,
};

const had = new Set(films());
session = '';
const start = (more) => ask('POST', '/session', { capabilities: { alwaysMatch: {
  platformName: 'iOS', 'appium:automationName': 'XCUITest', 'appium:udid': phone.udid, 'appium:app': app, 'appium:bundleId': APP, 'appium:isHeadless': true, 'appium:newCommandTimeout': 1200,
  'appium:wdaLaunchTimeout': 1200000, 'appium:wdaConnectionTimeout': 1200000, 'appium:simulatorStartupTimeout': 900000, 'appium:webviewConnectTimeout': 120000, 'appium:webviewAtomWaitTimeout': 600000,
  'appium:waitForIdleTimeout': 0, 'appium:connectHardwareKeyboard': false, 'appium:forceSimulatorSoftwareKeyboardPresence': true, 'appium:skipLogCapture': true, 'appium:showSafariConsoleLog': false,
  'appium:additionalWebviewBundleIds': ['*'], // while the phone is busy, its inspector does not always know yet which app a page belongs to
  'appium:shouldUseCompactResponses': false, 'appium:elementResponseAttributes': 'type,label,rect', 'appium:elementResponseFields': 'type,label,rect',
  ...more,
} } });
// the helper on the phone that does the touching. It may have been compiled already: next to a running phone that takes this Mac more than ten minutes
const ready = process.env.HELPER && { 'appium:derivedDataPath': process.env.HELPER, 'appium:usePrebuiltWDA': true };
const { sessionId, capabilities: c } = await start(ready || {}).catch((e) => { if (!ready) throw e; log('the helper that was compiled before does not start:', e.message); return start({}); });
session = sessionId;
await ask('POST', '/timeouts', { script: 600000 });
log(`iOS ${c?.platformVersion ?? c?.['appium:platformVersion'] ?? ''}, the app is open`);
try {
  await attach();
  if (process.env.CLIP_TALKS === '1') u.spoken = HEARD;
  if (['small', 'none'].includes(process.env.ADS)) u.adsMeant = process.env.ADS;
  await use(u);
} catch (e) { check(false, lost ? 'Appium stays with the phone to the end' : 'every step can be taken', `${lost ? 'the steps after this one could not be tried: ' : ''}${e.message.slice(0, 300)}`); await Promise.resolve().then(() => u.shot('stuck')).catch(() => {}); }
// the last of what went wrong. A page that cannot be asked any more may have had more of it, so that is no clean end either
await run(() => 0).catch((e) => errors.push(`the page could not be asked at the end: ${e.message.slice(0, 200)}`));
check(!errors.length, 'the page reported no errors', errors.slice(0, 6).join(' || ').slice(0, 1500));
// The page runs in processes of its own beside the app's, and when one of those ends badly the app lives on and loads the page anew. The Mac names each report after its process.
// The one that draws and plays may end without the app having done anything: Apple's own part for sound ends it when the sound service of a busy Mac does not answer in time. The app has to get over that, and the part above that ends the process on purpose looks at it
const reports = join(homedir(), 'Library/Logs/DiagnosticReports'), ended = existsSync(reports) ? readdirSync(reports).filter((f) => f.endsWith('.ips') && statSync(join(reports, f)).mtimeMs > began) : [], crash = ended.filter((f) => /^(App-|com\.apple\.WebKit\.)/.test(f));
if (ended.length) log('programs on this Mac that ended badly meanwhile:', ended.join(', ').slice(0, 1500));
/** Why a program ended, by the Mac's own report: a line about the report, then the report itself. Its beginning only says which program it was, and where it was started from. */
const why = (f) => {
  const s = readFileSync(join(reports, f), 'utf8');
  try {
    const x = JSON.parse(s.slice(s.indexOf('\n') + 1)), at = x.threads?.[x.faultingThread]?.frames ?? [];
    return `${f}, at ${x.captureTime}: ${JSON.stringify(x.exception)} ${JSON.stringify(x.termination)} ${JSON.stringify(x.asi ?? '')}, in ${at.slice(0, 14).map((a) => `${x.usedImages?.[a.imageIndex]?.name ?? ''} ${a.symbol ?? a.imageOffset}`).join(' < ')}`.slice(0, 2500);
  } catch { return `${f}: ${s.slice(0, 1500)}`; }
};
const told = crash.map(why), silent = told.filter((w) => /^com\.apple\.WebKit\.GPU/.test(w) && /_ReportRPCTimeout/.test(w)), real = told.filter((w) => !silent.includes(w));
if (silent.length) log("the simulated phone's sound service gave no answer, and Apple's own code ended the process that draws and plays:", silent.join('; ').slice(0, 1500));
check(!real.length && !anew, 'the app never crashed', [anew && `its page was loaded anew ${anew} time(s) without the app having been closed`, ...real.slice(0, 4)].filter(Boolean).join('; '));
await ask('DELETE', '').catch(() => {});
console.log(failures() ? `${failures()} step(s) went wrong` : 'All good on the iPhone');
process.exit(failures() ? 1 : 0);
