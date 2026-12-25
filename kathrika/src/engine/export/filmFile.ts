/**
 * A file that belongs to the page, for everything that is too long for memory. What a page puts together in the ordinary way lies in a small room of the browser: on a
 * simulated phone with 4 GB of memory nothing over 168 MB could be read back, and an iPhone keeps all of it in memory. A file has the room of the whole phone.
 */
import { StreamTarget, type StreamTargetChunk } from 'mediabunny';
import { db, freeBytes, MUCH } from '@/lib/db';
import { NoRoom, within } from '../stop';
import { blobTarget } from './blobTarget';
import type { Answer, Order } from './filmFile.worker';

/** The file cannot be written or read, for another reason than the room. Whoever fills it has to begin again, and gets none the next time. */
export class FileLost extends Error {}
/** Where a film goes while it is made. */
export interface Sink {
  target: StreamTarget;
  /** What was written, complete. */
  blob(type: string): Promise<Blob>;
  /** It will not be finished. */
  drop(): Promise<void>;
}
export interface FilmFile extends Sink {
  readonly name: string;
  write(data: Uint8Array<ArrayBuffer>, at: number): Promise<void>;
  /** With `size` only so much of it: more can be there when the last of it could be written only in part. */
  blob(type: string, size?: number): Promise<Blob>;
}

const FOLDER = 'films', mine = new Set<string>();
/** So much is left free for everything else on the phone. It is looked at after so many bytes. */
const LEAVE = 60e6, LOOK = 32e6;
/** From so many bytes on a film is written into a file. Where that is not possible memory holds it up to the second number, and from there on the browser. */
export const rules = { from: 8e6, most: 110e6 };
let works = true, count = 0;
const folder = async () => (await navigator.storage.getDirectory()).getDirectoryHandle(FOLDER, { create: true });
const pause = (ms: number) => new Promise<void>((r) => { setTimeout(r, ms); });
/** A worker for one file, and a way to ask it for something. */
function hand() {
  let w: Worker | undefined, asked = 0;
  try { w = new Worker(new URL('./filmFile.worker.ts', import.meta.url), { type: 'module' }); } catch { /* not allowed on this page */ }
  return {
    ask: (m: Order, pass: Transferable[] = []) => new Promise<Answer>((ok) => {
      const n = ++asked;
      if (!w) return ok({ n, err: 'no worker' });
      w.onmessage = (e: MessageEvent<Answer>) => { if (e.data.n === n) ok(e.data); };
      w.onerror = (e) => ok({ n, err: e.message || 'the worker did not start' });
      w.postMessage({ ...m, n }, pass);
    }),
    end: () => w?.terminate(),
  };
}
/** Tries a few times: a browser lets go of a file a moment after its writer has ended. */
const insist = async (job: () => Promise<boolean>, times = 5): Promise<boolean> => {
  for (let i = 1; i <= times; i++) { if (await job()) return true; if (i < times) await pause(i * 100); }
  return false;
};
/** How much the browser believes that the page has in files. Only Chrome tells. */
const listed = async (): Promise<number> => ((await navigator.storage.estimate?.()) as { usageDetails?: { fileSystem?: number } } | undefined)?.usageDetails?.fileSystem ?? 0; // iOS 16 cannot be asked at all
/**
 * Takes a film's file away, and says whether it is gone. It is emptied first, in the same way as it was filled. Chrome has a list of how much a page has stored, and what is written
 * by a worker does not get into it, but a file that is deleted is taken off with its full size. The list then says less than nothing, and older versions (133, for one) read that as
 * 4 GB: on a phone with little storage nothing at all could be stored any more after the first long film.
 */
async function remove(name: string, times?: number): Promise<boolean> {
  const h = hand(), gone = await insist(async () => { const a = await Promise.race([h.ask({ op: 'remove', folder: FOLDER, name }), pause(4000)]); return !!a && (!a.err || !!a.none); }, times);
  h.end(); mine.delete(name);
  if (gone) await forgetTake(name);
  return gone;
}

/**
 * Recordings that nobody has in the library yet are written down by the name of their file, so that the next start finds them when the phone closes the app over them. `tries`: how
 * often a start has begun with it. The window in which one is made holds a lock on it, by which another window of a browser sees that it is not lost.
 */
