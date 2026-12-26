/** The whole app on the simplest page, with a film in it that no page can show. Played are the page, the graphics chip and the sound card. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Project } from '@/engine/model';
import { chip } from './chip';
import { maker, type El } from './page';

vi.mock('@/engine/media/live', () => ({ LiveFrames: class { size = [760, 1350]; later = () => null; waiting = () => false; provider = (m: { asset: string }) => ({ key: m.asset, w: 1920, h: 1080, src: { id: m.asset }, ver: 1, still: true }); sync() {} drawn() {} prime() {} renew() {} dispose() {} pauseAll() {} } }));
vi.mock('@/engine/audio/pcm', async (real) => ({ ...(await real<object>()), ensurePcm: async () => ({ ch: [new Int16Array(48000)], sr: 48000, len: 48000 }), soundLibrary: async () => ({ music: [], sfx: [], musicCats: [], sfxCats: [] }) }));
vi.mock('@/ui/online', async () => { const { signal } = await import('@preact/signals'); return { have: () => undefined, loadSongs: async () => {}, songs: signal([]), stuck: signal(null), take: async () => null }; });
vi.mock('@/ui/preview', async () => { const { signal } = await import('@preact/signals'); return { Preview: () => null, swapping: signal(null) }; });
class Card { state = 'suspended'; outputLatency = 0.02; destination = {}; currentTime = 0; async resume() { this.state = 'running'; } createGain() { return { gain: { value: 1 }, connect() {}, disconnect() {} }; } createAnalyser() { return { getFloatTimeDomainData() {} }; } createBuffer(_: number, length: number) { const d = new Float32Array(length); return { length, copyToChannel() {}, getChannelData: () => d }; } createBufferSource() { return { connect() {}, disconnect() {}, start() {}, stop() {} }; } close() { return Promise.resolve(); } }
const rest = (ms: number) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  vi.resetModules(); vi.useFakeTimers({ now: 1000, toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance', 'Date'] });
  const none = () => {}, watcher = class { observe() {} disconnect() {} unobserve() {} }, list = { addEventListener: none, removeEventListener: none }, drawn = (n: string) => Object.assign(maker.createElement(n), { getContext: () => new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true }) });
  for (const [k, v] of Object.entries({
    window: globalThis, ...list, ResizeObserver: watcher, IntersectionObserver: watcher, AudioContext: Card, FontFace: class { load() { return new Promise(() => {}); } }, localStorage: { getItem: () => null, setItem: none, removeItem: none },
    location: { href: 'http://x/', origin: 'http://x', pathname: '/', hash: '', search: '', protocol: 'http:' }, matchMedia: () => ({ matches: false, ...list }), history: { pushState: none, replaceState: none, back: none, state: null },
    requestAnimationFrame: (f: () => void) => setTimeout(f, 16), cancelAnimationFrame: (n: number) => clearTimeout(n), navigator: { userAgent: '', vendor: '', onLine: true, vibrate: none, language: 'en', languages: ['en'] },
    document: {
      ...maker, ...list, createElementNS: (u: string, n: string) => (n === 'canvas' ? drawn(n) : maker.createElementNS(u, n)), createElement: (n: string) => (n === 'canvas' ? chip().canvas : maker.createElement(n)), baseURI: 'http://x/', documentElement: { lang: '', style: { setProperty: none } },
      body: maker.createElement('body'), fonts: { add: none, load: async () => [], check: () => true, ready: Promise.resolve() }, hidden: false, querySelectorAll: () => [], querySelector: () => null,
    },
  })) vi.stubGlobal(k, v);
  vi.spyOn(console, 'error').mockImplementation(none); vi.spyOn(console, 'warn').mockImplementation(none);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
async function app() {
  const { h, render } = await import('preact'), S = await import('@/ui/state'), M = await import('@/engine/model'), O = await import('@/engine/ops'), { App } = await import('@/ui/app'), { lang } = await import('@/ui/i18n'); lang.value = 'en';
  /** Clip, effect layer and words, and what earlier versions could make of the layer. */
  const film = O.addLayer(O.addLayer(O.insertMain(M.newProject(), [M.newMedia('scene:sunset', 5, { id: 'clip' })], 0), M.newFx('grain', 0, 3, { id: 'layer' })), M.newText('Onam', 1, 2, { id: 'words' })), tear = (p: Project) => ({ ...p, layers: p.layers.map((l) => (l.id === 'layer' ? { ...l, fx: undefined } : l)) }) as Project;
  const root = maker.createElement('body'), show = async () => { render(h(App, null), root as unknown as Element); await rest(600); };
  return { S, film, tear, show, fault: () => !!root.querySelector('.oops'), rows: () => root.all().filter((n) => /^it k-/.test(String(n.attrs.class ?? ''))).length, tap: async (name: string) => { (root.all().find((n) => n.localName === 'button' && n.text() === name) as El).tap(); await rest(600); } };
}

describe('a film that no page can show', () => {
  it('is repaired by "Go on", and the editor is there again with the rest of it', async () => {
    const a = await app(); a.S.openProject(a.film); await a.show(); expect([a.fault(), a.rows()]).toEqual([false, 3]);
    a.S.edit(a.tear); await rest(600); expect(a.fault()).toBe(true);
    await a.tap('Go on'); expect([a.fault(), a.rows(), a.S.project.value!.layers.map((l) => l.id)]).toEqual([false, 2, ['words']]);
  });
  it('is opened from the drafts without that', async () => {
    const a = await app(); a.S.openProject(JSON.parse(JSON.stringify(a.tear(a.film)))); await a.show(); expect([a.fault(), a.rows()]).toEqual([false, 2]);
  });
  it('is not touched when the fault was another one', async () => {
    const a = await app(); a.S.openProject(a.film); await a.show(); const was = a.S.project.value; a.S.mend(); expect(a.S.project.value).toBe(was);
  });
});
