/** Jobs that make a new file out of an old one: a still from a video, footage played backwards, a voice recording. */
import { BufferTarget, CanvasSource, EncodedPacketSink, Mp4OutputFormat, Output, WebMOutputFormat } from 'mediabunny';
import { clamp, type Id } from '../model';
import { ensurePcm, SR } from '../audio/pcm';
import { microphone } from '../audio/session';
import { absent, assetOf, assets, blobOf, hdrIn, importFile, openInput, seekTo, videoElement, videoIn, type Asset } from './assets';
import { ordinary } from './hdr';
import { bitrateFor } from '../export/export';
import { letGo, sinkFor, twice } from '../export/filmFile';
import { soundIn, writeSound } from '../export/sound';
import { asked, bestWay, inMp4 } from '../export/ways';
import { canvasesIn } from './pictures';
import { remake } from './remake';
import { breathe, Cancelled, lit, within } from '../stop';

const even = (v: number) => Math.max(2, Math.round(v / 2) * 2);
const jpeg = (c: HTMLCanvasElement) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('image'))), 'image/jpeg', 0.95));

/** One frame of a video as a picture in the library, upright and uncropped. */
export async function grabStill(id: Id, t: number): Promise<Asset> {
  return importFile(await lit(() => still(id, t)), `${assetOf(id)!.name} ${t.toFixed(1)}s.jpg`);
}
async function still(id: Id, t: number): Promise<Blob> {
  const a = assetOf(id)!, k = Math.min(1, 2160 / Math.min(a.w, a.h)), w = Math.round(a.w * k), h = Math.round(a.h * k);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d')!;
  let done = false;
  try {
    const v = await videoIn(openInput(await blobOf(id)));
    if (v && (await v.canDecode())) { const f = await canvasesIn(v, w, h).one(Math.max(await v.getFirstTimestamp(), t)); if (f) { x.drawImage(f.canvas, 0, 0); done = true; } }
  } catch { /* use the element */ }
  if (!done) {
    const [el, hdr] = await Promise.all([videoElement(id), hdrIn(id)]);
    await seekTo(el, t, true);
    if (hdr) await ordinary(el, hdr, w, h, (from) => x.drawImage(from, 0, 0)); else x.drawImage(el, 0, 0, w, h);
    el.removeAttribute('src'); el.load();
  }
  return jpeg(c);
}

