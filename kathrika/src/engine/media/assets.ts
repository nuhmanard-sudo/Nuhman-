/** Media library: imported files, plus built-in scenes, colours, sounds and music addressed by id. */
import { signal } from '@preact/signals';
import { ALL_FORMATS, BlobSource, Input } from 'mediabunny';
import { db, renewed } from '@/lib/db';
import { copiesAtOnce, filmName, forgetTake, inFile, letGo, openFilm, stored, takeName, unstored } from '../export/filmFile';
import { uid, type Id, type MediaItem } from '../model';
import { lit, onDuty, onScreen, timesDark, within } from '../stop';
import { parseCube, resample, type LutData } from '../color/lut';
import { sceneById } from '@/data';
import type { Credit } from '@/data/audio/online';
import { righted } from './avc';
import { readLoop, type Loop } from './loops';
import { hdrOf, ordinary, plainly, untouched, type Hdr } from './hdr';
import { canvasesIn } from './pictures';

export type AssetKind = 'video' | 'image' | 'audio' | 'scene' | 'lut';
export interface Asset {
  id: Id; kind: AssetKind; name: string; mime: string; size: number;
  w: number; h: number; dur: number;
  fps?: number;
  /** Length of one round of a picture that moves, such as a GIF. */
  loop?: number;
  /** Video with sound. */
  audio?: boolean;
  /** Which numbers a video has for more light than a screen shows. Nothing: nobody has looked yet. */
  hdr?: Hdr | 'no';
  created: number;
  /** Small cover as a data URL. */
  thumb?: string;
  /** Imported file could not be stored, so it is gone after closing the app. */
  temp?: boolean;
  /** Made by playing part of another file backwards. */
  rev?: { of: Id; from: number; to: number };
  /** What it was filmed with. Clips made from it start with this. */
  look?: Look;
  /** Who made it, for a work from the internet. */
  credit?: Credit;
  /** Only in what is stored: the page's own file in which it lies until there is a copy of it (filmFile.ts). */
  film?: string;
  /** Only in memory: its file is not here, because the app was closed while it was being copied. It is known by its name where a project has it, and nobody can choose it. */
  gone?: boolean;
}
export type Look = Pick<MediaItem, 'filter' | 'fx' | 'crop'>;

export const assets = signal<ReadonlyMap<Id, Asset>>(new Map());
const blobs = new Map<Id, Blob>();
const urls = new Map<Id, string>();
/** A decoded photo of one size. */
interface Pic { src: ImageBitmap | HTMLImageElement; w: number; h: number; used: number }
const pics = new Map<Id, Map<number, Pic>>();
const luts = new Map<Id, LutData>();
/** The file whose contents come from somewhere else now. */
export const moved = signal<{ id: Id } | null>(null);
const loops = new Map<Id, Loop>();

const setAsset = (a: Asset) => { const m = new Map(assets.peek()); m.set(a.id, a); assets.value = m; };

/** Files that are in no project yet, but will be in a moment: the camera's takes. */
export const coming = new Set<Id>();

