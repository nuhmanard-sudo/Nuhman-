import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MUSIC_CATS } from '@/data/audio/music';
import { creditText, mustName, parseMusic, readCommons, readOpenverse, type CommonsAnswer } from '@/data/audio/online';

describe('music by Kevin MacLeod', () => {
  const list = parseMusic(readFileSync(new URL('../../public/data/incompetech.txt', import.meta.url), 'utf8'));
  it('is a complete list with groups the Music tab knows', () => {
    const cats = new Set(MUSIC_CATS.map((c) => c[0]));
    expect(list.length).toBeGreaterThan(1400);
    expect(new Set(list.map((w) => w.id)).size).toBe(list.length);
    expect(new Set(list.map((w) => w.name)).size).toBe(list.length);
    expect(list.filter((w) => !w.name || !w.cats?.length || w.cats.some((c) => !cats.has(c)) || !/isrc=\w{8,}$/.test(w.credit.page!)).map((w) => w.name)).toEqual([]);
    expect(MUSIC_CATS.filter((c) => c[0] !== 'kerala' && c[0] !== 'devotional' && c[0] !== 'travel' && !list.some((w) => w.cats!.includes(c[0])))).toEqual([]);
  });
  it('is named the way its owner asks for', () => {
    expect(creditText(list.find((w) => w.name === 'Carefree')!.credit)).toBe('"Carefree" Kevin MacLeod (incompetech.com)\nLicensed under Creative Commons: By Attribution 4.0 License\nhttp://creativecommons.org/licenses/by/4.0/');
  });
});

describe('searching for free works', () => {
  const page = (title: string, License: string, over = {}): NonNullable<NonNullable<CommonsAnswer['query']>['pages']>[number] => ({ title: `File:${title}`, videoinfo: [{ url: `https://x/${title}`, descriptionurl: `https://c/${title}`, duration: 20, mime: 'application/ogg', derivatives: [{ src: `//x/${title}.mp3`, type: 'audio/mpeg' }], extmetadata: { License: { value: License }, LicenseShortName: { value: License.toUpperCase() }, Artist: { value: '<a href="/u">Asha &amp; <b>Co</b></a>' } }, ...over }] });
  it('offers only what may be used in every video', () => {
    const r = readCommons({ continue: { gsroffset: 50 }, query: { pages: [page('Bell_one.ogg', 'cc-by-3.0'), page('Two.ogg', 'cc0'), page('Old.ogg', 'pd'), page('Shared.ogg', 'cc-by-sa-4.0'), page('Not for money.ogg', 'cc-by-nc-4.0'), page('Fixed.ogg', 'cc-by-nd-4.0'), page('Unknown.ogg', 'gfdl')] } });
    expect(r.works.map((w) => w.name)).toEqual(['Bell one', 'Two', 'Old']);
    expect(r.next).toBe(50);
    expect(r.works[0]).toMatchObject({ url: 'https://x/Bell_one.ogg.mp3', dur: 20, credit: { by: 'Asha & Co', lic: 'CC-BY-3.0', page: 'https://c/Bell_one.ogg' } });
    expect(r.works.map((w) => mustName(w.credit))).toEqual([true, false, false]);
  });
  it('leaves out single spoken words, and what no phone can play', () => {
    const r = readCommons({ query: { pages: [page('En-us-bell.ogg', 'cc0', { duration: 1.2 }), page('LL-Q36236 (mal)-Vis M-മണി.wav', 'cc-by-4.0', { duration: 0.9 }), page('Song.mid', 'cc0', { mime: 'audio/midi', derivatives: [] }), page('Bell.ogg', 'cc0', { duration: 1 })] } });
    expect(r.works.map((w) => w.name)).toEqual(['Bell']);
    expect(readCommons({}).works).toEqual([]); // nothing found at all
  });
  it('reads answers from Openverse', () => {
    const r = readOpenverse({ page: 1, page_count: 3, results: [
      { id: 'a', title: 'River.wav', url: 'https://f/a.mp3', creator: 'one', license: 'by', license_version: '3.0', license_url: 'https://l/3', foreign_landing_url: 'https://f/a', duration: 5400 },
      { id: 'b', title: 'Sea', url: 'https://f/b.mp3', license: 'cc0', license_version: '1.0', duration: null }, { id: 'c', title: 'No', url: 'https://f/c.mp3', license: 'by-nc' }] });
    expect(r.next).toBe(2);
    expect(r.works.map((w) => [w.name, w.dur, w.credit.by, w.credit.lic, mustName(w.credit)])).toEqual([['River', 5.4, 'one', 'CC BY 3.0', true], ['Sea', undefined, 'Unknown', 'CC0 1.0', false]]);
    expect(creditText(r.works[0].credit)).toBe('"River" by one, edited\nhttps://f/a\nLicensed under CC BY 3.0 https://l/3');
  });
});
