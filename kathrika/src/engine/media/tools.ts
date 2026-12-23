/** Jobs that make a new file out of an old one: a still from a video, footage played backwards, a voice recording. */
import { BufferTarget, CanvasSink, CanvasSource, EncodedPacketSink, Mp4OutputFormat, Output, WebMOutputFormat } from 'mediabunny';
import { clamp, type Id } from '../model';
import { ensurePcm, SR } from '../audio/pcm';
import { assetOf, assets, blobOf, importFile, openInput, seekTo, videoElement, videoIn, type Asset } from './assets';
import { bitrateFor } from '../export/export';
import { letGo, sinkFor, twice } from '../export/filmFile';
import { soundIn, writeSound } from '../export/sound';
import { asked, inMp4, track, waysFor } from '../export/ways';
import { remake } from './remake';
import { breathe, Cancelled, steadily, within } from '../stop';

const even = (v: number) => Math.max(2, Math.round(v / 2) * 2);
const jpeg = (c: HTMLCanvasElement) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('image'))), 'image/jpeg', 0.95));

/** One frame of a video as a picture in the library, upright and uncropped. */
export async function grabStill(id: Id, t: number): Promise<Asset> {
  const a = assetOf(id)!, k = Math.min(1, 2160 / Math.min(a.w, a.h)), w = Math.round(a.w * k), h = Math.round(a.h * k);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d')!;
  let done = false;
  try {
    const v = await videoIn(openInput(await blobOf(id)));
    if (v && (await v.canDecode())) { const f = await within(10000, new CanvasSink(v, { width: w, height: h, fit: 'fill' }).getCanvas(Math.max(await v.getFirstTimestamp(), t))); if (f) { x.drawImage(f.canvas, 0, 0); done = true; } }
  } catch { /* use the element */ }
  if (!done) { const el = await videoElement(id); await seekTo(el, t, true); x.drawImage(el, 0, 0, w, h); el.removeAttribute('src'); el.load(); }
  return importFile(await jpeg(c), `${a.name} ${t.toFixed(1)}s.jpg`);
}

