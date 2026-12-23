/** The phone's camera: opening it, asking what it can do, and getting proper files out of it. */
import { ALL_FORMATS, BlobSource, Conversion, Input, Mp4OutputFormat, Output, WebMOutputFormat } from 'mediabunny';
import { blobTarget } from '../export/blobTarget';
import { filmFile, letGo, liesIn, rules, sinkFor, twice, type FilmFile } from '../export/filmFile';
import { levelOf } from '../export/ways';
import { NoRoom, within } from '../stop';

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
}
type Caps = MediaTrackCapabilities & { zoom?: { min: number; max: number; step?: number }; torch?: boolean };
type Session = Navigator & { audioSession?: { type: string } };

export const canFilm = () => !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined';

/** `short` is the wished number of pixels on the short side. Cameras give the nearest they have. */
export async function openCamera(front: boolean, short: number): Promise<Camera> {
  const video: MediaTrackConstraints = { facingMode: { ideal: front ? 'user' : 'environment' }, width: { ideal: Math.round((short * 16) / 9) }, height: { ideal: short }, frameRate: { ideal: 30 } };
  const nav = navigator as Session;
  if (nav.audioSession) nav.audioSession.type = 'play-and-record';
  let stream: MediaStream, sound = true;
  try { stream = await navigator.mediaDevices.getUserMedia({ video, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true } }); }
  catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    // perhaps only the microphone is missing or refused: pictures without sound are better than none
    stream = await navigator.mediaDevices.getUserMedia({ video }); sound = false;
  }
  const track = stream.getVideoTracks()[0], caps = (track.getCapabilities?.() ?? {}) as Caps, z = caps.zoom;
  const c: Camera = { stream, sound, front: track.getSettings().facingMode ? track.getSettings().facingMode === 'user' : front, torch: !!caps.torch, zoom: z && z.max > z.min ? { min: z.min, max: Math.min(z.max, 10), step: z.step || 0.1 } : undefined, kinds: await kindsFor(stream) };
  if (!/Apple/.test(navigator.vendor)) void prove(c); // iPhones do what they say
  return c;
}
export function closeCamera(c: Camera | null) {
  c?.stream.getTracks().forEach((t) => t.stop());
  const nav = navigator as Session;
  if (nav.audioSession) nav.audioSession.type = 'playback';
}
export const setLens = (c: Camera, o: { zoom?: number; torch?: boolean }) => c.stream.getVideoTracks()[0].applyConstraints({ advanced: [o as MediaTrackConstraintSet] }).then(() => true, () => false);

/** What a recorder can be asked to write. H.264 first: phones have a chip for it, so nothing stutters. `avc` is the profile that this chip has to know. */
const KINDS: readonly { type: string; avc?: string }[] = [
  { type: 'video/mp4;codecs=avc1.640028,mp4a.40.2', avc: '6400' }, { type: 'video/mp4;codecs=avc1.4D0028,mp4a.40.2', avc: '4d00' }, { type: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', avc: '42e0' },
  { type: 'video/mp4;codecs=avc1.42E01E,opus', avc: '42e0' }, { type: 'video/mp4' }, { type: 'video/webm;codecs=h264,opus', avc: '42e0' }, { type: 'video/webm;codecs=vp9,opus' }, { type: 'video/webm;codecs=vp8,opus' }, { type: 'video/webm' },
];
/** The kind that has written a film on this phone before. */
let proven = '';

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
  return [...list.filter((_, i) => !no[i]), ...list.filter((_, i) => no[i])].map((k) => k.type).sort((x, y) => +(y === proven) - +(x === proven));
}
/** Films a moment that nobody sees until something has been written, so that the first real recording is not the one that fails. */
async function prove(c: Camera) {
  while (c.kinds.length > 1 && c.kinds[0] !== proven && !c.filming) {
    const type = c.kinds[0];
    const good = await new Promise<boolean>((say) => {
      let r: MediaRecorder;
      try { r = recorder(c.stream, type); } catch { return say(false); }
      const end = (v: boolean) => { clearTimeout(late); c.endTrial = undefined; r.ondataavailable = r.onerror = null; try { r.stop(); } catch { /* it has stopped by itself */ } say(v); };
      const late = setTimeout(() => end(false), 4000);
      r.ondataavailable = (e) => { if (e.data.size) end(true); };
      r.onerror = () => end(false);
      c.endTrial = () => end(false);
      try { r.start(400); } catch { end(false); }
    });
    if (good) proven = type;
    else if (!c.filming && c.stream.active) c.kinds = c.kinds.slice(1);
    else return;
  }
}

