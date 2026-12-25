/** Everything that differs between a phone app, a web page and a claude.ai page. */

interface NativeBridge {
  isNativePlatform(): boolean;
  getPlatform(): string;
  /** An address the page can read for a file of the phone. */
  convertFileSrc(url: string): string;
  Plugins: Record<string, Record<string, (o?: unknown) => Promise<unknown>> | undefined>;
}
interface ClaudeHost { use(name: string): Promise<{ save(o: { filename: string; data: Blob }): Promise<unknown> } | null> }
declare global { interface Window { Capacitor?: NativeBridge; claude?: Partial<ClaudeHost> } }

const cap = () => (typeof window !== 'undefined' && window.Capacitor?.isNativePlatform() ? window.Capacitor : null);
export const native = (): 'android' | 'ios' | null => (cap()?.getPlatform() as 'android' | 'ios') ?? null;
export const isIOS = typeof navigator !== 'undefined' && (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
/** On a claude.ai page. */
export const hosted = () => typeof window !== 'undefined' && typeof window.claude?.use === 'function';

/** A tiny tick under the finger, where the phone can do that. */
export function haptic(ms = 10) {
  const h = cap()?.Plugins.Kathrika;
  if (h?.tick) { void h.tick({ ms }).catch(() => {}); return; }
  try { navigator.vibrate?.(ms); } catch { /* not allowed yet */ }
}

let downloads: Promise<Awaited<ReturnType<ClaudeHost['use']>>> | null = null;
const claudeSaver = () => (downloads ??= window.claude!.use!('downloads').catch(() => null));

export type SaveResult = 'saved' | 'shared' | 'cancelled' | 'too_big' | 'no_space' | 'no_right' | 'failed';
/** What the native side says when it could not save. */
const WHY: Record<string, SaveResult> = { CANCELLED: 'cancelled', NO_SPACE: 'no_space', DENIED: 'no_right' };

const b64 = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok((r.result as string).split(',')[1] ?? ''); r.onerror = () => no(r.error); r.readAsDataURL(b); });

/** Hears how much of a file has got there, 0 to 1. */
export type Told = (share: number) => void;
/** Hands a file to the native side in pieces, so a long video never sits in memory twice. With `save` it goes straight to where it is to stay, where the phone allows that. */
async function toNative(b: Blob, name: string, save: boolean, tell: Told): Promise<string> {
  const k = cap()!.Plugins.Kathrika!, STEP = 3 * 512 * 1024;
  const { path } = (await k.begin({ name, mime: b.type, size: b.size, save })) as { path: string };
  try {
    let there: Promise<unknown> = Promise.resolve();
    for (let at = 0; at < b.size; at += STEP) {
      const data = await b64(b.slice(at, at + STEP)); // while the phone writes the piece before
      await there;
      tell(at / b.size);
      (there = k.append({ path, data })).catch(() => {});
    }
    await there;
  } catch (e) { void k.forget?.({ path }).catch(() => {}); throw e; }
  return path;
}
/** Where the phone's gallery keeps what was saved, so that it can be shared from there. */
const inGallery = new WeakMap<Blob, string>();

