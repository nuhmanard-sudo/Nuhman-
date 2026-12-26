/** Makes a new video file out of an old one: smaller, or with more pictures to jump to. Upright, without sound. */
import { Mp4OutputFormat, Output, VideoSampleSource, WebMOutputFormat } from 'mediabunny';
import { blobTarget } from '../export/blobTarget';
import { letGo, sinkFor, twice } from '../export/filmFile';
import { asked, bestWay, inMp4 } from '../export/ways';
import { breathe, Cancelled, lit, within } from '../stop';
import { openInput, videoIn } from './assets';
import { samplesIn } from './pictures';

export interface Wish {
  w: number; h: number; fps: number; bitrate: number;
  /** Seconds between pictures that can be jumped to. */
  every: number;
  /** Only this part of the file, in seconds. */
  from?: number; to?: number;
  /** Every picture keeps its time, also when the first one comes late. */
  asIs?: boolean;
  /** Asked before every picture, for work that has to stand back. */
  rest?(): Promise<void>;
}

/** A long one lies in a file of its own: `letGo` has to be called when it is stored elsewhere or not needed any more. */
export const remake = (file: Blob, x: Wish, on: (share: number) => void, stop: AbortSignal): Promise<Blob> => twice(() => lit(() => make(file, x, on, stop), letGo));
async function make(file: Blob, x: Wish, on: (share: number) => void, stop: AbortSignal): Promise<Blob> {
  on(0); // it may be begun once more
  const v = await videoIn(openInput(file)), way = await bestWay(x.w, x.h, x.fps, x.bitrate);
  if (!v || !way || !(await v.canDecode())) throw new Error('cannot-remake');
  const from = Math.max(await v.getFirstTimestamp(), x.from ?? -Infinity), to = Math.min(await v.computeDuration(), x.to ?? Infinity);
  const sink = (await sinkFor(((to - from) * x.bitrate) / 8)) ?? blobTarget(), out = new Output({ format: inMp4(way) ? new Mp4OutputFormat({ fastStart: false }) : new WebMOutputFormat(), target: sink.target });
  const film = new VideoSampleSource({ ...asked(way, x.bitrate, x.fps), keyFrameInterval: x.every, transform: { width: x.w, height: x.h, fit: 'fill' } });
  out.addVideoTrack(film);
  await out.start();
  let paused = performance.now();
  try {
    for await (const s of samplesIn(v, x.w, x.h).range(from, to)) {
      try {
        await x.rest?.();
        if (stop.aborted) throw new Cancelled();
        const t = s.timestamp;
        s.setTimestamp(Math.max(0, x.asIs ? t : t - from));
        await within(40000, film.add(s), 'the video encoder');
        if (performance.now() - paused > 60) { on(Math.min(1, (t - from) / Math.max(1e-3, to - from))); await breathe(); paused = performance.now(); }
      } finally { s.close(); }
    }
    await within(60000, out.finalize(), 'the video encoder');
  } catch (e) { void within(3000, out.cancel()).catch(() => {}).then(sink.drop); throw e; }
  return sink.blob(inMp4(way) ? 'video/mp4' : 'video/webm');
}
