/** Draws laid-out text into an atlas the compositor can move piece by piece. */
import type { Mark, Paint, TextStyle } from '../model';
import type { Layout, Unit } from './layout';
import { bared, beside, GREY, lay, part, putAway, sheet } from './sheet';

/** Rectangle on the text block (project px, origin at the block's centre) and where its picture sits in the atlas. */
export interface Cell {
  cx: number; cy: number; w: number; h: number;
  under?: UV; fill?: UV; hi?: UV;
  /** Order index, line and word, for animation. */
  i: number; line: number; word: number; rot: number;
  /** Written from right to left; how many letters come before it and how many it has. */
  rtl: boolean; at: number; n: number;
  /** Horizontal extent of the letters themselves, for karaoke wipes. */
  a: number; b: number;
  /** Height of its lines, which stand in its middle, and how far signs hang out of them at the bottom, for the box behind it. */
  tall: number; low: number;
  /** Ground behind single words: it moves with this one of the cells. */
  with?: number;
}
export type UV = [number, number, number, number];
export interface Sprite {
  canvas: HTMLCanvasElement | OffscreenCanvas;
  cells: Cell[];
  /** Background shapes, drawn below all letters. */
  plates: Cell[];
  w: number; h: number; units: number; ready: boolean;
}

const paint = (c: CanvasRenderingContext2D, p: Paint, x: number, y: number, w: number, h: number): string | CanvasGradient => {
  if (p.t === 'solid') return p.c;
  const a = (p.a * Math.PI) / 180, dx = Math.cos(a), dy = Math.sin(a);
  const r = (Math.abs(dx) * w + Math.abs(dy) * h) / 2, mx = x + w / 2, my = y + h / 2;
  const g = c.createLinearGradient(mx - dx * r, my - dy * r, mx + dx * r, my + dy * r);
  p.c.forEach((col, i) => g.addColorStop(p.c.length > 1 ? i / (p.c.length - 1) : 0, col));
  return g;
};

/** How far decoration reaches beyond the letters, in project px. */
function reach(st: TextStyle, px: number): number {
  const stroke = Math.max(0, ...(st.strokes ?? []).map((s) => s.w)) * px;
  const sh = st.shadow ? (Math.max(Math.abs(st.shadow.x), Math.abs(st.shadow.y)) + st.shadow.blur * 1.6) * px : 0;
  const gl = st.glow ? st.glow.size * px * 2.2 : 0;
  const ex = st.extrude ? st.extrude.depth * px : 0;
  return Math.ceil(stroke + Math.max(sh, gl, ex) + px * 0.12);
}

let paper: CanvasRenderingContext2D | null = null;
const ruler = () => { if (!paper) { paper = document.createElement('canvas').getContext('2d')!; paper.textAlign = 'left'; } return paper; };

/** Nupuram Color gives each letter a shade, up and to the right by this share of its size. Along these steps a line goes round that as well. */
const shade = (font: string) => (/\bk-nupuram\W+k-nupuram-color\b/.test(font) ? [1, 2, 3, 4].map((i) => (parseFloat(/[\d.]+px/.exec(font)![0]) * 0.071 * i) / 4) : []);

