/** A recording lies in a file of the page's own until a copy of it is stored. Whoever closes the app before that must not lose it. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { storage, type Rows } from './storage';

/** The page's own folder, and the worker that writes into it. */
function folder(files: Map<string, Uint8Array<ArrayBuffer>>) {
  const dir = {
    getFileHandle: async (n: string, o?: { create?: boolean }) => {
      if (!files.has(n)) { if (!o?.create) throw Object.assign(new Error('none'), { name: 'NotFoundError' }); files.set(n, new Uint8Array()); }
      return { getFile: async () => new File([files.get(n)!], n) };
    },
    getDirectoryHandle: async () => dir, removeEntry: async (n: string) => { files.delete(n); },
    async *entries() { for (const n of [...files.keys()]) yield [n, await dir.getFileHandle(n)]; },
  };
  vi.stubGlobal('navigator', { userAgent: 'test', storage: { getDirectory: async () => dir, estimate: async () => ({}) } });
  vi.stubGlobal('Worker', class {
    onmessage: ((e: { data: object }) => void) | null = null;
    name = '';
    postMessage(m: { op: string; n: number; name?: string; at?: number; data?: Uint8Array }) {
      if (m.op === 'open') { this.name = m.name!; files.set(this.name, new Uint8Array()); }
      if (m.op === 'write') { const was = files.get(this.name)!, now = new Uint8Array(Math.max(was.length, m.at! + m.data!.length)); now.set(was); now.set(m.data!, m.at!); files.set(this.name, now); }
      if (m.op === 'remove') files.delete(m.name!);
      void Promise.resolve().then(() => this.onmessage?.({ data: { n: m.n } }));
    }
    terminate() {}
  });
}
beforeEach(() => { vi.useFakeTimers(); vi.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const rest = (ms = 50) => vi.advanceTimersByTimeAsync(ms);
async function app(kept: Rows, files: Map<string, Uint8Array<ArrayBuffer>>, left = 5e9) {
  vi.resetModules();
  const phone = storage({ kept }); folder(files);
  const D = await import('@/lib/db'), A = await import('@/engine/media/assets'), F = await import('@/engine/export/filmFile'), room = { left };
  D.roomRules({ left: async () => room.left });
  return { ...D, ...A, ...F, phone, room };
}
// a table of colours, because pictures cannot be opened here: how the file is kept is the same for all
const words = 'LUT_3D_SIZE 2\n' + Array.from({ length: 8 }, (_, i) => `${i & 1} ${(i >> 1) & 1} ${i >> 2}\n`).join('') + '#'.repeat(5e6);
async function record(a: Awaited<ReturnType<typeof app>>) {
  const job = a.filmFile({ again: true }); await rest();
  const f = (await job)!, w = f.write(new TextEncoder().encode(words), 0); await rest(); await w;
  const b = f.blob('video/mp4'); await rest();
  const take = a.importFile(await b, 'take.cube'); await rest();
  return take;
}

it('is copied, and its own file goes after that', async () => {
  const files = new Map(), a = await app(new Map(), files), take = await record(a);
  expect([a.phone.of('assets')[take.id].film, a.phone.of('blobs')[take.id].size, a.copying.value]).toEqual([undefined, words.length, 0]);
  await rest(70e3); expect(files.size).toBe(0);
  expect((await a.blobOf(take.id)).size).toBe(words.length);
});
it('is found again when the app was closed before the copy was made', async () => {
  const kept: Rows = new Map(), files = new Map(), a = await app(kept, files), limit = a.room;
  const job = a.filmFile({ again: true }); await rest(); await (await job)!.drop(); await rest(6000); // so that the room is only asked for by the storage
  const f = a.filmFile({ again: false }); await rest(); const film = (await f)!, w = film.write(new TextEncoder().encode(words), 0); await rest(); await w;
  const b = film.blob('video/mp4'); await rest(); limit.left = 50e6; // too little for a second copy: it waits
  const imported = a.importFile(await b, 'take.cube'); await rest(); const take = await imported;
  expect([a.waiting.value, a.copying.value, kept.get('blobs')!.has(take.id), a.phone.of('assets')[take.id].film]).toEqual(['files', 1, false, expect.any(String)]);
  // the app is closed, and opened again with more room
  const c = await app(kept, files), loaded = c.loadAssets(); await rest();
  expect([await loaded, c.assets.value.get(take.id)?.name, 'film' in c.assets.value.get(take.id)!]).toEqual([true, 'take', false]);
  void c.clearFilms(0); await rest(6000);
  expect([c.copying.value, c.phone.of('blobs')[take.id].size, c.phone.of('assets')[take.id].film]).toEqual([0, words.length, undefined]);
  expect((await c.blobOf(take.id)).size).toBe(words.length);
  await rest(70e3); expect(files.size).toBe(0);
});
it('is missing by its name when its own file has gone too', async () => {
  const kept: Rows = new Map(), files = new Map(), a = await app(kept, files);
  await a.db.put('assets', 'x1', { id: 'x1', kind: 'video', name: 'My take', mime: 'video/mp4', size: 5, w: 1, h: 1, dur: 5, created: 1, film: '5-1' });
  const c = await app(kept, files), loaded = c.loadAssets(); await rest();
  expect([await loaded, await c.absent(['x1', 'scene:rain']), c.assetOf('x1')?.name, c.phone.of('assets').x1.film]).toEqual([true, ['x1'], 'My take', undefined]);
});
