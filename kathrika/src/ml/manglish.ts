/**
 * Manglish -> Malayalam typing ("malayalam" -> മലയാളം), fully on the device.
 *
 * People spell loosely: "a" may be അ or ആ, "n" may be ന or ണ, doubling is often dropped. Fixed letter rules
 * cannot recover that, so this is a small noisy-channel decoder: every plausible reading of each letter group has
 * a cost, a letter model learnt from a Malayalam word list says how much a word looks like Malayalam, and a word of
 * that list counts by how common it is. English words that are written as they sound have a table (loans.ts).
 *
 * What a reading costs was weighed with the Malayalam part of the Dakshina collection of Google Research (CC BY-SA 4.0,
 * https://github.com/google-research-datasets/dakshina): how native speakers typed 10,000 sentences in English letters.
 */

import { known, TWICE } from './endings';
import { LOANS, spelt } from './loans';

const V = '\u0D4D';

/* ------------------------------------------------------------------ channel: letters -> Malayalam */

type Option = [out: string, cost: number];
type Options = Record<string, Option[]>;

/** "k ക ക്ക:1.6" -> k: [[ക,0],[ക്ക,1.6]] */
function table(src: string): Options {
  const t: Options = {};
  for (const line of src.trim().split('\n')) {
    const [key, ...opts] = line.trim().split(/\s+/);
    t[key] = opts.map((o) => {
      const [s, c] = o.split(':');
      return [s === '_' ? '' : s, c ? +c : 0];
    });
  }
  return t;
}

const CONSONANTS = table(`
k ക ക്ക:1.5 ഖ:3
kk ക്ക
kh ഖ ക:2.4 ഃഖ:1.2 ഘ:2
g ഗ ഗ്ഗ:1.6 ഘ:2.4 ഖ:3.2 ക:3.5 ജ:3.5 ങ്ങ:3.6
gg ഗ്ഗ
gh ഘ ഗ:1.6 ഖ:1.4
ng ങ്ങ ംഗ:0.8 ങ:1.3 ങ്ക:2.2 ൻഗ:2 ംഘ:3
nng ങ്ങ
nk ങ്ക ൻക:1.5 ണ്ക:3
ngk ങ്ക
ngh ംഘ ങ്ഘ:2
gn ഗ്ന ജ്ഞ:1.2
ch ച ച്ച:0.6 ച്ഛ:1 ഛ:2.6
cch ച്ച ച്ഛ:1.4
chch ച്ച
chh ച്ച:0.4 ച്ഛ:0.3 ഛ:0.6
j ജ ജ്ജ:2
jj ജ്ജ
jh ഝ
jn ജ്ഞ
nj ഞ:0.2 ഞ്ഞ:0.2 ഞ്ച:1.2 ഞ്ജ:1.2 ജ്ഞ:1.8
nnj ഞ്ഞ
ny ഞ:1 ന്യ:0.2
nch ഞ്ച
nc ഞ്ച:1
t ട:0.1 റ്റ:1.1 ട്ട:1.3 ത:1.6 ത്ത:2.4 ഠ:2
tt ട്ട:0.1 റ്റ:0.2 ത്ത:1.4
T ട ട്ട:1.2
TT ട്ട
th ത ത്ത:0.7 ത്ഥ:1.6 ഥ:1.3 ദ:2 ഠ:3
tth ത്ത
thth ത്ത
thh ഥ:0.4 ത്ത:0.8
Th ഠ ഥ:1
d ദ:0.3 ഡ:0.3 ട:0.9 ഠ:1.7 ദ്ദ:2 ധ:2 ഡ്ഡ:2.4 ത:2.6 ദ്ധ:3 ഢ:3
dd ദ്ദ:0.2 ഡ്ഡ:0.4 ട്ട:2
D ഡ ട:1.2
dh ധ ദ:0.7 ദ്ധ:1.4 ഥ:1.4 ത:2.4 ഢ:3 ദ്ദ:1.4
ddh ദ്ധ
Dh ഢ
n ന ണ:0.7 ന്ന:1.3 ണ്ണ:2 ഞ:3
nn ന്ന ണ്ണ:0.5 ണ:3.6
N ണ ണ്ണ:1.2
NN ണ്ണ
nt ന്റ ണ്ട:0.8 ന്ത:1.6
ntt ന്റ:0.6 ണ്ട:0.6
nd ണ്ട:0.2 ന്ദ:0.2 ണ്ഡ:2 ന്റ:2 ന്ഡ:2.4
nT ണ്ട
nD ണ്ട ണ്ഡ:1
nth ന്ത ന്ഥ:2
ndh ന്ധ ന്ദ:1.2 ന്ത:1.8
p പ പ്പ:1.4 ഫ:3
pp പ്പ
ph ഫ
f ഫ
ff ഫ്ഫ ഫ:1
b ബ ഭ:1.2
bb ബ്ബ
bh ഭ ബ:4
m മ മ്മ:1.4
mm മ്മ
mp മ്പ ംപ:1.6
mb മ്പ:0.2 ംബ:0.6
y യ യ്യ:1.4
yy യ്യ
r ര റ:0.4 ഴ:3.4
rr റ:0.5 റ്റ:1.5 ര്ര:3
R റ
tr ട്ര ത്ര:0.5
l ല ള:0.6 ല്ല:1.2 ള്ള:1.6
ll ല്ല ള്ള:0.3 ള:3.6
ls ത്സ:0.4
lgh ദ്ഘ:0.5
lbh ത്ഭ:0.2
lm ത്മ:1.2
ts ത്സ:0.2
ths ത്സ:0.2
L ള ള്ള:1.1
LL ള്ള
zh ഴ
v വ വ്വ:1.5
w വ വ്വ:1.5
vv വ്വ
s സ ശ:0.9 ഷ:1.8 സ്സ:2 ശ്ശ:2.5
ss സ്സ ശ്ശ:0.8 സ:3.5
S ശ
sh ഷ:0.2 ശ:0.2 ശ്ശ:1.8 ഷ്ഷ:3 ക്ഷ:3
ssh ശ്ശ:0.3 ഷ്ഷ:1
st സ്റ്റ സ്ത:1 ഷ്ട:1.4 സ്ഥ:2
sht ഷ്ട
shtt ഷ്ട
stt സ്റ്റ
sth സ്ത സ്ഥ:0.3
h ഹ
x ക്സ:0.2 ക്ഷ:0.4
ksh ക്ഷ
kṣ ക്ഷ
q ക
c ക:0.4 ച:1 സ:1.8 ക്ക:1.8
ck ക്ക:0.3 ക:0.6
z സ:0.3 ശ:1.2 ഴ:1.6
`);

