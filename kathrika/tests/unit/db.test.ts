/** The storage on a phone that is full. The browser's side is played here, the way Chromium behaves on a disk without any room. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fault = (name: string, message = '') => Object.assign(new Error(message), { name });
type Request = { result?: unknown; error?: unknown; onsuccess?(): void; onerror?(): void; onupgradeneeded?(): void };

/** Writing without room breaks the connection. It stays broken, also when there is room again, until the storage is opened anew. */
function phone() {
  const kept = new Map<string, Map<string, unknown>>(), it = { kept, full: false, /** So full that it does not even open. */ brim: false, refuse: '', opened: 0, tried: [] as string[], /** The browser closes it, without having been asked for anything. */ quit: () => {}, of: (s: string) => Object.fromEntries(kept.get(s) ?? []) };
  const later = (f: () => void) => void Promise.resolve().then(f);
  const open = () => {
    const r: Request = {};
    later(() => {
      if (it.refuse || it.brim) { r.error = fault(it.refuse || 'QuotaExceededError'); return r.onerror?.(); }
      it.opened++;
      let dead = false;
      r.result = {
        onclose: undefined as (() => void) | undefined, objectStoreNames: { contains: (s: string) => kept.has(s) }, createObjectStore: (s: string) => kept.set(s, new Map()), close() { dead = true; },
        transaction(s: string) {
          if (dead) throw fault('InvalidStateError', 'The database connection is closing.');
          const tx: { error?: unknown; oncomplete?(): void; onabort?(): void } = {}, m = kept.get(s)!;
          const ask = (f: () => unknown, writes = false) => {
            const q: Request = {};
            later(() => {
              if (writes && it.full) { dead = true; tx.error = fault('UnknownError', 'FILE_ERROR_NO_SPACE'); return tx.onabort?.(); }
              q.result = f(); tx.oncomplete?.();
            });
            return q;
          };
          const put = (v: unknown, k: string) => {
            if (v === 'unreadable') { later(() => { tx.error = fault('DataError', 'Failed to write blobs (InvalidBlob)'); tx.onabort?.(); }); return {}; }
            it.tried.push(k);
            return ask(() => m.set(k, v), true);
          };
          return Object.assign(tx, { objectStore: () => ({ put, get: (k: string) => ask(() => m.get(k)), delete: (k: string) => ask(() => m.delete(k)), getAll: () => ask(() => [...m.values()]), getAllKeys: () => ask(() => [...m.keys()]) }) });
        },
      };
      const d = r.result as { onclose?(): void };
      it.quit = () => { dead = true; d.onclose?.(); };
      if (!kept.size) r.onupgradeneeded?.();
      r.onsuccess?.();
    });
    return r;
  };
  vi.stubGlobal('indexedDB', { open });
  return it;
}
const big = (n: number) => new Blob([new Uint8Array(n)]);

