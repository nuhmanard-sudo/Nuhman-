/** Malayalam script basics: normalisation and splitting into user-perceived letters. */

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

/** Scripts whose letters join up. They animate word by word, because splitting them would break the shapes. */
export const isJoinedScript = (s: string): boolean => /[\u0600-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(s);
export const isRtl = (s: string): boolean => /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/.test(s);
