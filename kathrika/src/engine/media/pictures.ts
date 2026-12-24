/**
 * The pictures of a film, one after the other. A phone's decoder chip may refuse a file, or be wanted by the preview or another app as well, and says so only when a picture is due.
 * Then the decoder of the web view goes on from there, where it has one of its own: slower than a chip, and many times faster than what is left after it, a player that is sent from
 * picture to picture and stands still behind other apps.
 */
import { CanvasSink, VideoSampleSink, type CanvasSinkOptions, type InputVideoTrack } from 'mediabunny';
import { within } from '../stop';

/** Who decodes: nobody in particular, which is the chip wherever there is one, or the web view itself. */
export const OWN = { hardwareAcceleration: 'prefer-software' } as const;
export type By = typeof OWN | undefined;
/** Whether the web view has a decoder of its own for this. Older ones on phones have none for H.264. */
export const ownCan = async (config: VideoDecoderConfig | null): Promise<boolean> => !!config && within(8000, VideoDecoder.isConfigSupported({ ...config, ...OWN })).then((r) => !!r.supported, () => false);

interface Sink<T> { range(from: number, to: number): AsyncGenerator<T, void, unknown>; at(times: number[]): AsyncGenerator<T | null, void, unknown> }

export class Pictures<T extends { timestamp: number }> {
  private by: By;
  private sink: Sink<T>;
  constructor(private v: InputVideoTrack, private open: (by: By) => Sink<T>) { this.sink = open(undefined); }

  /** Those of a stretch, in seconds. */
  range(from: number, to: number): AsyncGenerator<T, void> {
    return this.turns((s, n, last) => (n ? after(s.range(last, to), last) : s.range(from, to)));
  }
  /** One for each of these moments, or null before the first one. */
  at(times: number[], ms?: number): AsyncGenerator<T | null, void> { return this.turns((s, n) => s.at(times.slice(n)), ms); }
  /** The one at a moment. Nobody waits long for a single one. */
  async one(t: number): Promise<T | null> { const it = this.at([t], 8000); try { return (await it.next()).value ?? null; } finally { void it.return(); } }

  /** `ask` begins behind the `n` that have come, the last of them from the time `last`. */
  private async *turns<U extends T | null>(ask: (s: Sink<T>, n: number, last: number) => AsyncGenerator<U, void, unknown>, ms = 20000): AsyncGenerator<U, void> {
    for (let n = 0, last = -Infinity; ;) {
      const it = ask(this.sink, n, last), n0 = n;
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
/** A reader that begins at a moment gives the picture on show then first, and that one has been seen. */
async function* after<T extends { timestamp: number }>(it: AsyncGenerator<T, void, unknown>, t: number): AsyncGenerator<T, void, unknown> {
  for await (const x of it) if (x.timestamp > t) yield x; else (x as { close?(): void }).close?.();
}

export const samplesIn = (v: InputVideoTrack) => new Pictures(v, (by) => { const s = new VideoSampleSink(v, by); return { range: (a, b) => s.samples(a, b), at: (l) => s.samplesAtTimestamps(l) }; });
export const canvasesIn = (v: InputVideoTrack, o: CanvasSinkOptions) => new Pictures(v, (by) => { const s = new CanvasSink(v, { ...o, decoderOptions: by }); return { range: (a, b) => s.canvases(a, b), at: (l) => s.canvasesAtTimestamps(l) }; });
