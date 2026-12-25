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
  it('FML code keeps its brackets, which are letters', () => {
    const words = 'പ്രധാനപ്പെട്ട ധനം', code = toLegacyText(words);
    expect(code).toMatch(/[[\]{}]/);
    // marks of today's programs beside it are none: where a line stands, who says it, its colour, when each word is sung
    const srt = (s: string) => `1\n00:00:01,000 --> 00:00:02,000\n${s}\n`, [first, ...rest] = code.split(' ');
    for (const s of [srt(`<i>${code}</i>`), srt(`{\\an8}<v Ravi>${code}`), srt(`<c.yellow>${code}</c>`), `[00:01.00]${code}`, `[00:01.00]<00:01.00>${first} <00:01.50>${rest.join(' ')}`]) expect(parseCues(s, true).map((c) => fromLegacyText(c.text)), s).toEqual([words]);
  });
  it('plain words are no captions', () => { expect(got('hello\nthere')).toEqual([]); });
});
