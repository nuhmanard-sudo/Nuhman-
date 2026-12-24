/** The preview's transport: who may go on after waiting for clips and for the sound card, and what is drawn while nothing plays. */
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { pcmVersion } from '../../src/engine/audio/pcm';
import { newMedia, newProject } from '../../src/engine/model';
import { chip } from './chip';

/** Seconds until the clips at a place can be seen, and until the sound card has woken up. */
const slow = vi.hoisted(() => ({ clip: {} as Record<number, number>, card: 0 }));
vi.mock('../../src/engine/media/live', () => ({ LiveFrames: class {
  size = [760, 1350]; later = () => null;
  provider = (m: { asset: string }) => ({ key: m.asset, w: 1920, h: 1080, src: { id: m.asset }, ver: 1, still: true });
  sync() {} prime() {} pauseAll() {} renew() {} dispose() {}
  waiting(_: unknown, from: number) { return performance.now() / 1000 < (slow.clip[from] ?? 0); }
} }));

class Card {
  static nodes: { on: boolean }[] = [];
  state = 'suspended'; outputLatency = 0.02; destination = {}; private from = 0;
  get currentTime() { return this.state === 'running' ? performance.now() / 1000 - this.from : 0; }
  resume() { return new Promise<void>((r) => setTimeout(() => { if (this.state !== 'running') { this.from = performance.now() / 1000; this.state = 'running'; } r(); }, slow.card * 1000)); }
  createGain() { return { gain: { value: 1 }, connect() {}, disconnect() {} }; }
  createBuffer() { return { copyToChannel() {} }; }
  createBufferSource() { const n = { on: false, connect() {}, disconnect() {}, start() { n.on = true; }, stop() { n.on = false; } }; Card.nodes.push(n); return n; }
  close() { return Promise.resolve(); }
}

beforeEach(() => {
  vi.useFakeTimers({ now: 0, toFake: ['setTimeout', 'clearTimeout', 'performance', 'Date'] });
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('document', { hidden: false, addEventListener() {}, removeEventListener() {} });
  vi.stubGlobal('requestAnimationFrame', (f: () => void) => setTimeout(f, 16));
  vi.stubGlobal('cancelAnimationFrame', (n: number) => clearTimeout(n));
  vi.stubGlobal('AudioContext', Card);
  Card.nodes = []; slow.clip = {}; slow.card = 0;
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

const open = async () => {
  const { Player } = await import('../../src/engine/player'), c = chip(), pl = new Player(c.canvas);
  pl.setProject(newProject({ main: [newMedia('pic', 20)] }));
  await vi.advanceTimersByTimeAsync(1000);
  return { pl, c };
};
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const heard = () => Card.nodes.filter((n) => n.on).length;

test('whoever is started last plays on, also when an earlier start still waits for its clip', async () => {
  const { pl } = await open();
  slow.clip = { 0: performance.now() / 1000 + 0.7 };
  void pl.play(0);
  await pass(100);
  pl.pause(); void pl.play(5);
  const times: number[] = [];
  for (let i = 0; i < 30; i++) { await pass(50); times.push(pl.time.peek()); }
  expect(times.every((t, i) => t >= (times[i - 1] ?? 5))).toBe(true);
  expect(times.at(-1)).toBeCloseTo(6.4, 0);
  pl.dispose();
});

test('a pause while the sound card wakes up leaves no sound behind', async () => {
  const { pl } = await open();
  slow.card = 0.2;
  void pl.play(0);
  await pass(100);
  pl.pause();
  await pass(1000);
  expect(heard()).toBe(0);
  expect(pl.time.peek()).toBe(0);
  pl.dispose();
});

test('a sound card that needs long joins the playback that is on by then', async () => {
  const { pl } = await open();
  slow.card = 0.9;
  void pl.play(0);
  await pass(500); // the picture has gone on without it
  expect(pl.time.peek()).toBeGreaterThan(0.05);
  expect(heard()).toBe(0);
  pl.pause(); void pl.play(8);
  await pass(1500);
  expect(heard()).toBeGreaterThan(0);
  expect(pl.time.peek()).toBeGreaterThan(8.5);
  expect(pl.time.peek()).toBeLessThan(9.6);
  pl.dispose();
});

test('a sound that gets ready while the next playback waits for its clip is not heard from the place of the last one', async () => {
  const { pl } = await open();
  void pl.play(0);
  await pass(1500);
  expect(heard()).toBeGreaterThan(0);
  pl.pause();
  slow.clip = { 12: performance.now() / 1000 + 0.7 };
  void pl.play(12);
  await pass(100);
  pcmVersion.value++;
  expect(heard()).toBe(0);
  await pass(1000);
  expect(heard()).toBeGreaterThan(0);
  pl.dispose();
});

test('what is played over and over begins again without a halt, also when the sound card sleeps', async () => {
  const { pl } = await open();
  slow.card = 1e6; pl.loop = true;
  void pl.play(19);
  const times: number[] = [];
  for (let i = 0; i < 60; i++) { await pass(50); times.push(pl.time.peek()); }
  const again = times.findIndex((t, i) => t < (times[i - 1] ?? 0)), last = times[again - 1], after = times.slice(again, again + 12);
  expect(last).toBeGreaterThan(19.9); expect(last).toBeLessThan(20);
  after.forEach((t, i) => expect(Math.abs(t - (i * 0.05 - 0.02)), String(after)).toBeLessThan(0.08));
  pl.dispose();
});

test('when the graphics chip was taken away and is back, the standing picture is drawn again', async () => {
  const { pl, c } = await open();
  await pass(3000);
  c.drawn();
  c.lose();
  await pass(500);
  expect(c.drawn()).toEqual([]);
  c.back();
  await pass(100);
  expect(c.drawn().some((d) => d.to === null)).toBe(true);
  pl.dispose();
});