/** False when the library cannot be read now. */
export async function loadAssets(): Promise<boolean> {
  const got = await db.most<Asset>('assets').catch(() => null), m = new Map(assets.peek()), late: [Asset, string][] = [];
  if (!got) return false;
  const there = await db.keys('blobs').then((l) => new Set(l), () => null), off = (a: Asset): Asset => (there && !there.has(a.id) ? { ...a, size: 0, gone: true } : a);
  for (const { film, ...a } of got.list) if (m.get(a.id)?.gone ?? !m.has(a.id)) { m.set(a.id, film ? a : off(a)); if (film) late.push([a, film]); }
  assets.value = m;
  // recordings of which no copy had been made yet when the app was closed
  if (there) for (const [a, film] of late) {
    const mine = there.has(a.id) && (await db.get<Blob>('blobs', a.id).catch(() => undefined)), f = mine && (await opens(mine)) ? null : await openFilm(film, a.mime);
    if (f) { copy(a, f); continue; }
    await forgetTake(film); setAsset(off(a));
    await db.put('assets', a.id, a).catch(() => {});
  }
  return true;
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

/** Files that are still the phone's own, until a copy of them is stored here. The phone may delete them or give them a new date, and then they cannot be read any more. */
const lent = new Map<Id, Promise<void>>();
/** How many of them there are. When the app is closed now, they are gone. */
export const copying = signal(0);
const opens = (b: Blob) => b.slice(0, 1).arrayBuffer().then(() => true, () => false);
/** The same contents from somewhere else, from now on. */
function exchange(id: Id, b: Blob) {
  const u = urls.get(id);
  blobs.set(id, b); urls.delete(id);
  for (const k of loading.keys()) if (k === id || k === 'loop:' + id || k.startsWith(id + '|')) loading.delete(k); // whoever waits for the old one may wait for ever
  moved.value = { id };
  if (u) setTimeout(() => URL.revokeObjectURL(u), 20000);
}
/** Fetches a file once more that cannot be read any longer. On a full phone the storage can break again meanwhile, and then the new one is lost as well. */
async function freshen(id: Id): Promise<void> {
  for (let n = 0; n < 4; n++) {
    const b = blobs.get(id);
    if (!b || (await opens(b))) return;
    const mine = await db.get<Blob>('blobs', id).catch(() => undefined);
    if (mine && blobs.get(id) === b && (await opens(mine))) exchange(id, mine);
  }
}
// the storage had broken: files that were read from it are lost for this page, but they are still there
renewed.subscribe((n) => { if (n) void (async () => { for (const id of [...blobs.keys()]) await freshen(id); })(); });

/** When this file is stored here. */
export const settled = async (id: Id): Promise<void> => { await lent.get(id); };
/** Which of these files are not here at all, for example because the app was closed while they were being copied. */
export async function absent(ids: Iterable<Id>): Promise<Id[]> {
  const l = [...ids].filter((id) => !id.includes(':') && !blobs.has(id));
  if (!l.length) return l;
  const there = new Set(await db.keys('blobs'));
  return l.filter((id) => !there.has(id) && !blobs.has(id));
}
export async function blobOf(id: Id): Promise<Blob> {
  let b = blobs.get(id);
  if (b && lent.has(id) && !(await opens(b))) { if (!db.waits('blobs', id)) await lent.get(id); b = blobs.get(id); }
  if (b && renewed.peek()) { await freshen(id); b = blobs.get(id); }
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

const EXT: [RegExp, AssetKind][] = [
  [/\.(mp4|m4v|mov|webm|mkv|3gp|3g2|avi|ts|mts|ogv)$/i, 'video'], [/\.(jpe?g|png|webp|avif|heic|heif|bmp|gif|svg)$/i, 'image'],
  [/\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|amr|caf|wma)$/i, 'audio'], [/\.(cube)$/i, 'lut'],
];
export function kindOf(f: Blob, name: string): AssetKind | null {
  for (const [re, k] of EXT) if (re.test(name)) return k;
  const t = f.type.split('/')[0];
  return t === 'video' || t === 'image' || t === 'audio' ? t : null;
}
/**
 * What a file is by its first bytes, and the kind it would be sent as. Galleries and file apps of some phones hand a file over without an ending to
 * its name and without a kind, and it is a video or a photo all the same.
 */
export async function kindWithin(f: Blob): Promise<[AssetKind, string] | null> {
  const b = new Uint8Array(await f.slice(0, 16).arrayBuffer()), s = (at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n));
  if (b.length < 12) return null;
  if (s(4, 4) === 'ftyp') {
    const brand = s(8, 4);
    if (/^(hei[cxms]|hev[cx]|mif1|msf1)$/.test(brand)) return ['image', 'image/heic'];
    if (/^avi[fs]$/.test(brand)) return ['image', 'image/avif'];
    if (/^(M4A|M4B|F4A) $/.test(brand)) return ['audio', 'audio/mp4'];
    return ['video', brand === 'qt  ' ? 'video/quicktime' : /^3g/.test(brand) ? 'video/3gpp' : 'video/mp4'];
  }
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return ['video', 'video/webm'];
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return ['image', 'image/jpeg'];
  if (s(0, 8) === '\x89PNG\r\n\x1a\n') return ['image', 'image/png'];
  if (s(0, 4) === 'GIF8') return ['image', 'image/gif'];
  if (s(0, 4) === 'RIFF') return s(8, 4) === 'WEBP' ? ['image', 'image/webp'] : s(8, 4) === 'WAVE' ? ['audio', 'audio/wav'] : s(8, 4) === 'AVI ' ? ['video', 'video/x-msvideo'] : null;
  if (s(0, 3) === 'ID3' || (b[0] === 0xff && (b[1] & 0xe6) > 0xe0 && (b[2] & 0xf0) !== 0xf0)) return ['audio', 'audio/mpeg'];
  if (b[0] === 0xff && (b[1] & 0xf6) === 0xf0) return ['audio', 'audio/aac'];
  if (s(0, 4) === 'OggS') return ['audio', 'audio/ogg'];
  if (s(0, 4) === 'fLaC') return ['audio', 'audio/flac'];
  if (s(0, 5) === '#!AMR') return ['audio', 'audio/amr'];
  return null;
}

