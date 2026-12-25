/**
 * On-device storage. Falls back to memory where the browser forbids IndexedDB (private windows, sandboxed pages).
 *
 * On a phone without any room left a browser stops in the middle of writing, closes the storage and leaves it closed, also when there is room again. Even files
 * that were read from it before cannot be read any more. So where the free room is known, the last of it is left alone, and a storage that has broken is opened
 * anew. What could not be written waits in memory and is tried again until it is there. Whoever reads gets what waits, as if it were stored.
 */
import { signal } from '@preact/signals';

export type Store = 'projects' | 'assets' | 'blobs' | 'kv' | 'fonts';
const STORES: Store[] = ['projects', 'assets', 'blobs', 'kv', 'fonts'];
const mem = new Map<Store, Map<string, unknown>>(STORES.map((s) => [s, new Map()]));
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const named = (e: unknown, names: RegExp) => names.test((e as Error | undefined)?.name ?? '');

/* ------------------------------------------------------------------ opening */

let opening: Promise<IDBDatabase | null> | null = null, live: IDBDatabase | null = null, worked = false, broken = false;
/** How often the storage was opened anew after it had broken. Files that came from it have to be fetched once more then. */
export const renewed = signal(0);
/** False when nothing will survive closing the app. */
export let durable = true;
/** The storage is there, but it does not open. What is in it cannot be read, and nothing may be written over it. */
export const shut = signal(false);
/** Works on without it. */
export const goWithout = () => { durable = false; opening = Promise.resolve(null); shut.value = false; };

const attempt = () => new Promise<IDBDatabase>((resolve, reject) => {
  const r = indexedDB.open('kathrika', 1);
  r.onupgradeneeded = () => { for (const s of STORES) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); };
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => reject(r.error);
  r.onblocked = () => reject(new Error('blocked'));
});
function drop(d: IDBDatabase) { d.close(); if (live === d) live = opening = null; }

function open(): Promise<IDBDatabase | null> {
  return (opening ??= (async () => {
    for (let n = 0; ; n++) {
      try {
        const d = await attempt();
        d.onversionchange = () => drop(d);
        d.onclose = () => { broken = true; drop(d); soon(0); }; // often the only sign of it, and nobody may ask for anything for a long time
        live = d; worked = true; shut.value = false;
        if (broken) { broken = false; renewed.value++; tell(); }
        return d;
      } catch (e) {
        // not for this window at all, or only not at the moment
        if (!worked && (typeof indexedDB === 'undefined' || !indexedDB || named(e, /^(Security|InvalidState|NotSupported|InvalidAccess|Type)Error$/))) { durable = false; return null; }
        if (await useReserve()) continue; // opening needs some room too
        if (!worked && n < 2) { await pause(300 * (n + 1)); continue; }
        opening = null; shut.value = !worked;
        if (worked) { broken = true; tell(); soon(5000); }
        throw e;
      }
    }
  })());
}

/** `f` gives null when there is nothing to do any more. */
async function run<T>(store: Store, mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest | null, m: (map: Map<string, unknown>) => T): Promise<T> {
  for (let anew = false; ; anew = true) {
    const d = await open();
    if (!d) return m(mem.get(store)!);
    try {
      return await new Promise<T>((resolve, reject) => {
        const tx = d.transaction(store, mode), r = f(tx.objectStore(store));
        if (!r) return resolve(undefined as T);
        tx.oncomplete = () => resolve(r.result as T);
        tx.onabort = () => reject(tx.error ?? new Error('storage'));
      });
    } catch (e) {
      if (anew || !named(e, /^(InvalidState|Unknown)Error$/)) throw e;
      broken ||= live === d;
      drop(d);
    }
  }
}
/** `still` is asked at the last moment, also when the storage had to be opened anew: what was replaced or deleted meanwhile must not come back. */
const write = (s: Store, k: string, v: unknown, still: () => boolean) => run<unknown>(s, 'readwrite', (o) => (still() ? o.put(v, k) : null), (m) => { if (still()) m.set(k, v); });

/* ------------------------------------------------------------------ what waits */

