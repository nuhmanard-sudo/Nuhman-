/** Which way text runs. The levels of the Unicode bidirectional algorithm (UAX #9, without its invisible marks), and the order of pieces from left to right. */

type Kind = 'L' | 'R' | 'AL' | 'EN' | 'AN' | 'ES' | 'ET' | 'CS' | 'NSM' | 'WS' | 'ON';

const RTL = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC\u{10800}-\u{10FFF}\u{1E800}-\u{1EFFF}]/u;
/** Has letters that are written from right to left. */
export const hasRtl = (s: string): boolean => RTL.test(s);

const within = (c: number, l: readonly (readonly [number, number])[]) => l.some(([a, b]) => c >= a && c <= b);
/** Right-to-left scripts other than Arabic and its relatives. Digits after those keep running with the text around them. */
const HEBREW = [[0x590, 0x5ff], [0x7c0, 0x85f], [0xfb1d, 0xfb4f], [0x10800, 0x10cff], [0x1e800, 0x1ec6f]] as const;
/** Signs among the right-to-left letters that have no direction of their own. */
const SIGNS = [[0x606, 0x607], [0x60e, 0x60f], [0x6de, 0x6de], [0x6e9, 0x6e9], [0x7f6, 0x7f9], [0xfd3e, 0xfd4f], [0xfdcf, 0xfdcf], [0xfdfd, 0xfdff]] as const;
const ARABIC_NUMBER = [[0x600, 0x605], [0x660, 0x669], [0x66b, 0x66c], [0x6dd, 0x6dd], [0x890, 0x891], [0x8e2, 0x8e2]] as const;

function kindOf(ch: string): Kind {
  const c = ch.codePointAt(0)!;
  if (c < 128) {
    if (c >= 48 && c <= 57) return 'EN';
    if ((c | 32) >= 97 && (c | 32) <= 122) return 'L';
    if (c === 43 || c === 45) return 'ES';
    if (c >= 35 && c <= 37) return 'ET';
    if (c === 44 || c === 46 || c === 47 || c === 58) return 'CS';
    return c <= 32 ? 'WS' : 'ON';
  }
  if (c === 0x200e) return 'L';
  if (c === 0x200f) return 'R';
  if (c === 0x61c) return 'AL';
  if (within(c, ARABIC_NUMBER)) return 'AN';
  if (c >= 0x6f0 && c <= 0x6f9) return 'EN';
  if (/[\p{Mn}\p{Me}]/u.test(ch)) return 'NSM';
  if (c === 0x60c || c === 0xa0) return 'CS';
  if (c === 0x2212 || c === 0xfb29) return 'ES';
  if (c !== 0x60b && c !== 0x7fe && c !== 0x7ff && (c === 0x66a || c === 0x609 || c === 0x60a || c === 0xb0 || c === 0xb1 || (c >= 0x2030 && c <= 0x2034) || /\p{Sc}/u.test(ch))) return 'ET';
  if (RTL.test(ch)) return within(c, SIGNS) ? 'ON' : within(c, HEBREW) ? 'R' : 'AL';
  if (/[\u00B2\u00B3\u00B9\u2070\u2074-\u2079\u2080-\u2089]/.test(ch)) return 'EN';
  if (/[\p{L}\p{Nd}\p{Nl}\p{Mc}]/u.test(ch)) return 'L';
  return /[\p{Z}\u0085]/u.test(ch) ? 'WS' : 'ON';
}

const OPEN = '([{〈《「『【〔〖（［｛', CLOSE = ')]}〉》」』】〕〗）］｝';

