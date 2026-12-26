/** Decoded sound for every asset, kept compact (16 bit) so long songs fit in a phone's memory. */
import { signal } from '@preact/signals';
import { AudioBufferSink, BufferTarget, Conversion, Mp4OutputFormat, MkvOutputFormat, Output } from 'mediabunny';
import { assetOf, blobOf, builtinSounds, openInput } from '../media/assets';
import type { Id } from '../model';
import { ownFile } from '@/lib/own';
import { Cancelled, NoAnswer, steadily, within } from '../stop';
import { i16, Joined, mono, pair } from './rate';
import type { ProcessJob, Req } from './worker';

export const SR = 48000;
export interface Pcm {
  ch: Int16Array[]; sr: number; len: number;
  /** Loudest sample per 1/100 s, 0..255, for waveforms. */
  peaks: Uint8Array;
  /** Loudness per 1/20 s, 0..1, for ducking, on the louder side: a voice may be on the right alone. */
  rms: Float32Array;
  /** The samples must be multiplied by this. Set when they would not have fitted into 16 bits. */
  gain?: number;
}

/** Goes up when a sound becomes ready, so waveforms and the mixer refresh. */
export const pcmVersion = signal(0);

/* ------------------------------------------------------------------ worker */

let worker: Worker | null = null;
let seq = 0, queued = 0;
const waiting = new Map<number, { ok(v: unknown): void; no(e: Error): void }>();
type Job = Req extends infer R ? (R extends Req ? Omit<R, 'id'> : never) : never;
/** `secs` of sound have to be worked through. What comes after a longer job gets the time for that one as well. `give`: samples that nobody needs here any more. */
function call<T>(req: Job, secs = 60, give: ArrayBufferLike[] = []): Promise<T> {
  const none = (e: Error) => { for (const w of waiting.values()) w.no(e); waiting.clear(); worker?.terminate(); worker = null; };
  if (!worker) {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ id: number; out?: unknown; err?: string }>) => {
      const w = waiting.get(e.data.id);
      waiting.delete(e.data.id);
      if (e.data.err) w?.no(new Error(e.data.err)); else w?.ok(e.data.out);
    };
    worker.onerror = (e) => none(new Error(e.message || 'worker'));
  }
  const id = ++seq;
  queued += secs;
  return within(120000 + queued * 2000, new Promise<T>((ok, no) => { waiting.set(id, { ok: ok as (v: unknown) => void, no }); worker!.postMessage({ ...req, id }, give as Transferable[]); }), 'the sound worker')
    .catch((e) => { if (e instanceof NoAnswer) none(e); throw e; }).finally(() => { queued -= secs; });
}

export interface SoundInfo {
  id: string; name: string; ml: string; cat: string; dur?: number; bpm?: number;
  /** Where a recording lies in its pack in public/sounds. */
  at?: { file: string; /** Of the whole pack. */ size: number; from: number; bytes: number; /** dB */ gain: number };
}
export interface SoundLibrary { sfx: SoundInfo[]; sfxCats: [string, string, string][]; music: SoundInfo[]; musicCats: [string, string, string][] }
let lib: Promise<SoundLibrary> | null = null;
export function soundLibrary(): Promise<SoundLibrary> {
  return (lib ??= call<SoundLibrary>({ op: 'list' }).then((l) => {
    for (const s of l.sfx) if (!builtinSounds.has('sfx:' + s.id)) builtinSounds.set('sfx:' + s.id, { name: s.name, ml: s.ml, dur: s.dur ?? 1 });
    for (const m of l.music) builtinSounds.set('music:' + m.id, { name: m.name, ml: m.ml, dur: m.dur ?? 30 });
    return l;
  }));
}

export const beatsOf = async (id: Id): Promise<{ bpm: number; beats: number[] }> => { const p = await ensurePcm(id); return call({ op: 'beats', ch: p.ch, sr: p.sr }, p.len / p.sr); };

/* ------------------------------------------------------------------ decoding */

const ready = new Map<Id, Pcm>();
const jobs = new Map<Id, Promise<Pcm>>();
/** Files whose sound could not be read, and prepared pieces that failed, by their key. */
const failed = new Set<string>();
/** The file can be read after all, and so can what is made of it. */
const forget = (id: Id) => { const begins = JSON.stringify([id]).slice(0, -1); for (const k of failed) if (k === id || k.startsWith(begins)) failed.delete(k); };
// what had to come from the internet may come now
globalThis.addEventListener?.('online', () => { if (failed.size) { failed.clear(); pcmVersion.value++; } });