/** Vowel after a consonant: written as a sign. "_" is the built-in അ. */
const SIGNS = table(`
a _ ാ:0.8 േ:2.6
aa ാ
A ാ
i ി ീ:1.1 ൈ:1.6
ii ീ
I ീ
ee ീ ി:1.6 േ:2.4 െ:3
u ു:0.1 ൂ:1.2
uu ൂ
U ൂ
oo ൂ ോ:1.3 ു:1.4
e െ:0.1 േ:0.5 ീ:2.6 _:3.5 ി:4.2
ea േ:0.6 ീ:1
E േ
ae േ:0.4 ായേ:3
ai ൈ:0.1 ായി:0.5 യ്:2.5 ായ്:2.5
aai ായി
ay ായ്:0.8 േ:1.2 യ്:1
ei ൈ:0.6 േ:0.8 െയ്:1.2
ey േ:0.8 െയ്:0.6
o ൊ:0.1 ോ:0.5 ൂ:4.4
O ോ
oa ോ:0.3
au ൗ:0.1 ാവു:1.8
ou ൗ:0.4 ൊ:1
ow ൗ:0.5 ൊവ്:2
ru ൃ:0.9
ri ൃ:1.1
y ി:3 ൈ:2.5
ew ൂ:2
ie ീ:3
`);

/** Vowel at the start of a word. */
const INITIALS = table(`
a അ ആ:0.7
aa ആ
A ആ
i ഇ ഈ:1 ഐ:1.2
ii ഈ
I ഈ
ee ഈ ഇ:1.6
u ഉ ഊ:1.2
uu ഊ
U ഊ
oo ഊ:0.2 ഓ:0.8
e എ:0.1 ഏ:0.5 ഇ:1.7 ഈ:1.6
ea ഏ:0.6 ഈ:1
E ഏ
ae ഏ:0.4
ai ഐ
ei ഐ:0.6 ഏ:0.8
o ഒ:0.1 ഓ:0.5
O ഓ
oa ഓ:0.3
au ഔ ഓ:2
ou ഔ:0.4
ru ഋ:1.4 രു
ri ഋ:1.4 രി
ye എ:1.4 ഏ:1.5
`);

