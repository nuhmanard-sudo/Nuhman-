#!/usr/bin/env node
/**
 * Uses the finished Android app on a phone or a simulated one that adb can see: real touches, Android's own keyboard, picker, camera and gallery.
 * Run: node tests/phones/android.mjs <app.apk> <folder for pictures and films>     Needs adb and ffmpeg. The phone's screen must be on and unlocked.
 * With espeak-ng on the machine a voice talks in the video that is edited, and the captions from speech must hold words of it (clip.mjs).
 * ADS=small says that the build is meant to have small ads (every test app has Google's test ads), ADS=none that it is meant to have none: the test then fails when it is otherwise.
 * VOICE=1 insists on the voice: without espeak-ng the test stops, and does not go on with a clip in which nobody talks.
 * ACCURATE=1 also tries captions from speech with the accurate model for Malayalam: 201 MB to fetch, and much memory on the phone.
 * PACE=1 lets "Test this phone" measure its three ways to the encoder on a simulated phone as well, where it leaves them out by itself.
 * SIDE=1 has "Test this phone" write its film with the pictures on their side, as the app does for an encoder chip that takes upright ones only so.
 * At the end a simulated phone is filled to the brim, to see that the projects stay. On a real phone that is left out, because it takes the room from every other app
 * for minutes: FULL=1 does it there too.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { check, failures, FIND, SEEN, sleep, use, WATCH } from './flow.mjs';
import { HEARD, makeClip } from './clip.mjs';

const [apk, out, gallery] = process.argv.slice(2), APP = 'app.kathrika.editor', GALLERY = 'app.kathrika.test.gallery', PORT = 9333;
if (!apk || !out) { console.error('node tests/phones/android.mjs <app.apk> <folder> [gallery.apk, made by tests/phones/gallery/build.sh]'); process.exit(2); }
mkdirSync(out, { recursive: true });
const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', maxBuffer: 1 << 28, timeout: 180000 }), sh = (c) => adb('shell', c).trim();
/** Those lines of what a command of the phone says that are like this. They are looked for here: on one simulated phone its own grep fell over again and again, and then a box that asks something was not seen. */
const lines = (c, like) => sh(`${c} 2> /dev/null || true`).split('\n').filter((l) => like.test(l)).map((l) => l.trim());

/* ---- the page inside the app, through the web view's own debugging door */
let ws, last = 0, shots = 0, frozen = false;
const gone = () => { try { return frozen || execFileSync('adb', ['get-state'], { encoding: 'utf8', timeout: 20000, stdio: ['ignore', 'pipe', 'ignore'] }).trim() !== 'device'; } catch { return true; } };
/** After something went wrong: ends the test with 3 when it was the phone itself that went away or stands still. One that falls over still seems to be there for a moment, so it is asked for some seconds. */
const stays = () => {
  for (let i = 0; i < 5; i++) if (!gone()) execFileSync('sleep', ['2']); else { check(false, 'the phone stays on', frozen ? 'its screen stands still' : 'it went away in the middle of the test'); process.exit(3); }
};
process.on('uncaughtException', (e) => { stays(); console.error(e); process.exit(1); });
const waits = new Map(), errors = [];
const send = (method, params = {}) => new Promise((ok, no) => { if (ws.readyState !== WebSocket.OPEN) return no(new Error('the page is gone')); const id = ++last; waits.set(id, { ok, no }); ws.send(JSON.stringify({ id, method, params })); });
const connect = (url) => new Promise((ok, no) => {
  ws = new WebSocket(url);
  ws.onopen = () => ok();
  ws.onerror = () => no(new Error('no connection to the page'));
  ws.onclose = () => { for (const w of waits.values()) w.no(new Error('the page is gone')); waits.clear(); };
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) { const w = waits.get(m.id); waits.delete(m.id); if (m.error) w?.no(new Error(m.error.message)); else w?.ok(m.result); }
    else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map((a) => a.description ?? a.value).join(' '));
  };
});
async function attach() {
  for (let i = 0; i < 60; i++) {
    try {
      const pid = sh(`pidof ${APP} || true`).split(' ')[0];
      if (pid) {
        adb('forward', `tcp:${PORT}`, `localabstract:webview_devtools_remote_${pid}`);
        const p = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find((x) => x.type === 'page' && x.url.startsWith('https://localhost') && x.webSocketDebuggerUrl); // an ad is a page too
        if (p) { await connect(p.webSocketDebuggerUrl); await send('Runtime.enable'); return; }
      }
    } catch { /* not up yet */ }
    await sleep(1000);
  }
  throw new Error('the page inside the app cannot be reached');
}
/** The page stood still the last time it was asked. After that it gets little time, or a page that has stopped for good would cost minutes at every step. */
let stood = false;
/**
 * Asks the page. A page that stands still gives no answer at all, and without a limit the test would wait until the machine ends it, an hour later and
 * without a word: once the page of a store build stopped while it drew its first effects. No question of this test takes five minutes.
 */
async function run(f, ...a) {
  const limit = stood ? 10000 : 300000, asked = send('Runtime.evaluate', { expression: `(${f})(...${JSON.stringify(a)})`, awaitPromise: true, returnByValue: true, userGesture: true });
  let over;
  const r = await Promise.race([asked, new Promise((ok) => { over = setTimeout(ok, limit, null); })]).finally(() => clearTimeout(over));
  if (!r) { stood = true; asked.catch(() => {}); throw new Error(`the page gave no answer in ${limit / 1000} s: it stands still`); }
  stood = false;
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
}
async function until(f, a, ms = 20000) {
  for (let t0 = Date.now(), i = 1; Date.now() - t0 < ms; await sleep(250)) {
    const v = await run(f, ...(a === undefined ? [] : [a])); if (v) return v;
    if (Date.now() - t0 > i * 5000) { i++; if (asks()) await patience(); } // what is waited for may be waiting itself
  }
  throw new Error(`waited in vain for ${a ?? f}`);
}

