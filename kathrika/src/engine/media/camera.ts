/** The phone's camera: opening it, asking what it can do, and getting proper files out of it. */
import { ALL_FORMATS, BlobSource, Conversion, Input, Mp4OutputFormat, Output, WebMOutputFormat } from 'mediabunny';
import { blobTarget } from '../export/blobTarget';

export interface Camera {
  stream: MediaStream;
  front: boolean;
  /** False when the microphone was refused or is missing. */
  sound: boolean;
  zoom?: { min: number; max: number; step: number };
  torch: boolean;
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
  return { stream, sound, front: track.getSettings().facingMode ? track.getSettings().facingMode === 'user' : front, torch: !!caps.torch, zoom: z && z.max > z.min ? { min: z.min, max: Math.min(z.max, 10), step: z.step || 0.1 } : undefined };
}
export function closeCamera(c: Camera | null) {
  c?.stream.getTracks().forEach((t) => t.stop());
  const nav = navigator as Session;
  if (nav.audioSession) nav.audioSession.type = 'playback';
}
export const setLens = (c: Camera, o: { zoom?: number; torch?: boolean }) => c.stream.getVideoTracks()[0].applyConstraints({ advanced: [o as MediaTrackConstraintSet] }).then(() => true, () => false);

/** H.264 first: phones have a chip for it, so nothing stutters. */
const TYPES = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E,opus', 'video/mp4', 'video/webm;codecs=h264,opus', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];

/** Starts filming. `stop` gives the finished file. */
export function film(c: Camera): { stop(): Promise<Blob>; drop(): void } {
  const type = TYPES.find((t) => MediaRecorder.isTypeSupported(t)), s = c.stream.getVideoTracks()[0].getSettings(), px = (s.width ?? 1280) * (s.height ?? 720);
  const rec = new MediaRecorder(c.stream, { mimeType: type, videoBitsPerSecond: Math.round(Math.max(5e6, px * 6.5)), audioBitsPerSecond: 160000 }), parts: Blob[] = [];
  rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
  rec.start(1000);
  const file = () => new Blob(parts, { type: (rec.mimeType || type || 'video/webm').split(';')[0] });
  return {
    stop: () => new Promise((ok) => { const end = () => void mend(file()).then(ok); rec.onstop = end; if (rec.state === 'inactive') end(); else rec.stop(); }),
    drop: () => { rec.onstop = null; try { rec.stop(); } catch { /* already stopped */ } },
  };
}

/** Recorders leave out the length and the index, so players cannot jump around. The same pictures and sound go into a complete file here. */
export async function mend(b: Blob): Promise<Blob> {
  const input = new Input({ source: new BlobSource(b), formats: ALL_FORMATS });
  try {
    const v = await input.getPrimaryVideoTrack(), mp4 = v?.codec === 'avc' || v?.codec === 'hevc', to = blobTarget();
    const output = new Output({ format: mp4 ? new Mp4OutputFormat({ fastStart: false }) : new WebMOutputFormat(), target: to.target });
    const c = await Conversion.init({ input, output, tracks: 'primary', copy: { mode: 'forced', shiftTolerance: Infinity } });
    if (!v || !c.isValid || !c.utilizedTracks.some((t) => t.type === 'video')) return b;
    await c.execute();
    return to.blob(mp4 ? 'video/mp4' : 'video/webm');
  } catch (e) { console.warn('recording kept as it is', e); return b; } finally { input.dispose(); }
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
