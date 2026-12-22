import { describe, expect, test } from 'vitest';
import { distanceField } from '../../src/engine/gl/field';
import { between, corners, evenLight, findCuts, fitMove, follow, Follower, Meter, pyramid, steadyPath, type Grey, type Pt } from '../../src/engine/media/motion';
import { findOffset, levels, spoken } from '../../src/engine/audio/match';

/* a made-up landscape with detail at every size, looked at through a moving camera */
const hash = (x: number, y: number, k = 0) => { const v = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); };
const noise = (x: number, y: number, k = 0) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (hash(i, j, k) * (1 - u) + hash(i + 1, j, k) * u) * (1 - v) + (hash(i, j + 1, k) * (1 - u) + hash(i + 1, j + 1, k) * u) * v; };
const land = (x: number, y: number, k = 0) => 30 + 190 * (0.5 * noise(x / 23, y / 23, k) + 0.3 * noise(x / 9, y / 9, k + 1) + 0.2 * noise(x / 4, y / 4, k + 2));
function shot(w: number, h: number, dx: number, dy: number, rot = 0, k = 0, light = 1, extra?: (x: number, y: number) => number | undefined): Grey {
  const px = new Float32Array(w * h), c = Math.cos(rot), s = Math.sin(rot);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = x - w / 2, v = y - h / 2; px[y * w + x] = Math.min(255, (extra?.(x, y) ?? land(c * u - s * v + dx + 500, s * u + c * v + dy + 500, k)) * light); }
  return { w, h, px };
}

describe('movement', () => {
  test('points are followed to a fraction of a pixel', () => {
    const a = shot(200, 120, 0, 0), b = shot(200, 120, 6.3, -3.8), pts = corners(a, 8, 5), to = follow(pyramid(a), pyramid(b), pts), ok = to.filter((q) => q.err < 10);
    expect(pts.length).toBeGreaterThan(30); expect(ok.length).toBeGreaterThan(pts.length * 0.8);
    const dx = to.map((q, i) => q.x - pts[i][0]).sort((x, y) => x - y), dy = to.map((q, i) => q.y - pts[i][1]).sort((x, y) => x - y);
    expect(dx[dx.length >> 1]).toBeCloseTo(-6.3, 0); expect(Math.abs(dx[dx.length >> 1] + 6.3)).toBeLessThan(0.08); expect(Math.abs(dy[dy.length >> 1] - 3.8)).toBeLessThan(0.08);
  });
  test('the common move is found although a third of the points go elsewhere', () => {
    const from: Pt[] = Array.from({ length: 60 }, (_, i) => [hash(i, 1) * 200, hash(i, 2) * 120]), c = Math.cos(0.03) * 1.02, s = Math.sin(0.03) * 1.02;
    const to = from.map(([x, y], i): Pt => (i % 3 ? [c * x - s * y + 4, s * x + c * y - 2] : [x + 20 * hash(i, 5), y - 15]));
    const m = fitMove(from, to)!;
    expect(m.kept).toBe(40); expect(m.tx).toBeCloseTo(4, 3); expect(m.ty).toBeCloseTo(-2, 3); expect(Math.atan2(m.b, m.a)).toBeCloseTo(0.03, 5);
  });
  test('a shaky pan becomes a smooth one, and no edge shows', () => {
    const n = 60, W = 160, H = 90, m = new Meter(true), sx: number[] = [], sy: number[] = [], sr: number[] = [];
    for (let i = 0; i < n; i++) { sx.push(i * 0.9 + (hash(i, 7) - 0.5) * 5); sy.push((hash(i, 8) - 0.5) * 4); sr.push((hash(i, 9) - 0.5) * 0.02); m.add(shot(W, H, sx[i], sy[i], sr[i]), i / 30); }
    const k = m.done(0, 2), st = steadyPath(k, 2, W / H);
    // what is seen in the middle of the steadied picture, back in landscape coordinates
    const seen = (i: number, on: boolean) => { const u = on ? st.x[i] * W : 0, v = on ? st.y[i] * H : 0, c = Math.cos(sr[i]), s = Math.sin(sr[i]); return [c * u - s * v + sx[i], s * u + c * v + sy[i], sr[i] + (on ? st.rot[i] : 0)]; };
    const jerk = (on: boolean, q: number) => { let s = 0; for (let i = 3; i < n - 3; i++) s += Math.abs(seen(i + 1, on)[q] - 2 * seen(i, on)[q] + seen(i - 1, on)[q]); return s; };
    for (const q of [0, 1, 2]) expect(jerk(true, q)).toBeLessThan(jerk(false, q) * 0.12);
    expect(st.zoom).toBeGreaterThan(1.015); expect(st.zoom).toBeLessThan(1.2);
    for (let i = 0; i < n; i++) for (const [a, b] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) {
      const X = (a * W) / st.zoom, Y = (b * H) / st.zoom, c = Math.cos(st.rot[i]), s = Math.sin(st.rot[i]);
      expect(Math.abs((c * X - s * Y) / W + st.x[i])).toBeLessThanOrEqual(0.502); expect(Math.abs((s * X + c * Y) / H + st.y[i])).toBeLessThanOrEqual(0.502);
    }
    expect(between(st.t, 1.05)[0]).toBe(31); expect(between(st.t, 99)).toEqual([n - 2, 1]);
  });
  test('flickering light is evened out', () => {
    const m = new Meter(false), l: number[] = [];
    for (let i = 0; i < 60; i++) { l.push(0.8 + 0.2 * Math.sin(i * 2.1)); m.add(shot(64, 36, 0, 0, 0, 0, l[i]), i / 30); }
    const k = m.done(0, 2), g = evenLight(k), after = l.map((v, i) => v * g[i]).slice(5, 55), spread = (v: number[]) => Math.max(...v) - Math.min(...v);
    expect(spread(after)).toBeLessThan(spread(l) * 0.2);
  });
  test('cuts are found, fast pans are not', () => {
    const m = new Meter(false);
    for (let i = 0; i < 90; i++) m.add(i < 30 ? shot(96, 54, i * 0.5, 0) : i < 60 ? shot(96, 54, i * 3, i, 0, 5) : shot(96, 54, 0, i * 0.3, 0, 9, 0.7), i / 30);
    const k = m.done(0, 3);
    expect(findCuts(k.t, k.diff).map((t) => Math.round(t * 30))).toEqual([30, 60]);
  });
  test('a thing in a box is followed while the camera moves the other way', () => {
    const W = 240, H = 135, pos = (i: number) => [70 + i * 1.7, 60 + Math.sin(i / 9) * 18, 1 + i * 0.006];
    const pic = (i: number) => { const [x, y, z] = pos(i); return shot(W, H, i * 0.8, 0, 0, 0, 1, (u, v) => (Math.abs(u - x) < 15 * z && Math.abs(v - y) < 15 * z ? land((u - x) / z * 1.6 + 90, (v - y) / z * 1.6 + 90, 40) : undefined)); };
    const f = new Follower(pic(0), { x: 70, y: 60, w: 30, h: 30 });
    let far = 0, last = { w: 0, sure: 0 };
    for (let i = 1; i <= 60; i++) { const r = f.next(pic(i)), [x, y] = pos(i); far = Math.max(far, Math.hypot(r.x - x, r.y - y)); last = r; }
    expect(far).toBeLessThan(2.5); expect(last.w / 30).toBeGreaterThan(1.2); expect(last.w / 30).toBeLessThan(1.55); expect(last.sure).toBeGreaterThan(0.6);
  });
});

