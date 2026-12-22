/** Makes a new video file out of an old one: smaller, or with more pictures to jump to. Upright, without sound. */
import { Mp4OutputFormat, Output, VideoSampleSink, VideoSampleSource, WebMOutputFormat } from 'mediabunny';
import { blobTarget } from '../export/blobTarget';
import { asked, inMp4, waysFor } from '../export/ways';
import { breathe, Cancelled } from '../stop';
import { openInput } from './assets';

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

export async function remake(file: Blob, x: Wish, on: (share: number) => void, stop: AbortSignal): Promise<Blob> {
  const v = await openInput(file).getPrimaryVideoTrack(), [way] = await waysFor(x.w, x.h, x.fps, x.bitrate);
  if (!v || !way || !(await v.canDecode())) throw new Error('cannot-remake');
  const from = Math.max(await v.getFirstTimestamp(), x.from ?? -Infinity), to = Math.min(await v.computeDuration(), x.to ?? Infinity);
  const file_ = blobTarget(), out = new Output({ format: inMp4(way) ? new Mp4OutputFormat({ fastStart: false }) : new WebMOutputFormat(), target: file_.target });
  const film = new VideoSampleSource({ ...asked(way, x.bitrate, x.fps), keyFrameInterval: x.every, transform: { width: x.w, height: x.h, fit: 'fill' } });
  out.addVideoTrack(film);
  await out.start();
  let paused = performance.now();
  try {
    for await (const s of new VideoSampleSink(v).samples(from, to)) {
      try {
        await x.rest?.();
        if (stop.aborted) throw new Cancelled();
        const t = s.timestamp;
        s.setTimestamp(Math.max(0, x.asIs ? t : t - from));
        await film.add(s);
        if (performance.now() - paused > 60) { on(Math.min(1, (t - from) / Math.max(1e-3, to - from))); await breathe(); paused = performance.now(); }
      } finally { s.close(); }
    }
    await out.finalize();
  } catch (e) { await out.cancel().catch(() => {}); throw e; }
  return file_.blob(inMp4(way) ? 'video/mp4' : 'video/webm');
}
