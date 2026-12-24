/** Which of its encoders a phone can use for a film, and how it has to be asked: the same chip may say no to one wording and yes to the next. */
import { canEncodeVideo, type VideoCodec } from 'mediabunny';
import { within } from '../stop';

export interface Way {
  codec: VideoCodec;
  more: { fullCodecString?: string; bitrateMode?: 'constant' };
  /** Says no to this frame rate, which only means that it is too slow to do it live. It is not told then, and takes it for 30. */
  untold?: boolean;
}

/** H.264 levels: macroblocks in a picture, macroblocks a second, bits a second. */
const LEVELS: readonly [id: string, blocks: number, speed: number, bits: number][] = [
  ['1f', 3600, 108000, 14e6], ['20', 5120, 216000, 20e6], ['28', 8192, 245760, 20e6], ['29', 8192, 245760, 50e6], ['2a', 8704, 522240, 50e6],
  ['32', 22080, 589824, 135e6], ['33', 36864, 983040, 240e6], ['34', 36864, 2073600, 240e6], ['3c', 139264, 4177920, 240e6],
];
export const levelOf = (w: number, h: number, fps: number, bits: number): string => {
  const n = Math.ceil(w / 16) * Math.ceil(h / 16);
  return (LEVELS.find(([, most, speed, rate]) => n <= most && n * fps <= speed && bits <= rate) ?? LEVELS[LEVELS.length - 1])[0];
};

/** Every encoder that takes films of this size, best first: H.264 opens everywhere, HEVC on phones since about 2017, WebM on the web and on Android. */
export async function waysFor(w: number, h: number, fps: number, bitrate: number, hevc = false): Promise<Way[]> {
  if (typeof VideoEncoder === 'undefined') return [];
  const l = levelOf(w, h, fps, bitrate), out: Way[] = [];
  // the library asks for the High profile only (Baseline in Safari); many Android phones offer just Main or Baseline
  const names: Partial<Record<VideoCodec, (string | undefined)[]>> = { avc: [undefined, `avc1.6400${l}`, `avc1.4d00${l}`, `avc1.42e0${l}`, `avc1.4200${l}`] };
  for (const codec of hevc ? (['hevc', 'avc', 'vp9', 'vp8'] as const) : (['avc', 'hevc', 'vp9', 'vp8'] as const)) {
    const list: Way[] = [];
    for (const untold of [false, true]) for (const bitrateMode of [undefined, 'constant'] as const) for (const fullCodecString of names[codec] ?? [undefined]) list.push({ codec, more: { ...(fullCodecString && { fullCodecString }), ...(bitrateMode && { bitrateMode }) }, ...(untold && { untold }) });
    const ok = await Promise.all(list.map((x) => within(10000, canEncodeVideo(codec, { width: w, height: h, bitrate: bitsFor(x, bitrate, fps), ...(x.untold ? {} : { frameRate: fps }), ...x.more })).catch(() => false)));
    out.push(...list.filter((_, i) => ok[i]).slice(0, 3));
  }
  return out;
}
const bitsFor = (x: Way, bitrate: number, fps: number) => Math.round(x.untold ? (bitrate * 30) / fps : bitrate);
/** The words to start an encoder with. */
export const asked = (x: Way, bitrate: number, fps: number) => ({ codec: x.codec, bitrate: bitsFor(x, bitrate, fps), keyFrameInterval: 1, latencyMode: 'quality' as const, ...x.more });
export const track = (x: Way, fps: number) => (x.untold ? {} : { frameRate: fps });
/**
 * Whether the phone has a chip that encodes this kind of film at this size, or null where it does not say. Without one a program does it, several times
 * slower, and a browser takes the program without a word. Many chips say no to upright pictures that they would take lying on their side.
 */
export const onChip = (x: Way, w: number, h: number, fps: number, bitrate: number): Promise<boolean | null> =>
  within(4000, canEncodeVideo(x.codec, { width: w, height: h, bitrate: bitsFor(x, bitrate, fps), ...(x.untold ? {} : { frameRate: fps }), ...x.more, hardwareAcceleration: 'prefer-hardware' })).then((ok) => ok, () => null);
/** For the report of a problem. */
export const named = (x: Way) => `${x.more.fullCodecString ?? x.codec}${x.more.bitrateMode ? ' (constant)' : ''}${x.untold ? ' (slowly)' : ''}`;
export const inMp4 = (x: Way) => x.codec === 'avc' || x.codec === 'hevc';