export function buildSprite(L: Layout, st: TextStyle, unit: Unit, scale: number, hiColor?: string, marks?: readonly Mark[], room = 2048): Sprite {
  const pad = reach(st, L.px), curve = st.vert ? 0 : st.curve;
  if (curve && unit !== 'char') unit = 'char';

  interface Group { draws: { s: string; font: string; x: number; y: number; line: number; c?: string; rtl?: boolean; bare?: ReturnType<typeof bared> }[]; x: number; w: number; line: number; word: number; y0: number; y1: number; y2: number; rtl: boolean; at: number; n: number; /** Room beside and above the letters, where their ink goes further than most. */ dx?: number; dy?: number }
  const groups: Group[] = [];
  const top = (line: number) => L.lines[line].y - L.lines[line].asc, bottom = (line: number) => L.lines[line].y + L.lines[line].desc, foot = (line: number) => L.lines[line].y + L.lines[line].low;
  if (unit === 'char') {
    for (const s of L.syls) groups.push({ draws: [{ s: s.s, font: s.font, x: s.x, y: L.lines[s.line].y, line: s.line, c: s.c, rtl: s.rtl }], x: s.x, w: s.w, line: s.line, word: s.word, y0: top(s.line), y1: bottom(s.line), y2: foot(s.line), rtl: !!s.rtl, at: s.at, n: s.n });
  } else {
    const key = (r: { line: number; word: number }) => (unit === 'all' ? 0 : unit === 'line' ? r.line : r.word);
    const map = new Map<number, Group>();
    for (const r of L.runs) {
      const k = key(r);
      let g = map.get(k);
      if (!g) { map.set(k, (g = { draws: [], x: Infinity, w: 0, line: r.line, word: r.word, y0: top(r.line), y1: bottom(r.line), y2: foot(r.line), rtl: unit === 'all' ? L.rtl : unit === 'line' ? L.lines[r.line].rtl : !!r.rtl, at: 0, n: 0 })); groups.push(g); }
      g.draws.push({ s: r.s, font: r.font, x: r.x, y: L.lines[r.line].y, line: r.line, c: r.c, rtl: r.rtl });
      g.y0 = Math.min(g.y0, top(r.line)); g.y1 = Math.max(g.y1, bottom(r.line)); g.y2 = Math.max(g.y2, foot(r.line));
    }
    for (const s of L.syls) { const g = map.get(key(s))!, e = g.n ? Math.max(g.x + g.w, s.x + s.w) : s.x + s.w; g.x = Math.min(g.x, s.x); g.w = e - g.x; if (!g.n) g.at = s.at; g.n += s.n; }
  }

  const strokes = [...(st.strokes ?? [])].filter((s) => s.w > 0).sort((a, b) => b.w - a.w);
  const hasUnder = !!(strokes.length || st.shadow || st.glow || st.extrude);
  const layers = [hasUnder, true, !!hiColor];
  const nLayers = layers.filter(Boolean).length;

  // the swings of handwriting and of Nastaliq reach far beyond the room that a letter takes up; there is as much on both sides, so that it still turns around its middle
  const extra = Math.ceil(L.px * 0.28 * Math.max(1, ...L.lines.map((l) => l.asc / L.asc))), pen = ruler(); // signs above and below the measured ink
  for (const g of groups) for (const d of g.draws) {
    pen.font = d.font; pen.direction = d.rtl ? 'rtl' : 'ltr';
    const m = pen.measureText(d.s);
    g.dx = Math.max(g.dx ?? 0, Math.ceil(Math.max(g.x - d.x + m.actualBoundingBoxLeft, d.x + m.actualBoundingBoxRight - g.x - g.w) - L.px * 0.1));
    g.dy = Math.max(g.dy ?? extra, Math.ceil(Math.max(g.y0 - d.y + m.actualBoundingBoxAscent, d.y + m.actualBoundingBoxDescent - g.y1)));
  }
  // shelf packing; the scale drops until everything fits a texture every phone supports
  const MAXW = room, MAXH = 4096, most = room > 2048 ? 15e6 : 7e6;
  let place: { x: number; y: number; w: number; h: number }[][] = [];
  let aw = 0, ah = 0;
  for (;; scale *= 0.8) {
    place = []; aw = 0; ah = 0;
    let x = 0, y = 0, shelf = 0, ok = true;
    for (const g of groups) {
      const w = Math.ceil((g.w + (pad + g.dx!) * 2) * scale) + 2, h = Math.ceil((g.y1 - g.y0 + (pad + g.dy!) * 2) * scale) + 2;
      if (w > MAXW && scale > 0.05) { ok = false; break; }
      const row = [];
      for (let k = 0; k < nLayers; k++) {
        if (x + w > MAXW) { x = 0; y += shelf; shelf = 0; }
        row.push({ x, y, w, h });
        x += w; shelf = Math.max(shelf, h); aw = Math.max(aw, x);
      }
      place.push(row);
    }
    ah = y + shelf;
    if ((ok && ah <= MAXH && aw * ah < most) || scale < 0.05) break;
  }

  // plates get their own strip at the bottom
  const plateRects = [...plateShapes(L, st), ...(curve ? [] : groundsOf(L, marks))];
  const plateScale = Math.min(scale, 1.2, MAXW / Math.max(1, ...plateRects.map((p) => p.w + 8)));
  const plateAt = plateRects.map((p) => {
    const w = Math.ceil(p.w * plateScale) + 4, h = Math.ceil(p.h * plateScale) + 4;
    const at = { x: 0, y: ah, w, h };
    ah += h; aw = Math.max(aw, w);
    return at;
  });

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, aw); canvas.height = Math.max(1, ah);
  const c = canvas.getContext('2d')!;
  c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  c.lineJoin = 'round'; c.lineCap = 'round'; c.miterLimit = 2;
  const uv = (p: { x: number; y: number; w: number; h: number }, off = 0): UV => [p.x / canvas.width, (p.y + off) / canvas.height, (p.x + p.w) / canvas.width, (p.y + off + p.h) / canvas.height];

  const cells: Cell[] = groups.map((g, i) => {
    const row = place[i], { w, h } = row[0], half = (g.w * scale) / w / 2;
    // A piece turns and grows around the middle of its letters, whatever whole pixels its picture fills. And browsers put letters on whole pixels, not all of them on the same ones:
    // here the first line stands on one from the start, so a title that grows does not jump whenever its picture is made anew
    const mx = g.x + g.w / 2, my = (g.y0 + g.y1) / 2, foot = h / 2 + (g.draws[0].y - my) * scale, off = Math.round(foot) - foot;
    const set = (to: CanvasRenderingContext2D, x: number, y: number) => { to.translate(x + w / 2, y + h / 2 + off); to.scale(scale, scale); to.translate(-mx, -my); };
    const begin = (p: { x: number; y: number; w: number; h: number }) => {
      c.save();
      c.beginPath(); c.rect(p.x, p.y, p.w, p.h); c.clip();
      set(c, p.x, p.y);
    };
    const each = (f: (s: string, x: number, y: number, own?: string) => void, dx = 0, dy = 0, to = c) => { for (const d of g.draws) { to.font = d.font; to.direction = d.rtl ? 'rtl' : 'ltr'; f(d.s, d.x + dx, d.y + dy, d.c); } };
    /** Without the colours that a font may have: for the line around the letters, their depth, and hollow ones. */
    const bare: typeof each = (f, dx = 0, dy = 0, to = c) => { for (const d of g.draws) for (const [s, x, font] of (d.bare ??= bared(d.s, d.font, d.rtl))) { to.font = font; to.direction = d.rtl ? 'rtl' : 'ltr'; f(s, d.x + x + dx, d.y + dy, d.c); } };
    let k = 0;
    const cell: Cell = {
      cx: mx - L.w / 2, cy: my - L.h / 2, w: w / scale, h: h / scale,
      i, line: g.line, word: g.word, rot: 0, rtl: g.rtl, at: g.at, n: g.n, a: 0.5 - half, b: 0.5 + half, tall: g.y1 - g.y0, low: g.y2 - g.y1,
    };
    if (hasUnder) {
      const p = row[k++];
      begin(p);
      const outer = strokes[0];
      /** The letters in one colour, and the light or shadow that they throw, as wide as each of `blurs`. */
      const thrown = (colour: string, light: string, blurs: number[], dx = 0, dy = 0) => {
        for (const how of [...(outer ? ['strokeText' as const] : []), ...(st.hollow ? [] : ['fillText' as const])]) {
          const write = (to: CanvasRenderingContext2D) => { to.fillStyle = to.strokeStyle = colour; if (outer) to.lineWidth = outer.w * 2 * L.px; (how === 'fillText' ? each : bare)((s, x, y) => to[how](s, x, y), 0, 0, to); };
          const whole = beside() ? sheet(w, h, (to) => { to.textAlign = 'left'; to.lineJoin = to.lineCap = 'round'; set(to, 0, 0); write(to); }) : null;
          c.shadowColor = light; c.shadowOffsetX = dx; c.shadowOffsetY = dy;
          for (const b of blurs) { c.shadowBlur = b; if (!whole) write(c); else { c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(whole, 0, 0, w, h, p.x, p.y, w, h); c.restore(); } }
        }
        c.shadowColor = 'transparent'; c.shadowBlur = c.shadowOffsetX = c.shadowOffsetY = 0;
      };
      if (st.glow) thrown(st.glow.c, st.glow.c, [2, 1, 0.45].map((m) => st.glow!.size * L.px * scale * m));
      if (st.shadow) thrown(outer?.c ?? (st.fill.t === 'solid' ? st.fill.c : st.fill.c[0]), st.shadow.c, [st.shadow.blur * L.px * scale], st.shadow.x * L.px * scale, st.shadow.y * L.px * scale);
      if (st.extrude) {
        const a = (st.extrude.a * Math.PI) / 180, d = st.extrude.depth * L.px, n = Math.max(1, Math.min(40, Math.ceil(d * scale)));
        c.fillStyle = c.strokeStyle = st.extrude.c;
        if (outer) c.lineWidth = outer.w * 2 * L.px;
        for (let j = n; j > 0; j--) {
          const dx = (Math.cos(a) * d * j) / n, dy = (Math.sin(a) * d * j) / n;
          if (outer) bare((s, x, y) => c.strokeText(s, x, y), dx, dy);
          bare((s, x, y) => c.fillText(s, x, y), dx, dy);
        }
      }
      for (const s of strokes) { c.strokeStyle = s.c; c.lineWidth = s.w * 2 * L.px; bare((t, x, y) => { if (!st.hollow) for (const d of shade(c.font)) part(c, t, x + d, y - d, 'strokeText'); c.strokeText(t, x, y); }); }
      if (st.hollow) { c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000'; bare((t, x, y) => c.fillText(t, x, y)); c.globalCompositeOperation = 'source-over'; }
      c.restore();
      cell.under = uv(p, off);
    }
    // In Safari several colours are laid over the letters: it gives them only to the first one when words are written in them. Elsewhere they are written in them, and emoji and fonts with colours of their own keep
    // those. Only not in Cairo Play: a letter of it has the text's colour beside others, and Chrome takes black for that one when it is several
    const first = st.fill.t === 'grad' ? st.fill.c[0] : st.fill.c, laid = st.fill.t === 'grad' && (beside() || L.runs.some((r) => r.font.includes('"k-cairo-play"')));
    const over = (style: CanvasGradient) => lay(c, style, mx - w / scale, my - h / scale, (w * 2) / scale, (h * 2) / scale);
    const letters = (style: string | CanvasGradient, one = false) => {
      if (typeof style === 'string' || !laid) each((s, x, y, own) => { c.fillStyle = (!one && own) || style; c.fillText(s, x, y); });
      else {
        c.fillStyle = GREY; each((s, x, y, own) => { if (!own) part(c, s, x, y); }); over(style);
        each((s, x, y, own) => { if (own) { c.fillStyle = own; c.fillText(s, x, y); } else part(c, s, x, y, 'fillText', first); });
      }
      c.fillStyle = style;
      if (st.under) for (const line of new Set(g.draws.map((d) => d.line))) { // two columns can begin at the same height
        const l = L.lines[line], { x, w } = unit === 'all' ? l : g;
        c.fillRect(x, l.y + L.desc * 0.55 + L.px * 0.06, w, Math.max(1, L.px * 0.055));
      }
    };
    const p = row[k++];
    begin(p);
    const style = paint(c, st.fill, 0, 0, L.w, L.h);
    if (!st.hollow) letters(style);
    else if (strokes.length) bare((s, x, y, own) => { if (!own) part(c, s, x, y, 'fillText', first); }); // emoji are not hollow: they were taken out with the letters
    else {
      c.strokeStyle = laid ? GREY : style; c.lineWidth = L.px * 0.035;
      if (!laid) bare((s, x, y) => c.strokeText(s, x, y));
      else { bare((s, x, y) => part(c, s, x, y, 'strokeText')); over(style as CanvasGradient); bare((s, x, y) => part(c, s, x, y, 'strokeText', first)); }
    }
    // words with a colour of their own are filled in, also between hollow ones
    if (st.hollow) each((s, x, y, own) => { if (own) { c.fillStyle = own; c.fillText(s, x, y); } });
    c.restore();
    cell.fill = uv(p, off);
    if (hiColor) { const q = row[k++]; begin(q); letters(hiColor, true); c.restore(); cell.hi = uv(q, off); }
    return cell;
  });

  putAway();
  if (curve) bend(cells, L.w, curve);

  const plates: Cell[] = plateRects.map((p, i) => {
    const at = plateAt[i];
    c.save();
    c.translate(at.x + 2, at.y + 2); c.scale(plateScale, plateScale);
    p.draw(c);
    c.restore();
    return { cx: p.x + p.w / 2 - L.w / 2, cy: p.y + p.h / 2 - L.h / 2, w: at.w / plateScale, h: at.h / plateScale, fill: uv(at), i, line: p.line, word: 0, rot: 0, rtl: L.rtl, at: 0, n: 0, a: 0, b: 1, tall: p.h, low: 0, with: p.word === undefined ? undefined : Math.max(0, groups.findIndex((g) => unit === 'all' || (g.line === p.line && (unit === 'line' || g.word === p.word)))) };
  });
  return { canvas, cells, plates, w: L.w, h: L.h, units: groups.length, ready: L.ready };
}

