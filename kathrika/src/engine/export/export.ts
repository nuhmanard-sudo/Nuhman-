/** Renders the finished video on the phone itself. Nothing is uploaded. */
import { AudioBufferSource, BufferTarget, canEncodeAudio, Mp4OutputFormat, Output, VideoSample, WebMOutputFormat, type AudioCodec } from 'mediabunny';
import { duration, every, TEXT0, type Mark, type Project } from '../model';
import { breathe, Cancelled, onScreen, timesAway, within } from '../stop';
import { COVER_TIME, coverShot } from '../cover';
import { Compositor } from '../gl/compositor';
import { ExportFrames } from '../media/decode';
import { assetOf, lutOf } from '../media/assets';
import { cutAll, cutClips } from '../cut/cut';
import { loadFonts } from '../text/fonts';
import { mix, prepareSounds, sounds } from '../audio/mix';
import { hold, release, SR } from '../audio/pcm';
import { Player } from '../player';
import { STICKER_FONTS } from '@/data/stickers';
import { blobTarget } from './blobTarget';
import { GifWriter } from './gif';
import { Reel, Unlike } from './reel';
import { inMp4, track, waysFor, type Way } from './ways';

export type Quality = 'small' | 'normal' | 'high';
export interface ExportOpts { kind: 'video' | 'gif' | 'audio'; short: number; fps: number; quality: Quality; from?: number; to?: number; /** Own bitrate in megabits a second. */ mbps?: number; hevc?: boolean; /** Show the cover for the first moment. */ cover?: boolean }
export interface Result { blob: Blob; ext: string; mime: string; w: number; h: number; missing: string[]; /** Clips that kept their background, because this device could not take it away. */ uncut?: string[]; /** What wrote it, and how often that had to begin anew. */ way?: string }
export type Progress = (p: { stage: 'sound' | 'cut' | 'render' | 'finish'; done: number; left?: number }) => void;
export { Cancelled };

const even = (v: number) => Math.max(2, Math.round(v / 2) * 2);
/** The longest side a film can have: more than this no encoder takes, and few phones can draw. Only very wide 4K gets there. */
const LONGEST = 4096;
export function sizeFor(p: { w: number; h: number }, short: number): [number, number] {
  const k = Math.min(short / Math.min(p.w, p.h), LONGEST / Math.max(p.w, p.h));
  return [even(p.w * k), even(p.h * k)];
}
const BPP: Record<Quality, number> = { small: 0.065, normal: 0.115, high: 0.19 };
/** Bits per second. Higher frame rates need less per frame because neighbouring frames are alike. */
export const bitrateFor = (w: number, h: number, fps: number, q: Quality) => Math.round(w * h * 30 * BPP[q] * (fps / 30) ** 0.7);
/** HEVC needs about 60 % of the bits for the same picture. */
const rateOf = (w: number, h: number, o: ExportOpts) => (o.mbps ? Math.round(o.mbps * 1e6) : Math.round(bitrateFor(w, h, o.fps, o.quality) * (o.hevc ? 0.6 : 1)));
export const estimate = (p: Project, o: ExportOpts): number => {
  const [w, h] = sizeFor(p, o.short), d = (o.to ?? duration(p)) - (o.from ?? 0);
  return o.kind === 'audio' ? (d * 192000) / 8 : o.kind === 'gif' ? w * h * o.fps * d * 0.32 : (d * (rateOf(w, h, o) + 192000)) / 8;
};

export function fontsIn(p: Project): { id: string; weight: number; text?: string }[] {
  const out: { id: string; weight: number; text?: string }[] = [], said: string[] = [];
  let stickers = false;
  every(p, (i) => {
    if (i.kind === 'text') for (const { font = i.style.font, weight = i.style.weight } of [{}, ...(i.marks ?? [])] as Partial<Mark>[]) out.push({ id: font, weight, text: i.text });
    else if (i.kind === 'sticker' && !i.art) { stickers = true; if (i.text) said.push(i.text); }
    else if (i.kind === 'media' && i.mask?.type === 'text') out.push({ id: i.mask.font ?? TEXT0.font, weight: i.mask.weight ?? TEXT0.weight, text: i.mask.text });
  });
  if (stickers) out.push(...STICKER_FONTS.map((f) => ({ ...f, text: said.join(' ') })));
  return out;
}

export const canHevc = async (p: { w: number; h: number }): Promise<boolean> => { const [w, h] = sizeFor(p, 1080); return (await waysFor(w, h, 30, 6e6, true))[0]?.codec === 'hevc'; };
/** How this phone will write a film, for the export menu. Null when it can only be recorded while it plays. */
export async function wayOf(p: { w: number; h: number }, o: ExportOpts): Promise<Way | null> { const [w, h] = sizeFor(p, o.short); return (await waysFor(w, h, o.fps, rateOf(w, h, o), o.hevc))[0] ?? null; }

