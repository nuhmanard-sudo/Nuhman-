/** Files that were lost, because the phone closed the app before there was room for them: whoever asks for them again gets them. And whose room it is that is lacking. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Asset } from '@/engine/media/assets';
import { storage, type Rows } from './storage';

beforeEach(() => { vi.resetModules(); vi.stubGlobal('window', globalThis); vi.stubGlobal('document', { baseURI: 'http://x/', visibilityState: 'visible', addEventListener() {}, removeEventListener() {} }); vi.spyOn(console, 'warn').mockImplementation(() => {}); vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
/** The app, opened anew on the same phone. */
async function app(kept: Rows) {
  vi.resetModules(); storage({ kept });
  const D = await import('@/lib/db'), A = await import('@/engine/media/assets'), O = await import('@/ui/online'), T = await import('@/engine/media/tools');
  await A.loadAssets();
  return { ...D, ...A, ...O, ...T };
}
const large = () => new Blob([new Uint8Array(9e6)], { type: 'audio/mpeg' }), file = (id: string, more: Partial<Asset>): Asset => ({ id, kind: 'video', name: id, mime: 'video/mp4', size: 9e6, w: 640, h: 360, dur: 60, created: 5, ...more });

describe('what was lost', () => {
  it('is fetched again when it is a song from the internet, and is heard wherever it was', async () => {
    const kept: Rows = new Map(), a = await app(kept), credit = { title: 'Carefree', by: 'Kevin MacLeod', lic: 'CC BY 4.0', src: 'https://incompetech.com/x/Carefree.mp3' }, w = { id: 'inc:Carefree', name: 'Carefree', url: credit.src, credit };
    a.roomRules({ left: async () => 30e6 }); await a.putAsset(file('xsong', { kind: 'audio', credit }), large()); // a full phone: only the description is stored
    const b = await app(kept); expect(await b.absent(['xsong'])).toEqual(['xsong']);
    let asked = 0; vi.stubGlobal('fetch', async () => { asked++; return new Response(large()); });
    expect([(await b.take(w))?.id, asked, (await b.blobOf('xsong')).size]).toEqual(['xsong', 1, 9e6]);
    expect([(await b.take(w))?.id, asked]).toEqual(['xsong', 1]); // it is there now
  });
  it('is made again when it is a piece that plays backwards', async () => {
    const kept: Rows = new Map(), a = await app(kept), rev = { of: 'xfilm', from: 5, to: 15 }, turn = (b: typeof a) => b.reverseClip('xfilm', 6, 14, () => {}, new AbortController().signal).then((x) => x.id, () => 'made anew'); // which nothing here can do
    await a.putAsset(file('xfilm', {}), new Blob(['film'])); a.roomRules({ left: async () => 30e6 }); await a.putAsset(file('xback', { rev }), large());
    const b = await app(kept); expect(await turn(b)).toBe('made anew');
    await b.putAsset(file('xlater', { rev }), large()); expect(await turn(b)).toBe('xlater');
  });
});

describe('the room on an iPhone', () => {
  const GB = 1e9;
  /** What it says when a film of that size does not fit. `quota`: what iOS gives the app. */
  const says = async (o: { quota?: number; usage?: number; free?: number; film: number }) => {
    vi.resetModules(); storage();
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15', platform: 'iPhone', storage: { ...(o.quota && { estimate: async () => ({ quota: o.quota, usage: o.usage }) }), persist: async () => true } });
    if (o.free) vi.stubGlobal('Capacitor', { isNativePlatform: () => true, getPlatform: () => 'ios', Plugins: { Kathrika: { room: async () => ({ free: o.free, all: 128 * GB, copies: 1 }) } } });
    const D = await import('@/lib/db'), { room } = await import('@/platform'), S = await import('@/ui/state'), { t } = await import('@/ui/i18n'); await import('@/ui/room');
    D.roomRules({ left: async () => { const free = (await room())?.free, e = await navigator.storage.estimate?.(); return e?.quota ? Math.min(free ?? Infinity, e.quota - e.usage!) : free; } }); // as in main.tsx
    S.screen.value = 'edit';
    const film = new Blob(['x']); Object.defineProperty(film, 'size', { value: o.film }); await D.db.put('blobs', 'xfilm', film);
    await vi.waitFor(() => expect(S.toast.value).toBeTruthy());
    return S.toast.value!.text === t('unkept_own') ? 'the app’s part' : S.toast.value!.text === t('unkept_now') ? 'the phone' : S.toast.value!.text;
  };
  it('is the app’s own part when that is what the film does not fit into', async () => {
    expect(await says({ quota: 19 * GB, usage: 18.9 * GB, free: 40 * GB, film: 0.3 * GB })).toBe('the app’s part');
    expect(await says({ quota: 19 * GB, usage: 18 * GB, free: 40 * GB, film: 1.2 * GB })).toBe('the app’s part');
    expect(await says({ quota: 76 * GB, usage: 75 * GB, film: 1.2 * GB })).toBe('the app’s part'); // the web version, which does not know the phone's room
  });
  it('and the phone’s when that has no more', async () => { expect(await says({ quota: 19 * GB, usage: 1 * GB, free: 0.4 * GB, film: 1.2 * GB })).toBe('the phone'); });
});