export async function saveFile(b: Blob, name: string, tell: Told = () => {}): Promise<SaveResult> {
  try {
    if (cap()) {
      const path = await toNative(b, name, true, tell), kept = (await cap()!.Plugins.Kathrika!.saveToGallery({ path, name, mime: b.type })) as { uri?: string } | undefined;
      if (kept?.uri) inGallery.set(b, kept.uri);
      return 'saved';
    }
    if (hosted()) {
      const d = await claudeSaver();
      if (!d) return 'failed';
      try { await d.save({ filename: name, data: b }); return 'saved'; } catch (e) { const c = (e as { code?: string }).code; return c === 'declined' ? 'cancelled' : c === 'too_large' ? 'too_big' : 'failed'; }
    }
    // On iPhones only the share sheet offers "Save Video" to the Photos app. It opens right after a tap and not later, and takes the file into memory first: a
    // large backup, whose files were just read for a minute, goes the way of every download instead.
    if (isIOS && (/^(image|video)\//.test(b.type) || b.size < 50e6) && canShare(b, name)) { const r = await shareFile(b, name); if (r !== 'failed') return r; }
    const a = document.createElement('a'), u = URL.createObjectURL(b);
    a.href = u; a.download = name;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 60000);
    return 'saved';
  } catch (e) { console.error(e); return WHY[(e as { code?: string }).code ?? ''] ?? 'failed'; }
}

const asFile = (b: Blob, name: string) => new File([b], name, { type: b.type });
export function canShare(b: Blob, name: string): boolean {
  if (cap()) return true;
  if (hosted()) return false;
  try { return !!navigator.canShare?.({ files: [asFile(b, name)] }); } catch { return false; }
}
export async function shareFile(b: Blob, name: string, tell: Told = () => {}): Promise<SaveResult> {
  try {
    if (cap()) {
      const k = cap()!.Plugins.Kathrika!, uri = inGallery.get(b);
      if (uri) try { await k.share({ uri, name, mime: b.type }); return 'shared'; } catch { inGallery.delete(b); } // somebody has deleted it there
      await k.share({ path: await toNative(b, name, false, tell), mime: b.type });
      return 'shared';
    }
    await navigator.share({ files: [asFile(b, name)] });
    return 'shared';
  } catch (e) { return (e as Error).name === 'AbortError' ? 'cancelled' : WHY[(e as { code?: string }).code ?? ''] ?? 'failed'; }
}

interface Given { url: string; name: string; type: string }
async function readGiven(at: string, { name, type }: Given): Promise<File> {
  const parts: Blob[] = [], STEP = 8 << 20;
  if (native() !== 'ios') {
    const r = await fetch(at);
    if (!r.ok) throw new Error(`${r.status}`);
    parts.push(await r.blob());
  } else { // an iPhone would read the whole file into memory first
    for (let from = 0, all = 1; from < all; from += STEP) {
      const r = await fetch(at, { headers: { range: `bytes=${from}-${from + STEP - 1}` } });
      if (!r.ok) throw new Error(`${r.status}`);
      all = +(r.headers.get('content-range')?.split('/')[1] ?? 0); // none: it came in one piece
      parts.push(await r.blob());
    }
  }
  return new File(parts, name || 'video', { type: type || parts[0].type });
}
const opens = (f: Blob) => f.slice(0, 1).arrayBuffer().then((b) => b.byteLength > 0, () => false);
/** How the app itself reads what was chosen. Without `get` for what it has read a second time already. */
const byApp = new WeakMap<Blob, { url: string; get?(): Promise<File> }>();
const mark = (f: File, url: string, get?: () => Promise<File>) => { byApp.set(f, { url, get }); return f; };
/**
 * The files as the page can really read them. Some Android web views get files from the phone's photo picker that they cannot open; the app itself can. `slow` runs before that, and
 * when whoever has the files keeps the page waiting: a phone may have to fetch them from the internet first.
 */
export async function readable(files: File[], slow = () => {}): Promise<File[]> {
  const c = cap(), k = c?.Plugins.Kathrika;
  if (!c || !k?.chosen || !files.length) return files;
  const late = setTimeout(slow, 1000);
  const [good, same] = await Promise.all([Promise.all(files.map(opens)), k.chosen().then((r) => (r as { files: Given[] }).files, (e) => { console.warn('the phone does not say what was chosen:', e); return null; })]);
  clearTimeout(late);
  if (same?.length !== files.length) { if (same) console.warn(`of ${files.length} chosen files the phone names ${same.length}`); return files; }
  const out: File[] = [];
  for (const [i, f] of files.entries()) {
    const get = () => readGiven(c.convertFileSrc(same[i].url), { ...same[i], name: same[i].name || f.name, type: same[i].type || f.type });
    if (good[i]) { out.push(mark(f, same[i].url, get)); continue; }
    slow();
    out.push(await get().then((x) => mark(x, same[i].url, get), (e) => { console.error(e); return f; }));
  }
  return out;
}
/** A chosen file once more, for when the page can no longer read it: the phone's gallery gives a film that was only just made a new date, and web views refuse a file whose date has changed. Rejects only when the phone is too full for it. */
export async function again(f: Blob): Promise<File | undefined> {
  const c = cap(), way = byApp.get(f);
  if (!c || !way) return undefined;
  try {
    if (way.get && !(await opens(f))) return mark(await way.get(), way.url); // and when the page cannot show that one either, this is asked once more
    // or it is a photo of a kind that no web view shows: the phone makes it a JPEG file (Shown.java)
    const [j] = /^(video|audio)\//.test(f.type) ? [] : ((await c.Plugins.Kathrika!.shown?.({ url: way.url })) as { files: Given[] } | undefined)?.files ?? [];
    return j && (await readGiven(c.convertFileSrc(j.url), j));
  } catch (e) {
    if ((e as { code?: string }).code === 'NO_SPACE') throw e;
    console.error(e);
    return undefined;
  }
}
/** Files that another app hands over ("Share" in the gallery). `use` gets one lot after the other, and reads it when it is ready for it. */
export function onGiven(use: (read: () => Promise<File[]>) => Promise<void>) {
  const c = cap(), k = c?.Plugins.Kathrika;
  if (!c || !k?.given) return;
  const take = async () => {
    // Every call gives what has come since the last one. What that one gave is read by now, and the phone may throw its copies away.
    for (;;) {
      const { files } = (await k.given()) as { files: Given[] };
      if (!files.length) return;
      await use(async () => {
        const got: File[] = [];
        for (const f of files) got.push(await readGiven(c.convertFileSrc(f.url), f).then((x) => mark(x, f.url, () => readGiven(c.convertFileSrc(f.url), f))).catch((e) => { console.error(e); return new File([], f.name || 'video'); })); // empty: the import says which one it was
        return got;
      });
    }
  };
  let line = Promise.resolve();
  const look = () => { line = line.then(take).catch((e) => console.error(e)); };
  (k.addListener as unknown as (event: string, f: () => void) => unknown)('given', look);
  look();
}

/** Why something from the internet did not come: no connection, the page may not read that site's files, asked too often, or it is not there any more. */
export class NetError extends Error { constructor(readonly code: 'no-net' | 'blocked' | 'limit' | 'gone') { super(code); } }
const bad = (status: number) => new NetError(status === 429 ? 'limit' : 'gone');
interface NativeAnswer { status: number; data: unknown; headers?: Record<string, string> }
/** The apps can fetch what a page may not, because the site does not say that pages may. */
const nativeGet = (o: { url: string; responseType: 'blob' | 'json'; headers?: Record<string, string> }) => cap()?.Plugins.CapacitorHttp?.get({ connectTimeout: 15000, readTimeout: 30000, ...o }) as Promise<NativeAnswer> | undefined;
/** What a failed request means. A page is not told whether the network or the other site refused, so this asks once more without wanting to read the answer. */
async function whyNot(url: string): Promise<NetError> {
  if (navigator.onLine === false) return new NetError('no-net');
  return fetch(url, { method: 'HEAD', mode: 'no-cors', referrerPolicy: 'no-referrer' }).then(() => new NetError('blocked'), () => new NetError(hosted() ? 'blocked' : 'no-net'));
}

export async function fetchJson<T>(url: string, stop?: AbortSignal): Promise<T> {
  let r: Response;
  try { r = await fetch(url, { signal: stop, referrerPolicy: 'no-referrer' }); } catch (e) {
    if (stop?.aborted) throw e;
    const n = await nativeGet({ url, responseType: 'json' })?.catch(() => { throw new NetError('no-net'); });
    if (!n) throw await whyNot(url);
    if (n.status >= 400) throw bad(n.status);
    return (typeof n.data === 'string' ? JSON.parse(n.data) : n.data) as T;
  }
  if (!r.ok) throw bad(r.status);
  return r.json() as Promise<T>;
}

/** Reads a file from another site. `tell` gets the part that has arrived, where the size is known. */
export async function fetchFile(url: string, tell: (part: number) => void, stop: AbortSignal): Promise<Blob> {
  let r: Response;
  // not through the browser's own store: the app keeps what it fetches, and a wrong answer that the browser remembers would come again and again
  try { r = await fetch(url, { signal: stop, referrerPolicy: 'no-referrer', cache: 'no-store' }); } catch (e) {
    if (stop.aborted) throw e;
    if (!cap()?.Plugins.CapacitorHttp) throw await whyNot(url);
    return nativeFile(url, tell, stop);
  }
  if (!r.ok) throw bad(r.status);
  const all = +(r.headers.get('content-length') ?? 0), parts: Blob[] = [], from = r.body?.getReader();
  if (!from) return r.blob();
  // Handed to the browser every few megabytes, which may then keep them on the disk. Gathered in the page until the end, a speech model of 185 MB
  // would lie in its memory twice for a moment, and a phone ends a page that takes so much
  let some: Uint8Array<ArrayBuffer>[] = [], held = 0;
  try {
    for (let n = 0; ;) {
      const { done, value } = await from.read();
      if (done) break;
      some.push(value); held += value.length; n += value.length;
      if (held >= 8 << 20) { parts.push(new Blob(some)); some = []; held = 0; }
      if (all) tell(Math.min(1, n / all));
    }
  } catch (e) { if (stop.aborted) throw e; throw new NetError('no-net'); } // the connection broke off
  return new Blob([...parts, ...some], { type: r.headers.get('content-type') ?? '' });
}
/** Piece by piece, because every piece crosses from the phone to the page as text. */
async function nativeFile(url: string, tell: (part: number) => void, stop: AbortSignal): Promise<Blob> {
  const STEP = 2 << 20, parts: Blob[] = [];
  let type = '';
  for (let from = 0, all = 1; from < all;) {
    if (stop.aborted) throw new DOMException('', 'AbortError');
    // The phone's downloader cannot be stopped, and on a slow network a piece takes minutes. So stopping does not wait for it: the piece is left alone and ends by itself.
    // Every piece listens for the stop by itself and stops listening when it is there: one promise for the whole file, raced against every piece, keeps all their answers in memory on iPhones and older Android phones
    const r = await new Promise<NativeAnswer>((ok, no) => {
      const gone = () => no(new DOMException('', 'AbortError'));
      void nativeGet({ url, responseType: 'blob', headers: { Range: `bytes=${from}-${from + STEP - 1}` } })!.then(ok, () => no(new NetError('no-net'))).finally(() => stop.removeEventListener('abort', gone));
      stop.addEventListener('abort', gone, { once: true });
    });
    if (r.status >= 400) throw bad(r.status);
    if (r.status !== 200 && r.status !== 206) throw new NetError('gone'); // a redirect that the phone did not follow, or an answer without a file
    const of = (name: string) => Object.entries(r.headers ?? {}).find(([k]) => k.toLowerCase() === name)?.[1] ?? '';
    const part = await (await fetch(`data:application/octet-stream;base64,${String(r.data).replace(/\s/g, '')}`)).blob();
    // "bytes 0-2097151/5255225": where the piece begins, and how long the whole file is. Without that, or when it does not fit the piece that was asked for, the file would come out cut off or mixed up
    const [, at, total] = /(\d+)-\d+\/(\d+)\s*$/.exec(of('content-range')) ?? [];
    if (r.status !== 206) parts.length = 0; // the whole file came at once, also when pieces of it came before
    else if (+at !== from || !part.size || from + part.size > +total || (from && +total !== all)) throw new NetError('gone');
    type ||= of('content-type');
    parts.push(part); from += part.size;
    all = r.status === 206 ? +total : 0;
    if (all) tell(from / all);
  }
  return new Blob(parts, { type });
}

export async function copyText(s: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(s); return true; } catch { /* older way below */ }
  const a = document.createElement('textarea');
  a.value = s; a.style.cssText = 'position:fixed;left:-99px;top:0;font-size:16px';
  document.body.append(a); a.select(); a.setSelectionRange(0, s.length);
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { /* refused */ }
  a.remove();
  return ok;
}

