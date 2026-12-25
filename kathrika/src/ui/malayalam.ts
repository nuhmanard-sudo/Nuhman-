/** Word list for Manglish, completion and recognising FML code. Loaded the first time it is needed. */
import { signal } from '@preact/signals';
import { breathe } from '@/engine/stop';
import { changed, MalayalamModel, suggest } from '@/ml/manglish';
import { fromLegacyText, looksLikeLegacyText, readLegacyText } from '@/ml/legacy';
import { isMalayalam } from '@/ml/script';
import { t } from './i18n';
import { project, revert, say, seal } from './state';

export const words = signal<MalayalamModel | null>(null);
let job: Promise<MalayalamModel | null> | null = null;
let sorted: string[] = [];

export function loadWords(): Promise<MalayalamModel | null> {
  return (job ??= fetch(new URL('data/ml-words.txt', document.baseURI)).then((r) => { if (!r.ok) throw new Error('words'); return r.text(); }).then(async (s) => {
    const m = MalayalamModel.parse(s);
    await breathe();
    sorted = [...m.words.keys()].sort();
    while (m.learn(8)) await breathe(); // a slow phone takes a second or two for it, and somebody may be typing meanwhile
    words.value = m;
    return m;
  }).catch(() => { job = null; return null; }));
}

const memo = new Map<string, string[]>();
/** Malayalam spellings for a word typed in English letters, best first. */
export function manglish(w: string, n = 5): string[] {
  const m = words.peek();
  if (!m) return [];
  let r = memo.get(w);
  if (!r) { if (memo.size > 400) memo.clear(); memo.set(w, (r = suggest(w, m, 6))); }
  return r.slice(0, n);
}

/** Common words that start with these letters. */
export function complete(prefix: string, n = 6): string[] {
  const m = words.peek();
  if (!m || prefix.length < 2) return [];
  let lo = 0, hi = sorted.length;
  while (lo < hi) { const k = (lo + hi) >> 1; if (sorted[k] < prefix) lo = k + 1; else hi = k; }
  const best: [string, number][] = [];
  for (let i = lo; i < sorted.length && sorted[i].startsWith(prefix); i++) {
    if (sorted[i] === prefix) continue;
    const f = m.words.get(sorted[i])!;
    if (best.length < n) best.push([sorted[i], f]);
    else { let w = 0; for (let k = 1; k < n; k++) if (best[k][1] < best[w][1]) w = k; if (best[w][1] < f) best[w] = [sorted[i], f]; }
  }
  return best.sort((a, b) => b[1] - a[1]).map((x) => x[0]);
}

/** Not where there are no letters at all, or some that code does not use. */
export const mayBeCode = (text: string): boolean => /[A-Za-z\u00C0-\u00FE]/.test(text) && !/(?![\0-\u00FF])\p{L}/u.test(text);
/** Pasted FML / ML-TT code as Malayalam, or null when the text is something else. */
export const fromPasted = async (text: string): Promise<string | null> => (mayBeCode(text) && looksLikeLegacyText(text, await loadWords()) ? asMalayalam(text) : null);
/** What is known to be code as Malayalam. Links and English words in it stay. */
export const asMalayalam = (text: string): string => { const m = words.peek(); return m ? readLegacyText(text, m) : fromLegacyText(text); };

