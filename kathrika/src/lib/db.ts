/** On-device storage. Falls back to memory where the browser forbids IndexedDB (private windows, sandboxed pages). */

export type Store = 'projects' | 'assets' | 'blobs' | 'kv' | 'fonts';
const STORES: Store[] = ['projects', 'assets', 'blobs', 'kv', 'fonts'];
const mem = new Map<Store, Map<string, unknown>>(STORES.map((s) => [s, new Map()]));

let opening: Promise<IDBDatabase | null> | null = null;
/** False when nothing will survive closing the app. */
export let durable = true;

function open(): Promise<IDBDatabase | null> {
  return (opening ??= new Promise((resolve) => {
    const fail = () => { durable = false; resolve(null); };
    try {
      const r = indexedDB.open('kathrika', 1);
      r.onupgradeneeded = () => { for (const s of STORES) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); };
      r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); resolve(r.result); };
      r.onerror = fail;
      r.onblocked = fail;
    } catch { fail(); }
  }));
}

async function run<T>(store: Store, mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest, m: (map: Map<string, unknown>) => T): Promise<T> {
  const db = await open();
  if (!db) return m(mem.get(store)!);
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const r = f(tx.objectStore(store));
    tx.oncomplete = () => resolve(r.result as T);
    tx.onerror = tx.onabort = () => reject(tx.error ?? new Error('storage'));
  });
}

export const db = {
  get: <T>(s: Store, k: string) => run<T | undefined>(s, 'readonly', (o) => o.get(k), (m) => m.get(k) as T | undefined),
  put: (s: Store, k: string, v: unknown) => run<unknown>(s, 'readwrite', (o) => o.put(v, k), (m) => m.set(k, v)).then(() => {}),
  del: (s: Store, k: string) => run<unknown>(s, 'readwrite', (o) => o.delete(k), (m) => m.delete(k)).then(() => {}),
  all: <T>(s: Store) => run<T[]>(s, 'readonly', (o) => o.getAll(), (m) => [...m.values()] as T[]),
  keys: (s: Store) => run<IDBValidKey[]>(s, 'readonly', (o) => o.getAllKeys(), (m) => [...m.keys()]).then((k) => k.map(String)),
};

/** Asks the browser not to clear drafts when space runs low. */
export const keepStorage = () => navigator.storage?.persist?.().catch(() => false);
