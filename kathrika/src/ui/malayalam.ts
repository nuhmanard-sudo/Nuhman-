/** Word list for Manglish, completion and recognising FML code. Loaded the first time it is needed. */
import { signal } from '@preact/signals';
import { MalayalamModel, suggest } from '@/ml/manglish';
import { fromLegacyText, looksLikeLegacyText } from '@/ml/legacy';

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
  if (looksLikeLegacyText(text)) return fromLegacyText(text);
  if (!/^[\x20-\x7e\u00a0-\u00ff\s]+$/.test(text)) return null;
  const m = await loadWords();
  return m && looksLikeLegacyText(text, (w) => m.words.has(w)) ? fromLegacyText(text) : null;
}