const CHILLU: Record<string, string> = { 'ന': 'ൻ', 'ണ': 'ൺ', 'ര': 'ർ', 'റ': 'ർ', 'ല': 'ൽ', 'ള': 'ൾ' };

const maxKey = (t: Options) => Math.max(...Object.keys(t).map((k) => k.length));
const MAX_C = maxKey(CONSONANTS);
const MAX_V = maxKey(SIGNS);

/* ------------------------------------------------------------------ language model */

/** The next letter is guessed from so many before it. */
const PAST = 4;
/** The letters before the next one as a number, 7 bits each, when one more has come. A word begins with 0. */
const after = (past: number, code: number): number => ((past & 0x1fffff) << 7) | (code & 0x7f);
/** Two signs that stand in no word: its end, and what tells how many different letters follow. */
const END = 1, KINDS = 4;

/** How often a letter came after the last `n` of the `past` ones. In plain arrays, as a Map of that many numbers takes ten times the room. */
class Tally {
  private pasts = new Int32Array(1 << 19); private codes = new Uint8Array(1 << 19); private sums = new Float32Array(1 << 19); private size = 0;
  private at(key: number, code: number): number {
    const { pasts, codes } = this, all = codes.length - 1;
    let k = Math.imul(key, 0xcc9e2d51) ^ Math.imul(code, 0x1b873593);
    k = Math.imul(k ^ (k >>> 15), 0x85ebca6b); k = (k ^ (k >>> 13)) & all;
    while (codes[k] && (pasts[k] !== key || codes[k] !== code)) k = (k + 1) & all;
    return k;
  }
  get(past: number, n: number, code: number): number { return this.sums[this.at((past & ((1 << (7 * n)) - 1)) | (n << 28), code)]; }
  /** Says whether it had not come there before. */
  add(past: number, n: number, code: number, w: number): boolean {
    if (this.size > this.codes.length * 0.6) this.grow();
    const key = (past & ((1 << (7 * n)) - 1)) | (n << 28), k = this.at(key, code), first = !this.codes[k];
    if (first) { this.pasts[k] = key; this.codes[k] = code; this.size++; }
    this.sums[k] += w;
    return first;
  }
  private grow() {
    const { pasts, codes, sums } = this, size = codes.length * 2;
    this.pasts = new Int32Array(size); this.codes = new Uint8Array(size); this.sums = new Float32Array(size);
    codes.forEach((code, i) => { if (code) { const k = this.at(pasts[i], code); this.pasts[k] = pasts[i]; this.codes[k] = code; this.sums[k] = sums[i]; } });
  }
}

/** Whether the list says of words that nobody counted them, by a number that ends in 9: the forms that tools/build-words.py has made of common verbs and things, and those of tools/title-words.txt. They are words like others, but little is to be learned from how they are spelt. */
const uncounted = (f: number) => Math.round(f * 10) % 10 === 9;

export class MalayalamModel {
  /** word -> ln(frequency) */
  readonly words = new Map<string, number>();
  private seen = new Tally();
  /** All letters and all words, each as much as it is worth. */
  private letters = 0; private many = 0;
  /** The words whose letters have not been looked at yet. */
  private left: Iterator<[string, number]> | null = this.words.entries();

  /** Lines of "*<ln frequency>" followed by space-separated words, most frequent group first. */
  static parse(data: string): MalayalamModel {
    const m = new MalayalamModel();
    let lf = 0;
    for (const line of data.split('\n')) {
      if (line[0] === '*') { lf = +line.slice(1); continue; }
      if (line) for (const w of line.split(' ')) m.words.set(w, lf);
    }
    return m;
  }

