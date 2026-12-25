/**
 * The pictures of a film, one after the other. A phone's decoder chip may refuse a file, or be wanted by the preview or another app as well, and says so only when a picture is due.
 * Then the decoder of the web view goes on from there, where it has one of its own: slower than a chip, and many times faster than what is left after it, a player that is sent from
 * picture to picture and stands still behind other apps.
 */
import { CanvasSink, VideoSample, VideoSampleSink, type InputVideoTrack, type WrappedCanvas } from 'mediabunny';
import { within } from '../stop';
import { hdrOf, ordinary } from './hdr';

/** Who decodes: nobody in particular, which is the chip wherever there is one, or the web view itself. */
export const OWN = { hardwareAcceleration: 'prefer-software' } as const;
export type By = typeof OWN | undefined;
/** Whether the web view has a decoder of its own for this. Older ones on phones have none for H.264. */
export const ownCan = async (config: VideoDecoderConfig | null): Promise<boolean> => !!config && within(8000, VideoDecoder.isConfigSupported({ ...config, ...OWN })).then((r) => !!r.supported, () => false);

type Pics<T> = Pick<AsyncGenerator<T, void, unknown>, 'next' | 'return'>;
interface Sink<T> { range(from: number, to: number): Pics<T>; at(times: number[]): Pics<T | null> }

export class Pictures<T extends { timestamp: number }> {
  private by: By;
  private sink: Promise<Sink<T>>;
  constructor(private v: InputVideoTrack, private open: (by: By) => Promise<Sink<T>>) { this.sink = open(undefined); }

  /** Those of a stretch, in seconds. */
  range(from: number, to: number): AsyncGenerator<T, void> {
    return this.turns((s, n, last) => {
      if (!n) return s.range(from, to);
      // a reader that begins at a moment gives the picture on show then first, and that one has been seen
      return each(s.range(last, to), async (x) => { if (x.timestamp > last) return x; (x as { close?(): void }).close?.(); });
    });
  }
  /** One for each of these moments, or null before the first one. */
  at(times: number[], ms?: number): AsyncGenerator<T | null, void> { return this.turns((s, n) => s.at(times.slice(n)), ms); }
  /** The one at a moment. Nobody waits long for a single one. */
  async one(t: number): Promise<T | null> { const it = this.at([t], 8000); try { return (await it.next()).value ?? null; } finally { void it.return(); } }

  /** `ask` begins behind the `n` that have come, the last of them from the time `last`. */
  private async *turns<U extends T | null>(ask: (s: Sink<T>, n: number, last: number) => Pics<U>, ms = 20000): AsyncGenerator<U, void> {
    for (let n = 0, last = -Infinity; ;) {
      const it = ask(await this.sink, n, last), n0 = n;
      try {
        for (;;) {
          const r = await within(ms, it.next(), 'the video decoder');
          if (r.done) return;
          n++;
          if (r.value) last = r.value.timestamp;
          yield r.value;
        }
      } catch (e) {
        if (this.by) throw e;
        // one that did its work until now was only taken away, and may be had again
        if (n - n0 < 30) { if (!(await ownCan(await this.v.getDecoderConfig()))) throw e; this.by = OWN; }
        this.sink = this.open(this.by);
      } finally { void it.return().catch(() => {}); }
    }
  }
}
/** Makes something else of each, or leaves it out. It is no generator: those let go of what they read from only after the next picture has come, and a decoder that hangs would never be free again. */
const each = <A, B>(it: Pics<A>, f: (x: A) => Promise<B | undefined>): Pics<B> => ({
  async next(): Promise<IteratorResult<B, void>> {
    for (;;) {
      const r = await it.next(), y = r.done ? undefined : await f(r.value);
      if (r.done) return { value: undefined, done: true };
      if (y !== undefined) return { value: y, done: false };
    }
  },
  return: async () => { await it.return(); return { value: undefined, done: true }; },
});

/** What has more light than a screen shows comes as an ordinary picture, upright and as large as it is wanted. Everything else comes as it is in the file. */
export const samplesIn = (v: InputVideoTrack, w?: number, h?: number) => new Pictures<VideoSample>(v, async (by) => {
  const s = new VideoSampleSink(v, by), hdr = await hdrOf(v);
  if (!hdr) return { range: (a, b) => s.samples(a, b), at: (l) => s.samplesAtTimestamps(l) };
  const plain = async (x: VideoSample) => {
    try { return await ordinary(x, hdr, w ?? x.displayWidth, h ?? x.displayHeight, (c) => new VideoSample(c, { timestamp: x.timestamp, duration: x.duration })); } finally { x.close(); }
  };
  return { range: (a, b) => each(s.samples(a, b), plain), at: (l) => each(s.samplesAtTimestamps(l), async (x) => x && plain(x)) };
});

/** Upright and of one size, whatever their shape was. With `pool` there are so many canvases, which are used over and over. */
export const canvasesIn = (v: InputVideoTrack, width: number, height: number, pool = 0) => new Pictures<WrappedCanvas>(v, async (by) => {
  const hdr = await hdrOf(v);
  if (!hdr) { const s = new CanvasSink(v, { width, height, fit: 'fill', poolSize: pool, decoderOptions: by }); return { range: (a, b) => s.canvases(a, b), at: (l) => s.canvasesAtTimestamps(l) }; }
  const s = new VideoSampleSink(v, by), ring: HTMLCanvasElement[] = [];
  let n = 0;
  const canvas = () => { const c = document.createElement('canvas'); c.width = width; c.height = height; return c; };
  const plain = async (x: VideoSample): Promise<WrappedCanvas> => {
    const c = pool ? (ring[n++ % pool] ??= canvas()) : canvas();
    try { await ordinary(x, hdr, width, height, (from) => c.getContext('2d')!.drawImage(from, 0, 0)); return { canvas: c, timestamp: x.timestamp, duration: x.duration }; } finally { x.close(); }
  };
  return { range: (a, b) => each(s.samples(a, b), plain), at: (l) => each(s.samplesAtTimestamps(l), async (x) => x && plain(x)) };
});