/** What a recorder gives, second by second. A short recording stays in memory. A longer one goes into a file, so that its length is only a question of the room on the phone. */
export class Roll {
  private parts: Blob[] = []; private size = 0; private at = 0; private shut = false; private file?: FilmFile | null; private line = Promise.resolve();
  /** `full` is called when the room runs out. What is there by then stays. */
  constructor(private full: () => void = () => {}) {}
  get empty() { return !this.size; }
  add(b: Blob) { this.parts.push(b); this.size += b.size; if (this.size > rules.from) this.line = this.line.then(() => this.pour()); }
  private async pour() {
    if (this.file === undefined) this.file = await filmFile({ again: true });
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
    return liesIn(new Blob([(await this.file!.blob(type)).slice(0, this.at), ...this.parts], { type }), this.file!.drop);
  }
  drop() { void this.line.then(() => this.file?.drop()); }
}

/** Starts filming. `stop` gives the finished file. When nothing at all comes from the recorder, the next kind of film takes over. `full` is called when there is no room for more. */
export function film(c: Camera, full?: () => void): { stop(): Promise<Blob>; drop(): void } {
  let rec: MediaRecorder | undefined, roll = new Roll(), watch = 0, ended: (() => void) | undefined;
  const start = () => {
    clearTimeout(watch);
    for (;;) {
      const type = c.kinds[0], mine = new Roll(full);
      try {
        const r = recorder(c.stream, type), next = () => { if (r !== rec || !mine.empty || ended || c.kinds.length < 2) return; console.warn('nothing was filmed as', type); c.kinds = c.kinds.slice(1); r.onstop = null; try { r.stop(); } catch { /* it has stopped by itself */ } start(); };
        r.ondataavailable = (e) => { if (e.data.size) mine.add(e.data); };
        r.onerror = next;
        r.onstop = () => { if (r === rec) ended?.(); };
        r.start(1000);
        rec = r; roll = mine; watch = window.setTimeout(next, 3500);
        return;
      } catch (e) { if (c.kinds.length < 2) throw e; c.kinds = c.kinds.slice(1); }
    }
  };
  c.filming = true;
  c.endTrial?.();
  start();
  return {
    stop: () => new Promise((ok, no) => {
      ended = () => {
        c.filming = false;
        const type = rec!.mimeType || c.kinds[0];
        if (!roll.empty) { proven = c.kinds[0]; void roll.end(type.split(';')[0]).then(mend).then(ok, no); return; }
        if (c.kinds.length > 1) c.kinds = c.kinds.slice(1); // the next recording is not lost as well
        no(new Error(`nothing was filmed as ${type}`));
      };
      clearTimeout(watch);
      if (rec!.state === 'inactive') ended(); else rec!.stop();
    }),
    drop: () => { c.filming = false; clearTimeout(watch); rec!.onstop = null; try { rec!.stop(); } catch { /* already stopped */ } roll.drop(); },
  };
}

/** Recorders leave out the length and the index, so players cannot jump around. The same pictures and sound go into a complete file here. */
export async function mend(b: Blob): Promise<Blob> {
  try { const whole = await twice(() => repack(b)); if (whole !== b) void letGo(b); return whole; } catch (e) { console.warn('recording kept as it is', e); return b; }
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
  const cv = document.createElement('canvas');
  cv.width = video.videoWidth; cv.height = video.videoHeight;
  cv.getContext('2d')!.drawImage(video, 0, 0);
  return new Promise((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error('photo'))), 'image/jpeg', 0.95));
}
