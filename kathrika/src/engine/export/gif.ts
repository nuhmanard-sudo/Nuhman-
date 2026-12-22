/** Small GIF encoder: one palette per frame, ordered dithering, and unchanged pixels left out to keep files small. */

export class GifWriter {
  private out: Uint8Array<ArrayBuffer>[] = [];
  private last: Uint32Array | null = null;
  constructor(readonly w: number, readonly h: number) {
    const b = [...'GIF89a'].map((c) => c.charCodeAt(0));
    b.push(w & 255, w >> 8, h & 255, h >> 8, 0x70, 0, 0);
    b.push(0x21, 0xff, 11, ...[...'NETSCAPE2.0'].map((c) => c.charCodeAt(0)), 3, 1, 0, 0, 0);
    this.out.push(Uint8Array.from(b));
  }

  /** `px` is RGBA, top row first. `delay` in hundredths of a second. */
  add(px: Uint8Array | Uint8ClampedArray, delay: number) {
    const n = this.w * this.h, { pal, map } = palette(px, n);
    const idx = new Uint8Array(n), now = new Uint32Array(n), last = this.last, K = 255;
    for (let i = 0, y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++, i++) {
      const d = BAYER[(y & 3) * 4 + (x & 3)], o = i * 4;
      const r = c8(px[o] + d), g = c8(px[o + 1] + d), b = c8(px[o + 2] + d);
      const k = map[((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3)];
      const v = pal[k];
      now[i] = v + 1;
      idx[i] = last && last[i] === v + 1 ? K : k;
    }
    this.last = now;
    const table = new Uint8Array(768);
    pal.forEach((v, i) => { table[i * 3] = v >> 16; table[i * 3 + 1] = (v >> 8) & 255; table[i * 3 + 2] = v & 255; });
    this.out.push(Uint8Array.from([0x21, 0xf9, 4, 0x05, delay & 255, delay >> 8, K, 0, 0x2c, 0, 0, 0, 0, this.w & 255, this.w >> 8, this.h & 255, this.h >> 8, 0x87]), table, lzw(idx));
  }
  finish(): Blob { this.out.push(Uint8Array.from([0x3b])); return new Blob(this.out, { type: 'image/gif' }); }
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v - 7.5) * 0.75);
const c8 = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v | 0);

/** Median cut over a 15-bit histogram. Slot 255 stays free for "unchanged". */
function palette(px: Uint8Array | Uint8ClampedArray, n: number): { pal: number[]; map: Uint8Array } {
  const hist = new Uint32Array(32768), step = n > 200000 ? 3 : 1;
  for (let i = 0; i < n; i += step) hist[((px[i * 4] >> 3) << 10) | ((px[i * 4 + 1] >> 3) << 5) | (px[i * 4 + 2] >> 3)]++;
  const cols: number[] = [];
  for (let i = 0; i < 32768; i++) if (hist[i]) cols.push(i);
  const ch = (c: number, k: number) => (c >> (10 - k * 5)) & 31;
  type Box = { a: number; b: number; k: number; score: number };
  const make = (a: number, b: number): Box => {
    let k = 0, wide = -1, count = 0;
    for (let q = 0; q < 3; q++) { let lo = 31, hi = 0; for (let i = a; i < b; i++) { const v = ch(cols[i], q); if (v < lo) lo = v; if (v > hi) hi = v; } const s = (hi - lo) * (q === 1 ? 1.2 : 1); if (s > wide) { wide = s; k = q; } }
    for (let i = a; i < b; i++) count += hist[cols[i]];
    return { a, b, k, score: b - a > 1 ? wide * Math.sqrt(count) : -1 };
  };
  const boxes = [make(0, cols.length)];
  while (boxes.length < 255) {
    let bi = 0;
    for (let i = 1; i < boxes.length; i++) if (boxes[i].score > boxes[bi].score) bi = i;
    const bx = boxes[bi];
    if (bx.score <= 0) break;
    const part = cols.slice(bx.a, bx.b).sort((x, y) => ch(x, bx.k) - ch(y, bx.k));
    for (let i = 0; i < part.length; i++) cols[bx.a + i] = part[i];
    let half = 0, m = bx.a;
    const all = part.reduce((s, c) => s + hist[c], 0);
    while (m < bx.b - 1 && half + hist[cols[m]] <= all / 2) half += hist[cols[m++]];
    m = Math.max(bx.a + 1, m);
    boxes.splice(bi, 1, make(bx.a, m), make(m, bx.b));
  }
  const pal = boxes.map(({ a, b }) => {
    let r = 0, g = 0, bl = 0, c = 0;
    for (let i = a; i < b; i++) { const h = hist[cols[i]]; r += ch(cols[i], 0) * h; g += ch(cols[i], 1) * h; bl += ch(cols[i], 2) * h; c += h; }
    const e = (v: number) => Math.round(((v / Math.max(1, c)) * 255) / 31);
    return (e(r) << 16) | (e(g) << 8) | e(bl);
  });
  const map = new Uint8Array(32768), known = new Uint8Array(32768);
  boxes.forEach((b, i) => { for (let j = b.a; j < b.b; j++) { map[cols[j]] = i; known[cols[j]] = 1; } });
  // dithering can land just outside the counted colours, so every other cell gets its nearest entry
  const pr = pal.map((v) => [v >> 19, (v >> 11) & 31, (v >> 3) & 31]);
  for (let i = 0; i < 32768; i++) {
    if (known[i]) continue;
    const r = ch(i, 0), g = ch(i, 1), b = ch(i, 2);
    let best = 0, bd = 1e9;
    for (let k = 0; k < pr.length; k++) { const d = (pr[k][0] - r) ** 2 * 2 + (pr[k][1] - g) ** 2 * 4 + (pr[k][2] - b) ** 2; if (d < bd) { bd = d; best = k; } }
    map[i] = best;
  }
  return { pal, map };
}

function lzw(idx: Uint8Array): Uint8Array<ArrayBuffer> {
  const out: number[] = [8];
  let block: number[] = [], cur = 0, bits = 0, size = 9, next = 258;
  const flush = () => { if (block.length) { out.push(block.length); for (const b of block) out.push(b); block = []; } };
  const emit = (code: number) => { cur |= code << bits; bits += size; while (bits >= 8) { block.push(cur & 255); cur >>>= 8; bits -= 8; if (block.length === 255) flush(); } };
  const keys = new Int32Array(8192).fill(-1), vals = new Uint16Array(8192);
  emit(256);
  let pre = idx[0];
  for (let i = 1; i < idx.length; i++) {
    const c = idx[i], key = (pre << 8) | c;
    let h = (Math.imul(key, 0x9e3779b1) >>> 19) & 8191;
    while (keys[h] !== -1 && keys[h] !== key) h = (h + 1) & 8191;
    if (keys[h] === key) { pre = vals[h]; continue; }
    emit(pre);
    if (next < 4096) { keys[h] = key; vals[h] = next++; if (next > 1 << size && size < 12) size++; }
    else { emit(256); keys.fill(-1); size = 9; next = 258; }
    pre = c;
  }
  emit(pre); emit(257);
  if (bits > 0) block.push(cur & 255);
  flush();
  out.push(0);
  return Uint8Array.from(out);
}