/** One number for each letter: even runs to the right, odd to the left. `base` is the direction of the whole line. */
export function levels(s: string, base: 0 | 1): Uint8Array {
  const n = s.length, out = new Uint8Array(n);
  if (!base && !RTL.test(s)) return out;
  const own: 'L' | 'R' = base ? 'R' : 'L', t: Kind[] = [];
  for (const ch of s) { const k = kindOf(ch); for (let i = 0; i < ch.length; i++) t.push(k); }
  // marks belong to the letter before them
  for (let i = 0; i < n; i++) if (t[i] === 'NSM') t[i] = i ? t[i - 1] : own;
  // digits, and the signs that belong to them
  let last: Kind = own as Kind;
  for (let i = 0; i < n; i++) { if (t[i] === 'L' || t[i] === 'R' || t[i] === 'AL') last = t[i]; else if (t[i] === 'EN' && last === 'AL') t[i] = 'AN'; }
  for (let i = 0; i < n; i++) if (t[i] === 'AL') t[i] = 'R';
  for (let i = 1; i < n - 1; i++) if (t[i - 1] === t[i + 1] && ((t[i - 1] === 'EN' && (t[i] === 'ES' || t[i] === 'CS')) || (t[i - 1] === 'AN' && t[i] === 'CS'))) t[i] = t[i - 1];
  for (let i = 0; i < n; i++) {
    if (t[i] !== 'ET') continue;
    let j = i;
    while (j < n && t[j] === 'ET') j++;
    if ((i && t[i - 1] === 'EN') || t[j] === 'EN') t.fill('EN', i, j);
    i = j - 1;
  }
  for (let i = 0; i < n; i++) if (t[i] === 'ES' || t[i] === 'ET' || t[i] === 'CS') t[i] = 'ON';
  last = own;
  for (let i = 0; i < n; i++) { if (t[i] === 'L' || t[i] === 'R') last = t[i]; else if (t[i] === 'EN' && last === 'L') t[i] = 'L'; }
  // brackets go with what they hold
  const side = (k: Kind): 'L' | 'R' | '' => (k === 'L' ? 'L' : k === 'R' || k === 'EN' || k === 'AN' ? 'R' : ''), found: [number, number][] = [], open: [string, number][] = [];
  for (let i = 0; i < n && open.length < 64; i++) {
    if (t[i] !== 'ON') continue;
    if (OPEN.includes(s[i])) open.push([CLOSE[OPEN.indexOf(s[i])], i]);
    else if (CLOSE.includes(s[i])) for (let k = open.length - 1; k >= 0; k--) if (open[k][0] === s[i]) { found.push([open[k][1], i]); open.length = k; break; }
  }
  for (const [a, b] of found.sort((x, y) => x[0] - y[0])) {
    let same = false, other = false;
    for (let i = a + 1; i < b; i++) { const d = side(t[i]); if (d === own) same = true; else if (d) other = true; }
    if (!same && !other) continue;
    let k: 'L' | 'R' = own;
    if (!same) { let i = a - 1; while (i >= 0 && !side(t[i])) i--; k = (i >= 0 && side(t[i])) || own; }
    t[a] = t[b] = k;
  }
  // spaces and other signs go with their neighbours when both run the same way, else with the line
  for (let i = 0; i < n; i++) {
    if (side(t[i])) continue;
    let j = i;
    while (j < n && !side(t[j])) j++;
    const a = i ? side(t[i - 1]) : own, b = j < n ? side(t[j]) : own;
    t.fill((a === b && a) || own, i, j);
    i = j - 1;
  }
  for (let i = 0; i < n; i++) out[i] = base ? (t[i] === 'R' ? 1 : 2) : t[i] === 'L' ? 0 : t[i] === 'R' ? 1 : 2;
  return out;
}

/** The order in which pieces stand from left to right. */
export function visual(l: ArrayLike<number>): number[] {
  const o = Array.from({ length: l.length }, (_, i) => i);
  let top = 0, odd = 99;
  for (let i = 0; i < l.length; i++) { top = Math.max(top, l[i]); if (l[i] & 1) odd = Math.min(odd, l[i]); }
  for (let k = top; k >= odd; k--) {
    for (let i = 0; i < o.length; i++) {
      if (l[o[i]] < k) continue;
      let j = i;
      while (j < o.length && l[o[j]] >= k) j++;
      for (let a = i, b = j - 1; a < b; a++, b--) [o[a], o[b]] = [o[b], o[a]];
      i = j;
    }
  }
  return o;
}

/** The same for the `dir` of a field. */
export const wayOf = (s: string): 'rtl' | 'ltr' | 'auto' => { const l = leftward(s); return l === undefined ? 'auto' : l ? 'rtl' : 'ltr'; };

/** Whether a line runs from right to left: the way most of its words do, or the first when it is a tie. Nothing for a line without letters. */
export function leftward(s: string): boolean | undefined {
  if (!RTL.test(s)) return /\p{L}/u.test(s) ? false : undefined;
  let r = 0, l = 0, first = 0;
  for (const w of s.split(/\s+/)) {
    const m = /\p{L}/u.exec(w), d = !m ? 0 : RTL.test(m[0]) ? 1 : -1;
    if (d > 0) r++; else if (d < 0) l++;
    first ||= d;
  }
  return r + l ? (r === l ? first > 0 : r > l) : undefined;
}