/** Another way to a file that cannot be read any longer, or that no web view can show, where there is one. Rejects with NoRoom when the phone is too full for it. */
let lost: (f: Blob) => Promise<Blob | undefined> = async () => undefined;
export const onLost = (f: typeof lost) => { lost = f; };

export class ImportError extends Error { constructor(readonly code: 'empty' | 'unknown' | 'unreadable' | 'heic' | 'codec', readonly file: string) { super(code); } }

/** Reads a file into the library. Storing the copy continues in the background, unless it is only for now (`keep` is false). `extra` is added to what is found out about the file. As a function it is asked once size and length are known. */
export async function importFile(file: Blob, name = (file as File).name ?? 'file', extra: Partial<Asset> | ((a: Asset) => Partial<Asset>) = {}, keep = true): Promise<Asset> {
  if (!file.size) throw new ImportError('empty', name); // it could not be read where it lies: in a cloud while the phone has no network, or it is gone. That says nothing about its kind
  const told = kindOf(file, name) ? null : await kindWithin(file).catch(() => null), kind = told?.[0] ?? kindOf(file, name);
  if (!kind) { // what cameras call RAW has no kind that a page knows, and the phone can read it all the same
    const other = await lost(file);
    if (other) return importFile(other, name, extra, keep);
    throw new ImportError('unknown', name);
  }
  const id = uid('x');
  const base: Asset = { id, kind, name: name.replace(/\.\w{2,5}$/, ''), mime: told?.[1] ?? file.type, size: file.size, w: 0, h: 0, dur: 0, created: Date.now(), ...(typeof extra === 'object' ? extra : {}) };
  blobs.set(id, file);
  let a: Asset;
  try {
    if (kind === 'image') a = { ...base, ...(await lit(() => probeImage(id, file, name), undefined, 0)) };
    else if (kind === 'video') a = { ...base, ...(await lit(() => probeVideo(id, file), undefined, 0)) };
    else if (kind === 'audio') a = { ...base, ...(await probeAudio(id, file)) };
    else { luts.set(id, parseCube(await file.text())); a = base; }
  } catch (e) {
    blobs.delete(id);
    const other = await lost(file);
    if (other) return importFile(other, name, extra, keep);
    void letGo(file);
    if (e instanceof ImportError) throw e;
    throw new ImportError(/\.hei[cf]$/i.test(name) ? 'heic' : 'unreadable', name);
  }
  if (typeof extra === 'function') a = { ...a, ...extra(a) };
  setAsset(a);
  if (keep) copy(a, file);
  return a;
}

function copy(a: Asset, file: Blob) {
  blobs.set(a.id, file);
  const kept = store(a, file);
  if (!(file instanceof File || inFile(file))) return;
  lent.set(a.id, kept.finally(() => { lent.delete(a.id); copying.value = lent.size; }));
  copying.value = lent.size;
}
async function store(a: Asset, file: Blob): Promise<void> {
  const film = filmName(file), gone = () => !assets.peek().has(a.id);
  try {
    // what it is comes first: if the app is closed before the copy is made, the clip is missing by its name, and a recording is still there in its own file
    await db.put('assets', a.id, film ? { ...a, film } : a);
    if (!gone()) await db.put('blobs', a.id, file);
    if (gone()) return void letGo(file); // deleted in the meantime
    await db.stored('blobs', a.id);
    await forgetTake(takeName(file));
    if (film && copiesAtOnce() && !gone()) await db.put('assets', a.id, a); // elsewhere the next start does it, once it has read the copy
  } catch {
    const other = await lost(file).catch(() => undefined);
    if (gone()) return;
    if (!other) return setAsset({ ...a, temp: true });
    exchange(a.id, other);
    return store(a, other);
  }
  if (!(file instanceof File || inFile(file))) return;
  if (inFile(file) && !copiesAtOnce()) return gone() ? letGo(file) : stored(file, a.id);
  const mine = await db.get<Blob>('blobs', a.id).catch(() => undefined);
  if (mine && blobs.has(a.id) && (await opens(mine))) { exchange(a.id, mine); setTimeout(() => void letGo(file), (60 + a.dur) * 1000); } // somebody may still be reading it, for its sound or its pictures
}

/** Takes in a file that is described already, from a backup. False when it cannot be stored: then it is gone after closing the app. */
export async function putAsset({ temp: _, film: _f, gone: _g, ...a }: Asset, file: Blob): Promise<boolean> {
  let ok = true;
  try { await db.put('assets', a.id, a); await db.put('blobs', a.id, file); blobs.delete(a.id); } catch { ok = false; blobs.set(a.id, file); }
  setAsset(ok ? a : { ...a, temp: true });
  moved.value = { id: a.id };
  return ok;
}

