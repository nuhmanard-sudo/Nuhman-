/** Turns a drawn mask into a distance field: how far each point is from the edge. Its edge can then be softened, turned inside out, outlined and resized without drawing it again. */
import { TEXT0, type Mask, type Stroke } from '../model';
import { maskShapeById } from '@/data/maskShapes';
import { layoutText } from '../text/layout';
import { fontVersion } from '../text/fonts';

/** The picture reaches this far beyond the mask's own box, so soft edges have room. Also in the shader. */
export const ROOM = 1.3;
const FAR = 1e12;

/** Squared distance to the nearest zero along one line (Felzenszwalb and Huttenlocher). */
function line(g: Float64Array, at: number, step: number, n: number, f: Float64Array, v: Int32Array, z: Float64Array) {
  v[0] = 0; z[0] = -Infinity; z[1] = Infinity; f[0] = g[at];
  for (let q = 1, k = 0; q < n; q++) {
    f[q] = g[at + q * step];
    let s: number;
    do { const r = v[k]; s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2; } while (s <= z[k] && --k > -1);
    k++;
    v[k] = q; z[k] = s; z[k + 1] = Infinity;
  }
  for (let q = 0, k = 0; q < n; q++) { while (z[k + 1] < q) k++; const d = q - v[k]; g[at + q * step] = f[v[k]] + d * d; }
}
/** Signed distance to the edge of a drawing in fractions of its height: negative inside. `a` holds its coverage, 0..255, every `step` bytes. */
export function distanceField(a: ArrayLike<number>, w: number, h: number, step = 1, first = 0): Float32Array {
  const n = w * h, out = new Float64Array(n), inn = new Float64Array(n), m = Math.max(w, h), f = new Float64Array(m), v = new Int32Array(m), z = new Float64Array(m + 1);
  for (let i = 0; i < n; i++) {
    const c = a[i * step + first] / 255, d = 0.5 - c; // partly covered pixels say where between them the edge lies
    out[i] = c >= 1 ? 0 : c <= 0 ? FAR : d > 0 ? d * d : 0;
    inn[i] = c >= 1 ? FAR : c <= 0 ? 0 : d < 0 ? d * d : 0;
  }
  for (const g of [out, inn]) { for (let x = 0; x < w; x++) line(g, x, w, h, f, v, z); for (let y = 0; y < h; y++) line(g, y * w, 1, w, f, v, z); }
  const r = new Float32Array(n);
  for (let i = 0; i < n; i++) r[i] = Math.max(-4, Math.min(4, (Math.sqrt(out[i]) - Math.sqrt(inn[i])) / h));
  return r;
}

/** A smooth line through the points of a finger stroke. */
export function trace(c: CanvasRenderingContext2D | Path2D, p: number[], kx = 1, ky = kx) {
  if (p.length < 4) { c.moveTo(p[0] * kx, p[1] * ky); c.lineTo(p[0] * kx + 0.01, p[1] * ky); return; }
  c.moveTo(p[0] * kx, p[1] * ky);
  for (let i = 2; i < p.length - 2; i += 2) c.quadraticCurveTo(p[i] * kx, p[i + 1] * ky, ((p[i] + p[i + 2]) / 2) * kx, ((p[i + 1] + p[i + 3]) / 2) * ky);
  c.lineTo(p[p.length - 2] * kx, p[p.length - 1] * ky);
}

/** Closed outline through corners, bending smoothly where asked to. */
export function outline(pts: NonNullable<Mask['pts']>, k = 1): string {
  const n = pts.length, at = (i: number) => pts[(i + n) % n], f = (v: number) => +(v * k).toFixed(4);
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const a = at(i), b = at(i + 1), p = at(i - 1), q = at(i + 2);
    // handles run along the line between the neighbours, a third of the way
    const h1 = a[2] ? [a[0] + (b[0] - p[0]) / 6, a[1] + (b[1] - p[1]) / 6] : [a[0], a[1]], h2 = b[2] ? [b[0] - (q[0] - a[0]) / 6, b[1] - (q[1] - a[1]) / 6] : [b[0], b[1]];
    d += `C${f(h1[0])} ${f(h1[1])} ${f(h2[0])} ${f(h2[1])} ${f(b[0])} ${f(b[1])}`;
  }
  return d + 'Z';
}

