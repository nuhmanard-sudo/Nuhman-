/** The browser's side of the storage, played for the tests. */
import { vi } from 'vitest';

export const fault = (name: string, message = '') => Object.assign(new Error(message), { name });
export type Rows = Map<string, Map<string, unknown>>;
type Request = { result?: unknown; error?: unknown; onsuccess?(): void; onerror?(): void; onupgradeneeded?(): void };
type Tx = { error?: unknown; oncomplete?(): void; onabort?(): void };

/**
 * It behaves the way Chromium does on a disk without any room: writing breaks the connection. It stays broken, also when there is room again, until the storage is opened anew.
 * With `kept` it is the same phone as before. With `copies` whoever reads gets a copy, as from a real one: two windows then have nothing in common but what is stored.
 */
export function storage({ kept = new Map() as Rows, copies = false } = {}) {
  const it = {
    kept, full: false, /** So full that it does not even open. */ brim: false, refuse: '', opened: 0, tried: [] as string[], /** Keys of what was damaged, such as projects/p1. */ damaged: new Set<string>(),
    /** What cannot be stored although there is room. */ bad: (_place: string) => false, /** How long the next thing takes that is written, in milliseconds. */ slow: 0,
    /** The browser closes it, without having been asked for anything. */ quit: () => {}, of: (s: string) => Object.fromEntries(kept.get(s) ?? []) as Record<string, any>,
  };
  const later = (f: () => void) => void Promise.resolve().then(f), copy = <T>(v: T): T => (copies && v !== undefined ? structuredClone(v) : v);
  let line: Promise<void> = Promise.resolve();
  const open = () => {
    const r: Request = {};
    later(() => {
      if (it.refuse || it.brim) { r.error = fault(it.refuse || 'QuotaExceededError'); return r.onerror?.(); }
      it.opened++;
      let dead = false;
      const read = (s: string, k: string) => { if (it.damaged.has(`${s}/${k}`)) throw fault('UnknownError', 'Failed to read large IndexedDB value'); return copy(kept.get(s)!.get(k)); };
      const d = r.result = {
        onclose: undefined as (() => void) | undefined, objectStoreNames: { contains: (s: string) => kept.has(s) }, createObjectStore: (s: string) => kept.set(s, new Map()), close() { dead = true; },
        transaction(s: string) {
          if (dead) throw fault('InvalidStateError', 'The database connection is closing.');
          const tx: Tx = {}, m = kept.get(s)!;
          const ask = (f: () => unknown, writes = false) => {
            const q: Request = {}, act = () => {
              if (writes && it.full) { dead = true; tx.error = fault('UnknownError', 'FILE_ERROR_NO_SPACE'); return tx.onabort?.(); }
              try { q.result = f(); } catch (e) { tx.error = e; return tx.onabort?.(); }
              tx.oncomplete?.();
            }, ms = writes ? it.slow : 0;
            // one after the other, in the order in which they were asked for
            if (ms || line !== none) { line = line.then(() => (ms ? new Promise((ok) => setTimeout(ok, ms)) : undefined)).then(act); const mine = line; void mine.then(() => { if (line === mine) line = none; }); } else later(act);
            return q;
          };
          const put = (v: unknown, k: string) => {
            if (v === 'unreadable' || it.bad(`${s}/${k}`)) { later(() => { tx.error = fault('DataError', 'Failed to write blobs (InvalidBlob)'); tx.onabort?.(); }); return {}; }
            it.tried.push(k);
            const c = copy(v);
            return ask(() => { it.damaged.delete(`${s}/${k}`); m.set(k, c); }, true);
          };
          return Object.assign(tx, { objectStore: () => ({ put, get: (k: string) => ask(() => read(s, k)), delete: (k: string) => ask(() => { it.damaged.delete(`${s}/${k}`); m.delete(k); }), getAll: () => ask(() => [...m.keys()].map((k) => read(s, k))), getAllKeys: () => ask(() => [...m.keys()]) }) });
        },
      };
      it.quit = () => { dead = true; d.onclose?.(); };
      if (!kept.size) r.onupgradeneeded?.();
      r.onsuccess?.();
    });
    return r;
  };
  const none = line;
  vi.stubGlobal('indexedDB', { open });
  return it;
}
