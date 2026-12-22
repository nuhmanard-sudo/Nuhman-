/** Media library: imported files, plus built-in scenes, colours, sounds and music addressed by id. */
import { signal } from '@preact/signals';
import { ALL_FORMATS, BlobSource, CanvasSink, Input } from 'mediabunny';
import { db } from '@/lib/db';
import { uid, type Id, type MediaItem } from '../model';
import { within } from '../stop';
import { parseCube, type LutData } from '../color/lut';
import { sceneById } from '@/data';
import { readLoop, type Loop } from './loops';

export type AssetKind = 'video' | 'image' | 'audio' | 'scene' | 'lut';
export interface Asset {
  id: Id; kind: AssetKind; name: string; mime: string; size: number;
  w: number; h: number; dur: number;
  fps?: number;
  /** Length of one round of a picture that moves, such as a GIF. */
  loop?: number;
  /** Video with sound. */
  audio?: boolean;
  created: number;
  /** Small cover as a data URL. */
  thumb?: string;
  /** Imported file could not be stored, so it is gone after closing the app. */
  temp?: boolean;
  /** Made by playing part of another file backwards. */
  rev?: { of: Id; from: number; to: number };
  /** What it was filmed with. Clips made from it start with this. */
  look?: Look;
}
export type Look = Pick<MediaItem, 'filter' | 'fx' | 'crop'>;

export const assets = signal<ReadonlyMap<Id, Asset>>(new Map());
const blobs = new Map<Id, Blob>();
const urls = new Map<Id, string>();
const bitmaps = new Map<Id, ImageBitmap | HTMLImageElement>();
const luts = new Map<Id, LutData>();
const loops = new Map<Id, Loop>();

const setAsset = (a: Asset) => { const m = new Map(assets.peek()); m.set(a.id, a); assets.value = m; };

export async function loadAssets(): Promise<void> {
  const list = await db.all<Asset>('assets').catch(() => []);
  const m = new Map(assets.peek());
  for (const a of list) if (!m.has(a.id)) m.set(a.id, a);
  assets.value = m;
}

/** Names and lengths of built-in sounds, filled in when the sound library loads. */
export const builtinSounds = new Map<Id, { name: string; ml?: string; dur: number }>();

export function assetOf(id: Id): Asset | undefined {
  const real = assets.value.get(id);
  if (real) return real;
  const [scheme, rest] = [id.slice(0, id.indexOf(':')), id.slice(id.indexOf(':') + 1)];
  const base = { id, mime: '', size: 0, w: 1080, h: 1920, created: 0 };
  if (scheme === 'scene') { const s = sceneById(rest.split('?')[0]); return s && { ...base, kind: 'scene', name: s.name, dur: 0 }; }
  if (scheme === 'color') return { ...base, kind: 'scene', name: rest, dur: 0 };
  if (scheme === 'comp') { const [dur, size, sound] = rest.split(':'), [w, h] = size.split('x').map(Number); return { ...base, kind: 'video', name: '', w, h, dur: +dur, audio: sound === 'a' }; }
  if (scheme === 'sfx' || scheme === 'music') { const s = builtinSounds.get(id); return { ...base, kind: 'audio', name: s?.name ?? rest, dur: s?.dur ?? 1 }; }
  return undefined;
}
/** Still pictures and scenes can be any length on the timeline. */
export const isStill = (a: Asset | undefined) => !a || a.kind === 'image' || a.kind === 'scene';
/** Any length too, but something happens in them: they can be fast or slow, and a cut carries on where the first part stopped. */
export const isLoop = (id: Id) => id.startsWith('scene:') || !!assetOf(id)?.loop;

export async function blobOf(id: Id): Promise<Blob> {
  let b = blobs.get(id);
  if (!b) {
    b = await db.get<Blob>('blobs', id);
    if (!b) throw new Error('missing-file');
    blobs.set(id, b);
  }
  return b;
}
export async function urlOf(id: Id): Promise<string> {
  let u = urls.get(id);
  if (!u) { u = URL.createObjectURL(await blobOf(id)); urls.set(id, u); }
  return u;
}
export const urlNow = (id: Id) => urls.get(id);

const EXT: [RegExp, AssetKind][] = [
  [/\.(mp4|m4v|mov|webm|mkv|3gp|3g2|avi|ts|mts|ogv)$/i, 'video'], [/\.(jpe?g|png|webp|avif|heic|heif|bmp|gif|svg)$/i, 'image'],
  [/\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|amr|caf|wma)$/i, 'audio'], [/\.(cube)$/i, 'lut'],
];
export function kindOf(f: Blob, name: string): AssetKind | null {
  for (const [re, k] of EXT) if (re.test(name)) return k;
  const t = f.type.split('/')[0];
  return t === 'video' || t === 'image' || t === 'audio' ? t : null;
}

