/** Which of its encoders a phone can use for a film, and how it has to be asked: the same chip may say no to one wording and yes to the next. */
import { canEncodeVideo, type VideoCodec } from 'mediabunny';
import { breathe, NoAnswer, within } from '../stop';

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
 * A browser makes a whole encoder to answer most questions about one, and gives its memory back only when the page begins its next task: a program for H.264
 * in 4K takes a hundred megabytes, one for VP9 nearly half a gigabyte. Asked all at once they took more than two, and a phone closes an app for that.
 * So one question is asked at a time, with a task of the page between two.
 */
let line: Promise<unknown> = Promise.resolve();
const alone = <T>(ask: () => Promise<T>): Promise<T> => { const r = line.then(ask); line = r.then(breathe, breathe); return r; };
/** Null where no answer comes. `limits` is shared by the questions about one kind of film: where one gets no answer the next will hardly get any, and after the last limit nothing more is asked. */
async function says(x: Way, w: number, h: number, fps: number, bitrate: number, limits: number[], more: { hardwareAcceleration?: 'prefer-hardware' } = {}): Promise<boolean | null> {
  const [ms] = limits;
  if (!ms) return null;
  try { return await alone(() => within(ms, canEncodeVideo(x.codec, { width: w, height: h, bitrate: bitsFor(x, bitrate, fps), ...(x.untold ? {} : { frameRate: fps }), ...x.more, ...more }))); } catch (e) { if (e instanceof NoAnswer) limits.shift(); return null; }
}
/** WebM is written by a program that takes every size, and what it needs for the answer grows with the picture. So it is asked with a small one of the same shape. */
const small = (w: number, h: number) => { const k = Math.min(1, 640 / Math.max(w, h)); return [2 * Math.ceil((w * k) / 2), 2 * Math.ceil((h * k) / 2)] as const; };

const once = <A, B>(ask: (a: A) => Promise<B>) => { const had = new Map<A, Promise<B>>(); return (a: A) => { let r = had.get(a); if (!r) had.set(a, (r = ask(a))); return r; }; };

type Chip = 'never' | 'chip' | 'always';
/** The ways to write one kind of film, best first, three upright ones at most. */
export async function waysOf(codec: VideoCodec, w: number, h: number, fps: number, bitrate: number, chip: Chip = 'never'): Promise<Way[]> {
  if (typeof VideoEncoder === 'undefined') return [];
  // the library asks for the High profile only (Baseline in Safari); many Android phones offer just Main or Baseline
  const l = levelOf(w, h, fps, bitrate), names = codec === 'avc' ? [undefined, `avc1.6400${l}`, `avc1.4d00${l}`, `avc1.42e0${l}`, `avc1.4200${l}`] : [undefined], list: Way[] = [];
  for (const untold of [false, true]) for (const bitrateMode of [undefined, 'constant'] as const) for (const fullCodecString of names) list.push({ codec, more: { ...(fullCodecString && { fullCodecString }), ...(bitrateMode && { bitrateMode }) }, ...(untold && { untold }) });
  const limits = [10000, 1000, 1000], waits = [4000, 1000, 1000], [pw, ph] = inMp4(list[0]) ? [w, h] : small(w, h);
  const takes = once((x: Way) => says(x, pw, ph, fps, bitrate, limits)), can = once((x: Way) => onChip(x, w, h, fps, bitrate, waits));
  /** Goes on with the list until there are so many. */
  const pick = async (most: number, right: (x: Way) => Promise<boolean | null>, had: Way[] = []) => { for (const x of list) { if (had.length === most) break; if (await right(x)) had.push(x); } return had; };
  if (chip === 'never') return pick(3, takes);
  // Where the phone does not say what its chip takes, the order stays as it was
  const fit = await pick(3, async (x) => !(await can(x)) && takes(x), await pick(3, async (x) => (await can(x)) && takes(x))), [usual] = await pick(1, takes), out: Way[] = [];
  if (usual && !fit.includes(usual)) fit[2] = usual;
  for (const x of fit) out.push((await can(x)) === false ? { ...x, soft: true } : x);
  // Only a film in MP4 can say that its pictures are to be turned. It is asked for where no chip takes the film as it is: also where nobody does at all,
  // as with a tall film in 2K or 4K on a phone whose chip goes that far only lying, and whose program does not go that far
  if (!inMp4(list[0]) || w === h) return out;
  if (chip === 'always') return out.length ? [{ ...out[0], side: true }, ...out] : out;
  if (fit.length && ((await can(fit[0])) || !out.some((x) => x.soft))) return out;
  const lying = new Map<string, Way>();
  for (const x of list) { const k = same(x); if (lying.size < 2 && !lying.has(k) && (await onChip(x, h, w, fps, bitrate, waits))) lying.set(k, { ...x, side: true, chip: true }); }
  return [...lying.values(), ...out];
}
/**
 * Every encoder that takes films of this size, best first, one kind of film after the other: H.264 opens everywhere, HEVC on phones since about 2017, WebM
 * on the web and on Android. The next kind is asked for when somebody wants it, which on most phones nobody ever does.
 *
 * A phone has a chip for encoding and a program for it, several times slower, and a browser hands a film to the program without a word where the chip says
 * no to the wording it was asked in. `chip` says what the asker can do about that:
 * - 'never': the order as it always was. For tools that take the first way and have nothing behind it when that one fails.
 * - 'chip': for the export, which looks at what an encoder wrote and goes on to the next way when it is wrong or silent. A wording that the chip takes
 *   goes before one that only the program takes (`Way.soft`), and where the chip takes a kind of film only with its pictures lying on their side, that
 *   comes first (`Way.side`). The wording that made this phone's films until now always stays in the list.
 * - 'always': a film on its side although no chip asks for it, for trying that out.
 */