export async function audioCodec(mp4: boolean): Promise<AudioCodec | null> {
  if (!mp4) return (await canEncodeAudio('opus').catch(() => false)) ? 'opus' : null;
  if (await canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: SR, bitrate: 192000 }).catch(() => false)) return 'aac';
  // most browsers cannot write AAC themselves, and phones expect it inside MP4
  const { registerAacEncoder } = await import('@mediabunny/aac-encoder');
  registerAacEncoder();
  return (await canEncodeAudio('aac').catch(() => false)) ? 'aac' : null;
}

export async function exportProject(p: Project, o: ExportOpts, on: Progress, stop: AbortSignal): Promise<Result> {
  const me = {};
  hold(me, sounds(p));
  try { return await make(p, o, on, stop); } finally { release(me); }
}
async function make(p: Project, o: ExportOpts, on: Progress, stop: AbortSignal): Promise<Result> {
  const check = () => { if (stop.aborted) throw new Cancelled(); };
  const from = o.from ?? 0, to = Math.min(o.to ?? Infinity, duration(p));
  const len = to - from;
  if (len <= 0) throw new Error('empty');
  on({ stage: 'sound', done: 0 });
  if (o.kind !== 'gif') await prepareSounds(p, (d, n) => on({ stage: 'sound', done: d / n }));
  check();
  if (o.kind === 'audio') return audioOnly(p, from, len, on, check);

  const [w, h] = sizeFor(p, o.short);
  const bitrate = rateOf(w, h, o);
  const ways = o.kind === 'gif' ? [] : await waysFor(w, h, o.fps, bitrate, o.hevc);
  if (o.kind === 'video' && !ways.length) return record(p, o, w, h, bitrate, from, to, on, stop);

  const shot = o.cover && o.kind === 'video' && !from ? coverShot(p) : null, front = shot && new ExportFrames(shot.p, o.fps, shot.at, shot.at + 1 / o.fps, [w, h]);
  await loadFonts([...fontsIn(p), ...(shot ? fontsIn(shot.p) : [])]);
  const drawer = () => {
    const c = new Compositor(document.createElement('canvas'), { preserveDrawingBuffer: true });
    c.resize(w, h);
    // a browser may quietly give a canvas fewer points than it was asked for
    if (c.g.gl.drawingBufferWidth < w || c.g.gl.drawingBufferHeight < h) { c.dispose(); throw new Error('gpu-size'); }
    return c;
  };
  let comp = drawer();
  const gone = () => comp.g.lost || comp.g.gl.isContextLost();
  const frames = new ExportFrames(p, o.fps, from, to, [w, h]);
  const n = Math.max(1, Math.round(len * o.fps));
  let began = performance.now(), paused = began, idle = 0;
  /** Draws frame i at full quality. */
  const draw = async (i: number) => {
    check();
    if (document.hidden) { const t = performance.now(); await onScreen(); idle += performance.now() - t; check(); }
    const t = from + i / o.fps;
    if (shot && front && t < COVER_TIME) {
      await front.prepare(shot.at);
      for (let k = 0; !comp.render(shot.p, shot.at, front.provider, { lut: lutOf, lazy: true, fine: true }) && k < 4; k++) await new Promise((r) => setTimeout(r, 30));
      return;
    }
    await frames.prepare(t);
    for (let k = 0; !comp.render(p, t, frames.provider, { lut: lutOf, lazy: true, fine: true }) && k < 4 && !frames.missing.size; k++) await new Promise((r) => setTimeout(r, 30));
    if (gone()) throw new Error('gpu');
  };
  const report = async (i: number) => {
    if (performance.now() - paused < 60) return;
    const spent = (performance.now() - began - idle) / 1000;
    on({ stage: 'render', done: i / n, left: i > 8 ? (spent / i) * (n - i) : undefined });
    await breathe();
    paused = performance.now();
  };
  try {
    await frames.stills({ on: (done) => on({ stage: 'cut', done }), stop, rest: onScreen });
    await front?.stills({ on: () => {}, stop });
    began = paused = performance.now();
    if (o.kind === 'gif') {
      const gif = new GifWriter(w, h), delay = Math.max(2, Math.round(100 / o.fps));
      const c2 = document.createElement('canvas'); c2.width = w; c2.height = h;
      const x = c2.getContext('2d', { willReadFrequently: true })!;
      for (let i = 0; i < n; i++) { await draw(i); x.drawImage(comp.canvas as HTMLCanvasElement, 0, 0); gif.add(x.getImageData(0, 0, w, h).data, delay); await report(i + 1); }
      return { blob: gif.finish(), ext: 'gif', mime: 'image/gif', w, h, missing: [...frames.missing], uncut: [...frames.uncut] };
    }

    let why: unknown = new Error('no-encoder');
    for (const way of ways) for (let k = 0; k < 2; k++) try { return await write(way); } catch (e) {
      if (e instanceof Cancelled || stop.aborted || gone()) throw e; // without the graphics chip no other encoder gets any further
      console.warn('this encoder did not finish the film', way, e);
      why = e;
      frames.rewind(); front?.rewind();
      if (!(e instanceof Unlike)) break;
    }
    throw why;
  } finally { frames.close(); front?.close(); comp.dispose(); }

  /** Writes the film with one encoder. Fails when that one gives up at once although it had said yes, as some phones' do, or again and again. */
  async function write(way: Way): Promise<Result> {
    const mp4 = inMp4(way), ac = await audioCodec(mp4);
    const big = (len * bitrate) / 8 > 110e6;
    const sink = big ? blobTarget() : null;
    const buffer = big ? null : new BufferTarget();
    const output = new Output({ format: mp4 ? new Mp4OutputFormat({ fastStart: big ? 'reserve' : 'in-memory' }) : new WebMOutputFormat(), target: (sink?.target ?? buffer)! });
    const reel = new Reel(way, bitrate, o.fps, () => (mp4 ? new Mp4OutputFormat({ fastStart: false }) : new WebMOutputFormat()));
    output.addVideoTrack(reel.film, { ...track(way, o.fps), maximumPacketCount: n + 4 });
    const audio = ac ? new AudioBufferSource({ codec: ac, bitrate: 192000 }) : null;
    if (audio) output.addAudioTrack(audio, { maximumPacketCount: Math.ceil((len * SR) / 960) + 16 });
    output.setMetadataTags({ title: p.name || undefined, comment: 'Made with Kathrika' });
    await output.start();
    const list = sounds(p), total = Math.round(len * SR), WIN = SR * 2;
    let sent = 0;
    const feed = async (upto: number) => {
      while (audio && sent < Math.min(total, upto)) {
        const k = Math.min(WIN, total - sent);
        const [l, r] = mix(list, Math.round(from * SR) + sent, k);
        const b = new AudioBuffer({ length: k, numberOfChannels: 2, sampleRate: SR });
        b.copyToChannel(l as Float32Array<ArrayBuffer>, 0); b.copyToChannel(r as Float32Array<ArrayBuffer>, 1);
        await audio.add(b);
        sent += k;
      }
    };
    let i = 0, pic: VideoSample | null = null, tries = 0, anew = 0, got = 0, was = timesAway();
    began = performance.now(); idle = 0;
    try {
      for (;;) try {
        for (; i < n; i++) {
          await draw(i);
          const when = { timestamp: i / o.fps, duration: 1 / o.fps };
          // where nothing has changed the same picture is handed over once more, without reading it from the graphics chip again
          if (pic && !comp.fresh) { pic.setTimestamp(when.timestamp); pic.setDuration(when.duration); } else { pic?.close(); pic = new VideoSample(comp.canvas as HTMLCanvasElement, when); }
          if (gone()) throw new Error('gpu');
          await within(40000, reel.add(pic));
          await feed((i / o.fps + 1) * SR);
          await report(i + 1);
        }
        await within(180000, reel.finish(n));
        break;
      } catch (e) {
        // A new encoder takes over behind the last finished second. One that fails right at the start is no use, unless the app was away just then or the graphics chip was the reason.
        if (stop.aborted || e instanceof Cancelled || e instanceof Unlike || (i <= 12 && was === timesAway() && !gone())) throw e;
        if (reel.next > got || was !== timesAway()) { got = reel.next; tries = 0; }
        if (++tries > 3) throw e;
        anew++;
        console.warn('a new encoder goes on', i, reel.next, e);
        pic?.close(); pic = null;
        await reel.drop();
        await rest(tries);
        await onScreen();
        was = timesAway();
        if (gone()) { comp.dispose(); comp = drawer(); }
        frames.rewind(); front?.rewind();
        i = reel.next;
      }
      await feed(total);
      on({ stage: 'finish', done: 1 });
      await output.finalize();
    } catch (e) {
      await reel.drop();
      await output.cancel().catch(() => {});
      throw e;
    } finally { pic?.close(); }
    const mime = mp4 ? 'video/mp4' : 'video/webm';
    return { blob: sink ? sink.blob(mime) : new Blob([buffer!.buffer!], { type: mime }), ext: mp4 ? 'mp4' : 'webm', mime, w, h, missing: [...frames.missing], uncut: [...frames.uncut], way: `${way.codec}${way.untold ? ' (slowly)' : ''}${anew ? `, begun anew ${anew} times` : ''}` };
  }
}