  /** Learns from the words how Malayalam is spelt, for about so many milliseconds. Says whether there is more to learn. It takes a moment on a slow phone, so it is done in pieces. */
  learn(ms = Infinity): boolean {
    for (const end = performance.now() + ms; this.left; ) {
      for (let k = 0; k < 100; k++) {
        const x = this.left.next();
        if (x.done) { this.left = null; return false; }
        const [word, f] = x.value, w = uncounted(f) ? 0.4 : 1 + f * 0.5;
        this.letters += w * (word.length + 1); this.many += w;
        for (let i = 0, past = 0; i <= word.length; i++) {
          const code = i < word.length ? word.charCodeAt(i) & 0x7f : END;
          for (let n = 0; n <= PAST && n < i + 2; n++) if (this.seen.add(past, n, code, w) && n) this.seen.add(past, n, KINDS, 3 * w);
          past = after(past, code);
        }
      }
      if (performance.now() > end) return true;
    }
    return false;
  }

  /** -ln of how likely a letter is after the `past` ones: what is known about long pieces, filled up with what is known about shorter ones. */
  cost(past: number, code: number): number {
    if (this.left) this.learn();
    let p = (this.seen.get(0, 0, code) + 1) / (this.letters + 90);
    for (let n = 1; n <= PAST; n++) {
      const all = n > 1 || past & 0x7f ? this.seen.get(past >> 7, n - 1, past & 0x7f) : this.many; // how often these letters came at all
      if (!all) break;
      const kinds = this.seen.get(past, n, KINDS);
      p = (this.seen.get(past, n, code) + kinds * p) / (all + kinds);
    }
    return -Math.log(p);
  }

  /** The same for a whole word and its end. */
  odd(word: string): number {
    let sum = 0, past = 0;
    for (let i = 0; i <= word.length; i++) { const code = i < word.length ? word.charCodeAt(i) & 0x7f : END; sum += this.cost(past, code); past = after(past, code); }
    return sum;
  }
}

/* ------------------------------------------------------------------ decoder */

/** How unlike Malayalam the letters so far are, and what the next one is guessed from. */
interface Look { past: number; odd: number }
interface State extends Look {
  out: string;
  /** How far it is from what was typed. */
  cost: number;
  /** The look before the last letter, which may still become a chillu or an anusvara. */
  back: Look;
  /** last consonant unit still waiting for its vowel, or '' */
  open: string;
  /** a closed syllable that may not be followed by a vowel (chillu, anusvara) */
  shut: boolean;
  /** Whether it begins with an English word of the table, typed as that is spelt … */
  lent: boolean;
  /** … and was taken from there ('#') or read by its sound (''). Both go on side by side, as the one that looks worse now may be the known word in the end. */
  way: string;
}

const LM_WEIGHT = 0.62;
const BEAM = 40;
/** A word that is one vowel: what it is typed for by people who write Malayalam in English letters, the most frequent first. */
const ALONE = new Map([['a', 'ആ എ അ'], ['e', 'ഈ എ ഇ ഏ'], ['i', 'ഐ ഈ ഇ'], ['o', 'ഓ ഒ'], ['u', 'യു ഉ ഊ']]);
/** An English word of the table with a Malayalam ending: what it costs, and how much the letter guesser has to say about it. */
const LOAN_ODD = 0.3, LOAN_COST = 5;
const look = (model: MalayalamModel, l: Look, code: number): Look => ({ past: after(l.past, code), odd: l.odd + LM_WEIGHT * model.cost(l.past, code) });

/** Phones capitalise the first letter; full capitals are never meant phonetically. */
function tidy(word: string): string {
  if (word.length > 1 && word === word.toUpperCase()) return word.toLowerCase();
  if (/^[A-Z][a-z]*$/.test(word)) return word.toLowerCase();
  return word.replace(/[A-Z]/g, (c) => ('TDNLRSAEIOU'.includes(c) ? c : c.toLowerCase()));
}

