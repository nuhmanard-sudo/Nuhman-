/** Turns styled text into positioned syllables, lines and words. Works in project pixels. */
import type { TextStyle } from '../model';
import { clusters, isJoinedScript, isRtl, normalizeMalayalam } from '@/ml/script';
import { codesToPua, encodeCluster } from '@/ml/legacy';
import { useFont, type FontUse } from './fonts';

export type Unit = 'all' | 'line' | 'word' | 'char';

/** One syllable (or emoji, or joined-script word) and where its pen starts. */
export interface Syl { s: string; font: string; x: number; w: number; line: number; word: number; i: number }
/** A stretch of text that can be drawn with a single call. */
export interface Run { s: string; font: string; x: number; line: number; word: number }
export interface Line { y: number; x: number; w: number }
export interface Layout {
  px: number; w: number; h: number; asc: number; desc: number;
  syls: Syl[]; runs: Run[]; lines: Line[]; words: number;
  ready: boolean;
}

let measure: CanvasRenderingContext2D | null = null;
const ctx = () => (measure ??= document.createElement('canvas').getContext('2d')!);

/** Ink height of a font, from letters with typical risers and hangers, so centring is right for any font. */
const metrics = new Map<string, { asc: number; desc: number }>();
function metricsOf(u: FontUse, px: number): { asc: number; desc: number } {
  let m = u.ready ? metrics.get(u.key) : undefined;
  if (!m) {
    const c = ctx();
    let s = 'കിമർAg';
    c.font = u.css;
    if (u.legacy) s = clusters('കിതൃർമ').map((k) => { const e = encodeCluster(k, u.legacy!); return e ? codesToPua(e) : ''; }).join('') || 'A';
    const b = c.measureText(s);
    m = { asc: b.actualBoundingBoxAscent / px, desc: b.actualBoundingBoxDescent / px };
    if (!(m.asc > 0.2 && m.asc < 2)) m = { asc: 0.8, desc: 0.25 };
    if (u.ready) metrics.set(u.key, m);
  }
  return m;
}

export function layoutText(text: string, st: TextStyle, W: number, short: number): Layout {
  const px = (st.size / 100) * short;
  const u = useFont(st.font, st.weight, st.italic, px);
  const c = ctx();
  const { asc: A, desc: D } = metricsOf(u, px);
  const asc = A * px, desc = D * px, lh = px * st.line, gap = st.spacing * px;
  const max = Math.max(px, st.width * W);

  type Piece = { s: string; font: string; w: number; x: number };
  type Word = { p: Piece[]; w: number };
  const widthOf = (font: string, s: string) => { c.font = font; return c.measureText(s).width; };
  const space = widthOf(u.legacy ? u.pal : u.css, ' ') * (u.legacy ? 0.9 : 1) + gap;

  const shape = (word: string): Word => {
    const cl = isJoinedScript(word) ? [word] : clusters(word);
    const p: Piece[] = cl.map((s) => {
      const codes = u.legacy ? encodeCluster(s, u.legacy) : null;
      return { s: codes ? codesToPua(codes) : s, font: u.legacy && !codes ? u.pal : u.css, w: 0, x: 0 };
    });
    // positions come from growing prefixes, so kerning and ligatures between syllables are kept
    let x = 0;
    for (let i = 0; i < p.length;) {
      let j = i, run = '';
      const x0 = x;
      while (j < p.length && p[j].font === p[i].font) {
        run += p[j].s;
        const end = x0 + widthOf(p[i].font, run) + gap * (j - i + 1);
        p[j].x = x;
        p[j].w = end - x - gap;
        x = end;
        j++;
      }
      i = j;
    }
    return { p, w: x - gap };
  };

  const src = normalizeMalayalam(st.upper ? text.toLocaleUpperCase('en') : text);
  const rows: { words: Word[]; w: number; rtl: boolean }[] = [];
  for (const para of src.split('\n')) {
    let row: Word[] = [], w = 0;
    const flush = () => { rows.push({ words: row, w, rtl: isRtl(para) }); row = []; w = 0; };
    for (const raw of para.split(/[ \t\u00A0]+/).filter(Boolean)) {
      let word = shape(raw);
      while (word.w > max && word.p.length > 1) { // a single word wider than the line
        if (row.length) flush();
        let k = word.p.findIndex((q) => q.x + q.w > max);
        if (k < 1) k = 1;
        const head = word.p.slice(0, k), rest = word.p.slice(k), dx = rest[0].x;
        row.push({ p: head, w: head[k - 1].x + head[k - 1].w });
        w = row[0].w;
        flush();
        rest.forEach((q) => (q.x -= dx));
        word = { p: rest, w: word.w - dx };
      }
      if (row.length && w + space + word.w > max) flush();
      w += (row.length ? space : 0) + word.w;
      row.push(word);
    }
    flush();
  }

  const bw = Math.max(1, ...rows.map((r) => r.w));
  const syls: Syl[] = [], runs: Run[] = [], lines: Line[] = [];
  let wi = 0, i = 0;
  rows.forEach((r, line) => {
    const x0 = st.align === 'l' ? 0 : st.align === 'r' ? bw - r.w : (bw - r.w) / 2;
    lines.push({ y: asc + line * lh, x: x0, w: r.w });
    let x = x0;
    for (const word of r.rtl ? [...r.words].reverse() : r.words) {
      for (const q of word.p) syls.push({ s: q.s, font: q.font, x: x + q.x, w: q.w, line, word: wi, i: i++ });
      if (gap) for (const q of word.p) runs.push({ s: q.s, font: q.font, x: x + q.x, line, word: wi });
      else {
        let k = 0;
        while (k < word.p.length) {
          let j = k, s = '';
          while (j < word.p.length && word.p[j].font === word.p[k].font) s += word.p[j++].s;
          runs.push({ s, font: word.p[k].font, x: x + word.p[k].x, line, word: wi });
          k = j;
        }
      }
      x += word.w + space;
      wi++;
    }
  });
  return { px, w: bw, h: asc + desc + (rows.length - 1) * lh, asc, desc, syls, runs, lines, words: wi, ready: u.ready };
}
