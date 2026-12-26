/** A film that is recorded while it plays, on phones without a video encoder: what becomes of it when the graphics chip is taken away, or somebody opens another app. The player, its sound and the recorder are played. */
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { newMedia, newProject } from '../../src/engine/model';
import { chip } from './chip';

/** Until when the first clip is waited for, in seconds. */
const slow = vi.hoisted(() => ({ clip: 0 }));
vi.mock('../../src/engine/media/live', () => ({ LiveFrames: class {
  size = [760, 1350]; later = () => null;
  provider = (m: { asset: string }) => ({ key: m.asset, w: 1920, h: 1080, src: { id: m.asset }, ver: 1, still: true });
  sync() {} drawn() {} prime() {} pauseAll() {} renew() {} dispose() {}
  waiting() { return performance.now() / 1000 < slow.clip; }
} }));
class Card {
  static made = 0; constructor() { Card.made++; }
  state = 'running'; destination = {}; get currentTime() { return performance.now() / 1000; }
  resume() { return Promise.resolve(); } close() { return Promise.resolve(); } createBuffer() { return { copyToChannel() {} }; }
  createGain() { return { gain: { value: 1 }, connect() {}, disconnect() {} }; }
  createBufferSource() { return { connect() {}, disconnect() {}, start() {}, stop() {} }; }
  createMediaStreamDestination() { return { stream: { getAudioTracks: () => [{}] } }; }
}
class Tape {
  static isTypeSupported = (t: string) => t === 'video/webm';
  state = 'inactive'; ondataavailable?: (e: { data: Blob }) => void; onstop?: () => void;
  start() { this.state = 'recording'; } pause() { this.state = 'paused'; } resume() { this.state = 'recording'; }
  stop() { this.state = 'inactive'; setTimeout(() => { this.ondataavailable?.({ data: new Blob(['film']) }); this.onstop?.(); }); }
}
let made: ReturnType<typeof chip>[] = [], tapes: Tape[] = [], held: (() => void)[] = [];
/** The page: who is told when another app covers it. No pictures are drawn meanwhile. */
const page = { hidden: false, told: new Set<() => void>() };
const cover = (on: boolean) => { page.hidden = on; for (const f of [...page.told]) f(); if (!on) held.splice(0).forEach((f) => f()); };
beforeEach(() => {
  made = []; tapes = []; held = []; slow.clip = 0; page.hidden = false; Card.made = 0;
  vi.useFakeTimers({ now: 0, toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance', 'Date'] });
  vi.stubGlobal('window', globalThis); vi.stubGlobal('AudioContext', Card); vi.stubGlobal('MediaRecorder', class extends Tape { constructor() { super(); tapes.push(this); } });
  vi.stubGlobal('requestAnimationFrame', (f: () => void) => setTimeout(() => { if (page.hidden) held.push(f); else f(); }, 16)); vi.stubGlobal('cancelAnimationFrame', (n: number) => clearTimeout(n));
  vi.stubGlobal('document', { get hidden() { return page.hidden; }, addEventListener: (_: string, f: () => void) => page.told.add(f), removeEventListener: (_: string, f: () => void) => page.told.delete(f), createElement() {
    // more than one listens on this canvas
    const c = chip(), el = c.canvas as unknown as Record<string, unknown>, put = (el.addEventListener as (k: string, f: (e: unknown) => void) => void).bind(el), all: Record<string, ((e: unknown) => void)[]> = {};
    el.addEventListener = (k: string, f: (e: unknown) => void) => { if (!all[k]) { all[k] = []; put(k, (e) => all[k].forEach((g) => g(e))); } all[k].push(f); };
    el.captureStream = () => ({ addTrack() {} });
    made.push(c); return el;
  } });
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

/** What the recorder was given: the first and the last place of the film, and the longest step between two. */
let seen: number[] = [];
const taped = () => [seen[0] < 0.1, seen.at(-1)! > 1.9, Math.max(...seen.map((t, i) => t - (seen[i - 1] ?? t))) < 0.1];
/** What comes of a film of two seconds, and after how many. `during` happens while it is made. */
async function film(during: () => Promise<void>) {
  const { exportProject } = await import('../../src/engine/export/export'), t0 = performance.now(); let says = ''; seen = [];
  const end = (s: string) => { says = `${s} after ${((performance.now() - t0) / 1000).toFixed(1)} s`; };
  void exportProject(newProject({ main: [newMedia('pic', 2)] }), { kind: 'video', short: 480, fps: 30, quality: 'normal' }, (x) => { if (x.stage === 'render' && tapes[0]?.state === 'recording' && !page.hidden) seen.push(x.done * 2); }, new AbortController().signal).then(() => end('a film'), (e: Error) => end(e.message));
  while (!made.length) await vi.advanceTimersByTimeAsync(10);
  await during(); await vi.advanceTimersByTimeAsync(9000);
  return says;
}
test('it is there after as long as it plays, and as large as was asked for', async () => {
  expect(await film(async () => {})).toMatch(/^a film after 2/); expect(taped()).toEqual([true, true, true]);
  const { width, height } = made[0].canvas; expect([width, height]).toEqual([480, 854]);
});
test.each([['before the clips can play', 200, 5000], ['only for a moment, before the clips can play', 200, 100], ['in the middle of it', 1800, 5000], ['in the middle of it, for ten minutes', 1800, 600e3], ['before the clips can play, for ten minutes', 200, 600e3]])('somebody opens another app, %s: it goes on when they are back, and nothing of it is missing', async (_, away, back) => {
  slow.clip = 0.8;
  expect(await film(async () => { await vi.advanceTimersByTimeAsync(away); cover(true); await vi.advanceTimersByTimeAsync(back); expect(tapes[0].state).not.toBe('recording'); cover(false); })).toMatch(/^a film/);
  expect(taped()).toEqual([true, true, true]);
});
test('whoever leaves the app in the last moment of it does not get the film twice', async () => {
  expect(await film(async () => { while (!tapes[0] || (seen.at(-1) ?? 0) < 1.975) await vi.advanceTimersByTimeAsync(4); cover(true); await vi.advanceTimersByTimeAsync(3000); cover(false); })).toMatch(/^a film after 5/);
  expect(seen.filter((t, i) => t < (seen[i - 1] ?? 0) - 0.05)).toEqual([]);
});
test('once it was cancelled nothing goes on drawing', async () => {
  const stop = new AbortController(), end = vi.fn(), { exportProject } = await import('../../src/engine/export/export');
  void exportProject(newProject({ main: [newMedia('pic', 2)] }), { kind: 'video', short: 480, fps: 30, quality: 'normal' }, () => {}, stop.signal).catch(end);
  await vi.advanceTimersByTimeAsync(1000); expect(made[0].drawn().length).toBeGreaterThan(0);
  stop.abort(); await vi.advanceTimersByTimeAsync(5000);
  expect([end.mock.calls.length, made[0].drawn().length]).toEqual([1, 0]);
});
test('a chip that is taken away meanwhile ends it, and nothing begins to play in an empty room when they are back', async () => {
  expect(await film(async () => { await vi.advanceTimersByTimeAsync(1000); cover(true); await vi.advanceTimersByTimeAsync(2000); made[0].lose(); await vi.advanceTimersByTimeAsync(2000); cover(false); })).toBe('gpu after 3.0 s');
  expect(Card.made).toBe(1);
});
test('it ends at once when the chip is taken away, for all that comes would be black', async () => {
  expect(await film(async () => { await vi.advanceTimersByTimeAsync(1000); made[0].lose(); })).toBe('gpu after 1.0 s');
});
test('nor is a black one handed over when the chip was taken away and is back before the recorder has begun', async () => {
  slow.clip = 0.8;
  expect(await film(async () => { await vi.advanceTimersByTimeAsync(200); made[0].lose(); await vi.advanceTimersByTimeAsync(60); made[0].back(); })).toMatch(/^gpu after 0/);
});
