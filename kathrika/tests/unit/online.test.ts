import { getEventListeners } from 'node:events';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MUSIC_CATS } from '@/data/audio/music';
import { creditText, mustName, parseMusic, readCommons, readOpenverse, type CommonsAnswer, type Credit } from '@/data/audio/online';
import { newMedia, newProject, newText, type Project, type TextItem } from '@/engine/model';
import { patch, settle } from '@/engine/ops';
import { fetchFile } from '@/platform';
import { creditsShown, showCredits } from '@/ui/online';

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

describe('naming the makers in the picture', () => {
  const credit = (title: string, by: string, lic = 'CC BY 4.0'): Credit => ({ title, by, lic, src: `https://x/${title}.mp3` }), a = credit('Carefree', 'Kevin MacLeod'), b = credit('Bell', 'Asha', 'CC BY 3.0'), texts = (p: Project) => p.layers.flatMap((i) => (i.kind === 'text' ? [i] : []));
  const film = settle(newProject({}), newProject({ main: [newMedia('scene:sunset', 10)], layers: [newText('"Hello", she said', 0, 2)] }));
  it('adds one text at the end', () => {
    const p = showCredits(film, [a]), t = texts(p)[1];
    expect([t.text, t.start, t.dur]).toEqual(['"Carefree" Kevin MacLeod, CC BY 4.0', 6, 4]);
    expect([creditsShown(film, [a]), creditsShown(p, [a]), creditsShown(p, [a, b])]).toEqual([false, true, false]);
  });
  it('changes that text when another song has come, where and as the person has made it', () => {
    const one = showCredits(film, [a]), id = texts(one)[1].id, mine = patch<TextItem>(one, id, (i) => ({ ...i, start: 3, tf: { ...i.tf, y: -0.3 }, style: { ...i.style, size: 5 } })), p = showCredits(mine, [a, b]), l = texts(p);
    expect(l.map((i) => i.text)).toEqual(['"Hello", she said', '"Carefree" Kevin MacLeod, CC BY 4.0\n"Bell" Asha, CC BY 3.0']);
    expect([l[1].id, l[1].start, l[1].style.size]).toEqual([id, 3, 5]);
    expect(l[1].tf.y).toBeCloseTo(-0.32);
    expect(showCredits(p, [b]).layers.length).toBe(2); // one song taken out again
  });
  it('does not count a text that is hidden, and shows it again', () => {
    const one = showCredits(film, [a]), id = texts(one)[1].id, hidden = patch<TextItem>(one, id, (i) => ({ ...i, off: true })), p = showCredits(hidden, [a]);
    expect([creditsShown(hidden, [a]), creditsShown(p, [a]), texts(p).length, texts(p)[1].id]).toEqual([false, true, 2, id]);
  });
  it('leaves alone what somebody has written with a name in it, and takes away the colours of words that are not there any more', () => {
    const own = newText('"Carefree" Kevin MacLeod, CC BY 4.0\nThank you for watching', 0, 2), p = showCredits({ ...film, layers: [own] }, [a]);
    expect(texts(p).map((i) => i.text)).toEqual([own.text, '"Carefree" Kevin MacLeod, CC BY 4.0']);
    const mark = patch<TextItem>(p, texts(p)[1].id, (i) => ({ ...i, marks: [{ a: 1, b: 9, c: '#ff0000' }] }));
    expect([texts(mark)[1].marks?.length, texts(showCredits(mark, [b]))[1].marks]).toEqual([1, undefined]);
  });
  it('leaves one of several that an older version laid over each other', () => {
    const l = '"Carefree" Kevin MacLeod, CC BY 4.0', p = { ...film, layers: [newText(l, 6, 4), newText(l + '\n"Bell" Asha, CC BY 3.0', 6, 4)] };
    expect(texts(showCredits(p, [a, b])).map((i) => i.text)).toEqual([l + '\n"Bell" Asha, CC BY 3.0']);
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

/**
 * A song in the phone apps, from a site that does not let pages read its files: the phone's own downloader fetches it, piece by piece. Its answers are played
 * here the way Capacitor hands them to the page (HttpRequestHandler.java): the status, the headers as they came, and the bytes in base64 with line breaks.
 */
describe('a file that the phone\'s own downloader fetches', () => {
  type Asked = { headers: { Range: string } };
  type Answer = { status: number; headers: Record<string, string>; data: string };
  const file = Uint8Array.from({ length: 300000 }, (_, i) => (i * 7 + (i >> 9)) & 255), STEP = 2 << 20, own = fetch;
  const b64 = (b: Uint8Array) => Buffer.from(b).toString('base64').replace(/(.{76})/g, '$1\n');
  /** The piece that was asked for, from a site that gives 64 KB at most at a time. `of`: how long it says the whole file is. */
  const piece = (o: Asked, of: number | string = file.length): Answer => { const from = +/bytes=(\d+)-/.exec(o.headers.Range)![1], part = file.subarray(from, from + 65536); return { status: 206, headers: { 'Content-Type': 'application/octet-stream', 'Content-Range': `bytes ${from}-${from + part.length - 1}/${of}` }, data: b64(part) }; };
  const whole = (): Answer => ({ status: 200, headers: { 'content-type': 'audio/mpeg' }, data: b64(file) });
  /** A phone app whose downloader answers like this: `n` counts its requests. The page's own request is refused, as for a site that gives pages no permission. Returns what was asked for. */
  function phone(answer: (o: Asked, n: number) => Answer | Promise<Answer>) {
    const asked: string[] = [];
    vi.stubGlobal('fetch', (url: string) => (url.startsWith('data:') ? own(url) : Promise.reject(new TypeError('Failed to fetch'))));
    vi.stubGlobal('window', { Capacitor: { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: { CapacitorHttp: { get: async (o: Asked) => answer(o, asked.push(o.headers.Range)) } } } });
    return asked;
  }
  /** What comes of it: the file, something else, or why nothing. */
  const come = (stop = new AbortController(), tell = (_: number) => {}) => fetchFile('https://incompetech.com/song.mp3', tell, stop.signal).then(async (b) => (Buffer.from(await b.arrayBuffer()).equals(Buffer.from(file)) ? `the file, ${b.type}` : `${b.size} other bytes`), (e: Error) => e.message || e.name);
  const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
  afterEach(() => { vi.unstubAllGlobals(); });

  it('is put together from its pieces, every byte once', async () => {
    const asked = phone((o) => piece(o)), told: number[] = [], stop = new AbortController();
    expect(await come(stop, (part) => told.push(part))).toBe('the file, application/octet-stream');
    expect(asked).toEqual([0, 1, 2, 3, 4].map((i) => `bytes=${i * 65536}-${i * 65536 + STEP - 1}`));
    expect(told.at(-1)).toBe(1);
    // nothing of it stays on the stop signal: what stays there keeps every answer of the downloader in memory, as long as the signal lives
    expect(getEventListeners(stop.signal, 'abort').length).toBe(0);
  });
  it('is the whole file when a site sends that, also after pieces of it', async () => {
    phone(whole); expect(await come()).toBe('the file, audio/mpeg');
    phone((o, n) => (n < 3 ? piece(o) : whole())); expect(await come()).toBe('the file, application/octet-stream');
  });
  it('is not kept when the pieces do not make up one whole file', async () => {
    const odd: [string, (o: Asked, n: number) => Answer][] = [
      ['the length is not known', (o) => piece(o, '*')], ['no word about the piece', (o) => ({ ...piece(o), headers: {} })], ['the first piece again and again', () => piece({ headers: { Range: 'bytes=0-' } })],
      ['an empty piece', (o, n) => (n < 3 ? piece(o) : { ...piece(o), data: '' })], ['more bytes than the file is said to have', (o) => piece(o, 70000)],
      ['another file from the third piece on', (o, n) => (n < 3 ? piece(o) : { ...piece(o, file.length + 9), data: b64(new Uint8Array(65536)) })],
      // each of these three is refused by a check of its own: where a piece begins, a total that changes, and an answer that is no file at all
      ['the third piece in place of the second', (o, n) => piece(n === 2 ? { headers: { Range: 'bytes=131072-' } } : o)],
      ['a file that ends where the third piece ends', (o, n) => (n < 3 ? piece(o) : piece(o, 196608))],
      ['a redirect that was not followed', () => ({ status: 302, headers: {}, data: '' })],
    ];
    for (const [what, answer] of odd) { phone(answer); expect(await come(), what).toBe('gone'); }
  });
  it('says why when the site does not have it, or the network goes away in the middle', async () => {
    phone((o) => ({ ...piece(o), status: 404 })); expect(await come()).toBe('gone');
    phone((o, n) => { if (n > 2) throw new Error('Unable to resolve host'); return piece(o); }); expect(await come()).toBe('no-net');
  });
  it('stops at once while a piece is on its way, whatever becomes of that piece', async () => {
    for (const fails of [false, true]) {
      const stop = new AbortController();
      let arrive = () => {};
      const asked = phone((o) => new Promise<Answer>((ok, no) => { arrive = () => (fails ? no(new Error('Unable to resolve host')) : ok(piece(o))); })), end = come(stop);
      await wait(20); stop.abort();
      expect(await Promise.race([end, wait(500).then(() => 'still waiting')])).toBe('AbortError');
      arrive(); await wait(20);
      expect(asked.length).toBe(1);
    }
  });
  it('asks for no further piece once it was stopped', async () => {
    const stop = new AbortController(), asked = phone((o) => piece(o));
    expect(await come(stop, () => stop.abort())).toBe('AbortError');
    expect(asked.length).toBe(1);
  });
});
