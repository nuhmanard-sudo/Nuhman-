/**
 * Manglish -> Malayalam typing ("malayalam" -> മലയാളം), fully on the device.
 *
 * People spell loosely: "a" may be അ or ആ, "n" may be ന or ണ, doubling is often dropped. Fixed letter rules
 * cannot recover that, so this is a small noisy-channel decoder: every plausible reading of each letter group has
 * a cost, a character 4-gram model built from a Malayalam word list says which sequences look like Malayalam,
 * and known words get a bonus by frequency.
 */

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
kh ഖ ക:2.4
g ഗ ഗ്ഗ:2.4
gg ഗ്ഗ
gh ഘ ഗ:1.6
ng ങ്ങ ംഗ:0.8 ങ:2 ങ്ക:2.2 ൻഗ:2
nng ങ്ങ
nk ങ്ക ൻക:1.5 ണ്ക:3
ngk ങ്ക
ngh ംഘ ങ്ഘ:2
gn ഗ്ന ജ്ഞ:1.2
ch ച ച്ച:0.6 ച്ഛ:1 ഛ:2.6
cch ച്ച
chch ച്ച
chh ച്ച:0.4 ച്ഛ:0.3 ഛ:0.6
j ജ ജ്ജ:2
jj ജ്ജ
jh ഝ
jn ജ്ഞ
nj ഞ:0.2 ഞ്ഞ:0.2 ഞ്ച:1.2 ഞ്ജ:1.2
nnj ഞ്ഞ
ny ഞ:1 ന്യ:0.2
nch ഞ്ച
nc ഞ്ച:1
t ട:0.1 റ്റ:1.1 ട്ട:1.3 ത:1.6 ത്ത:2.4
tt ട്ട:0.1 റ്റ:0.2 ത്ത:1.4
T ട ട്ട:1.2
TT ട്ട
th ത ത്ത:0.7 ഥ:1.8 ദ:2 ഠ:3 ത്:4
tth ത്ത
thth ത്ത
thh ഥ:0.4 ത്ത:0.8
Th ഠ ഥ:1
d ദ:0.3 ഡ:0.3 ട:0.9 ദ്ദ:2 ഡ്ഡ:2.4 ത:2.6
dd ദ്ദ:0.2 ഡ്ഡ:0.4 ട്ട:2
D ഡ ട:1.2
dh ധ ദ:0.7 ദ്ധ:1.4 ത:2.4 ഢ:3
ddh ദ്ധ
Dh ഢ
n ന ണ:0.7 ന്ന:1.3 ണ്ണ:2 ഞ:3
nn ന്ന ണ്ണ:0.5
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
ff ഫ്ഫ
b ബ ഭ:1.2
bb ബ്ബ
bh ഭ
m മ മ്മ:1.4
mm മ്മ
mp മ്പ ംപ:1.6
mb മ്പ:0.2 ംബ:0.6
y യ യ്യ:1.4
yy യ്യ
r ര റ:0.4
rr റ:0.5 റ്റ:1.5 ര്ര:3
R റ
tr ട്ര ത്ര:0.5
l ല ള:0.6 ല്ല:1.2 ള്ള:1.6
ll ല്ല ള്ള:0.3
L ള ള്ള:1.1
LL ള്ള
zh ഴ
v വ വ്വ:1.5
w വ വ്വ:1.5
vv വ്വ
s സ ശ:0.9 ഷ:1.8 സ്സ:2
ss സ്സ ശ്ശ:0.8
S ശ
sh ഷ:0.2 ശ:0.2 ശ്ശ:1.8 ഷ്ഷ:3
ssh ശ്ശ:0.3 ഷ്ഷ:1
st സ്റ്റ സ്ത:1 ഷ്ട:1.4
sht ഷ്ട
sth സ്ത സ്ഥ:0.3
h ഹ
x ക്സ:0.2 ക്ഷ:0.4
ksh ക്ഷ
kṣ ക്ഷ
q ക
c ക:0.4 ച:1 സ:1.4 ക്ക:1.8
ck ക്ക:0.3 ക:0.6
z സ:0.3 ശ:1.2 ഴ:1.6
`);

/** Vowel after a consonant: written as a sign. "_" is the built-in അ. */
const SIGNS = table(`
a _ ാ:0.8
aa ാ
A ാ
i ി ീ:1.1
ii ീ
I ീ
ee ീ ി:1.6 േ:2.4 െ:3
u ു:0.1 ൂ:1.2
uu ൂ
U ൂ
oo ൂ ോ:1.3 ു:1.4
e െ:0.1 േ:0.5 ീ:2.6
ea േ:0.6 ീ:1
E േ
ae േ:0.4 ായേ:3
ai ൈ:0.1 ായി:0.5
aai ായി
ay ായ്:0.8 േ:1.2 യ്:1
ei ൈ:0.6 േ:0.8 െയ്:1.2
ey േ:0.8 െയ്:0.6
o ൊ:0.1 ോ:0.5
O ോ
oa ോ:0.3
au ൗ:0.1 ാവു:1.8
ou ൗ:0.4 ൊ:1
ow ൗ:0.5 ൊവ്:2
ru ൃ:0.9
ri ൃ:1.1
`);

/** Vowel at the start of a word. */
const INITIALS = table(`
a അ ആ:0.7
aa ആ
A ആ
i ഇ ഈ:1
ii ഈ
I ഈ
ee ഈ ഇ:1.6
u ഉ ഊ:1.2
uu ഊ
U ഊ
oo ഊ:0.2 ഓ:0.8
e എ:0.1 ഏ:0.5 ഇ:2
ea ഏ:0.6 ഈ:1
E ഏ
ae ഏ:0.4
ai ഐ
ei ഐ:0.6 ഏ:0.8
o ഒ:0.1 ഓ:0.5
O ഓ
oa ഓ:0.3
au ഔ
ou ഔ:0.4
ru ഋ:1.4 രു
ri ഋ:1.4 രി
`);

const CHILLU: Record<string, string> = { 'ന': 'ൻ', 'ണ': 'ൺ', 'ര': 'ർ', 'റ': 'ർ', 'ല': 'ൽ', 'ള': 'ൾ' };

const maxKey = (t: Options) => Math.max(...Object.keys(t).map((k) => k.length));
const MAX_C = maxKey(CONSONANTS);
const MAX_V = maxKey(SIGNS);

/* ------------------------------------------------------------------ language model */

const ORDER = 4;
const SIZE = 1 << 20;
const slot = (n: number, key: number) => (Math.imul(key * 4 + n, 2654435761) >>> 12) & (SIZE - 1);

export class MalayalamModel {
  /** word -> ln(frequency) */
  readonly words = new Map<string, number>();
  private counts = [1, 2, 3, 4].map(() => new Float32Array(SIZE));
  private total = 0;

  /** Lines of "*<ln frequency>" followed by space-separated words, most frequent group first. */
  static parse(data: string): MalayalamModel {
    const m = new MalayalamModel();
    let lf = 0;
    for (const line of data.split('\n')) {
      if (line[0] === '*') { lf = +line.slice(1); continue; }
      if (line) for (const w of line.split(' ')) m.add(w, lf);
    }
    return m;
  }

  add(word: string, lnFreq: number) {
    const had = this.words.get(word);
    if (had !== undefined && had >= lnFreq) return;
    this.words.set(word, lnFreq);
    if (had !== undefined) return;
    const w = 1 + lnFreq * 0.5;
    let h = 0; // up to three previous letters, 7 bits each
    for (let i = 0; i <= word.length; i++) {
      const c = i < word.length ? word.charCodeAt(i) & 0x7f : 1;
      for (let n = 1; n <= ORDER; n++) {
        const hist = n === 1 ? 0 : h & ((1 << (7 * (n - 1))) - 1);
        this.counts[n - 1][slot(n, hist * 128 + c)] += w;
      }
      this.total += w;
      h = ((h << 7) | c) & 0x1fffff;
    }
  }

  /** Context counts are derived by summing, so they are cached per history. */
  private ctx = new Map<number, number>();
  private context(n: number, hist: number): number {
    const k = hist * 8 + n;
    let v = this.ctx.get(k);
    if (v === undefined) {
      v = 0;
      const t = this.counts[n - 1];
      for (let c = 1; c < 128; c++) v += t[slot(n, hist * 128 + c)];
      this.ctx.set(k, v);
    }
    return v;
  }

  /** -ln P(next | history) with stupid backoff. */
  cost(h: number, c: number): number {
    let penalty = 0;
    for (let n = ORDER; n > 1; n--) {
      const hist = h & ((1 << (7 * (n - 1))) - 1);
      const hit = this.counts[n - 1][slot(n, hist * 128 + c)];
      if (hit > 0) return penalty - Math.log(hit / this.context(n, hist));
      penalty += 1.1;
    }
    const hit = this.counts[0][slot(1, c)];
    return penalty - Math.log((hit + 0.1) / (this.total + 10));
  }
}

/* ------------------------------------------------------------------ decoder */

interface State {
  out: string;
  h: number;
  cost: number;
  /** last consonant unit still waiting for its vowel, or '' */
  open: string;
  /** a closed syllable that may not be followed by a vowel (chillu, anusvara) */
  shut: boolean;
}

/** English words that Malayalam speakers write in Malayalam letters, where spelling gives no clue to the sound. */
const LOANS: Record<string, string> = Object.fromEntries(`
video വീഡിയോ|videos വീഡിയോസ്|audio ഓഡിയോ|photo ഫോട്ടോ|photos ഫോട്ടോസ്|like ലൈക്ക്|share ഷെയർ|subscribe സബ്സ്ക്രൈബ്|comment കമന്റ്|channel ചാനൽ
status സ്റ്റാറ്റസ്|story സ്റ്റോറി|reel റീൽ|reels റീൽസ്|viral വൈറൽ|trending ട്രെൻഡിംഗ്|super സൂപ്പർ|love ലവ്|happy ഹാപ്പി|birthday ബർത്ത്ഡേ|morning മോർണിംഗ്
good ഗുഡ്|night നൈറ്റ്|friends ഫ്രണ്ട്സ്|friend ഫ്രണ്ട്|family ഫാമിലി|travel ട്രാവൽ|vlog വ്ലോഗ്|food ഫുഡ്|recipe റെസിപ്പി|offer ഓഫർ|sale സെയിൽ|free ഫ്രീ|new ന്യൂ
music മ്യൂസിക്|song സോങ്ങ്|dance ഡാൻസ്|movie മൂവി|trailer ട്രെയിലർ|teaser ടീസർ|teacher ടീച്ചർ|school സ്കൂൾ|college കോളേജ്|office ഓഫീസ്|phone ഫോൺ|mobile മൊബൈൽ
camera ക്യാമറ|bike ബൈക്ക്|car കാർ|bus ബസ്|train ട്രെയിൻ|police പോലീസ്|doctor ഡോക്ടർ|hospital ഹോസ്പിറ്റൽ|shop ഷോപ്പ്|hotel ഹോട്ടൽ|coffee കോഫി|cake കേക്ക്
time ടൈം|please പ്ലീസ്|thanks താങ്ക്സ്|sorry സോറി|hello ഹലോ|hi ഹായ്|bye ബൈ|ok ഓക്കെ|cinema സിനിമ|team ടീം|goal ഗോൾ|cricket ക്രിക്കറ്റ്|football ഫുട്ബോൾ
eid ഈദ്|mubarak മുബാറക്|christmas ക്രിസ്മസ്|ramadan റമദാൻ|whatsapp വാട്സ്ആപ്പ്|youtube യൂട്യൂബ്|instagram ഇൻസ്റ്റഗ്രാം|facebook ഫേസ്ബുക്ക്|live ലൈവ്|news ന്യൂസ്
`.trim().split(/[|\n]/).map((e) => e.trim().split(' ') as [string, string]));

const LM_WEIGHT = 0.62;
const BEAM = 40;

/** Phones capitalise the first letter; full capitals are never meant phonetically. */
function tidy(word: string): string {
  if (word.length > 1 && word === word.toUpperCase()) return word.toLowerCase();
  if (/^[A-Z][a-z]*$/.test(word)) return word.toLowerCase();
  return word.replace(/[A-Z]/g, (c) => ('TDNLRSAEIOU'.includes(c) ? c : c.toLowerCase()));
}

export function suggest(word: string, model: MalayalamModel, limit = 5): string[] {
  const src = tidy(word).replace(/[^A-Za-z]/g, '');
  if (!src || src.length > 28) return [];
  const n = src.length;
  const beams: Map<string, State>[] = Array.from({ length: n + 1 }, () => new Map());

  const push = (pos: number, s: State, add: string, cost: number, open: string, shut: boolean) => {
    let h = s.h;
    let c = s.cost + cost;
    for (let i = 0; i < add.length; i++) {
      const code = add.charCodeAt(i) & 0x7f;
      c += LM_WEIGHT * model.cost(h, code);
      h = ((h << 7) | code) & 0x1fffff;
    }
    const out = s.out + add;
    const key = out + (open ? '+' : '');
    const old = beams[pos].get(key);
    if (!old || old.cost > c) beams[pos].set(key, { out, h, cost: c, open, shut });
  };

  beams[0].set('', { out: '', h: 0, cost: 0, open: '', shut: false });
  const done = new Map<string, number>();

  for (let i = 0; i <= n; i++) {
    const states = [...beams[i].values()].sort((a, b) => a.cost - b.cost).slice(0, BEAM);
    for (const s of states) {
      if (i === n) {
        const finals: [string, number][] = [];
        if (s.open) {
          const lone = s.open.length === 1;
          if (lone && CHILLU[s.open]) finals.push([s.out.slice(0, -1) + CHILLU[s.open], s.open === 'റ' ? 0.8 : 0]);
          if (s.open === 'മ') finals.push([s.out.slice(0, -1) + 'ം', 0]);
          finals.push([s.out + V, lone && (CHILLU[s.open] || s.open === 'മ') ? 1.6 : 0]);
          finals.push([s.out, 3]);
        } else finals.push([s.out, 0]);
        for (const [out, extra] of finals) {
          // the last letters may have been swapped for a chillu, so score the ending from the text itself
          let h = 0;
          for (const ch of out.slice(-3)) h = ((h << 7) | (ch.charCodeAt(0) & 0x7f)) & 0x1fffff;
          let c = s.cost + extra + LM_WEIGHT * model.cost(h, 1);
          const f = model.words.get(out);
          if (f !== undefined) c -= 2.2 + f * 0.55;
          const old = done.get(out);
          if (old === undefined || old > c) done.set(out, c);
        }
        continue;
      }

      // vowels
      for (let len = Math.min(MAX_V, n - i); len > 0; len--) {
        const key = src.slice(i, i + len);
        if (s.open) {
          for (const [o, c] of SIGNS[key] ?? []) push(i + len, s, o, c, '', false);
        } else if (!s.out) {
          for (const [o, c] of INITIALS[key] ?? []) push(i + len, s, o, c, '', false);
        } else if (!s.shut) {
          // a vowel after a vowel is written with a glide: "priya", "poovukal" typed as "pria", "pookal"
          const glide = /[ാിീെേൈ]$/.test(s.out) || !/[ു-ൂൊ-ൌ]$/.test(s.out) ? 'യ' : 'വ';
          for (const [o, c] of SIGNS[key] ?? []) push(i + len, s, glide + o, c + 1.3, '', false);
          for (const [o, c] of INITIALS[key] ?? []) push(i + len, s, o, c + 3.2, '', false);
        }
      }
      // final or pre-consonant y as a vowel: kutty, baby
      if (src[i] === 'y' && s.open && (i + 1 === n)) push(i + 1, s, 'ി', 0.3, '', false);
      // word-final u is usually the half-vowel: "athu" അത്
      if (src[i] === 'u' && s.open && i + 1 === n) push(i + 1, s, V, 0.2, '', false);
      // silent e in English spellings of places and loan words: Kozhikode, cake
      if (src[i] === 'e' && s.open && i + 1 === n) push(i + 1, s, V, 1.3, '', false);
      if (src[i] === 'c' && 'iey'.includes(src[i + 1] ?? '-') && !s.open) push(i + 1, s, 'സ', 0.2, 'സ', false);

      // consonants
      for (let len = Math.min(MAX_C, n - i); len > 0; len--) {
        const opts = CONSONANTS[src.slice(i, i + len)];
        if (!opts) continue;
        for (const [o, c] of opts) {
          const last = o[o.length - 1];
          const unit = o.length === 1 ? o : last + '*';
          if (s.open) {
            // close the previous consonant: as a chillu or anusvara, or join with virama
            const lone = s.open.length === 1;
            if (lone && CHILLU[s.open]) {
              const t = { ...s, out: s.out.slice(0, -1), h: histOf(s.out.slice(0, -1)) };
              push(i + len, t, CHILLU[s.open] + o, c + (s.open === 'ര' || s.open === 'റ' ? 0 : 0.35), unit, false);
            }
            if (s.open === 'മ') {
              const t = { ...s, out: s.out.slice(0, -1), h: histOf(s.out.slice(0, -1)) };
              push(i + len, t, 'ം' + o, c, unit, false);
            }
            if (o[0] !== 'ം' && o[0] !== 'ൻ') push(i + len, s, V + o, c + (s.open === 'ര' && o !== 'യ' ? 1.4 : 0.1), unit, false);
          } else push(i + len, s, o, c, unit, false);
        }
      }
    }
  }

  const ranked = [...done].sort((a, b) => a[1] - b[1]).map(([w]) => w);
  const loan = LOANS[src.toLowerCase()];
  return (loan ? [loan, ...ranked.filter((w) => w !== loan)] : ranked).slice(0, limit);
}

function histOf(out: string): number {
  let h = 0;
  for (const ch of out.slice(-3)) h = ((h << 7) | (ch.charCodeAt(0) & 0x7f)) & 0x1fffff;
  return h;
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
