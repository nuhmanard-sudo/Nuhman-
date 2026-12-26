/** The phone's camera: opening it, asking what it can do, and getting proper files out of it. */
import { ALL_FORMATS, BlobSource, Conversion, Input, Mp4OutputFormat, Output, WebMOutputFormat } from 'mediabunny';
import { microphone } from '../audio/session';
import { blobTarget } from '../export/blobTarget';
import { filmFile, filmName, letGo, liesIn, noteTake, rules, sinkFor, twice, type FilmFile } from '../export/filmFile';
import { levelOf } from '../export/ways';
import { lit, NoRoom, within } from '../stop';

export interface Camera {
  stream: MediaStream;
  front: boolean;
  /** False when the microphone was refused or is missing. */
  sound: boolean;
  zoom?: { min: number; max: number; step: number };
  torch: boolean;
  /** What a recorder is asked to write, the likeliest to work first. */
  kinds: string[];
  filming?: boolean;
  endTrial?(): void;
  /** The microphone is no longer needed. */
  free(): void;
}
type Caps = MediaTrackCapabilities & { zoom?: { min: number; max: number; step?: number }; torch?: boolean };

export const canFilm = () => !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined';

/** `short` is the wished number of pixels on the short side. Cameras give the nearest they have. */
export async function openCamera(front: boolean, short: number): Promise<Camera> {
  const video: MediaTrackConstraints = { facingMode: { ideal: front ? 'user' : 'environment' }, width: { ideal: Math.round((short * 16) / 9) }, height: { ideal: short }, frameRate: { ideal: 30 } };
  const free = microphone(), ask = (o: MediaStreamConstraints) => navigator.mediaDevices.getUserMedia(o);
  let sound = true;
  const stream = await ask({ video, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true } }).catch((e: Error) => {
    if (e.name === 'AbortError') throw e;
    sound = false; return ask({ video }); // perhaps only the microphone is missing or refused: pictures without sound are better than none
  }).catch((e) => { free(); throw e; });
  const track = stream.getVideoTracks()[0], caps = (track.getCapabilities?.() ?? {}) as Caps, z = caps.zoom;
  const c: Camera = { stream, sound, free, front: track.getSettings().facingMode ? track.getSettings().facingMode === 'user' : front, torch: !!caps.torch, zoom: z && z.max > z.min ? { min: z.min, max: Math.min(z.max, 10), step: z.step || 0.1 } : undefined, kinds: await kindsFor(stream) };
  void tryKinds(c);
  return c;
}
export function closeCamera(c: Camera | null) { c?.stream.getTracks().forEach((t) => t.stop()); c?.free(); }
export const setLens = (c: Camera, o: { zoom?: number; torch?: boolean }) => c.stream.getVideoTracks()[0].applyConstraints({ advanced: [o as MediaTrackConstraintSet] }).then(() => true, () => false);