export const pcmNow = (id: Id): Pcm | undefined => ready.get(id);

export function ensurePcm(id: Id): Promise<Pcm> {
  const r = ready.get(id);
  if (r) return Promise.resolve(r);
  let j = jobs.get(id);
  if (!j) {
    j = load(id).then(
      (p) => { ready.set(id, p); forget(id); makeRoom(id); jobs.delete(id); if (id.startsWith('sfx:')) builtinSounds.set(id, { name: assetOf(id)?.name ?? '', ml: builtinSounds.get(id)?.ml, dur: p.len / p.sr }); pcmVersion.value++; return p; },
      (e) => { failed.add(id); jobs.delete(id); pcmVersion.value++; throw e; },
    );
    jobs.set(id, j);
  }
  return j;
}

/** Makes the sound of combined clips. Filled in by the mixer. */
export const makers: { comp?: (id: Id) => Promise<Pcm> } = {};

async function load(id: Id): Promise<Pcm> {
  const [scheme, name] = [id.slice(0, id.indexOf(':')), id.slice(id.indexOf(':') + 1)];
  if (scheme === 'comp') return makers.comp!(id);
  if (scheme === 'sfx' && /^[ew]-/.test(name)) return loadRecorded(name);
  if (scheme === 'sfx' || scheme === 'music') {
    const r = await call<{ ch: Int16Array[]; sr: number }>({ op: 'gen', kind: scheme, name, sr: SR });
    return finish(r.ch, r.sr);
  }
  const blob = await blobOf(id);
  const long = (assetOf(id)?.dur ?? 0) > 1200;
  try { const p = await decodeStream(blob, long); if (p) return p; } catch { /* try the older way */ }
  return decodeWhole(blob);
}

/** The packs used last. Sounds beside each other in the list share one, so trying them out in turn loads it once. */
const packs = new Map<string, Promise<ArrayBuffer>>();
/** In the web version the first visit after an update still has the helper of the old one, which hands out what it has kept. In a pack of another length the sounds lie elsewhere, so that is asked for past it (sw.js). */
export async function fetchPack(file: string, size: number): Promise<ArrayBuffer> {
  for (const more of ['', `?${size}`]) { const b = await ownFile(`sounds/${file}.mp3${more}`); if (b.byteLength === size) return b; }
  throw new Error('a pack of another version');
}
function pack(file: string, size: number): Promise<ArrayBuffer> {
  const p = packs.get(file) ?? fetchPack(file, size);
  packs.delete(file);
  packs.set(file, p);
  p.catch(() => packs.delete(file));
  if (packs.size > 4) packs.delete(packs.keys().next().value!);
  return p;
}
/** Silence that MP3 puts in front: 576 samples from the encoder, 529 from the decoder. Most browsers take it away themselves. */
const MP3_LEAD = 1105;
async function loadRecorded(name: string): Promise<Pcm> {
  const s = (await soundLibrary()).sfx.find((x) => x.id === name);
  if (!s?.at) throw new Error('no such sound');
  const data = (await pack(s.at.file, s.at.size)).slice(s.at.from, s.at.from + s.at.bytes), b = await new OfflineAudioContext(2, 1, SR).decodeAudioData(data);
  const n = Math.min(b.length, Math.round(s.dur! * SR)), skip = b.length - n >= MP3_LEAD ? MP3_LEAD : 0, g = 10 ** (s.at.gain / 20);
  return finish(Array.from({ length: Math.min(2, b.numberOfChannels) }, (_, c) => { const x = b.getChannelData(c), y = new Int16Array(n); for (let i = 0; i < n; i++) y[i] = i16(x[i + skip] * g); return y; }), SR);
}

export function finish(ch: Int16Array[], sr: number): Pcm {
  const len = ch[0]?.length ?? 0;
  const pn = Math.ceil((len / sr) * 100), peaks = new Uint8Array(pn), ps = sr / 100;
  for (let i = 0; i < pn; i++) { let m = 0; for (const c of ch) for (let k = Math.floor(i * ps); k < Math.min(len, (i + 1) * ps); k += 2) { const v = Math.abs(c[k]); if (v > m) m = v; } peaks[i] = m >> 7; }
  const rn = Math.ceil((len / sr) * 20), rms = new Float32Array(rn), rs = sr / 20;
  for (let i = 0; i < rn; i++) { let most = 0; for (const c of ch) { let t = 0, n = 0; for (let k = Math.floor(i * rs); k < Math.min(len, (i + 1) * rs); k += 4) { const v = c[k] / 32768; t += v * v; n++; } most = Math.max(most, t / Math.max(1, n)); } rms[i] = Math.sqrt(most); }
  return { ch, sr, len, peaks, rms };
}