describe('distances', () => {
  test('a circle is measured inside and out', () => {
    const n = 80, a = new Uint8ClampedArray(n * n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) a[y * n + x] = 255 * Math.max(0, Math.min(1, 20.5 - Math.hypot(x - 39.5, y - 39.5)));
    const d = distanceField(a, n, n), at = (x: number, y: number) => d[y * n + x] * n;
    expect(Math.abs(at(39, 39) + 19.3)).toBeLessThan(0.6); expect(Math.abs(at(39, 5) - 14.5)).toBeLessThan(0.6); expect(Math.abs(at(39, 19))).toBeLessThan(1.01); expect(Math.abs(at(69, 39) - 9.5)).toBeLessThan(0.6);
  });
});

describe('sound', () => {
  const SR = 16000;
  /** words with pauses: [start, end] in seconds */
  const talk = (len: number, words: [number, number][], hiss = 0.002, shift = 0, gain = 1) => { const y = new Int16Array(Math.round(len * SR)); for (let i = 0; i < y.length; i++) { const t = i / SR + shift, w = words.find(([a, b]) => t >= a && t < b); let v = (hash(i, 3) - 0.5) * hiss * 2; if (w) v += gain * 0.3 * Math.sin(2 * Math.PI * (140 + 40 * Math.sin(t * 9)) * t) * (0.5 + 0.5 * Math.sin(2 * Math.PI * 4 * (t - w[0]) - Math.PI / 2)) ; y[i] = v * 32767; } return y; };
  const words: [number, number][] = [[0.5, 1.6], [2.8, 3.9], [4.05, 5.2], [7.3, 8.4]];
  test('pauses are taken out, short gaps between words stay', () => {
    const r = spoken(levels(talk(9, words), SR, 0, 9), 0.02, { level: 0.2, min: 0.5, pad: 0.1 });
    expect(r.length).toBe(3);
    for (const [i, [a, b]] of [[0.5, 1.6], [2.8, 5.2], [7.3, 8.4]].entries()) { expect(Math.abs(r[i][0] - a)).toBeLessThan(0.2); expect(Math.abs(r[i][1] - b)).toBeLessThan(0.2); }
    expect(spoken(levels(talk(3, [], 0.0001), SR, 0, 3), 0.02, { level: 0.2, min: 0.5, pad: 0.1 })).toEqual([]);
  });
  test('the same moment is found in two recordings', () => {
    const many: [number, number][] = Array.from({ length: 24 }, (_, i) => { const a = i * 1.3 + hash(i, 21) * 0.7; return [a, a + 0.25 + hash(i, 22) * 0.3]; });
    const good = talk(30, many), phone = talk(10, many, 0.03, 12.34, 0.3);
    const at = findOffset({ ch: phone, sr: SR, from: 0, to: 10 }, { ch: good, sr: SR, from: 0, to: 30 });
    expect(at).not.toBeNull(); expect(Math.abs(at! - 12.34)).toBeLessThan(0.002);
    const late = findOffset({ ch: talk(12, many, 0.01, -3), sr: SR, from: 0, to: 12 }, { ch: good, sr: SR, from: 0, to: 30 });
    expect(Math.abs(late! + 3)).toBeLessThan(0.002);
    const other: [number, number][] = many.map(([a], i) => [a * 1.17 + hash(i, 33) * 1.1, a * 1.17 + hash(i, 33) * 1.1 + 0.3]);
    expect(findOffset({ ch: talk(10, other, 0.02, 5), sr: SR, from: 0, to: 10 }, { ch: good, sr: SR, from: 0, to: 30 })).toBeNull();
  });
});
