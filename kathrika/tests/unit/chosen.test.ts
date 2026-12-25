/** What was chosen in the phone's own picker, as the Android app gets it. The phone's side is played here. */
import { afterEach, expect, test, vi } from 'vitest';
import { again, readable } from '@/platform';

function phone(chosen: () => Promise<unknown>, shown: () => Promise<unknown> = async () => ({ files: [] })) {
  vi.stubGlobal('window', { Capacitor: { isNativePlatform: () => true, getPlatform: () => 'android', convertFileSrc: (x: string) => x, Plugins: { Kathrika: { chosen, shown } } } });
  vi.stubGlobal('fetch', async () => ({ ok: true, blob: async () => new Blob(['made by the phone']) }));
}
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
/** A photo of which neither the page nor the phone knows the kind. */
const leaf = () => new File([new Uint8Array(3)], 'leaf.heic'), named = { files: [{ url: 'content://leaf', name: 'leaf.heic', type: '' }] };

test('the app shows that it is at work when the phone takes more than a second', async () => {
  vi.useFakeTimers();
  let answer = (_: unknown) => {};
  const slow = vi.fn(), f = leaf();
  phone(() => new Promise((ok) => { answer = ok; }));
  const got = readable([f], slow);
  await vi.advanceTimersByTimeAsync(900); expect(slow).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(200); expect(slow).toHaveBeenCalledTimes(1);
  answer(named); expect(await got).toEqual([f]);
  phone(async () => named); expect(await readable([f], slow)).toEqual([f]); // a quick one
  await vi.advanceTimersByTimeAsync(5000); expect(slow).toHaveBeenCalledTimes(1);
});

test('it goes on with what the page got when the phone does not say what was chosen, and that is written down', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {}), f = leaf();
  phone(async () => { throw new Error('no answer'); }); expect(await readable([f])).toEqual([f]); expect(warn).toHaveBeenCalledTimes(1);
  phone(async () => ({ files: [] })); expect(await readable([f])).toEqual([f]); expect(warn.mock.calls[1]).toEqual(['of 1 chosen files the phone names 0']);
  expect(await again(f)).toBeUndefined();
});

test('the phone is asked for a photo that the page can show, also when nobody has said what it is, but not for one of a film', async () => {
  const shown = vi.fn(async () => ({ files: [{ url: 'content://made', name: 'leaf.jpg', type: 'image/jpeg' }] }));
  phone(async () => named, shown);
  const [f] = await readable([leaf()]), made = await again(f);
  expect([made?.name, made?.type]).toEqual(['leaf.jpg', 'image/jpeg']);
  const [film] = await readable([new File([new Uint8Array(3)], 'a.mkv', { type: 'video/x-matroska' })]);
  expect(await again(film)).toBeUndefined(); expect(shown).toHaveBeenCalledTimes(1);
});