export async function deleteAsset(id: Id) {
  const m = new Map(assets.peek());
  m.delete(id);
  assets.value = m;
  const u = urls.get(id);
  if (u) URL.revokeObjectURL(u);
  loops.get(id)?.free?.();
  for (const c of [urls, blobs, pics, gone, luts, loops, looked, strips]) c.delete(id);
  unstored(id); unstored('light:' + id);
  await Promise.all([db.del('assets', id), db.del('blobs', id), db.del('blobs', 'light:' + id), db.keys('kv').then((l) => Promise.all(l.filter((k) => k === 'watch:' + id || k === 'strip:' + id || k.startsWith(`cut:${id}:`)).map((k) => db.del('kv', k))))]).catch(() => {});
}

const MAX_SIDE = 4096;
async function decodeImage(file: Blob, side = MAX_SIDE): Promise<ImageBitmap | HTMLImageElement> {
  if (file.type !== 'image/svg+xml') {
    try {
      const b = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return await smaller(b, side);
    } catch { /* Safari decodes some formats only through <img> */ }
  }
  const img = new Image();
  img.src = URL.createObjectURL(file);
  await img.decode();
  if (!img.naturalWidth) throw new Error('image');
  return img;
}
async function smaller(b: ImageBitmap, side: number): Promise<ImageBitmap> {
  const k = side / Math.max(b.width, b.height);
  if (k >= 1) return b;
  const s = await createImageBitmap(b, { resizeWidth: Math.round(b.width * k), resizeHeight: Math.round(b.height * k), resizeQuality: 'high' });
  b.close();
  return s;
}
/** A still picture painted anew, the right way up: nothing but its colours. */
export async function repaint(file: Blob, clear: boolean): Promise<{ file: Blob; w: number; h: number }> {
  const b = await decodeImage(file), [bw, bh] = sizeOf(b), k = Math.min(1, MAX_SIDE / Math.max(bw, bh)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bw * k)); c.height = Math.max(1, Math.round(bh * k));
  c.getContext('2d')!.drawImage(b, 0, 0, c.width, c.height);
  if ('close' in b) b.close(); else URL.revokeObjectURL(b.src);
  const out = await new Promise<Blob | null>((ok) => c.toBlob(ok, clear ? 'image/png' : 'image/jpeg', 0.92)), { width: w, height: h } = c;
  c.width = 0; // gives its memory back at once, for iPhones
  if (!out) throw new Error('image');
  return { file: out, w, h };
}
const sizeOf = (b: ImageBitmap | HTMLImageElement) => ('naturalWidth' in b ? [b.naturalWidth, b.naturalHeight] : [b.width, b.height]);

