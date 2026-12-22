import { describe, expect, it } from 'vitest';
import { Gif, picAt } from '@/engine/media/loops';
import { GifWriter } from '@/engine/export/gif';

/** A GIF written by hand: 4 x 4, four colours, every picture given as rows of digits. */
function gif(pics: { x: number; y: number; w: number; px: string; delay: number; after?: number; clear?: number; rows?: boolean }[]): Uint8Array {
  const b = [...'GIF89a'].map((c) => c.charCodeAt(0));
  b.push(4, 0, 4, 0, 0x81, 0, 0, 0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255);
  for (const p of pics) {
    b.push(0x21, 0xf9, 4, ((p.after ?? 0) << 2) | (p.clear !== undefined ? 1 : 0), p.delay, 0, p.clear ?? 0, 0);
    b.push(0x2c, p.x, 0, p.y, 0, p.w, 0, p.px.length / p.w, 0, p.rows ? 0x40 : 0, 2);
    // every colour as a code of its own with a fresh table before each, so all codes are three bits long
    const codes = [...p.px].flatMap((c) => [4, +c]);
    codes.push(5);
    let v = 0, n = 0;
    const out: number[] = [];
    for (const c of codes) { v |= c << n; n += 3; while (n >= 8) { out.push(v & 255); v >>= 8; n -= 8; } }
    if (n) out.push(v);
    b.push(out.length, ...out, 0);
  }
  return Uint8Array.from([...b, 0x3b]);
}
const NAMES: Record<number, string> = { 0: '.', 0xff000000: '0', 0xff0000ff: '1', 0xff00ff00: '2', 0xffff0000: '3' };
const seen = (g: Gif, n: number, who = '') => [...g.pixels(n, who)].map((v) => NAMES[v] ?? '?').join('').replace(/(....)/g, '$1 ').trim();

describe('GIF', () => {
  it('builds pictures on each other, with see-through places and the three ways of clearing up', () => {
    const g = new Gif(gif([
      { x: 0, y: 0, w: 4, px: '1111111111111111', delay: 10 },
      { x: 1, y: 1, w: 2, px: '2032', delay: 20, clear: 0, after: 2 },
      { x: 0, y: 0, w: 2, px: '33', delay: 0, after: 3 },
      { x: 3, y: 3, w: 1, px: '2', delay: 5 },
    ]));
    expect([g.w, g.h]).toEqual([4, 4]);
    expect(g.ends.map((e) => +e.toFixed(2))).toEqual([0.1, 0.3, 0.4, 0.45]);
    expect(seen(g, 0)).toBe('1111 1111 1111 1111');
    expect(seen(g, 1)).toBe('1111 1211 1321 1111');
    expect(seen(g, 2)).toBe('3311 1..1 1..1 1111');
    expect(seen(g, 3)).toBe('1111 1..1 1..1 1112');
    expect(seen(g, 1)).toBe('1111 1211 1321 1111'); // back to an earlier one
    expect(seen(g, 3, 'other')).toBe(seen(g, 3));
  });
  it('puts rows that come out of order in their place', () => {
    expect(seen(new Gif(gif([{ x: 0, y: 0, w: 4, px: '0000' + '1111' + '2222' + '3333', delay: 4, rows: true }])), 0)).toBe('0000 2222 1111 3333');
  });
  it('finds the picture for a moment, round after round', () => {
    const l = { dur: 0.6, ends: [0.1, 0.3, 0.6] };
    expect([0, 0.05, 0.1, 0.29, 0.3, 0.59, 0.6, 0.75, 1.35, -0.05].map((t) => picAt(l, t))).toEqual([0, 0, 1, 1, 2, 2, 0, 1, 1, 2]);
  });
  it('reads what the app itself saves, also with long codes', async () => {
    const W = 61, H = 47, w = new GifWriter(W, H), pic = (n: number) => { const d = new Uint8Array(W * H * 4); for (let i = 0; i < W * H; i++) { d[i * 4] = (i * 7 + n * 40) & 255; d[i * 4 + 1] = (i >> 3) & 255; d[i * 4 + 2] = n * 90; d[i * 4 + 3] = 255; } return d; };
    for (let n = 0; n < 3; n++) w.add(pic(n), 8);
    const g = new Gif(new Uint8Array(await w.finish().arrayBuffer()));
    expect(g.ends.length).toBe(3);
    for (let n = 0; n < 3; n++) { const a = new Uint8Array(g.pixels(n).buffer), b = pic(n); let off = 0; for (let i = 0; i < a.length; i++) off = Math.max(off, Math.abs(a[i] - b[i])); expect(off).toBeLessThan(40); }
  });
  it('says so when it is none, and stops at damage', () => {
    expect(() => new Gif(new TextEncoder().encode('this is not a picture'))).toThrow();
    const ok = gif([{ x: 0, y: 0, w: 4, px: '1111111111111111', delay: 10 }, { x: 0, y: 0, w: 4, px: '2222222222222222', delay: 10 }]);
    const g = new Gif(ok.subarray(0, ok.length - 9));
    expect(g.ends.length).toBe(2); expect(seen(g, 1).length).toBe(19);
  });
});