/* ---- what is on the screen, also outside the app */
function screen() {
  const said = sh('rm -f /sdcard/screen.xml; uiautomator dump /sdcard/screen.xml 2>&1 || true');
  const xml = sh('cat /sdcard/screen.xml 2> /dev/null || true');
  if (!xml) console.log('     the screen could not be read:', said.slice(0, 200));
  return [...xml.matchAll(/<node ([^>]*)>/g)].map((m) => { const a = Object.fromEntries([...m[1].matchAll(/([\w-]+)="([^"]*)"/g)].map((x) => [x[1], x[2]])), [l, t, r, b] = (a.bounds?.match(/\d+/g) ?? [0, 0, 0, 0]).map(Number); return { ...a, says: a.text || a['content-desc'] || '', x: (l + r) / 2, y: (t + b) / 2, w: r - l, h: b - t }; });
}
const touch = (x, y) => sh(`input tap ${Math.round(x)} ${Math.round(y)}`);
/** Android asks what to do with an app that does not answer for a while, and a simulated phone on a busy machine has such moments. It is told to wait, as somebody would,
 *  and what the app was doing is written down. */
async function patience() {
  const l = screen(), box = (id) => l.find((n) => n['resource-id'] === `android:id/aerr_${id}`), wait = box('wait');
  if (!wait) return;
  // The phone's own first page, somewhere behind the app, complains again and again on a slow machine, and each time the keyboard goes and letters get lost. It is
  // told to wait once and is closed then: Android opens it anew when it is wanted
  const who = l.find((n) => /responding/i.test(n.says))?.says ?? '', shut = /launcher/i.test(who) && patience.told.has(who) && box('close');
  patience.told.add(who); patience.n++;
  // Of its own core only a phone that is broken says so: three of them went on like that for a whole run, from the first start of the app on, and hardly a step could be taken
  if (/^process system\b/i.test(who) && ++patience.own >= 8) { check(false, 'the phone works', `it has said ${patience.own} times that its own system does not respond`); process.exit(3); }
  const traces = sh('dumpsys activity lastanr-traces 2> /dev/null || true').split('\n'), at = traces.findIndex((l) => l.startsWith('"main"'));
  const why = [...lines('dumpsys activity lastanr', /Reason|ANR in|Load:/).slice(0, 5), ...(at < 0 ? [] : traces.slice(at, at + 70).join('\n').split(/\n\s*\n/)[0].split('\n'))].join('\n');
  console.log(`     the phone says: ${l.map((n) => n.says).filter(Boolean).join(' | ').slice(0, 200)}. It is told to ${shut ? 'close it' : 'wait'}.`);
  if (why && why !== patience.why) console.log(why.replace(/^/gm, '       ').slice(0, 6000)); // it only ever remembers the first one
  patience.why = why;
  touch((shut || wait).x, (shut || wait).y); await sleep(2500);
}
patience.told = new Set(); patience.n = patience.own = 0;
/** A phone that was only just switched on, or got a new app, has a lot to do behind the scenes. Its own screens then take so long that it complains about itself. */
async function calm(ms = 150000) {
  const read = () => { const n = sh('head -1 /proc/stat').split(/\s+/).slice(1, 9).map(Number); return [n[3] + n[4], n.reduce((a, b) => a + b, 0)]; }, t0 = Date.now();
  let free = 0;
  for (let good = 0; good < 2 && Date.now() - t0 < ms;) { const [a, b] = read(); await sleep(3000); const [c, d] = read(); free = (c - a) / Math.max(1, d - b); good = free > 0.5 ? good + 1 : 0; }
  console.log(`     the phone is ${Math.round(free * 100)} % idle after ${Math.round((Date.now() - t0) / 1000)} s`);
}
const asks = () => lines('dumpsys window', /mCurrentFocus/).some((l) => l.includes('Not Responding'));
/** Where the page starts on the screen: with older web views it is below the clock and not behind it. */
let corner = [0, 0];
async function aim() {
  for (let k = 0; k < 12; k++) {
    const [n] = pages();
    if (n) { corner = [n.x - n.w / 2, n.y - n.h / 2]; return console.log(`     the page starts at ${corner} on the screen`); }
    await patience(); await sleep(1500);
  }
  console.log(`     the page starts at ${corner} on the screen (not seen, so this is a guess)`);
}
/** The pages that this app shows, the largest first: its own, and then those of ads. */
const pages = () => screen().filter((x) => x.class === 'android.webkit.WebView' && x.package === APP && x.w > 0 && x.h > 0).sort((a, b) => b.w * b.h - a.w * a.h);
/** What is in front. */
const front = () => lines('dumpsys activity activities', /topResumedActivity|mResumedActivity/)[0] ?? '';
/** The films that the app has put into the gallery, the newest first. */
const films = () => sh('content query --uri content://media/external/video/media --projection _id:_display_name:_size:duration:width:height:relative_path --sort "_id DESC"').split('\n').filter((x) => /Kathrika/.test(x) && !/clip\.mp4/.test(x)).map((x) => x.replace(/^Row: \d+ /, ''));

const u = {
  run, until,
  async shot(name) {
    const look = () => execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 28, timeout: 60000, killSignal: 'SIGKILL' });
    let png; try { png = look(); } catch { try { png = look(); } catch (e) { frozen = e.code === 'ETIMEDOUT'; throw e; } }
    writeFileSync(join(out, `${String(++shots).padStart(2, '0')}-${name}.png`), png);
  },
  async tap(sel, text) { touch(...await u.spot(sel, text)); await sleep(600); },
  /** A finger that stays for as long as people hold something. */
  async hold(sel, text) { const [x, y] = (await u.spot(sel, text)).map(Math.round); sh(`input swipe ${x} ${y} ${x} ${y} 900`); await sleep(600); },
  /** A flick from one place to another, and a tap at once, while what was flicked still glides. */
  async flick(from, to, at) { const [a, b, c] = [from, to, at].map((p) => p.map(Math.round).join(' ')); sh(`input swipe ${a} ${b} 60; input tap ${c}`); await sleep(600); },
  /** Where that is on the screen, once it can be touched. */
  async spot(sel, text) {
    const look = () => run(FIND, sel, text ?? '', true);
    let at = null;
    for (let i = 0; i < 40 && !at; i++) { at = await look(); if (!at) await sleep(250); }
    if (!at) throw new Error(`nothing to tap: ${sel} ${text ?? ''}`);
    if (asks()) await patience();
    // It may be on its way still: scrolled into view, or pushed up by the phone's keyboard. Nobody taps what moves
    for (let i = 0; i < 20; i++) { await sleep(150); const now = await look(), still = now && Math.hypot(now[0] - at[0], now[1] - at[1]) < 3; at = now ?? at; if (still) break; }
    return [at[0] + corner[0], at[1] + corner[1]];
  },
  async type(words) { if (asks()) await patience(); sh(`input text '${words.replaceAll(' ', '%s')}'`); await sleep(500); },
  /** How often the phone has said that something does not respond. What was typed just then went into that box and not into the app. */
  boxes: () => patience.n + (asks() ? 1 : 0),
  async back() { sh('input keyevent 4'); },
  /** The gallery that stands in for a phone maker's (tests/phones/gallery), where the test has one. */
  ownGallery: gallery ? GALLERY : '',
  /** Whether the app is meant to have a gallery of its own. */
  meant: /^kathrika\.gallery=(?!false)/m.test(readFileSync(new URL('../../android/gradle.properties', import.meta.url), 'utf8')),
  /** How that gallery was asked the last time. */
  asked: () => (lines('logcat -d -s KathrikaGallery:I', /asked with/).pop() ?? '').replace(/^.*?asked with /, ''),
  /** Which app is in front. */
  front: () => / u\d+ (\S+)/.exec(front())?.[1] ?? '',
  /** What comes to the front when a tap leads out of the app, and back into the app again. */
  async elsewhere(sel, text) {
    await u.tap(sel, text);
    for (const t0 = Date.now(); Date.now() - t0 < 20000 && front().includes(APP + '/');) await sleep(700);
    await sleep(2000); await u.shot('elsewhere');
    const where = / u\d+ (\S+)/.exec(front())?.[1] ?? front().slice(0, 120);
    for (let i = 0; i < 5 && !front().includes(APP + '/'); i++) {
      if (asks()) await patience();
      const was = front(); await u.back();
      // a slow phone takes its time over that. Pressed again before something else is in front, the second one would reach the app and close what is open there
      // between two apps Android may name nothing as being in front: that is not something else yet
      for (const t0 = Date.now(); Date.now() - t0 < 6000 && [was, ''].includes(front());) await sleep(500);
      await sleep(1000);
    }
    return where;
  },
  /** What the phone itself lists of photos and videos, the newest first, by the names that the app gives them: v7 is a video, i8 a photo. Of one folder, when that is named. */
  lists: (folder = '') => sh(`content query --uri content://media/external/file --projection _id:media_type --where "media_type IN (1,3)${folder && ` AND relative_path='${folder}/'`}" --sort "date_modified DESC, _id DESC"`).split('\n').map((x) => /_id=(\d+), media_type=(\d)/.exec(x)).filter(Boolean).map(([, id, kind]) => (kind === '3' ? 'v' : 'i') + id),
  /** Puts a photo on the phone, as its camera does, and waits until it is in the phone's list. */
  async photo(name) {
    adb('push', fileURLToPath(new URL('photo.heic', import.meta.url)), `/sdcard/DCIM/Camera/${name}`); sh(`touch /sdcard/DCIM/Camera/${name}`); // it would keep the date of this machine's file
    sh('content call --uri content://media/external/file --method scan_volume --arg external_primary > /dev/null 2>&1 || true');
    const row = () => sh('content query --uri content://media/external/images/media --projection _id:_display_name:mime_type:width:height:date_modified 2>&1 || true').split('\n').find((x) => x.includes(name));
    for (let i = 0, was = ''; i < 30; i++) { const now = row(); if (now && now === was) { console.log('     the phone lists', now); return true; } was = now; await sleep(1500); }
    return false;
  },
  /** Takes back what the app may see of photos and videos, as people can in the phone's settings. Android closes the app for that. */
  async forget() {
    ws.close();
    for (const p of ['READ_MEDIA_IMAGES', 'READ_MEDIA_VIDEO', 'READ_MEDIA_VISUAL_USER_SELECTED']) sh(`pm revoke ${APP} android.permission.${p}; pm clear-permission-flags ${APP} android.permission.${p} user-set user-fixed`);
    sh(`am force-stop ${APP}`); await sleep(800); await start();
  },
  /** Goes through whatever Android shows when the app asks for a video: a clip, then the button that says yes. `first` is a button that has to be pressed before that. True when the app is back with it. */
  async pick(sel, name, first) {
    // a slow phone takes its time to open the picker; until then the app itself is in front, as it is again after a clip was chosen
    for (let k = 0; k < 2 && front().includes(APP + '/'); k++) { await u.tap(sel); for (const t0 = Date.now(); Date.now() - t0 < 25000 && front().includes(APP + '/');) await sleep(700); }
    await sleep(1800);
    let chosen = false, before = '', empty = 0;
    for (let i = 0; i < 20 && !front().includes(APP + '/'); i++) {
      if (asks()) await patience();
      const l = screen(), wide = Math.max(1, ...l.map((n) => n.w)), all = l.map((n) => n.says).filter(Boolean).join(' | ');
      if (i === 0) await u.shot('picker');
      if (all && all !== before) console.log('     in the picker:', (before = all).slice(0, 500));
      // the words of a button are often a part of their own inside the part that can be tapped
      const taps = (n) => n.clickable === 'true' || l.some((o) => o.clickable === 'true' && o.w < wide * 0.7 && Math.abs(o.x - n.x) < o.w / 2 && Math.abs(o.y - n.y) < o.h / 2);
      const yes = l.find((n) => /^(add|done|open|select|allow|ok|got it|continue)\b/i.test(n.says) && n.enabled !== 'false' && taps(n));
      const clip = l.find((n) => /\b(video|photo|media item)\b/i.test(n['content-desc'] ?? '') || n.says.includes(name)) ?? l.find((n) => n.clickable === 'true' && Math.abs(n.w - n.h) < 12 && n.w > wide / 5 && n.w < wide / 2);
      const ahead = first && !chosen && l.find((n) => first.test(n.says) && taps(n));
      // on a slow phone "Done" is there before the pictures are. Tapped by then, it ends the choice with nothing new in it
      const early = !ahead && !clip && !chosen && yes && /^(add|done|open|select)\b/i.test(yes.says) && empty++ < 6, go = ahead || (clip && !chosen ? clip : early ? null : yes);
      if (go) { if (go === clip) chosen = true; console.log('     taps', JSON.stringify([go.says, go.x, go.y, go.w, go.h])); touch(go.x, go.y); }
      await sleep(1800);
      if (go === clip && chosen) await u.shot('picked');
    }
    if (chosen && front().includes(APP + '/')) return true;
    await u.shot('picker-stuck'); console.log('     the picker is stuck:', front().slice(0, 160));
    for (const n of screen().slice(0, 60)) console.log('       ', [n.class?.split('.').pop(), n.says, n['resource-id'], n.clickable === 'true' ? 'can be tapped' : '', n.bounds].filter(Boolean).join(' '));
    // as in elsewhere(): pressed again before something else is in front, the second one would reach the app and close what is open there
    for (let i = 0; i < 4 && !front().includes(APP + '/'); i++) { if (asks()) await patience(); const was = front(); await u.back(); for (const t0 = Date.now(); Date.now() - t0 < 6000 && [was, ''].includes(front());) await sleep(500); await sleep(1000); }
    return false;
  },
  /** Says yes to whatever the phone asks, until `next` is on the page. A slow phone takes its time to ask, and it asks about the camera and the microphone one after the other. Returns what it asked. */
  async allow(next, ms = 6000) {
    let asked = '';
    for (const t0 = Date.now(); Date.now() - t0 < ms; await sleep(800)) {
      if (asks()) { await patience(); continue; } // it lies over the question
      if (front().includes(APP + '/')) { if (next && await Promise.race([run((sel) => !!document.querySelector(sel), next).catch(() => false), sleep(3000)])) return asked; continue; }
      const l = screen(), yes = l.find((n) => /^(while using the app|allow all|allow|only this time)$/i.test(n.says)); // the question itself begins with "Allow" too
      asked = l.map((n) => n.says).filter(Boolean).join(' | ').slice(0, 200) || asked;
      console.log('     the phone asks:', asked);
      if (yes) touch(yes.x, yes.y);
    }
    return asked;
  },
  async gallery() {
    try { adb('pull', '/sdcard/Movies/Kathrika/.', out); } catch (e) { console.log('     ' + String(e.message).slice(0, 200)); }
    return films()[0];
  },
  /** What this computer finds in the newest film of the gallery. Sizes are in KB, and brightness goes from 16, black, to 235. */
  look() {
    try {
      const name = /_display_name=([^,]+)/.exec(films()[0])[1], here = join(out, name); if (!existsSync(here)) adb('pull', `/sdcard/Movies/Kathrika/${name}`, here);
      const { streams, packets } = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,profile,level,width,height,bit_rate,nb_frames:packet=codec_type,size,flags', '-of', 'json', here], { maxBuffer: 1 << 26 }));
      const v = streams.find((s) => s.codec_type === 'video'), l = packets.filter((p) => p.codec_type === 'video').map((p) => ({ key: p.flags.includes('K'), kb: Math.round(p.size / 102.4) / 10 })), rest = l.filter((p) => !p.key).map((p) => p.kb).sort((a, b) => a - b);
      const bright = execFileSync('ffmpeg', ['-v', 'error', '-i', here, '-vf', 'fps=1,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-', '-f', 'null', '-'], { encoding: 'utf8' }).match(/YAVG=[\d.]+/g)?.map((x) => Math.round(x.slice(5)));
      return { name, film: `${v.profile} ${v.level}, ${v.width}x${v.height}, ${v.nb_frames} pictures, ${Math.round(v.bit_rate / 1000)} kbit/s`, key: l.filter((p) => p.key).map((p) => p.kb), others: `${rest[0]} to ${rest.at(-1)}, mostly ${rest[rest.length >> 1]}`, bright };
    } catch (e) { return `cannot be looked at: ${String(e.message).slice(0, 200)}`; }
  },
  /** Another app in front, and what the phone says about this one meanwhile. */
  behind: {
    films,
    leave() { sh('input keyevent 3'); },
    left: () => !front().includes(APP + '/'),
    /** Whether the phone knows that the app is at work, and the app's messages. */
    said() {
      const l = sh('dumpsys notification --noredact 2> /dev/null || true').split('NotificationRecord(').slice(1).filter((x) => x.includes(`pkg=${APP} `)), of = (x, what) => new RegExp(`android\\.${what}=\\w+ \\((.*)\\)`).exec(x)?.[1] ?? '';
      return { works: /isForeground=true/.test(sh(`dumpsys activity services ${APP}/.ExportService 2> /dev/null || true`)), messages: l.map((x) => ({ title: of(x, 'title'), text: of(x, 'text'), done: +(of(x, 'progress') || NaN) })) };
    },
    /** Pulls the messages down and taps one. */
    async open(title) {
      sh('cmd statusbar expand-notifications'); await sleep(2500); await u.shot('message');
      const n = screen().find((x) => x.says === title);
      if (n) touch(n.x, n.y); else { console.log('     in the messages:', screen().map((x) => x.says).filter(Boolean).join(' | ').slice(0, 500)); sh('cmd statusbar collapse'); sh(`am start -n ${APP}/.MainActivity`); }
      await sleep(2500);
      return !!n;
    },
  },
  /** Where Google's ads lie, as the page counts it. The app's own page is there twice at times. */
  async ads() { if (asks()) await patience(); const k = await run(() => devicePixelRatio), [own, ...l] = pages(); return l.filter((n) => n.w * n.h < own.w * own.h * 0.9).map((n) => ({ at: [(n.x - n.w / 2 - corner[0]) / k, (n.y - n.h / 2 - corner[1]) / k, n.w / k, n.h / k].map(Math.round), says: n.says })); },
  /** Says yes when Google asks about privacy, as it has to in some countries. */
  async agree() { const l = screen(), yes = l.find((n) => /^(consent|accept all|agree|i agree)$/i.test(n.says)); if (yes) { console.log('     Google asks:', l.map((n) => n.says).filter(Boolean).join(' | ').slice(0, 300)); await u.shot('privacy'); touch(yes.x, yes.y); await sleep(2500); } },
  /** Waits for an ad over the whole screen and closes it with the button "back", as soon as the ad allows it. */
  async closeAd() {
    const there = () => { const f = front(); return f.includes(APP + '/') && !f.includes('.MainActivity'); }, t0 = Date.now();
    while (!there()) { if (Date.now() - t0 > 15000) return { there: false, says: `in front is ${front().slice(0, 160)}` }; await sleep(500); }
    const what = front().match(/\/([\w.]+)/)?.[1]; await sleep(3000); await u.shot('large-ad');
    const says = screen().map((n) => n.says).filter(Boolean).join(' | ').slice(0, 300), t1 = Date.now();
    // the ad's own button comes first, as for a person, and the back button only when there is none
    for (let i = 0; there() && Date.now() - t1 < 60000; i++) {
      const l = screen(), x = l.find((n) => /^got it$/i.test(n.says)) ?? l.find((n) => /\b(close|dismiss|skip)\b/i.test(n.says) && n.w < 400);
      if (i < 3 && !x) console.log('     the ad shows:', l.filter((n) => n.says).map((n) => `${n.says} (${n.x},${n.y})`).join(' | ').slice(0, 400) || 'nothing to read');
      if (x) { console.log('     taps', x.says); touch(x.x, x.y); } else if (i > 2) await u.back();
      await sleep(1500);
    }
    return { there: true, says: `${what}: ${says}, ${there() ? 'still there' : 'closed'} after ${Math.round((Date.now() - t0) / 1000)} s` };
  },
  async shared() { const f = front(), ok = /chooser|resolver|intentresolver/i.test(f); await u.back(); await sleep(900); return ok; },
  /** Does what the gallery does for "Share": lends the app one of its files. With `data`, what a messenger does for "Open with", and Android has to find the app by the kind of file. */
  async give(name, data) {
    if (data) {
      const here = join(out, name), there = `/sdcard/Download/${name}`; writeFileSync(here, data); adb('push', here, there);
      sh('content call --uri content://media/external/file --method scan_volume --arg external_primary > /dev/null 2>&1 || true');
      const list = () => sh('content query --uri content://media/external/downloads --projection _id:_display_name 2>&1 || true'), find = (l) => l.split('\n').find((x) => x.includes(name))?.match(/_id=(\d+)/)?.[1];
      let id; for (let i = 0; i < 20 && !(id = find(list())); i++) await sleep(1500);
      if (!id) { console.log('     the phone does not list the file:', list().slice(0, 300)); return false; }
      return void console.log('     ' + sh(`am start -a android.intent.action.VIEW -d content://media/external/downloads/${id} -t application/zip --grant-read-uri-permission -p ${APP} 2>&1`).split('\n').slice(0, 3).join(' ').slice(0, 300));
    }
    const id = sh('content query --uri content://media/external/video/media --projection _id:_display_name').split('\n').find((x) => x.includes(name))?.match(/_id=(\d+)/)?.[1], uri = `content://media/external/video/media/${id}`;
    // adb lends only what is in the address of the message itself, so the file is named there too
    console.log('     ' + sh(`am start -a android.intent.action.SEND -d ${uri} -t video/mp4 --eu android.intent.extra.STREAM ${uri} --grant-read-uri-permission -n ${APP}/.MainActivity 2>&1`).split('\n').slice(0, 3).join(' ').slice(0, 300));
  },
  /** This phone remembers when and why it closed the app. */
  closings: true,
  async restart() { ws.close(); sh(`am force-stop ${APP}`); await sleep(800); await start(); },
  /** Whether the phone itself does not answer any more. One whose screen stands still says that it is there, but gives no picture of it: the test once waited for one until GitHub ended it. */
  gone,
  films: true,
  /** How much memory the app and its page take. A phone closes the page that takes too much. */
  weight() {
    try { return lines('ps -A -o RSS,NAME', new RegExp(`${APP}|sandboxed_process`)).map((l) => l.split(/\s+/)).map(([kb, name]) => `${name.startsWith(APP) ? 'the app' : 'its page'} ${Math.round(kb / 1024)} MB`).join(', '); } catch { return ''; }
  },
  /** What Android itself wrote down last about files, the camera and films, for a step that went wrong, and how the page or the app came to its end if it did. */
  why() { const l = ended(3); return (l && `     how it ended last:\n${l}\n`) + lines('logcat -d -v brief', /ContentUri|ContentResolver|ImageDecoder|MediaProvider|picker|CameraService|Camera2|MediaCodec|MPEG4|chromium|cr_|lowmemory|am_kill|has died/i).filter((l) => !/VSYNC|gralloc|WifiPicker|PickerSync|ReentrantLock|Cronet/i.test(l)).slice(-40).join('\n'); },
};
/** How the programs of the app came to their end, the last one first, as Android remembers it. What this test closes itself is left out, and helpers that were not needed any more. */
function ended(n) {
  return sh(`dumpsys activity exit-info ${APP} 2> /dev/null || true`).split(/(?=timestamp=)/).slice(1).filter((x) => !/FORCE STOP|ISOLATED NOT NEEDED/.test(x)).slice(0, n)
    .map((x) => '     ' + x.split('\n').map((l) => l.trim()).filter((l) => /^(timestamp|process|importance|description)=/.test(l)).join(' ').slice(0, 500)).join('\n');
}
/** The web view's own list of what pages have stored, and which of it is to be kept. Android lets a test app be looked into. */
async function stored() {
  try {
    const file = join(out, 'stored.db'), { DatabaseSync } = await import('node:sqlite');
    writeFileSync(file, execFileSync('adb', ['exec-out', 'run-as', APP, 'cat', 'app_webview/Default/WebStorage/QuotaManager'], { maxBuffer: 1 << 26, timeout: 60000 }));
    const db = new DatabaseSync(file, { readOnly: true }), [{ value }] = db.prepare("select value from meta where key = 'version'").all();
    return { version: value, pages: db.prepare('select storage_key, name, persistent from buckets').all().map((b) => `${b.storage_key} ${b.name}, ${b.persistent ? 'to be kept' : 'may be cleared'}`) };
  } catch (e) { return `cannot be read: ${String(e.message).slice(0, 200)}, there is ${sh(`run-as ${APP} find app_webview -name 'QuotaManager*' 2>&1 || true`).slice(0, 300)}`; }
}
/** In the page: whether a file of its own takes as much as a very long film needs, and can be read back. As in src/engine/export/filmFile.ts it is emptied before it goes. */
const LARGE = async (most) => {
  const w = new Worker(URL.createObjectURL(new Blob([`onmessage = async ({ data: most }) => { let h, says = ''; const t = performance.now(), mb = (n) => Math.round(n / 1e6) + ' MB'; try {
    const a = new Uint8Array(8 << 20).fill(7), dir = await navigator.storage.getDirectory(), f = await dir.getFileHandle('large', { create: true });
    h = await f.createSyncAccessHandle(); let n = 0;
    for (let k = 1; n < most && k > 0; n += k) k = h.write(a, { at: n });
    h.flush(); h.close();
    const b = await f.getFile(), end = new Uint8Array(await b.slice(b.size - 1).arrayBuffer())[0];
    says = (n >= most && b.size === n && end === 7 ? 'fine: ' : 'wrong: ') + mb(n) + ' written, ' + mb(b.size) + ' there, the last byte is ' + end;
    h = await f.createSyncAccessHandle(); h.truncate(0); h.close(); await dir.removeEntry('large');
  } catch (e) { says = 'wrong: ' + e; try { h.close(); } catch {} } postMessage(says + ', ' + ((performance.now() - t) / 1000).toFixed(1) + ' s'); }`])));
  try { return await new Promise((ok) => { w.onmessage = (e) => ok(e.data); w.onerror = (e) => ok(`wrong: ${e.message}`); setTimeout(() => ok('wrong: no answer'), 90000); w.postMessage(most); }); } finally { w.terminate(); }
};
/** In the page: what the storage really holds of the projects. */
const NAMES = () => new Promise((ok) => { const r = indexedDB.open('kathrika', 1); r.onerror = () => ok(String(r.error)); r.onsuccess = () => { const q = r.result.transaction('projects').objectStore('projects').getAll(); q.onsuccess = () => { ok(q.result.map((p) => p.name).join(' | ')); r.result.close(); }; q.onerror = () => ok(String(q.error)); }; });
/**
 * A phone that is nearly full. When less than 2 GB or a tenth of it is free, a web view clears what pages have stored: all of it, and even while the app is open.
 * It looks for the first time five minutes after the start, so this takes a while.
 */
async function full() {
  const room = () => { const [, all, , free] = sh('df -k /data | tail -1').match(/\s(\d+)\s+(\d+)\s+(\d+)\s+\d+%/).map((n) => (n * 1024) / 1e6); return { all, free }; }, mb = (n) => `${Math.round(n)} MB`;
  const drafts = async () => { await u.restart(); await until(() => !!document.querySelector('.hero'), undefined, 40000); await until(() => !!document.querySelector('.draft'), undefined, 8000).catch(() => {}); return run(() => document.querySelectorAll('.draft').length); };
  const before = room();
  const size = Math.min(640e6, before.free * 4e5), large = await run(LARGE, size);
  check(large.startsWith('fine'), 'a file as large as a very long film can be written and read', `${mb(before.free)} of ${mb(before.all)} are free. ${large}`);
  // much is needed for this to happen: clearing it has to help
  await run(async (n) => { const db = await new Promise((ok, no) => { const r = indexedDB.open('ballast', 1); r.onupgradeneeded = () => r.result.createObjectStore('b'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); for (let i = 0; i < n; i++) await new Promise((ok, no) => { const t = db.transaction('b', 'readwrite'); t.objectStore('b').put(new Blob([crypto.getRandomValues(new Uint8Array(60000)), new Uint8Array(20e6)]), i); t.oncomplete = ok; t.onabort = () => no(t.error); }); db.close(); }, 8);
  const low = Math.min(2147, room().all / 10), had = await drafts();
  sh(`fallocate -l ${Math.round((room().free - low + 80) * 1e6)} /data/local/tmp/full`);
  const { all, free } = room(), t0 = Date.now(), since = () => `${Math.round((Date.now() - t0) / 1000)} s`;
  console.log(`     the phone has ${mb(free)} of ${mb(all)} left, less than the ${mb(low)} that web views want to see free. Stored are`, await stored());
  let cleared = ''; const was = await drafts();
  while (Date.now() - t0 < 400000 && !cleared) { await sleep(10000); if (room().free > free + 100) cleared = since(); }
  const says = await run(async () => (await window.Capacitor.Plugins.Kathrika.room?.()) ?? null), left = await drafts(), how = `${had} projects before, ${was} on the full phone, ${left} after ${since()}, ${cleared ? `cleared after ${cleared}` : 'nothing was cleared'}${says ? `, the app says ${JSON.stringify(says)}` : ''}`;
  console.log('     stored are now', await stored()); await u.shot('full');
  // A web view does not always get round to clearing within this time. Whether it may is what the app says, and that has to be no
  if (says) { check(had > 0 && was === had && left === had && !cleared && says.kept === true, 'a nearly full phone keeps the projects', how); await brim(drafts); } else console.log(`     a nearly full phone: ${how}`);
  sh('rm -f /data/local/tmp/full'); await run(() => void indexedDB.deleteDatabase('ballast'));
}
/** And then without any room at all. What the app put aside while there was plenty takes the last changes. After that they wait until there is room again, and nothing breaks. */
async function brim(drafts) {
  const free = () => run(async () => Math.round((await window.Capacitor.Plugins.Kathrika.room()).free / 1e5) / 10);
  const fill = async (n) => { for (let i = 0; i < 6; i++) { const left = sh('df -k /data | tail -1').match(/\s(\d+)\s+\d+%/)[1] * 1024 - 1.5e6; if (left > 0) sh(`fallocate -l ${Math.round(left)} /data/local/tmp/full-${n}-${i} 2> /dev/null || true`); } return free(); };
  /** Gives the project a name, and waits for what the app says to that: a message, or its sign for work that is not saved. */
  const name = async (words, sign) => {
    await u.tap('.ed .title'); await until(() => !!document.querySelector('.box input')); await sleep(1500);
    await run((w) => { const i = document.querySelector('.box input'); i.value = w; i.dispatchEvent(new Event('input', { bubbles: true })); }, words);
    for (let i = 0; i < 4 && await run(() => !!document.querySelector('.box')); i++) await u.tap('.box .btn.pri'); // the phone's keyboard may just be coming up and move it
    const t0 = Date.now(); let r, says = '';
    do { r = await run(() => ({ title: document.querySelector('.ed .title')?.textContent, box: !!document.querySelector('.box'), waits: !!document.querySelector('.top .unk'), says: document.querySelector('.toast')?.textContent ?? '' })); says = r.says || says; if (sign ? r.waits : says) break; await sleep(400); } while (Date.now() - t0 < 15000);
    return { ...r, says: `${says || 'no message'}, after ${((Date.now() - t0) / 1000).toFixed(1)} s. On the screen it is called ${r.title}${r.box ? ' and the question is still there' : ''}, stored are ${await run(NAMES)}` };
  };
  await drafts(); await run(WATCH); // from here on the page writes down what touches it
  // Right after a start on a phone this full, one tap on the project was once without effect for twenty seconds. The app answers a tap within eight:
  // with the editor, or with its word that the project could not be read just now. That word is its right, and it is tapped once more, as the word
  // asks. A tap that came to the page as a click and brings neither is a failed step. One that never came as a click is the test's own, and is only said
  for (let i = 0; ; i++) {
    if (i && await run(() => !!document.querySelector('.ed .title'))) break; // the first tap has opened it after all
    await u.tap('.draft .dr-o');
    const got = await until(() => !!document.querySelector('.ed .title') || (/could not be opened/.test(document.querySelector('.toast')?.textContent ?? '') ? 'said' : false), undefined, i ? 40000 : 15000).catch(() => '');
    if (got === true) break;
    const shows = JSON.stringify(await run(SEEN).catch((x) => String(x.message).slice(0, 200))), clicked = await run(() => !!window.touched?.some(([what]) => what === 'click')).catch(() => false);
    if (i) throw new Error(`the project did not open in the editor, tapped twice. On the screen: ${shows}`);
    if (got === 'said' || clicked) check(got === 'said', 'a tap on a project opens it, or the app says that it could not', shows);
    else console.log('     the first tap on the project did not come to the page as a click, so it is tapped once more. On the screen:', shows);
    // the app's word stays for two seconds: it has to be gone before the next tap, or it would be taken for the answer to that one
    await until(() => !document.querySelector('.toast'), undefined, 6000).catch(() => {});
  }
  const a = await fill(1), one = await name('Into what was put aside'); await u.shot('brim');
  // Android may clear what apps can fetch again just then. Then the change fits without what was put aside, and nothing has to be said.
  // And a phone may be so slow with giving the room free that the app says first that nothing is saved yet. Then it has to save by itself soon after
  const aside = /almost full/.test(one.says), early = /not saved yet/.test(one.says), t0 = Date.now(), stored = async () => (await run(NAMES)).includes('Into what was put aside');
  let there = await stored();
  while (early && !there && Date.now() - t0 < 25000) { await sleep(500); there = await stored(); }
  const after = Math.round((Date.now() - t0) / 1000), waits = early ? await until(() => !document.querySelector('.top .unk'), undefined, 6000).then(() => false, () => true) : one.waits;
  check(!waits && (aside || there), aside ? 'without any room the last changes go into what was put aside' : early ? 'the last changes are saved by themselves soon after the app has said that they are not' : 'the last changes are saved all the same, because the phone had made room by itself', `${a} MB free, afterwards ${await free()} MB; the app says: ${one.says}${early ? `. They were ${there ? `saved ${after} s later` : `not saved ${after} s later`}` : ''}`);
  // the phone now clears what it can do without, so whatever becomes free is taken at once until the app has said something
  const taker = 'i=0; while [ -e /data/local/tmp/taking ]; do l=$(df -k /data | tail -1 | awk "{print \\$4}"); if [ "$l" -gt 1700 ]; then fallocate -l $(((l - 1500) * 1024)) /data/local/tmp/full-more-$i; i=$((i + 1)); fi; sleep 0.2; done';
  const b = await fill(2); sh(`touch /data/local/tmp/taking; nohup sh -c '${taker}' > /dev/null 2>&1 &`);
  const two = await name('Without any room', true), c = await free(); await u.shot('no-room');
  sh('rm -f /data/local/tmp/taking'); await sleep(600);
  const kept = !two.waits && two.says.split('stored are ')[1].includes('Without any room');
  check(two.waits || kept, kept ? 'after that they are still saved, because there was room again' : 'after that the app says that they are not saved yet', `${b} MB free, afterwards ${c} MB; the app says: ${two.says}`);
  sh('rm -f /data/local/tmp/full-*');
  const saved = await until(() => !document.querySelector('.top .unk'), undefined, 30000).then(() => true, () => false), n = await drafts(), l = await run(() => [...document.querySelectorAll('.draft')].map((x) => x.innerText.replace(/\s+/g, ' ')).join(' | '));
  check(saved && l.includes('Without any room'), 'and saves them by itself as soon as there is room', `${n} projects: ${l}`);
}
/** Gives the phone its room back, whatever became of the steps that took it. The loop that takes what becomes free has to end first. */
async function tidy() {
  try { sh('rm -f /data/local/tmp/taking; sleep 1; rm -f /data/local/tmp/full /data/local/tmp/full-*'); } catch (e) { console.log('     the files that fill the phone could not be removed:', String(e.message).slice(0, 200)); }
  await run(() => void indexedDB.deleteDatabase('ballast')).catch(() => {});
}
async function start() { sh(`am start -W -n ${APP}/.MainActivity`); await attach(); await until(() => !!document.querySelector('#app button')); await sleep(500); await aim(); }

const clip = join(out, 'clip.mp4');
// a voice says a sentence in it where this machine has one, and the step with captions from speech then wants words of it
if (makeClip(clip)) u.spoken = HEARD;
else if (process.env.VOICE === '1') { console.error('VOICE=1, and this machine has no voice (espeak-ng) for the clip'); process.exit(2); }
else console.log('     this machine has no voice (espeak-ng), so nobody talks in the clip and no words are looked for in its captions');
if (['small', 'none'].includes(process.env.ADS)) u.adsMeant = process.env.ADS;
if (process.env.ACCURATE === '1') u.accurate = true;
if (process.env.PACE === '1') u.pace = true;
if (process.env.SIDE === '1') u.side = true;
if (+sh('getprop ro.build.version.sdk') < 34) delete u.forget; // showing an app only some photos came with Android 14
u.frame = execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=480x854', '-frames:v', '1', '-c:v', 'libx264', '-profile:v', 'baseline', '-pix_fmt', 'yuv420p', '-f', 'h264', '-']).toString('base64');
sh('mkdir -p /sdcard/DCIM/Camera'); adb('push', clip, '/sdcard/DCIM/Camera/clip.mp4');
sh('content call --uri content://media/external/file --method scan_volume --arg external_primary > /dev/null 2>&1 || true');
// a file that is still being catalogued can be picked, but not read afterwards: its date is no longer the one that was handed over
const listed = () => sh('content query --uri content://media/external/video/media --projection _id:_display_name:_size:date_modified:duration:is_pending 2>&1 || true').split('\n').filter((x) => x.includes('clip.mp4')).join();
for (let i = 0, was = ''; i < 40; i++) { const now = listed(); if (now && now === was && !/duration=NULL|is_pending=1/.test(now)) { console.log('     the phone lists', now); break; } was = now; await sleep(1500); }
console.log(`${sh('getprop ro.product.model')}, Android ${sh('getprop ro.build.version.release')} (${sh('getprop ro.build.version.sdk')}), web view ${(lines('dumpsys webviewupdate', /Current WebView package/)[0] ?? '').replace(/.*: /, '')}, app ${(statSync(apk).size / 1e6).toFixed(1)} MB`);
// A simulated phone has no gallery of a phone maker, so the test brings one of its own. The app is to find it and ask it, as it would Samsung's or Xiaomi's
if (gallery) { adb('install', '-r', gallery); for (const p of ['READ_MEDIA_VIDEO', 'READ_MEDIA_IMAGES']) sh(`pm grant ${GALLERY} android.permission.${p}`); }
// which apps the phone has to pick a photo or a video from. The app asks the gallery that came with the phone when it finds one (Gallery.java)
console.log(`     photos can be picked from: ${lines("cmd package query-activities --brief -a android.intent.action.PICK -t 'image/*'", /\//).join(', ') || 'no app'}`);
adb('install', '-r', apk);
sh('logcat -c');
await calm();
await start();
await calm(60000);
// Stopped by hand in the middle of filling the phone, the files would stay and go on taking what becomes free
process.once('SIGINT', () => { try { sh('rm -f /data/local/tmp/taking; sleep 1; rm -f /data/local/tmp/full /data/local/tmp/full-*'); } catch { /* the phone is gone */ } process.exit(130); }); // as tidy(): the loop that takes what becomes free has to end first
try {
  await use(u);
  // Android itself knows a simulated phone by that mark, and adb calls them all emulator
  if (process.env.FULL === '1' || sh('getprop ro.boot.qemu') === '1' || /^emulator-/.test(adb('get-serialno').trim())) await full().finally(tidy);
  else console.log('     (a real phone is not filled to the brim, so whether the projects stay then was not tried. FULL=1 does it all the same)');
} catch (e) {
  stays(); // or nothing more can be asked
  check(false, 'every step can be taken', e.message.slice(0, 300)); await u.shot('stuck').catch(() => {}); console.log('     in front:', front());
  // the pictures are not always at hand, so the page says in words what it shows
  console.log('     on the screen:', JSON.stringify(await run(SEEN).catch((x) => String(x.message).slice(0, 200))));
}
// Other programs of the phone fall over as well: the one that reads the screen for this test, when the app is closed under it, Google's picker for photos, or the simulated phone's own
// video decoder. That is no crash of the app. Each one says who it is, by its name or by where it lies; the web view's own programs work for this app alone, and whoever does not say it
// counts as the app
const told = sh("logcat -d -b crash | head -600 || true").split('\n').filter((l) => l && !l.startsWith('---------')), pid = (l) => l.match(/^\S+ +\S+ +(\d+)/)?.[1], others = new Map();
for (const l of told) { const who = l.includes('FATAL EXCEPTION: UiAutomation') ? 'the reader of the screen' : /(?:Process: |>>> )([\w.:@/-]+)/.exec(l)?.[1]; if (who && !who.startsWith(APP) && !/webview/i.test(who)) others.set(pid(l), who); }
if (others.size) console.log('     fell over meanwhile:', [...others].map(([p, who]) => `${who} (${told.filter((l) => pid(l) === p).map((l) => l.replace(/^.*?: /, '')).slice(0, 4).join(' | ').slice(0, 300)})`).join('; '));
const crash = told.filter((l) => !others.has(pid(l))).slice(0, 60).join('\n'), ends = ended(6);
if (ends) console.log('     the phone has ended:\n' + ends);
check(!crash, 'the app never crashed', crash.slice(0, 3000));
// a recording that was stopped before the app had found a kind of film that this phone can write. The next one has to work, and the test asks for that
const early = errors.filter((e) => /nothing was filmed as/.test(e)), wrong = errors.filter((e) => !early.includes(e));
if (early.length) console.log('     stopped too early:', early.join(' | ').slice(0, 300));
check(!wrong.length, 'the page reported no errors', wrong.slice(0, 6).join(' || ').slice(0, 1500));
ws.close();
console.log(failures() ? `${failures()} step(s) went wrong` : 'All good on Android');
process.exit(failures() ? 1 : 0);
