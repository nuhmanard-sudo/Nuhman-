import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { keptIn, type Kept } from '@/ml/manglish';
import { isCode, loadWords, pieceOf, takePaste, takePiece, wordsIn } from '@/ui/malayalam';
import { toast } from '@/ui/state';

/** A field of the page with a text in it, `|` where the caret is. */
function field(start: string) {
  const at = start.indexOf('|'), el = { value: start.replace('|', ''), selectionStart: at, selectionEnd: at, isConnected: true, setSelectionRange(a: number, b: number) { el.selectionStart = a; el.selectionEnd = b; } };
  vi.stubGlobal('document', { baseURI: 'http://x/', activeElement: el });
  let text = el.value, kept: Kept = [];
  const keep = (v: string, end: number, pasted = false) => { kept = keptIn(kept, text, v, end, pasted); text = v; };
  return {
    /** What is kept of the text, which goes on when the field is closed. */
    text: () => text,
    /** Its words in English letters that were not pasted, and so become Malayalam with Manglish. */
    typed: () => [...text.matchAll(/[A-Za-z]+/g)].filter((m) => !kept.some(([a, b]) => a < m.index + m[0].length && b > m.index)).map((m) => m[0]),
    shows: () => (el.isConnected ? `${el.value.slice(0, el.selectionStart)}|${el.value.slice(el.selectionStart)}` : 'closed'),
    /** Types at the caret, `cut` letters in front of it are deleted first. */
    type(s: string, cut = 0) { const a = el.selectionStart, c = a - cut + s.length; el.value = el.value.slice(0, a - cut) + s + el.value.slice(a); el.setSelectionRange(c, c); keep(el.value, c); },
    go: (n: number) => el.setSelectionRange(n, n),
    close() { el.isConnected = false; },
    paste: (s: string) => takePaste({ clipboardData: { getData: () => s }, currentTarget: el, preventDefault() {} } as unknown as ClipboardEvent, () => text, (v, c, end = c) => keep(v, end, true)),
    /** A keyboard puts `s` in the place of what is chosen, up to `end`, and the page hears of it afterwards. What is dropped there is chosen then. */
    comes(s: string, { end = el.selectionStart, ...how }: { end?: number; data?: string | null; inputType?: string; isComposing?: boolean } = {}) {
      const was = text, a = el.selectionStart, e = { currentTarget: el, inputType: 'insertText', isComposing: false, data: s, ...how } as unknown as InputEvent;
      el.value = was.slice(0, a) + s + was.slice(end); el.setSelectionRange(how.inputType === 'insertFromDrop' ? a : a + s.length, a + s.length); keep(el.value, a + s.length);
      const p = pieceOf(e, was);
      return { p, code: isCode(p), done: takePiece(e, p, () => text, (v, c, end) => keep(v, end, true)) };
    },
  };
}
let words: () => void;
beforeEach(() => {
  toast.value = null;
  vi.stubGlobal('window', { setTimeout: () => 0 });
  const list = new Promise<string>((ok) => { words = () => ok('*8\nഅവൾ വീട് കേരളം എന്റെ'); });
  vi.stubGlobal('fetch', async () => ({ ok: true, text: () => list }));
});
afterEach(() => { vi.unstubAllGlobals(); });
const CODE = 'AhÄ hoSv', ML = 'അവൾ വീട്'; // nothing but the words tells that this is FML

