/** A tap while something still glides after a flick: what the page does about it, and the real timeline with the real player. Played are the browser, the graphics chip and the sound card. */
import { readFileSync } from 'node:fs';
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

describe('a tap beside a list that still glides after a flick', () => {
  /** Every finger has a number of its own. */
  let finger = 1;
  const at = (more = {}) => ({ isPrimary: true, pointerType: 'touch', pointerId: finger, clientX: 50, clientY: 60, timeStamp: performance.now(), defaultPrevented: false, ...more });
  /** A list with a button in it and a bar that stays in its place, and beside it a button with a picture on it, one that is switched off, and a field. */
  async function open() {
    vi.stubGlobal('MouseEvent', class { isTrusted = false; detail = 0; constructor(readonly type: string, init: object) { Object.assign(this, init); } });
    const { STAYS, tapsBeside } = await import('@/ui/glide'), said: string[] = [], root = maker.createElement('body');
    /** What it is told of is written down, and the page hears of every tap first. */
    const put = (name: string, into?: El, tag = 'button') => {
      const b = into ? into.appendChild(maker.createElement(tag)) : root;
      return Object.assign(b, { dispatchEvent(e: { type: string; clientX: number; clientY: number; bubbles: boolean; cancelable: boolean }) { expect([e.clientX, e.clientY, e.bubbles, e.cancelable]).toEqual([50, 60, true, true]); if (e.type !== 'click') return name !== 'listen'; page.click({ ...e, isTrusted: false, detail: 0, stopPropagation: () => said.push('stopped'), preventDefault() {} }); said.push(name); return true; },
        focus: () => said.push(`${name} opens`), blur: () => said.push(`${name} closes`), closest: (q?: string): El | null => ((q === ':disabled' ? name === 'off' : tag === 'input') ? b : b.parentNode?.closest(q) ?? null), matches: (q: string) => q === STAYS && name === 'bar' });
    };
    put('nothing'); const list = put('list', root, 'div'), inside = put('inside', list), beside = put('beside', root), icon = put('icon', beside, 'svg'), field = put('field', root, 'input'), off = put('its picture', put('off', root), 'svg'), bar = put('bar', list, 'header'), back = put('back', bar), row = put('row', bar, 'div'), kind = put('kind', row), listen = put('listen', root); tapsBeside();
    const path = (b: El | null): unknown[] => (b ? [b, ...path(b.parentNode)] : [{ name: 'the window' }]);
    return {
      put, inside, beside, icon, field, off, back, kind, listen, said, glides: (what: El = list) => page.scroll({ target: what }), row, plays: () => page.scroll({ target: maker.createElement('div') }),
      /** A click that is not made in `glide.ts`: the browser's own, which names the finger, or that of a key or of the page itself. */
      word: (pointerId: number | undefined) => { let on = true; page.click({ pointerId, stopPropagation: () => { on = false; }, preventDefault() {} }); if (on) said.push('browser'); },
      /** Says which finger it was. */
      tap: async (b: El, ms = 60, up = {}, down: Partial<PointerEvent> = {}) => { under = b; const l = path(b), id = finger = down.pointerId ?? finger + 1; page.pointerdown({ ...at(down), target: b, composedPath: () => l }); await adv(ms); page.pointerup(at({ pointerId: id, ...down, ...up })); return id; },
    };
  }
  it('reaches the button, although Chrome keeps it to itself', async () => {
    const e = await open(); e.glides(); await adv(100); await e.tap(e.beside); expect(e.said).toEqual([]); await adv(300);
    expect(e.said).toEqual(['beside']);
    // what follows is no word about that tap: another tap at once, a click that the page itself makes, and a key
    e.word(await e.tap(e.beside)); expect(e.said.slice(1)).toEqual(['browser']);
    e.glides(); await e.tap(e.beside); await adv(100); e.word(undefined); e.word(-1); expect(e.said.slice(2)).toEqual(['beside', 'browser', 'browser']);
    e.glides(); await e.tap(e.beside); await adv(30); e.word(-1); await adv(100); expect(e.said.slice(5)).toEqual(['browser', 'beside']);
    // two in the twinkling of an eye are two
    e.glides(); await e.tap(e.beside, 30); await adv(20); await e.tap(e.beside, 30); await adv(500); expect(e.said.slice(7)).toEqual(['beside', 'beside']);
  });
  it.each([5, 40, 90, 400, 2000])('is one tap where the browser tells of it itself, %s ms after the finger has gone', async (late) => {
    const e = await open(); e.glides(); const id = await e.tap(e.beside); await adv(late); e.word(id); await adv(500);
    expect(e.said).toEqual([late < 60 ? 'browser' : 'beside']);
    // the next one is a tap of its own, also right after it
    e.word(await e.tap(e.beside)); await adv(500); expect(e.said.slice(1)).toEqual(['browser']);
  });
  it.each([5, 50, 80, 140, 300])('counts every one of many quick taps once, on a phone that tells of each %s ms after its finger has gone', async (late) => {
    const e = await open();
    for (let i = 0; i < 6; i++) { e.glides(); const id = await e.tap(e.beside, 45); setTimeout(() => e.word(id), late); await adv(85); }
    await adv(500); expect(e.said).toEqual(Array(6).fill(late < 60 ? 'browser' : 'beside'));
  });
  it('knows the next tap of a pen from the last one, although a pen keeps its number', async () => {
    const e = await open(), pen = { pointerType: 'pen', pointerId: 7 }; e.glides(); await e.tap(e.beside, 60, {}, pen); await adv(700); expect(e.said).toEqual(['beside']);
    e.word(await e.tap(e.beside, 60, {}, pen)); await adv(500); expect(e.said.slice(1)).toEqual(['browser']);
    e.glides(); await e.tap(e.beside, 20, {}, pen); await adv(20); await e.tap(e.beside, 20, {}, pen); await adv(30); e.word(7); await adv(500); expect(e.said.slice(2)).toEqual(['browser']);
  });
  it('reaches what lies under the finger, also where that is drawn anew meanwhile, but nothing that has only come there since', async () => {
    const e = await open(); e.glides(); await e.tap(e.icon); await adv(300); expect(e.said).toEqual(['icon']);
    e.glides(); await e.tap(e.icon); e.icon.remove(); under = e.put('its new picture', e.beside, 'svg'); await adv(300); expect(e.said.slice(1)).toEqual(['beside']);
    e.glides(); await e.tap(e.beside); e.beside.remove(); under = e.inside; await adv(300); expect(e.said.slice(2)).toEqual(['nothing']);
    e.glides(); await e.tap(e.field); under = null; await adv(300); expect(e.said.slice(3)).toEqual([]); // outside of the page
  });
  it('opens a field, and closes the one that is open, unless what it touches lets the keyboard stay', async () => {
    const e = await open(); e.glides(); await e.tap(e.field); await adv(300); expect(e.said).toEqual(['field opens', 'field']);
    Object.assign(document, { activeElement: e.field }); e.glides(); await e.tap(e.beside); await adv(300); expect(e.said.slice(2)).toEqual(['field closes', 'beside']);
    e.glides(); await e.tap(e.beside, 60, {}, { defaultPrevented: true }); await adv(300); expect(e.said.slice(4)).toEqual(['beside']);
    e.glides(); await e.tap(e.listen); await adv(300); expect(e.said.slice(5)).toEqual(['listen']);
  });
  it('reaches the buttons that stay in their place although the page that holds them glides, and all of these are known', async () => {
    const e = await open(); e.glides(); await e.tap(e.back); await adv(300); expect(e.said).toEqual(['back']);
    // what the styles keep in place. The ruler and the empty rows go along with the timeline, the others hear nothing of a finger
    const css = readFileSync('src/ui/styles.css', 'utf8').replace(/\/\*.*?\*\//gs, ''), kept = [...css.matchAll(/([^{}]+)\{[^{}]*position:sticky[^{}]*\}/g)].flatMap((m) => m[1]!.trim().split(',')).filter((q) => !['.ruler', '.ghost span', '.fd b', '.tag', '.cap'].includes(q));
    expect(kept.sort()).toEqual((await import('@/ui/glide')).STAYS.split(',').sort());
  });
  it('is left to an iPhone, which tells every button by itself', async () => {
    vi.stubGlobal('navigator', { userAgent: IPHONE }); const { tapsBeside } = await import('@/ui/glide'); tapsBeside(); expect(page).toEqual({});
  });
  it('only stops the glide when it is in the list, and is nothing where a finger stays, strays, comes as the second one or is taken away', async () => {
    const e = await open(), none = async (f: () => unknown) => { e.glides(); await f(); await adv(600); expect(e.said).toEqual([]); };
    await none(() => e.tap(e.inside)); await none(() => { e.plays(); return e.tap(e.inside); }); // while the film plays, the timeline moves as well
    await none(() => e.tap(e.beside, 450)); await none(() => e.tap(e.beside, 60, { clientX: 80 })); await none(() => e.tap(e.beside, 60, {}, { isPrimary: false }));
    await none(() => e.tap(e.beside, 60, { pointerId: 99 })); await none(async () => { const gone = e.tap(e.beside); page.pointercancel(at()); await gone; });
    await none(() => e.tap(e.beside, 60, {}, { pointerType: 'mouse' })); // the right button of a mouse is no tap, and of the left one the browser always tells
    await none(async () => { await adv(700); await e.tap(e.beside); }); // nothing glides any more
    await none(() => e.tap(e.off)); await none(() => { e.glides(e.row); return e.tap(e.kind); }); // a row that glides by itself in the bar that stays
  });
});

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
