import { describe, expect, it } from 'vitest';
import { fromLegacyText, toLegacyText } from '@/ml/legacy';
import { parseCues, readText, toSrt } from '@/lib/cues';

const got = (s: string) => parseCues(s).map((c) => [+c.start.toFixed(2), +c.end.toFixed(2), c.text]);

describe('caption files', () => {
  it('SRT and VTT, with formatting, Windows line ends and hours left out', () => {
    expect(got('\uFEFF1\r\n00:00:01,500 --> 00:00:03,000\r\n<i>കേരളം</i>\r\nരണ്ടാം വരി\r\n\r\n2\r\n01:00:04,000 --> 01:00:05,250\r\n{\\an8}Two\r\n')).toEqual([[1.5, 3, 'കേരളം\nരണ്ടാം വരി'], [3604, 3605.25, 'Two']]);
    expect(got('WEBVTT\n\n00:01.000 --> 00:02.500 align:start\n<c.red>One</c>\n\nid-7\n00:03.000 --> 00:04.000\nTwo')).toEqual([[1, 2.5, 'One'], [3, 4, 'Two']]);
  });
  it('LRC: a line lasts until the next, and can come more than once', () => {
    expect(got('[ar:Someone]\n[00:10.00]Second\n[00:01.50][00:20.00]Chorus')).toEqual([[1.5, 9.5, 'Chorus'], [10, 18, 'Second'], [20, 24, 'Chorus']]);
  });
  it('ASS: columns as the file names them, commas in the words, no drawings', () => {
    const ass = `[Script Info]\nTitle: x\n\n[V4+ Styles]\nFormat: Name, Fontname\nStyle: Default,Arial\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:05.00,0:00:06.50,Default,,0,0,0,,{\\pos(10,20)\\b1}വരൂ, പോകാം{\\b0}\\Nനമുക്ക്
Dialogue: 0,0:00:01.25,0:00:02.00,Default,,0,0,0,,First\\hone
Comment: 0,0:00:03.00,0:00:04.00,Default,,0,0,0,,not this
Dialogue: 0,0:00:07.00,0:00:08.00,Default,,0,0,0,,{\\p1}m 0 0 l 10 0{\\p0}\n`;
    expect(got(ass)).toEqual([[1.25, 2, 'First one'], [5, 6.5, 'വരൂ, പോകാം\nനമുക്ക്']]);
    expect(got('[Events]\nFormat: Marked, Start, End, Text\nDialogue: Marked=0,0:00:01.00,0:00:02.00,a, b')).toEqual([[1, 2, 'a, b']]);
  });
  it('what it writes it can read again', () => {
    const s = toSrt([{ start: 0.5, dur: 1.234, text: 'ഒന്ന്\nരണ്ട്' }, { start: 3725.04, dur: 2, text: '3 പേർ' }]);
    expect(s.startsWith('1\n00:00:00,500 --> 00:00:01,734\n')).toBe(true); expect(s).toContain('01:02:05,040 --> 01:02:07,040');
    expect(got(s)).toEqual([[0.5, 1.73, 'ഒന്ന്\nരണ്ട്'], [3725.04, 3727.04, '3 പേർ']]);
  });
  it('are read however their letters are stored', async () => {
    const s = '1\r\n00:00:01,500 --> 00:00:03,000\r\nകേരളം മനോഹരം\r\n\r\n2\r\n00:00:04,000 --> 00:00:05,000\r\nنعم é\r\n', two = (big: boolean, mark: boolean) => { const b = new DataView(new ArrayBuffer(s.length * 2 + (mark ? 2 : 0))); [...(mark ? '\uFEFF' : '') + s].forEach((c, i) => b.setUint16(i * 2, c.charCodeAt(0), !big)); return b; };
    for (const f of [s, '\uFEFF' + s, two(false, true), two(true, true), two(false, false), two(true, false)]) expect(await readText(new Blob([f as BlobPart]))).toBe(s);
    // one byte for every letter, as the fonts of FML code need it; and a file in which only a few letters are broken is not taken for one
    const line = toLegacyText('കേരളത്തിന്റെ സ്വന്തം ഓണപ്പാട്ട്'), old = Uint8Array.from([...`[00:01.00]${line}`].map((c) => c.charCodeAt(0)));
    expect(old.some((c) => c > 127)).toBe(true);
    expect(await readText(new Blob([old]))).toBe(`[00:01.00]${line}`);
    expect(await readText(new Blob([new TextEncoder().encode('കേരളം').slice(0, -1)]))).toBe('കേരള\uFFFD');
    expect(await readText(new Blob([]))).toBe('');
    // a mark at the beginning is enough: letters alone have no empty bytes
    expect(await readText(new Blob([Uint8Array.from([0xff, 0xfe, ...[...'കേരളം'].flatMap((c) => [c.charCodeAt(0) & 255, c.charCodeAt(0) >> 8])])]))).toBe('കേരളം');
  });
  it('a photo, a film, a song or a Word document that was chosen by mistake is no text', async () => {
    let seed = 7; const noise = (n: number, zeros = 0) => Array.from({ length: n }, () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31 < zeros ? 0 : (seed >> 12) & 255)), word = (s: string) => [...s].map((c) => c.charCodeAt(0)), none = async (...b: number[]) => readText(new Blob([Uint8Array.from(b)]));
    expect(await none(0xff, 0xd8, 0xff, 0xe0, 0, 16, ...word('JFIF'), 0, 1, 1, ...noise(30000))).toBeUndefined();
    expect(await none(0, 0, 0, 0x18, ...word('ftypmp42'), 0, 0, 0, 0, ...word('mp42isom'), ...noise(3000, 0.6), ...noise(30000))).toBeUndefined(); // looks like two bytes a letter
    expect(await none(...word('ID3'), 3, 0, 0, 0, 0, 0, 0, ...noise(8000), 0xff, 0xfb, 0x90, 0x64, ...noise(8000))).toBeUndefined();
    expect(await none(0x50, 0x4b, 3, 4, 20, 0, 6, 0, 8, 0, 0, 0, 0x21, 0, ...noise(400, 0.1), ...noise(9000))).toBeUndefined();
    expect(await none(...word('%PDF-1.7\n1 0 obj\n<</Type/Catalog/Pages 2 0 R/Lang(ml-IN)>>\nendobj\nstream\n'.repeat(20)), ...noise(20000))).toBeUndefined();
    let read = 0; for (const size of [2e9, 5e6]) expect(await readText({ size, arrayBuffer: async () => { read++; return new ArrayBuffer(0); } } as Blob)).toBeUndefined(); expect(read).toBe(0); // a film of 2 GB does not even come into the memory
    // some have hardly an odd sign in them, and are known by how they begin: a picture of one colour, a PDF full of words, a quiet sound, a tune
    const calm = (n: number) => Array.from({ length: n }, (_, i) => 0x80 + (i % 3)), long = (n: number) => [n & 255, (n >> 8) & 255, 0, 0];
    expect(await none(0xff, 0xd8, 0xff, 0xe0, 0, 16, ...word('JFIF'), 0, 1, 1, ...Array(9000).fill(0x28))).toBeUndefined(); expect(await none(...word('%PDF-1.4\n1 0 obj\n<</Type/Page>>\nBT (Lyrics of a song) Tj ET\n'.repeat(60)))).toBeUndefined();
    expect(await none(...word('BM'), ...long(9000), 0, 0, 0, 0, 54, 0, 0, 0, ...Array(9000).fill(255))).toBeUndefined(); expect(await none(...word('MThd'), 0, 0, 0, 6, 0, 1, ...word('words '.repeat(500)))).toBeUndefined();
    for (const kind of ['WAVE', 'AVI ']) expect(await none(...word('RIFF'), ...long(9000), ...word(kind), ...word('fmt '), ...calm(9000)), kind).toBeUndefined();
    for (const mark of [[...word('II*'), 0], [...word('MM'), 0, ...word('*')]]) expect(await none(...mark, ...calm(9000))).toBeUndefined();
    for (const s of ['BMW, Benz, Audi\n[00:01.00]BM', 'RIFF of the guitar', 'II* a note', 'MM*', '%PDF is a word as well']) expect(await readText(new Blob([s]))).toBe(s);
    // what old programs leave in a text is no reason to refuse it
    for (const s of ['hello\x1a', '\f1\r\n00:00:01,000 --> 00:00:02,000\r\nകേരളം\r\n\0', 'കേ\uFFFDരളം', '\uF061\uF062\uF063 symbols of Word', '🫩🪉 new faces']) expect(await readText(new Blob([s]))).toBe(s);
  });
  it('FML code keeps its brackets, which are letters', () => {
    const words = 'പ്രധാനപ്പെട്ട ധനം', code = toLegacyText(words);
    expect(code).toMatch(/[[\]{}]/);
    // marks of today's programs beside it are none: where a line stands, who says it, its colour, when each word is sung
    const srt = (s: string) => `1\n00:00:01,000 --> 00:00:02,000\n${s}\n`, [first, ...rest] = code.split(' ');
    for (const s of [srt(`<i>${code}</i>`), srt(`{\\an8}<v Ravi>${code}`), srt(`<c.yellow>${code}</c>`), `[00:01.00]${code}`, `[00:01.00]<00:01.00>${first} <00:01.50>${rest.join(' ')}`]) expect(parseCues(s, true).map((c) => fromLegacyText(c.text)), s).toEqual([words]);
  });
  it('plain words are no captions', () => { expect(got('hello\nthere')).toEqual([]); });
});