/** The phone gets a moment to put things in order. */
const rest = (n = 1) => new Promise<void>((r) => { setTimeout(r, 250 * n); });

async function audioOnly(p: Project, from: number, len: number, on: Progress, check: () => void): Promise<Result> {
  const list = sounds(p), total = Math.round(len * SR), WIN = SR * 4;
  const ac = await audioCodec(true);
  if (!ac) throw new Error('no-audio-encoder');
  const target = new BufferTarget(), out = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target });
  const src = new AudioBufferSource({ codec: ac, bitrate: 192000 });
  out.addAudioTrack(src);
  await out.start();
  for (let at = 0; at < total; at += WIN) {
    check();
    const k = Math.min(WIN, total - at), [l, r] = mix(list, Math.round(from * SR) + at, k);
    const b = new AudioBuffer({ length: k, numberOfChannels: 2, sampleRate: SR });
    b.copyToChannel(l as Float32Array<ArrayBuffer>, 0); b.copyToChannel(r as Float32Array<ArrayBuffer>, 1);
    await src.add(b);
    on({ stage: 'render', done: (at + k) / total });
    await breathe();
  }
  await out.finalize();
  return { blob: new Blob([target.buffer!], { type: 'audio/mp4' }), ext: 'm4a', mime: 'audio/mp4', w: 0, h: 0, missing: [] };
}