/** What a recorder can be asked to write. H.264 first: phones have a chip for it, so nothing stutters. `avc` is the profile that this chip has to know. */
const KINDS: readonly { type: string; avc?: string }[] = [
  { type: 'video/mp4;codecs=avc1.640028,mp4a.40.2', avc: '6400' }, { type: 'video/mp4;codecs=avc1.4D0028,mp4a.40.2', avc: '4d00' }, { type: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', avc: '42e0' },
  { type: 'video/mp4;codecs=avc1.42E01E,opus', avc: '42e0' }, { type: 'video/mp4' }, { type: 'video/webm;codecs=h264,opus', avc: '42e0' }, { type: 'video/webm;codecs=vp9,opus' }, { type: 'video/webm;codecs=vp8,opus' }, { type: 'video/webm' },
];
/** iPhones write what they say they can write. */
const apple = () => /Apple/.test(navigator.vendor);
/** The kind that has written a film on this phone before, for each size of the picture. */
const PROVEN = 'kathrika.film', good: Record<string, string> = (() => { try { return JSON.parse(localStorage.getItem(PROVEN) ?? '{}') as Record<string, string>; } catch { return {}; } })();
const sizeOf = (s: MediaStream) => String(Math.min(...measure(s).slice(0, 2)));
const proven = (s: MediaStream) => good[sizeOf(s)] ?? '';
function prove(s: MediaStream, type: string) { if (proven(s) === type) return; good[sizeOf(s)] = type; try { localStorage.setItem(PROVEN, JSON.stringify(good)); } catch { /* then it is tried again next time */ } }

/** The size of the picture and the bits a second for it. */
function measure(stream: MediaStream): [w: number, h: number, bits: number] {
  const { width: w = 1280, height: h = 720 } = stream.getVideoTracks()[0].getSettings();
  return [w, h, Math.round(Math.max(5e6, w * h * 6.5))];
}
const recorder = (stream: MediaStream, mimeType: string) => new MediaRecorder(stream, { mimeType, videoBitsPerSecond: measure(stream)[2], audioBitsPerSecond: 160000 });

/** The kinds of film for this picture, the likeliest first. A browser says yes to kinds of H.264 that the phone's chip does not know, and then writes nothing. */
async function kindsFor(stream: MediaStream): Promise<string[]> {
  const list = KINDS.filter((k) => MediaRecorder.isTypeSupported(k.type)), [width, height, bitrate] = measure(stream), level = levelOf(width, height, 30, bitrate);
  const no = typeof VideoEncoder === 'undefined' ? [] : await Promise.all(list.map((k) => !!k.avc && within(5000, VideoEncoder.isConfigSupported({ codec: `avc1.${k.avc}${level}`, width, height, bitrate, framerate: 30 })).then((r) => !r.supported, () => true)));
  return [...list.filter((_, i) => !no[i]), ...list.filter((_, i) => no[i])].map((k) => k.type).sort((x, y) => +(y === proven(stream)) - +(x === proven(stream)));
}
/** Films a moment that nobody sees until something has been written, so that the first real recording is not the one that fails. */
async function tryKinds(c: Camera) {
  if (apple()) return;
  while (c.kinds.length > 1 && c.kinds[0] !== proven(c.stream) && !c.filming && c.stream.active) {
    const type = c.kinds[0];
    const wrote = await new Promise<boolean>((say) => {
      let r: MediaRecorder;
      try { r = recorder(c.stream, type); } catch { return say(false); }
      const end = (v: boolean) => { clearTimeout(late); c.endTrial = undefined; r.ondataavailable = r.onerror = null; try { r.stop(); } catch { /* it has stopped by itself */ } say(v); };
      const late = setTimeout(() => end(false), 4000);
      r.ondataavailable = (e) => { if (e.data.size) end(true); };
      r.onerror = () => end(false);
      c.endTrial = () => end(false);
      try { r.start(400); } catch { end(false); }
    });
    if (wrote) prove(c.stream, type);
    else if (!c.filming && c.stream.active && !document.hidden) c.kinds = c.kinds.slice(1); // behind another app nothing is written, and that says nothing about the kind
    else return;
  }
}

/** What a recorder gives, second by second. A short recording stays in memory. A longer one goes into a file, so that its length is only a question of the room on the phone, and it is still there when the phone closes the app. */
export class Roll {
  private parts: Blob[] = []; private size = 0; private at = 0; private shut = false; private file?: FilmFile | null; private line = Promise.resolve();
  /** `full` is called when the room runs out. What is there by then stays. */
  constructor(private full: () => void = () => {}, private type = 'video/mp4') {}
  get empty() { return !this.size; }
  add(b: Blob) { this.parts.push(b); this.size += b.size; if (this.size > rules.from) this.line = this.line.then(() => this.pour()); }
  private async pour() {
    if (this.file === undefined && (this.file = await filmFile({ again: true }))) await noteTake(this.file.name, this.type);
    while (this.file && !this.shut && this.parts.length) try {
      const b = this.parts[0];
      await this.file.write(new Uint8Array(await b.arrayBuffer()), this.at);
      this.at += b.size; this.parts.shift();
    } catch (e) { this.shut = true; if (e instanceof NoRoom) this.full(); } // what comes from now on stays in memory
  }
  /** All of it, in one piece. */
  async end(type: string): Promise<Blob> {
    await this.line;
    if (!this.at) { this.drop(); return new Blob(this.parts, { type }); }
    return liesIn(new Blob([await this.file!.blob(type, this.at), ...this.parts], { type }), this.file!);
  }
  drop() { void this.line.then(() => this.file?.drop()); }
}

interface Take { type: string; r: MediaRecorder; roll: Roll; over: Promise<void> }

/** Starts filming. `stop` gives the finished file. Until this phone has written a film of this kind, a second recorder runs along that writes a plainer one: so nothing is lost when
 *  nothing comes from the first. `halt` is called when it cannot go on: the phone is full, or the recorder has broken off. What is there by then stays, and `stop` gives it. */
export function film(c: Camera, halt: (why: 'full' | 'cut') => void = () => {}): { stop(): Promise<Blob>; drop(): void } {
  let main!: Take, spare: Take | undefined, watch = 0, done = false;
  const began = performance.now();
  const away = (t?: Take) => { if (!t) return; t.r.ondataavailable = t.r.onerror = null; try { t.r.stop(); } catch { /* it has stopped by itself */ } t.roll.drop(); };
  const alone = () => { away(spare); spare = undefined; }, without = (t: Take) => { if (c.kinds.length > 1) c.kinds = c.kinds.filter((k) => k !== t.type); };
  const begin = (type: string): Take => {
    const r = recorder(c.stream, type), roll = new Roll(() => halt('full'), type.split(';')[0]), t: Take = { type, r, roll, over: new Promise((ok) => { r.onstop = () => { ok(); if (t === main && !done) { if (roll.empty) next(); else halt('cut'); } }; }) };
    r.ondataavailable = (e) => { if (e.data.size) { roll.add(e.data); if (t === main) alone(); } };
    r.onerror = () => { if (t === main) next(); else if (t === spare) alone(); };
    r.start(1000);
    return t;
  };
  const wait = () => { clearTimeout(watch); watch = window.setTimeout(next, 3500); };
  const start = () => {
    for (;;) try { main = begin(c.kinds[0]); break; } catch (e) { if (c.kinds.length < 2) throw e; c.kinds = c.kinds.slice(1); }
    const plain = main.type === proven(c.stream) || apple() ? undefined : (c.kinds.find((k, i) => i && /vp8/.test(k)) ?? c.kinds[1]);
    if (plain && !spare) try { spare = begin(plain); } catch { /* then without one */ }
    wait();
  };
  /** Nothing has come from the first recorder. */
  const next = () => {
    if (!main.roll.empty || done || c.kinds.length < 2) return;
    console.warn('nothing was filmed as', main.type);
    without(main); away(main);
    if (spare) { main = spare; spare = undefined; wait(); } else start();
  };
  c.filming = true;
  c.endTrial?.();
  start();
  return {
    async stop() {
      done = true; clearTimeout(watch);
      const all = spare ? [main, spare] : [main];
      await Promise.all(all.map((t) => { const on = t.r.state !== 'inactive'; if (on) t.r.stop(); return within(on ? 8000 : 1000, t.over).catch(() => {}); }));
      c.filming = false;
      const take = all.find((t) => !t.roll.empty);
      for (const t of all) if (t !== take) away(t);
      // the next recording is not lost as well. But two quick taps say nothing about a recorder: hardly any has written something by then, and the good one of this phone would be given up for a plainer one
      if (!take) { if (performance.now() - began > 1500) without(main); else void tryKinds(c); throw new Error(`nothing was filmed as ${main.type}`); }
      if (take.type === c.kinds[0]) prove(c.stream, take.type); else void tryKinds(c);
      return mend(await take.roll.end((take.r.mimeType || take.type).split(';')[0]));
    },
    drop() { done = true; c.filming = false; clearTimeout(watch); away(main); alone(); },
  };
}

/** Recorders leave out the length and the index, so players cannot jump around. The same pictures and sound go into a complete file here. */
export async function mend(b: Blob): Promise<Blob> {
  try {
    const whole = await twice(() => repack(b)), name = filmName(whole);
    if (whole === b) return b;
    if (name) await noteTake(name, whole.type);
    void letGo(b);
    return whole;
  } catch (e) { console.warn('recording kept as it is', e); return b; }
}
async function repack(b: Blob): Promise<Blob> {
  const input = new Input({ source: new BlobSource(b), formats: ALL_FORMATS }), to = (await sinkFor(b.size)) ?? blobTarget();
  try {
    const v = await input.getPrimaryVideoTrack(), mp4 = v?.codec === 'avc' || v?.codec === 'hevc';
    const output = new Output({ format: mp4 ? new Mp4OutputFormat({ fastStart: false }) : new WebMOutputFormat(), target: to.target });
    const c = await Conversion.init({ input, output, tracks: 'primary', copy: { mode: 'forced', shiftTolerance: Infinity } });
    if (!v || !c.isValid || !c.utilizedTracks.some((t) => t.type === 'video')) { await to.drop(); return b; }
    await c.execute();
    return await to.blob(mp4 ? 'video/mp4' : 'video/webm');
  } catch (e) { await to.drop(); throw e; } finally { input.dispose(); }
}

/** One photo, as large as the camera can. */
export async function snap(c: Camera, video: HTMLVideoElement): Promise<Blob> {
  const IC = (window as { ImageCapture?: new (t: MediaStreamTrack) => { takePhoto(): Promise<Blob> } }).ImageCapture;
  if (IC) { try { const b = await Promise.race([new IC(c.stream.getVideoTracks()[0]).takePhoto(), new Promise<null>((ok) => setTimeout(() => ok(null), 4000))]); if (b?.size) return b; } catch { /* the picture on the screen will do */ } }
  return lit(() => {
    const cv = document.createElement('canvas');
    cv.width = video.videoWidth; cv.height = video.videoHeight;
    cv.getContext('2d')!.drawImage(video, 0, 0);
    return new Promise<Blob>((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error('photo'))), 'image/jpeg', 0.95));
  }, undefined, 0);
}
