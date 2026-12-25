/** Moving pictures. GIFs are taken apart here, so they work in every browser; animated WebP, PNG and AVIF where the browser can do it. */
import { slate } from '../stop';

export interface Loop {
  w: number; h: number;
  /** Length of one round and where each picture ends, in seconds. */
  dur: number; ends: number[];
  /** The n-th picture. Everyone who shows it at a different moment gives a name of their own. */
  pic(n: number, who: string): TexImageSource;
  /** Where all its pictures are kept: how much memory they take, and how to give it back. */
  bytes?: number;
  free?(): void;
}
/** Which picture is on at time `t`, going round for ever. */
export function picAt(l: Pick<Loop, 'dur' | 'ends'>, t: number): number {
  t = ((t % l.dur) + l.dur) % l.dur;
  let a = 0, b = l.ends.length - 1;
  while (a < b) { const m = (a + b) >> 1; if (l.ends[m] > t + 1e-6) b = m; else a = m + 1; }
  return a;
}

interface Part { x: number; y: number; w: number; h: number; at: number; rows: boolean; clear: number; after: number; pal: Uint32Array }
/** What one place on screen is showing. Pictures build on each other, so going back starts again from the first. */
interface Sheet { n: number; px: Uint32Array; back: Uint32Array | null; paper: ReturnType<typeof slate> }

export class Gif implements Loop {
  w = 0; h = 0; dur = 0; ends: number[] = [];
  private parts: Part[] = [];
  private sheets = new Map<string, Sheet>();
  constructor(private d: Uint8Array) {
    if (d.length < 14 || String.fromCharCode(d[0], d[1], d[2]) !== 'GIF') throw new Error('not a gif');
    const u16 = (o: number) => d[o] | (d[o + 1] << 8);
    this.w = u16(6); this.h = u16(8);
    const colors = (o: number, flags: number) => { const p = new Uint32Array(256).fill(0xff000000), n = 2 << (flags & 7); for (let i = 0; i < n && o + i * 3 + 2 < d.length; i++) p[i] = 0xff000000 | (d[o + i * 3 + 2] << 16) | (d[o + i * 3 + 1] << 8) | d[o + i * 3]; return p; };
    let o = 13, all = new Uint32Array(256).fill(0xff000000), clear = -1, after = 0, wait = 0;
    if (d[10] & 0x80) { all = colors(o, d[10]); o += 3 * (2 << (d[10] & 7)); }
    const skip = () => { while (o < d.length && d[o]) o += d[o] + 1; o++; };
    while (o < d.length) {
      const c = d[o++];
      if (c === 0x3b) break;
      if (c === 0x21) {
        if (d[o++] === 0xf9) { const f = d[o + 1]; after = (f >> 2) & 7; wait = u16(o + 2); clear = f & 1 ? d[o + 4] : -1; }
        skip();
      } else if (c === 0x2c) {
        const f = d[o + 8], p = { x: u16(o), y: u16(o + 2), w: u16(o + 4), h: u16(o + 6), rows: !!(f & 0x40), clear, after, pal: all };
        o += 9;
        if (f & 0x80) { p.pal = colors(o, f); o += 3 * (2 << (f & 7)); }
        this.parts.push({ ...p, at: o });
        o++; skip();
        // browsers show pictures without a sensible time for a tenth of a second
        this.dur += (wait < 2 ? 10 : wait) / 100;
        this.ends.push(this.dur);
        clear = -1; after = 0; wait = 0;
      } else if (c) break; // the rest of the file is damaged
    }
    if (!this.parts.length || !this.w || !this.h) throw new Error('empty gif');
  }

  /** Colours of the n-th picture as RGBA. */
  pixels(n: number, who = ''): Uint32Array { return this.go(n, who).px; }
  pic(n: number, who: string): HTMLCanvasElement {
    const { px, paper } = this.go(n, who), x = paper(), c = x.canvas;
    if (c.width !== this.w || c.height !== this.h) { c.width = this.w; c.height = this.h; }
    x.putImageData(new ImageData(new Uint8ClampedArray(px.buffer as ArrayBuffer), this.w, this.h), 0, 0);
    return c;
  }

  private go(n: number, who: string): Sheet {
    let s = this.sheets.get(who);
    if (s) this.sheets.delete(who);
    else {
      if (this.sheets.size > 5) this.sheets.delete(this.sheets.keys().next().value!);
      s = { n: -1, px: new Uint32Array(this.w * this.h), back: null, paper: slate() };
    }
    this.sheets.set(who, s); // the ones used last stay
    if (n < s.n) { s.n = -1; s.px.fill(0); s.back = null; }
    while (s.n < n) this.step(s);
    return s;
  }

