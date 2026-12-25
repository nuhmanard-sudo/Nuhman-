/**
 * Legacy (pre-Unicode) Malayalam font support.
 *
 * FML, ML-TT, ML-KV and MLB fonts contain no Unicode Malayalam. They put glyph pieces on Latin code
 * points and expect text in *visual* order, which is why other apps need an external "FML converter".
 * Kathrika stores all text as ordinary Unicode and converts it here, cluster by cluster, at draw time.
 * The person only ever types Malayalam.
 *
 * Code tables: the ML/FML layout was cross-checked against the CC0 tables of indic-archive/ml-ascii-fontmaps,
 * the MIT-licensed Kalkandam converter, and the glyph lists of real fonts. See NOTICE.md.
 */
import { clusters, VIRAMA, normalizeMalayalam, isConsonant } from './script';
import type { MalayalamModel } from './manglish';

export type LegacyEnc = 'ml' | 'mlb';

/** Unicode sequence -> glyph codes. The first code that the font really has is used. */
type Table = Map<string, number[]>;

function parseTable(src: string): Table {
  const t: Table = new Map();
  for (const entry of src.trim().split(/\s+/)) {
    const [seq, codes] = entry.split('=');
    t.set(seq, codes.split(',').map((h) => parseInt(h, 16)));
  }
  return t;
}

/* ML layout: FML-*, ML-TT*, ML-KV-*, MLB-TT*. */
const ML = parseTable(`
അ=41 ആ=42 ഇ=43 ഉ=44 ഋ=45 എ=46 ഏ=47 ഒ=48
ക=49 ഖ=4A ഗ=4B ഘ=4C ങ=4D ച=4E ഛ=4F ജ=50 ഝ=51 ഞ=52
ട=53 ഠ=54 ഡ=55 ഢ=56 ണ=57 ത=58 ഥ=59 ദ=5A ധ=5B ന=5C
പ=5D ഫ=5E ബ=5F ഭ=60 മ=61 യ=62 ര=63 റ=64 ല=65 ള=66 ഴ=67 വ=68
ശ=69 ഷ=6A സ=6B ഹ=6C
ാ=6D ി=6E ീ=6F ു=70 ൂ=71 ൃ=72 െ=73 േ=74 ൗ=75 ്=76 ം=77 ഃ=78
്യ=79 ്വ=7A ്ര=7B ്യു=7C ്യൂ=7D
ക്ക=A1 ക്ല=A2 ക്ഷ=A3 ഗ്ഗ=A4 ഗ്ല=A5 ങ്ക=A6 ങ്ങ=A7 ച്ച=A8 ഞ്ച=A9,F4 ഞ്ഞ=AA ട്ട=AB
ൺ=AC ണ്ട=EF,AD ണ്ണ=AE ത്ത=AF ത്ഥ=B0 ദ്ദ=B1 ദ്ധ=B2 ൻ=B3 ന്ത=B4 ന്ദ=B5 ന്ന=B6,F3 ന്മ=B7,F2
പ്പ=B8 പ്ല=B9 ബ്ബ=BA ബ്ല=BB മ്പ=BC മ്മ=BD മ്ല=BE യ്യ=BF ർ=C0 ൽ=C2,F0 ല്ല=C3,F1 ൾ=C4 ള്ള=C5
വ്വ=C6 ശ്ല=C7 ശ്ശ=C8 സ്ല=C9 സ്സ=CA ഹ്ല=CB സ്റ്റ=CC ഡ്ഡ=CD ക്ട=CE ബ്ധ=CF ബ്ദ=D0 ച്ഛ=D1
ഹ്മ=D2 ഹ്ന=D3 ന്ധ=D4 ത്സ=D5 ജ്ജ=D6 ണ്മ=D7 സ്ഥ=D8 ന്ഥ=D9 ജ്ഞ=DA ത്ഭ=DB ഗ്മ=DC ശ്ച=DD ണ്ഡ=DE
ത്മ=DF ക്ത=E0 ഗ്ന=E1 ന്റ=E2 ഷ്ട=E3 റ്റ=E4,C1
-=FE
`);