export const canRecord = () => !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined';

/** What Google says about ads: whether this app `has` any, whether the person must be asked something first, whether ads `may` be fetched, and whether the answers can be changed later.
 *  `small` is about the build, not from Google: false when it has the number of the full-screen ad only, so that no room is kept for a small one. */
export interface AdState { has: boolean; small?: boolean; ask?: boolean; may?: boolean; choices?: boolean; why?: string }
/** The phone's side of the ads: AdsPlugin.java and AdsPlugin.swift. All places and sizes in whole points of the page. */
export interface AdBridge {
  look(): Promise<AdState>; ask(): Promise<AdState>; choices(): Promise<AdState>; begin(): Promise<unknown>;
  size(o: { w: number }): Promise<{ h: number }>;
  banner(o: { on: boolean; seen?: boolean; x?: number; y?: number; w?: number; h?: number }): Promise<unknown>;
  fetchFull(): Promise<{ ready: boolean; why?: string }>; dropFull(): Promise<unknown>; showFull(): Promise<{ shown: boolean; why?: string }>;
  addListener(event: 'banner', f: (e: { here: boolean; why?: string }) => void): unknown;
}
/** Only the two phone apps have it. */
export const adBridge = () => (cap()?.Plugins.KathrikaAds as unknown as AdBridge | undefined) ?? null;

