/** Jobs that make a new file out of an old one: a still from a video, footage played backwards, a voice recording. */
import { AudioBufferSource, BufferTarget, CanvasSink, CanvasSource, Conversion, EncodedPacketSink, Mp4OutputFormat, Output, WebMOutputFormat } from 'mediabunny';
import { clamp, type Id } from '../model';
import { ensurePcm, SR } from '../audio/pcm';
import { assetOf, assets, blobOf, importFile, openInput, seekTo, videoElement, type Asset } from './assets';
import { audioCodec, bitrateFor, videoCodec } from '../export/export';
import { breathe, Cancelled } from '../stop';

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
    const v = await openInput(await blobOf(id)).getPrimaryVideoTrack();
    if (v && (await v.canDecode())) { const f = await new CanvasSink(v, { width: w, height: h, fit: 'fill' }).getCanvas(Math.max(await v.getFirstTimestamp(), t)); if (f) { x.drawImage(f.canvas, 0, 0); done = true; } }
  } catch { /* use the element */ }
  if (!done) { const el = await videoElement(id); await seekTo(el, t); x.drawImage(el, 0, 0, w, h); el.removeAttribute('src'); el.load(); }
  return importFile(await jpeg(c), `${a.name} ${t.toFixed(1)}s.jpg`);
}

/** Plays `from`..`to` of a video backwards, sound included, as a new library file. */
export async function reverseClip(id: Id, from: number, to: number, on: (done: number) => void, stop: AbortSignal): Promise<Asset> {
  const old = [...assets.peek().values()].find((x) => x.rev?.of === id && x.rev.from <= from + 0.01 && x.rev.to >= to - 0.01);
  if (old) return old;
  const check = () => { if (stop.aborted) throw new Cancelled(); };
  const a = assetOf(id)!, k = Math.min(1, 1080 / Math.min(a.w, a.h)), w = even(a.w * k), h = even(a.h * k), fps = clamp(a.fps ?? 30, 12, 60);
  const codec = await videoCodec(w, h, fps, bitrateFor(w, h, fps, 'high'));
  let file = await blobOf(id), at0 = from, share = 0;
  let v = await openInput(file).getPrimaryVideoTrack();
  if (!v || !codec || !(await v.canDecode())) throw new Error('cannot-reverse');
  // reading backwards means starting again at a key frame each time, so give files with few of them more first
  const keys = new EncodedPacketSink(v), k0 = await keys.getKeyPacket(from + 1e-3), k1 = k0 && (await keys.getNextKeyPacket(k0));
  if ((k1 ? k1.timestamp : to) - (k0?.timestamp ?? 0) > 2.6) {
    const target = new BufferTarget(), output = new Output({ format: codec === 'avc' ? new Mp4OutputFormat({ fastStart: false }) : new WebMOutputFormat(), target });
    const c = await Conversion.init({ input: openInput(file), output, trim: { start: from, end: to }, audio: { discard: true }, video: { codec, width: w, height: h, fit: 'fill', bitrate: bitrateFor(w, h, fps, 'high'), keyFrameInterval: 0.4, forceTranscode: true, allowRotationMetadata: false } });
    c.onProgress = (p) => on(p * 0.45);
    stop.addEventListener('abort', () => void c.cancel(), { once: true });
    await c.execute();
    check();
    file = new Blob([target.buffer!]); at0 = 0; share = 0.45;
    v = (await openInput(file).getPrimaryVideoTrack())!;
  }
  const len = to - from, pack = clamp(110e6 / (w * h * 4) / fps, 0.12, 0.8), first = await v.getFirstTimestamp();
  const sink = new CanvasSink(v, { width: w, height: h, fit: 'fill' });
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d', { alpha: false })!;
  const target = new BufferTarget(), out = new Output({ format: codec === 'avc' ? new Mp4OutputFormat({ fastStart: 'in-memory' }) : new WebMOutputFormat(), target });
  const video = new CanvasSource(canvas, { codec, bitrate: bitrateFor(w, h, fps, 'high'), keyFrameInterval: 0.5 });
  out.addVideoTrack(video, { frameRate: fps });
  const ac = a.audio ? await audioCodec(codec === 'avc') : null;
  const sound = ac ? new AudioBufferSource({ codec: ac, bitrate: 192000 }) : null;
  if (sound) out.addAudioTrack(sound);
  await out.start();
  try {
    if (sound) {
      const p = await ensurePcm(id).catch(() => null), n = Math.round(len * SR);
      for (let s = 0; p && s < n; s += SR * 4) {
        check();
        const m = Math.min(SR * 4, n - s), b = new AudioBuffer({ length: m, numberOfChannels: 2, sampleRate: SR });
        for (let c = 0; c < 2; c++) { const d = b.getChannelData(c), src = p.ch[Math.min(c, p.ch.length - 1)]; for (let i = 0; i < m; i++) d[i] = (src[Math.round((to - (s + i) / SR) * p.sr)] ?? 0) / 32768; }
        await sound.add(b);
      }
    }
    let end = 0;
    for (let b = len; b > 1e-3; b -= pack) {
      const lo = Math.max(0, b - pack), got: { c: HTMLCanvasElement | OffscreenCanvas; t: number; d: number }[] = [];
      for await (const f of sink.canvases(Math.max(first, at0 + lo), Math.max(first, at0 + b))) { check(); const t = f.timestamp - at0; if (t < b - 1e-4) got.push({ c: f.canvas, t: Math.max(lo, t), d: f.duration }); }
      for (let i = got.length - 1; i >= 0; i--) {
        const next = i + 1 < got.length ? got[i + 1].t : b, ts = len - next, d = next - got[i].t;
        if (d < 1e-4) continue;
        g.drawImage(got[i].c, 0, 0);
        await video.add(Math.max(end, ts), d);
        end = ts + d;
        check();
      }
      on(share + (1 - share) * clamp((len - lo) / len, 0, 1));
      await breathe();
    }
    await out.finalize();
  } catch (e) { await out.cancel().catch(() => {}); throw e; }
  const mp4 = codec === 'avc';
  return importFile(new Blob([target.buffer!], { type: mp4 ? 'video/mp4' : 'video/webm' }), `${a.name} ⟲.${mp4 ? 'mp4' : 'webm'}`, { rev: { of: id, from, to } });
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