/* MLB layout: bilingual fonts. Latin letters stay where they are; Malayalam sits on Mac Roman positions. */
const MLB = parseTable(`
അ=C5 ആ=C7 ഇ=C9 ഉ=D1 ഋ=D6 എ=DC ഏ=E1 ഒ=E0
ക=E2 ഖ=E4 ഗ=E3 ഘ=E5 ങ=E7 ച=E9 ഛ=E8 ജ=EA ഝ=EB ഞ=ED ട=EC ഠ=EE ഡ=EF ഢ=F1 ണ=F3 ത=F2 ഥ=F4 ദ=F6 ധ=F5 ന=FA
പ=B8,F9 ഫ=2DD ബ=B0 ഭ=A2 മ=A3 യ=A7 ര=2022 റ=B6 ല=DF ള=AE ഴ=A9 വ=2122 ശ=B4 ഷ=A8 സ=2260 ഹ=C6
ാ=D8 ി=221E ീ=B1 ു=2264 ൂ=2265 ൃ=A5 െ=B5 േ=2202 ൗ=2211 ്=220F ം=3C0 ഃ=222B
്യ=AA ്വ=BA ്ര=2126
ക്ക=E6 ക്ല=F8 ക്ഷ=BF ഗ്ഗ=A1 ഗ്ല=AC ങ്ക=221A ങ്ങ=192 ച്ച=2248 ഞ്ച=2206 ഞ്ഞ=AB ട്ട=BB ൺ=2026 ണ്ട=A0 ണ്ണ=C0
ത്ത=C3 ദ്ദ=D5 ദ്ധ=152 ൻ=153 ന്ത=2013 ന്ദ=2014 ന്ന=201C ന്മ=201D പ്പ=2018 പ്ല=2019 ബ്ബ=F7 ബ്ല=25CA മ്പ=FF മ്മ=178 മ്ല=2044
യ്യ=A4 ർ=2039 ൽ=FB01 ല്ല=FB02 ൾ=2021 ള്ള=B7 വ്വ=201A ശ്ല=201E ശ്ശ=2030 സ്ല=C2 സ്സ=CA ഹ്ല=C1 സ്റ്റ=CB ഡ്ഡ=C8 ക്ട=CD
ബ്ധ=CE ബ്ദ=CF ച്ഛ=CC ജ്ജ=D3 ണ്മ=D4 ന്ഥ=D2 ജ്ഞ=DA ത്ഭ=DB ഗ്മ=D9 ശ്ച=131 ണ്ഡ=2C6 ത്മ=2DC ക്ത=AF ഗ്ന=2D8 ന്റ=2D9 ഷ്ട=2DA
റ്റ=203A -=2DB
`);

const TABLES: Record<LegacyEnc, Table> = { ml: ML, mlb: MLB };

/** ASCII characters whose glyph is the expected one in ML/FML fonts. Everything else in ASCII is a Malayalam piece. */
const ML_ASCII_SAFE = new Set('0123456789.,!?:;()/%\'"=+*'.split(''));

const PRE_SPLIT: Record<string, [string[], string[]]> = {
  // sign: [pieces before the base, pieces after it]
  'ാ': [[], ['ാ']], 'ി': [[], ['ി']], 'ീ': [[], ['ീ']], 'ു': [[], ['ു']], 'ൂ': [[], ['ൂ']],
  'ൃ': [[], ['ൃ']], 'ൄ': [[], ['ൃ']], 'െ': [['െ'], []], 'േ': [['േ'], []], 'ൈ': [['െ', 'െ'], []],
  'ൊ': [['െ'], ['ാ']], 'ോ': [['േ'], ['ാ']], 'ൌ': [['െ'], ['ൗ']], 'ൗ': [[], ['ൗ']],
};

