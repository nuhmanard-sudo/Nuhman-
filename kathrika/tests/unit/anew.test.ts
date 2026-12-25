/** Decoded photos are gone with the phone's graphics process, and nobody says so: they are decoded once more when it is back. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Asset } from '@/engine/media/assets';
import { storage } from './storage';

let closed: string[] = [], read = 0;
beforeEach(() => {
  vi.resetModules(); closed = []; read = 0;
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('createImageBitmap', async (b: Blob) => { const name = `${await b.text()} ${++read}`; return { name, width: 800, height: 600, close: () => void closed.push(name) }; });
});
afterEach(() => { vi.unstubAllGlobals(); });
const photo = (id: string): Asset => ({ id, kind: 'image', name: id, mime: 'image/jpeg', size: 5, w: 800, h: 600, dur: 0, created: 5 });
async function app() {
  storage({ kept: new Map() });
  const A = await import('@/engine/media/assets');
  for (const id of ['a', 'b']) { await A.putAsset(photo(id), new Blob([id], { type: 'image/jpeg' })); await A.ensureBitmap(id); }
  const see = (id: string, ready = () => {}) => { const p = A.bitmapOf(id, ready); return [(p?.src as unknown as { name: string } | undefined)?.name, p?.w, !!p?.short]; };
  return { ...A, see };
}

it('all of them are, and until then it is known how large they were', async () => {
  const a = await app(), ready = vi.fn();
  expect([a.see('a'), a.see('b')]).toEqual([['a 1', 800, false], ['b 2', 800, false]]);
  a.decodeAnew();
  expect(closed.sort()).toEqual(['a 1', 'b 2']);
  expect(a.see('a', ready)).toEqual([undefined, 800, true]);
  await vi.waitFor(() => expect(ready).toHaveBeenCalled());
  expect(a.see('a')).toEqual(['a 3', 800, false]);
});
it('but not those of a film that is being made, unless it asks for that itself', async () => {
  const a = await app();
  a.held.add('b'); a.decodeAnew();
  expect([closed, a.see('b')]).toEqual([['a 1'], ['b 2', 800, false]]);
  a.decodeAnew(true);
  expect([closed.sort(), a.see('b')]).toEqual([['a 1', 'b 2'], [undefined, 800, true]]);
});
