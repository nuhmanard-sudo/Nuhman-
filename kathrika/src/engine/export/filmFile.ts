/**
 * A file that belongs to the page, for everything that is too long for memory. What a page puts together in the ordinary way lies in a small room of the browser: on a
 * simulated phone with 4 GB of memory nothing over 168 MB could be read back, and an iPhone keeps all of it in memory. A file has the room of the whole phone.
 */
import { StreamTarget, type StreamTargetChunk } from 'mediabunny';
import { db, freeBytes } from '@/lib/db';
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
export interface FilmFile extends Sink { write(data: Uint8Array<ArrayBuffer>, at: number): Promise<void> }

const FOLDER = 'films', mine = new Set<string>();
/** So much is left free for everything else on the phone. It is looked at after so many bytes. */
const LEAVE = 60e6, LOOK = 32e6;
/** From so many bytes on a film is written into a file. Where that is not possible memory holds it up to the second number, and from there on the browser. */
export const rules = { from: 8e6, most: 110e6 };
let works = true, count = 0;
const folder = async () => (await navigator.storage.getDirectory()).getDirectoryHandle(FOLDER, { create: true });
const pause = (ms: number) => new Promise<void>((r) => { setTimeout(r, ms); });
/** A browser lets go of a file a moment after its writer has ended. */
async function remove(name: string) {
  for (let i = 1; i < 6; i++) try { await (await folder()).removeEntry(name); break; } catch (e) { if ((e as Error).name === 'NotFoundError') break; await pause(i * 100); }
  mine.delete(name);
}

let stays: boolean | undefined;
/**
 * Whether a film can be stored elsewhere and outlive its file. In a private window of Chrome all of this is only memory, and what was stored is gone together with
 * the file: there it would be of no use. A tiny file tells.
 */
async function lasting(): Promise<boolean> {
  if (stays !== undefined) return stays;
  const name = `${Date.now()}-0`, key = 'film-try';
  mine.add(name);
  try {
    const f = await (await folder()).getFileHandle(name, { create: true });
    if (!f.createWritable) return (stays = true); // Safari, where private windows have no such files
    const w = await f.createWritable();
    await w.write('1'); await w.close();
    await db.spare('kv', key, await f.getFile());
    await remove(name);
    return (stays = await (await db.get<Blob>('kv', key))!.text().then((x) => x === '1', () => false));
  } catch { return false; } finally { void remove(name); void db.del('kv', key).catch(() => {}); }
}

/** The files behind films that are finished. */
const behind = new WeakMap<Blob, () => Promise<void>>();
/** Whether it lies in such a file. To stay it has to be stored somewhere else. */
export const inFile = (b: Blob) => behind.has(b);
/** The same for a film that is put together from such a file and more. `drop` gives the file back. */
export const liesIn = (b: Blob, drop: () => Promise<void>): Blob => { behind.set(b, drop); return b; };
/** Nobody needs this film any more. If it lies in a file of its own that goes now, and the film cannot be read after that. */
export async function letGo(b?: Blob | null): Promise<void> { await (b && behind.get(b)?.()); }

/** Where to put a film of about `size` bytes while it is made. Null when it is small enough for memory. */
export const sinkFor = async (size: number): Promise<Sink | null> => (size > rules.from ? await filmFile({ small: size < rules.most ? size : 0 }) : null) ?? (size > rules.most ? blobTarget() : null);
/** Makes a film, and begins once more when the file for it breaks. The second time it gets none. */
export const twice = <T,>(make: () => Promise<T>): Promise<T> => make().catch((e: unknown) => { if (e instanceof FileLost) return make(); throw e; });

/** Null where the browser has no such files, as for a page inside another page, and where `small`, the size of what memory could hold as well, would take the phone's last room. `again` keeps the room for a second copy of what is in it. */
export async function filmFile({ small = 0, again = false } = {}): Promise<FilmFile | null> {
  if (!works || typeof Worker === 'undefined' || !navigator.storage?.getDirectory) return null;
  if ((small && ((await freeBytes()) ?? Infinity) < small * 2 + LEAVE) || !(await lasting())) return null;
  const name = `${Date.now()}-${++count}`, w = new Worker(new URL('./filmFile.worker.ts', import.meta.url), { type: 'module' });
  let line: Promise<unknown> = Promise.resolve(), looked = 0, open = true, asked = 0;
  const ask = (m: Order, pass: Transferable[]) => new Promise<Answer>((ok) => {
    const n = ++asked;
    w.onmessage = (e: MessageEvent<Answer>) => { if (e.data.n === n) ok(e.data); };
    w.onerror = (e) => ok({ n, err: e.message || 'the worker did not start' });
    w.postMessage({ ...m, n }, pass);
  });
  /** One after the other. */
  const order = (m: Order, pass: Transferable[] = [], ms = 60000): Promise<void> => {
    const job = line.then(async () => {
      const a = await within(ms, ask(m, pass), 'the storage');
      if (a.full) throw new NoRoom();
      if (a.err) throw new FileLost(a.err);
    });
    line = job.catch(() => {});
    return job;
  };
  const lost = (e: unknown) => { if (e instanceof NoRoom) return e; works = false; console.warn('no file for a film', String(e)); return e instanceof FileLost ? e : new FileLost(String(e)); };
  const drop = async () => {
    if (open) { open = false; await Promise.race([ask({ op: 'close' }, []), pause(2000)]); w.terminate(); }
    await remove(name);
  };
  mine.add(name);
  try { await order({ op: 'open', folder: FOLDER, name }, [], 8000); } catch (e) { lost(e); open = false; w.terminate(); void remove(name); return null; }
  const write = async (data: Uint8Array<ArrayBuffer>, at: number) => {
    const end = at + data.length;
    if (end >= looked) { looked = end + LOOK; if (((await freeBytes()) ?? Infinity) < LEAVE + (again ? end : 0)) throw new NoRoom(); }
    const own = data.slice();
    try { await order({ op: 'write', at, data: own }, [own.buffer]); } catch (e) { throw lost(e); }
  };
  return {
    target: new StreamTarget(new WritableStream<StreamTargetChunk>({ write: (x) => write(x.data, x.position) }), { chunked: true, chunkSize: 4 << 20 }),
    write,
    async blob(type) {
      try {
        await order({ op: 'close' });
        open = false; w.terminate();
        const f = await (await (await folder()).getFileHandle(name)).getFile(), b = f.slice(0, f.size, type);
        await b.slice(Math.max(0, b.size - 1)).arrayBuffer();
        behind.set(b, drop);
        return b;
      } catch (e) { const why = lost(e); await drop(); throw why; }
    },
    drop,
  };
}

/** Throws away what was left behind when the app was closed over it: files older than `age` ms. Says how many there were. */
export async function clearFilms(age = 0): Promise<number> {
  let n = 0;
  try {
    const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(FOLDER), old: string[] = [];
    for await (const x of (dir as unknown as { keys(): AsyncIterable<string> }).keys()) if (!mine.has(x) && !(Date.now() - parseInt(x) < age)) old.push(x);
    for (const x of old) await dir.removeEntry(x).then(() => { n++; }, () => {}); // another window may be writing it
  } catch { /* there is no such folder, or there are no such files at all */ }
  return n;
}
