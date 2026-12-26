/** Collages and still pictures: rules that hold after every edit, so no tool has to know about them. */
import { COLLAGES, type CollageDef } from '@/data/collages';
import { freeLane, TF0, uid, type LayerItem, type Mask, type MediaItem, type Project } from './model';

/** Length of a still picture's timeline, and the moment of it that is shown: animated effects are in full swing there. */
export const STILL = 3, STILL_AT = 1.5;

export const layoutsFor = (n: number): CollageDef[] => COLLAGES.filter((c) => c.n === n);
export const layoutById = (id: string): CollageDef | undefined => COLLAGES.find((c) => c.id === id);
export const MAX_CELLS = 9;

/** Moves every side of a hollow-free outline inwards by `d`. */
function shrink(p: [number, number][], d: number): [number, number][] {
  const n = p.length, cx = p.reduce((s, q) => s + q[0], 0) / n, cy = p.reduce((s, q) => s + q[1], 0) / n;
  const side = p.map(([x0, y0], i) => {
    const [x1, y1] = p[(i + 1) % n], l = Math.hypot(x1 - x0, y1 - y0) || 1;
    let nx = (y1 - y0) / l, ny = -(x1 - x0) / l, c = nx * x0 + ny * y0;
    if (nx * cx + ny * cy > c) { nx = -nx; ny = -ny; c = -c; }
    return [nx, ny, c - d];
  });
  return side.map(([a1, b1, c1], i) => { const [a0, b0, c0] = side[(i + n - 1) % n], q = a0 * b1 - a1 * b0; return Math.abs(q) < 1e-6 ? p[i] : [(c0 * b1 - c1 * b0) / q, (a0 * c1 - a1 * c0) / q]; });
}

export interface CellBox { frame: [number, number]; x: number; y: number; mask?: Mask; top: boolean }
/** Where the cells of a layout lie on a canvas. */
export function cellsOf(def: CollageDef, W: number, H: number, c: { gap: number; pad: number; round: number }): CellBox[] {
  const u = Math.min(W, H) / 100, g = c.gap * u, m = c.pad * u - g / 2, aw = W - 2 * m, ah = H - 2 * m, r = c.round * u;
  return def.cells.map((d) => {
    let x = m + d.b[0] * aw, y = m + d.b[1] * ah, w = d.b[2] * aw, h = d.b[3] * ah, mask: Mask | undefined;
    const as = (o: Partial<Mask>): Mask => ({ type: 'rect', x: 0, y: 0, w: 1, h: 1, rot: 0, feather: 0, round: 0, invert: false, ...o });
    if (d.p) {
      const q = shrink(d.p.map(([a, b]) => [m + a * aw, m + b * ah]), g / 2), xs = q.map((a) => a[0]), ys = q.map((a) => a[1]);
      x = Math.min(...xs); y = Math.min(...ys); w = Math.max(...xs) - x; h = Math.max(...ys) - y;
      mask = as({ type: 'pen', pts: q.map(([a, b]) => [+((a - x) / w - 0.5).toFixed(5), +((b - y) / h - 0.5).toFixed(5), 0]) });
    } else if (d.top) {
      // shapes keep their proportions whatever the canvas
      if (d.s) { const s = Math.min(w, h), cx = x + w / 2, cy = y + h / 2; x = cx - s / 2; y = cy - s / 2; w = h = s; mask = as({ type: d.s }); }
    } else { x += g / 2; y += g / 2; w -= g; h -= g; }
    w = Math.max(4, w); h = Math.max(4, h);
    if (!mask && r > 0) mask = as({ round: +Math.min(1, r / (Math.min(w, h) / 2)).toFixed(5) });
    return { frame: [w / W, h / H], x: (x + w / 2) / W - 0.5, y: (y + h / 2) / H - 0.5, mask, top: !!d.top };
  });
}

export const cellItems = (p: Project): MediaItem[] => p.layers.filter((l): l is MediaItem => l.kind === 'media' && l.cell !== undefined).sort((a, b) => a.cell! - b.cell!);

const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
const alike = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

