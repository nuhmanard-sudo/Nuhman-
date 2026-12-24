/** Freehand drawings: the pens, and drawing them stroke by stroke. */
import type { Art, Stroke } from './model';
import { trace } from './gl/field';

export const PENS: { id: string; name: string; ml: string }[] = [
  { id: 'pen', name: 'Pen', ml: 'പേന' }, { id: 'ink', name: 'Ink nib', ml: 'മഷിപ്പേന' }, { id: 'marker', name: 'Marker', ml: 'മാർക്കർ' }, { id: 'high', name: 'Highlighter', ml: 'ഹൈലൈറ്റർ' },
  { id: 'neon', name: 'Neon', ml: 'നിയോൺ' }, { id: 'edge', name: 'Outlined', ml: 'അരികുള്ളത്' }, { id: 'chalk', name: 'Chalk', ml: 'ചോക്ക്' }, { id: 'dash', name: 'Dashes', ml: 'മുറിവര' }, { id: 'dots', name: 'Dots', ml: 'കുത്തുകൾ' },
  { id: 'rainbow', name: 'Rainbow', ml: 'മഴവില്ല്' }, { id: 'arrow', name: 'Arrow', ml: 'അമ്പ്' }, { id: 'line', name: 'Straight line', ml: 'നേർവര' }, { id: 'rect', name: 'Box', ml: 'ചതുരം' }, { id: 'oval', name: 'Circle', ml: 'വട്ടം' },
];
/** These keep only where the finger started and where it is now. */
export const twoPoint = (pen: string | undefined) => pen === 'line' || pen === 'rect' || pen === 'oval';

/** Shapes made from two points, as the line that draws them. */
function lineOf(s: Stroke): number[] {
  const { p } = s;
  if (!twoPoint(s.pen) || p.length < 4) return p;
  const [x0, y0] = p, x1 = p[p.length - 2], y1 = p[p.length - 1], out: number[] = [];
  if (s.pen === 'line') return [x0, y0, x1, y1];
  if (s.pen === 'rect') { for (const [ax, ay, bx, by] of [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]]) for (let i = 0; i <= 12; i++) out.push(ax + ((bx - ax) * i) / 12, ay + ((by - ay) * i) / 12); return out; }
  for (let i = 0; i <= 72; i++) { const a = -Math.PI / 2 + (i / 72) * 2 * Math.PI; out.push((x0 + x1) / 2 + (Math.cos(a) * (x1 - x0)) / 2, (y0 + y1) / 2 + (Math.sin(a) * (y1 - y0)) / 2); }
  return out;
}
const lengthOf = (p: number[]) => { let l = 0.5; for (let i = 2; i < p.length; i += 2) l += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); return l; };
function upTo(p: number[], len: number): number[] {
  const out = p.slice(0, 2);
  for (let i = 2; i < p.length; i += 2) {
    const d = Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
    if (d > len) { const k = len / Math.max(1e-6, d); out.push(p[i - 2] + (p[i] - p[i - 2]) * k, p[i - 1] + (p[i + 1] - p[i - 1]) * k); break; }
    out.push(p[i], p[i + 1]); len -= d;
  }
  return out;
}
const noise = (i: number, k: number) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };

