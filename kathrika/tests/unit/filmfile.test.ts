/** Where a long film is put on an iPhone while it is made: files as Safari has them, without `createWritable`, and before iOS 17 without `estimate`. The worker is played here. */
import { beforeEach, describe, expect, it, vi } from 'vitest';

interface Phone { /** Bytes that the web view may have, and those that the phone itself has left. */ share: number; free: number; asks: boolean }
function iphone({ share, free, asks }: Phone) {
  const files = new Map<string, number>(), used = () => [...files.values()].reduce((n, x) => n + x, 0);
  const dir = {
    getFileHandle: async (n: string, o?: { create?: boolean }) => {
      if (!files.has(n) && !o?.create) throw Object.assign(new Error('none'), { name: 'NotFoundError' });
      if (!files.has(n)) files.set(n, 0);
      return { getFile: async () => new File([new Uint8Array(files.get(n)!)], n) };
    },
    getDirectoryHandle: async () => dir,
    removeEntry: async (n: string) => { files.delete(n); },
  };
  vi.stubGlobal('navigator', { userAgent: 'iPhone', storage: { getDirectory: async () => dir, ...(asks && { estimate: async () => ({ quota: share, usage: used() }) }) } });
  vi.stubGlobal('Worker', class {
    onmessage: ((e: { data: object }) => void) | null = null;
    name = '';
    postMessage(m: { op: string; n: number; name?: string; at?: number; data?: Uint8Array }) {
      if (m.op === 'open') files.set(this.name = m.name!, 0);
      const full = m.op === 'write' && used() + m.data!.length > share;
      if (m.op === 'write' && !full) files.set(this.name, Math.max(files.get(this.name)!, m.at! + m.data!.length));
      if (m.op === 'remove') files.delete(m.name!);
      queueMicrotask(() => this.onmessage?.({ data: { n: m.n, ...(full && { full, err: 'QuotaExceededError' }) } }));
    }
    terminate() {}
  });
  return { files, left: async () => (asks ? Math.min(free, share - used()) : free) };
}
/** Makes a film of `size` bytes as the app does, and says where it was put, one word for every try. */
async function film(phone: Phone, size: number) {
  const { files, left } = iphone(phone), D = await import('@/lib/db'), F = await import('@/engine/export/filmFile'), { NoRoom } = await import('@/engine/stop'), where: string[] = [];
  D.roomRules({ left });
  Object.assign(F.rules, { from: 1e3, most: 1e5 });
  const got = await F.twice(async () => {
    const s = (await F.sinkFor(size))!;
    where.push('write' in s ? 'file' : 'memory');
    const pen = (s.target as unknown as { _writable: WritableStream<unknown> })._writable.getWriter();
    for (let at = 0; at < size; at += 1e5) await pen.write({ type: 'write', data: new Uint8Array(1e5), position: at });
    await pen.close();
    return (await s.blob('video/mp4')).size;
  }).catch((e: Error) => (e instanceof NoRoom ? 'no room' : String(e)));
  return { got, where: where.join(', then '), files: files.size };
}

beforeEach(() => { vi.resetModules(); vi.unstubAllGlobals(); vi.spyOn(console, 'warn').mockImplementation(() => {}); });
describe('a long film on an iPhone', () => {
  it('gets a file of its own', async () => { expect(await film({ share: 1e9, free: 30e9, asks: true }, 6e5)).toEqual({ got: 6e5, where: 'file', files: 1 }); });
  it('also before iOS 17, which cannot be asked how much there is', async () => { expect(await film({ share: 1e9, free: 30e9, asks: false }, 6e5)).toEqual({ got: 6e5, where: 'file', files: 1 }); });
  it('goes into memory when only the share of the app is used up, and nobody could know', async () => { expect(await film({ share: 3e5, free: 30e9, asks: false }, 6e5)).toMatchObject({ got: 6e5, where: 'file, then memory' }); });
  it('and is not begun a second time when the phone is full', async () => { expect(await film({ share: 3e5, free: 7e7, asks: false }, 6e5)).toMatchObject({ got: 'no room', where: 'file' }); });
});