/** Puts the pictures of a collage where its layout says. With more or fewer pictures than places it takes the first layout that fits. */
function lay(p: Project): Project {
  const items = cellItems(p), c = p.collage!;
  if (!items.length) return { ...p, collage: undefined };
  const def = [layoutById(c.id), ...layoutsFor(items.length)].find((d) => d?.n === items.length);
  if (!def) return p;
  // the colour between the pictures also runs around the ones that lie on top
  const boxes = cellsOf(def, p.w, p.h, c), ring = p.bg.t === 'color' || p.bg.t === 'grad' || p.bg.t === 'pattern' ? (p.bg.t === 'color' ? p.bg.c : p.bg.c[0]) : '#ffffff', fresh = new Map<string, MediaItem>();
  items.forEach((i, n) => {
    const b = boxes[n], edge = b.top && c.gap > 0 ? { c: ring, w: c.gap } : undefined, own = i.mask && (i.mask.type === 'line' || i.mask.type === 'band' || i.mask.type === 'text' || i.mask.type === 'brush') ? i.mask : b.mask;
    if (i.cell === n && i.frame && near(i.frame[0], b.frame[0]) && near(i.frame[1], b.frame[1]) && near(i.tf.x, b.x) && near(i.tf.y, b.y) && i.tf.scale === 1 && !i.tf.rot && alike(i.mask, own) && alike(i.edge, edge)) return;
    fresh.set(i.id, { ...i, cell: n, frame: b.frame, mask: alike(i.mask, own) ? i.mask : own, edge: alike(i.edge, edge) ? i.edge : edge, tf: { ...i.tf, x: b.x, y: b.y, scale: 1, rot: 0 } });
  });
  // the ones on top come last in the layout, so their order is also the order of the layers
  const over = p.layers.filter((l): l is MediaItem => l.kind === 'media').sort((a, b) => (a.cell ?? 1e3 + a.lane) - (b.cell ?? 1e3 + b.lane)), lanes = new Map(over.map((l, n) => [l.id, n]));
  const together = over.every((a) => over.every((b) => a === b || (a.start < b.start + b.dur && b.start < a.start + a.dur)));
  if (together) for (const l of over) { const q = fresh.get(l.id) ?? l, n = lanes.get(l.id)!; if (q.lane !== n) fresh.set(l.id, { ...q, lane: n }); }
  const collage = def.id === c.id ? c : { ...c, id: def.id };
  return !fresh.size && collage === c ? p : { ...p, collage, layers: fresh.size ? p.layers.map((l) => fresh.get(l.id) ?? l) : p.layers };
}

/** A picture has no before and after: everything is there from the start to the end, and nothing moves in or out. */
function hold(p: Project): Project {
  let main = p.main, layers = p.layers;
  if (main.length > 1) { // above the pictures that are there, and what is added later lies above it
    const top = Math.max(-1, ...layers.map((l) => (l.kind === 'media' ? l.lane : -1))) + 1;
    layers = [...layers, ...main.slice(1).map((m, n): LayerItem => ({ ...m, trans: undefined, lane: top + n, tf: { ...m.tf, scale: m.tf.scale * 0.55 } }))]; main = main.slice(0, 1);
  }
  if (main.some((m) => m.dur !== STILL || m.anim || m.trans)) main = main.map((m) => ({ ...m, start: 0, dur: STILL, anim: undefined, trans: undefined }));
  if (layers.some((l) => l.start !== 0 || l.dur !== STILL || ('anim' in l && l.anim) || (l.kind === 'text' && l.karaoke))) {
    const done: LayerItem[] = [], group = (l: LayerItem) => (l.kind === 'media' ? 0 : l.kind === 'fx' || l.kind === 'adjust' ? 1 : 2);
    // what was there first stays below what was added or pasted after it
    for (const l of [...layers].sort((a, b) => a.lane - b.lane || a.start - b.start)) {
      const n = { ...l, start: 0, dur: STILL } as LayerItem;
      if ('anim' in n) delete n.anim;
      if (n.kind === 'text') delete n.karaoke;
      const same = done.filter((x) => group(x) === group(n));
      done.push(same.some((x) => x.lane === n.lane) ? { ...n, lane: freeLane(same, 0, STILL) } : n);
    }
    const by = new Map(done.map((l) => [l.id, l]));
    layers = layers.map((l) => by.get(l.id)!);
  }
  return main === p.main && layers === p.layers ? p : { ...p, main, layers };
}

export function tidy(p: Project): Project {
  if (p.photo) p = hold(p);
  return p.collage ? lay(p) : p;
}

/** A collage of these pictures, in the first layout that fits. */
export const collageOf = (clips: MediaItem[], over: Partial<Collage0> = {}): Pick<Project, 'layers' | 'collage' | 'bg'> => ({
  bg: { t: 'color', c: '#ffffff' },
  collage: { id: layoutsFor(clips.length)[0]?.id ?? '', gap: 1.6, pad: 1.6, round: 0, ...over },
  layers: clips.map((c, n) => ({ ...c, id: c.id || uid('m'), start: 0, lane: n, cell: n, tf: { ...TF0 } })),
});
type Collage0 = NonNullable<Project['collage']>;

/** Two pictures change places. */
export const swapCells = (p: Project, a: string, b: string): Project => {
  const x = cellItems(p).find((i) => i.id === a), y = cellItems(p).find((i) => i.id === b);
  return x && y ? tidy({ ...p, layers: p.layers.map((l) => (l === x ? { ...x, cell: y.cell } : l === y ? { ...y, cell: x.cell } : l)) }) : p;
};
