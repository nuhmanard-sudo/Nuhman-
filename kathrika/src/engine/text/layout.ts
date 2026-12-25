/** Turns styled text into positioned syllables, lines and words. Works in project pixels. */
import type { Mark, TextStyle } from '../model';
import { clusters, isJoinedScript, normalizeMalayalam, pieces, wordsIn } from '@/ml/script';
import { codesToPua, encodeCluster } from '@/ml/legacy';
import { leftward, levels, visual } from './bidi';
import { fonts, helperFor, mendFor, useFont, type FontUse } from './fonts';
import { groupIn, needsOf, SCRIPTS, type ScriptId } from './scripts';

export type Unit = 'all' | 'line' | 'word' | 'char';

/** One syllable (or emoji, or connected letters) and its left edge. They are listed in the order they are read, whichever way that runs. */
export interface Syl {
  s: string; font: string; x: number; w: number; line: number; word: number; i: number;
  /** How many letters of the text come before it, and how many it is. */
  at: number; n: number;
  /** How far the ink of its word, or its own in letters below each other, goes below the line. */
  low: number;
  /** Written from right to left. */
  rtl?: boolean;
  /** Colour of its own, and which of the marks it is under. */
  c?: string; m?: number;
}
/** A stretch of text that can be drawn with a single call. */
export interface Run { s: string; font: string; x: number; line: number; word: number; c?: string; rtl?: boolean }
/** `low`: how far its ink goes down, `desc` or more where signs hang from the letters, as in ശ്ശൂ. */
export interface Line {
  y: number; x: number; w: number; asc: number; desc: number; low: number; rtl: boolean;
  /** Where letters stand below each other each of them is a line. This is the column it belongs to. */
  col?: { x: number; w: number };
}
export interface Layout {
  px: number; w: number; h: number; asc: number; desc: number;
  syls: Syl[]; runs: Run[]; lines: Line[]; words: number; letters: number;
  /** The text as a whole runs from right to left. */
  rtl: boolean;
  ready: boolean;
}

let measure: CanvasRenderingContext2D | null = null;
const ctx = () => (measure ??= document.createElement('canvas').getContext('2d')!);

/** Ink height of a font, from letters with typical risers and hangers, so centring is right for any font. */
const metrics = new Map<string, { asc: number; desc: number }>();
/** Browsers give the height of ink in whole pixels. In large letters that is exact, whatever size is drawn first. */
const LARGE = 400;
function metricsOf(u: FontUse, say?: ScriptId): { asc: number; desc: number } {
  const key = `${u.key}/${say ?? ''}/${u.legacy?.enc ?? ''}`; // an own font can be told to be of another kind
  let m = u.ready ? metrics.get(key) : undefined;
  if (!m) {
    const c = ctx();
    let s = say ? SCRIPTS[say].say : 'കിമർAg';
    c.font = u.css.replace(/[\d.]+px/, `${LARGE}px`);
    if (u.legacy) s = clusters('കിതൃർമ').map((k) => { const e = encodeCluster(k, u.legacy!); return e ? codesToPua(e) : ''; }).join('') || 'A';
    const b = c.measureText(s);
    m = { asc: b.actualBoundingBoxAscent / LARGE, desc: b.actualBoundingBoxDescent / LARGE };
    if (!(m.asc > 0.2 && m.asc < 3)) m = { asc: 0.8, desc: 0.25 };
    if (u.ready && !u.lost) metrics.set(key, m);
  }
  return m;
}

/** Letter area of Manjari, the size every Malayalam font is brought to. */
const BODY = 0.679;
const sizes = new WeakMap<object, Map<number, number>>();
/** Malayalam fonts differ more than twofold in how large they draw at one size. This evens them out, so changing the font or the weight keeps the text as big as it was. Each weight by itself, or the size of a text would hang on what was drawn before it. */
export function fontScale(id: string, weight: number): number {
  const def = fonts.get(id);
  if (!def || !def.can.has('ml')) return def?.k ?? 1;
  let of = sizes.get(def);
  if (!of) sizes.set(def, (of = new Map()));
  const k = of.get(weight);
  if (k) return k;
  const u = useFont(id, weight, false, 100), c = ctx();
  if (!u.ready) return 1;
  c.font = u.css;
  let h = 0, w = 0, n = 0;
  for (const ch of 'കനമരളവതപ') {
    const e = u.legacy ? encodeCluster(ch, u.legacy) : null;
    if (u.legacy && !e) continue;
    const b = c.measureText(e ? codesToPua(e) : ch);
    h += b.actualBoundingBoxAscent + b.actualBoundingBoxDescent; w += b.width; n++;
  }
  const area = n ? Math.sqrt((h / n) * (w / n)) / 100 : 0, s = area > 0.05 ? Math.max(0.72, Math.min(1.9, BODY / area)) : 1;
  if (!u.lost) of.set(weight, s);
  return s;
}