const NO_VOWEL = /^[^aeiouy]+$/;
/** What an English word goes on with when it has a Malayalam ending: schoolil, indiayude, busukal, videokk, cameraykk. */
const ENDING = /^(?:[aeiou]|y[aeiou]|kal|y?kk|kar)/;
/** An ending counts where it was typed to its end: there is no ല്ല in "mizhikalal" and no ണ് in "kozhikkodan". But who writes ന് and എന്ന് with their n alone (rahulin) or ആണ് where no ൻ can stand, behind ൻ, ൾ, ം, ു and what has been (achanan, pirannalan, kazhinjathan), means that. */
const CUT = /(?:(?:[നളമ]|ുവ|(.)്\1ത)ാണ|(?:ി|ന്)ന)്$/;
/** The same for who writes ആണ് with both its letters: superaan, adipoliyaan. */
const CUT_AAN = /(?:ാണ|(?:ി|ന്)ന)്$/;
/** A word that the list does not have is less common than those that it has (4 and more). */
const LESS = 3.9;
const LONGEST = Math.max(...[...LOANS.keys()].map((w) => w.length));
/** The consonant that comes back when a word goes on that has ended without a vowel: ഫോൺ, ഫോണിൽ; കാർ, കാറിൽ; ഫിലിം, ഫിലിമിൽ. Our own towns and family names have ര there: മൈസൂർ, മൈസൂരിൽ; നായർ, നായരുടെ. */
const WAKES: Record<string, string> = { 'ൻ': 'ന', 'ൺ': 'ണ', 'ർ': 'റ', 'ൽ': 'ല', 'ൾ': 'ള', 'ം': 'മ' }, OURS = /(?:[പലണതസ]ൂ|നായ|മ്പ്യാ)ർ$/;
/** An English word as it stands before an ending, and its last consonant if that is still open for a vowel. */
const waken = (word: string): [out: string, open: string] => {
  const end = word[word.length - 1], open = end === V ? word[word.length - 2] : OURS.test(word) ? 'ര' : WAKES[end] ?? '';
  return open ? [word.slice(0, end === V ? -2 : -1) + (TWICE.test(word) ? open + V : '') + open, open] : [word, ''];
};