export class ImportError extends Error { constructor(readonly code: 'unknown' | 'unreadable' | 'heic' | 'codec', readonly file: string) { super(code); } }

/** Reads a file into the library. Storing the copy continues in the background. `extra` is added to what is found out about the file. As a function it is asked once size and length are known. */
export async function importFile(file: Blob, name = (file as File).name ?? 'file', extra: Partial<Asset> | ((a: Asset) => Partial<Asset>) = {}): Promise<Asset> {
  const kind = kindOf(file, name);
  if (!kind) throw new ImportError('unknown', name);
  if (!file.size) throw new ImportError('unreadable', name);
  const id = uid('x');
  const base: Asset = { id, kind, name: name.replace(/\.\w{2,5}$/, ''), mime: file.type, size: file.size, w: 0, h: 0, dur: 0, created: Date.now(), ...(typeof extra === 'object' ? extra : {}) };
  blobs.set(id, file);
  let a: Asset;
  try {
    if (kind === 'image') a = { ...base, ...(await probeImage(id, file, name)) };
    else if (kind === 'video') a = { ...base, ...(await probeVideo(id, file)) };
    else if (kind === 'audio') a = { ...base, ...(await probeAudio(id, file)) };
    else { luts.set(id, parseCube(await file.text())); a = base; }
  } catch (e) {
    blobs.delete(id);
    if (e instanceof ImportError) throw e;
    throw new ImportError(/\.hei[cf]$/i.test(name) ? 'heic' : 'unreadable', name);
  }
  if (typeof extra === 'function') a = { ...a, ...extra(a) };
  setAsset(a);
  void store(a, file);
  return a;
}

async function store(a: Asset, file: Blob) {
  try {
    await db.put('blobs', a.id, file);
    await db.put('assets', a.id, a);
  } catch { setAsset({ ...a, temp: true }); }
}

/** Takes in a file that is described already, from a backup. */
export async function putAsset(a: Asset, file: Blob) {
  const n: Asset = { ...a, temp: undefined };
  try { await db.put('blobs', a.id, file); await db.put('assets', a.id, n); setAsset(n); } catch { blobs.set(a.id, file); setAsset({ ...a, temp: true }); }
}

export async function deleteAsset(id: Id) {
  const m = new Map(assets.peek());
  m.delete(id);
  assets.value = m;
  const u = urls.get(id);
  if (u) URL.revokeObjectURL(u);
  for (const c of [urls, blobs, bitmaps, luts, loops, strips]) c.delete(id);
  await Promise.all([db.del('assets', id), db.del('blobs', id)]).catch(() => {});
}

const MAX_SIDE = 4096;
async function decodeImage(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if (file.type !== 'image/svg+xml') {
    try {
      const b = await createImageBitmap(file, { imageOrientation: 'from-image' });
      const k = MAX_SIDE / Math.max(b.width, b.height);
      if (k >= 1) return b;
      const small = await createImageBitmap(b, { resizeWidth: Math.round(b.width * k), resizeHeight: Math.round(b.height * k), resizeQuality: 'high' });
      b.close();
      return small;
    } catch { /* Safari decodes some formats only through <img> */ }
  }
  const img = new Image();
  img.src = URL.createObjectURL(file);
  await img.decode();
  if (!img.naturalWidth) throw new Error('image');
  return img;
}
const sizeOf = (b: ImageBitmap | HTMLImageElement) => ('naturalWidth' in b ? [b.naturalWidth, b.naturalHeight] : [b.width, b.height]);

async function probeImage(id: Id, file: Blob, name: string): Promise<Partial<Asset>> {
  let b: ImageBitmap | HTMLImageElement;
  try { b = await decodeImage(file); } catch { throw new ImportError(/\.hei[cf]$/i.test(name) || /hei[cf]/.test(file.type) ? 'heic' : 'unreadable', name); }
  bitmaps.set(id, b);
  const [w, h] = sizeOf(b), l = await readLoop(file);
  if (l) loops.set(id, l);
  return { w, h, thumb: cover(b, w, h), loop: l?.dur };
}

