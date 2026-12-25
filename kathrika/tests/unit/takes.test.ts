/** A recording lies in a file of the page's own until a copy of it is stored. Whoever closes the app before that must not lose it. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { storage, type Rows } from './storage';

// pictures cannot be opened here. `play.whole`: they can, and what is written into the new file then
const play = vi.hoisted(() => ({ whole: null as Uint8Array<ArrayBuffer> | null }));
vi.mock('mediabunny', async (real) => {
  const m = await real<typeof import('mediabunny')>();
  return {
    ...m, Input: function (o: ConstructorParameters<typeof m.Input>[0]) { return play.whole ? { getPrimaryVideoTrack: async () => ({ codec: 'avc' }), dispose() {} } : new m.Input(o); },
    Conversion: { init: async (o: { output: { target: { _writable: WritableStream } } }) => ({ isValid: true, utilizedTracks: [{ type: 'video' }], execute: async () => { const w = o.output.target._writable.getWriter(); await w.write({ data: play.whole, position: 0 }); await w.close(); } }) },
  };
});

const CHROME = 'Chrome/140', SAFARI = 'iPhone', none = () => Object.assign(new Error('none'), { name: 'NotFoundError' });
/** A file as Safari gives it. What is stored of it is this very file until the next start: it can be read as long as that is there. `own` is the copy that comes to light then. */
const tied = (b: Blob, there: () => boolean): Blob => {
  const own = b.slice(0, b.size, b.type), only = <T,>(f: () => Promise<T>) => async () => { if (!there()) throw none(); return f(); };
  return Object.assign(b, { own, slice: (...x: [number?, number?, string?]) => tied(own.slice(...x), there), arrayBuffer: only(() => own.arrayBuffer()), text: only(() => own.text()) });
};
/** The page's own folder, and the worker that writes into it. `held`: what another window of the browser has in its hands. `room.torn`: only half of the next piece fits. */
const room = { torn: false };
function folder(files: Map<string, Uint8Array<ArrayBuffer>>, held: string[] = [], browser = CHROME) {
  const dir = {
    getFileHandle: async (n: string, o?: { create?: boolean }) => {
      if (!files.has(n)) { if (!o?.create) throw none(); files.set(n, new Uint8Array()); }
      const getFile = async () => { const f = new File([files.get(n)!], n); return browser === SAFARI ? tied(f, () => files.has(n)) : f; };
      return { getFile, ...(browser === CHROME && { createWritable: async () => ({ write: async (x: string) => { files.set(n, new TextEncoder().encode(x)); }, close: async () => {} }) }) };
    },
    getDirectoryHandle: async () => dir, removeEntry: async (n: string) => { files.delete(n); },
    async *entries() { for (const n of [...files.keys()]) yield [n, await dir.getFileHandle(n)]; },
  };
  const locks = { request: async (_: string, job: () => Promise<void>) => job(), query: async () => ({ held: held.map((name) => ({ name })) }) };
  vi.stubGlobal('navigator', { userAgent: browser, locks, storage: { getDirectory: async () => dir, estimate: async () => ({}) } });
  vi.stubGlobal('Worker', class {
    onmessage: ((e: { data: object }) => void) | null = null;
    name = '';
    postMessage(m: { op: string; n: number; name?: string; at?: number; data?: Uint8Array; size?: number }) {
      const full = m.op === 'write' && room.torn, data = full ? m.data!.subarray(0, m.data!.length / 2) : m.data;
      if (m.op === 'open') { this.name = m.name!; files.set(this.name, new Uint8Array()); }
      if (m.op === 'write') { const was = files.get(this.name)!, now = new Uint8Array(Math.max(was.length, m.at! + data!.length)); now.set(was); now.set(data!, m.at!); files.set(this.name, now); }
      if (m.op === 'close' && m.size !== undefined) files.set(this.name, files.get(this.name)!.slice(0, m.size));
      if (m.op === 'remove') files.delete(m.name!);
      void Promise.resolve().then(() => this.onmessage?.({ data: { n: m.n, ...(full && { full, err: 'QuotaExceededError' }) } }));
    }
    terminate() {}
  });
}
/** What a window remembers until it is closed. */
const windowOf = (it: Record<string, unknown>) => vi.stubGlobal('sessionStorage', it);
beforeEach(() => { vi.useFakeTimers(); vi.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const rest = (ms = 50) => vi.advanceTimersByTimeAsync(ms);
async function app(kept: Rows, files: Map<string, Uint8Array<ArrayBuffer>>, left = 5e9, held: string[] = [], browser = CHROME) {
  vi.resetModules();
  for (const [k, b] of kept.get('blobs') ?? []) kept.get('blobs')!.set(k, (b as { own?: Blob }).own ?? b); // after a start Safari hands out its copies
  const phone = storage({ kept }); folder(files, held, browser);
  const D = await import('@/lib/db'), A = await import('@/engine/media/assets'), F = await import('@/engine/export/filmFile'), C = await import('@/engine/media/camera'), room = { left };
  D.roomRules({ left: async () => room.left });
  return { ...D, ...A, ...F, Roll: C.Roll, mend: C.mend, phone, room };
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
it('keeps its own file on an iPhone until the next start, because what is stored is read from it until then', async () => {
  const kept: Rows = new Map(), files = new Map(), a = await app(kept, files, 5e9, [], SAFARI), take = await record(a);
  await rest(70e3); expect([files.size, a.copying.value, (await (await a.blobOf(take.id)).arrayBuffer()).byteLength]).toEqual([1, 0, words.length]);
  // the next start reads the copy, and then the file goes
  const c = await app(kept, files, 5e9, [], SAFARI), loaded = c.loadAssets(); await rest(); await loaded; void c.clearFilms(0); await rest(6000);
  expect([files.size, c.phone.of('assets')[take.id].film, (await (await c.blobOf(take.id)).arrayBuffer()).byteLength]).toEqual([0, undefined, words.length]);
});
it('keeps it also when the page was only loaded again, because then what is stored may still be read from it', async () => {
  const kept: Rows = new Map(), files = new Map(), here = {}; windowOf(here);
  const a = await app(kept, files, 5e9, [], SAFARI), take = await record(a), again = async () => { const c = await app(kept, files, 5e9, [], SAFARI), loaded = c.loadAssets(); await rest(); await loaded; void c.clearFilms(0); await rest(6000); return [files.size, (await (await c.blobOf(take.id)).arrayBuffer()).byteLength]; };
  expect(await again()).toEqual([1, words.length]); expect(await again()).toEqual([1, words.length]);
  windowOf({}); expect(await again()).toEqual([0, words.length]);
});
it('comes from its own file once more when the copy cannot be read after that start', async () => {
  const kept: Rows = new Map(), files = new Map(), a = await app(kept, files, 5e9, [], SAFARI), take = await record(a);
  const c = await app(kept, files, 5e9, [], SAFARI); kept.get('blobs')!.set(take.id, tied(new Blob(['#']), () => false));
  const loaded = c.loadAssets(); await rest(); await loaded; void c.clearFilms(0); await rest(6000);
  expect([files.size, (await (await c.blobOf(take.id)).arrayBuffer()).byteLength, c.phone.of('blobs')[take.id].size]).toEqual([1, words.length, words.length]);
});
it('gives its room back at once when it is deleted', async () => {
  for (const browser of [CHROME, SAFARI]) {
    const files = new Map(), a = await app(new Map(), files, 5e9, [], browser), take = await record(a); await rest(browser === CHROME ? 70e3 : 1000);
    void a.deleteAsset(take.id); await rest(6000); expect([browser, files.size, a.phone.of('blobs')]).toEqual([browser, 0, {}]);
  }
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

const second = new TextEncoder().encode(words), notes = (kept: Rows) => [...(kept.get('kv')?.keys() ?? [])].filter((k) => String(k).startsWith('take:'));
/** Films until something of it lies in a file. */
async function filming(a: Awaited<ReturnType<typeof app>>) {
  const roll = new a.Roll(); roll.add(new Blob([second])); roll.add(new Blob([second])); await rest(200);
  return roll;
}
it('is found again when the app was closed while it was still being made', async () => {
  const kept: Rows = new Map(), files = new Map(), a = await app(kept, files); await filming(a);
  expect([files.size, notes(kept).length]).toEqual([1, 1]);
  const c = await app(kept, files), loaded = c.loadAssets(); await rest(); await loaded;
  const found = c.lostTakes(); await rest(); const [b, more] = await found; void c.clearFilms(0); await rest(6000);
  expect([b.size, b.type, more, files.size]).toEqual([2 * words.length, 'video/mp4', undefined, 1]); // and nobody takes it for an old file
  const whole = c.mend(b); await rest(500); const taken = c.importFile(await whole, 'take.cube'); await rest(); const take = await taken;
  expect([c.phone.of('blobs')[take.id].size, notes(kept)]).toEqual([2 * words.length, []]);
  await rest(70e3); expect(files.size).toBe(0);
  // it comes only once
  const d = await app(kept, files), again = d.lostTakes(); await rest(); expect(await again).toEqual([]);
});
it('has nothing torn in the middle when the phone was full before its last second was written as a whole', async () => {
  const files = new Map(), full = vi.fn(), a = await app(new Map(), files), roll = new a.Roll(full); roll.add(new Blob([second])); roll.add(new Blob([second])); await rest(200);
  a.room.left = 5e8; room.torn = true; roll.add(new Blob([second])); await rest(200); room.torn = false; roll.add(new Blob([second])); await rest(200);
  const all = roll.end('video/mp4'); await rest();
  expect([[...files.values()].map((x) => x.length), await (await all).text() === words.repeat(4), full.mock.calls.length]).toEqual([[2 * words.length], true, 1]);
});
it('is left to the window in which it is being made', async () => {
  const kept: Rows = new Map(), files = new Map(), a = await app(kept, files); await filming(a);
  const b = await app(kept, files, 5e9, notes(kept) as string[]), found = b.lostTakes(); await rest();
  expect([await found, notes(kept).length, files.size]).toEqual([[], 1, 1]);
});
it('stays in the hands of the one who is filming, also in a browser that knows no locks', async () => {
  const kept: Rows = new Map(), files = new Map(), a = await app(kept, files), roll = await filming(a), found = a.lostTakes(); await rest();
  expect([await found, notes(kept).length, files.size]).toEqual([[], 1, 1]);
  const all = roll.end('video/mp4'); await rest(); expect((await all).size).toBe(2 * words.length);
});
it('is found again when the app was closed after it had been made whole, and before it was copied', async () => {
  const kept: Rows = new Map(), files = new Map(), a = await app(kept, files), roll = await filming(a), end = roll.end('video/mp4'); await rest(); const b = await end;
  play.whole = new TextEncoder().encode(words + '!'); const job = a.mend(b); await rest(500); play.whole = null;
  expect([(await job).size, notes(kept).length, files.size]).toEqual([words.length + 1, 1, 1]); // the first file has gone, and its note too
  const c = await app(kept, files), found = c.lostTakes(); await rest(); expect((await found).map((x) => [x.size, x.type])).toEqual([[words.length + 1, 'video/mp4']]);
});
it('is given up when the app was closed over it twice more, and leaves nothing behind when it is thrown away', async () => {
  const kept: Rows = new Map(), files = new Map(), a = await app(kept, files); await filming(a);
  const got: number[] = []; for (let n = 0; n < 3; n++) { const c = await app(kept, files), found = c.lostTakes(); await rest(); got.push((await found).length); }
  expect([got, notes(kept)]).toEqual([[1, 1, 0], []]);
  const b = await app(kept, files); void b.clearFilms(0); await rest(6000); expect(files.size).toBe(0);
  const roll = await filming(b); expect(notes(kept).length).toBe(1); roll.drop(); await rest(6000); expect([files.size, notes(kept)]).toEqual([0, []]);
});
it('does not come a second time when its copy was stored just before the app was closed', async () => {
  const kept: Rows = new Map(), files = new Map(), a = await app(kept, files); await filming(a);
  const name = String(notes(kept)[0]).slice(5), one = { id: 'x1', kind: 'video', name: 'My take', mime: 'video/mp4', size: 5, w: 1, h: 1, dur: 5, created: 1 };
  await a.db.put('assets', 'x1', { ...one, film: name }); await a.db.put('blobs', 'x1', new Blob(['12345']));
  const c = await app(kept, files), loaded = c.loadAssets(); await rest(); await loaded; const found = c.lostTakes(); await rest();
  expect([await found, notes(kept), c.assetOf('x1')?.gone]).toEqual([[], [], undefined]);
});
it('a file that was still being copied when the app was closed cannot be chosen any more, and can once it is there', async () => {
  const kept: Rows = new Map(), a = await app(kept, new Map()), one = { id: 'x1', kind: 'video', name: 'My clip', mime: 'video/mp4', size: 5, w: 1, h: 1, dur: 5, created: 1 };
  await a.db.put('assets', 'x1', one); await a.db.put('assets', 'x2', { ...one, id: 'x2' }); await a.db.put('blobs', 'x2', new Blob(['12345']));
  const c = await app(kept, new Map()), load = async () => { const l = c.loadAssets(); await rest(); await l; };
  await load(); expect(['x1', 'x2'].map((x) => [c.assetOf(x)?.gone, c.assetOf(x)?.size])).toEqual([[true, 0], [undefined, 5]]);
  // another window was only a moment later with it
  await c.db.put('blobs', 'x1', new Blob(['12345'])); await load(); expect([c.assetOf('x1')?.gone, c.assetOf('x1')?.size]).toEqual([undefined, 5]);
});