/** Decodes piece by piece. Needs WebCodecs audio, which Safari gained late, but for sound that is not packed, as in WAV: that is read here on every phone. */
async function decodeStream(blob: Blob, long: boolean): Promise<Pcm | null> {
  const input = openInput(blob);
  const track = await input.getPrimaryAudioTrack();
  if (!track || !(await within(10000, track.canDecode()))) return null;
  const dur = await track.computeDuration();
  const sr = long ? 24000 : SR, chans = long ? 1 : Math.min(2, await track.getNumberOfChannels());
  const n = Math.ceil(dur * sr) + 1;
  const ch = Array.from({ length: chans }, () => new Int16Array(n)), all = new Joined(ch, sr);
  for await (const { buffer, timestamp } of steadily(20000, new AudioBufferSink(track).buffers(), 'the sound decoder')) {
    const src = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
    all.add(chans === 1 ? [mono(src)] : src.length === 1 ? [src[0], src[0]] : pair(src), buffer.sampleRate, timestamp);
  }
  all.end();
  return finish(ch, sr);
}

async function decodeWhole(blob: Blob): Promise<Pcm> {
  // pull the sound out of big videos first, so the picture never has to be read into memory
  const film = blob.type.startsWith('video'), own = blob.size > 12e6 || film ? await extractAudio(blob).catch(() => null) : null, large = blob.size > 300e6;
  if (!own && large) throw new Error('a sound that cannot be taken out of a film this large'); // read as a whole, it would take the phone's memory, and the app with it
  const ctx = new OfflineAudioContext(2, 1, SR), read = (d: ArrayBuffer) => within(180000, ctx.decodeAudioData(d), 'the sound decoder'), whole = async () => read(await blob.arrayBuffer());
  // the sound of a video can begin later than its pictures, and the file made of it alone does not say so
  let late = Math.round((own?.late ?? 0) * SR);
  // iPhones before iOS 26 cannot open the kind of file that FLAC is put into, but they can read a song as it is
  const b = !own ? await whole() : await read(own.data).catch((e) => { if (film || large) throw e; late = 0; return whole(); });
  const ch = pair(Array.from({ length: b.numberOfChannels }, (_, i) => b.getChannelData(i))).map((s) => { const y = new Int16Array(late + s.length); for (let k = 0; k < s.length; k++) y[late + k] = i16(s[k]); return y; });
  return finish(ch, SR);
}

/**
 * Copies the sound track into its own small file without re-encoding, and without what the file says about place and phone. `late`: the second at which the
 * sound begins. With `gap` the file keeps the silence before it.
 */
export async function extractAudio(blob: Blob, gap = false): Promise<{ data: ArrayBuffer; late: number } | null> {
  const input = openInput(blob);
  const track = await input.getPrimaryAudioTrack();
  if (!track) return null;
  const codec = await track.getCodec(), late = Math.max(0, await track.getFirstTimestamp());
  const output = new Output({ format: codec === 'aac' || codec === 'mp3' ? new Mp4OutputFormat({ fastStart: 'in-memory' }) : new MkvOutputFormat(), target: new BufferTarget() });
  const conv = await Conversion.init({ input, output, video: { discard: true }, tags: {}, showWarnings: false, ...(gap && late && { trim: { start: 0 } }) });
  if (!conv.isValid) return null;
  await conv.execute();
  return output.target.buffer && { data: output.target.buffer, late };
}

/* ------------------------------------------------------------------ speed, voice, clean-up */

const done = new Map<string, Pcm>();
const doing = new Map<string, Promise<Pcm>>();

/* ------------------------------------------------------------------ memory */