const INDEPENDENT: Record<string, string[]> = {
  'ഈ': ['ഇ', 'ൗ'], 'ഊ': ['ഉ', 'ൗ'], 'ഐ': ['െ', 'എ'], 'ഓ': ['ഒ', 'ാ'], 'ഔ': ['ഒ', 'ൗ'],
};

const CHILLU_AS_BASE: Record<string, string> = { 'ൿ': 'ക', '\u0D54': 'മ', '\u0D55': 'യ', '\u0D56': 'ഴ' };

export interface LegacyFontInfo {
  enc: LegacyEnc;
  /** True when the font has a glyph for this legacy code. */
  has(code: number): boolean;
}

/** Assume every table code exists. Used for the plain-text converter, where no font is known. */
const anyFont = (enc: LegacyEnc): LegacyFontInfo => ({ enc, has: () => true });

function pick(font: LegacyFontInfo, seq: string): number | null {
  const codes = TABLES[font.enc].get(seq);
  if (!codes) return null;
  for (const c of codes) if (font.has(c)) return c;
  return null;
}

/** Splits consonants into the largest conjuncts that the font has. Returns null if a letter is missing. */
function units(cons: string[], font: LegacyFontInfo): number[][] | null {
  const out: number[][] = [];
  let i = 0;
  while (i < cons.length) {
    let done = false;
    for (let n = Math.min(3, cons.length - i); n > 1 && !done; n--) {
      const g = pick(font, cons.slice(i, i + n).join(VIRAMA));
      if (g !== null) { out.push([g]); i += n; done = true; }
    }
    if (done) continue;
    const g = pick(font, cons[i]);
    if (g === null) return null;
    out.push([g]);
    i++;
  }
  return out;
}

/**
 * Converts one user-perceived Malayalam cluster to legacy glyph codes in visual order.
 * Returns null when this font cannot write it (Latin letters, emoji, missing glyphs), so the caller can fall
 * back to a companion font for just that cluster.
 */