interface Note { type: string; tries?: number }
const TAKE = 'take:', locks = new Map<string, () => void>();
const hold = (name: string) => { locks.set(name, () => {}); void navigator.locks?.request(TAKE + name, () => new Promise<void>((free) => { if (locks.has(name)) locks.set(name, free); else free(); })).catch(() => {}); };
export async function noteTake(name: string, type: string): Promise<void> { hold(name); await db.put('kv', TAKE + name, { type } satisfies Note).catch(() => {}); }
/** It is in the library, or thrown away. */
export async function forgetTake(name?: string): Promise<void> { if (!name) return; locks.get(name)?.(); locks.delete(name); await db.del('kv', TAKE + name).catch(() => {}); }
/** Recordings over which the app was closed. From now on they are in the hands of this window. */
export async function lostTakes(): Promise<Blob[]> {
  const out: Blob[] = [], notes = (await db.keys('kv').catch(() => [])).filter((k) => k.startsWith(TAKE)), others = new Set(notes.length ? ((await navigator.locks?.query().catch(() => null))?.held ?? []).map((l) => l.name) : []);
  for (const key of notes) {
    const name = key.slice(TAKE.length), note = mine.has(name) || others.has(key) ? undefined : await db.get<Note>('kv', key).catch(() => undefined);
    if (!note) continue;
    const tries = (note.tries ?? 0) + 1, b = tries > 2 ? null : await openFilm(name, note.type); // twice the app was closed over it once more: it may be the reason
    if (!b) { await forgetTake(name); continue; }
    hold(name); await db.put('kv', key, { ...note, tries } satisfies Note).catch(() => {});
    out.push(b);
  }
  return out;
}

let stays: boolean | undefined;
/**
 * Whether a film can be stored elsewhere and outlive its file. In a private window of Chrome all of this is only memory, and what was stored is gone together with
 * the file: there it would be of no use. A tiny file tells.
 */
async function lasting(): Promise<boolean> {
  if (stays !== undefined) return stays;
  if (!copiesAtOnce()) return folder().then(() => (stays = true), () => false); // its private windows have no such files
  const name = `${Date.now()}-0`, key = 'film-try', away = () => insist(async () => (await folder()).removeEntry(name).then(() => true, (e: Error) => e.name === 'NotFoundError')).then(() => { mine.delete(name); }); // this way of writing gets into Chrome's list
  mine.add(name);
  try {
    await listed(); // if it has not counted yet it does so now, before there is a film
    const f = await (await folder()).getFileHandle(name, { create: true }), w = await f.createWritable();
    await w.write('1'); await w.close();
    await db.spare('kv', key, await f.getFile());
    await away();
    return (stays = await (await db.get<Blob>('kv', key))!.text().then((x) => x === '1', () => false));
  } catch { return false; } finally { void away().catch(() => {}); void db.del('kv', key).catch(() => {}); }
}

/** The files behind films that are finished. */
const behind = new WeakMap<Blob, () => Promise<void>>(), names = new WeakMap<Blob, string>(), parts = new WeakMap<Blob, string>();
/** Whether it lies in such a file. To stay it has to be stored somewhere else. */
export const inFile = (b: Blob) => behind.has(b);
/** The same for a film that is put together from such a file and more. */
export const liesIn = (b: Blob, file: Pick<FilmFile, 'name' | 'drop'>): Blob => { behind.set(b, file.drop); parts.set(b, file.name); return b; };
/** What the file is called in which it lies, and nothing else in that file. After the next start `openFilm` finds it by that. */
export const filmName = (b: Blob) => names.get(b);
/** The name by which a recording was written down. */
export const takeName = (b: Blob) => names.get(b) ?? parts.get(b);
export async function openFilm(name: string, type: string): Promise<Blob | null> {
  mine.add(name);
  try {
    const f = await (await (await folder()).getFileHandle(name)).getFile(), b = f.slice(0, f.size, type);
    if (!f.size) throw new Error('empty');
    behind.set(b, async () => { await remove(name); }); names.set(b, name);
    return b;
  } catch { mine.delete(name); return null; }
}
/** Nobody needs this film any more. If it lies in a file of its own that goes now, and the film cannot be read after that. */
export async function letGo(b?: Blob | null): Promise<void> { await (b && behind.get(b)?.()); }
/**
 * Whether what is stored can be read at once without the file that it came from. Chrome copies, and hands out the copy. Safari copies too, but as long as the page knows the file it
 * hands out that very file, and its copy only after the next start: a film whose file is taken away before that cannot be read any more (tried with its engine, 2.52, and iOS 26.5).
 */
export const copiesAtOnce = () => /Chrome\/\d/.test(navigator.userAgent);
const beside = new Map<string, Blob>();
/** When this window was opened, or the app. A page that is only loaded again is still the same one: Safari may go on for a while with what the page before it knew. */
const began = (() => { try { return +(sessionStorage['kathrika.began'] ??= Date.now()); } catch { return Date.now(); } })();
/** It is in the storage now, under this name. Its own file goes, or stays beside it until the next start or `unstored`. */
export async function stored(b: Blob, name: string): Promise<void> { if (copiesAtOnce()) await letGo(b); else if (inFile(b)) beside.set(name, b); }
/** What had this name has been taken out of the storage. */
export function unstored(name: string): void { const b = beside.get(name); beside.delete(name); void letGo(b); }

/** Where to put a film of about `size` bytes while it is made. Null when it is small enough for memory. */
export const sinkFor = async (size: number): Promise<Sink | null> => (size > rules.from ? await filmFile({ small: size < rules.most ? size : 0 }) : null) ?? (size > rules.most ? blobTarget() : null);
/** Makes a film, and begins once more when the file for it breaks. The second time it gets none. */
export const twice = <T,>(make: () => Promise<T>): Promise<T> => make().catch((e: unknown) => { if (e instanceof FileLost) return make(); throw e; });