beforeEach(() => { vi.resetModules(); vi.useFakeTimers(); vi.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const start = async () => ({ phone: phone(), ...(await import('@/lib/db')) });

describe('storage on a full phone', () => {
  it('opens itself anew after it has broken, and stores by itself what waited', async () => {
    const { phone: p, db, waiting } = await start();
    await db.put('projects', 'a', { id: 'a', n: 1 });
    p.full = true;
    await db.put('projects', 'a', { id: 'a', n: 2 });
    expect(waiting.value).toBe('work');
    expect(p.of('projects')).toEqual({ a: { id: 'a', n: 1 } });
    p.full = false;
    await vi.advanceTimersByTimeAsync(6000);
    expect(waiting.value).toBe('');
    expect(p.of('projects')).toEqual({ a: { id: 'a', n: 2 } });
    expect(p.opened).toBeGreaterThan(1);
  });
  it('notices when the browser closes it quietly, and says so as long as it does not open again', async () => {
    const { phone: p, db, waiting, renewed } = await start();
    await db.put('projects', 'a', { id: 'a', n: 1 });
    p.brim = true; p.quit();
    await vi.advanceTimersByTimeAsync(10);
    expect([waiting.value, renewed.value]).toEqual(['work', 0]);
    p.brim = false;
    await vi.advanceTimersByTimeAsync(6000);
    expect([waiting.value, renewed.value]).toEqual(['', 1]);
    p.quit(); // for another reason: it is open again at once, and there is nothing to tell
    await vi.advanceTimersByTimeAsync(10);
    expect([waiting.value, renewed.value]).toEqual(['', 2]);
  });
  it('gives what waits to whoever reads', async () => {
    const { phone: p, db } = await start();
    await db.put('projects', 'a', { id: 'a', n: 1 });
    await db.put('projects', 'b', { id: 'b', n: 1 });
    p.full = true;
    await db.put('projects', 'a', { id: 'a', n: 2 });
    await db.put('projects', 'c', { id: 'c', n: 1 });
    expect(await db.get('projects', 'a')).toEqual({ id: 'a', n: 2 });
    expect((await db.all<{ id: string; n: number }>('projects')).map((x) => x.id + x.n).sort()).toEqual(['a2', 'b1', 'c1']);
    expect((await db.keys('projects')).sort()).toEqual(['a', 'b', 'c']);
  });
  it('stores only the newest of what waits for the same place', async () => {
    const { phone: p, db, writeWaiting } = await start();
    p.full = true;
    await db.put('kv', 'x', 1);
    const slow = db.put('kv', 'x', 2); // still under way when the next one comes
    await db.put('kv', 'x', 3);
    await slow;
    expect(await db.get('kv', 'x')).toBe(3);
    p.full = false;
    expect(await writeWaiting(true)).toBe(true);
    expect(p.of('kv')).toEqual({ x: 3 });
    await vi.advanceTimersByTimeAsync(60e3);
    expect(p.of('kv')).toEqual({ x: 3 });
  });
  it('forgets what waits when it is deleted', async () => {
    const { phone: p, db, waiting, writeWaiting } = await start();
    p.full = true;
    await db.put('kv', 'x', 1);
    await db.del('kv', 'x');
    expect(waiting.value).toBe('');
    p.full = false;
    await writeWaiting(true);
    expect(await db.get('kv', 'x')).toBeUndefined();
  });
  it('throws its own copies away first, and says nothing when that helps', async () => {
    const { phone: p, db, waiting, roomRules } = await start();
    let asked = 0;
    roomRules({ giveUp: async () => { asked++; p.full = false; return true; }, left: async () => undefined });
    p.full = true;
    await db.put('projects', 'a', { id: 'a' });
    expect([asked, waiting.value, p.of('projects')]).toEqual([1, '', { a: { id: 'a' } }]);
  });
  it('waits a little before it says something when a copy has gone, because the room comes a few seconds later', async () => {
    const { phone: p, db, waiting, roomRules } = await start();
    roomRules({ giveUp: async () => true, left: async () => undefined });
    p.full = true;
    await db.put('projects', 'a', { id: 'a' });
    await vi.advanceTimersByTimeAsync(4000);
    expect(waiting.value).toBe('');
    await vi.advanceTimersByTimeAsync(12e3);
    expect(waiting.value).toBe('work');
    p.full = false;
    await vi.advanceTimersByTimeAsync(5000);
    expect([waiting.value, p.of('projects')]).toEqual(['', { a: { id: 'a' } }]);
  });
  it('does not fill the phone to the brim with a big file, and does not try it all the time', async () => {
    const { phone: p, db, waiting, roomRules } = await start();
    let left = 60e6;
    roomRules({ giveUp: async () => false, left: async () => left });
    const file = big(5e6);
    await db.put('blobs', 'f', file);
    let there = false;
    void db.stored('blobs', 'f').then(() => { there = true; });
    expect([waiting.value, p.tried]).toEqual(['files', []]);
    await db.put('projects', 'a', { id: 'a' }); // the work itself still fits
    expect(p.of('projects')).toEqual({ a: { id: 'a' } });
    left = 400e6; p.full = true;
    await vi.advanceTimersByTimeAsync(120e3);
    expect(p.tried.filter((k) => k === 'f').length).toBeLessThan(8);
    expect(there).toBe(false);
    p.full = false;
    await vi.advanceTimersByTimeAsync(300e3);
    expect([waiting.value, there, p.of('blobs').f === file]).toEqual(['', true, true]);
  });
  it('leaves the last of the room alone, and more of it with what can be made anew', async () => {
    const { phone: p, db, waiting, roomRules } = await start();
    let left = 3e6;
    roomRules({ left: async () => left });
    await db.put('projects', 'a', { id: 'a' });
    expect([p.tried, waiting.value]).toEqual([[], 'work']);
    left = 10e6;
    await vi.advanceTimersByTimeAsync(6000);
    await expect(db.spare('kv', 'thumb:a', 'x')).rejects.toThrow('no room');
    expect([p.tried, waiting.value]).toEqual([['a'], '']);
    left = 50e6; // enough for small things, but not for another copy of a video
    await db.spare('kv', 'thumb:a', 'x');
    await expect(db.spare('blobs', 'light:f', big(5e6))).rejects.toThrow('no room');
    expect(p.tried).toEqual(['a', 'thumb:a']);
  });
  it('stores without knowing the free room when the phone does not answer', async () => {
    const { phone: p, db, waiting, roomRules } = await start();
    roomRules({ left: () => new Promise(() => {}), reserve: () => new Promise(() => {}) });
    const stored = db.put('projects', 'a', { id: 'a', n: 1 });
    await vi.advanceTimersByTimeAsync(2500);
    await stored;
    expect(p.of('projects')).toEqual({ a: { id: 'a', n: 1 } });
    p.full = true;
    const waits = db.put('projects', 'a', { id: 'a', n: 2 });
    await vi.advanceTimersByTimeAsync(8000);
    await waits;
    expect(waiting.value).toBe('work');
  });
  it('uses the room that was put aside, but not for a big file', async () => {
    const { phone: p, db, waiting, brim, roomRules } = await start();
    let left = 1e6, aside = 16e6;
    roomRules({ left: async () => left, reserve: async () => { const had = aside > 0; left += aside; aside = 0; return had; } });
    await db.put('blobs', 'f', big(5e6));
    expect([aside, brim.value, waiting.value]).toEqual([16e6, false, 'files']);
    await db.put('projects', 'a', { id: 'a' });
    expect([aside, brim.value, p.of('projects')]).toEqual([0, true, { a: { id: 'a' } }]);
  });
  it('mends itself when it has broken although nothing waits, and says that files have to be fetched again', async () => {
    const { phone: p, db, waiting, renewed, writeWaiting } = await start();
    await db.put('projects', 'a', { id: 'a' });
    p.full = p.brim = true;
    await expect(db.spare('kv', 'thumb:a', 'x')).rejects.toThrow();
    expect([waiting.value, renewed.value]).toEqual(['work', 0]);
    expect(await writeWaiting(true)).toBe(false);
    p.full = p.brim = false;
    await vi.advanceTimersByTimeAsync(6000);
    expect([waiting.value, renewed.value, await db.keys('projects')]).toEqual(['', 1, ['a']]);
  });
  it('says so when a file cannot be read any longer, and does not wait for that', async () => {
    const { db, waiting } = await start();
    await expect(db.put('blobs', 'f', 'unreadable')).rejects.toThrow('InvalidBlob');
    expect(waiting.value).toBe('');
  });
  it('does not put what can be made anew in the way', async () => {
    const { phone: p, db, waiting } = await start();
    p.full = true;
    await expect(db.spare('kv', 'strip:1', 1)).rejects.toThrow();
    expect([waiting.value, await db.get('kv', 'strip:1')]).toEqual(['', undefined]);
  });
});

describe('storage that does not open', () => {
  it('is not taken for an empty one', async () => {
    const { phone: p, db, shut } = await start();
    p.refuse = 'UnknownError';
    const read = db.all('projects').then(() => 'read', () => 'failed');
    await vi.advanceTimersByTimeAsync(3000);
    expect([await read, shut.value]).toEqual(['failed', true]);
    p.refuse = '';
    expect(await db.all('projects')).toEqual([]);
    expect(shut.value).toBe(false);
  });
  it('opens with the room that was put aside', async () => {
    const { phone: p, db, shut, brim, roomRules } = await start();
    p.brim = true;
    roomRules({ reserve: async () => { const had = p.brim; p.brim = false; return had; } });
    expect([await db.all('projects'), shut.value, brim.value]).toEqual([[], false, true]);
  });
  it('can be done without', async () => {
    const { phone: p } = await start(), m = await import('@/lib/db');
    p.refuse = 'UnknownError';
    const read = m.db.all('projects').catch(() => {});
    await vi.advanceTimersByTimeAsync(3000);
    await read;
    m.goWithout();
    await m.db.put('kv', 'x', 1);
    expect([await m.db.get('kv', 'x'), m.durable, m.shut.value]).toEqual([1, false, false]);
  });
  it('is replaced by memory where there is none for this window', async () => {
    const { phone: p } = await start(), m = await import('@/lib/db');
    p.refuse = 'SecurityError';
    await m.db.put('kv', 'x', 1);
    expect([await m.db.get('kv', 'x'), m.durable, m.shut.value]).toEqual([1, false, false]);
  });
});
