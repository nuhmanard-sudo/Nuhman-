import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

const read = (file: string) => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n'); // a checkout on Windows has other line ends
/** Google's own number, in all of its test ads. */
const GOOGLES = '3940256099942544', APP = /^ca-app-pub-(\d{16})~\d{10}$/, AD = /^ca-app-pub-(\d{16})\/\d{10}$/;
const NAMES = ['ANDROID_APP', 'ANDROID_BANNER', 'ANDROID_FULL', 'IPHONE_APP', 'IPHONE_BANNER', 'IPHONE_FULL'];
/** The lines that say something, as both builds read them. */
const lines = read('ads.xcconfig').split('\n').map((l) => l.replace(/\/\/.*/, '').trim()).filter(Boolean).map((l) => l.split('=').map((x) => x.trim()));
const numbers = Object.fromEntries(lines) as Record<string, string>, maker = (n: string) => (APP.exec(n) ?? AD.exec(n))?.[1];

describe('the numbers of the ads in ads.xcconfig', () => {
  test('every number has its line, once', () => { expect(lines.map(([name]) => name)).toEqual(NAMES); expect(lines.every((l) => l.length === 2)).toBe(true); });
  test.each(NAMES)('%s is empty, or looks like a number from AdMob: an app with ~, an ad with /', (name) => { if (numbers[name]) expect(numbers[name]).toMatch(name.endsWith('_APP') ? APP : AD); });
  test.each(['ANDROID', 'IPHONE'])('%s: ads need the number of the app, all from the same account', (phone) => {
    const all = NAMES.filter((n) => n.startsWith(phone)).map((n) => numbers[n]).filter(Boolean);
    if (all.length) expect(numbers[`${phone}_APP`]).not.toBe('');
    expect(new Set(all.map(maker)).size).toBeLessThanOrEqual(1);
    expect(all.map(maker)).not.toContain(GOOGLES); // with test ads in the store nobody earns anything
  });
});

describe('what the two apps are built with', () => {
  /** All numbers of ads in a piece of a file. */
  const found = (s: string) => s.match(/ca-app-pub-\d+[~/]\d+/g) ?? [], block = (s: string, from: string, to: string) => { const a = s.indexOf(from); expect(a).toBeGreaterThan(0); return s.slice(a, s.indexOf(to, a)); };
  const gradle = read('android/app/build.gradle'), xcode = read('ios/App/App.xcodeproj/project.pbxproj'), manifest = read('android/app/src/main/AndroidManifest.xml'), plist = read('ios/App/App/Info.plist');

  test('nothing but Google\'s test ads stands in the code', () => {
    for (const file of [gradle, xcode]) { expect(found(file).length).toBeGreaterThan(2); for (const n of found(file)) expect(maker(n)).toBe(GOOGLES); }
    for (const file of [manifest, plist, read('android/app/src/main/java/app/kathrika/editor/AdsPlugin.java'), read('ios/App/App/AdsPlugin.swift')]) expect(found(file)).toEqual([]);
  });
  test('Android: test builds have test ads, the finished app has those from ads.xcconfig', () => {
    const [debug, release] = [block(gradle, 'debug {', '}'), block(gradle, 'release {', '}')];
    expect(found(debug)).toHaveLength(2); expect(debug).toContain('adsApp: googlesApp'); expect(debug).not.toContain('getProperty');
    expect(found(release)).toEqual([]); for (const n of NAMES.slice(0, 3)) expect(release).toContain(`ads.getProperty('${n}', '').trim()`); // a space behind a number must not reach the manifest
    expect(gradle).toContain("throw new GradleException('ads.xcconfig:"); // an ad without the number of its app stops the build
    for (const n of ['adsApp', 'adsBanner', 'adsFull']) expect(manifest).toContain(`android:value="\${${n}}"`);
  });
  test('iPhone: the same', () => {
    const sets = [...xcode.matchAll(/ADS_APP = "(.*)";\n\s*ADS_BANNER = "(.*)";\n\s*ADS_FULL = "(.*)";/g)].map((m) => m.slice(1));
    expect(sets).toHaveLength(2);
    const [debug, release] = sets;
    expect(debug.map(maker)).toEqual([GOOGLES, GOOGLES, GOOGLES]);
    expect(release).toEqual([`$(IPHONE_APP:default=${debug[0]})`, '$(IPHONE_BANNER)', '$(IPHONE_FULL)']); // Google's part does not start without any number at all
    for (const n of ['ADS_APP', 'ADS_BANNER', 'ADS_FULL']) expect(plist).toContain(`<string>$(${n})</string>`);
  });
  test('Android: a store build without ad numbers does not ask for the advertising ID', () => {
    expect(read('android/app/src/noads/AndroidManifest.xml')).toContain('<uses-permission android:name="com.google.android.gms.permission.AD_ID" tools:node="remove" />');
    expect(read('android/app/src/noads/AndroidManifest.xml')).toContain('<uses-permission android:name="android.permission.READ_BASIC_PHONE_STATE" tools:node="remove" />');
    expect(gradle).toContain("def noAds = !ads.getProperty('ANDROID_BANNER', '').trim() && !ads.getProperty('ANDROID_FULL', '').trim()");
    expect(gradle).toContain("if (noAds || noGallery) android.sourceSets.release.manifest.srcFile \"src/${noAds ? 'noads' : ''}${noGallery ? 'nogallery' : ''}/AndroidManifest.xml\"");
    expect(manifest).not.toContain('AD_ID'); // with numbers it comes from Google's library by itself
  });
  test('the numbers are written in plain letters: a space of another kind, as copying from a web page brings, would stay in a number', () => {
    // each one named with its line, because such a character cannot be seen
    const odd = read('ads.xcconfig').split('\n').flatMap((l, i) => [...l.replace(/\/\/.*/, '')].filter((c) => (c < ' ' && c !== '\t') || c > '~').map((c) => `line ${i + 1}: U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`));
    expect(odd).toEqual([]);
  });
  test('the number of the small ad may be left out: both phones tell the page, which keeps no room for one then', () => {
    expect(read('android/app/src/main/java/app/kathrika/editor/AdsPlugin.java')).toContain('.put("small", !number(BANNER).isEmpty())');
    expect(read('ios/App/App/AdsPlugin.swift')).toContain('"small": !number(Self.bannerKey).isEmpty');
  });
});