interface Wait { s: Store; k: string; v: unknown; size: number; /** Its turn. */ n: number; /** When a big file is tried again, and how long after that. */ at: number; rest: number; done: Promise<void>; end(): void }
const waits = new Map<string, Wait>(), turns = new Map<string, number>();
const at = (s: Store, k: string) => `${s}/${k}`, turn = (key: string) => { const n = (turns.get(key) ?? 0) + 1; turns.set(key, n); return n; };
/** Whether nothing newer has come for the same place since that turn. */
const newest = (key: string, n: number) => turns.get(key) === n;
/** Something that the person has made is not stored yet, because there is no room for it: their work, or also files. */
export const waiting = signal<'' | 'work' | 'files'>('');
/** The room that was put aside for this has been used, so the phone is full, although everything is stored. */
export const brim = signal(false);

/** From this size on a file is not tried again and again. */
const BIG = 4e6;
/** How much room is left alone: by everything, by small things that can be made anew, and by big files. A phone that is filled to the brim cannot do anything any more. */
const LAST = 4e6, SOME = 20e6;
export const MUCH = 100e6;
export interface RoomRules {
  /** Throws away what can be made anew, and says whether there was anything. */
  giveUp(): Promise<boolean>;
  /** Free bytes of the phone, where that is known. */
  left(): Promise<number | undefined>;
  /** Lets go of some room that was put aside while there was plenty, and says whether there was any. */
  reserve(): Promise<boolean>;
}
let rules: RoomRules = { giveUp: async () => false, left: async () => undefined, reserve: async () => false };
export const roomRules = (r: Partial<RoomRules>) => { rules = { ...rules, ...r }; };
/** A phone that does not answer must not keep anything from being stored. */
const soonest = <T>(job: Promise<T>, none: T, ms = 2000): Promise<T> => Promise.race([job.catch(() => none), pause(ms).then(() => none)]);
/** Free bytes of the phone, where that is known. */
export const freeBytes = () => soonest(rules.left(), undefined);
/** Whether files of these sizes, stored one after the other, would all be let in. For whoever has to fetch them first. */
export const roomFor = async (sizes: number[]) => !sizes.some((s) => s > BIG) || ((await freeBytes()) ?? Infinity) >= sizes.reduce((n, s) => n + s, 0) + MUCH;
/** Making room takes a slow phone longer than an answer does. Without it nothing can be stored, so there is nothing to hurry for. */
const useReserve = async () => { const had = await soonest(rules.reserve(), false, 10e3); if (had) brim.value = true; return had; };

const sizeOf = (v: unknown) => (v instanceof Blob ? v.size : 0);
async function fit(s: Store, k: string, v: unknown, still = () => true, spare = false) {
  const size = sizeOf(v);
  if (((await freeBytes()) ?? Infinity) < size + (size > BIG ? MUCH : spare ? SOME : LAST)) throw new Error('no room');
  await write(s, k, v, still);
}
/** The fault lies in what is to be stored: a file that cannot be read any longer. That will not get better. */
const hopeless = (e: unknown) => named(e, /^(DataClone|NotReadable|NotFound)Error$/) || (named(e, /^DataError$/) && !/IOError/.test((e as Error).message)) || /preparing Blob/.test((e as Error | undefined)?.message ?? '');

let timer: ReturnType<typeof setTimeout> | undefined, trying: Promise<boolean> | null = null, quiet = 0;
function tell() { waiting.value = quiet > 0 ? '' : [...waits.values()].some((w) => w.s === 'blobs') ? 'files' : waits.size || broken ? 'work' : ''; }
function soon(ms: number) { clearTimeout(timer); timer = setTimeout(() => void writeWaiting(), ms); }
function away(key: string) { const w = waits.get(key); waits.delete(key); w?.end(); }

async function put(s: Store, k: string, v: unknown): Promise<void> {
  const key = at(s, k), n = turn(key), still = () => newest(key, n);
  let gave = false;
  for (;;) {
    try { await fit(s, k, v, still); if (still()) away(key); break; } catch (e) {
      if (hopeless(e)) throw e;
      if (!still()) break; // there is something newer
      if (!gave && (gave = await rules.giveUp().catch(() => false))) continue;
      if (!gave && sizeOf(v) <= BIG && (await useReserve())) continue;
      if (!still()) break;
      console.warn('no room to store', s, sizeOf(v), e);
      let end = () => {};
      const done = new Promise<void>((r) => { end = r; });
      away(key);
      waits.set(key, { s, k, v, size: sizeOf(v), n, at: 0, rest: 15e3, done, end });
      if (gave) quiet = 3; // a browser takes a few seconds to free the room
      soon(gave ? 3000 : 5000);
      break;
    }
  }
  tell();
}