/** What the phone's owner lets the app see: all photos and videos, only those that they pick for it (since Android 14), or none yet. `none`: this build never asks (docs/PACKAGING.md, "The app's own gallery"). */
export interface Right { access: 'all' | 'some' | 'no' | 'none'; /** They said no, and the phone does not ask again: only its settings help. */ never?: boolean; /** What the phone calls it in its settings. */ name?: string }
export type Kinds = 'all' | 'photo' | 'video';
/** Photos and videos of the phone, newest first. A photo is called i and a number, a video v and a number: Android's own numbers for them. `all`: how many there are, also when only some of them are here. */
export interface Lot { all: number; ids: string[]; /** How long each video is, in seconds. -1 for a photo. */ secs: number[]; /** When each was made or changed, in seconds since 1970. */ at: number[] }
/** `cover` is the newest in it. */
export interface Folder { id: string; name: string; n: number; cover: string }
/**
 * The phone's side of the app's own gallery (src/ui/gallery.tsx): PhotosPlugin.java. Only the Android app has it. On an iPhone Apple's picker opens inside the app, shows the
 * whole library with its albums and needs no permission, and Apple asks apps to use that one. A web page cannot look into a phone at all.
 */
export interface PhotosBridge {
  access(): Promise<Right>; ask(): Promise<Right>; settings(): Promise<unknown>;
  list(o: { kinds: Kinds; folder: string; from: number; count: number }): Promise<Lot>;
  folders(o: { kinds: Kinds }): Promise<{ folders: Folder[] }>;
  /** A small square picture of it, or a large one of a photo, as a JPEG file in base64. */
  small(o: { id: string; side: number }): Promise<{ data: string }>; large(o: { id: string; side: number }): Promise<{ data: string }>;
}
export const photosBridge = () => (cap()?.Plugins.KathrikaPhotos as unknown as PhotosBridge | undefined) ?? null;
/** Where the page can play a video of the phone from. */
export const playsAt = (id: string) => cap()?.convertFileSrc(`content://media/external/video/media/${id.slice(1)}`) ?? '';