/** Plays `from`..`to` of a video backwards, sound included, as a new library file. */
export async function reverseClip(id: Id, from: number, to: number, on: (done: number) => void, stop: AbortSignal): Promise<Asset> {
  const old = [...assets.peek().values()].find((x) => x.rev?.of === id && x.rev.from <= from + 0.01 && x.rev.to >= to - 0.01);
  if (old) return old;
  const between: Blob[] = [];
  try { return await twice(() => backwards(id, from, to, on, stop, between)); } finally { for (const b of between) void letGo(b); }
}
/** `between` gets the files that are only needed on the way. */
async function backwards(id: Id, from: number, to: number, on: (done: number) => void, stop: AbortSignal, between: Blob[]): Promise<Asset> {
  const check = () => { if (stop.aborted) throw new Cancelled(); };
  const a = assetOf(id)!, k = Math.min(1, 1080 / Math.min(a.w, a.h)), w = even(a.w * k), h = even(a.h * k), fps = clamp(a.fps ?? 30, 12, 60);
  const bitrate = bitrateFor(w, h, fps, 'high'), [way] = await waysFor(w, h, fps, bitrate);
  let file = await blobOf(id), at0 = from, share = 0;
  let v = await videoIn(openInput(file));
  if (!v || !way || !(await v.canDecode())) throw new Error('cannot-reverse');
  const mp4 = inMp4(way);
  // reading backwards means starting again at a key frame each time, so give files with few of them more first
  const keys = new EncodedPacketSink(v), k0 = await keys.getKeyPacket(from + 1e-3), k1 = k0 && (await keys.getNextKeyPacket(k0));
  if ((k1 ? k1.timestamp : to) - (k0?.timestamp ?? 0) > 2.6) {
    file = await remake(file, { w, h, fps, bitrate, every: 0.4, from, to }, (d) => on(d * 0.45), stop); at0 = 0; share = 0.45;
    between.push(file);
    v = (await videoIn(openInput(file)))!;
  }
  const len = to - from, pack = clamp(110e6 / (w * h * 4) / fps, 0.12, 0.8), first = await v.getFirstTimestamp();
  const pics = new CanvasSink(v, { width: w, height: h, fit: 'fill' });
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d', { alpha: false })!;
  const p = a.audio ? await ensurePcm(id).catch(() => null) : null;
  const song = p && (await writeSound(mp4, Math.round(len * SR), (s, m) => [0, 1].map((c) => { const d = new Float32Array(m), src = p.ch[Math.min(c, p.ch.length - 1)]; for (let i = 0; i < m; i++) d[i] = (src[Math.round((to - (s + i) / SR) * p.sr)] ?? 0) / 32768; return d; }), () => {}, check));
  const sink = await sinkFor((len * bitrate) / 8), buffer = sink ? null : new BufferTarget(), type = mp4 ? 'video/mp4' : 'video/webm';
  const out = new Output({ format: mp4 ? new Mp4OutputFormat({ fastStart: sink ? false : 'in-memory' }) : new WebMOutputFormat(), target: (sink?.target ?? buffer)! });
  const video = new CanvasSource(canvas, { ...asked(way, bitrate, fps), keyFrameInterval: 0.5 });
  out.addVideoTrack(video, track(way, fps));
  const feed = soundIn(out, song);
  await out.start();
  try {
    await feed(Infinity);
    let end = 0;
    for (let b = len; b > 1e-3; b -= pack) {
      const lo = Math.max(0, b - pack), got: { c: HTMLCanvasElement | OffscreenCanvas; t: number; d: number }[] = [];
      for await (const f of steadily(20000, pics.canvases(Math.max(first, at0 + lo), Math.max(first, at0 + b)), 'the video decoder')) { check(); const t = f.timestamp - at0; if (t < b - 1e-4) got.push({ c: f.canvas, t: Math.max(lo, t), d: f.duration }); }
      for (let i = got.length - 1; i >= 0; i--) {
        const next = i + 1 < got.length ? got[i + 1].t : b, ts = len - next, d = next - got[i].t;
        if (d < 1e-4) continue;
        g.drawImage(got[i].c, 0, 0);
        await within(40000, video.add(Math.max(end, ts), d), 'the video encoder');
        end = ts + d;
        check();
      }
      on(share + (1 - share) * clamp((len - lo) / len, 0, 1));
      await breathe();
    }
    await within(60000, out.finalize(), 'the video encoder');
  } catch (e) { void within(3000, out.cancel()).catch(() => {}).then(() => sink?.drop()); throw e; }
  return importFile(sink ? await sink.blob(type) : new Blob([buffer!.buffer!], { type }), `${a.name} ⟲.${mp4 ? 'mp4' : 'webm'}`, { rev: { of: id, from, to } });
}

/** Microphone. `level` goes 0..1 for a meter. */
export async function startRecording(level: (v: number) => void): Promise<{ stop(): Promise<Blob>; cancel(): void }> {
  const nav = navigator as Navigator & { audioSession?: { type: string } };
  if (nav.audioSession) nav.audioSession.type = 'play-and-record';
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  const type = ['audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].find((t) => MediaRecorder.isTypeSupported(t));
  const rec = new MediaRecorder(stream, { mimeType: type, audioBitsPerSecond: 160000 });
  const parts: Blob[] = [];
  rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
  const ctx = new AudioContext(), an = ctx.createAnalyser(), buf = new Float32Array(1024);
  ctx.createMediaStreamSource(stream).connect(an);
  const tick = window.setInterval(() => { an.getFloatTimeDomainData(buf); let m = 0; for (const v of buf) m = Math.max(m, Math.abs(v)); level(Math.min(1, m * 1.6)); }, 60);
  rec.start(500);
  const end = () => { clearInterval(tick); void ctx.close(); stream.getTracks().forEach((t) => t.stop()); if (nav.audioSession) nav.audioSession.type = 'playback'; };
  return {
    stop: () => new Promise((ok) => { rec.onstop = () => { end(); ok(new Blob(parts, { type: (type ?? rec.mimeType ?? 'audio/webm').split(';')[0] })); }; rec.stop(); }),
    cancel: () => { rec.onstop = null; try { rec.stop(); } catch { /* already stopped */ } end(); },
  };
}