  private step(s: Sheet) {
    const { w: W, h: H } = this, last = this.parts[s.n], p = this.parts[++s.n], x1 = Math.min(W, p.x + p.w);
    if (last?.after === 2) for (let y = last.y; y < Math.min(H, last.y + last.h); y++) s.px.fill(0, y * W + last.x, y * W + Math.min(W, last.x + last.w));
    else if (last?.after === 3 && s.back) s.px.set(s.back);
    s.back = p.after === 3 ? s.px.slice() : null;
    const idx = unpack(this.d, p.at, p.w * p.h);
    let row = 0;
    for (const [from, by] of p.rows ? [[0, 8], [4, 8], [2, 4], [1, 2]] : [[0, 1]]) {
      for (let y = from; y < p.h; y += by, row++) {
        if (p.y + y >= H) continue;
        for (let x = p.x, i = row * p.w, o = (p.y + y) * W + p.x; x < x1; x++, i++, o++) if (idx[i] !== p.clear) s.px[o] = p.pal[idx[i]];
      }
    }
  }
}

const prefix = new Uint16Array(4096), suffix = new Uint8Array(4096), stack = new Uint8Array(4097);
/** Colour numbers of one picture. */
function unpack(d: Uint8Array, o: number, n: number): Uint8Array {
  const out = new Uint8Array(n), min = d[o++], clear = 1 << min, end = clear + 1;
  if (min < 1 || min > 11) return out;
  for (let i = 0; i < clear; i++) { prefix[i] = 0; suffix[i] = i; }
  let size = min + 1, next = end + 1, old = -1, first = 0, bits = 0, have = 0, left = d[o++] ?? 0, k = 0;
  while (k < n) {
    while (have < size) {
      if (!left) { left = d[o++] ?? 0; if (!left) return out; }
      bits |= (d[o++] ?? 0) << have; have += 8; left--;
    }
    let code = bits & ((1 << size) - 1);
    bits >>>= size; have -= size;
    if (code === clear) { size = min + 1; next = end + 1; old = -1; continue; }
    if (code === end) break;
    if (old < 0) { if (code >= clear) return out; out[k++] = first = code; old = code; continue; }
    const own = code;
    let top = 0;
    if (code >= next) { if (code > next) return out; stack[top++] = first; code = old; }
    while (code >= clear) { stack[top++] = suffix[code]; code = prefix[code]; }
    stack[top++] = first = code;
    while (top && k < n) out[k++] = stack[--top];
    if (next < 4096) { prefix[next] = old; suffix[next++] = first; if (next === 1 << size && size < 12) size++; }
    old = own;
  }
  return out;
}

/* ------------------------------------------------------------------ other kinds */

interface Decoder { tracks: { ready: Promise<void>; selectedTrack: { animated: boolean; frameCount: number } | null }; completed: Promise<void>; decode(o: { frameIndex: number }): Promise<{ image: VideoFrame }>; close(): void }
type DecoderKind = { new (o: { data: ArrayBuffer; type: string }): Decoder; isTypeSupported(t: string): Promise<boolean> };
/** All pictures of one of these are kept, so large ones get smaller. */
const ROOM = 96e6;

async function others(file: Blob, type: string): Promise<Loop | null> {
  const D = (globalThis as { ImageDecoder?: DecoderKind }).ImageDecoder;
  if (!D || !(await D.isTypeSupported(type))) return null;
  const d = new D({ data: await file.arrayBuffer(), type });
  try {
    await d.tracks.ready; await d.completed;
    const t = d.tracks.selectedTrack, pics: ImageBitmap[] = [], ends: number[] = [];
    if (!t?.animated || t.frameCount < 2) return null;
    let dur = 0, w = 0, h = 0;
    for (let i = 0; i < t.frameCount; i++) {
      const { image } = await d.decode({ frameIndex: i });
      if (!w) { const k = Math.min(1, Math.sqrt(ROOM / (image.displayWidth * image.displayHeight * 4 * t.frameCount))); w = Math.round(image.displayWidth * k); h = Math.round(image.displayHeight * k); }
      pics.push(await createImageBitmap(image, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' }));
      dur += Math.max(0.02, (image.duration ?? 1e5) / 1e6); ends.push(dur);
      image.close();
    }
    return { w, h, dur, ends, pic: (n) => pics[n], bytes: w * h * 4 * pics.length, free: () => { for (const p of pics) p.close(); } };
  } finally { d.close(); }
}

/** Null for a picture that does not move. */
export async function readLoop(file: Blob): Promise<Loop | null> {
  const head = new Uint8Array(await file.slice(0, 16).arrayBuffer()), is = (o: number, s: string) => [...s].every((c, i) => head[o + i] === c.charCodeAt(0));
  try {
    if (is(0, 'GIF8')) { const g = new Gif(new Uint8Array(await file.arrayBuffer())); return g.ends.length > 1 ? g : null; }
    if (is(0, 'RIFF') && is(8, 'WEBP')) return await others(file, 'image/webp');
    if (is(1, 'PNG')) return file.size < 2e7 && (await isMoving(file)) ? await others(file, 'image/png') : null;
    if (is(4, 'ftypavis')) return await others(file, 'image/avif');
  } catch (e) { console.warn('shown as a still picture', e); }
  return null;
}
/** Animated PNGs say so before their first picture. */
const isMoving = async (f: Blob) => (await f.slice(0, 4096).text()).includes('acTL');
