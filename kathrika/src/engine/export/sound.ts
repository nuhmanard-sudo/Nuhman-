/** The sound of a film: all of it is written before the first picture. */
import { AudioBufferSource, canEncodeAudio, EncodedAudioPacketSource, Mp4OutputFormat, NullTarget, Output, WebMOutputFormat, type AudioCodec, type EncodedPacket } from 'mediabunny';
import { SR } from '../audio/pcm';
import { breathe, Cancelled, within } from '../stop';

let ownAac = false;
/** From now on the app writes AAC itself. */
async function useOwnAac() { if (ownAac) return; const { registerAacEncoder } = await import('@mediabunny/aac-encoder'); registerAacEncoder(); ownAac = true; }

const WHO = 'the sound encoder', yes = (asked: Promise<boolean>) => within(8000, asked, WHO).catch(() => false);
async function codecFor(mp4: boolean): Promise<AudioCodec | null> {
  if (!mp4) return (await yes(canEncodeAudio('opus'))) ? 'opus' : null;
  if (await yes(canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: SR, bitrate: 192000 }))) return 'aac';
  await useOwnAac(); // most browsers cannot write AAC themselves, and phones expect it inside MP4
  return (await yes(canEncodeAudio('aac'))) ? 'aac' : null;
}

/** A finished sound track. */
export interface Song { codec: AudioCodec; list: [EncodedPacket, EncodedAudioChunkMetadata | undefined][] }
/** Where the samples come from: `k` of them from `at` on, left and right. */
type Pull = (at: number, k: number) => Float32Array[];

async function write(codec: AudioCodec, total: number, pull: Pull, on: (share: number) => void, check: () => void): Promise<Song> {
  const WIN = SR * 4, list: Song['list'] = [];
  const out = new Output({ format: codec === 'aac' ? new Mp4OutputFormat({ fastStart: false }) : new WebMOutputFormat(), target: new NullTarget() });
  const src = new AudioBufferSource({ codec, bitrate: 192000, onEncodedPacket: (x, m) => { list.push([x, m]); } });
  out.addAudioTrack(src);
  try {
    await out.start();
    for (let at = 0; at < total; at += WIN) {
      check();
      const k = Math.min(WIN, total - at), b = new AudioBuffer({ length: k, numberOfChannels: 2, sampleRate: SR });
      pull(at, k).forEach((c, i) => b.copyToChannel(c as Float32Array<ArrayBuffer>, i));
      await within(20000, src.add(b), WHO);
      on((at + k) / total);
      await breathe();
    }
    await within(60000, out.finalize(), WHO);
    return { codec, list };
  } catch (e) { void out.cancel().catch(() => {}); throw e; }
}

/**
 * Writes `total` samples in the codec that goes with the film, or gives null where nothing can write any. `had`: what was written for another kind of film, taken again when it fits.
 * A phone's sound encoder may give up at once or halfway, and may not even say so. Then the app writes the sound itself, and nothing that was drawn is lost.
 */
export async function writeSound(mp4: boolean, total: number, pull: Pull, on: (share: number) => void, check: () => void, had: Song | null = null): Promise<Song | null> {
  const codec = await codecFor(mp4);
  if (!codec || had?.codec === codec) return codec && had;
  try { return await write(codec, total, pull, on, check); } catch (e) {
    if (e instanceof Cancelled || !mp4 || ownAac) throw e;
    console.warn('the app writes the sound itself', String(e));
    await useOwnAac();
    return write(codec, total, pull, on, check);
  }
}

/** Adds the track to a film that has not begun yet. What it gives hands over all that is heard before second `upto`, so that sound and pictures lie side by side in the file. */
export function soundIn(out: Output, s: Song | null): (upto: number) => Promise<void> {
  if (!s) return async () => {};
  const src = new EncodedAudioPacketSource(s.codec);
  let n = 0;
  out.addAudioTrack(src, { maximumPacketCount: s.list.length + 4 });
  return async (upto) => { for (; n < s.list.length && s.list[n][0].timestamp < upto; n++) await src.add(...s.list[n]); };
}
