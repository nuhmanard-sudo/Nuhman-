#!/usr/bin/env node
/**
 * Starts the Android app on a phone with Android 8, the oldest that it can be installed on, and looks whether it stays open. Code that names something only newer
 * phones know closes it there at the start, and no newer phone shows that. A simulated phone of that age has a web view of 2018, in which no editor runs, and no
 * Play Store to renew it. So the app has to say on its page what to do.
 * Run: node tests/phones/oldest.mjs <folder for pictures> <app.apk> [another.apk …]     Needs adb. The phone's screen must be on and unlocked.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const [out, ...apks] = process.argv.slice(2), APP = 'app.kathrika.editor';
if (!apks.length) { console.error('node tests/phones/oldest.mjs <folder> <app.apk> [another.apk …]'); process.exit(2); }
mkdirSync(out, { recursive: true });
const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', maxBuffer: 1 << 28, timeout: 180000 }), sh = (c) => adb('shell', c).trim(), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** What the app says there. The program that shows its page is Chrome itself on many phones of that age. */
const OLD = /needs a newer version of "(?:Chrome|Android System WebView)" on this phone/;
let failed = 0;
const check = (ok, what, extra = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${extra ? `  (${extra})` : ''}`); };
/** All words on the screen, also those of the page inside the app. What has a " in it stands between two of the other kind. */
const words = () => { sh('rm -f /sdcard/screen.xml; uiautomator dump /sdcard/screen.xml > /dev/null 2>&1 || true'); return [...sh('cat /sdcard/screen.xml 2> /dev/null || true').matchAll(/ (?:text|content-desc)=(?:"([^"]+)"|'([^']+)')/g)].map((m) => m[1] ?? m[2]).join(' | '); };

console.log(`     Android ${sh('getprop ro.build.version.release')}, web view: ${sh("dumpsys package com.google.android.webview com.android.webview com.android.chrome 2> /dev/null | grep -m1 versionName || true") || 'unknown'}`);
for (const apk of apks) {
  const name = basename(apk, '.apk');
  try { adb('uninstall', APP); } catch { /* it was not there */ }
  adb('install', apk);
  for (const time of ['the first time', 'and once more']) { // by then it has files of its own
    const from = sh("date '+%m-%d %H:%M:%S.000'"); // such an old phone does not let its log be emptied
    sh(`am force-stop ${APP}; am start -W -n ${APP}/.MainActivity`);
    let says = '';
    for (let i = 0; i < 20 && !OLD.test(says); i++) { await sleep(2000); says = words(); }
    const lives = sh(`pidof ${APP} || true`), why = sh(`logcat -d -T '${from}' 2> /dev/null | grep -A 14 'FATAL EXCEPTION' | cut -c1-240 || true`), fell = why.includes(APP) ? why : '';
    writeFileSync(join(out, `${name}-${time === 'and once more' ? 2 : 1}.png`), execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 28, timeout: 60000, killSignal: 'SIGKILL' }));
    check(lives && !fell, `${name}, ${time}: the app stays open`, fell || says.slice(0, 200));
    const right = OLD.test(says);
    check(right, 'and says what the phone needs for it', says.slice(0, 300) || 'nothing is on the screen');
    if (!right) console.log(sh('wm size; wm density; cat /sdcard/screen.xml 2> /dev/null || true').replaceAll('><', '>\n<').split('\n').map((l) => l.replace(/ (?:\w|-)+="(?:false|true|)"/g, '').slice(0, 300)).join('\n'));
  }
}
console.log(failed ? `${failed} step(s) went wrong` : 'all steps went well');
process.exit(failed ? 1 : 0);
