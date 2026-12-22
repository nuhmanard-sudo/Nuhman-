import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EVERY_LANG, LANGS, REGIONS } from '@/data/langs';
import bundled from '@/data/fonts.gen.json';
import { fonts, helperFor, helpersOf, useFont } from '@/engine/text/fonts';
import { groupIn, needsOf, SCRIPTS, writable, type ScriptId } from '@/engine/text/scripts';
import { hasRtl } from '@/engine/text/bidi';
import { addLang, dropLang, fontsFor, langOf, missing, setOwnLang, tabs, writtenIn } from '@/ui/langs';
import { prefs, setPref } from '@/ui/state';

const needs = (s: string) => Object.fromEntries(needsOf(s));
const helper = (font: string, text: string) => helpersOf(font, needsOf(text));

describe('writings', () => {
  it('leaves Malayalam, English, digits and emojis alone', () => { for (const s of ['എന്റെ കേരളം 2025!', 'Hello — world…', '₹ 500 ❤️🎉 “ok”', 'ന്‍', '।', '']) expect(needsOf(s).size, s).toBe(0); });
  it('tells what a font has to be able to write, the most demanding first', () => {
    expect(needs('नमस्ते')).toEqual({ deva: ['deva'] });
    expect(needs('مرحبا')).toEqual({ ar: ['ar'] });
    expect(needs('ٹھیک ہے')).toEqual({ ar: ['urd', 'fas', 'ar'] });
    expect(needs('Привіт')).toEqual({ cyrl: ['ukr', 'cyrl'] });
    expect(needs('Łódź café')).toEqual({ latin: ['latx', 'west'] });
    expect(Object.keys(needs('മഴ தமிழ் ไทย'))).toEqual(['taml', 'thai']);
  });
  it('finds the writing of a single word', () => {
    const n = needsOf('café мир Hello');
    expect([groupIn('café', n), groupIn('мир', n), groupIn('Hello', n)]).toEqual(['latin', 'cyrl', undefined]);
  });
  it('has sample words that the letters of each writing cover', () => {
    for (const [id, s] of Object.entries(SCRIPTS)) if (!['ml', 'latin'].includes(id)) expect(new RegExp(`[${s.re}]`, 'u').test(s.say), id).toBe(true);
  });
  it('sees from the letters of a font what it can write', () => {
    const latin = new Set([...SCRIPTS.latin.test, ...SCRIPTS.taml.test.slice(0, -2)].map((c) => c.codePointAt(0)!));
    expect(writable((c) => latin.has(c))).toEqual(['latin']);
    expect(writable((c) => latin.has(c), 0.85)).toEqual(['latin', 'taml']);
  });
});

describe('fonts for every writing', () => {
  it('has at least 35 fonts each for Malayalam, English and Arabic', () => { for (const s of ['ml', 'latin', 'ar']) expect(bundled.filter((f) => f.script === s).length, s).toBeGreaterThanOrEqual(35); });
  it('has a font for every language in the list', () => { for (const l of EVERY_LANG) expect(fontsFor({ id: l.id, name: l.own, say: l.say, need: l.need }).length, l.en).toBeGreaterThan(0); });
  it('shows each language with letters that its fonts have', () => {
    for (const l of EVERY_LANG) if (l.say && l.need !== 'ml') for (const n of [...needsOf(l.say).values()].flat()) expect(fontsFor({ id: l.id, name: l.own, say: l.say, need: l.need })[0].can.has(n), `${l.en}: ${n}`).toBe(true);
  });
  it('helps with a font of the same kind, and only where it is needed', () => {
    expect(helper('manjari', 'हिन्दी')).toEqual(['noto-deva']);
    expect(helper('poppins', 'हिन्दी')).toEqual([]);
    expect(helper('chilanka', 'محبت')).toEqual(['aref-ruqaa']);
    expect(helper('chilanka', 'ٹھیک ہے')).toEqual(['noto-nastaliq']);
    expect(helper('tajawal', 'ٹھیک ہے')).toEqual(['cairo']);
    expect(helper('bangers', 'Привет')).toEqual(['oswald']);
    expect(fonts.get(helper('rachana', 'தமிழ்')[0])!.tag).toBe('book');
    expect(helper('manjari', '안녕 你好')).toEqual([]);
  });
  it('finds a helper that can write everything, for each font and writing', () => {
    for (const f of fonts.values()) for (const s of Object.keys(SCRIPTS) as ScriptId[]) {
      if (['ml', 'latin', 'kore', 'jpan', 'hans', 'hant'].includes(s)) continue;
      for (const [g, n] of needsOf(SCRIPTS[s].say)) { const h = helperFor(f, g, n); if (h) expect(n.every((x) => fonts.get(h)!.can.has(x)), `${f.id} ${s} ${h}`).toBe(true); }
    }
  });
});

