import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

const read = (f: string) => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
/** What a manifest asks the phone for, with what else stands there. */
const asks = (f: string) => [...read(f).matchAll(/<uses-permission android:name="([\w.]+)"([^>]*)\/>/g)].map(([, name, more]) => ({ name: name.replace(/^android\.permission\./, ''), more: more.trim() }));
const GALLERY = ['READ_MEDIA_IMAGES', 'READ_MEDIA_VIDEO', 'READ_MEDIA_VISUAL_USER_SELECTED', 'READ_EXTERNAL_STORAGE'];

describe("the app's own gallery on Android", () => {
  test('the app asks for photos and videos the way each Android wants it', () => {
    const l = asks('android/app/src/main/AndroidManifest.xml').filter((x) => GALLERY.includes(x.name));
    expect(l.map((x) => x.name)).toEqual(GALLERY);
    // the old right to all files ends with Android 12: later ones would show it in the store as a right to everything
    expect(l.map((x) => x.more)).toEqual(['', '', '', 'android:maxSdkVersion="32"']);
    // and nothing asks to change or delete anybody's photos, nor for the places where they were taken
    expect(asks('android/app/src/main/AndroidManifest.xml').map((x) => x.name).filter((n) => /MANAGE|MEDIA_LOCATION|WRITE_MEDIA/.test(n))).toEqual([]);
  });
  test('a build without it asks for none of that, with ads and without', () => {
    const out = (f: string) => asks(f).map((x) => { expect(x.more).toBe('tools:node="remove"'); return x.name; });
    const ads = out('android/app/src/noads/AndroidManifest.xml');
    expect(out('android/app/src/nogallery/AndroidManifest.xml')).toEqual(GALLERY);
    expect(out('android/app/src/noadsnogallery/AndroidManifest.xml')).toEqual([...ads, ...GALLERY]);
    expect(ads.length).toBe(2);
    expect(read('android/app/build.gradle')).toContain("def noGallery = (project.findProperty('kathrika.gallery') ?: 'true').toString().trim() == 'false'");
    expect(read('android/gradle.properties')).toMatch(/^kathrika\.gallery=(true|false)$/m);
  });
  test('the page and the phone use the same words', () => {
    const page = read('src/ui/files.ts'), phone = read('android/app/src/main/java/app/kathrika/editor/Gallery.java');
    for (const word of ['.files', '.picker', '.here-']) { expect(phone).toContain(`"${word}"`); expect(page).toContain(`,${word}`); }
    const bridge = read('src/platform/index.ts'), plugin = read('android/app/src/main/java/app/kathrika/editor/PhotosPlugin.java');
    for (const name of ['access', 'ask', 'settings', 'list', 'folders', 'small', 'large']) { expect(plugin).toMatch(new RegExp(`@PluginMethod\\s+public void ${name}\\(PluginCall call\\)`)); expect(bridge).toMatch(new RegExp(`\\b${name}\\(`)); }
    expect(plugin).toContain('name = "KathrikaPhotos"'); expect(bridge).toContain('Plugins.KathrikaPhotos');
    expect(read('android/app/src/main/java/app/kathrika/editor/MainActivity.java')).toContain('registerPlugin(PhotosPlugin.class);');
  });
});