async function probeImage(id: Id, file: Blob, name: string): Promise<Partial<Asset>> {
  let b: ImageBitmap | HTMLImageElement;
  try { b = await decodeImage(file); } catch { throw new ImportError(/\.hei[cf]$/i.test(name) || /hei[cf]/.test(file.type) ? 'heic' : 'unreadable', name); }
  const [w, h] = sizeOf(b), l = await readLoop(file), thumb = cover(b, w, h);
  if (l) keepLoop(id, l, performance.now() - 1500);
  keepPic(id, LIVE_SIDE, 'close' in b ? await smaller(b, LIVE_SIDE) : b, 1500);
  return { w, h, thumb, loop: l?.dur };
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

/** Chromium's player guesses the colours of a file that does not name them; mediabunny takes those of HD there. */
const GUESSES = typeof navigator !== 'undefined' && /Google/.test(navigator.vendor);
const OLD = { primaries: 'smpte170m', transfer: 'smpte170m', matrix: 'smpte170m' } as const, HD = { primaries: 'bt709', transfer: 'bt709', matrix: 'bt709' } as const;

/** The pictures of a file, in the colours in which the preview shows them. Many small videos, such as those sent on by messengers, do not say which ones they use; the saved film would have other greens and reds than the screen. */
export async function videoIn(input: Input) {
  const v = await input.getPrimaryVideoTrack();
  if (v) { const can = v.canDecode.bind(v); v.canDecode = () => within(8000, can()).catch(() => false); } // where the phone never answers, its own player is asked
  if (v && (await hdrOf(v)) && (await untouched())) return plainly(v);
  const has = await v?.getDecoderConfig().catch(() => null), c = has && righted(has), s = c?.colorSpace;
  if (!v || !c) return v;
  const colorSpace = GUESSES && !(s?.primaries && s.transfer && s.matrix) ? { ...(/^(vp09|av01)/.test(c.codec) || (c.codedHeight ?? 0) < 720 ? OLD : HD), fullRange: s?.fullRange ?? false } : s;
  if (c !== has || colorSpace !== s) v.getDecoderConfig = async () => ({ ...c, colorSpace });
  if (c !== has) v.canDecode = async () => within(8000, VideoDecoder.isConfigSupported(c)).then((x) => !!x.supported, () => false); // the track asks with what the file says
  return v;
}

/** What each video that came before the app looked for it has for more light than a screen shows. */
const asked = new Map<Id, Promise<Hdr | 'no'>>();
export async function hdrIn(id: Id): Promise<Hdr | undefined> {
  const a = assets.peek().get(id);
  if (a?.kind !== 'video' || a.hdr === 'no') return undefined;
  if (a.hdr) return a.hdr;
  let job = asked.get(id);
  if (!job) asked.set(id, (job = (async () => {
    const v = await openInput(await blobOf(id)).getPrimaryVideoTrack(), hdr = (v && (await hdrOf(v))) ?? 'no', now = assets.peek().get(id);
    if (now) setAsset({ ...now, hdr });
    // its small copy and its strip were made without a thought to that, and are darker than the clip
    if (hdr !== 'no') await Promise.all([db.del('blobs', 'light:' + id), db.del('kv', 'strip:' + id)]).catch(() => {});
    void db.get<Asset>('assets', id).then((kept) => kept && db.put('assets', id, { ...kept, hdr })).catch(() => {}); // a full phone looks again the next time
    return hdr;
  })().catch(() => 'no' as const)));
  const hdr = await job;
  return hdr === 'no' ? undefined : hdr;
}

async function probeVideo(id: Id, file: Blob): Promise<Partial<Asset>> {
  try {
    const input = openInput(file);
    const v = await videoIn(input);
    if (v) {
      const [w, h, dur, a, ok, kind] = await Promise.all([v.getDisplayWidth(), v.getDisplayHeight(), input.computeDuration(), input.getPrimaryAudioTrack(), v.canDecode().catch(() => false), hdrOf(v)]), hdr = kind ?? 'no';
      let fps: number | undefined, thumb: string | undefined;
      if (ok) {
        fps = await v.computeFrameRateMetrics({ limit: 120 } as never).then((m) => (m as { averageFrameRate?: number }).averageFrameRate).catch(() => undefined);
        const k = 200 / Math.min(w, h);
        // Some phones have a decoder that never answers. Then the phone's own player is asked below.
        const c = await canvasesIn(v, Math.round(w * k), Math.round(h * k)).one(Math.max(await v.getFirstTimestamp(), Math.min(0.6, dur * 0.2))).catch(() => null);
        if (c) { const cv = document.createElement('canvas'); cv.width = c.canvas.width; cv.height = c.canvas.height; cv.getContext('2d')!.drawImage(c.canvas, 0, 0); thumb = cv.toDataURL('image/jpeg', 0.72); }
      }
      if (thumb && dur > 0) return { w, h, dur, fps, audio: !!a, hdr, thumb };
      const el = await probeElement(id, kind);
      return { w: el.w, h: el.h, dur: el.dur || dur, fps, audio: !!a, hdr, thumb: el.thumb };
    }
    if (await input.getPrimaryAudioTrack()) return { ...(await probeAudio(id, file)), kind: 'audio' };
  } catch { /* fall through to the browser's own player */ }
  return { ...(await probeElement(id)), audio: true };
}

/** For files only the browser's own player understands. */
async function probeElement(id: Id, hdr?: Hdr): Promise<{ w: number; h: number; dur: number; thumb: string }> {
  await onScreen(true); // behind another app it shows nothing
  const el = await videoElement(id);
  await seekTo(el, Math.min(0.5, (el.duration || 1) * 0.2));
  const w = el.videoWidth, h = el.videoHeight;
  if (!w) throw new Error('video');
  const k = Math.min(1, 400 / Math.min(w, h)), small = [Math.round(w * k), Math.round(h * k)] as const; // a small picture needs no canvas of 4K
  const r = { w, h, dur: Number.isFinite(el.duration) ? el.duration : 0, thumb: hdr ? await ordinary(el, hdr, ...small, (c) => cover(c, ...small)) : cover(el, w, h) };
  el.removeAttribute('src'); el.load();
  return r;
}

export async function videoElement(id: Id): Promise<HTMLVideoElement> {
  const el = document.createElement('video');
  el.muted = true; el.playsInline = true; el.preload = 'auto'; el.crossOrigin = 'anonymous';
  el.setAttribute('playsinline', ''); el.setAttribute('muted', '');
  el.src = await urlOf(id);
  await within(15000, new Promise<void>((ok, no) => { el.onloadeddata = () => ok(); el.onerror = () => no(new Error('video')); el.load(); }), PLAYER);
  return el;
}
const PLAYER = "the phone's video player";
/** `must`: fails when that picture does not come. Otherwise it goes on with the one that is there. */
export async function seekTo(el: HTMLVideoElement, t: number, must = false) {
  if (Math.abs(el.currentTime - t) < 1e-3 && el.readyState >= 2) return;
  const there = new Promise<void>((ok) => { el.addEventListener('seeked', () => ok(), { once: true }); });
  el.currentTime = t;
  await within(must ? 12000 : 4000, there, PLAYER).catch((e) => { if (must) throw e; });
}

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

const loading = new Map<string, Promise<void>>();
/** The longest side a photo is decoded with. The large sizes are only for finished films. */
const SIDES = [512, 1024, 1448, 2048, 2896, MAX_SIDE];
/** Enough for the preview. */
export const LIVE_SIDE = 2048;
/** Room for decoded photos. In full size one takes 48 MB, so a phone could not hold those of a whole project. */
const ROOM = Math.max(120e6, Math.min(420e6, ((globalThis.navigator as { deviceMemory?: number } | undefined)?.deviceMemory ?? 4) * 60e6));

/** Photos that a film needs now or in a moment while it is being made. All others may go when room is needed. */
export const held = new Set<Id>();

/** Sizes of photos that had to make room. The graphics chip may still have them. */
const gone = new Map<Id, { w: number; h: number }>();

/** `idle`: how long nobody has asked for it. A photo that was only just added is not on the screen yet. */
function keepPic(id: Id, side: number, src: Pic['src'], idle = 0) {
  const now = performance.now(), [w, h] = sizeOf(src), of = pics.get(id) ?? new Map<number, Pic>();
  if (Math.max(w, h) < side) side = MAX_SIDE; // all there is
  pics.set(id, of.set(side, { src, w, h, used: now - idle }));
  let sum = 0;
  const all = [...pics].flatMap(([i, m]) => [...m].map(([s, p]) => { sum += p.w * p.h * 4; return { i, s, p }; })).sort((a, b) => a.p.used - b.p.used);
  for (const { i, s, p } of all) {
    if (sum < ROOM || (!held.size && now - p.used < 1500)) break; // on the screen, what was there a moment ago stays in any case
    if (held.has(i)) continue;
    sum -= p.w * p.h * 4;
    pics.get(i)!.delete(s);
    gone.set(i, { w: p.w, h: p.h });
    if ('close' in p.src) p.src.close();
  }
}
/** The smallest one kept that is as large as asked for. */
function picOf(id: Id, side: number): Pic | undefined {
  const of = pics.get(id);
  let best: Pic | undefined;
  if (of) for (const [s, p] of of) if (s >= side && (!best || p.w < best.w)) best = p;
  if (best) best.used = performance.now();
  return best;
}
/** When each of the moving pictures was asked for last. */
const looked = new Map<Id, number>();
/** A moving sticker keeps all its pictures, often 50 MB of them. Those that nobody has looked at since `since` make room for a new one; they are read again when they are needed. */
function keepLoop(id: Id, l: Loop, since: number) {
  loops.set(id, l);
  looked.set(id, performance.now());
  const old = [...loops].filter(([i, x]) => x.free && i !== id && !held.has(i)).sort(([a], [b]) => (looked.get(a) ?? 0) - (looked.get(b) ?? 0));
  let sum = [...loops.values()].reduce((s, x) => s + (x.bytes ?? 0), 0);
  for (const [i, x] of old) {
    if (sum < ROOM / 2 || (looked.get(i) ?? 0) >= since) break;
    sum -= x.bytes ?? 0;
    loops.delete(i);
    x.free!();
  }
}
/**
 * Forgets the pictures that are kept decoded: they are decoded once more when they are asked for. Safari keeps them in its graphics process, and when an iPhone ends that one they are
 * still there afterwards, but empty, and nobody says so. Those that a film holds on to stay, unless it is the film that asks (`all`).
 */
export function decodeAnew(all = false) {
  for (const [id, of] of pics) if (all || !held.has(id)) { for (const { src, w, h } of of.values()) { gone.set(id, { w, h }); if ('close' in src) src.close(); } pics.delete(id); }
  for (const [id, l] of loops) if (l.free && (all || !held.has(id))) { loops.delete(id); l.free(); }
}
/** Decodes a photo so that its longer side has about as many points as asked for. */
export async function ensureBitmap(id: Id, side = LIVE_SIDE): Promise<void> {
  side = SIDES.find((s) => s >= side) ?? MAX_SIDE;
  const a = assetOf(id), key = `${id}|${side}`;
  if (a?.loop && !loops.has(id)) { const now = performance.now(), l = await readLoop(await blobOf(id)); if (l) { if (loops.has(id)) l.free?.(); else keepLoop(id, l, now); } }
  if (picOf(id, side)) return;
  let job = loading.get(key);
  if (!job) loading.set(key, (job = blobOf(id).then((b) => decodeImage(b, side)).then((x) => keepPic(id, side, x)).finally(() => loading.delete(key))));
  return job;
}
/** When something could not be read. It is not asked for again at every picture that is drawn. */
const failed = new Map<string, number>();
const fails = (key: string) => () => void failed.set(key, performance.now()), rests = (key: string) => performance.now() - (failed.get(key) ?? -Infinity) < 1000;
/** Decoded still, or null while it loads. `ready` runs when it arrives. Until then a smaller one may do, or what the graphics chip still has: `short` tells. */
export function bitmapOf(id: Id, ready: () => void, side = LIVE_SIDE): { src?: ImageBitmap | HTMLImageElement; w: number; h: number; short?: boolean } | null {
  side = SIDES.find((s) => s >= side) ?? MAX_SIDE;
  const p = picOf(id, side);
  if (p) return p;
  const key = `${id}|${side}`;
  if (!loading.has(key) && !rests(key)) ensureBitmap(id, side).then(ready, fails(key));
  const less = [...(pics.get(id)?.values() ?? [])].sort((a, b) => b.w - a.w)[0] ?? gone.get(id);
  return less ? { ...less, short: true } : null;
}
/** A picture that moves, or null while it loads. */
export function loopOf(id: Id, ready: () => void): Loop | null {
  const l = loops.get(id), key = 'loop:' + id;
  if (l) looked.set(id, performance.now());
  if (!l && !loading.has(key)) loading.set(key, ensureBitmap(id).then(() => { if (loops.has(id)) { loading.delete(key); ready(); } }, () => {}));
  return l ?? null;
}

/** A table that was stored before. One that an earlier version took in although it cannot be read leaves the colours alone. */
const readLut = (t: string): LutData => { try { return parseCube(t); } catch { return resample(() => {}, 2); } };
export function lutOf(id: Id): LutData | undefined {
  const l = luts.get(id);
  if (!l && !loading.has(id) && !rests(id)) loading.set(id, blobOf(id).then((b) => b.text()).then((t) => { luts.set(id, readLut(t)); assets.value = new Map(assets.peek()); }, fails(id)).finally(() => loading.delete(id)));
  return l;
}
export async function ensureLut(id: Id) { if (!luts.has(id)) luts.set(id, readLut(await (await blobOf(id)).text())); }

/** Saves a generated table (for example from colour match) as a library item. */
export async function addLut(name: string, l: LutData): Promise<Asset> {
  let s = `TITLE "${name}"\nLUT_3D_SIZE ${l.size}\n`;
  for (let i = 0; i < l.data.length; i += 3) s += `${l.data[i].toFixed(5)} ${l.data[i + 1].toFixed(5)} ${l.data[i + 2].toFixed(5)}\n`;
  return importFile(new Blob([s], { type: 'text/plain' }), `${name}.cube`);
}

/* ------------------------------------------------------------------ timeline thumbnails */

export interface Strip { step: number; frames: (HTMLCanvasElement | undefined)[]; aspect: number }
/** The pictures of a strip as they are kept on the phone: `n` in all, 48 to a sheet, each `w` wide. */
interface Kept { n: number; w: number; sheets: Blob[] }
/** Height of a picture, and how many stand beside and below each other on a sheet. */
const TALL = 112, COLS = 8, SHEET = COLS * 6;
/** Whole blocks of a JPEG, so that no picture runs over into the next. */
const wide = (aspect: number) => Math.max(1, Math.round((TALL * aspect) / 16)) * 16;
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

/** Evenly spaced small frames of a video. Starts loading on first use, from the phone's memory when they were made before. */
export function stripOf(id: Id): Strip | undefined {
  const old = strips.get(id);
  if (old) return old;
  const a = assets.peek().get(id);
  if (!a || a.kind !== 'video' || !a.dur) return undefined;
  const n = Math.min(240, Math.max(3, Math.ceil(a.dur / 0.75)));
  const s: Strip = { step: a.dur / n, frames: new Array(n), aspect: a.w / a.h };
  strips.set(id, s);
  void recall(id, s).then((there) => { if (there || strips.get(id) !== s) return; queue.push(() => fillStrip(a, s)); void pump(); });
  return s;
}

/** Forgets the pictures of all other clips. They come back from the phone's memory. */
export function keepStrips(ids: ReadonlySet<Id>) { for (const id of strips.keys()) if (!ids.has(id)) strips.delete(id); }

/** Takes the pictures that were made before. */
async function recall(id: Id, s: Strip): Promise<boolean> {
  const n = s.frames.length, W = wide(s.aspect);
  try {
    await hdrIn(id); // takes away one that shows the wrong light
    const k = await db.get<Kept>('kv', 'strip:' + id);
    if (k?.n !== n || k.w !== W) return false;
    for (let i = 0; i < n; i += SHEET) {
      const b = await createImageBitmap(k.sheets[i / SHEET]);
      for (let q = 0; q < SHEET && i + q < n; q++) { const [c, g] = small(W); g.drawImage(b, (q % COLS) * W, Math.floor(q / COLS) * TALL, W, TALL, 0, 0, W, TALL); s.frames[i + q] = c; }
      b.close();
      stripVersion.value++;
    }
    return true;
  } catch { return false; }
}
/** `was`: how often the graphics chip had been taken away before the first one was made. When it was meanwhile, some of them are empty, and they would stay so for good. */
async function keepStrip(id: Id, s: Strip, was: number) {
  const n = s.frames.length, W = wide(s.aspect), sheets: Blob[] = [];
  for (let i = 0; i < n; i += SHEET) {
    const m = Math.min(n - i, SHEET), [c, g] = small(W * COLS, TALL * Math.ceil(m / COLS));
    for (let q = 0; q < m; q++) { const f = s.frames[i + q] ?? s.frames[i + q - 1] ?? s.frames[i + q + 1]; if (f) g.drawImage(f, (q % COLS) * W, Math.floor(q / COLS) * TALL); }
    const b = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.78));
    c.width = c.height = 0;
    if (!b) return;
    sheets.push(b);
  }
  // the app hears of it a moment after it has happened. The next clip does not wait for that
  void sleep(150).then(() => { if (was === timesDark() && assets.peek().has(id) && !assets.peek().get(id)!.temp) return db.spare('kv', 'strip:' + id, { n, w: W, sheets } satisfies Kept); }).catch(() => {});
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const small = (w: number, h = TALL): [HTMLCanvasElement, CanvasRenderingContext2D] => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!]; };

