/**
 * Pictures on their way through the phone's encoder. Encoders can give up halfway: another app takes the chip, the phone runs hot, or an iPhone app was away for a moment. Every
 * finished second is kept here, so a new encoder goes on from there and the film does not have to start again.
 */
import { EncodedVideoPacketSource, NullTarget, Output, VideoSampleSource, type EncodedPacket, type OutputFormat, type VideoSample } from 'mediabunny';
import { within } from '../stop';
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

  constructor(private way: Way, private bitrate: number, private fps: number, private format: () => OutputFormat) { this.film = new EncodedVideoPacketSource(way.codec); }

  private async open() {
    const { held } = this, out = new Output({ format: this.format(), target: new NullTarget() });
    const src = new VideoSampleSource({ ...asked(this.way, this.bitrate, this.fps), onEncodedPacket: (p, m) => { held.push([p, m]); } });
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
    const d = l[0][1]?.decoderConfig?.description;
    if (d) {
      const h = ArrayBuffer.isView(d) ? new Uint8Array(d.buffer, d.byteOffset, d.byteLength) : new Uint8Array(d);
      if (this.head && (h.length !== this.head.length || h.some((v, i) => v !== this.head![i]))) throw new Unlike('another kind of film');
      this.head = h.slice();
    }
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
    this.enc = null; this.held = [];
    if (enc) await within(3000, enc.out.cancel()).catch(() => {}); // a dead one may not even answer to this
  }
}