/** Who needs the screen just now. The phone only knows on and off: the last of them lets it sleep. */
const awake = new Set<object>();
let lamp: WakeLockSentinel | undefined;
async function light() {
  const k = cap()?.Plugins.Kathrika; // web views on older iPhones have no lock of their own
  if (k?.awake) return void (await k.awake({ on: awake.size > 0 }).catch(() => {}));
  const lit = () => !!lamp && !lamp.released;
  if (!awake.size) { void lamp?.release().catch(() => {}); lamp = undefined; } else if (!document.hidden && !lit()) try {
    const l = await navigator.wakeLock.request('screen');
    if (awake.size && !lit()) lamp = l; else void l.release().catch(() => {});
  } catch { /* the browser cannot, or does not want to while the battery is low */ }
}
// a browser takes it back whenever the page is covered
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (!document.hidden && awake.size && !native()) void light(); });
/** Keeps the screen on for as long as something goes on that nobody touches the phone for. Returns the function that lets it sleep again. */
export function stayAwake(): () => void {
  const me = {};
  awake.add(me);
  if (awake.size === 1) void light();
  return () => { if (awake.delete(me) && !awake.size) void light(); };
}

/** Free bytes on the phone. Android's web view may clear what is stored when they run out: `kept` says whether it leaves the projects alone, and `how` how that came about. */
export interface Room { free: number; all: number; /** How often a film is on the phone while it is being saved. */ copies: number; kept?: boolean; how?: string }
/** Only the two phone apps can tell. */
export const room = async (): Promise<Room | null> => { const k = cap()?.Plugins.Kathrika; return k?.room ? ((await k.room()) as Room) : null; };

