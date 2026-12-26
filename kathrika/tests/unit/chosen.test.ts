/** What was chosen in the phone's own picker, as the Android app gets it. The phone's side is played here. */
import { afterEach, expect, test, vi } from 'vitest';
import { again, readable } from '@/platform';
import { assets } from '@/engine/media/assets';
import { importAll, SEEN } from '@/ui/actions';
import { toast } from '@/ui/state';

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

test('a photo that was only just taken gets a new date, and the page can no longer read it: the app reads it, and the phone still makes it one that the page can show', async () => {
  const shown = vi.fn(async () => ({ files: [{ url: 'content://made', name: 'leaf.jpg', type: 'image/jpeg' }] })), cut = (f: File) => { f.slice = () => ({ arrayBuffer: async () => { throw new Error('its date has changed'); } }) as unknown as Blob; };
  phone(async () => named, shown);
  const [f] = await readable([leaf()]); cut(f);
  const same = await again(f); expect([same?.name, await same?.text()]).toEqual(['leaf.heic', 'made by the phone']); expect(shown).not.toHaveBeenCalled();
  expect((await again(same!))?.name).toBe('leaf.jpg');
  cut(same!); shown.mockResolvedValueOnce({ files: [] }); expect(await again(same!)).toBeUndefined(); // it is not read for ever
});

test('a file that cannot be used is written down for the report with its kind and size, and without its name, which the person is told', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {}); vi.stubGlobal('window', { setTimeout: () => 0 }); vi.stubGlobal('document', { hidden: true });
  expect(await importAll([new File([new Uint8Array(1.2e6)], 'Ammu.xyz', { type: 'text/x-odd' }), new File(['x'], 'secret')], SEEN)).toEqual([]);
  expect(warn.mock.calls.map((x) => x.slice(0, 3))).toEqual([['a file was not taken in:', 'text/x-odd', 'up to 10 MB'], ['a file was not taken in:', 'of no kind', 'up to 10 MB']]);
  expect(String(warn.mock.calls)).not.toMatch(/Ammu|secret/); expect(toast.value?.text).toBe('Ammu.xyz, secret: This file type cannot be opened');
  // the report keeps few lines: a day's videos of all sizes must not push out what else went wrong
  warn.mockClear(); await importAll(Array.from({ length: 20 }, (_, k) => Object.defineProperty(new File(['x'], `${k}`), 'size', { value: 2e6 * 1.4 ** k })), SEEN);
  expect([...new Set(warn.mock.calls.map((x) => x[2]))]).toEqual(['up to 10 MB', 'up to 100 MB', 'up to 1000 MB', 'up to 10000 MB']); expect(toast.value?.text).toBe('0, 1, 2 +17: This file type cannot be opened');
});

test('a file that opens but is of no use there is named as well, with a line for each reason, and does not stay in the library', async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {}); vi.stubGlobal('window', { setTimeout: () => 0 }); vi.stubGlobal('document', { hidden: true });
  const cube = () => new File([`LUT_3D_SIZE 2\n${Array.from({ length: 8 }, (_, i) => `${i & 1} ${(i >> 1) & 1} ${i >> 2}`).join('\n')}`], 'warm.cube'), here = assets.value.size;
  expect((await importAll([cube()], ['lut'])).map((a) => a.kind)).toEqual(['lut']); expect(assets.value.size).toBe(here + 1);
  expect(await importAll([cube(), new File(['x'], 'Ammu.xyz')], SEEN)).toEqual([]);
  expect(toast.value?.text).toBe('warm.cube: This kind of file cannot be used here\nAmmu.xyz: This file type cannot be opened'); await vi.waitFor(() => expect(assets.value.size).toBe(here + 1));
});