/** Null where the browser has no such files, as for a page inside another page, and where `small`, the size of what memory could hold as well, would take the phone's last room. `again` keeps the room for a second copy of what is in it, and for what the storage wants to be left beside that one. */
export async function filmFile({ small = 0, again = false } = {}): Promise<FilmFile | null> {
  if (!works || typeof Worker === 'undefined' || !navigator.storage?.getDirectory) return null;
  if ((small && ((await freeBytes()) ?? Infinity) < small * 2 + LEAVE) || !(await lasting())) return null;
  const name = `${Date.now()}-${++count}`, { ask, end: leave } = hand();
  let line: Promise<unknown> = Promise.resolve(), looked = 0, open = true;
  /** One after the other. */
  const order = (m: Order, pass: Transferable[] = [], ms = 60000): Promise<void> => {
    const job = line.then(async () => {
      const a = await within(ms, ask(m, pass), 'the storage');
      // a web view that has used up its own share, as an iPhone's before iOS 17, which cannot be asked for it: memory may still hold the film
      if (a.full) throw ((await freeBytes()) ?? 0) > 1e9 ? new FileLost('the page has no room, the phone has') : new NoRoom();
      if (a.err) throw new FileLost(a.err);
    });
    line = job.catch(() => {});
    return job;
  };
  const lost = (e: unknown) => { if (e instanceof NoRoom) return e; works = false; console.warn('no file for a film', String(e)); return e instanceof FileLost ? e : new FileLost(String(e)); };
  const drop = async () => {
    if (open) { open = false; await Promise.race([ask({ op: 'close' }), pause(2000)]); leave(); }
    await remove(name);
  };
  mine.add(name);
  try { await order({ op: 'open', folder: FOLDER, name }, [], 8000); } catch (e) { lost(e); open = false; leave(); void remove(name); return null; }
  const write = async (data: Uint8Array<ArrayBuffer>, at: number) => {
    const end = at + data.length;
    if (end >= looked) { looked = end + (again ? LOOK / 4 : LOOK); if (((await freeBytes()) ?? Infinity) < (again ? end + MUCH + 1.25 * LOOK : LEAVE)) throw new NoRoom(); } // it grows on until it is looked at again, and with `again` each byte counts twice
    const own = data.slice();
    try { await order({ op: 'write', at, data: own }, [own.buffer]); } catch (e) { throw lost(e); }
  };
  return {
    name,
    target: new StreamTarget(new WritableStream<StreamTargetChunk>({ write: (x) => write(x.data, x.position) }), { chunked: true, chunkSize: 4 << 20 }),
    write,
    async blob(type, size) {
      try {
        await order({ op: 'close', size });
        open = false; leave();
        const f = await (await (await folder()).getFileHandle(name)).getFile(), b = f.slice(0, f.size, type);
        await b.slice(Math.max(0, b.size - 1)).arrayBuffer();
        behind.set(b, drop); names.set(b, name);
        return b;
      } catch (e) { const why = lost(e); await drop(); throw why; }
    },
    drop,
  };
}

const PIECE = 4 << 20;
/** Whether the storage takes a part of a larger file as it is, and copies nothing else. Chrome does. Safari stores all of the file behind it, and reads it from its beginning. */
export const takesParts = copiesAtOnce;
/** A part of a larger file, as something that can be stored: where `takesParts` says no, a file of its own, or a copy in memory on a page without files. `letGo` gives the file back. */
export async function ownCopy(part: Blob, type: string): Promise<Blob> {
  if (takesParts()) return part.slice(0, part.size, type);
  const inMemory = async () => new Blob([await part.arrayBuffer()], { type }), f = part.size > rules.from ? await filmFile({ again: true }) : null;
  if (!f) return inMemory();
  try {
    for (let at = 0; at < part.size; at += PIECE) await f.write(new Uint8Array(await part.slice(at, at + PIECE).arrayBuffer()), at);
    return await f.blob(type);
  } catch (e) { await f.drop(); if (e instanceof FileLost) return inMemory(); throw e; }
}

/** Throws away what was left behind when the app was closed over it: files older than `age` ms, and in Safari none of this window's own. Says how many there were. */
export async function clearFilms(age = 0): Promise<number> {
  let n = 0;
  try {
    const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(FOLDER), old: string[] = [];
    let all = 0;
    for await (const [x, f] of (dir as unknown as { entries(): AsyncIterable<[string, FileSystemFileHandle]> }).entries()) {
      all += (await f.getFile()).size;
      if (!mine.has(x) && !(Date.now() - parseInt(x) < age) && (copiesAtOnce() || parseInt(x) < began)) old.push(x);
    }
    // when the browser has counted anew with these files, which it does now and then at a start, they are in its list and are taken off as a whole
    const known = old.length > 0 && (await listed()) >= all;
    for (const x of old) if (known ? await dir.removeEntry(x).then(() => true, () => false) : await remove(x, 1)) n++; // another window may be writing it
  } catch { /* there is no such folder, or there are no such files at all */ }
  return n;
}
