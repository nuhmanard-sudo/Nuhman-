/** Script basics: one spelling for Malayalam, and splitting text of any script into letters and words. */

export const VIRAMA = '\u0D4D';
export const ZWNJ = '\u200C';
export const ZWJ = '\u200D';

export const isConsonant = (ch: string | undefined): boolean => !!ch && ch >= '\u0D15' && ch <= '\u0D3A';
export const isMalayalam = (s: string): boolean => /[\u0D00-\u0D7F]/.test(s);

const CHILLU: Record<string, string> = { 'ണ': 'ൺ', 'ന': 'ൻ', 'ര': 'ർ', 'ല': 'ൽ', 'ള': 'ൾ', 'ക': 'ൿ' };

/** One spelling for the many ways keyboards write the same thing. */
export function normalizeMalayalam(text: string): string {
  return text
    .normalize('NFC')
    .replace(/([ണനരലളക])\u0D4D\u200D/g, (_, c: string) => CHILLU[c]) // old chillu: letter + virama + ZWJ
    .replace(/ൻ\u0D4D?റ/g, 'ന്റ') // ൻ്റ and ൻറ are both read as ന്റ
    .replace(/\u0D4E/g, 'ർ') // dot reph
    .replace(/[\u0D66-\u0D6F]/g, (d) => String(d.charCodeAt(0) - 0x0d66));
}

/*
 * A cluster is a syllable that must never be torn apart by an animation or a line break:
 * consonants joined by virama, vowel signs, anusvara/visarga.
 */
const CLUSTER =
  /[\u0D15-\u0D3A\u0D54-\u0D56\u0D7A-\u0D7F](?:\u0D4D[\u200C\u200D]?[\u0D15-\u0D3A])*[\u0D3E-\u0D4C\u0D57\u0D62\u0D63]*(?:\u0D4D[\u200C\u200D]?)?[\u0D00-\u0D03]*|[\u0D05-\u0D14\u0D60\u0D61][\u0D3E-\u0D4C\u0D57]*[\u0D00-\u0D03]*|[\u0D00-\u0D7F]/y;

let graphemes: Intl.Segmenter | null | undefined;

export function clusters(text: string): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < text.length) {
    CLUSTER.lastIndex = i;
    const m = CLUSTER.exec(text);
    if (m) { out.push(m[0]); i += m[0].length; continue; }
    // a run of non-Malayalam: let the platform handle emoji, combining marks and other scripts
    let j = i + 1;
    while (j < text.length && !(text[j] >= '\u0D00' && text[j] <= '\u0D7F')) j++;
    const run = text.slice(i, j);
    if (graphemes === undefined) graphemes = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
    if (graphemes && /[^\x20-\x7e\n]/.test(run)) for (const s of graphemes.segment(run)) out.push(s.segment);
    else out.push(...Array.from(run));
    i = j;
  }
  return out;
}

/** How much the delete key takes away before the caret: a whole emoji or flag, which is several units, or else one, so that Malayalam signs go one by one. */
export function lastUnits(before: string): number {
  const last = clusters(before.slice(-32)).at(-1) ?? '';
  return /[\uD800-\uDFFF\uFE0F\u20E3]/.test(last) ? last.length : 1;
}

/** Arabic letters that never hold on to the next one: a new connected piece begins after them. */
const LOOSE = /[\u0621-\u0625\u0627\u0629\u062F-\u0632\u0648\u0671-\u0677\u0688-\u0699\u06C0\u06C3-\u06CB\u06CD\u06CF\u06D2\u06D3\u06D5\u06EE\u06EF\u0759-\u075B\u076B\u076C\u0771\u0773\u0774\u0778\u0779\u0870-\u0882\u088E\u08AA-\u08AC\u08AE\u08B1\u08B2\u08B9\u200C]\p{Mn}*$/u;
const ARABIC = /[\u0620-\u065F\u066E-\u06D3\u06D5\u06EE\u06EF\u06FA-\u06FF\u0750-\u077F\u0870-\u08FF]/;
/** Connected scripts that are rare enough to be moved a whole word at a time. */
const WHOLE = /[\u0700-\u074F\u07CA-\u07FF\u0840-\u085F\u1800-\u18AF\uFB50-\uFDFF\uFE70-\uFEFC]/;
/** A consonant that is written into the next one: the sign that says so, at the end of a letter. */
const STACKS = /[\u094D\u09CD\u0A4D\u0ACD\u0B4D\u0C4D\u0CCD\u1039\u17D2\u1A60\u1B44\uA9C0]\u200D?$|\u0DCA\u200D$/;
const ALLAH = /^\u0644[\u064B-\u0652\u0670]*\u0644[\u064B-\u0652\u0670]*[\u0647\u06C1]/; // Urdu has its own letter for the h
const INDIC = /^[\u0900-\u0DFF\u1000-\u109F\u1780-\u17FF\u1A20-\u1AAF\u1B00-\u1B7F\uA980-\uA9DF]/;