type Field = HTMLTextAreaElement | HTMLInputElement;
type Now = () => string | undefined;
type Put = (v: string, caret: number, end: number) => void;
/** Lines with their times. Their code is looked for when they become captions. */
const TIMED = /-->|\[\d+:\d+/;
const oneEnd = (s: string) => s.replace(/\r\n?/g, '\n'); // a field knows only this line end
const writer = (el: Field, put: Put) => (v: string, c: number, end = c) => { if (el.isConnected) { el.value = v; if (document.activeElement === el) el.setSelectionRange(c, c); } put(v, c, end); };

/** Exchanges the piece of code `s` at `a` for Malayalam, as long as nobody has changed it, and offers the way back. `alone`: that is a step to undo by itself, which is gone again with the way back. */
function swapIn(el: Field, a: number, s: string, ml: string, now: Now, put: Put, alone = false): void {
  const swap = (from: string, to: string) => {
    const v = now() ?? '', l = v.lastIndexOf(from, a), r = v.indexOf(from, a), c = el.selectionEnd ?? 0;
    if (l < 0 && r < 0) return false;
    a = l < 0 || (r >= 0 && r - a < a - l) ? r : l; // the nearest one: what stands in front of it may have become longer or shorter
    const b = a + from.length, end = a + to.length;
    writer(el, put)(v.slice(0, a) + to + v.slice(b), c >= b ? c + to.length - from.length : Math.min(c, end), end);
    return true;
  };
  if (!swap(s, ml)) return;
  const p = project.peek();
  say('fml_found', { label: t('keep_code'), run: () => { if (!alone || !revert(p)) swap(ml, s); } });
}
/**
 * A piece `s` that has just come into a field, at `a`. If it proves to be FML code, which can take until the word list is here, it becomes Malayalam.
 * `now` tells the text as it is, also when the field is closed by then; `put` keeps a new one, in which the piece goes up to `end`.
 */
async function exchange(el: Field, a: number, s: string, now: Now, put: Put): Promise<void> {
  const ml = TIMED.test(s) ? null : await fromPasted(s);
  if (ml) swapIn(el, a, s, ml, now, put);
}
/** Somebody says that a field's text is FML code, or the piece `some` of it that is selected: it was typed letter by letter, or is a word that no list knows. */
export function readCode(el: Field, now: Now, put: Put, some = ''): void {
  const s = some || now();
  if (!s) return;
  const ml = asMalayalam(s);
  seal(); swapIn(el, some ? el.selectionStart ?? 0 : 0, s, ml === s ? fromLegacyText(s) : ml, now, put, true);
}

/** Takes over what is pasted into a field. It stands there at once, and becomes Malayalam if it is FML code. */
export async function takePaste(e: ClipboardEvent, now: Now, put: Put): Promise<void> {
  const el = e.currentTarget as Field, one = el.tagName === 'INPUT', all = oneEnd(e.clipboardData?.getData('text/plain') ?? ''), s = one ? all.replace(/\n/g, ' ') : all;
  if (!s || isMalayalam(s)) return;
  e.preventDefault();
  const a = el.selectionStart ?? 0;
  writer(el, put)(el.value.slice(0, a) + s + el.value.slice(el.selectionEnd ?? a), a + s.length);
  await exchange(el, a, s, now, put);
}

/** What has come into a field in one piece without being pasted. Phone keyboards offer what was copied last on a strip of their own, and what is chosen there looks to a page like something typed. */
export interface Piece { a: number; s: string }
export function pieceOf(e: InputEvent, was: string): Piece | null {
  if (e.isComposing || !/^insert(Text|FromDrop)$/.test(e.inputType)) return null; // what is composed grows letter by letter
  const el = e.currentTarget as Field, c = el.selectionEnd ?? 0 /* what was dropped is selected */, before = el.value.slice(0, c), whole = oneEnd(e.data ?? '');
  // where it took the place of something that began alike, only the event knows the whole of it. Of several lines it may know only the last
  const a = Math.min(changed(was, el.value, c)[0], before.endsWith(whole) ? c - whole.length : c), s = before.slice(a);
  return s.trim().length > 2 ? { a, s } : null;
}
/** To be called once the field's new text is kept. */
export const takePiece = (e: InputEvent, p: Piece | null, now: Now, put: Put): Promise<void> | undefined => (p ? exchange(e.currentTarget as Field, p.a, p.s, now, put) : undefined);
/** Whether that is FML code, as far as it can be told at once. */
export const isCode = (p: Piece | null): boolean => !!p && !!words.peek() && mayBeCode(p.s) && looksLikeLegacyText(p.s, words.peek());

/**
 * What a plain field for words of the film does with what is typed and pasted. `now` tells its words, `keep` takes new ones and hears whether they
 * came as a whole piece: that is one step to undo, also when the piece turns into Malayalam a moment later.
 */
export const wordsIn = (now: Now, keep: (v: string, piece: boolean) => void) => ({
  onInput(e: InputEvent) { const p = pieceOf(e, now() ?? ''); if (p) seal(); keep((e.currentTarget as Field).value, !!p); void takePiece(e, p, now, (v) => keep(v, true)); },
  onPaste(e: ClipboardEvent) { seal(); void takePaste(e, now, (v) => keep(v, true)); },
});