describe('pasted text', () => {
  // first, while the word list is not here yet
  it('is there before the word list is, and what is typed meanwhile stays', async () => {
    const a = field('Old |'), done = a.paste('Hello from Kochi');
    expect(a.shows()).toBe('Old Hello from Kochi|');
    a.type(' my friends');
    const b = field('Old | new'), other = b.paste(CODE);
    expect(b.shows()).toBe(`Old ${CODE}| new`);
    b.type(' and'); b.go(2);
    const c = field('Old |'), third = c.paste(CODE); c.close();
    const d = field('|'), fourth = d.paste(CODE); d.go(2); d.type('x');
    words(); await Promise.all([done, other, third, fourth]);
    expect(a.shows()).toBe('Old Hello from Kochi my friends|');
    // FML code turns into Malayalam where it stands, in a closed field too; not when somebody has changed it
    expect(b.shows()).toBe(`Ol|d ${ML} and new`);
    expect(c.text()).toBe(`Old ${ML}`);
    expect(d.text()).toBe('Ahx' + CODE.slice(2));
  });
  it('can be had back as it was typed', async () => {
    words();
    const a = field('Old |'); await a.paste(CODE); a.type(' my friends');
    expect(a.shows()).toBe(`Old ${ML} my friends|`);
    a.close(); toast.value!.action!.run();
    expect(a.text()).toBe(`Old ${CODE} my friends`);
    toast.value = null;
    await field('|').paste('Hello from Kochi');
    expect(toast.value).toBeNull();
  });
  it('turns into Malayalam also when the keyboard hands it over itself, as if it had been typed', async () => {
    words();
    const a = field('Old | new'); await a.comes(CODE).done; expect(a.shows()).toBe(`Old ${ML}| new`);
    // one word, with the space that comes with it
    const b = field('|'); await b.comes('tIcfw ').done; expect(b.shows()).toBe('കേരളം |');
    // of several lines the event may know only the last
    const c = field('Old |'); await c.comes(`${CODE}\ntIcfw`, { data: 'tIcfw' }).done; expect(c.shows()).toBe(`Old ${ML}\nകേരളം|`);
    const d = field('Old |'); await d.comes(`${CODE}\ntIcfw`, { data: null }).done; expect(d.shows()).toBe(`Old ${ML}\nകേരളം|`);
    // in the place of something that began alike
    const f = field('Old |tI new'); await f.comes('tIcfw', { end: 6 }).done; expect(f.shows()).toBe('Old കേരളം| new');
    toast.value!.action!.run(); expect(f.shows()).toBe('Old tIcfw| new');
    // dragged there from another app that is open beside this one
    const g = field('Old | new'); await g.comes(CODE, { inputType: 'insertFromDrop' }).done; expect(g.text()).toBe(`Old ${ML} new`);
  });
  it('is not looked for in what is typed letter by letter, taken away or not code', async () => {
    words(); await loadWords();
    const a = field('AhÄ |');
    for (const how of [{ inputType: 'insertCompositionText', isComposing: true }, { inputType: 'insertCompositionText' }, { inputType: 'historyUndo' }]) expect(a.comes('tIcfw', how).p).toBeNull();
    for (const s of ['t', 'tI', 'a ']) expect(field('|').comes(s).p).toBeNull();
    const b = field('|'); for (const s of ['Hello from ', 'Kochi ', 'iPhone', ' 12:30', ' എന്റെ വീട്', ' السلام']) { const x = b.comes(s); expect(x.code, s).toBe(false); await x.done; }
    expect(b.shows()).toBe('Hello from Kochi iPhone 12:30 എന്റെ വീട് السلام|'); expect(toast.value).toBeNull();
    expect(field('|').comes('tIcfw').code).toBe(true);
  });
  it('is a step of its own in every field for words of the film, and one line where the field has only one', async () => {
    words();
    const kept: [string, boolean][] = [], el = { value: 'Old ', selectionStart: 4, selectionEnd: 4, isConnected: true, tagName: 'INPUT', setSelectionRange(a: number, b: number) { el.selectionStart = a; el.selectionEnd = b; } };
    vi.stubGlobal('document', { baseURI: 'http://x/', activeElement: el });
    const on = wordsIn(() => kept.at(-1)?.[0] ?? 'Old ', (v, piece) => { kept.push([v, piece]); }), later = () => new Promise((r) => { setTimeout(r, 20); });
    on.onPaste({ clipboardData: { getData: () => `${CODE}\r\ntIcfw` }, currentTarget: el, preventDefault() {} } as unknown as ClipboardEvent); await later();
    expect(kept).toEqual([[`Old ${CODE} tIcfw`, true], [`Old ${ML} കേരളം`, true]]); expect(el.value).toBe(`Old ${ML} കേരളം`);
    // typed on, letter by letter, and then something from the keyboard's strip
    for (const [data, more] of [['x', 'x'], ['tIcfw', 'tIcfw']]) { el.value += more; el.setSelectionRange(el.value.length, el.value.length); on.onInput({ currentTarget: el, inputType: 'insertText', isComposing: false, data } as unknown as InputEvent); }
    await later();
    expect(kept.slice(2)).toEqual([[`Old ${ML} കേരളംx`, false], [`Old ${ML} കേരളംxtIcfw`, true], [`Old ${ML} കേരളംxകേരളം`, true]]);
  });
  it('leaves lines with their times alone: they are looked at when they become captions', async () => {
    words();
    const f = field('|'); await f.paste('1\n00:00:01,000 --> 00:00:02,000\nFsâ tIcfw F{X kpµcw\n'); expect(f.shows()).toMatch(/Fsâ tIcfw F\{X kpµcw\n\|$/); expect(toast.value).toBeNull();
  });
  it('is found again when something in front of it has changed', async () => {
    words();
    const a = field('|'), one = a.paste('Fsâ hoSv'); a.type('\n'); await Promise.all([one, a.paste(CODE)]);
    expect(a.shows()).toBe(`എന്റെ വീട്\n${ML}|`);
    const b = field('Old |'), two = b.paste(CODE); b.go(4); b.type('', 4); await two;
    expect(b.shows()).toBe(`|${ML}`);
    // the same words stand there twice, and only the pasted ones go back
    const c = field(`${ML}, |`); await c.paste(CODE); c.go(0); c.type('My '); toast.value!.action!.run();
    expect(c.shows()).toBe(`My |${ML}, ${CODE}`);
  });
  it('ends where it ended, whatever comes behind it before it turns into Malayalam', async () => {
    words();
    const a = field('|'), done = a.paste(CODE); a.type(' ente '); await Promise.all([done, a.paste('Happy Onam')]);
    expect([a.shows(), a.typed()]).toEqual([`${ML} ente Happy Onam|`, ['ente']]);
    toast.value!.action!.run();
    expect([a.shows(), a.typed()]).toEqual([`${CODE} ente Happy Onam|`, ['ente']]);
  });
  it('has the line ends of a field', async () => {
    const a = field('|'); await a.paste('one\r\ntwo\r');
    expect(a.shows()).toBe('one\ntwo\n|');
  });
});