/** Bends lines around a circle. Positive values arch up in the middle. */
function bend(cells: Cell[], width: number, amount: number) {
  const ang = (amount / 100) * Math.PI * 1.35, dir = Math.sign(ang), R = width / Math.abs(ang);
  const lift = (dir * (R - Math.cos(width / 2 / R) * R)) / 2;
  for (const c of cells) {
    const th = c.cx / R, rho = R - dir * c.cy;
    c.cx = Math.sin(th) * rho;
    c.cy = dir * (R - Math.cos(th) * rho) - lift;
    c.rot = dir * th;
  }
}

/** How far a ground goes below a line: its room under the letters, and more where signs hang from them. */
const depth = (l: { desc: number }, low: number, room: number, px: number) => Math.max(l.desc + room, low + px * 0.06);

/** Coloured ground behind single words, one piece for as long as such words stand side by side. */
function groundsOf(L: Layout, marks: readonly Mark[] | undefined): Plate[] {
  const out: Plate[] = [], low: number[] = []; // those of one line all go down as far
  for (const s of L.syls) if (s.m !== undefined && marks?.[s.m].bg) low[s.line] = Math.max(low[s.line] ?? 0, s.low);
  let last: { p: Plate; m: number; line: number; col?: object } | null = null;
  for (const s of marks?.some((m) => m.bg) ? [...L.syls].sort((a, b) => a.line - b.line || a.x - b.x) : []) {
    const bg = s.m === undefined ? undefined : marks![s.m].bg, l = L.lines[s.line], px = (l.asc + l.desc) * 0.16, py = (l.asc + l.desc) * 0.1, { x, w } = l.col ?? s, x0 = x - px, x1 = x + w + px, y1 = l.y + depth(l, low[s.line], py, L.px);
    if (!bg) { last = null; continue; }
    if (last && last.m === s.m && (last.line === s.line || (l.col && last.col === l.col))) { const p = last.p; p.w = Math.max(p.x + p.w, x1) - p.x; p.h = y1 - p.y; p.word = Math.min(p.word!, s.word); continue; }
    const y0 = l.y - l.asc - py, rad = (y1 - y0) * 0.16, p: Plate = { x: x0, y: y0, w: x1 - x0, h: y1 - y0, line: s.line, word: s.word, draw(c) { c.beginPath(); c.roundRect(0, 0, p.w, p.h, rad); c.fillStyle = bg; c.fill(); } };
    out.push(p);
    last = { p, m: s.m!, line: s.line, col: l.col };
  }
  return out;
}

