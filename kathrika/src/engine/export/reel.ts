/**
 * Pictures on their way through the phone's encoder. Encoders can give up halfway: another app takes the chip, the phone runs hot, or an iPhone app was away for a moment. Every
 * finished second is kept here, so a new encoder goes on from there and the film does not have to start again.
 */
import { EncodedVideoPacketSource, NullTarget, Output, VideoSampleSource, type EncodedPacket, type OutputFormat, type VideoSample } from 'mediabunny';
import { righted } from '../media/avc';
import { timesAway, within } from '../stop';
import { readBack, stampOf, wrong, Wrong, type Stamp } from './proof';
import { asked, track, type Way } from './ways';

/** The new encoder writes another kind of film than the one before, so the two cannot be joined. */
export class Unlike extends Error {}

export class Reel {
  readonly film: EncodedVideoPacketSource;
  /** The first picture that has to be drawn again when the encoder gives up now. */
  next = 0;
  /** The last second, which is complete when the next one begins. */
  private held: [EncodedPacket, EncodedVideoChunkMetadata | undefined][] = [];
  private enc: { out: Output; src: VideoSampleSource } | null = null;
  private head: Uint8Array | null = null;
  /** The second that is read back next, and small copies of its first and last picture as they were drawn. */
  private due = 0;
  private stamps = new Map<number, Stamp>();
  private config: VideoDecoderConfig | null = null;
  private seen = { drawn: 0, proofs: 0, away: timesAway(), w: 0, h: 0 };

  /** `prove`: looks now and then whether the encoder wrote what was drawn. */
  constructor(private way: Way, private bitrate: number, private fps: number, private format: () => OutputFormat, prove: boolean) { this.film = new EncodedVideoPacketSource(way.codec); if (!prove || typeof VideoDecoder === 'undefined') this.due = Infinity; }

  /** Tells what picture `i` looks like. `last`: the film ends with it. */
  note(i: number, pic: HTMLCanvasElement, last: boolean) {
    const { fps, seen } = this, sec = Math.floor(i / fps), k = i % fps;
    // behind another app an encoder may lose what it was given
    if (seen.away !== timesAway()) { seen.away = timesAway(); if (this.due !== Infinity) this.due = Math.min(this.due, k ? sec + 1 : sec); }
    seen.drawn = i;
    if (sec !== this.due || (k && k !== fps - 1 && !last)) return;
    seen.w = pic.width; seen.h = pic.height;
    this.stamps.set(i, stampOf(pic, pic.width, pic.height));
  }

  private async prove(l: readonly EncodedPacket[], first: number, upto: number) {
    const at = [...this.stamps.keys()].filter((i) => i >= first && i < upto), { seen, fps } = this;
    if (!at.length) return;
    const drawn = at.map((i) => this.stamps.get(i)!);
    for (const i of at) this.stamps.delete(i);
    const read = this.config && (await readBack(l, this.config, at, fps, seen.w, seen.h).catch((e) => void console.warn('what was written cannot be read back now', this.config?.codec, String(e))));
    if (!read) { this.due = Infinity; return; }
    const says = wrong(drawn, read);
    if (says) throw new Wrong(says);
    this.due = Math.floor(seen.drawn / fps) + (says === null ? 1 : seen.proofs++ ? 60 : 20);
  }

  private async open() {
    const { held } = this, out = new Output({ format: this.format(), target: new NullTarget() });
    const src = new VideoSampleSource({ ...asked(this.way, this.bitrate, this.fps), onEncodedPacket: (p, m) => { held.push([p, m?.decoderConfig ? { ...m, decoderConfig: righted(m.decoderConfig) } : m]); } });
    out.addVideoTrack(src, track(this.way, this.fps));
    await out.start();
    return { out, src };
  }

  async add(pic: VideoSample) {
    this.enc ??= await this.open();
    await this.enc.src.add(pic);
    const k = this.held.findLastIndex(([p]) => p.type === 'key');
    if (k > 0) await this.hand(k, Math.round(this.held[k][0].timestamp * this.fps));
  }

  /** Passes the first `k` packets on, which hold the pictures before number `upto`. */
  private async hand(k: number, upto: number) {
    const l = this.held.slice(0, k), first = Math.round(l[0][0].timestamp * this.fps), even = l.every(([p], i) => !i || p.timestamp > l[i - 1][0].timestamp);
    if (first > this.next || (even && k < upto - first)) throw new Error('pictures got lost in the encoder');
    this.config = l[0][1]?.decoderConfig ?? this.config;
    const d = l[0][1]?.decoderConfig?.description;
    if (d) {
      const h = ArrayBuffer.isView(d) ? new Uint8Array(d.buffer, d.byteOffset, d.byteLength) : new Uint8Array(d);
      if (this.head && (h.length !== this.head.length || h.some((v, i) => v !== this.head![i]))) throw new Unlike('another kind of film');
      this.head = h.slice();
    }
    await this.prove(l.map(([p]) => p), first, upto);
    this.held.splice(0, k);
    this.next = upto;
    for (const [p, m] of l) await this.film.add(p, m);
  }

  /** After the last picture, which has the number `n - 1`. */
  async finish(n: number) {
    await this.enc?.out.finalize();
    if (this.held.length) await this.hand(this.held.length, n);
    if (this.next < n) throw new Error('pictures got lost in the encoder');
    this.enc = null;
  }

  /** Lets the encoder go. The next picture has to be number `next`. */
  async drop() {
    const { enc } = this;
    this.enc = null; this.held = []; this.stamps.clear();
    if (this.due !== Infinity) this.due = Math.floor(this.next / this.fps);
    if (enc) await within(3000, enc.out.cancel()).catch(() => {}); // a dead one may not even answer to this
  }
}
