import { describe, expect, it } from 'vitest';
import { inverse, pictureMap, through, toView, type Look } from '@/engine/gl/map';

const near = (a: [number, number], b: [number, number]) => { expect(a[0]).toBeCloseTo(b[0], 9); expect(a[1]).toBeCloseTo(b[1], 9); };
const ALL = { x: 0, y: 0, w: 1, h: 1 }, W = 1920, H = 1080;
/** The same, step by step for one point. */
function byHand(part: typeof ALL, l: Look, u: number, v: number): [number, number] {
  const t = l.crop?.turn ?? 0, a = t % 2 ? H / W : W / H, r = { ...toView(part, t) };
  if (l.flipX) r.x = 1 - r.x - r.w;
  if (l.flipY) r.y = 1 - r.y - r.h;
  let x = r.x + u * r.w, y = r.y + v * r.h;
  const spin = (deg: number, z: number, q: number, dx = 0, dy = 0) => { const px = (x - 0.5) * q, py = y - 0.5, c = Math.cos(deg), s = Math.sin(deg); x = (c * px - s * py) / z / q + 0.5 + dx; y = (s * px + c * py) / z + 0.5 + dy; };
  const turn = (n: number) => { for (; n > 0; n--) [x, y] = [y, 1 - x]; };
  const tilt = ((l.crop?.tilt ?? 0) * Math.PI) / 180;
  if (tilt) spin(-tilt, Math.cos(tilt) + Math.max(a, 1 / a) * Math.abs(Math.sin(tilt)), a);
  if (l.flipX) x = 1 - x;
  if (l.flipY) y = 1 - y;
  turn(t);
  if (l.stab) spin(l.stab[2], l.stab[3], W / H, l.stab[0], l.stab[1]);
  turn(l.rot ?? 0);
  return [x, y];
}

describe('from the shown picture to its file', () => {
  it('leaves a plain picture alone and finds the corners of a crop', () => {
    near(through(pictureMap(ALL, W, H, {}), 0.3, 0.8), [0.3, 0.8]);
    const m = pictureMap({ x: 0.2, y: 0.1, w: 0.5, h: 0.4 }, W, H, {});
    near(through(m, 0, 0), [0.2, 0.1]); near(through(m, 1, 1), [0.7, 0.5]);
  });
  it('shows the cropped part whatever the turn and mirroring', () => {
    const part = { x: 0.2, y: 0.1, w: 0.5, h: 0.4 };
    for (const turn of [0, 1, 2, 3] as const) for (const flipX of [false, true]) for (const flipY of [false, true]) {
      const m = pictureMap(part, W, H, { crop: { ...part, turn }, flipX, flipY }), c = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([u, v]) => through(m, u, v));
      expect(Math.min(...c.map((q) => q[0]))).toBeCloseTo(0.2); expect(Math.max(...c.map((q) => q[0]))).toBeCloseTo(0.7);
      expect(Math.min(...c.map((q) => q[1]))).toBeCloseTo(0.1); expect(Math.max(...c.map((q) => q[1]))).toBeCloseTo(0.5);
    }
  });
  it('is the same as doing every step for itself', () => {
    const part = { x: 0.15, y: 0.3, w: 0.6, h: 0.45 };
    for (const turn of [0, 1, 2, 3] as const) for (const rot of [0, 1, 3]) for (const flipX of [false, true]) for (const tilt of [0, 9, -25]) {
      const l: Look = { crop: { ...part, turn, tilt }, flipX, flipY: turn === 2, rot, stab: [0.02, -0.01, 0.04, 1.12] }, m = pictureMap(part, W, H, l);
      for (const [u, v] of [[0, 0], [0.5, 0.5], [0.9, 0.2]]) near(through(m, u, v), byHand(part, l, u, v));
    }
  });
  it('shows a file that says so mirrored, after it was turned the way it says', () => {
    // where the four corners of the upright picture lie in a file that is shown turned to the right by a quarter, and then mirrored: the front camera's way
    const corners = (rot: number, mirror: boolean) => [[0, 0], [1, 0], [0, 1], [1, 1]].map(([u, v]) => through(pictureMap(ALL, W, H, { rot, mirror }), u, v).map((q) => Math.round(q) + 0));
    for (const rot of [0, 1, 2, 3]) { const [a, b, c, d] = corners(rot, false); expect(corners(rot, true)).toEqual([b, a, d, c]); }
    expect(corners(0, true)).toEqual([[1, 0], [0, 0], [1, 1], [0, 1]]);
    // a crop, a tilt and mirroring by hand all come on top of that: they belong to the picture as it is seen
    const l: Look = { crop: { x: 0.2, y: 0.1, w: 0.5, h: 0.4, turn: 0 }, flipX: true, rot: 1 }, part = { x: 0.2, y: 0.1, w: 0.5, h: 0.4 };
    for (const [u, v] of [[0, 0], [0.3, 0.8], [1, 0.5]]) {
      const seen = byHand(part, { ...l, rot: 0 }, u, v), file = through(pictureMap(part, W, H, { ...l, mirror: true }), u, v);
      near(file, through(pictureMap(ALL, W, H, { rot: 1 }), 1 - seen[0], seen[1]));
    }
  });
  it('goes back the same way', () => {
    const m = pictureMap({ x: 0.1, y: 0.05, w: 0.8, h: 0.75 }, 1600, 900, { crop: { x: 0.1, y: 0.2, w: 0.6, h: 0.5, turn: 3, tilt: 9, kx: 30, ky: -20 }, flipX: true }), b = inverse(m);
    for (const [u, v] of [[0, 0], [0.3, 0.8], [1, 0.5]]) { const [x, y] = through(b, ...through(m, u, v)); expect(x).toBeCloseTo(u, 6); expect(y).toBeCloseTo(v, 6); }
  });
  it('leaves no empty corners, and perspective widens the far side', () => {
    for (const [tilt, kx, ky] of [[30, 0, 0], [0, 100, -100], [-12, -40, 70]]) {
      const m = pictureMap(ALL, W, H, { crop: { ...ALL, turn: 0, tilt, kx, ky } });
      for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) for (const q of through(m, u, v)) { expect(q).toBeGreaterThan(-1e-9); expect(q).toBeLessThan(1 + 1e-9); }
    }
    const m = pictureMap(ALL, W, H, { crop: { ...ALL, turn: 0, ky: -50 } }), top = through(m, 1, 0)[0] - through(m, 0, 0)[0], low = through(m, 1, 1)[0] - through(m, 0, 1)[0];
    expect(top).toBeLessThan(low); // less of the picture at the top, so it is stretched there: straightens a building seen from below
  });
});