/** True once there is something to cut with. */
export const usable = (m: Mask): boolean => (m.type === 'pen' ? (m.pts?.length ?? 0) > 2 : m.type === 'brush' ? !!m.strokes?.length : m.type === 'text' ? !!m.text?.trim() : true);
/** These are drawn; the others are worked out in the shader. */
export const isDrawn = (m: Mask): boolean => m.type === 'shape' || m.type === 'pen' || m.type === 'text' || m.type === 'brush';

const oids = new WeakMap<object, number>();
let next = 1;
const oid = (o: object | undefined) => { if (!o) return 0; let i = oids.get(o); if (!i) oids.set(o, (i = next++)); return i; };
export const fieldKey = (m: Mask, ar: number, n: number): string => [m.type, m.id, m.text, m.font, m.weight, oid(m.pts), oid(m.strokes), ar.toFixed(2), n, m.type === 'text' ? fontVersion.value : 0].join('|');

let pad: HTMLCanvasElement | null = null;
/** Draws the mask for a box of the given shape (width over height) and measures it. */
export function maskField(m: Mask, ar: number, n: number): { data: Float32Array; w: number; h: number; ready: boolean } {
  const k = Math.min(1, 900 / (n * ar)), h = Math.max(8, Math.round(n * k)), w = Math.max(8, Math.round(n * ar * k));
  const cv = (pad ??= document.createElement('canvas'));
  cv.width = w; cv.height = h;
  const c = cv.getContext('2d', { willReadFrequently: true })!, bw = w / ROOM, bh = h / ROOM;
  let ready = true;
  c.fillStyle = c.strokeStyle = '#fff';
  c.lineJoin = c.lineCap = 'round';
  c.translate(w / 2, h / 2);
  if (m.type === 'shape') { c.scale(bw / 100, bh / 100); c.fill(new Path2D(maskShapeById(m.id ?? '')?.d ?? 'M-50-50H50V50H-50Z')); }
  else if (m.type === 'pen') { c.scale(bw, bh); c.fill(new Path2D(outline(m.pts!))); }
  else if (m.type === 'brush') for (const s of m.strokes!) brush(c, s, bw, bh);
  else {
    const L = layoutText(m.text!, { ...TEXT0, font: m.font ?? TEXT0.font, weight: m.weight ?? TEXT0.weight, size: 20, line: 1.1, width: 90 }, 1000, 1000), s = Math.min(bw / L.w, bh / L.h);
    c.scale(s, s); c.translate(-L.w / 2, -L.h / 2); c.textAlign = 'left'; // else words from right to left would end where they should begin
    for (const r of L.runs) { c.font = r.font; c.direction = r.rtl ? 'rtl' : 'ltr'; c.fillText(r.s, r.x, L.lines[r.line].y); }
    ready = L.ready;
  }
  return { data: distanceField(c.getImageData(0, 0, w, h).data, w, h, 4, 3), w, h, ready };
}
export function brush(c: CanvasRenderingContext2D, s: Stroke, bw: number, bh: number) {
  c.globalCompositeOperation = s.rub ? 'destination-out' : 'source-over';
  c.lineWidth = Math.max(1, s.w * bh);
  c.beginPath(); trace(c, s.p, bw, bh); c.stroke();
}
/** Shape of the text in a text mask, width over height, so its box can start out fitting. */
export function maskTextShape(m: Pick<Mask, 'text' | 'font' | 'weight'>): number {
  const L = layoutText(m.text || 'A', { ...TEXT0, font: m.font ?? TEXT0.font, weight: m.weight ?? TEXT0.weight, size: 20, line: 1.1, width: 90 }, 1000, 1000);
  return L.w / L.h;
}