/** Plays `from`..`to` of a video backwards, sound included, as a new library file. */
export async function reverseClip(id: Id, from: number, to: number, on: (done: number) => void, stop: AbortSignal): Promise<Asset> {
  const like = [...assets.peek().values()].filter((x) => x.rev?.of === id && x.rev.from <= from + 0.01 && x.rev.to >= to - 0.01), gone = like.length ? await absent(like.map((x) => x.id)).catch(() => []) : [];
  const old = like.find((x) => !gone.includes(x.id)); // one whose file was lost is no use
  if (old) return old;
  const between: Blob[] = [];
  try {
    const film = await twice(() => lit(() => backwards(id, from, to, on, stop, between), letGo));
    return await importFile(film, `${assetOf(id)!.name} ⟲.${film.type.endsWith('mp4') ? 'mp4' : 'webm'}`, { rev: { of: id, from, to } });
  } finally { for (const b of between) void letGo(b); }
}
/** `between` gets the files that are only needed on the way. */
async function backwards(id: Id, from: number, to: number, on: (done: number) => void, stop: AbortSignal, between: Blob[]): Promise<Blob> {
  const check = () => { if (stop.aborted) throw new Cancelled(); };
  const a = assetOf(id)!, k = Math.min(1, 1080 / Math.min(a.w, a.h)), w = even(a.w * k), h = even(a.h * k), fps = clamp(a.fps ?? 30, 12, 60);
  const bitrate = bitrateFor(w, h, fps, 'high'), way = await bestWay(w, h, fps, bitrate);
  let file = await blobOf(id), at0 = from, share = 0;
  let v = await videoIn(openInput(file));
  if (!v || !way || !(await v.canDecode())) throw new Error('cannot-reverse');
  const mp4 = inMp4(way);
  // as many pictures as fit into memory are held at a time, and turned round: of a clip with 240 a second that is a very short piece
  const room = clamp(Math.floor(110e6 / (w * h * 4)), 6, 60), pack = clamp(room / (a.fps ?? 30), 0.05, 0.8);
  // reading backwards means starting again at a key frame each time, so give files with few of them more first
  const keys = new EncodedPacketSink(v), k0 = await keys.getKeyPacket(from + 1e-3), k1 = k0 && (await keys.getNextKeyPacket(k0));
  if ((k1 ? k1.timestamp : to) - (k0?.timestamp ?? 0) > 2.6) {
    at0 = Math.min(0, from - (await v.getFirstTimestamp())); share = 0.45; // the new file begins with its first picture, which may come later than the sound
    file = await remake(file, { w, h, fps, bitrate, every: 0.4, from, to }, (d) => on(d * 0.45), stop);
    between.push(file);
    v = (await videoIn(openInput(file)))!;
  }
  const len = to - from, first = await v.getFirstTimestamp();
  const pics = canvasesIn(v, w, h, room + 1); // they are used over and over
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d', { alpha: false })!;
  const p = a.audio ? await ensurePcm(id).catch(() => null) : null;
  const song = p && (await writeSound(mp4, Math.round(len * SR), (s, m) => [0, 1].map((c) => { const d = new Float32Array(m), src = p.ch[Math.min(c, p.ch.length - 1)]; for (let i = 0; i < m; i++) d[i] = (src[Math.round((to - (s + i) / SR) * p.sr)] ?? 0) / 32768; return d; }), () => {}, check));
  const sink = await sinkFor((len * bitrate) / 8), buffer = sink ? null : new BufferTarget(), type = mp4 ? 'video/mp4' : 'video/webm';
  const out = new Output({ format: mp4 ? new Mp4OutputFormat({ fastStart: sink ? false : 'in-memory' }) : new WebMOutputFormat(), target: (sink?.target ?? buffer)! });
  const video = new CanvasSource(canvas, { ...asked(way, bitrate, fps), keyFrameInterval: 0.5 });
  out.addVideoTrack(video); // without a number of pictures a second, which the library would move every picture to
  const feed = soundIn(out, song);
  await out.start();
  try {
    await feed(Infinity);
    let end = 0;
    for (let b = len, lo; b > 1e-3; b = lo) {
      const got: { c: HTMLCanvasElement | OffscreenCanvas; t: number }[] = [];
      lo = Math.max(0, b - pack);
      for await (const f of pics.range(Math.max(first, at0 + lo), Math.max(first, at0 + b))) {
        check();
        const t = f.timestamp - at0;
        if (t >= b - 1e-4) continue;
        got.push({ c: f.canvas, t: Math.max(lo, t) });
        if (got.length > room) { got.shift(); lo = got[0].t; } // livelier here than on the whole: what does not fit comes with the next piece
      }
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
  return sink ? sink.blob(type) : new Blob([buffer!.buffer!], { type });
}

export interface Recording {
  /** When it was asked to begin, on the clock of `performance.now()`. */
  began: number;
  /** When the sound of it begins on that clock, once it has ended: `dur` is how many seconds it has. */
  first(dur: number): number;
  /** The sound, once it has ended: by `stop`, or by itself when the microphone was pulled out or the phone took it away. */
  readonly done: Promise<Blob>;
  stop(): Promise<Blob>;
  cancel(): void;
}
/** Microphone. `level` goes 0..1 for a meter. */
export async function startRecording(level: (v: number) => void): Promise<Recording> {
  const free = microphone();
  let stream: MediaStream | null = null, ctx: AudioContext | null = null, tick = 0;
  const off = () => { clearInterval(tick); void ctx?.close().catch(() => {}); ctx = null; stream?.getTracks().forEach((t) => t.stop()); free(); };
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    const live = stream, kinds = ['audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].filter((t) => MediaRecorder.isTypeSupported(t));
    let end = () => {}, takes: { r: MediaRecorder; parts: Blob[]; over?: boolean }[] = [], word = 0, got = 0, last = 0;
    // made at once, not at the tap: a recorder that ended by itself says so only once
    const done = new Promise<Blob>((ok) => { end = () => { last ||= performance.now(); off(); const t = takes.find((x) => x.parts.length) ?? takes[0]; ok(new Blob(t.parts, { type: (t.r.mimeType || 'audio/webm').split(';')[0] })); }; });
    const stop = (r: MediaRecorder) => { try { if (r.state !== 'inactive') r.stop(); } catch { /* it has ended */ } };
    const halt = () => { last ||= performance.now(); for (const t of takes) stop(t.r); window.setTimeout(end, 4000); };
    const begin = (mimeType?: string) => {
      const r = new MediaRecorder(live, { mimeType, audioBitsPerSecond: 160000 }), t: (typeof takes)[0] = { r, parts: [] };
      r.ondataavailable = (e) => { if (!e.data.size) return; got ||= performance.now(); t.parts.push(e.data); if (t === takes[0] && takes[1]) { const [, spare] = takes; takes = [t]; stop(spare.r); } };
      r.onstop = () => { t.over = true; if (takes.every((x) => x.over)) end(); }; // `state` would not do: it changes for all of them at once, and the last piece of one comes after the word of the other
      r.onstart = () => { word ||= performance.now(); };
      r.onerror = () => stop(r);
      r.start(500);
      takes.push(t);
    };
    // a browser says yes to kinds of sound that the phone cannot write, and then nothing comes. Until the first recorder has given something, one of another kind runs along
    let why: unknown; const began = performance.now();
    for (const k of kinds.length ? [kinds[0], ...kinds.filter((x) => x.slice(0, 10) !== kinds[0].slice(0, 10)).slice(0, 1)] : [undefined]) try { begin(k); } catch (e) { why = e; }
    if (!takes.length) throw why;
    // A recorder says that it has begun with its first packet of sound, 60 ms later, and later still where the page is busy, as when a film starts. On iPhones it says so before any sound has come:
    // there only what it has written tells. Whether the microphone was awake at once is seen by the length: 80 ms may be missing at the end
    const r: Recording = { began, first: (dur) => Math.max(began, Math.min((/Apple/.test(navigator.vendor) ? got : word) || Infinity, last - dur * 1000 - 80)), done, stop: () => { halt(); return done; }, cancel: () => { end = () => {}; halt(); off(); } };
    for (const t of live.getTracks()) t.onended = halt;
    const an = (ctx = new AudioContext()).createAnalyser(), buf = new Float32Array(1024);
    ctx.createMediaStreamSource(live).connect(an);
    tick = window.setInterval(() => { an.getFloatTimeDomainData(buf); let m = 0; for (const v of buf) m = Math.max(m, Math.abs(v)); level(Math.min(1, m * 1.6)); }, 60);
    return r;
  } catch (e) { off(); throw e; }
}