export function encodeCluster(cluster: string, font: LegacyFontInfo): number[] | null {
  const need = (seq: string): number => {
    const g = pick(font, seq);
    if (g === null) throw MISSING;
    return g;
  };
  try {
    const ch = cluster[0];
    const code = cluster.charCodeAt(0);

    if (cluster === ' ' || cluster === '\u00A0') return null; // spaces are laid out by the caller
    if (code < 0x80) {
      if (font.enc === 'mlb') return font.has(code) ? [code] : null;
      if (cluster === '-') return [need('-')];
      return cluster.length === 1 && ML_ASCII_SAFE.has(cluster) && font.has(code) ? [code] : null;
    }

    const out: number[] = [];
    let i = 0;

    if (isConsonant(ch)) {
      const cons = [ch];
      i = 1;
      for (;;) {
        // a ZWNJ after the virama blocks the conjunct on purpose: leave the loop so it is written with ്
        if (cluster[i] === VIRAMA && isConsonant(cluster[i + 1])) { cons.push(cluster[i + 1]); i += 2; }
        else break;
      }

      let sign = '';
      let sawVirama = false;
      if (cluster[i] in PRE_SPLIT) sign = cluster[i++];
      if (cluster[i] === VIRAMA) { sawVirama = true; i++; }

      // Trailing യ and വ take their post-base forms and ര goes in front, unless a ready-made conjunct exists.
      const tail: number[] = [];
      let rakar = false;
      const last = () => cons[cons.length - 1];
      const joined = () => pick(font, cons.slice(-2).join(VIRAMA)) !== null;
      let signDone = false;
      if (cons.length > 1 && (last() === 'യ' || last() === 'വ') && !joined()) {
        const c = cons.pop()!;
        const lig = c === 'യ' && (sign === 'ു' || sign === 'ൂ') ? pick(font, VIRAMA + 'യ' + sign) : null;
        if (lig !== null) { tail.push(lig); signDone = true; } else tail.push(need(VIRAMA + c));
      }
      if (cons.length > 1 && last() === 'ര') { cons.pop(); rakar = true; need(VIRAMA + 'ര'); }

      const u = units(cons, font);
      if (!u) return null;
      const [pre, post] = sign ? PRE_SPLIT[sign] : [[], []];
      for (const half of u.slice(0, -1)) out.push(...half, need(VIRAMA));
      for (const p of pre) out.push(need(p));
      if (rakar) out.push(need(VIRAMA + 'ര'));
      out.push(...u[u.length - 1], ...tail);
      if (!signDone) for (const p of post) out.push(need(p));
      if (sawVirama) out.push(need(VIRAMA));
    } else if (ch in CHILLU_AS_BASE) {
      out.push(need(CHILLU_AS_BASE[ch]), need(VIRAMA));
      i = 1;
    } else if (ch in INDEPENDENT) {
      for (const p of INDEPENDENT[ch]) out.push(need(p));
      i = 1;
    } else if (ch in PRE_SPLIT) {
      const [pre, post] = PRE_SPLIT[ch];
      for (const p of [...pre, ...post]) out.push(need(p));
      i = 1;
    } else {
      const g = pick(font, ch);
      if (g === null) return null;
      out.push(g);
      i = 1;
    }

    for (; i < cluster.length; i++) {
      const c = cluster[i];
      if (c === '\u200C' || c === '\u200D') continue;
      if (c in PRE_SPLIT) for (const p of [...PRE_SPLIT[c][0], ...PRE_SPLIT[c][1]]) out.push(need(p));
      else if (isConsonant(c)) {
        // reached after ZWNJ: a new syllable inside the same cluster string
        const rest = encodeCluster(cluster.slice(i), font);
        if (!rest) return null;
        out.push(...rest);
        return out;
      } else out.push(need(c));
    }
    return out;
  } catch (e) {
    if (e === MISSING) return null;
    throw e;
  }
}
const MISSING = Symbol('missing glyph');

/* ------------------------------------------------------------------ private-use re-encoding */

/**
 * Imported legacy fonts are re-encoded so that legacy code c sits at U+E000 + c. Text drawn with them is then free
 * of surprises: 0xAD is an invisible soft hyphen in browsers, and Latin code points attract kerning and autocorrect.
 */
const SPECIALS = [...new Set([...MLB.values()].flat().filter((c) => c > 0xff))].sort((a, b) => a - b);
export function puaOf(code: number): number {
  if (code <= 0xff) return 0xe000 + code;
  const i = SPECIALS.indexOf(code);
  return i < 0 ? code : 0xe100 + i;
}
/** The code that `puaOf` has moved. */
export const codeOf = (pua: number): number => (pua >= 0xe000 && pua <= 0xe0ff ? pua - 0xe000 : SPECIALS[pua - 0xe100] ?? pua);
export const legacyCodesOf = (enc: LegacyEnc): number[] => {
  const ascii = Array.from({ length: 0x5e }, (_, i) => 0x21 + i);
  return [...new Set([...ascii, ...[...TABLES[enc].values()].flat()])];
};
export const codesToPua = (codes: number[]): string => String.fromCharCode(...codes.map(puaOf));

/* ------------------------------------------------------------------ plain-text conversion */

/** Unicode Malayalam -> FML or ML-TT text, for pasting into other software. */
export function toLegacyText(text: string, style: 'fml' | 'mltt' | 'mlb' = 'fml'): string {
  const enc: LegacyEnc = style === 'mlb' ? 'mlb' : 'ml';
  const base = anyFont(enc);
  // FML has ണ്ട at EF, ML-TT at AD. FML has no |, } glyphs, and web converters never use them for ML-TT either.
  const font: LegacyFontInfo = {
    enc,
    has: (c) => base.has(c) && c !== 0x7c && c !== 0x7d && !(style === 'mltt' && c === 0xef),
  };
  let out = '';
  for (const cl of clusters(normalizeMalayalam(text))) {
    const codes = encodeCluster(cl, font);
    out += codes ? String.fromCharCode(...codes) : cl.replace(/[\u200C\u200D]/g, '');
  }
  return out;
}