describe('css', () => {
  beforeEach(() => { vi.stubGlobal('document', { baseURI: 'http://x/', fonts: new Set() }); vi.stubGlobal('FontFace', class { load() { return new Promise(() => {}); } }); });
  it('puts a helper for whole words first, one for single letters behind', () => {
    expect(useFont('anton', 400, false, 20, 'noto-deva').css).toMatch(/^400 20px "k-noto-deva","k-anton",/);
    expect(useFont('anton', 400, false, 20, 'poppins', false).css).toMatch(/^400 20px "k-anton","k-poppins","k-tnjoy","k-manjari"/);
    expect(useFont('anton', 400, false, 20).css).toMatch(/^400 20px "k-anton","k-tnjoy","k-manjari","k-poppins"/);
    expect(useFont('phone', 400, false, 20).css).toMatch(/^400 20px system-ui,/);
  });
});

describe('languages people add', () => {
  beforeEach(() => setPref({ langs: [], ownLangs: [] }));
  it('has every language once, with a name in both languages', () => {
    expect(new Set(EVERY_LANG.map((l) => l.id)).size).toBe(EVERY_LANG.length);
    for (const l of EVERY_LANG) { expect(l.en && l.own, l.id).toBeTruthy(); expect(/^[\u0D00-\u0D7F\u200C\s()]+$/.test(l.ml), l.ml).toBe(true); }
    expect(REGIONS.map((r) => r[0]).sort()).toEqual(Object.keys(LANGS).sort());
  });
  it('are written the way their names say', () => { for (const l of EVERY_LANG) expect(writtenIn(l.own, l.need), l.en).toBe(true); });
  it('stand beside the three that are always there', () => {
    addLang('hi'); addLang('ta'); addLang('hi');
    expect(tabs.value.map((x) => x.id)).toEqual(['ml', 'en', 'ar', 'hi', 'ta']);
    dropLang('hi'); expect(prefs.value.langs).toEqual(['ta']);
  });
  it('are offered when a text is written in one of them', () => {
    expect(missing('मेरा भारत')?.id).toBe('hi'); addLang('mr'); expect(missing('मेरा भारत')).toBeNull();
    expect(missing('السلام عليكم')).toBeNull(); expect(missing('ٹھیک ہے')?.id).toBe('ur');
    expect(missing('こんにちは')?.id).toBe('ja'); expect(missing('你好')?.id).toBe('zh');
    expect(missing('café')).toBeNull(); expect(missing('മഴ rain')).toBeNull();
  });
  it('shows Nastaliq first for Urdu', () => { addLang('ur'); expect(fontsFor(tabs.value.at(-1)!).slice(0, 2).map((f) => f.id)).toEqual(['noto-nastaliq', 'gulzar']); });
  it('opens the fonts in the language of the text', () => {
    const f = (id: string) => fonts.get(id);
    expect([langOf('മഴ', f('anton')), langOf('Rain', f('manjari')), langOf('مطر'), langOf('123', f('anton')), langOf('123', f('manjari'))]).toEqual(['ml', 'en', 'ar', 'en', 'ml']);
    addLang('ur'); addLang('tr'); expect([langOf('ٹھیک ہے'), langOf('مطر'), langOf('Yağmur')]).toEqual(['ur', 'ar', 'tr']);
  });
  it('can also be one that is not in the list', () => {
    setOwnLang({ id: 'own-1', name: 'Kodava', say: 'ಕೊಡವ', fonts: ['anek'] });
    const tab = tabs.value.at(-1)!; expect(tab.name).toBe('Kodava');
    expect(fontsFor(tab)[0].id).toBe('anek'); expect(fontsFor(tab).some((x) => x.id === 'noto-knda')).toBe(true);
    dropLang('own-1'); expect(tabs.value.length).toBe(3);
  });
  it('knows which of them run from right to left', () => { for (const id of ['ur', 'fa', 'he', 'syr', 'dv']) expect(hasRtl(EVERY_LANG.find((l) => l.id === id)!.own), id).toBe(true); });
});