/** Bytes of sound that may stay although nobody needs them now, for decoded files and for prepared pieces each. */
const ROOM = Math.min(8, (globalThis.navigator as { deviceMemory?: number } | undefined)?.deviceMemory ?? 4) * 20e6;
/** What is in use: by the open project, the player, a film in the making, a combined clip. That stays, however much it is. */
const users = new Map<unknown, { files: ReadonlySet<Id>; pieces: ReadonlySet<string> }>();
/** Keeps these sounds in memory for `who`, in place of what they held before. */
export function hold(who: unknown, list: Shape[], more: Iterable<Id> = []) {
  users.set(who, { files: new Set([...list.map((s) => s.asset), ...more]), pieces: new Set(list.filter(needsWork).map(keyOf)) });
  makeRoom();
}
export function release(who: unknown) { users.delete(who); }
/** Lets the oldest sounds go that nobody holds. The one that has just come stays, because somebody waits for it. */
function makeRoom(fresh = '') {
  for (const [all, what] of [[ready, 'files'], [done, 'pieces']] as const) {
    let sum = 0;
    for (const p of all.values()) sum += p.len * p.ch.length * 2;
    for (const [k, p] of all) {
      if (sum <= ROOM) break;
      if (k === fresh || [...users.values()].some((u) => u[what].has(k))) continue;
      all.delete(k);
      sum -= p.len * p.ch.length * 2;
    }
  }
}

/** Built-in music starts again when it ends, so it can lie under a video of any length. */
export const repeats = (id: Id) => id.startsWith('music:');
export interface Shape { asset: Id; in: number; dur: number; speed: number; curve?: [number, number][]; keepPitch: boolean; voice?: string; denoise?: number; clean?: 'voice'; pitch?: number; eq?: number[] }

/** Plain clips read straight from the decoded file; anything that changes the sound itself is prepared first, and music that begins again at another speed. */
export const needsWork = (s: Shape) => !!s.voice || !!s.denoise || !!s.pitch || !!s.eq?.some((v) => v) || ((s.keepPitch || repeats(s.asset)) && (s.speed !== 1 || !!s.curve?.length));
const keyOf = (s: Shape) => JSON.stringify([s.asset, +s.in.toFixed(3), +s.dur.toFixed(3), s.speed, s.curve, s.keepPitch, s.voice, s.denoise, s.denoise && s.clean, s.pitch, s.eq]);

/** Was tried, and cannot be heard. */
export const unheard = (s: Shape) => failed.has(s.asset) || (needsWork(s) && failed.has(keyOf(s)));
export const workNow = (s: Shape): Pcm | undefined => { const k = keyOf(s), p = done.get(k); if (p) { done.delete(k); done.set(k, p); } return p; };
/** What the worker prepares now. The others wait for it: a finger on a slider asks for dozens of pieces, and all but the last are not wanted any more when their turn comes. */
let turn: Promise<unknown> = Promise.resolve();
/** Whoever asks has to hold the sound (see `hold`), until it is there. */
export function ensureWork(s: Shape, span: number): Promise<Pcm> {
  const k = keyOf(s);
  const hit = done.get(k);
  if (hit) return Promise.resolve(hit);
  let j = doing.get(k);
  if (!j) {
    j = (async () => {
      const src = await ensurePcm(s.asset); // of a combined clip as well, whose own pieces have to get their turn
      const mine = turn.then(() => {
        if (![...users.values()].some((u) => u.pieces.has(k))) { doing.delete(k); throw new Cancelled(); } // at once, so that who asks anew does not get this one
        const again = repeats(s.asset), a = Math.max(0, Math.floor((s.in - 0.2) * src.sr)), b = Math.min(again ? 1e12 : src.len, Math.ceil((s.in + span + 0.2) * src.sr));
        const part = (c: Int16Array) => { if (b <= c.length) return c.slice(a, Math.max(a + 1, b)); const y = new Int16Array(Math.max(1, b - a)); for (let i = 0; i < y.length; i++) y[i] = c[(a + i) % c.length]; return y; };
        const job: ProcessJob = { ...s, ch: src.ch.map(part), sr: src.sr, offset: a / src.sr, outSr: SR };
        return call<{ ch: Int16Array[]; sr: number; gain: number }>({ op: 'process', job }, job.ch[0].length / src.sr, job.ch.map((c) => c.buffer));
      });
      turn = mine.catch(() => {});
      const r = await mine, p = { ...finish(r.ch, r.sr), gain: r.gain };
      done.set(k, p);
      failed.delete(k);
      makeRoom(k);
      doing.delete(k);
      pcmVersion.value++;
      return p;
    })().catch((e) => { if (!(e instanceof Cancelled)) { doing.delete(k); failed.add(k); pcmVersion.value++; } throw e; });
    doing.set(k, j);
  }
  return j;
}
