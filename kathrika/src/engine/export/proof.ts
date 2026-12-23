/**
 * Some phones say yes to a film and then write black, standing or wrongly coloured pictures, without any error. So now and then a finished second is read back and compared with what
 * was drawn.
 */
import type { EncodedPacket } from 'mediabunny';
import { within } from '../stop';

/** The encoder wrote other pictures than the ones it was given. */
export class Wrong extends Error {}

/** A picture as small as a stamp: red, green, blue and one more for every point. */
export type Stamp = ArrayLike<number>;
let pen: CanvasRenderingContext2D | null = null;
export function stampOf(pic: CanvasImageSource, w: number, h: number): Stamp {
  const k = 32 / Math.max(w, h), a = Math.max(4, Math.round(w * k)), b = Math.max(4, Math.round(h * k));
  pen ??= document.createElement('canvas').getContext('2d')!;
  pen.canvas.width = a; pen.canvas.height = b; // this also wipes it
  pen.imageSmoothingQuality = 'high'; // every point counts, or fine patterns and noise would look different after they were written
  pen.drawImage(pic, 0, 0, a, b);
  return pen.getImageData(0, 0, a, b).data;
}

interface Look { mean: number; light: Float32Array; colour: Float32Array }
function look(s: Stamp): Look {
  const n = s.length / 4, light = new Float32Array(n), colour = new Float32Array(2 * n);
  let mean = 0;
  for (let i = 0; i < n; i++) {
    const r = s[4 * i], b = s[4 * i + 2], y = 0.299 * r + 0.587 * s[4 * i + 1] + 0.114 * b;
    light[i] = y; colour[2 * i] = r - y; colour[2 * i + 1] = b - y; mean += y / n;
  }
  for (let i = 0; i < n; i++) light[i] -= mean;
  return { mean, light, colour };
}
const strength = (a: Float32Array) => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length);
/** 1 for the same shapes, whatever their brightness and contrast, and 0 when they have nothing in common. */
const alike = (a: Float32Array, b: Float32Array) => { const k = strength(a) * strength(b) * a.length; return k ? a.reduce((s, v, i) => s + v * b[i], 0) / k : 0; };
/** How much of what changed between two drawn pictures has also changed between the two that were read: 1 is all of it. Null when hardly anything did. */
function followed(a: Stamp, z: Stamp, a2: Stamp, z2: Stamp): number | null {
  let all = 0, same = 0;
  for (let i = 0; i < a.length; i++) { const m = z[i] - a[i]; all += m * m; same += m * (z2[i] - a2[i]); }
  return Math.sqrt(all / a.length) < 4 ? null : same / all;
}

/** Below this a picture is too plain to be compared. */
const PLAIN = 6, PALE = 12;
/** What is wrong with the pictures that were read back: nothing (''), or null when the drawn ones are too plain to tell. Both lists hold the first and the last picture of the same second. */
export function wrong(drawn: readonly Stamp[], read: readonly (Stamp | undefined)[]): string | null {
  let told = false;
  const d = drawn.map(look), r = read.map((s) => s && look(s));
  for (let i = 0; i < d.length; i++) {
    const a = d[i], b = r[i];
    if (!b) continue;
    if (a.mean < 2 && strength(a.light) < 1) continue; // black, or it could not be copied
    if (Math.abs(a.mean - b.mean) > 70) return strength(b.light) < 2 ? 'empty pictures' : 'other pictures';
    if (strength(a.light) >= PLAIN) { if (alike(a.light, b.light) < 0.5) return strength(b.light) < 2 ? 'empty pictures' : 'other pictures'; told = true; }
    if (strength(a.colour) >= PALE) { if (alike(a.colour, b.colour) < 0.3) return 'other colours'; told = true; }
  }
  const [a, z] = [read[0], read[read.length - 1]];
  if (a && z && (followed(drawn[0], drawn[drawn.length - 1], a, z) ?? 1) < 0.4) return 'standing pictures';
  return told ? '' : null;
}

/** Reads a finished second, and gives small copies of the pictures with the numbers `at`. Fails where a phone cannot do that while it writes. */
export async function readBack(l: readonly EncodedPacket[], config: VideoDecoderConfig, at: readonly number[], fps: number, w: number, h: number): Promise<(Stamp | undefined)[]> {
  const out = at.map((): Stamp | undefined => undefined);
  let fail: (e: unknown) => void;
  const failed = new Promise<never>((_, no) => { fail = no; });
  const d = new VideoDecoder({ error: (e) => fail(e), output: (f) => { try { const k = at.indexOf(Math.round((f.timestamp / 1e6) * fps)); if (k >= 0) out[k] = stampOf(f, w, h); } finally { f.close(); } } });
  try {
    d.configure(config);
    const last = l.findLastIndex((p) => p.timestamp * fps < Math.max(...at) + 0.5);
    for (const p of l.slice(0, last + 1)) d.decode(p.toEncodedVideoChunk());
    await within(10000, Promise.race([d.flush(), failed]), 'the video decoder');
    return out;
  } finally { failed.catch(() => {}); if (d.state !== 'closed') d.close(); }
}
