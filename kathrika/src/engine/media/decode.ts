/** Exact frames for export, decoded in order. Falls back to seeking a <video> when the browser cannot decode the file directly. */
import { VideoSampleSink, type VideoSample } from 'mediabunny';
import { covers, srcTime, type Id, type MediaItem, type Project } from '../model';
import type { FrameIn, FrameProvider } from '../gl/compositor';
import { assetOf, blobOf, ensureBitmap, ensureLut, openInput, seekTo, videoElement } from './assets';
import { stillFrame } from './live';

interface Reader { next(srcT: number): Promise<void>; frame(): FrameIn | null; close(): void }

async function sampleReader(m: MediaItem, times: number[]): Promise<Reader | null> {
  const track = await openInput(await blobOf(m.asset)).getPrimaryVideoTrack();
  if (!track || !(await track.canDecode())) return null;
  const first = await track.getFirstTimestamp();
  const it = new VideoSampleSink(track).samplesAtTimestamps(times.map((t) => Math.max(first, t)));
  let cur: VideoSample | null = null, pic: ReturnType<VideoSample['toCanvasImageSource']> | null = null, n = 0;
  const drop = () => { if (pic instanceof VideoFrame) pic.close(); pic = null; cur?.close(); cur = null; };
  return {
    async next() {
      const r = await it.next();
      if (r.done || !r.value) return; // past the last frame: hold it
      drop();
      cur = r.value; pic = cur.toCanvasImageSource(); n++;
    },
    frame() {
      if (!cur || !pic) return null;
      return { key: 'x:' + m.id, w: cur.squarePixelWidth, h: cur.squarePixelHeight, src: pic as TexImageSource, ver: n, rot: ((cur.rotation / 90) % 4) as 0 | 1 | 2 | 3 };
    },
    close() { drop(); void it.return(); },
  };
}

async function elementReader(m: MediaItem): Promise<Reader> {
  const el = await videoElement(m.asset);
  let n = 0;
  return {
    async next(t) { await seekTo(el, Math.min(t, Math.max(0, el.duration - 0.02))); n++; },
    frame: () => ({ key: 'x:' + m.id, w: el.videoWidth, h: el.videoHeight, src: el, ver: n }),
    close() { el.removeAttribute('src'); el.load(); },
  };
}

export class ExportFrames {
  private readers = new Map<Id, Reader>();
  private failed = new Set<Id>();
  /** Files that could not be read at all, by name. */
  readonly missing = new Set<string>();
  constructor(private p: Project, private fps: number, private from: number, private to: number) {}

  readonly provider: FrameProvider = (m, srcT) => {
    const s = stillFrame(this.p, m, srcT, () => {});
    return s !== undefined ? s : this.readers.get(m.id)?.frame() ?? null;
  };

  /** Loads everything that is not a video. */
  async stills() {
    const p = this.p, need = new Set<Id>();
    const luts = new Set<Id>();
    for (const m of [...p.main, ...p.layers]) {
      if (m.kind === 'media' && assetOf(m.asset)?.kind === 'image') need.add(m.asset);
      if ('lut' in m && m.lut) luts.add(m.lut.asset);
    }
    if (p.bg.t === 'image') need.add(p.bg.asset);
    await Promise.all([...[...need].map((id) => ensureBitmap(id).catch(() => this.missing.add(assetOf(id)?.name ?? id))), ...[...luts].map((id) => ensureLut(id).catch(() => {}))]);
  }

  /** Decodes what is visible at time t. */
  async prepare(t: number) {
    const vids = [...this.p.main, ...this.p.layers].filter((m): m is MediaItem => m.kind === 'media' && assetOf(m.asset)?.kind === 'video');
    for (const [id, r] of this.readers) { const m = vids.find((x) => x.id === id); if (!m || t >= m.start + m.dur) { r.close(); this.readers.delete(id); } }
    await Promise.all(vids.filter((m) => covers(m, t) && !this.failed.has(m.id)).map(async (m) => {
      let r = this.readers.get(m.id);
      const at = srcTime(m, t - m.start);
      try {
        if (!r) {
          const times: number[] = [];
          for (let k = Math.round((t - this.from) * this.fps); ; k++) { const x = this.from + k / this.fps; if (x >= this.to || !covers(m, x)) break; times.push(srcTime(m, x - m.start)); }
          r = (await sampleReader(m, times.length ? times : [at]).catch(() => null)) ?? (await elementReader(m));
          this.readers.set(m.id, r);
        }
        await r.next(at);
      } catch {
        // one broken frame must not end the whole export: try the slower reader once
        r?.close();
        try { r = await elementReader(m); this.readers.set(m.id, r); await r.next(at); }
        catch { this.failed.add(m.id); this.missing.add(assetOf(m.asset)?.name ?? m.asset); }
      }
    }));
  }
  close() { for (const r of this.readers.values()) r.close(); this.readers.clear(); }
}