/** Smallest share of the chosen size that text shrinks to before a long word is broken in two. */
const LEAST = 0.4;

/** `W` is the width of the canvas, or its height for letters that stand below each other. */
export function layoutText(text: string, st: TextStyle, W: number, short: number, marks?: readonly Mark[], shrink = 1): Layout {
  const px = (st.size / 100) * short * fontScale(st.font, st.weight) * shrink;
  const u = useFont(st.font, st.weight, st.italic, px);
  const c = ctx();
  const { asc: A, desc: D } = metricsOf(u);
  const asc = A * px, desc = D * px, lh = px * st.line, gap = st.spacing * px;
  const max = Math.max(px, st.width * W);
  // text that was made smaller to fit may come out a hair wider than planned; that is no reason to break a word
  const most = shrink < 1 && shrink > LEAST ? max * 1.04 : max;

  /** `lv`: which way it runs, as in bidi.ts. */
  type Piece = { s: string; font: string; w: number; x: number; lv: number; n: number; low: number };
  /** `tight`: no space before it. `by`: the direction of that space. `gap`: between its letters. */
  type Word = { p: Piece[]; w: number; m: number; asc: number; desc: number; low: number; lv: number; tight?: boolean; by: number; gap: number; tall: boolean };
  let ready = u.ready;
  const needs = needsOf(text);
  /** Font of a word that has its own, or whose letters the chosen font does not have. `tall`: as high as its letters, not as those of other words. */
  const own = (m: Mark | undefined, word: string) => {
    const id = m?.font ?? st.font, wt = m?.weight ?? st.weight, def = fonts.get(id) ?? fonts.get('manjari')!;
    let g = needs.size ? groupIn(word, needs) : undefined;
    if (!g && !def.can.has('ml') && !def.legacy && /[\u0D00-\u0D7F]/.test(word)) g = 'ml'; // as large as in a Malayalam font, whatever the size of the chosen one
    if (!g && !(m && (m.k || m.font || m.weight))) return { u, asc, desc, id: st.font, tall: false };
    const help = g && helperFor(def, g, needs.get(g) ?? [g]), whole = g !== 'latin', by = help && whole ? help : id, tall = !!g && whole && g !== 'ml';
    const q = (st.size / 100) * short * fontScale(by, by === st.font ? st.weight : wt /* a bold word keeps the scale of its line */) * shrink * (m?.k ?? 1), v = useFont(id, wt, st.italic, q, help, whole), e = metricsOf(v, tall ? needs.get(g!)![0] : undefined);
    ready &&= v.ready;
    return { u: v, asc: e.asc * q, desc: e.desc * q, id: by, tall };
  };
  const widthOf = (font: string, s: string) => { c.font = font; return c.measureText(s).width; };
  const space = widthOf(u.legacy ? u.pal : u.css, ' ') * (u.legacy ? 0.9 : 1) + gap;

  /** Puts the pieces of a word side by side, each stretch the way it runs. Returns the width. */
  const place = (p: Piece[], gap: number): number => {
    const parts: Piece[][] = [];
    for (const q of p) { const l = parts.at(-1); if (l && l[0].lv === q.lv) l.push(q); else parts.push([q]); }
    let x = 0;
    for (const k of visual(parts.map((l) => l[0].lv))) {
      const w = parts[k].reduce((a, q) => a + q.w + gap, -gap);
      let o = 0;
      for (const q of parts[k]) { q.x = q.lv & 1 ? x + w - o - q.w : x + o; o += q.w + gap; }
      x += w + gap;
    }
    return x - gap;
  };
  const shape = ({ s: word, at, tight }: { s: string; at: number; tight?: boolean }, lv: Uint8Array): Word => {
    const n = count0++, mi = marks?.findIndex((m) => n >= m.a && n < m.b) ?? -1, f = own(marks?.[mi], word), joined = isJoinedScript(word), p: Piece[] = [];
    let { asc: up, desc: down } = f, low = 0;
    for (let a = 0, b = 0; a < word.length; a = b) {
      while (b < word.length && lv[at + b] === lv[at + a]) b++;
      const part = word.slice(a, b);
      // letters that stand below each other do not suit connected writing, whose words then stay whole
      for (const k of joined && st.vert ? [{ s: part, n: clusters(part).length }] : pieces(part)) {
        const codes = f.u.legacy ? encodeCluster(k.s, f.u.legacy) : null;
        p.push({ s: codes ? codesToPua(codes) : mendFor(f.id, k.s), font: f.u.legacy && !codes ? f.u.pal : f.u.css, w: 0, x: 0, lv: lv[at + a], n: k.n, low: 0 });
      }
    }
    // widths come from growing prefixes, so kerning and ligatures between syllables are kept
    for (let i = 0; i < p.length;) {
      let j = i, run = '', x = 0;
      for (; j < p.length && p[j].font === p[i].font && p[j].lv === p[i].lv; j++) {
        const q = p[j], end = widthOf(q.font, (run += q.s));
        q.w = end - x;
        x = end;
        if (st.vert) { const b = c.measureText(q.s); q.w = b.width; q.low = b.actualBoundingBoxDescent; } // it has no neighbours at its sides
        // kerning moves the second of two letters. Placed from the left, that is room of the first one; from the right it is of the second itself
        else if (j > i && !(q.lv & 1)) { const own = widthOf(q.font, q.s); p[j - 1].w += q.w - own; q.w = own; }
      }
      const b = c.measureText(run);
      low = Math.max(low, b.actualBoundingBoxDescent);
      if (f.tall) { up = Math.max(up, b.actualBoundingBoxAscent); down = Math.max(down, b.actualBoundingBoxDescent); }
      i = j;
    }
    const between = joined ? 0 : gap; // connected letters would come apart
    return { p, w: place(p, between), m: mi, asc: up, desc: down, low, lv: Math.min(...p.map((q) => q.lv)), tight, by: at ? lv[at - 1] : 0, gap: between, tall: f.tall };
  };
  let count0 = 0;

  const src = normalizeMalayalam(st.upper ? text.toLocaleUpperCase('en') : text), most0 = st.dir ? st.dir === 'rtl' : leftward(src) ?? false;
  const paras = src.split('\n').map((s) => {
    const rtl = st.dir ? most0 : leftward(s) ?? most0, lv = levels(s, rtl ? 1 : 0);
    return { words: wordsIn(s).map((w) => shape(w, lv)), rtl };
  });

  if (st.vert) return column();
  if (shrink === 1) {
    // widths grow evenly with the size, so the size that fits is found without measuring again
    const wide = Math.max(1, ...paras.flatMap((p) => p.words.map((w) => w.w)));
    const count = (k: number) => {
      let n = 0;
      for (const p of paras) {
        let w = 0;
        n++;
        for (const q of p.words) { const s = q.tight ? 0 : space; if (w && (w + s + q.w) * k > max) { n++; w = 0; } w += (w ? s : 0) + q.w; }
      }
      return n;
    };
    let k = Math.min(1, max / wide);
    if (st.fit) while (k > LEAST && count(k) * k > st.fit + 0.001) k -= 0.015;
    if (k < 0.999) return layoutText(text, st, W, short, marks, Math.max(LEAST, k * 0.998));
  }

  const rows: { words: Word[]; w: number; rtl: boolean }[] = [];
  for (const para of paras) {
    let row: Word[] = [], w = 0;
    const flush = () => { rows.push({ words: row, w, rtl: para.rtl }); row = []; w = 0; };
    for (let word of para.words) {
      while (word.w > most && word.p.length > 1) { // a single word wider than the line, even when small
        if (row.length) flush();
        let k = 0;
        for (let o = 0; k < word.p.length - 1 && o + word.p[k].w <= max; k++) o += word.p[k].w + word.gap;
        const head = word.p.slice(0, Math.max(1, k)), rest = word.p.slice(Math.max(1, k));
        row.push({ ...word, p: head, w: place(head, word.gap) });
        w = row[0].w;
        flush();
        word = { ...word, p: rest, w: place(rest, word.gap) };
      }
      const before = word.tight ? 0 : space;
      if (row.length && w + before + word.w > (st.fit ? most : max)) flush();
      w += (row.length ? before : 0) + word.w;
      row.push(word);
    }
    flush();
  }

  const bw = Math.max(st.wide ? max : 1, ...rows.map((r) => r.w));
  const syls: Syl[] = [], runs: Run[] = [], lines: Line[] = [];
  let wi = 0, i = 0, y = 0, letters = 0;
  rows.forEach((r, line) => {
    const x0 = st.align === 'l' ? 0 : st.align === 'r' ? bw - r.w : (bw - r.w) / 2, up = Math.max(0, ...r.words.map((w) => w.asc)) || asc, down = Math.max(0, ...r.words.map((w) => w.desc)) || desc;
    // letters that hang low or rise high, as in Urdu's Nastaliq, push the lines apart
    y += line ? lh * Math.max(1, up / asc, [...r.words, ...rows[line - 1].words].some((w) => w.tall) ? ((lines.at(-1)?.desc ?? desc) + up) / (asc + desc) : 0) : up;
    lines.push({ y, x: x0, w: r.w, asc: up, desc: down, low: Math.max(down, ...r.words.map((w) => w.low)), rtl: r.rtl });
    // where each word stands: they are counted as they are read, but placed the way the line runs
    const row = r.words.flatMap((w, k) => (k && !w.tight ? [{ lv: w.by, w: space, k: -1 }] : []).concat({ lv: w.lv, w: w.w, k })), left: number[] = [];
    let x = x0;
    for (const k of visual(row.map((q) => q.lv))) { left[row[k].k] = x; x += row[k].w; }
    r.words.forEach((word, n) => {
      const col = marks?.[word.m]?.c, c = col ? { c: col } : undefined, m = word.m < 0 ? undefined : { m: word.m }, x = left[n];
      for (const q of word.p) { syls.push({ s: q.s, font: q.font, x: x + q.x, w: q.w, line, word: wi, i: i++, at: letters, n: q.n, low: word.low, ...(q.lv & 1 && { rtl: true }), ...c, ...m }); letters += q.n; }
      for (let k = 0; k < word.p.length;) {
        const a = word.p[k];
        let j = k, s = '';
        do s += word.p[j++].s; while (!word.gap && j < word.p.length && word.p[j].font === a.font && word.p[j].lv === a.lv);
        runs.push({ s, font: a.font, x: x + Math.min(a.x, word.p[j - 1].x), line, word: wi, ...(a.lv & 1 && { rtl: true }), ...c });
        k = j;
      }
      wi++;
    });
  });
  return { px, w: bw, h: y + (lines.at(-1)?.desc ?? desc), asc, desc, syls, runs, lines, words: wi, letters, rtl: most0, ready };

  /** One letter below the other. Each line of the text is a column, the next one to its right, or to its left where that is how people read. */
  function column(): Layout {
    // signs that hang from a letter push the next one down
    const step = (w: Word, q: Piece) => Math.max((w.asc + w.desc) * 0.94, w.asc + q.low + px * 0.05) + gap, blank = (asc + desc) * 0.42, tall = (w: Word) => w.p.reduce((a, q) => a + step(w, q), 0);
    const longest = Math.max(1, ...paras.flatMap((p) => p.words.map(tall)));
    if (shrink === 1 && longest > max) return layoutText(text, st, W, short, marks, Math.max(0.2, (max / longest) * 0.998));
    const cols: { words: Word[]; h: number; w: number }[] = [];
    for (const { words } of paras) {
      let col = { words: [] as Word[], h: 0, w: px * 0.5 };
      cols.push(col);
      for (const w of words) {
        if (col.words.length && col.h + blank + tall(w) > max * 1.001) cols.push((col = { words: [], h: 0, w: px * 0.5 }));
        col.h += (col.words.length ? blank : 0) + tall(w);
        col.w = Math.max(col.w, ...w.p.map((q) => q.w));
        col.words.push(w);
      }
    }
    const high = Math.max(1, ...cols.map((c) => c.h)), syls: Syl[] = [], runs: Run[] = [], lines: Line[] = [], next = px * Math.max(0.05, st.line - 0.9);
    const wide = Math.max(1, cols.reduce((a, c) => a + c.w + next, -next)), back = most0 || /[\u3040-\u30FF\u3400-\u9FFF]/.test(src);
    let o = 0, wi = 0, letters = 0;
    for (const c of cols) {
      const x = back ? wide - o - c.w : o, own = { x, w: c.w };
      let y = st.align === 'l' ? 0 : st.align === 'r' ? high - c.h : (high - c.h) / 2;
      for (const w of c.words) {
        const paint = marks?.[w.m]?.c, col = paint ? { c: paint } : {}, m = w.m < 0 ? {} : { m: w.m };
        for (const q of w.p) {
          const line = lines.length, at = x + (c.w - q.w) / 2;
          const rtl = q.lv & 1 ? { rtl: true } : {};
          lines.push({ y: y + w.asc, x: at, w: q.w, asc: w.asc, desc: w.desc, low: Math.max(w.desc, q.low), rtl: !!(q.lv & 1), col: own });
          syls.push({ s: q.s, font: q.font, x: at, w: q.w, line, word: wi, i: syls.length, at: letters, n: q.n, low: q.low, ...rtl, ...col, ...m });
          runs.push({ s: q.s, font: q.font, x: at, line, word: wi, ...rtl, ...col });
          letters += q.n;
          y += step(w, q);
        }
        y += blank;
        wi++;
      }
      o += c.w + next;
    }
    return { px, w: wide, h: high, asc, desc, syls, runs, lines, words: wi, letters, rtl: most0, ready };
  }
}

