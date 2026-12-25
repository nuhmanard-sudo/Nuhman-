/** The storage on a phone that is full, and one in which something is damaged. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { storage } from './storage';

const big = (n: number) => new Blob([new Uint8Array(n)]);

beforeEach(() => { vi.resetModules(); vi.useFakeTimers(); vi.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const start = async () => ({ phone: storage(), ...(await import('@/lib/db')) });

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
    await vi.advanceTimersByTimeAsync(16e3);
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
  it('waits for that room on a slow phone, and does not say that nothing is saved before it has it', async () => {
    const { phone: p, db, waiting, brim, roomRules } = await start();
    let left = 1e6;
    const said: string[] = [];
    waiting.subscribe((v) => { if (v) said.push(v); });
    roomRules({ left: async () => left, reserve: () => new Promise((ok) => { setTimeout(() => { left = 17e6; ok(true); }, 6000); }) });
    const stored = db.put('projects', 'a', { id: 'a' });
    await vi.advanceTimersByTimeAsync(6500);
    await stored;
    expect([said, brim.value, p.of('projects')]).toEqual([[], true, { a: { id: 'a' } }]);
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

describe('an older version and a newer one', () => {
  it('leaves the newest there when the older one is tried again after copies were thrown away', async () => {
    const { phone: p, db, roomRules } = await start();
    let left = 1e6, done = () => {};
    // small copies are deleted one after the other: after the first one there is room already
    roomRules({ left: async () => left, giveUp: async () => { left = 50e6; await new Promise<void>((r) => { done = r; }); return true; } });
    const old = db.put('projects', 'a', { id: 'a', n: 1 });
    await vi.advanceTimersByTimeAsync(1);
    await db.put('projects', 'a', { id: 'a', n: 2 }); // the next change, or on the way out of the project
    done(); await old;
    await vi.advanceTimersByTimeAsync(20e3);
    expect(p.of('projects')).toEqual({ a: { id: 'a', n: 2 } });
  });
  it('does the same while what waits is written into the room that was put aside', async () => {
    const { phone: p, db, roomRules, waiting, writeWaiting } = await start();
    let left = 1e6, aside = false, done = () => {};
    roomRules({ left: async () => left, reserve: async () => { if (!aside) return false; aside = false; left = 17e6; await new Promise<void>((r) => { done = r; }); return true; } });
    await db.put('projects', 'a', { id: 'a', n: 1 });
    expect(waiting.value).toBe('work');
    aside = true;
    const w = writeWaiting(true);
    await vi.advanceTimersByTimeAsync(1);
    await db.put('projects', 'a', { id: 'a', n: 2 });
    done(); await w;
    await vi.advanceTimersByTimeAsync(20e3);
    expect([waiting.value, p.of('projects')]).toEqual(['', { a: { id: 'a', n: 2 } }]);
  });
  it('and when the newer one is already on its way', async () => {
    const { phone: p, db, roomRules, waiting, writeWaiting } = await start();
    let left = 1e6, slow = 0;
    roomRules({ left: async () => { const now = left; if (slow) await new Promise((r) => { setTimeout(r, slow); }); return now; } });
    await db.put('projects', 'a', { id: 'a', n: 1 });
    expect(waiting.value).toBe('work');
    left = 1e9; p.slow = 30;
    slow = 15; const again = writeWaiting(true); // asks how much is free, and hears it later
    slow = 0; const newer = db.put('projects', 'a', { id: 'a', n: 2 }); // is at the storage before that
    await vi.advanceTimersByTimeAsync(200); await Promise.all([again, newer]);
    expect([waiting.value, p.of('projects')]).toEqual(['', { a: { id: 'a', n: 2 } }]);
  });
  it('and when there is room again before the older one has heard that nothing can be thrown away', async () => {
    const { phone: p, db, roomRules, waiting } = await start(), v = (n: number) => ({ id: 'a', n });
    let left = 1e6;
    roomRules({ left: async () => left, giveUp: () => new Promise((r) => { setTimeout(() => r(false), 30); }) });
    const old = db.put('projects', 'a', v(1));
    await vi.advanceTimersByTimeAsync(1); left = 50e6; await db.put('projects', 'a', v(2));
    await vi.advanceTimersByTimeAsync(50); await old;
    expect([await db.get('projects', 'a'), waiting.value, p.of('projects')]).toEqual([v(2), '', { a: v(2) }]);
  });
  it('does not bring back what was deleted while it was still being stored', async () => {
    const { phone: p, db, roomRules } = await start();
    roomRules({ left: () => new Promise((r) => { setTimeout(() => r(5e9), 20); }) }); // a phone that needs a moment for its answer
    const put = db.put('projects', 'a', { id: 'a' });
    await db.del('projects', 'a');
    await vi.advanceTimersByTimeAsync(50); await put;
    expect(p.of('projects')).toEqual({});
  });
  it('stores what comes after a deletion', async () => {
    const { phone: p, db } = await start();
    await db.put('projects', 'a', { id: 'a', n: 1 });
    p.slow = 20;
    const gone = db.del('projects', 'a'), back = db.put('projects', 'a', { id: 'a', n: 2 });
    await vi.advanceTimersByTimeAsync(100); await Promise.all([gone, back]);
    expect(p.of('projects')).toEqual({ a: { id: 'a', n: 2 } });
  });
  it('does not lay what can be made anew over what came after it', async () => {
    const { phone: p, db, roomRules } = await start(), slow = { left: () => new Promise<number>((r) => { setTimeout(() => r(5e9), 20); }) }, quick = { left: async () => 5e9 };
    await db.put('kv', 'thumb:a', 'first');
    roomRules(slow); const lost = db.spare('kv', 'thumb:a', 'the picture of a project that is deleted meanwhile'), late = db.spare('kv', 'thumb:b', 'an old picture');
    roomRules(quick); await db.del('kv', 'thumb:a'); await db.put('kv', 'thumb:b', 'a newer one');
    await vi.advanceTimersByTimeAsync(50); await Promise.all([lost, late]);
    expect(p.of('kv')).toEqual({ 'thumb:b': 'a newer one' });
    await db.spare('kv', 'thumb:a', 'after an undo');
    expect(p.of('kv')).toEqual({ 'thumb:a': 'after an undo', 'thumb:b': 'a newer one' });
  });
});

/** Numbers that look like chance and are the same every time. */
const chance = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
it('whatever happens in between, what came last is stored in the end', async () => {
  const wrong: string[] = [];
  for (let play = 1; play <= 400; play++) {
    vi.resetModules();
    const r = chance(play), { phone: p, db, roomRules, waiting } = await start(), last = new Map<string, unknown>(), jobs: Promise<unknown>[] = [], some = (n: number) => Math.floor(r() * n);
    let left = 50e6, aside = false, wait = 0;
    const later = async <T>(v: T) => { const ms = wait; if (ms) await new Promise((ok) => { setTimeout(ok, ms); }); return v; };
    roomRules({ left: () => later(left), giveUp: async () => { if (r() < 0.6) return later(false); left += 10e6; return later(true); }, reserve: async () => { if (!aside) return later(false); aside = false; left += 10e6; return later(true); } });
    for (let step = 1; step <= 30; step++) {
      const k = 'ab'[some(2)], what = some(9);
      if (what < 4) { const v = { id: k, n: step }; last.set(k, v); jobs.push(db.put('projects', k, v)); } else if (what === 4) { last.delete(k); jobs.push(db.del('projects', k).catch(() => {})); }
      else if (what < 7) { left = r() < 0.5 ? 1e6 : 50e6; aside ||= r() < 0.3; wait = some(3) * 15; } else if (what === 7) { p.full = r() < 0.5; p.slow = some(3) * 15; } else p.quit();
      if (r() < 0.5) await vi.advanceTimersByTimeAsync(some(6) ? some(20) : some(9000));
    }
    left = 50e6; p.full = false; wait = p.slow = 0;
    await vi.advanceTimersByTimeAsync(60e3); await Promise.all(jobs);
    const there = p.of('projects');
    if (waiting.value || JSON.stringify(Object.keys(there).sort().map((k) => there[k])) !== JSON.stringify([...last.keys()].sort().map((k) => last.get(k)))) wrong.push(`play ${play}: ${JSON.stringify(there)} instead of ${JSON.stringify([...last.values()])}, waits: ${waiting.value}`);
  }
  expect(wrong).toEqual([]);
});
describe('something that is damaged', () => {
  it('does not hide what can be read', async () => {
    const { phone: p, db } = await start();
    for (const id of ['a', 'b', 'c']) await db.put('projects', id, { id });
    p.damaged.add('projects/b');
    await expect(db.all('projects')).rejects.toThrow('large IndexedDB value');
    expect(await db.most('projects')).toEqual({ list: [{ id: 'a' }, { id: 'c' }], lost: ['b'] });
    p.damaged.add('projects/a').add('projects/c');
    expect(await db.most('projects')).toEqual({ list: [], lost: ['a', 'b', 'c'] });
    await db.put('projects', 'b', { id: 'b', n: 2 }); // from a backup
    expect(await db.most('projects')).toEqual({ list: [{ id: 'b', n: 2 }], lost: ['a', 'c'] });
  });
  it('is not taken for nothing at all', async () => {
    const { phone: p, db } = await start();
    await db.put('projects', 'a', { id: 'a' });
    expect(await db.most('kv')).toEqual({ list: [], lost: [] });
    p.brim = true; p.quit();
    const got = db.most('projects').then(() => 'read', () => 'fails');
    await vi.advanceTimersByTimeAsync(5000);
    expect(await got).toBe('fails');
  });
  it('nor when the list of what is there can still be had, and is empty', async () => {
    const { phone: p, db } = await start();
    await db.put('projects', 'a', { id: 'a' }); p.damaged.add('projects/a');
    const all = vi.spyOn(db, 'keys').mockResolvedValue([]);
    await expect(db.most('projects')).rejects.toThrow('large IndexedDB value'); all.mockRestore();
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
