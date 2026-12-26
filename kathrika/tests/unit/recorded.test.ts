/** A film that is recorded while it plays, on phones without a video encoder: what becomes of it when the graphics chip is taken away. The player, its sound and the recorder are played. */
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { newMedia, newProject } from '../../src/engine/model';
import { chip } from './chip';

/** Until when the first clip is waited for, in seconds. */
const slow = vi.hoisted(() => ({ clip: 0 }));
vi.mock('../../src/engine/media/live', () => ({ LiveFrames: class {
  size = [760, 1350]; later = () => null;
  provider = (m: { asset: string }) => ({ key: m.asset, w: 1920, h: 1080, src: { id: m.asset }, ver: 1, still: true });
  sync() {} prime() {} pauseAll() {} renew() {} dispose() {}
  waiting() { return performance.now() / 1000 < slow.clip; }
} }));
class Card {
  state = 'running'; destination = {}; get currentTime() { return performance.now() / 1000; }
  resume() { return Promise.resolve(); } close() { return Promise.resolve(); } createBuffer() { return { copyToChannel() {} }; }
  createGain() { return { gain: { value: 1 }, connect() {}, disconnect() {} }; }
  createBufferSource() { return { connect() {}, disconnect() {}, start() {}, stop() {} }; }
  createMediaStreamDestination() { return { stream: { getAudioTracks: () => [{}] } }; }
}
class Tape {
  static isTypeSupported = (t: string) => t === 'video/webm';
  state = 'inactive'; ondataavailable?: (e: { data: Blob }) => void; onstop?: () => void;
  start() { this.state = 'recording'; }
  stop() { this.state = 'inactive'; setTimeout(() => { this.ondataavailable?.({ data: new Blob(['film']) }); this.onstop?.(); }); }
}
let made: ReturnType<typeof chip>[] = [];
beforeEach(() => {
  made = []; slow.clip = 0;
  vi.useFakeTimers({ now: 0, toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance', 'Date'] });
  vi.stubGlobal('window', globalThis); vi.stubGlobal('AudioContext', Card); vi.stubGlobal('MediaRecorder', Tape);
  vi.stubGlobal('requestAnimationFrame', (f: () => void) => setTimeout(f, 16)); vi.stubGlobal('cancelAnimationFrame', (n: number) => clearTimeout(n));
  vi.stubGlobal('document', { hidden: false, addEventListener() {}, removeEventListener() {}, createElement() {
    // more than one listens on this canvas
    const c = chip(), el = c.canvas as unknown as Record<string, unknown>, put = (el.addEventListener as (k: string, f: (e: unknown) => void) => void).bind(el), all: Record<string, ((e: unknown) => void)[]> = {};
    el.addEventListener = (k: string, f: (e: unknown) => void) => { if (!all[k]) { all[k] = []; put(k, (e) => all[k].forEach((g) => g(e))); } all[k].push(f); };
    el.captureStream = () => ({ addTrack() {} });
    made.push(c); return el;
  } });
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

/** What comes of a film of two seconds, and after how many. `during` happens while it is made. */
async function film(during: () => Promise<void>) {
  const { exportProject } = await import('../../src/engine/export/export'), t0 = performance.now(); let says = '';
  const end = (s: string) => { says = `${s} after ${((performance.now() - t0) / 1000).toFixed(1)} s`; };
  void exportProject(newProject({ main: [newMedia('pic', 2)] }), { kind: 'video', short: 480, fps: 30, quality: 'normal' }, () => {}, new AbortController().signal).then(() => end('a film'), (e: Error) => end(e.message));
  while (!made.length) await vi.advanceTimersByTimeAsync(10);
  await during(); await vi.advanceTimersByTimeAsync(9000);
  return says;
}
test('it is there after as long as it plays', async () => { expect(await film(async () => {})).toMatch(/^a film after 2/); });
test('it ends at once when the chip is taken away, for all that comes would be black', async () => {
  expect(await film(async () => { await vi.advanceTimersByTimeAsync(1000); made[0].lose(); })).toBe('gpu after 1.0 s');
});
test('nor is a black one handed over when the chip was taken away and is back before the recorder has begun', async () => {
  slow.clip = 0.8;
  expect(await film(async () => { await vi.advanceTimersByTimeAsync(200); made[0].lose(); await vi.advanceTimersByTimeAsync(60); made[0].back(); })).toMatch(/^gpu after 0/);
});