export function suggest(word: string, model: MalayalamModel, limit = 5): string[] {
  const src = tidy(word).replace(/[^A-Za-z]/g, '');
  if (!src || src.length > 28) return [];
  const alone = ALONE.get(src.toLowerCase());
  if (alone) return alone.split(' ').slice(0, limit);
  const n = src.length;
  const beams: Map<string, State>[] = Array.from({ length: n + 1 }, () => new Map());

  const push = (pos: number, s: State, add: string, cost: number, open: string, shut: boolean) => {
    let now: Look = s, { back } = s;
    for (let i = 0; i < add.length; i++) { back = now; now = look(model, now, add.charCodeAt(i) & 0x7f); }
    const out = s.out + add, c = s.cost + cost, { past, odd } = now;
    const at = beams[pos], as = out + (open ? '+' : ''), key = s.way + as, old = at.get(key), lent = s.lent || !!old?.lent || at.has(`#${as}`);
    if (!old || old.cost + old.odd > c + odd) at.set(key, { out, past, odd, cost: c, back, open, shut, lent, way: s.way });
    else old.lent = lent;
  };

  const none: Look = { past: 0, odd: 0 };
  beams[0].set('', { ...none, out: '', cost: 0, back: none, open: '', shut: false, lent: false, way: '' });
  const done = new Map<string, number>(), cut = /aan$/i.test(src) ? CUT_AAN : CUT;
  /**
   * The English words that this typing begins with, as known ones: with an ending they are what somebody means who has spelt them so (ideayanu, beachile), also without their silent e (officil).
   * "bankil" has nothing of "bangle", though the two sound alike. That email and bottle are things and no places is shown by a second form.
   */
  const table = new Map<string, number>(), english = new Set<string>();
  for (let len = Math.min(LONGEST, n - 1); len > 2; len--) for (const e of ['', 'e']) { const w = LOANS.get(src.slice(0, len).toLowerCase() + e); if (w) table.set(w, 9).set(w.replace(/ിൽ$/, 'ിലിന്റെ'), 9); }
  /** ln of how common a reading is: a word of the list, one that is made of these, or an English one with an ending. */
  const common = (out: string, whole: boolean, lent: boolean): number => {
    const own = model.words.get(out), made = own === undefined && (whole || cut.test(out)) ? known(model.words, out) : undefined, by = whole && lent ? known(table, out) : undefined;
    if (by !== undefined) english.add(out);
    return Math.max(own ?? -Infinity, Math.min(made ?? -Infinity, LESS), by ?? -Infinity);
  };
  // an English word that goes on with a Malayalam ending is one of the beginnings
  for (let len = Math.min(LONGEST, n - 1); len > 2; len--) {
    const word = LOANS.get(src.slice(0, len).toLowerCase());
    if (!word || !ENDING.test(src.slice(len))) continue;
    const [out, open] = waken(word);
    let now = none, back = none;
    for (const c of out) { back = now; now = look(model, now, c.charCodeAt(0) & 0x7f); }
    beams[len].set(`#${out}${open ? '+' : ''}`, { out, past: now.past, odd: now.odd * LOAN_ODD, cost: LOAN_COST, back: { past: back.past, odd: back.odd * LOAN_ODD }, open: open && out[out.length - 2] === V ? open + '*' : open, shut: false, lent: true, way: '#' });
  }

  for (let i = 0; i <= n; i++) {
    const states = [...beams[i].values()].sort((a, b) => a.cost + a.odd - b.cost - b.odd).slice(0, BEAM);
    for (const s of states) {
      if (i === n) {
        const end = (out: string, extra: number, l: Look) => {
          const { odd } = look(model, l, END), f = common(out, extra < 1, s.lent), old = done.get(out);
          // a word that is known need not look like one: there it counts how common it is
          const c = s.cost + extra + Math.min(odd, 6 - f * 0.8 + odd * 0.3);
          if (old === undefined || old > c) done.set(out, c);
        };
        /** The last consonant as a letter of its own that closes the word. */
        const shut = (as: string, extra: number) => end(s.out.slice(0, -1) + as, extra, look(model, s.back, as.charCodeAt(0) & 0x7f));
        if (s.open) {
          const chillu = s.open.length === 1 && CHILLU[s.open];
          if (chillu) shut(chillu, s.open === 'റ' ? 0.8 : 0);
          if (s.open === 'മ') shut('ം', 0);
          end(s.out + V, chillu || s.open === 'മ' ? 1.6 : 0, look(model, s, V.charCodeAt(0) & 0x7f));
        }
        end(s.out, s.open ? 3 : 0, s);
        continue;
      }

      // vowels
      for (let len = Math.min(MAX_V, n - i); len > 0; len--) {
        const key = src.slice(i, i + len);
        if (s.open) {
          // "ay" is േ as in "day", but not before the ending of "to": ammaykku, vimalaykku
          for (const [o, c] of SIGNS[key] ?? []) if ((o || key !== 'e' || i + 1 < n) && !(key === 'ay' && o === 'േ' && src.startsWith('kk', i + len))) push(i + len, s, o, c, '', false);
        } else if (!s.out) {
          for (const [o, c] of INITIALS[key] ?? []) push(i + len, s, o, c, '', false);
        } else if (!s.shut) {
          // a vowel after a vowel is written with a glide: "priya", "poovukal" typed as "pria", "pookal"
          // വ after a rounded one, but after ോ mostly യ: പോയി, വീഡിയോയിൽ, and നാഗർകോവിൽ
          const last = s.out[s.out.length - 1], glides = 'ൊോ'.includes(last) ? 'യവ' : 'ുൂൌൗ'.includes(last) ? 'വ' : 'യ';
          for (const glide of glides) for (const [o, c] of SIGNS[key] ?? []) push(i + len, s, glide + o, c + (glide === 'വ' && glides.length > 1 ? 2 : 1.3), '', false);
          for (const [o, c] of INITIALS[key] ?? []) push(i + len, s, o, c + 3.2, '', false);
        }
      }
      // final or pre-consonant y as a vowel: kutty, baby
      if (src[i] === 'y' && s.open && (i + 1 === n)) push(i + 1, s, 'ി', 0.3, '', false);
      // word-final u is usually the half-vowel: "athu" അത്
      if (src[i] === 'u' && s.open && i + 1 === n) push(i + 1, s, V, 0.05, '', false);
      // silent e in English spellings of places and loan words: Kozhikode, cake
      if (src[i] === 'e' && s.open && i + 1 === n) push(i + 1, s, V, 2.4, '', false);
      if (src[i] === 'c' && 'iey'.includes(src[i + 1] ?? '-') && !s.open) push(i + 1, s, 'സ', 0.2, 'സ', false);

      // consonants
      for (let len = Math.min(MAX_C, n - i); len > 0; len--) {
        const opts = CONSONANTS[src.slice(i, i + len)];
        if (!opts) continue;
        for (const [o, c] of opts) {
          // g is ജ as in "gel" before e, i and y only, and ക, ഖ or ങ്ങ only between vowels
          if (len === 1 && src[i] === 'g' && (o === 'ജ' ? !'eiy'.includes(src[i + 1] ?? '-') : 'കഖങ'.includes(o[0]) && (!i || src[i - 1] === 'g' || (i + 1 < n && !'aeiouy'.includes(src[i + 1]))))) continue;
          const last = o[o.length - 1];
          const unit = o.length === 1 ? o : last + '*';
          if (s.open) {
            // close the previous consonant: as a chillu or anusvara, or join with virama
            const lone = s.open.length === 1;
            if (lone && CHILLU[s.open]) {
              const t = { ...s, ...s.back, out: s.out.slice(0, -1) };
              push(i + len, t, CHILLU[s.open] + o, c + (s.open === 'ര' || s.open === 'റ' ? 0 : 0.35), unit, false);
            }
            if (s.open === 'മ') {
              const t = { ...s, ...s.back, out: s.out.slice(0, -1) };
              push(i + len, t, 'ം' + o, c, unit, false);
            }
            if (!'ംഃൻ'.includes(o[0])) push(i + len, s, V + o, c + (s.open === 'ര' && o !== 'യ' ? 1.4 : 0.1), unit, false);
          } else push(i + len, s, o, c, unit, false);
        }
      }
    }
  }

  const ranked = [...done].sort((a, b) => a[1] - b[1]).map(([w]) => w);
  // letter by letter: what has no vowel, and what is in capitals and is no common word
  const low = src.toLowerCase(), first = LOANS.get(low) ?? (NO_VOWEL.test(low) || (n > 1 && n < 7 && word === word.toUpperCase() && known(model.words, ranked[0]) === undefined && !english.has(ranked[0])) ? spelt(low) : undefined);
  return (first ? [first, ...ranked.filter((w) => w !== first)] : ranked).slice(0, limit);
}