/** One stroke. The canvas is set up so that one unit is one percent of the video's short side. */
export function drawStroke(c: CanvasRenderingContext2D, s: Stroke, points = lineOf(s)) {
  const { w } = s, col = s.c ?? '#ffffff', p = points;
  if (p.length < 2) return;
  c.save();
  c.lineCap = c.lineJoin = 'round';
  c.strokeStyle = c.fillStyle = col;
  c.lineWidth = w;
  const run = () => { c.beginPath(); trace(c, p); c.stroke(); };
  if (s.rub) { c.globalCompositeOperation = 'destination-out'; run(); c.restore(); return; }
  switch (s.pen) {
    case 'ink': { // a slanted nib: wide one way, thin the other
      const n = w * 0.5, a = -Math.PI / 4, dx = Math.cos(a) * n, dy = Math.sin(a) * n;
      c.lineWidth = Math.max(0.12, w * 0.12);
      for (let i = 0; i + 3 < p.length || i === 0; i += 2) { const x1 = p[i + 2] ?? p[i] + 0.01, y1 = p[i + 3] ?? p[i + 1]; c.beginPath(); c.moveTo(p[i] - dx, p[i + 1] - dy); c.lineTo(p[i] + dx, p[i + 1] + dy); c.lineTo(x1 + dx, y1 + dy); c.lineTo(x1 - dx, y1 - dy); c.closePath(); c.fill(); c.stroke(); }
      break;
    }
    case 'marker': c.lineCap = 'square'; c.lineJoin = 'bevel'; c.globalAlpha = 0.88; run(); break;
    case 'high': c.lineCap = 'butt'; c.globalAlpha = 0.42; c.lineWidth = w * 2.2; run(); break;
    case 'neon': { const k = Math.abs(c.getTransform().a) || 1; c.shadowColor = col; for (const b of [w * 2.6, w * 1.2]) { c.shadowBlur = b * k; run(); } c.shadowBlur = 0; c.strokeStyle = s.c2 ?? '#ffffff'; c.lineWidth = w * 0.42; run(); break; }
    case 'edge': c.strokeStyle = s.c2 ?? '#000000'; c.lineWidth = w * 1.7; run(); c.strokeStyle = col; c.lineWidth = w; run(); break;
    case 'chalk': {
      let k = 0;
      for (let i = 2; i < p.length; i += 2) {
        const d = Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]), n = Math.max(1, Math.ceil(d / Math.max(0.12, w * 0.06)));
        for (let j = 0; j < n; j++, k++) for (let q = 0; q < 4; q++) { const a = noise(k, q) * 6.2832, r = Math.sqrt(noise(k, q + 9)) * w * 0.5, t = j / n; c.globalAlpha = 0.25 + noise(k, q + 20) * 0.6; c.fillRect(p[i - 2] + (p[i] - p[i - 2]) * t + Math.cos(a) * r, p[i - 1] + (p[i + 1] - p[i - 1]) * t + Math.sin(a) * r, w * 0.09, w * 0.09); }
      }
      break;
    }
    case 'dash': c.setLineDash([w * 2.4, w * 1.9]); run(); break;
    case 'dots': c.setLineDash([0.01, w * 1.9]); run(); break;
    case 'rainbow': { let l = 0; for (let i = 2; i < p.length; i += 2) { l += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); c.strokeStyle = `hsl(${(l * 7) % 360} 95% 60%)`; c.beginPath(); c.moveTo(p[i - 2], p[i - 1]); c.lineTo(p[i], p[i + 1]); c.stroke(); } break; }
    case 'arrow': {
      run();
      let i = p.length - 4;
      const x = p[p.length - 2], y = p[p.length - 1];
      while (i > 0 && Math.hypot(x - p[i], y - p[i + 1]) < w * 2) i -= 2; // the last bit alone would point where the finger trembled
      if (i >= 0) { const a = Math.atan2(y - p[i + 1], x - p[i]), r = w * 3.6; c.beginPath(); c.moveTo(x - Math.cos(a - 0.6) * r, y - Math.sin(a - 0.6) * r); c.lineTo(x, y); c.lineTo(x - Math.cos(a + 0.6) * r, y - Math.sin(a + 0.6) * r); c.stroke(); }
      break;
    }
    default: run();
  }
  c.restore();
}

/** The whole drawing, or the first part of it while it draws itself. */
export function drawArt(c: CanvasRenderingContext2D, a: Pick<Art, 'strokes'>, part = 1) {
  if (part >= 1) { for (const s of a.strokes) drawStroke(c, s); return; }
  const lines = a.strokes.map(lineOf), lens = lines.map((l, i) => (a.strokes[i].rub ? 0 : lengthOf(l)));
  let left = lens.reduce((x, y) => x + y, 0) * Math.max(0, part);
  for (let i = 0; i < lines.length && left > 0; i++) { drawStroke(c, a.strokes[i], left >= lens[i] ? lines[i] : upTo(lines[i], left)); left -= lens[i]; }
}

/** Room the ink takes around the points, by pen. */
const spread = (s: Stroke) => (s.pen === 'neon' ? s.w * 3.4 : s.pen === 'high' ? s.w * 1.2 : s.pen === 'arrow' ? s.w * 4 : s.pen === 'edge' ? s.w : s.w * 0.75);
/** Cuts the paper to the size of the drawing. Gives the drawing measured from its own middle, and where that middle was. A `still` middle stays, with as much paper on every side of it. */
export function trimArt(strokes: Stroke[], still = false): { w: number; h: number; x: number; y: number; strokes: Stroke[] } | null {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of strokes) if (!s.rub) { const r = spread(s), p = lineOf(s); for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i] - r); x1 = Math.max(x1, p[i] + r); y0 = Math.min(y0, p[i + 1] - r); y1 = Math.max(y1, p[i + 1] + r); } }
  if (!(x1 > x0)) return null;
  if (still) { x1 = Math.max(x1, -x0); x0 = -x1; y1 = Math.max(y1, -y0); y0 = -y1; }
  const x = (x0 + x1) / 2, y = (y0 + y1) / 2;
  return { w: x1 - x0, h: y1 - y0, x, y, strokes: strokes.map((s) => ({ ...s, p: s.p.map((v, i) => +(v - (i % 2 ? y : x)).toFixed(2)) })) };
}
