/** Word list for Manglish, completion and recognising FML code. Loaded the first time it is needed. */
import { signal } from '@preact/signals';
import { MalayalamModel, suggest } from '@/ml/manglish';
import { fromLegacyText, looksLikeLegacyText } from '@/ml/legacy';
import { isMalayalam } from '@/ml/script';
import { t } from './i18n';
import { say } from './state';

export const words = signal<MalayalamModel | null>(null);
let job: Promise<MalayalamModel | null> | null = null;
let sorted: string[] = [];

export function loadWords(): Promise<MalayalamModel | null> {
  return (job ??= fetch(new URL('data/ml-words.txt', document.baseURI)).then((r) => { if (!r.ok) throw new Error('words'); return r.text(); }).then((s) => {
    const m = MalayalamModel.parse(s);
    sorted = [...m.words.keys()].sort();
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

/** Pasted FML / ML-TT code as Malayalam, or null when the text is something else. */
export async function fromPasted(text: string): Promise<string | null> {
  if (!/[A-Za-z\u00C0-\u00FE]/.test(text) || /(?![\0-\u00FF])\p{L}/u.test(text)) return null; // no letters at all, or some that code does not use
  return looksLikeLegacyText(text, await loadWords()) ? fromLegacyText(text) : null;
}

/**
 * Takes over what is pasted into a field. It stands there at once. If it proves to be FML code, which can take until the word list is here,
 * the piece is exchanged for Malayalam, as long as it still stands at its place. `now` tells the text as it is, also when the field is
 * closed by then; `put` keeps a new one.
 */
export async function takePaste(e: ClipboardEvent, now: () => string | undefined, put: (v: string, caret: number) => void): Promise<void> {
  const s = e.clipboardData?.getData('text/plain').replace(/\r\n?/g, '\n'); // a field knows only this line end
  if (!s || isMalayalam(s)) return;
  e.preventDefault();
  const el = e.currentTarget as HTMLTextAreaElement, a = el.selectionStart;
  const write = (v: string, c: number) => { if (el.isConnected) { el.value = v; if (document.activeElement === el) el.setSelectionRange(c, c); } put(v, c); };
  write(el.value.slice(0, a) + s + el.value.slice(el.selectionEnd), a + s.length);
  const ml = await fromPasted(s);
  if (!ml) return;
  const swap = (from: string, to: string) => {
    const v = now(), b = a + from.length, c = el.selectionEnd;
    if (!v?.startsWith(from, a)) return false;
    write(v.slice(0, a) + to + v.slice(b), c >= b ? c + to.length - from.length : Math.min(c, a + to.length));
    return true;
  };
  if (swap(s, ml)) say('fml_found', { label: t('keep_code'), run: () => void swap(ml, s) });
}