function cover(src: CanvasImageSource, w: number, h: number, size = 200): string {
  const k = size / Math.min(w, h) , c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(Math.min(w * k, size * 2))); c.height = Math.max(1, Math.round(Math.min(h * k, size * 2)));
  const x = c.getContext('2d')!;
  x.drawImage(src, 0, 0, c.width, c.height);
  // logos and stickers keep their see-through ground
  const d = x.getImageData(0, 0, c.width, c.height).data;
  let clear = false;
  for (let i = 3; i < d.length && !clear; i += 4) clear = d[i] < 240;
  return c.toDataURL(clear ? 'image/webp' : 'image/jpeg', clear ? 0.8 : 0.72);
}

export function openInput(file: Blob) { return new Input({ source: new BlobSource(file), formats: ALL_FORMATS }); }

async function probeVideo(id: Id, file: Blob): Promise<Partial<Asset>> {
  try {
    const input = openInput(file);
    const v = await input.getPrimaryVideoTrack();
    if (v) {
      const [w, h, dur, a, ok] = await Promise.all([v.getDisplayWidth(), v.getDisplayHeight(), input.computeDuration(), input.getPrimaryAudioTrack(), v.canDecode().catch(() => false)]);
      let fps: number | undefined, thumb: string | undefined;
      if (ok) {
        fps = await v.computeFrameRateMetrics({ limit: 120 } as never).then((m) => (m as { averageFrameRate?: number }).averageFrameRate).catch(() => undefined);
        const k = 200 / Math.min(w, h);
        // Some phones have a decoder that never answers. Then the phone's own player is asked below.
        const c = await within(8000, new CanvasSink(v, { width: Math.round(w * k), height: Math.round(h * k), fit: 'fill' }).getCanvas(Math.max(await v.getFirstTimestamp(), Math.min(0.6, dur * 0.2)))).catch(() => null);
        if (c) { const cv = document.createElement('canvas'); cv.width = c.canvas.width; cv.height = c.canvas.height; cv.getContext('2d')!.drawImage(c.canvas, 0, 0); thumb = cv.toDataURL('image/jpeg', 0.72); }
      }
      if (thumb && dur > 0) return { w, h, dur, fps, audio: !!a, thumb };
      const el = await probeElement(id);
      return { w: el.w, h: el.h, dur: el.dur || dur, fps, audio: !!a, thumb: el.thumb };
    }
    if (await input.getPrimaryAudioTrack()) return { ...(await probeAudio(id, file)), kind: 'audio' };
  } catch { /* fall through to the browser's own player */ }
  return { ...(await probeElement(id)), audio: true };
}

/** For files only the browser's own player understands. */
async function probeElement(id: Id): Promise<{ w: number; h: number; dur: number; thumb: string }> {
  const el = await videoElement(id);
  await seekTo(el, Math.min(0.5, (el.duration || 1) * 0.2));
  const w = el.videoWidth, h = el.videoHeight;
  if (!w) throw new Error('video');
  const r = { w, h, dur: Number.isFinite(el.duration) ? el.duration : 0, thumb: cover(el, w, h) };
  el.removeAttribute('src'); el.load();
  return r;
}

export async function videoElement(id: Id): Promise<HTMLVideoElement> {
  const el = document.createElement('video');
  el.muted = true; el.playsInline = true; el.preload = 'auto'; el.crossOrigin = 'anonymous';
  el.setAttribute('playsinline', ''); el.setAttribute('muted', '');
  el.src = await urlOf(id);
  await new Promise<void>((ok, no) => {
    const t = setTimeout(() => no(new Error('timeout')), 15000);
    el.onloadeddata = () => { clearTimeout(t); ok(); };
    el.onerror = () => { clearTimeout(t); no(new Error('video')); };
    el.load();
  });
  return el;
}
export const seekTo = (el: HTMLVideoElement, t: number) => new Promise<void>((ok) => {
  if (Math.abs(el.currentTime - t) < 1e-3 && el.readyState >= 2) return ok();
  const done = () => { el.removeEventListener('seeked', done); clearTimeout(k); ok(); };
  const k = setTimeout(done, 4000);
  el.addEventListener('seeked', done);
  el.currentTime = t;
});

async function probeAudio(id: Id, file: Blob): Promise<Partial<Asset>> {
  try {
    const input = openInput(file);
    if (await input.getPrimaryAudioTrack()) { const dur = await input.computeDuration(); if (dur > 0) return { dur }; }
  } catch { /* try the element */ }
  const el = new Audio(await urlOf(id));
  const dur = await new Promise<number>((ok, no) => { el.onloadedmetadata = () => ok(el.duration); el.onerror = () => no(new Error('audio')); });
  return { dur: Number.isFinite(dur) ? dur : 0 };
}

/* ------------------------------------------------------------------ pictures and tables */

