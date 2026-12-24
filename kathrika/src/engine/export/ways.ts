/** Which of its encoders a phone can use for a film, and how it has to be asked: the same chip may say no to one wording and yes to the next. */
import { canEncodeVideo, type VideoCodec } from 'mediabunny';
import { within } from '../stop';

export interface Way {
  codec: VideoCodec;
  more: { fullCodecString?: string; bitrateMode?: 'constant' };
  /** Says no to this frame rate, which only means that it is too slow to do it live. It is not told then, and takes it for 30. */
  untold?: boolean;
  /**
   * The pictures lie on their side in the file, a quarter turn against the clock, with a mark by which every player turns them upright: the way a phone's
   * camera writes an upright video. For a chip that says no to upright pictures of a size and yes to the same ones on their side.
   */
  side?: boolean;
  /** Asked of the phone's encoder chip alone. Where that one fails, the next way is taken, and no program steps in without a word. */
  chip?: boolean;
  /** The phone's chip says no to this wording, so its encoder program writes the film: another encoder than the chip, slower, and with a silence of its own. */
  soft?: boolean;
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

/**
 * Every encoder that takes films of this size, best first: H.264 opens everywhere, HEVC on phones since about 2017, WebM on the web and on Android.
 *
 * A phone has a chip for encoding and a program for it, several times slower, and a browser hands a film to the program without a word where the chip says
 * no to the wording it was asked in. `chip` says what the asker can do about that:
 * - 'never': the order as it always was. For tools that take the first way and have nothing behind it when that one fails.
 * - 'chip': for the export, which looks at what an encoder wrote and goes on to the next way when it is wrong or silent. A wording that the chip takes
 *   goes before one that only the program takes (`Way.soft`), and where the chip takes a kind of film only with its pictures lying on their side, that
 *   comes first (`Way.side`). The wording that made this phone's films until now always stays in the list.
 * - 'always': a film on its side although no chip asks for it, for trying that out.
 */
export async function waysFor(w: number, h: number, fps: number, bitrate: number, hevc = false, chip: 'never' | 'chip' | 'always' = 'never'): Promise<Way[]> {
  if (typeof VideoEncoder === 'undefined') return [];
  const l = levelOf(w, h, fps, bitrate), out: Way[] = [];
  // the library asks for the High profile only (Baseline in Safari); many Android phones offer just Main or Baseline
  const names: Partial<Record<VideoCodec, (string | undefined)[]>> = { avc: [undefined, `avc1.6400${l}`, `avc1.4d00${l}`, `avc1.42e0${l}`, `avc1.4200${l}`] };
  for (const codec of hevc ? (['hevc', 'avc', 'vp9', 'vp8'] as const) : (['avc', 'hevc', 'vp9', 'vp8'] as const)) {
    const list: Way[] = [];
    for (const untold of [false, true]) for (const bitrateMode of [undefined, 'constant'] as const) for (const fullCodecString of names[codec] ?? [undefined]) list.push({ codec, more: { ...(fullCodecString && { fullCodecString }), ...(bitrateMode && { bitrateMode }) }, ...(untold && { untold }) });
    const ok = await Promise.all(list.map((x) => within(10000, canEncodeVideo(codec, { width: w, height: h, bitrate: bitsFor(x, bitrate, fps), ...(x.untold ? {} : { frameRate: fps }), ...x.more })).catch(() => false)));
    const all = list.filter((_, i) => ok[i]);
    if (chip === 'never') { out.push(...all.slice(0, 3)); continue; }
    // what the chip takes of them. Where the phone does not say, the order stays as it was
    const takes = await Promise.all(all.map((x) => onChip(x, w, h, fps, bitrate))), told = all.map((x, i) => (takes[i] === false ? { ...x, soft: true } : x));
    let fit = [...told.filter((_, i) => takes[i] === true), ...told.filter((_, i) => takes[i] !== true)].slice(0, 3);
    if (told.length && !fit.includes(told[0])) fit = [...fit.slice(0, 2), told[0]];
    // Only a film in MP4 can say that its pictures are to be turned. It is asked for where no chip takes the film as it is: also where nobody does at all,
    // as with a tall film in 2K or 4K on a phone whose chip goes that far only lying, and whose program does not go that far
    if (inMp4(list[0]) && w !== h) {
      if (chip === 'always') { if (fit.length) out.push({ ...fit[0], side: true }); }
      else if (!takes.includes(true) && (takes.includes(false) || !all.length)) {
        const lying = await Promise.all(list.map((x) => onChip(x, h, w, fps, bitrate)));
        out.push(...apart(list.filter((_, i) => lying[i])).slice(0, 2).map((x) => ({ ...x, side: true, chip: true })));
      }
    }
    out.push(...fit);
  }
  return out;
}
/** Leaves out a wording that asks for the same as one before it: without a name of its own the library asks for the High profile, as the first name does. */
const apart = (l: Way[]): Way[] => {
  const seen = new Set<string>();
  return l.filter((x) => { const k = `${x.more.fullCodecString?.slice(0, 9) ?? (x.codec === 'avc' ? 'avc1.6400' : '')} ${x.more.bitrateMode ?? ''} ${x.untold ?? ''}`; return !seen.has(k) && !!seen.add(k); });
};
const bitsFor = (x: Way, bitrate: number, fps: number) => Math.round(x.untold ? (bitrate * 30) / fps : bitrate);
/** The words to start an encoder with. */
export const asked = (x: Way, bitrate: number, fps: number) => ({ codec: x.codec, bitrate: bitsFor(x, bitrate, fps), keyFrameInterval: 1, latencyMode: 'quality' as const, ...x.more, ...(x.chip && { hardwareAcceleration: 'prefer-hardware' as const }) });
/** What the file says about its pictures. Those that lie on their side are turned a quarter with the clock by whoever shows them. */
export const track = (x: Way, fps: number) => ({ ...(x.untold ? {} : { frameRate: fps }), ...(x.side && { rotation: 90 as const }) });
/**
 * Whether the phone has a chip that encodes this kind of film at this size, or null where it does not say. Without one a program does it, several times
 * slower, and a browser takes the program without a word. Many chips say no to upright pictures that they would take lying on their side.
 */
export const onChip = (x: Way, w: number, h: number, fps: number, bitrate: number): Promise<boolean | null> =>
  within(4000, canEncodeVideo(x.codec, { width: w, height: h, bitrate: bitsFor(x, bitrate, fps), ...(x.untold ? {} : { frameRate: fps }), ...x.more, hardwareAcceleration: 'prefer-hardware' })).then((ok) => ok, () => null);
/** For the report of a problem. */
export const named = (x: Way) => `${x.more.fullCodecString ?? x.codec}${x.more.bitrateMode ? ' (constant)' : ''}${x.untold ? ' (slowly)' : ''}${x.side ? `, on its side${x.chip ? ' for the chip' : ''}` : ''}`;
export const inMp4 = (x: Way) => x.codec === 'avc' || x.codec === 'hevc';