interface Plate { x: number; y: number; w: number; h: number; line: number; word?: number; draw(c: CanvasRenderingContext2D): void }

function plateShapes(L: Layout, st: TextStyle): Plate[] {
  const b = st.bg;
  if (!b || !L.syls.length) return [];
  const px = b.px * L.px, py = b.py * L.px;
  const fill = (c: CanvasRenderingContext2D) => { c.globalAlpha = b.a; c.fillStyle = b.c; c.fill(); if (b.border) { c.globalAlpha = 1; c.strokeStyle = b.border; c.lineWidth = L.px * 0.05; c.stroke(); } };
  const m = b.border ? L.px * 0.05 : 1;
  const block = b.shape === 'box' || b.shape === 'ticket' || b.shape === 'speech';
  const rects = block ? [{ x: -px, y: -py, w: L.w + px * 2, h: py + Math.max(L.h + py, ...L.lines.map((l) => l.y + l.low + L.px * 0.06)), line: 0 }]
    : L.lines.flatMap((l, line) => {
      if (l.col && L.lines[line - 1]?.col === l.col) return []; // letters below each other share the ground of their column
      const end = l.col ? L.lines.filter((o) => o.col === l.col).at(-1)! : l, { x, w } = l.col ?? l, y = l.y - l.asc - py;
      // a stripe under the letters stays where it is
      return w > 0 ? [{ x: x - px, y, w: w + px * 2, h: end.y + depth(end, b.shape === 'under' && !l.col ? 0 : end.low, py, L.px) - y, line }] : [];
    });
  if (!rects.length) return [];
  const tail = b.shape === 'speech' ? L.px * 0.5 : 0, x = Math.min(...rects.map((r) => r.x)), y = Math.min(...rects.map((r) => r.y));
  // one piece for all lines: drawn apart, a translucent ground would be darker where those of two lines meet
  return [{
    x: x - m, y: y - m, w: Math.max(...rects.map((r) => r.x + r.w)) - x + m * 2, h: Math.max(...rects.map((r) => r.y + r.h)) - y + m * 2 + tail, line: 0,
    draw(c) {
      c.beginPath();
      for (const r of rects) {
        let { w, h } = r;
        const rad = Math.min(w, h) * 0.5 * b.r;
        c.save();
        c.translate(m + r.x - x, m + r.y - y);
        if (st.vert && !block) { c.transform(0, 1, 1, 0, 0, 0); [w, h] = [h, w]; } // a column is a line on its side
        if (b.shape === 'box' || b.shape === 'line') c.roundRect(0, 0, w, h, rad);
        else if (b.shape === 'skew') { const k = Math.min(h * 0.28, w * 0.2); c.moveTo(k, 0); c.lineTo(w, 0); c.lineTo(w - k, h); c.lineTo(0, h); c.closePath(); }
        else if (b.shape === 'under') c.roundRect(0, h * 0.56, w, h * 0.36, Math.min(rad, h * 0.18));
        else if (b.shape === 'speech') {
          c.roundRect(0, 0, w, h, Math.max(rad, L.px * 0.2));
          c.moveTo(w * 0.2, h - 1); c.lineTo(w * 0.16, h + tail); c.lineTo(w * 0.2 + L.px * 0.6, h - 1); c.closePath();
        } else if (b.shape === 'ticket') {
          const k = Math.min(h * 0.16, L.px * 0.3);
          c.moveTo(0, 0); c.lineTo(w, 0); c.lineTo(w, h / 2 - k); c.arc(w, h / 2, k, -Math.PI / 2, Math.PI / 2, true); c.lineTo(w, h); c.lineTo(0, h); c.lineTo(0, h / 2 + k); c.arc(0, h / 2, k, Math.PI / 2, -Math.PI / 2, true); c.closePath();
        } else { // brush: a stroke with ragged ends
          const rnd = (i: number) => { const v = Math.sin(i * 127.1 + r.line * 311.7) * 43758.5453; return v - Math.floor(v); };
          const n = 9, e = Math.min(w * 0.08, h * 0.55);
          c.moveTo(e * rnd(0), h * 0.08);
          for (let i = 1; i <= 6; i++) c.lineTo((w * i) / 7, h * 0.09 * rnd(i));
          for (let i = 0; i <= n; i++) c.lineTo(w - e * rnd(20 + i) * (i % 2 ? 1 : 0.25), (h * (i + 0.2)) / (n + 0.6));
          for (let i = 6; i >= 1; i--) c.lineTo((w * i) / 7, h - h * 0.09 * rnd(40 + i));
          for (let i = n; i >= 0; i--) c.lineTo(e * rnd(60 + i) * (i % 2 ? 1 : 0.25), (h * (i + 0.2)) / (n + 0.6));
          c.closePath();
        }
        c.restore();
        // with a border each line is finished on its own: its ground hides the border of the one above it, also where it is translucent
        if (b.border) { c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000'; c.fill(); c.globalCompositeOperation = 'source-over'; fill(c); c.beginPath(); }
      }
      if (!b.border) fill(c);
    },
  }];
}
