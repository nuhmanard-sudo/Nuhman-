/** Where each point of a shown picture lies in its file: crop, straightening, perspective, mirroring, turns and steadying as one matrix. */
import type { Crop } from '../model';

/** 3 x 3, row by row. */
export type M3 = number[];
export const ID: M3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const mul = (a: M3, b: M3): M3 => [0, 3, 6].flatMap((r) => [0, 1, 2].map((c) => a[r] * b[c] + a[r + 1] * b[c + 3] + a[r + 2] * b[c + 6]));
/** Quarter turns: from the turned picture back to the one before. */
const TURN: M3[] = [ID, [0, 1, 0, -1, 0, 1, 0, 0, 1], [-1, 0, 1, 0, -1, 1, 0, 0, 1], [0, -1, 1, 1, 0, 0, 0, 0, 1]];

const MIRROR: M3 = [-1, 0, 1, 0, 1, 0, 0, 0, 1];

/** Turned by `r` around the middle, `z` times larger and moved, in a picture `a` times as wide as high. */
function spin(r: number, z: number, a: number, dx = 0, dy = 0): M3 {
  const c = Math.cos(r) / z, s = Math.sin(r) / z;
  return [c, -s / a, 0.5 + dx - 0.5 * c + (0.5 * s) / a, s * a, c, 0.5 + dy - 0.5 * s * a - 0.5 * c, 0, 0, 1];
}
/** Looks at the picture from the side or from above. Grows just enough to leave no empty corners. */
function lean(kx: number, ky: number): M3 {
  const a = kx * 0.0035, b = ky * 0.0035, s = 1 - Math.abs(a) - Math.abs(b), e = 0.5 * (1 - s - a - b);
  return [s + a, b, e, a, s + b, e, 2 * a, 2 * b, 1 - a - b];
}

export type Part = { x: number; y: number; w: number; h: number };
/** The same part of a picture after `n` quarter turns, and before them. */
export const toView = (r: Part, n: number): Part => { for (; n > 0; n--) r = { x: 1 - r.y - r.h, y: r.x, w: r.h, h: r.w }; return r; };
export const toSource = (r: Part, n: number): Part => toView(r, (4 - n) % 4);

export interface Look { crop?: Crop; flipX?: boolean; flipY?: boolean; /** Turns stored in the file. */ rot?: number; /** The file says that the turned picture is seen in a mirror, as phones do with films of the front camera. */ mirror?: boolean; /** Shift, turn and size that keep it steady. */ stab?: readonly number[] }
/**
 * `part` is what shows of the upright picture, `sw` x `sh` its size. The part is cut from the straightened picture,
 * so the crop screen shows exactly what comes out.
 */
export function pictureMap(part: Part, sw: number, sh: number, l: Look): M3 {
  const turn = l.crop?.turn ?? 0, tilt = ((l.crop?.tilt ?? 0) * Math.PI) / 180, { kx = 0, ky = 0 } = l.crop ?? {}, a = turn % 2 ? sh / sw : sw / sh;
  let { x, y, w, h } = toView(part, turn), m = TURN[(l.rot ?? 0) % 4];
  if (l.mirror) m = mul(m, MIRROR);
  if (l.flipX) x = 1 - x - w;
  if (l.flipY) y = 1 - y - h;
  if (l.stab) m = mul(m, spin(l.stab[2], l.stab[3], sw / sh, l.stab[0], l.stab[1]));
  m = mul(m, TURN[turn]);
  if (l.flipX) m = mul(m, MIRROR);
  if (l.flipY) m = mul(m, [1, 0, 0, 0, -1, 1, 0, 0, 1]);
  if (tilt) m = mul(m, spin(-tilt, Math.cos(tilt) + Math.max(a, 1 / a) * Math.abs(Math.sin(tilt)), a));
  if (kx || ky) m = mul(m, lean(kx, ky));
  return mul(m, [w, 0, x, 0, h, y, 0, 0, 1]);
}
/** The way back. */
export const inverse = (m: M3): M3 => [m[4] * m[8] - m[5] * m[7], m[2] * m[7] - m[1] * m[8], m[1] * m[5] - m[2] * m[4], m[5] * m[6] - m[3] * m[8], m[0] * m[8] - m[2] * m[6], m[2] * m[3] - m[0] * m[5], m[3] * m[7] - m[4] * m[6], m[1] * m[6] - m[0] * m[7], m[0] * m[4] - m[1] * m[3]];
/** Where a point goes. */
export const through = (m: M3, u: number, v: number): [number, number] => { const d = m[6] * u + m[7] * v + m[8]; return [(m[0] * u + m[1] * v + m[2]) / d, (m[3] * u + m[4] * v + m[5]) / d]; };