/**
 * What an animation may move on its own: syllables, single letters, or in connected writing the letters that hang together.
 * `n` tells how many letters there are in each.
 */
export function pieces(text: string): { s: string; n: number }[] {
  const out: { s: string; n: number }[] = [];
  for (const c of clusters(text)) {
    const last = out.at(-1);
    const joined = last && (
      WHOLE.test(c) ? WHOLE.test(last.s)
        : ARABIC.test(c[0]) && c[0] !== '\u0621' && c[0] !== '\u0674' ? ARABIC.test(last.s) && !LOOSE.test(last.s)
          : (STACKS.test(last.s) && INDIC.test(c)) || (last.s.endsWith('\u0B95\u0BCD') && c.startsWith('\u0BB7')) || (/[\u0BB6\u0BB8]\u0BCD$/.test(last.s) && c.startsWith('\u0BB0\u0BC0')));
    if (!joined) out.push({ s: c, n: 1 });
    else { last.s += c; if (!INDIC.test(c)) last.n++; }
  }
  // fonts write الله with one sign of its own, which has to find all its letters together
  for (let i = out.length - 1; i > 0; i--) if (ALLAH.test(out[i].s) && /[\u0627\u0671][\u064B-\u0652\u0670]*$/.test(out[i - 1].s)) { out[i - 1].s += out[i].s; out[i - 1].n += out[i].n; out.splice(i, 1); }
  return out;
}

/** Scripts whose letters join up, so that single letters cannot be pulled out of a word. */
export const isJoinedScript = (s: string): boolean => ARABIC.test(s) || WHOLE.test(s);

/** Scripts that are written without spaces between the words. */
const DENSE = /[\u0E00-\u0EFF\u1000-\u109F\u1780-\u17FF\u19E0-\u19FF\u1A20-\u1AAF\u3040-\u30FF\u31F0-\u31FF\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF\u{20000}-\u{3FFFF}]/u;
let dictionary: Intl.Segmenter | null | undefined;

/** The words of a line. `tight` ones follow the one before them without a space, as in Thai, Chinese and Japanese. */
export function wordsIn(line: string): { s: string; at: number; tight?: boolean }[] {
  const out: { s: string; at: number; tight?: boolean }[] = [];
  for (const m of line.matchAll(/\S+/g)) {
    if (!DENSE.test(m[0])) { out.push({ s: m[0], at: m.index }); continue; }
    if (dictionary === undefined) dictionary = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'word' }) : null;
    let first = true, hold = '';
    for (const g of dictionary ? dictionary.segment(m[0]) : [{ segment: m[0], index: 0, isWordLike: true }]) {
      const at = m.index + g.index, last = out.at(-1);
      if (!g.isWordLike && /^[\p{Ps}\p{Pi}]+$/u.test(g.segment)) { hold += g.segment; continue; } // an opening bracket goes with the word after it
      if (!g.isWordLike && !first && !hold) { last!.s += g.segment; continue; } // a full stop never starts a line
      out.push({ s: hold + g.segment, at: at - hold.length, ...(first ? {} : { tight: true }) });
      first = false; hold = '';
    }
    if (hold) { if (first) out.push({ s: hold, at: m.index }); else out.at(-1)!.s += hold; }
  }
  return out;
}