async function fillStrip(a: Asset, s: Strip) {
  const W = wide(s.aspect), n = s.frames.length, was = timesDark();
  let tick = 0;
  const put = (i: number, src: CanvasImageSource) => {
    const [c, g] = small(W);
    g.drawImage(src, 0, 0, W, TALL);
    s.frames[i] = c;
    if (++tick % 6 === 1) stripVersion.value++;
  };
  // the one that the cover shows, and a few all over a long clip first, so that the timeline soon has something everywhere
  const all = Array.from({ length: n }, (_, k) => k), few = n > 24 ? [1, ...all.filter((k) => k % 8 === 4)] : [], order = [...few, ...all.filter((k) => !few.includes(k))];
  /** Rests while the phone has something more important to do, once there is a first picture. */
  const free = async () => { while (tick && onDuty()) await sleep(200); };
  try {
    const v = await videoIn(openInput(await blobOf(a.id)));
    if (v && (await v.canDecode())) {
      const first = await v.getFirstTimestamp();
      while (order.length) {
        await free();
        for await (const c of canvasesIn(v, W, TALL, 2).at(order.map((k) => Math.max(first, (k + 0.3) * s.step)))) {
          const k = order.shift()!;
          if (c) put(k, c.canvas);
          while (onDuty() === 'wait') await sleep(150);
          if (strips.get(a.id) !== s) return;
          if (tick && onDuty()) break; // lets go of the decoder, and goes on afterwards with a new one
        }
      }
      stripVersion.value++;
      if (tick > n * 0.8) await keepStrip(a.id, s, was);
      return;
    }
  } catch { /* use the element below */ }
  const el = await videoElement(a.id), hdr = await hdrIn(a.id);
  for (const i of order) { await free(); await seekTo(el, (i + 0.3) * s.step, true); if (hdr) await ordinary(el, hdr, W, TALL, (c) => put(i, c)); else put(i, el); }
  el.removeAttribute('src'); el.load();
  stripVersion.value++;
  await keepStrip(a.id, s, was);
}