/** For browsers without a video encoder: plays the project once and records it. Takes as long as the video. */
async function record(p: Project, o: ExportOpts, w: number, h: number, bitrate: number, from: number, to: number, on: Progress, stop: AbortSignal): Promise<Result> {
  const type = ['video/mp4;codecs=avc1.42E028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find((t) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t));
  if (!type) throw new Error('no-encoder');
  const uncut: string[] = [];
  await cutAll(cutClips(p), { on: (done) => on({ stage: 'cut', done }), stop, rest: onScreen }, (m) => uncut.push(assetOf(m.asset)?.name ?? m.asset));
  await loadFonts(fontsIn(p));
  const canvas = document.createElement('canvas');
  const player = new Player(canvas, { size: [w, h] });
  try {
    player.setProject(p);
    const stream = (canvas as HTMLCanvasElement & { captureStream(f?: number): MediaStream }).captureStream(o.fps);
    const sound = player.tap();
    if (sound) stream.addTrack(sound);
    const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: bitrate, audioBitsPerSecond: 192000 });
    const parts: Blob[] = [];
    rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    const ended = new Promise<void>((r) => { rec.onstop = () => r(); });
    player.until = to;
    await player.play(from);
    rec.start(1000);
    await new Promise<void>((ok, no) => {
      const u = player.time.subscribe((t) => on({ stage: 'render', done: (t - from) / (to - from), left: to - t }));
      // the player stops while another app is on the screen, and the recording has to wait as well
      const turn = () => { if (document.hidden) { if (rec.state === 'recording') rec.pause(); } else if (rec.state === 'paused') void player.play(player.time.peek()).then(() => rec.resume(), no); };
      const v = player.playing.subscribe((x) => { if (!x && !document.hidden && rec.state !== 'paused') end(ok); });
      const end = (then: () => void) => { u(); setTimeout(() => v()); document.removeEventListener('visibilitychange', turn); then(); };
      document.addEventListener('visibilitychange', turn);
      stop.addEventListener('abort', () => end(() => no(new Cancelled())), { once: true });
    });
    rec.stop();
    await ended;
    const mime = type.split(';')[0];
    return { blob: new Blob(parts, { type: mime }), ext: mime.endsWith('mp4') ? 'mp4' : 'webm', mime, w, h, missing: [], uncut };
  } finally { player.dispose(); }
}

/** One frame as a picture. `textOnly` keeps text and stickers on a see-through background. */
export async function exportFrame(p: Project, t: number, short: number, textOnly = false, type = 'image/png', clear = textOnly): Promise<Blob> {
  const q: Project = textOnly ? { ...p, main: [], layers: p.layers.filter((l) => l.kind === 'text' || l.kind === 'sticker') } : p;
  await loadFonts(fontsIn(q));
  const [w, h] = sizeFor(p, short);
  const comp = new Compositor(document.createElement('canvas'), { preserveDrawingBuffer: true });
  comp.resize(w, h);
  const end = duration(p), at = Math.min(t, Math.max(0, end - 0.5 / p.fps));
  const frames = new ExportFrames(q, p.fps, at, at + 1 / p.fps, [w, h]);
  try {
    await frames.stills();
    await frames.prepare(at);
    for (let k = 0; !comp.render(q, at, frames.provider, { lut: lutOf, transparent: clear, fine: true }) && k < 5; k++) await new Promise((r) => setTimeout(r, 40));
    return await new Promise<Blob>((ok, no) => (comp.canvas as HTMLCanvasElement).toBlob((b) => (b ? ok(b) : no(new Error('image'))), type, 0.94));
  } finally { frames.close(); comp.dispose(); }
}