/** What shows that a word in English letters goes on, or is part of a name or an address: more of it, a digit, one of these signs. A plus with nothing behind it belongs to it, as in "C++". */
const GOES_ON = /^(?:[\p{Script=Latin}\p{M}\p{N}@_]|\+(?![a-z])|['’][a-z])/iu;
/** What is in front of the rest of a name or an address. */
const IN_NAME = /(?:(?:@|www\.|https?:)\S*|[_\p{Script=Latin}])$/iu;
/** Short forms that have a vowel. */
const SHORT = /^(?:mob|tel|nos|etc|govt|dept|approx)$/;
/** Short forms in capitals that spell a word as well (CAA: ചായ, SIT: സീറ്റ്). In a title in capitals only this list tells them from one. AIR and CAT are that only before a number, and as long as one may still be typed (NEET AIR 45, but AIR INDIA and ON AIR), and who asks something is no WHO. */
const FORMS = /^(?:AAP|ACCA|ADM|AED|AM[CU]|ANC|ASI|BEO|CA[AG]|CCU|CET|CGI|CI[AD]|CITU|COD|COO|CUET|DDE|DIY|DOP|EAM|ECI|ENT|ESI|FIR|GRE|IC[CT]|ICICI|IGI|IIT|INC|IPO|IS[IOST]|IT[CIR]|KA[ST]|MES|MGNREGA|MIT|NAAC|NICU|NIT|NOC|ODI|OEC|PAC|POV|PUC|SAARC|SAT|SI[PT]|SO[PS]|TET|TTE|UHD|UPA?|UTI|VAT|VIT|WHO(?!\s(?:IS|AM|AR))|(?:AIR|CAT)(?=[\s:#-]{1,2}$|[\s:#-]*\d))\b/;
/** Words of two letters that are read in a title in capitals. Any other two are somebody's initials there (EP JAYARAJAN), and so are A and M without "I" (AM ARIFF) or "who" (WHO AM I). */
const LITTLE = /^(?:GO|H[AO]|IF|N[IO]|OR|PO|SO|VA|Y[AO])$/, I_AM = /(?:^|[^A-Za-z])(?:[Iഐ]|WHO|ഹൂ)\s+$/, AM_I = /(?:^|[^A-Za-z])(?:AM|ആം)\s+$/;
/**
 * Whether a word in capitals is `read` letter by letter. One of two or three letters mostly is (LED, 10 AM). But where the next word is in capitals too, it is part of a whole title in them,
 * and an ordinary word (ORU NALLA DIVASAM) like the longer ones; and some are said as a word wherever they stand (NEW).
 */
function inLetters(w: string, before: string, after: string, read: (w: string) => string | undefined): boolean {
  const letters = spelt(w);
  const loan = LOANS.get(w.toLowerCase());
  return FORMS.test(w + after) || read(w) === letters || (w.length < 3 && (w === 'AM' ? !I_AM.test(before) : !loan && !LITTLE.test(w))) || (w.length < 4 && !/^\s[A-Z]{2}/.test(after) && (loan ?? letters) === letters);
}

/**
 * Whether a word stays in English letters while Malayalam is being typed, by itself and by what is in front of it and behind it. Names and addresses do, and short forms:
 * they have no vowel, which every Malayalam word has (kg, Rs, Dr), or they are written in capitals (LED, MBA, SSLC, 10 AM).
 */
export function staysEnglish(w: string, before: string, after: string, read: (w: string) => string | undefined): boolean {
  const low = w.toLowerCase(), n = w.length;
  return !/^[a-z]+$/.test(low) || GOES_ON.test(after) || IN_NAME.test(before) || SHORT.test(low)
    || (NO_VOWEL.test(low) && !LOANS.has(low)) || (n > 1 && w === w.toUpperCase() && inLetters(w, before, after, read))
    // initials with blanks between them (A R Rahman, Q & A): a vowel is a word of its own only in front of one in small letters (E lokam, but E Sreedharan), and "I" of any
    || (n < 2 && w < 'a' && !(w === 'I' && AM_I.test(before)) && (!(w === 'I' ? /^\s+[A-Za-z]{2}/ : /^\s+[a-z]{2}/).test(after) || /(?:^|[^A-Za-z])[A-Z]\s$/.test(before)))
    // marks, initials and numbers (A+, A. R. Rahman, M.A, A/C, No. 1, 10A), blood groups (O+ve), the hour (10 am), what somebody has studied (B.Tech)
    || ((n < 2 || w === 'No') && /^[+.:/&-]/.test(after)) || (n < 2 && /(?:\d|[a-z][./&])$/i.test(before)) || (low === 've' && /(?:^|[^a-z])(?:ab?|b|o)[+-]$/i.test(before))
    || (low === 'am' && /\d\s?$/.test(before)) || (/^(?:tech|com|ed|phil|pharm)$/.test(low) && /(?:^|[^a-z])[bdm]\.$/i.test(before));
}

/** Stretches of a text that stay in English letters: what was there before, and what was pasted. Only words typed now become Malayalam. */
export type Kept = readonly (readonly [from: number, to: number])[];

/** Where a text has changed: from `a` to `b` in what it `was` there stands now what goes from `a` to the caret `c`. */
export function changed(was: string, now: string, c: number): [a: number, b: number] {
  const more = now.length - was.length;
  let a = 0;
  while (a < c && a < c - more && was[a] === now[a]) a++;
  return [a, Math.max(a, c - more)];
}

/**
 * The same stretches after the text `was` has become `now`, with the caret `c` behind what is new. The new part belongs to them if it was
 * pasted, and also if it is more than one word: a phone's keyboard hands over what is on its own clipboard like something typed.
 */
export function keptIn(kept: Kept, was: string, now: string, c: number, pasted = false): Kept {
  if (was === now) return kept;
  const more = now.length - was.length, [a, b] = changed(was, now, c), out: [number, number][] = [];
  for (const [x, y] of kept) { if (x < a) out.push([x, Math.min(y, a)]); if (y > b) out.push([Math.max(x, b) + more, y + more]); }
  if (pasted || /\p{L}\p{M}*[^\p{L}\p{M}]+\p{L}/u.test(now.slice(a, c))) out.push([a, c]);
  return out;
}

/** Converts whole text, leaving numbers, punctuation and Malayalam as they are. */
export const manglishToMalayalam = (text: string, model: MalayalamModel): string =>
  text.replace(/[A-Za-z]+/g, (w) => suggest(w, model, 1)[0] ?? w);
