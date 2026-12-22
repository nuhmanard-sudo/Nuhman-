/** Animation contracts. A clip animation moves a whole layer; a text animation moves each letter, word or line. */
import { clamp, type AnimRef } from './model';
import type { Unit } from './text/layout';

/** What an animation can change. Neutral values leave the layer as placed. */
export interface Pose {
  /** Shift: fractions of the canvas for clips, letter heights for text. */
  x: number; y: number;
  s: number; sx: number; sy: number;
  /** Degrees. rx/ry tilt in 3D. */
  rot: number; rx: number; ry: number;
  /** Skew. */
  kx: number; ky: number;
  op: number;
  /** Soft blur, and motion blur along x and y: fractions of the layer. */
  blur: number; mx: number; my: number; zoom: number;
  /** Pivot, -0.5..0.5 of the layer. */
  px: number; py: number;
  /** Reveal pattern (see QUAD_FS), its progress and softness. */
  reveal: number; prog: number; soft: number;
  /** Colour mixed over the layer. */
  tint: [r: number, g: number, b: number, a: number];
  /** Effect run on the layer while it animates. */
  fx?: string; fxAmt: number;
}

export const pose = (): Pose => ({
  x: 0, y: 0, s: 1, sx: 1, sy: 1, rot: 0, rx: 0, ry: 0, kx: 0, ky: 0, op: 1, blur: 0, mx: 0, my: 0, zoom: 0, px: 0, py: 0,
  reveal: 0, prog: 1, soft: 0.05, tint: [1, 1, 1, 0], fxAmt: 0,
});

/** Turns a movement round, so that it follows text from right to left the way it follows text from left to right. */
export function mirror(o: Pose) {
  o.x = -o.x; o.rot = -o.rot; o.ry = -o.ry; o.kx = -o.kx; o.px = -o.px;
  if (o.reveal === 1) o.reveal = 2; else if (o.reveal === 2) o.reveal = 1;
}

export type AnimKind = 'in' | 'out' | 'loop';

export interface ClipAnimDef {
  id: string; name: string; ml?: string; kind: AnimKind;
  /** Default length in seconds. */
  dur?: number;
  /** in: p goes 0 (hidden) to 1 (in place). out: 1 to 0. loop: p is the phase 0..1 and t the running time. */
  fn(o: Pose, p: number, t: number): void;
}

export interface GlyphCtx {
  /** Position in the order, how many there are, and two steady random numbers 0..1 for this piece. */
  i: number; n: number; r: number; r2: number; t: number;
  /** Where the piece sits on the block, -0.5..0.5. */
  cx: number; cy: number;
  word: number; line: number;
}
export interface TextAnimDef {
  id: string; name: string; ml?: string; kind: AnimKind; unit: Unit;
  /** Share of the time each piece takes; the rest is spread between them. Small = one after another. */
  win?: number;
  /** Its name says from which side it comes. All others are mirrored for text that runs from right to left. */
  side?: boolean;
  order?: 'fwd' | 'rev' | 'mid' | 'edge' | 'rnd';
  dur?: number;
  fn(o: Pose, p: number, c: GlyphCtx): void;
}

export const E = {
  out: (t: number) => 1 - (1 - t) ** 3,
  out5: (t: number) => 1 - (1 - t) ** 5,
  in: (t: number) => t * t * t,
  io: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  back: (t: number, s = 1.7) => 1 + (s + 1) * (t - 1) ** 3 + s * (t - 1) ** 2,
  elastic: (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : 2 ** (-9 * t) * Math.sin((t * 9 - 0.75) * ((2 * Math.PI) / 3.2)) + 1),
  bounce: (t: number) => {
    const n = 7.5625, d = 2.75;
    if (t < 1 / d) return n * t * t;
    if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
    if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
    return n * (t -= 2.625 / d) * t + 0.984375;
  },
  sin: (t: number) => Math.sin(t * Math.PI * 2),
  lerp: (a: number, b: number, t: number) => a + (b - a) * t,
};

export const rnd = (i: number, k = 1): number => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };

export interface Active<D> { def: D; p: number; t: number }
type Anims = { in?: AnimRef; out?: AnimRef; loop?: AnimRef } | undefined;

/** Which animations are running `t` seconds into an item. `p` follows the convention of ClipAnimDef.fn. */
export function activeAnims<D extends { kind: AnimKind }>(anim: Anims, t: number, dur: number, find: (id: string) => D | undefined): Active<D>[] {
  const out: Active<D>[] = [];
  if (!anim) return out;
  const put = (r: AnimRef | undefined, f: (d: number) => [run: boolean, p: number]) => {
    if (!r) return;
    const def = find(r.id);
    if (!def) return;
    const [run, p] = f(Math.max(0.05, Math.min(r.dur, dur)));
    if (run) out.push({ def, p: clamp(p, 0, 1), t });
  };
  put(anim.loop, (d) => [true, (t / d) % 1]);
  put(anim.in, (d) => [t < d, t / d]);
  put(anim.out, (d) => [t > dur - d, (dur - t) / d]);
  return out;
}

/** Progress of one piece when pieces start one after another. */
export function staggered(p: number, rank: number, n: number, win: number): number {
  if (n < 2) return clamp(p / Math.max(win, 0.001), 0, 1);
  const start = (rank / (n - 1)) * (1 - win);
  return win <= 0.001 ? (p >= start ? 1 : 0) : clamp((p - start) / win, 0, 1);
}

export function rankOf(order: TextAnimDef['order'], i: number, n: number): number {
  switch (order) {
    case 'rev': return n - 1 - i;
    case 'mid': return Math.abs(i - (n - 1) / 2) * 2 * ((n - 1) / Math.max(1, n - 1));
    case 'edge': return n - 1 - Math.abs(i - (n - 1) / 2) * 2;
    case 'rnd': return rnd(i, 3) * (n - 1);
    default: return i;
  }
}