/** Tries to store what waits, the small things first, and big files less and less often, unless somebody asks for it (`now`). True when nothing waits any more. */
export const writeWaiting = (now = false): Promise<boolean> => (trying ??= (async () => {
  if (broken) await open().catch(() => {});
  for (const [key, w] of [...waits].sort((a, b) => a[1].size - b[1].size)) {
    const still = () => waits.get(key) === w && newest(key, w.n);
    if (!still() || (!now && w.at > Date.now())) continue;
    try { await fit(w.s, w.k, w.v, still).catch(async (e) => { if (hopeless(e) || w.size > BIG || !still() || !(await useReserve())) throw e; await fit(w.s, w.k, w.v, still); }); if (still()) away(key); } catch (e) {
      if (hopeless(e)) { console.warn('cannot be stored at all', w.s, w.size, e); if (still()) away(key); continue; }
      if (!still()) continue;
      if (w.size <= BIG) break; // then nothing else fits either
      w.at = Date.now() + w.rest; w.rest = Math.min(w.rest * 2, 600e3);
    }
  }
  quiet--; tell();
  if (waits.size || broken) soon(5000);
  return !waits.size && !broken;
})().finally(() => { trying = null; }));

/* ------------------------------------------------------------------ for everybody */

export const db = {
  get: async <T>(s: Store, k: string): Promise<T | undefined> => { const w = waits.get(at(s, k)); return w ? (w.v as T) : run<T | undefined>(s, 'readonly', (o) => o.get(k), (m) => m.get(k) as T | undefined); },
  /** Stores it, or keeps it waiting until there is room. */
  put,
  /** For what can be made anew: fails when there is no room. */
  spare: (s: Store, k: string, v: unknown) => { const key = at(s, k), n = turns.get(key); return fit(s, k, v, () => turns.get(key) === n, true); },
  /** Comes back when it is really stored, or has been replaced or deleted. */
  stored: async (s: Store, k: string): Promise<void> => { await waits.get(at(s, k))?.done; },
  waits: (s: Store, k: string) => waits.has(at(s, k)),
  /** So much room the largest thing needs that waits. */
  lacking: () => Math.max(0, ...[...waits.values()].map((w) => w.size + (w.size > BIG ? MUCH : LAST))),
  del: async (s: Store, k: string): Promise<void> => { const key = at(s, k), n = turn(key); away(key); await run<unknown>(s, 'readwrite', (o) => (newest(key, n) ? o.delete(k) : null), (m) => m.delete(k)); tell(); if (waits.size) soon(1500); },
  /** Everything. Fails when a single one cannot be read. */
  all: async <T>(s: Store): Promise<T[]> => {
    const l = await run<T[]>(s, 'readonly', (o) => o.getAll(), (m) => [...m.values()] as T[]), w = [...waits.values()].filter((x) => x.s === s);
    return w.length ? [...l.filter((x) => !w.some((y) => y.k === (x as { id?: string }).id)), ...w.map((y) => y.v as T)] : l;
  },
  /** Everything that can be read, and the keys of what cannot: one damaged record must not hide all the others. Fails when the storage gives no answer at all. */
  most: async <T>(s: Store): Promise<{ list: T[]; lost: string[] }> => {
    let why: unknown;
    try { return { list: await db.all<T>(s), lost: [] }; } catch (e) { why = e; }
    const list: T[] = [], lost: string[] = [];
    for (const k of await db.keys(s)) try { const v = await db.get<T>(s, k); if (v !== undefined) list.push(v); } catch { lost.push(k); }
    if (!list.length && !lost.length) throw why;
    console.warn('cannot be read:', s, lost.length, 'of', list.length + lost.length, why);
    return { list, lost };
  },
  keys: async (s: Store): Promise<string[]> => [...new Set([...(await run<IDBValidKey[]>(s, 'readonly', (o) => o.getAllKeys(), (m) => [...m.keys()])).map(String), ...[...waits.values()].filter((w) => w.s === s).map((w) => w.k)])],
};

/** Asks the browser not to clear drafts when space runs low. */
export const keepStorage = () => navigator.storage?.persist?.().catch(() => false);
