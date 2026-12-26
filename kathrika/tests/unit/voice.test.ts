/**
 * Speaking over the film: the real screen for it in the real editor, with the real player and recorder. Played are the page, the graphics chip, the sound card, the microphone, and the library a
 * voice goes into. And listening to a song before it is taken, with a played element for it.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Project } from '@/engine/model';
import { chip } from './chip';
import { maker, type El } from './page';

/** `wake`: ms until the phone gives its microphone, `late`: until a voice is in the library, `clip`: until the video under the line can be shown. */
const phone = vi.hoisted(() => ({ wake: 200, late: 60, clip: 0, begun: 0, ended: 0, mics: 0, lamps: 0 }));
vi.mock('@/engine/media/live', () => ({ LiveFrames: class {
  size = [760, 1350]; later = () => null; asked = 0;
  provider = (m: { asset: string }) => ({ key: m.asset, w: 1920, h: 1080, src: { id: m.asset }, ver: 1, still: true });
  sync() {} drawn() {} prime() {} renew() {} dispose() {} pauseAll() { this.asked = 0; }
  waiting() { return performance.now() - (this.asked ||= performance.now()) < phone.clip; }
} }));
vi.mock('@/engine/media/assets', async (real) => {
  const m = await real<typeof import('@/engine/media/assets')>(); let n = 0;
  return { ...m, urlOf: async () => 'blob:x', importFile: async (b: Blob, name: string) => {
    const a = { id: `v${++n}`, kind: 'audio' as const, name, mime: b.type, size: b.size, w: 0, h: 0, dur: (phone.ended - phone.begun - 40) / 1000, audio: true, created: 0 };
    await new Promise((r) => { setTimeout(r, phone.late); });
    m.assets.value = new Map([...m.assets.peek(), [a.id, a]]);
    return a;
  } };
});
vi.mock('@/engine/audio/pcm', async (real) => ({ ...(await real<object>()), ensurePcm: async () => ({ ch: [new Int16Array(48000)], sr: 48000, len: 48000 }), soundLibrary: async () => ({ music: [], sfx: [], musicCats: [], sfxCats: [] }) }));
vi.mock('@/ui/online', async () => { const { signal } = await import('@preact/signals'); return { have: () => undefined, loadSongs: async () => {}, songs: signal([]), stuck: signal(null), take: async () => null }; });
vi.mock('@/ui/preview', async () => { const { signal } = await import('@preact/signals'); return { Preview: () => null, swapping: signal(null) }; });
vi.mock('@/ui/timeline', async () => ({ clock: (await import('@/ui/clock')).clock, Timeline: () => null }));
vi.mock('@/ui/export', async () => { const { signal } = await import('@preact/signals'); return { ExportScreen: () => null, exporting: signal(false) }; });
vi.mock('@/ui/toolbar', () => ({ Toolbar: () => null }));

