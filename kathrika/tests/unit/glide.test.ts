/** "Play" tapped while the timeline still glides after a flick: the real timeline with the real player. Played are the browser, the graphics chip and the sound card. */
import { h, render } from 'preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { chip } from './chip';
import { maker, type El } from './page';

vi.mock('@/engine/media/live', () => ({ LiveFrames: class {
  size = [760, 1350]; later = () => null; waiting = () => false;
  provider = (m: { asset: string }) => ({ key: m.asset, w: 1920, h: 1080, src: { id: m.asset }, ver: 1, still: true });
  sync() {} drawn() {} prime() {} renew() {} dispose() {} pauseAll() {}
} }));
vi.mock('@/engine/audio/pcm', async (real) => ({ ...(await real<object>()), ensurePcm: async () => ({ ch: [new Int16Array(48000)], sr: 48000, len: 48000 }), soundLibrary: async () => ({ music: [], sfx: [], musicCats: [], sfxCats: [] }) }));

class Card {
  state = 'suspended'; outputLatency = 0.02; destination = {}; private from = 0;
  get currentTime() { return this.state === 'running' ? (performance.now() - this.from) / 1000 : 0; }
  async resume() { await new Promise((r) => { setTimeout(r, 5); }); if (this.state !== 'running') { this.from = performance.now(); this.state = 'running'; } }
  createGain() { return { gain: { value: 1 }, connect() {}, disconnect() {} }; } createAnalyser() { return { getFloatTimeDomainData() {} }; }
  createBuffer(_: number, length: number) { const d = new Float32Array(length); return { length, copyToChannel() {}, getChannelData: () => d }; }
  createBufferSource() { return { connect() {}, disconnect() {}, start() {}, stop() {} }; }
  close() { return Promise.resolve(); }
}
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)';
const adv = (ms: number) => vi.advanceTimersByTimeAsync(ms);
/** What the page hears, by the kind of event. */
let page: Record<string, (e: unknown) => void> = {}, under: El | null = null;
beforeEach(() => {
  page = {}; under = null; vi.resetModules();
  vi.useFakeTimers({ now: 1000, toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance', 'Date'] });
  vi.stubGlobal('window', globalThis); vi.stubGlobal('addEventListener', (k: string, f: (e: unknown) => void) => { page[k] = f; }); vi.stubGlobal('removeEventListener', () => {}); vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.stubGlobal('localStorage', { getItem: () => null, setItem() {}, removeItem() {} });
  vi.stubGlobal('document', { ...maker, createElementNS: (u: string, n: string) => (n === 'canvas' ? Object.assign(maker.createElementNS(u, n), { getContext: () => new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true }) }) : maker.createElementNS(u, n)),
    createElement: (n: string) => (n === 'canvas' ? chip().canvas : maker.createElement(n)), elementFromPoint: () => under, addEventListener() {}, removeEventListener() {}, querySelector: () => null, querySelectorAll: () => [], body: maker.createElement('body'), hidden: false, fonts: { add() {}, load: async () => [], check: () => true, ready: Promise.resolve() } });
  vi.stubGlobal('requestAnimationFrame', (f: () => void) => setTimeout(f, 16)); vi.stubGlobal('cancelAnimationFrame', (n: number) => clearTimeout(n));
  vi.stubGlobal('navigator', { userAgent: '' }); vi.stubGlobal('AudioContext', Card); vi.stubGlobal('FontFace', class { load() { return new Promise(() => {}); } });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('the timeline', () => {
  /** A film of one photo, 20 s long. `phone` is what the browser says of itself. */
  async function open(phone = '') {
    vi.stubGlobal('navigator', { userAgent: phone, vendor: 'Google Inc.', onLine: true, vibrate() {} });
    const S = await import('@/ui/state'), M = await import('@/engine/model'), O = await import('@/engine/ops'), { assets } = await import('@/engine/media/assets'), { Timeline } = await import('@/ui/timeline');
    assets.value = new Map([['pic', { id: 'pic', kind: 'image', name: 'pic', mime: '', size: 1, w: 1920, h: 1080, dur: 0, audio: false, created: 0 }]]);
    S.openProject(O.insertMain(M.newProject(), [M.newMedia('pic', 20, { id: 'c' })], 0));
    const root = maker.createElement('body'), pl = S.thePlayer()!; let begun = 0; pl.playing.subscribe((on) => { if (on) begun++; });
    render(h(Timeline, null), root as unknown as Element); await adv(300);
    const el = Object.assign(root.querySelector('.tl-s')!, { scrollHeight: 300 }), moves = () => el.hears.scroll.call(el, { type: 'scroll', target: el, currentTarget: el }), k = S.pps.peek();
    return {
      S, pl, el, k, begun: () => begun, moves, shut: () => render(null, root as unknown as Element),
      /** It glides on for so long by itself, with 0.998 of its speed left after each ms, as on an iPhone. Unless there is nothing to scroll. */
      glide: async (v: number, ms: number) => { for (let i = 0; i < ms; i += 16) { v *= 0.998 ** 16; if (el.style.overflow === 'hidden') v = 0; if (v > 5) { el.scrollLeft += v * 0.016; moves(); } await adv(16); } return v; },
      /** How far the line in the timeline is from the film, in seconds. */
      off: () => Math.abs(el.scrollLeft / k - pl.time.peek()),
      turn: (more: object) => { const e = { deltaX: 0, deltaY: 0, shiftKey: false, timeStamp: performance.now(), preventDefault() {}, ...more }, was = el.scrollLeft; el.hears.wheel.call(el, e); el.scrollLeft += e.deltaX || (e.shiftKey ? e.deltaY : 0); if (el.scrollLeft !== was) moves(); },
    };
  }
  it.each([['an iPhone', IPHONE], ['another phone', '']])('goes with the film once "play" is tapped, also while it still glides after a flick (%s)', async (_, phone) => {
    const e = await open(phone), left = await e.glide(1500, 300), from = e.pl.time.peek();
    expect(from).toBeGreaterThan(2); expect(left).toBeGreaterThan(500);
    e.pl.toggle(); if (!phone) expect(e.el.style.overflow).toBeFalsy();
    let v = await e.glide(left, 32); expect(e.pl.time.peek(), 'the film has not begun to move').toBe(from); expect(e.off()).toBeLessThan(0.03);
    v = await e.glide(v, 400);
    expect(e.pl.playing.peek()).toBe(true); expect(e.begun()).toBe(1); expect(e.off()).toBeLessThan(0.3);
    if (phone) expect(v, 'an iPhone goes on with it until it is ended').toBe(0);
    await e.glide(v, 1000); expect(e.el.style.overflow, 'and it can be scrolled again').toBeFalsy();
    expect(e.pl.playing.peek()).toBe(true); expect(e.pl.time.peek() - from).toBeGreaterThan(1); expect(e.pl.time.peek() - from).toBeLessThan(1.6); expect(e.off()).toBeLessThan(0.1);
    e.pl.pause(); e.shut();
  });
  it('is not touched where it stands when "play" is tapped', async () => {
    const e = await open(IPHONE); await e.glide(800, 500); await adv(400); e.pl.toggle(); await adv(10); expect(e.el.style.overflow).toBeFalsy(); await adv(600); expect(e.pl.playing.peek()).toBe(true); e.pl.pause(); e.shut();
  });
  it('stops the film for a finger or a wheel that moves it, but not for what a touchpad still sends of a flick from before', async () => {
    const e = await open(), play = async () => { if (!e.pl.playing.peek()) e.pl.toggle(); await adv(400); expect(e.pl.playing.peek()).toBe(true); }, at = () => e.el.scrollLeft / e.k;
    for (const by of [{ deltaX: 60 }, { deltaY: 60 }, { deltaY: 60, shiftKey: true }]) { await play(); const was = at(); e.turn(by); expect(e.pl.playing.peek(), JSON.stringify(by)).toBe(false); expect(at() - was).toBeCloseTo(60 / e.k, 1); expect(e.pl.time.peek()).toBeCloseTo(at(), 2); await adv(300); }
    // the rows can be scrolled up and down while it plays, and a touchpad may begin that way when it is meant to go along
    Object.assign(e.el, { scrollHeight: 900 }); await play(); e.turn({ deltaY: 60 }); expect(e.pl.playing.peek()).toBe(true); await adv(16); e.turn({ deltaX: 60 }); expect(e.pl.playing.peek()).toBe(false); Object.assign(e.el, { scrollHeight: 300 });
    e.pl.pause(); await adv(300);
    for (let i = 0; i < 40; i++) { e.turn({ deltaX: 40 - i }); if (i === 10) e.pl.toggle(); await adv(16); if (i > 10) expect(e.pl.playing.peek(), `turn ${i}`).toBe(true); }
    const all = e.el.parentNode as El; all.hears.touchmove.call(all, { target: all, touches: [{}], preventDefault() {} }); expect(e.pl.playing.peek()).toBe(true); // on the button for more clips
    all.hears.touchmove.call(all, { target: e.el, touches: [{}], preventDefault() {} }); expect(e.pl.playing.peek()).toBe(false); e.shut();
  });
});