interface Decoder { full: Map<number, string>; }
const DECODERS: Partial<Record<LegacyEnc, Decoder>> = {};
function decoder(enc: LegacyEnc): Decoder {
  let d = DECODERS[enc];
  if (!d) {
    const full = new Map<number, string>();
    for (const [seq, codes] of TABLES[enc]) for (const c of codes) if (!full.has(c)) full.set(c, seq);
    if (enc === 'ml') {
      // ML-TT-only ligatures, read but never written
      const extra: [number, string][] = [[0xe6, 'കു'], [0xe7, 'ക്കു'], [0xe9, 'ണു'], [0xea, 'രു'], [0xeb, 'നു'], [0xec, 'ന്നു'], [0xed, 'യ്ക്ക'], [0x2d, '']];
      for (const [c, s] of extra) if (!full.has(c)) full.set(c, s);
    }
    d = DECODERS[enc] = { full };
  }
  return d;
}

/** FML or ML-TT text -> Unicode Malayalam. Lets people paste old projects straight in. */
export function fromLegacyText(text: string, enc: LegacyEnc = 'ml'): string {
  const { full } = decoder(enc);
  const piece = (i: number) => full.get(text.charCodeAt(i));
  let out = '';
  let i = 0;
  while (i < text.length) {
    let j = i;
    let pre = '';
    let rakar = false;
    for (;; j++) {
      const p = piece(j);
      if (p === 'െ' || p === 'േ') pre += p;
      else if (p === VIRAMA + 'ര') rakar = true;
      else break;
    }
    const base = j < text.length ? piece(j) : undefined;

    if (base === 'എ' && pre === 'െ' && !rakar) { out += 'ഐ'; i = j + 1; continue; }

    if (base && isConsonant(base[0])) {
      let syl = base + (rakar ? VIRAMA + 'ര' : '');
      j++;
      for (let p = piece(j); p === '്യ' || p === '്വ' || p === '്യു' || p === '്യൂ'; p = piece(++j)) syl += p;
      const next = piece(j);
      if (pre === 'െ' && next === 'ാ') { syl += 'ൊ'; j++; }
      else if (pre === 'േ' && next === 'ാ') { syl += 'ോ'; j++; }
      else if (pre === 'െ' && next === 'ൗ') { syl += 'ൌ'; j++; }
      else syl += pre === 'െെ' ? 'ൈ' : pre;
      out += syl;
      i = j;
      continue;
    }
    if (pre || rakar) { out += pre + (rakar ? VIRAMA + 'ര' : ''); i = j; continue; }

    const next = piece(i + 1);
    if (base === 'ഇ' && next === 'ൗ') { out += 'ഈ'; i += 2; continue; }
    if (base === 'ഉ' && next === 'ൗ') { out += 'ഊ'; i += 2; continue; }
    if (base === 'ഒ' && next === 'ാ') { out += 'ഓ'; i += 2; continue; }
    if (base === 'ഒ' && next === 'ൗ') { out += 'ഔ'; i += 2; continue; }
    // among letters the dash only says where a word may be divided, and the fonts do not show it. By itself and between numbers it is one
    out += base === '' && !piece(i - 1) && !next ? '-' : base ?? text[i];
    i++;
  }
  return out.normalize('NFC');
}

/* ------------------------------------------------------------------ detection */