export async function* waysFor(w: number, h: number, fps: number, bitrate: number, hevc = false, chip: Chip = 'never'): AsyncGenerator<Way[], void> {
  for (const codec of hevc ? (['hevc', 'avc', 'vp9', 'vp8'] as const) : (['avc', 'hevc', 'vp9', 'vp8'] as const)) { const l = await waysOf(codec, w, h, fps, bitrate, chip); if (l.length) yield l; }
}
/** The best of them all, or null where there is none. */
export async function bestWay(...about: Parameters<typeof waysFor>): Promise<Way | null> { for await (const [x] of waysFor(...about)) return x; return null; }
/** Two wordings may ask for the same: without a name of its own the library asks for the High profile, as the first name does. */
const same = (x: Way) => `${x.more.fullCodecString?.slice(0, 9) ?? (x.codec === 'avc' ? 'avc1.6400' : '')} ${x.more.bitrateMode ?? ''} ${x.untold ?? ''}`;
const bitsFor = (x: Way, bitrate: number, fps: number) => Math.round(x.untold ? (bitrate * 30) / fps : bitrate);
/** The words to start an encoder with. */
export const asked = (x: Way, bitrate: number, fps: number) => ({ codec: x.codec, bitrate: bitsFor(x, bitrate, fps), keyFrameInterval: 1, latencyMode: 'quality' as const, ...x.more, ...(x.chip && { hardwareAcceleration: 'prefer-hardware' as const }) });
/** What the file says about its pictures. Those that lie on their side are turned a quarter with the clock by whoever shows them. */
export const track = (x: Way, fps: number) => ({ ...(x.untold ? {} : { frameRate: fps }), ...(x.side && { rotation: 90 as const }) });
/**
 * Whether the phone has a chip that encodes this kind of film at this size, or null where it does not say. Without one a program does it, several times
 * slower, and a browser takes the program without a word. Many chips say no to upright pictures that they would take lying on their side.
 */
export const onChip = (x: Way, w: number, h: number, fps: number, bitrate: number, limits = [4000]) => says(x, w, h, fps, bitrate, limits, { hardwareAcceleration: 'prefer-hardware' });
/** For the report of a problem. */
export const named = (x: Way) => `${x.more.fullCodecString ?? x.codec}${x.more.bitrateMode ? ' (constant)' : ''}${x.untold ? ' (slowly)' : ''}${x.side ? `, on its side${x.chip ? ' for the chip' : ''}` : ''}`;
export const inMp4 = (x: Way) => x.codec === 'avc' || x.codec === 'hevc';
