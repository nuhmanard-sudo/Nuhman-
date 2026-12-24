/** Renders the finished video on the phone itself. Nothing is uploaded. */
import { BufferTarget, Mp4OutputFormat, Output, VideoSample, WebMOutputFormat } from 'mediabunny';
import { duration, every, TEXT0, type Mark, type Project } from '../model';
import { alive, attended, breathe, Cancelled, Dead, NoAnswer, NoRoom, onScreen, timesAway, within } from '../stop';
import { COVER_TIME, coverShot } from '../cover';
import { Compositor } from '../gl/compositor';
import { ExportFrames } from '../media/decode';
import { assetOf, lutOf } from '../media/assets';
import { cutAll, cutClips } from '../cut/cut';
import { loadFonts } from '../text/fonts';
import { lostSounds, mix, prepareSounds, sounds } from '../audio/mix';
import { hold, release, SR } from '../audio/pcm';
import { Player } from '../player';
import { STICKER_FONTS } from '@/data/stickers';
import { sure } from './blobTarget';
import { FileLost, sinkFor } from './filmFile';
import { GifWriter } from './gif';
import { soundIn, writeSound, type Song } from './sound';
import { Wrong } from './proof';
import { Reel, Unlike } from './reel';
import { inMp4, named, onChip, track, waysFor, type Way } from './ways';

export type Quality = 'small' | 'normal' | 'high';
export interface ExportOpts { kind: 'video' | 'gif' | 'audio'; short: number; fps: number; quality: Quality; from?: number; to?: number; /** Own bitrate in megabits a second. */ mbps?: number; hevc?: boolean; /** Show the cover for the first moment. */ cover?: boolean; /** For trying it out: the film's pictures lie on their side in the file (see `Way.side`) although no chip asked for it. */ side?: boolean }
export interface Result { blob: Blob; ext: string; mime: string; w: number; h: number; missing: string[]; /** Files whose sound could not be read. */ silent?: string[]; /** Clips that kept their background, because this device could not take it away. */ uncut?: string[]; /** What wrote it, and how often that had to begin anew. */ way?: string; /** How fast it went and where the time of a picture was spent, for the report of a problem. */ pace?: string }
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
export async function wayOf(p: { w: number; h: number }, o: ExportOpts): Promise<Way | null> { const [w, h] = sizeFor(p, o.short); return (await waysFor(w, h, o.fps, rateOf(w, h, o), o.hevc, o.side ? 'always' : 'chip'))[0] ?? null; }