class Card {
  state = 'suspended'; outputLatency = 0.02; destination = {}; private from = 0;
  get currentTime() { return this.state === 'running' ? (performance.now() - this.from) / 1000 : 0; }
  async resume() { await new Promise((r) => { setTimeout(r, 5); }); if (this.state !== 'running') { this.from = performance.now(); this.state = 'running'; } }
  createGain() { return { gain: { value: 1 }, connect() {}, disconnect() {} }; } createAnalyser() { return { getFloatTimeDomainData() {} }; } createMediaStreamSource() { return { connect() {} }; }
  createBuffer(_: number, length: number) { const d = new Float32Array(length); return { length, copyToChannel() {}, getChannelData: () => d }; }
  createBufferSource() { return { connect() {}, disconnect() {}, start() {}, stop() {} }; }
  close() { return Promise.resolve(); }
}
class Tape {
  static isTypeSupported = (t: string) => t === 'audio/mp4';
  state = 'inactive'; mimeType = 'audio/mp4'; every = 0; ondataavailable?: (e: { data: Blob }) => void; onstart?: () => void; onstop?: () => void;
  give() { this.ondataavailable?.({ data: new Blob(['voice']) }); }
  start(ms: number) { this.state = 'recording'; phone.begun = performance.now(); this.every = window.setInterval(() => this.give(), ms); setTimeout(() => this.onstart?.(), 60); }
  stop() { this.state = 'inactive'; phone.ended = performance.now(); clearInterval(this.every); setTimeout(() => { this.give(); this.onstop?.(); }, 60); }
}
class Song {
  static now: Song; onplaying?: () => void; onpause?: () => void; onended?: () => void; paused = true; constructor() { Song.now = this; }
  async play() { this.paused = false; await Promise.resolve(); this.onplaying?.(); }
  pause() { if (!this.paused) setTimeout(() => this.onpause?.(), 0); this.paused = true; } removeAttribute() {} load() {}
}
const adv = (ms: number) => vi.advanceTimersByTimeAsync(ms);
beforeEach(() => {
  Object.assign(phone, { wake: 200, late: 60, clip: 0, mics: 0, lamps: 0 }); vi.resetModules();
  vi.useFakeTimers({ now: 1000, toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance', 'Date'] });
  vi.stubGlobal('window', globalThis); vi.stubGlobal('addEventListener', () => {}); vi.stubGlobal('removeEventListener', () => {}); vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.stubGlobal('localStorage', { getItem: () => null, setItem() {}, removeItem() {} });
  vi.stubGlobal('document', { ...maker, createElement: (n: string) => (n === 'canvas' ? chip().canvas : maker.createElement(n)), baseURI: 'http://x/', body: maker.createElement('body'), fonts: { add() {}, load: async () => [] }, hidden: false, querySelectorAll: () => [], querySelector: () => null, addEventListener() {}, removeEventListener() {} });
  vi.stubGlobal('requestAnimationFrame', (f: () => void) => setTimeout(f, 16)); vi.stubGlobal('cancelAnimationFrame', (n: number) => clearTimeout(n));
  vi.stubGlobal('AudioContext', Card); vi.stubGlobal('MediaRecorder', Tape); vi.stubGlobal('Audio', Song); vi.stubGlobal('FontFace', class { load() { return new Promise(() => {}); } });
  vi.stubGlobal('navigator', { userAgent: '', vendor: 'Google Inc.', onLine: true, vibrate() {}, wakeLock: { request: async () => { phone.lamps++; return { release: async () => { phone.lamps--; } }; } }, mediaDevices: { getUserMedia: async () => {
    await new Promise((r) => { setTimeout(r, phone.wake); }); phone.mics++;
    let on = true; return { getTracks: () => [{ kind: 'audio', stop() { if (on) phone.mics--; on = false; } }] };
  } } });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

/** The editor with a film of one photo, or of words alone. `over`: another photo lies over the end of the first, and goes on so many seconds longer. */
async function open(sec: number, words = false, over = 0) {
  const { h, render } = await import('preact'), S = await import('@/ui/state'), M = await import('@/engine/model'), O = await import('@/engine/ops'), { assets } = await import('@/engine/media/assets'), { Editor } = await import('@/ui/editor');
  assets.value = new Map([['pic', { id: 'pic', kind: 'image', name: 'pic', mime: '', size: 1, w: 1920, h: 1080, dur: 0, audio: false, created: 0 }]]);
  const film = words ? O.addLayer(M.newProject(), M.newText('words', 0, sec)) : O.insertMain(M.newProject(), [M.newMedia('pic', sec, { id: 'c' })], 0);
  S.openProject(over ? O.addLayer(film, M.newMedia('pic', over + 2, { id: 'o', start: sec - 2 })) : film);
  const root = maker.createElement('body'), pl = S.thePlayer()!, red = () => root.querySelector('.rec')?.button('Record'), on = () => red()?.attrs.class === 'on';
  render(h(() => (S.screen.value === 'edit' ? h(Editor, null) : null), null), root as unknown as Element); await adv(500);
  return {
    S, O, pl, root, red, on, tap: (name: string) => (root.button(name) as El).tap(), audio: () => (S.project.peek() as Project).audio,
    speak: async (ms: number) => { S.panel.value = { id: 'sound', tab: 'rec' }; await adv(100); red()!.tap(); await adv(phone.wake + 60); expect(on()).toBe(true); await adv(ms); },
  };
}

it('a voice is kept whole, however long it is and wherever the film ends', async () => {
  for (const words of [false, true]) {
    const e = await open(10, words); await e.speak(25000); e.red()!.tap(); await adv(500);
    expect(e.audio().map((a) => [a.start, Math.round(a.dur)])).toEqual([[0, 25]]);
  }
});
it.each([['the arrow at the top', 'Back'], ['"Done" in a combined clip', 'Done']])('%s ends a voice first, and leaves with the next tap, once the voice is in the film', async (_, name) => {
  const e = await open(10);
  if (name === 'Done') { const p = e.O.combine(e.S.project.peek()!, ['c'])!.p; e.S.edit(p); e.S.enter(p.main[0].sub!, 'in_combined', (host, inner) => e.O.setInner(host, p.main[0].id, inner)); await adv(100); }
  await e.speak(3000); phone.late = 400;
  // the panel has a button "Done" too: this is the one at the top
  const top = () => e.root.querySelector('.top')!.button(name)!.tap();
  top(); await adv(200); top(); await adv(1000);
  expect(e.S.screen.peek()).toBe('edit'); expect(e.audio().length).toBe(1); expect(e.audio()[0].dur).toBeGreaterThan(2.9); expect(phone.mics).toBe(0);
  top(); await adv(500);
  if (name === 'Done') expect(e.S.project.peek()!.main[0].sub!.audio.length).toBe(1); else expect(e.S.screen.peek()).toBe('home');
});
it('nobody is held by a voice that does not get into the library', async () => {
  const e = await open(10); await e.speak(3000); phone.late = 1e7;
  e.tap('Back'); await adv(7000); e.tap('Back'); await adv(500); expect(e.S.screen.peek()).toBe('home');
});
it('it ends where somebody stops the film, also before that has begun to move', async () => {
  const e = await open(10); await e.speak(3000); const line = e.pl.time.peek(); e.tap('Pause'); await adv(500);
  expect(e.on()).toBe(false); expect(e.audio().length).toBe(1); expect(e.audio()[0].start + e.audio()[0].dur).toBeCloseTo(line, 1); expect(phone.mics).toBe(0);
  phone.clip = 900; await e.speak(600); e.tap('Pause'); await adv(500); expect(e.on()).toBe(false); expect(phone.mics).toBe(0);
});
it('behind the end of the film a sentence may be finished, but the voice ends where the film is played anew', async () => {
  const e = await open(3); await e.speak(5000); expect(e.pl.playing.peek()).toBe(false); expect(e.on()).toBe(true);
  e.tap('Play'); await adv(500); expect(e.on()).toBe(false); expect(e.audio().map((a) => a.start)).toEqual([0]); expect(e.audio()[0].dur).toBeGreaterThan(4.8);
});
it('a film that is over goes back to its beginning at the tap, and is made ready while the phone wakes its microphone', async () => {
  const e = await open(10); e.pl.seek(10); phone.wake = 1000; phone.clip = 600; e.S.panel.value = { id: 'sound', tab: 'rec' }; await adv(100);
  e.red()!.tap(); await adv(100); expect(e.pl.time.peek()).toBe(0);
});
it('begun where a film is over that ends with a photo laid over it, it lies under the film as well, and not behind its end, where nobody hears it', async () => {
  const e = await open(8, false, 1); e.pl.seek(9); await e.speak(5000); expect(e.pl.playing.peek()).toBe(true); e.red()!.tap(); await adv(500);
  expect(e.audio().map((a) => [a.start, Math.round(a.dur)])).toEqual([[0, 5]]);
});
it('a film of words alone that stands at its end does not begin to play under a voice', async () => {
  const e = await open(8, true); e.pl.seek(8); await e.speak(1000); expect(e.pl.playing.peek()).toBe(false);
  e.tap('Play'); await adv(500); expect(e.on()).toBe(false); expect(e.audio().map((a) => [a.start, Math.round(a.dur)])).toEqual([[8, 1]]); expect(phone.mics).toBe(0);
});
it('one that comes while a finger drags something in the timeline waits until that has let go, whose next step would throw it out again', async () => {
  const e = await open(20); phone.late = 300; await e.speak(3000); e.S.dragging.value = true; e.tap('Done'); await adv(3000); expect(e.audio()).toEqual([]);
  e.S.dragging.value = false; await adv(100); expect(e.audio().map((a) => [a.start, Math.round(a.dur)])).toEqual([[0, 3]]); expect(e.S.sel.peek()).toBe(e.audio()[0].id);
});
it('one that comes into the film late leaves the next one alone, which somebody speaks by then', async () => {
  const e = await open(20); phone.late = 1500; await e.speak(3000); e.tap('Done'); await adv(200); e.pl.seek(5); await e.speak(4000); expect(e.on()).toBe(true); expect(e.audio().length).toBe(1);
  e.red()!.tap(); await adv(2500); expect(e.audio().map((a) => [a.start, Math.round(a.dur)])).toEqual([[0, 3], [5, 4]]);
});
it('a song that the phone stops by itself, as when the earphones are pulled out, is over for the app too: the screen may go dark, and one tap plays it again', async () => {
  await open(10); const { hearing, listen } = await import('@/ui/listen'); expect(phone.lamps).toBe(0);
  for (const how of ['pause', 'end']) {
    void listen('song', 'https://x/song'); await adv(500); expect([hearing.peek(), phone.lamps]).toEqual(['song', 1]);
    if (how === 'pause') Song.now.pause(); else { Song.now.onpause?.(); Song.now.onended?.(); }
    await adv(100); expect([hearing.peek(), phone.lamps]).toEqual(['', 0]);
  }
  // another one right after it, and the second tap
  void listen('song', 'https://x/song'); await adv(100); void listen('other', 'https://x/other'); await adv(100); expect([hearing.peek(), phone.lamps]).toEqual(['other', 1]);
  void listen('other', 'https://x/other'); await adv(100); expect([hearing.peek(), phone.lamps]).toEqual(['', 0]);
});