/**
 * Is this pasted text FML/ML-TT code rather than English? English is code for something as well ("the" is വേല), so it is weighed what the
 * text would spell. An English word among code speaks against it, but only so much. Without the word list there are only signs and capitals
 * inside of words, and it takes many of them.
 * The numbers: of 219,000 pieces of English, Manglish and 24 other languages 3 pass for code, of 60,000 pieces of code 99 %, also with an English word or two in them.
 */
export function looksLikeLegacyText(text: string, list?: Weights | null): boolean {
  if (/[\u0D00-\u0D7F]/.test(text)) return false;
  text = text.replace(ASIDE, (w) => w.slice(1, -1)).replace(LINK, '');
  let sum = 0, marks = 0, words = 0;
  for (const word of text.split(/\s+/)) {
    if (!LETTER.test(word) || SHORT.test(word)) continue; // വേല, വേലി and വല്യ, but far more often English
    words++;
    marks += marksIn(word);
    if (list) sum += speaks(word, list);
  }
  return list ? sum > ENOUGH : marks > Math.max(4, words);
}
type Weights = Pick<MalayalamModel, 'words' | 'odd'>;
const LETTER = /[A-Za-z\u00C0-\u00FE]/;
/** Links, addresses, names with an @, tags and "10th" are never code, and neither is an [English aside]. Each part begins where a word does: looked for at every letter of a long text without blanks, they would keep the phone busy for minutes. Before a slash only what web addresses really end in counts: "B.Sc/M.Sc" has a dot and a slash in the code as well. */
const LINK = /(?:https?:\/\/|www\.)\S+|(?<![^\s@])[^\s@]+@[^\s@.]+\.\S+|(?<!\S)[@#]\w[\w.]*|(?<![\w-]|[\w-]\.)[\w-]+(?:\.[\w-]+)*(?:\.(?:com|org|net|in)(?![\w\u00A1-\u00FE[\]\\^_`{|}])|\.(?:be|ly|me|gl|gle|co|io|app|page|link|info|gov|edu|tv|ee|watch|it|to|at|us|gg|gy|gd|ai|xyz|shop|store|online|site|live|bio|dev)\/)\S*|\b\d+th(?![\w\u00A1-\u00FE[\]\\^`{|}])/gi;
const ASIDE = /(?<!\S)\[[\w .,'-]*\](?=$|[\s.,!?:;])/g;
const marksIn = (word: string) => (word.match(/[\u00A1-\u00AC\u00AE-\u00BF[\]\\^_`{]/g) ?? []).length + (/^[^a-z\u00C0-\u00FE]*[a-z\u00C0-\u00FE][^A-Z]*[A-Z]/.test(word) ? 1 : 0);
/** What no word of code is like: a sign that is typed before its letter has none after it ("this", "at"), one that is typed after it has none before it ("new"), or a vowel has a second one ("An"). Of three English words two are. */
const broken = (word: string, ml: string) => /[st](?![A-Za-z\u00A1-\u00FE[\]\\^_`{|}])/.test(word) || /(?:^|[^\u0D00-\u0D7F\d-])[\u0D02\u0D3E-\u0D57]|[\u0D05-\u0D14][\u0D3E-\u0D57]|[\u0D3E-\u0D4C\u0D57][\u0D3E-\u0D4C\u0D57]/.test(ml);
/** What speaks for `word` being code: how well every letter of what it would spell follows the ones before it, whether that is a known word, its signs, and its build. */
function weight(word: string, list: Weights): number {
  const ml = fromLegacyText(word);
  let sum = 3 * marksIn(word) - (broken(word, ml) ? 5 : 0);
  for (const w of ml.match(/[\u0D00-\u0D7F]+/g) ?? []) sum += (w.length > 2 && list.words.has(w) ? 4 : 0) + 3 * (w.length + 1) - list.odd(w);
  return sum;
}
/** How much must speak for a text being code. It goes with the word list, that says how likely letters are: ചില (Nne) alone has 5.3 then, and Ben 5.05. */
const ENOUGH = 5.25;
/** The same as one voice of many: an English word speaks against it, but one alone does not outweigh what is clear. */
const speaks = (word: string, list: Weights) => Math.max(-2.5, weight(word, list));
/** Neither a sign of the code nor a capital behind a small letter: no English word below has them, and a word of the code that looks like one mostly does. */
const plain = (word: string) => !/[\u00A1-\u00FE[\]\\^_`{|}]|[a-z][A-Z]/.test(word);
/** English words of which the weight knows too little, because they are so short. The first ones spell nothing in Malayalam, the others do: those are English beside another English word. */
const LITTLE = /^\W*(?:adv|and|bank|by|can|case|date|day|end|even|have|how|join|key|love|low|name|no|now|on|only|sale|same|say|than|them|these|they|time|use)\W*$/i;
const BESIDE = /^\W*(?:a|am|an|be|do|he|i|if|in|new|so|the|then|up|[a-z]\.)\W*$/i;
/** `what` with nothing but marks around it. A sign that is a letter in the code is no mark: Km\§Ä is ഗാനങ്ങൾ, not Km. */
const MARKS = '[^\\w\\u00A1-\\u00FE[\\]\\\\^`{|}]*', only = (what: string, how = '') => new RegExp(`^${MARKS}(?:${what})${MARKS}$`, how);
const SHORT = only('then?|hey');
/** An amount with its unit: 4K, 3D, 5G, 1080p, 10km. The unit may stand by itself behind its number. F is not one of them: behind a number it is എ. */
const AMOUNT = only('\\d[\\d.,]*(?:[dgkp]|km|cm|hr|am|hp|kwh?)', 'i'), UNIT = only('km|cm|hr|am|hp|kwh?', 'i');
/** A grade or a blood group (A+, B+ve), a size, a team or a model (A4, U19, T20, S24), degrees (40°C), a size or a time with a cross (24×7), and No.5. C, F and H before a number are ഇ, എ and ഒ. */
const GRADE = only('(?:AB?|[BCDO])[+-](?:ve)?|[ABDEGI-Z]-?\\d{1,4}\\+?|(?:\\d[\\d.]*)?°[CF]?|\\d[\\d.]*(?:×\\d[\\d.]*)+|No[.:]\\d+');
/** ഇ, എ, ഏ and ഒ are one letter in the code as well. Before a word of the code such an initial belongs to a Malayalam name, also behind an English word: "Music: A. R. Rahman". */
const INITIAL = only('[cfgh]\\.', 'i');
/** Text that has been found to be code as Malayalam. Links and English words that stand in it stay as they are. */
export function readLegacyText(text: string, list: Weights): string {
  const parts = text.match(/(?<!\S)\[[\w .,'-]*\](?=$|[\s.,!?:;])|\S+|\s+/g) ?? [], stays = parts.map((w, i) => (w.search(ASIDE) === 0 && w.split(/\s+/).reduce((n, x) => n + speaks(x, list), 0) < ENOUGH) || w.search(LINK) >= 0 || (plain(w) && LITTLE.test(w)) || AMOUNT.test(w) || GRADE.test(w) || (UNIT.test(w) && /\d$/.test(parts[i - 2] ?? '')) || (LETTER.test(w) && !/[\u00A1-\u00FE[\]\\^_`{|}]/.test(w) && weight(w, list) < -5));
  const words = parts.map((w, i) => i).filter((i) => LETTER.test(parts[i]));
  for (const l of [words, [...words].reverse()]) l.forEach((i, k) => {
    const named = INITIAL.test(parts[i]) && LETTER.test(parts[i + 2] ?? '') && !stays[i + 2];
    if (k && stays[l[k - 1]] && !named && plain(parts[i]) && BESIDE.test(parts[i])) stays[i] = true;
  });
  return parts.map((w, i) => (stays[i] ? w : fromLegacyText(w))).join('');
}