export async function exportProject(p: Project, o: ExportOpts, on: Progress, stop: AbortSignal): Promise<Result> {
  const me = {}, quit = new AbortController(), end = () => quit.abort();
  hold(me, sounds(p));
  stop.addEventListener('abort', end);
  if (stop.aborted) end();
  // whatever still waits for something after this was given up lets go of its things as soon as it wakes up
  try { return await attended(180, make(p, o, (x) => { alive(); on(x); }, quit.signal)); } finally { end(); stop.removeEventListener('abort', end); release(me); }
}
async function make(p: Project, o: ExportOpts, on: Progress, stop: AbortSignal): Promise<Result> {
  const check = () => { if (stop.aborted) throw new Cancelled(); };
  const from = o.from ?? 0, to = Math.min(o.to ?? Infinity, duration(p));
  const len = to - from;
  if (len <= 0) throw new Error('empty');
  on({ stage: 'sound', done: 0 });
  // reading the sounds, then writing them as one
  if (o.kind !== 'gif') await prepareSounds(p, (d, n) => on({ stage: 'sound', done: (d / n) / 2 }));
  check();
  const list = sounds(p), sing = (mp4: boolean, done: (share: number) => void, had: Song | null = null) => writeSound(mp4, Math.round(len * SR), (at, k) => mix(list, Math.round(from * SR) + at, k), done, check, had);
  if (o.kind === 'audio') {
    const s = await sing(true, (done) => on({ stage: 'render', done }));
    if (!s) throw new Error('no-audio-encoder');
    const target = new BufferTarget(), out = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target }), feed = soundIn(out, s);
    await out.start();
    await feed(Infinity);
    await out.finalize();
    return { blob: new Blob([target.buffer!], { type: 'audio/mp4' }), ext: 'm4a', mime: 'audio/mp4', w: 0, h: 0, missing: [], silent: lostSounds(p) };
  }

  const [w, h] = sizeFor(p, o.short);
  const bitrate = rateOf(w, h, o);
  const ways = o.kind === 'gif' ? [] : await waysFor(w, h, o.fps, bitrate, o.hevc, o.side ? 'always' : 'chip');
  if (o.kind === 'video' && !ways.length) return record(p, o, w, h, bitrate, from, to, on, stop);

  const shot = o.cover && o.kind === 'video' && !from ? coverShot(p) : null, front = shot && new ExportFrames(shot.p, o.fps, shot.at, shot.at + 1 / o.fps, [w, h]);
  await within(30000, loadFonts([...fontsIn(p), ...(shot ? fontsIn(shot.p) : [])]), 'the fonts');
  /**
   * A browser may quietly give a canvas fewer points than it was asked for, and it is asked anew whenever the canvas is made for pictures that lie the other
   * way. A graphics chip that is gone gives none at all, which is another matter: whoever draws next finds that out, and begins anew with another drawer.
   */
  const fits = (c: Compositor, side = false) => c.g.lost || c.g.gl.isContextLost() || (c.g.gl.drawingBufferWidth >= (side ? h : w) && c.g.gl.drawingBufferHeight >= (side ? w : h));
  const drawer = (side = false) => {
    const c = new Compositor(document.createElement('canvas'), { preserveDrawingBuffer: true });
    c.resize(w, h, side);
    if (!fits(c, side)) { c.dispose(); throw new Error('gpu-size'); }
    return c;
  };
  let comp = drawer(), heard: Song | null = null;
  const failed: string[] = []; // what became of the encoders that were tried before
  const gone = () => comp.g.lost || comp.g.gl.isContextLost();
  const frames = new ExportFrames(p, o.fps, from, to, [w, h]);
  const n = Math.max(1, Math.round(len * o.fps));
  let began = performance.now(), paused = began, idle = 0;
  /**
   * Where the milliseconds of the pictures went: waiting for the clips' own pictures, telling the graphics chip what to draw, waiting until it has drawn
   * and the picture is taken off it, waiting for the encoder, and the sound. A film that is slow to make is slow in one of these, and which one differs
   * from phone to phone: the report of a problem says it.
   */
  const spent = { get: 0, draw: 0, snap: 0, enc: 0, sound: 0, n: 0 };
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
    const t0 = performance.now();
    await frames.prepare(t);
    const t1 = performance.now();
    for (let k = 0; !comp.render(p, t, frames.provider, { lut: lutOf, lazy: true, fine: true }) && k < 4 && !frames.missing.size; k++) await new Promise((r) => setTimeout(r, 30));
    spent.get += t1 - t0; spent.draw += performance.now() - t1;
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
      return { blob: gif.finish(), ext: 'gif', mime: 'image/gif', w, h, missing: [...frames.missing.keys()], uncut: [...frames.uncut] };
    }

    let why: unknown = new Error('no-encoder'), doubted: Way | null = null;
    const silent = new Map<string, number>();
    // The chip, the chip with pictures on their side, and the program are three encoders, and the silence of one says nothing about the others: the way
    // that the program takes is the one that made this phone's films until now, and it has to get its turn when the chip does not answer
    const who = (x: Way) => `${x.codec}${x.side ? ' on its side' : x.soft ? ' by the program' : ''}`, spare = new Set(ways.filter((x) => x.soft).map((x) => x.codec));
    for (const way of ways) {
      // where a chip does not answer, asking it in other words will not help. The best kind of film gets a second chance, unless the program stands
      // ready to write that kind: then nobody waits for the chip twice
      if ((silent.get(who(way)) ?? 0) > (way.codec === ways[0].codec && !(spare.has(way.codec) && !way.soft) ? 1 : 0)) continue;
      for (let k = 0; k < 3; k++) try { return await write(way); } catch (e) {
        if (e instanceof Cancelled || e instanceof Dead || e instanceof NoRoom || stop.aborted || gone()) throw e; // without the graphics chip no other encoder gets any further
        console.warn('this encoder did not finish the film', JSON.stringify(way), String(e));
        why = e;
        // of those whose film did not look right, an upright one is trusted before one that lies on its side
        if (e instanceof Wrong && (!doubted || (doubted.side && !way.side))) doubted = way;
        failed.push(`${named(way)}: ${e instanceof Error ? e.message : e}`);
        frames.rewind(); front?.rewind();
        if (e instanceof NoAnswer) silent.set(who(way), (silent.get(who(way)) ?? 0) + 1);
        if (!(e instanceof Unlike || e instanceof FileLost)) break;
      }
    }
    // Every encoder seems to be wrong? Then this phone rather has trouble with reading pictures back.
    if (doubted) return await write(doubted, false);
    // Only ways on their side were there, and none of them wrote the film. Without them this phone has no encoder at all for a film of this size, and such
    // a film is recorded while it plays: that is done now, as it was before films could lie on their side
    if (!ways.every((x) => x.side)) throw why;
    console.warn('no encoder wrote the film on its side, so it is recorded while it plays', failed.join('; '));
  } finally { frames.close(); front?.close(); comp.dispose(); }
  return record(p, o, w, h, bitrate, from, to, on, stop);

  /** Writes the film with one encoder. Fails when that one gives up at once although it had said yes, as some phones' do, or again and again. */
  async function write(way: Way, prove = true): Promise<Result> {
    const mp4 = inMp4(way);
    comp.resize(w, h, !!way.side);
    if (!fits(comp, !!way.side)) throw new Error('gpu-size');
    heard = await sing(mp4, (done) => on({ stage: 'sound', done: 0.5 + done / 2 }), heard);
    const sink = await sinkFor((len * bitrate) / 8), buffer = sink ? null : new BufferTarget();
    const output = new Output({ format: mp4 ? new Mp4OutputFormat({ fastStart: sink ? 'reserve' : 'in-memory' }) : new WebMOutputFormat(), target: (sink?.target ?? buffer)! });
    const reel = new Reel(way, bitrate, o.fps, () => (mp4 ? new Mp4OutputFormat({ fastStart: false }) : new WebMOutputFormat()), prove);
    output.addVideoTrack(reel.film, { ...track(way, o.fps), maximumPacketCount: n + 4 });
    const feed = soundIn(output, heard);
    output.setMetadataTags({ title: p.name || undefined, comment: 'Made with Kathrika' });
    await output.start();
    const holes = new Set<string>(); // files that are missing in the part that stays
    let i = 0, pic: VideoSample | null = null, tries = 0, anew = 0, got = 0, was = timesAway();
    began = performance.now(); idle = 0;
    Object.assign(spent, { get: 0, draw: 0, snap: 0, enc: 0, sound: 0, n: 0 });
    try {
      for (;;) try {
        for (; i < n; i++) {
          await draw(i);
          const when = { timestamp: i / o.fps, duration: 1 / o.fps }, t0 = performance.now();
          // where nothing has changed the same picture is handed over once more, without reading it from the graphics chip again
          if (pic && !comp.fresh) { pic.setTimestamp(when.timestamp); pic.setDuration(when.duration); } else { pic?.close(); pic = new VideoSample(comp.canvas as HTMLCanvasElement, when); }
          if (gone()) throw new Error('gpu');
          reel.note(i, comp.canvas as HTMLCanvasElement, i === n - 1);
          const t1 = performance.now();
          await within(i < 12 ? 20000 : 40000, reel.add(pic), 'the video encoder');
          const t2 = performance.now();
          await feed(i / o.fps + 1);
          spent.snap += t1 - t0; spent.enc += t2 - t1; spent.sound += performance.now() - t2; spent.n++;
          await report(i + 1);
        }
        await within(180000, reel.finish(n), 'the video encoder');
        break;
      } catch (e) {
        // A new encoder takes over behind the last finished second. One that fails right at the start is no use, unless the app was away just then or the graphics chip was the reason.
        if (stop.aborted || e instanceof Cancelled || e instanceof NoRoom || e instanceof FileLost || e instanceof Unlike || e instanceof Wrong || ((i <= 12 || e instanceof Dead) && was === timesAway() && !gone())) throw e;
        if (reel.next > got || was !== timesAway()) { got = reel.next; tries = 0; }
        if (++tries > 3) throw e;
        anew++;
        console.warn('a new encoder goes on', i, reel.next, String(e));
        for (const [x, t] of frames.missing) if (t < from + reel.next / o.fps) holes.add(x);
        pic?.close(); pic = null;
        await reel.drop();
        await rest(tries);
        await onScreen();
        was = timesAway();
        if (gone()) { comp.dispose(); comp = drawer(!!way.side); }
        frames.rewind(); front?.rewind();
        i = reel.next;
      }
      await feed(Infinity);
      on({ stage: 'finish', done: 1 });
      await within(120000, output.finalize(), 'the file');
    } catch (e) {
      await reel.drop();
      await within(3000, output.cancel()).catch(() => {});
      await sink?.drop();
      throw e;
    } finally { pic?.close(); }
    const mime = mp4 ? 'video/mp4' : 'video/webm', each = (ms: number) => { const v = ms / Math.max(1, spent.n); return v < 9.95 ? v.toFixed(1) : v.toFixed(0); }, secs = (performance.now() - began - idle) / 1000;
    // without a chip for this size a program encodes the film, which is several times slower: the first thing to know about a slow film
    const chip = await onChip(way, w, h, o.fps, bitrate), side = chip === false && w !== h ? await onChip(way, h, w, o.fps, bitrate) : null;
    const chips = chip === null ? 'not known' : chip ? 'yes' : `no${side === null ? '' : side ? ', but for pictures on their side' : ', nor for pictures on their side'}`;
    // the clips' pictures, the drawing, the picture taken off the chip, the encoder, the sound: as said above
    const pace = `${(spent.n / Math.max(0.001, secs)).toFixed(1)} pictures a second; of each ${each(spent.get)} ms for the clips, ${each(spent.draw)} to draw, ${each(spent.snap)} off the chip, ${each(spent.enc)} at the encoder, ${each(spent.sound)} for the sound; encoder chip for this size: ${chips}; clips: ${[...frames.how].join('; ') || 'none'}`;
    return { blob: await (sink ? sink.blob(mime) : sure(new Blob([buffer!.buffer!], { type: mime }))), ext: mp4 ? 'mp4' : 'webm', mime, w, h, missing: [...new Set([...holes, ...frames.missing.keys()])], silent: lostSounds(p), uncut: [...frames.uncut], pace, way: `${named(way)}${anew ? `, begun anew ${anew} times` : ''}${prove ? '' : ', although its pictures look wrong'}${failed.length ? ` (before that ${failed.join('; ')})` : ''}` };
  }
}

/** The phone gets a moment to put things in order. */
const rest = (n = 1) => new Promise<void>((r) => { setTimeout(r, 250 * n); });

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
    await within(60000, ended, 'the recorder');
    const mime = type.split(';')[0];
    return { blob: new Blob(parts, { type: mime }), ext: mime.endsWith('mp4') ? 'mp4' : 'webm', mime, w, h, missing: [], silent: lostSounds(p), uncut };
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
