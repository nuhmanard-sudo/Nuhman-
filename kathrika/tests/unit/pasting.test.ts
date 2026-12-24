import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { takePaste } from '@/ui/malayalam';
import { toast } from '@/ui/state';

/** A field of the page with a text in it, `|` where the caret is. */
function field(start: string) {
  const at = start.indexOf('|'), el = { value: start.replace('|', ''), selectionStart: at, selectionEnd: at, isConnected: true, setSelectionRange(a: number, b: number) { el.selectionStart = a; el.selectionEnd = b; } };
  vi.stubGlobal('document', { baseURI: 'http://x/', activeElement: el });
  let text = el.value;
  return {
    /** What is kept of the text, which goes on when the field is closed. */
    text: () => text,
    shows: () => (el.isConnected ? `${el.value.slice(0, el.selectionStart)}|${el.value.slice(el.selectionStart)}` : 'closed'),
    type(s: string) { const a = el.selectionStart; text = el.value = el.value.slice(0, a) + s + el.value.slice(a); el.setSelectionRange(a + s.length, a + s.length); },
    go: (n: number) => el.setSelectionRange(n, n),
    close() { el.isConnected = false; },
    paste: (s: string) => takePaste({ clipboardData: { getData: () => s }, currentTarget: el, preventDefault() {} } as unknown as ClipboardEvent, () => text, (v) => { text = v; }),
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
  it('has the line ends of a field', async () => {
    const a = field('|'); await a.paste('one\r\ntwo\r');
    expect(a.shows()).toBe('one\ntwo\n|');
  });
});