/** Some room that the app puts aside on the phone while there is plenty. `use` lets go of it, and says whether there was any. */
export const reserve = async (use = false): Promise<boolean> => { const k = cap()?.Plugins.Kathrika; return !!k?.reserve && !!((await k.reserve({ use })) as { freed?: boolean }).freed; };

/** How the phone feels: its battery in degrees, what the phone itself says about its warmth (0 is fine; Android goes up to 6, an iPhone to 3), how full the battery is, and its memory. */
export interface Condition { battery?: number; heat?: number; level?: number; plugged?: boolean; free?: number; memory?: number }
/** Android: which app the phone's gallery is, and how the app asks it for photos and videos. */
export const pickedFrom = async (): Promise<string> => { const k = cap()?.Plugins.Kathrika; return k?.pictures ? String(((await k.pictures()) as { says?: string }).says ?? '') : ''; };
export const condition = async (): Promise<Condition | null> => { const k = cap()?.Plugins.Kathrika; return k?.condition ? ((await k.condition()) as Condition) : null; };

/** One time that the phone closed the app: when, why, how much memory it had, and which part of it. */
export interface End { at: number; why: string; mb?: number; part?: string; text?: string }
/** The last few times. Only Android tells, since version 11. */
export const ends = async (): Promise<End[]> => { const k = cap()?.Plugins.Kathrika; return k?.ends ? ((await k.ends()) as { ends: End[] }).ends : []; };

/** A long job that goes on while another app is on the screen. `tell` says how far it is. With words at the end, whoever is in another app then hears about it. */
export interface Behind { tell(done: number): void; end(said?: { title: string; text: string }): void }
/** Those that are at work: somebody may make the next film while a large one is still on its way to the gallery. The phone has one message for all of them, which shows the newest and stays until the last has ended. */
const jobs: { show(): void }[] = [];
/** Only the Android app can do that. It shows the job in the phone's messages meanwhile. */
export function goOnBehind(title: string, text: string): Behind | null {
  const k = native() === 'android' ? cap()?.Plugins.Kathrika : undefined, say = (o: object) => void k!.working(o).catch(() => {});
  if (!k?.working) return null;
  let shown = -1, at = 0;
  const job = {
    show() { shown = -1; say({ on: true, title, text }); },
    tell(done: number) {
      const percent = Math.floor(done * 100), t = performance.now();
      if (jobs.at(-1) !== job || t - at < (percent === shown ? 30000 : 900)) return; // the same number now and then, as a sign of life
      shown = percent; at = t;
      say({ on: true, percent });
    },
    end(said?: { title: string; text: string }) {
      const i = jobs.indexOf(job);
      if (i < 0) return;
      jobs.splice(i, 1);
      if (!jobs.length) say({ on: false, ...said }); else if (i === jobs.length) jobs[i - 1].show();
    },
  };
  jobs.push(job); job.show();
  void k.messages?.().catch(() => {});
  return job;
}