/** The words of a text in the order they are read, counted the same way as in a layout. */
export const wordsOf = (s: string): string[] => s.split('\n').flatMap((l) => wordsIn(l).map((w) => w.s));
/** Keeps marks on their words while the text around them is typed. */
export function keepMarks(from: string, to: string, marks: Mark[] | undefined): Mark[] | undefined {
  if (!marks?.length || from === to) return marks;
  const a = wordsOf(from), b = wordsOf(to), n = Math.min(a.length, b.length);
  let l = 0, r = 0;
  while (l < n && a[l] === b[l]) l++;
  while (r < n - l && a[a.length - 1 - r] === b[b.length - 1 - r]) r++;
  // a word typed right before or right behind a marked one is not marked itself
  const far = (k: number) => k >= a.length - r, moved = (k: number) => k + b.length - a.length, mid = (k: number) => Math.min(k, b.length - r);
  const out = marks.map((m) => ({ ...m, a: far(m.a) ? moved(m.a) : mid(m.a), b: m.b <= l ? m.b : far(m.b) ? moved(m.b) : mid(m.b) })).filter((m) => m.b > m.a);
  return out.length ? out : undefined;
}
/** Changes the look of some words. Neighbours that end up alike become one mark, so a ground behind them has no gaps. */
export function markWords(marks: readonly Mark[] | undefined, which: ReadonlySet<number>, d: Partial<Mark> | null, total: number): Mark[] | undefined {
  const out: Mark[] = [];
  for (let n = 0; n < total; n++) {
    const old = marks?.find((m) => n >= m.a && n < m.b), { a: _a, b: _b, ...now } = { ...old, ...(which.has(n) ? d ?? { c: undefined, bg: undefined, k: undefined, font: undefined, weight: undefined } : {}) } as Mark;
    const look = Object.fromEntries(Object.entries(now).filter(([, v]) => v !== undefined)), last = out.at(-1);
    if (!Object.keys(look).length) continue;
    const { a: _c, b: _d, ...prev } = last ?? ({} as Mark);
    if (last && last.b === n && JSON.stringify(Object.entries(prev).sort()) === JSON.stringify(Object.entries(look).sort())) last.b = n + 1; else out.push({ a: n, b: n + 1, ...look });
  }
  return out.length ? out : undefined;
}