const loading = new Set<string>();
/** Decoded still, or null while it loads. `ready` runs when it arrives. */
export function bitmapOf(id: Id, ready: () => void): { src: ImageBitmap | HTMLImageElement; w: number; h: number } | null {
  const b = bitmaps.get(id);
  if (b) { const [w, h] = sizeOf(b); return { src: b, w, h }; }
  if (!loading.has(id)) {
    loading.add(id);
    blobOf(id).then(decodeImage).then((x) => { bitmaps.set(id, x); ready(); }, () => {}).finally(() => loading.delete(id));
  }
  return null;
}
export async function ensureBitmap(id: Id) {
  if (!bitmaps.has(id)) bitmaps.set(id, await decodeImage(await blobOf(id)));
  if (assetOf(id)?.loop && !loops.has(id)) { const l = await readLoop(await blobOf(id)); if (l) loops.set(id, l); }
}
/** A picture that moves, or null while it loads. */
export function loopOf(id: Id, ready: () => void): Loop | null {
  const l = loops.get(id), key = 'loop:' + id;
  if (!l && !loading.has(key)) { loading.add(key); ensureBitmap(id).then(() => { if (loops.has(id)) { loading.delete(key); ready(); } }, () => {}); }
  return l ?? null;
}

export function lutOf(id: Id): LutData | undefined {
  const l = luts.get(id);
  if (!l && !loading.has(id)) {
    loading.add(id);
    blobOf(id).then((b) => b.text()).then((t) => { luts.set(id, parseCube(t)); assets.value = new Map(assets.peek()); }, () => {}).finally(() => loading.delete(id));
  }
  return l;
}
export async function ensureLut(id: Id) { if (!luts.has(id)) luts.set(id, parseCube(await (await blobOf(id)).text())); }

/** Saves a generated table (for example from colour match) as a library item. */
export async function addLut(name: string, l: LutData): Promise<Asset> {
  let s = `TITLE "${name}"\nLUT_3D_SIZE ${l.size}\n`;
  for (let i = 0; i < l.data.length; i += 3) s += `${l.data[i].toFixed(5)} ${l.data[i + 1].toFixed(5)} ${l.data[i + 2].toFixed(5)}\n`;
  return importFile(new Blob([s], { type: 'text/plain' }), `${name}.cube`);
}

/* ------------------------------------------------------------------ timeline thumbnails */

export interface Strip { step: number; frames: (HTMLCanvasElement | undefined)[]; aspect: number }
const strips = new Map<Id, Strip>();
export const stripVersion = signal(0);
const queue: (() => Promise<void>)[] = [];
let busy = false;
async function pump() {
  if (busy) return;
  busy = true;
  while (queue.length) await queue.shift()!().catch(() => {});
  busy = false;
}

/** Evenly spaced small frames of a video. Starts loading on first use. */
export function stripOf(id: Id): Strip | undefined {
  const old = strips.get(id);
  if (old) return old;
  const a = assets.peek().get(id);
  if (!a || a.kind !== 'video' || !a.dur) return undefined;
  const n = Math.min(240, Math.max(3, Math.ceil(a.dur / 0.75)));
  const s: Strip = { step: a.dur / n, frames: new Array(n), aspect: a.w / a.h };
  strips.set(id, s);
  queue.push(() => fillStrip(a, s));
  void pump();
  return s;
}

async function fillStrip(a: Asset, s: Strip) {
  const H = 112, W = Math.max(8, Math.round(H * s.aspect));
  let tick = 0;
  const put = (i: number, src: CanvasImageSource) => {
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    c.getContext('2d')!.drawImage(src, 0, 0, W, H);
    s.frames[i] = c;
    if (++tick % 6 === 1) stripVersion.value++;
  };
  const times = s.frames.length;
  try {
    const v = await openInput(await blobOf(a.id)).getPrimaryVideoTrack();
    if (v && (await v.canDecode())) {
      const first = await v.getFirstTimestamp();
      let i = 0;
      for await (const c of new CanvasSink(v, { width: W, height: H, fit: 'fill', poolSize: 2 }).canvasesAtTimestamps(Array.from({ length: times }, (_, k) => Math.max(first, (k + 0.3) * s.step)))) {
        if (c) put(i, c.canvas);
        i++;
      }
      stripVersion.value++;
      return;
    }
  } catch { /* use the element below */ }
  const el = await videoElement(a.id);
  for (let i = 0; i < times; i++) { await seekTo(el, (i + 0.3) * s.step); put(i, el); }
  el.removeAttribute('src'); el.load();
  stripVersion.value++;
}
