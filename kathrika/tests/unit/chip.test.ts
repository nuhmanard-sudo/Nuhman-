/** The background removal and the phone's graphics chip. The film, the networks, the chip and the clock are played; the helper that does the work is the real one. */
import { AsyncLocalStorage } from 'node:async_hooks';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const phone = vi.hoisted(() => ({ /** So many pictures get an answer from the chip, then it is silent. */ until: Infinity, /** The phone takes it away after so many milliseconds of silence. */ gone: Infinity, silent: Infinity, /** Which engine each picture went to. */ asked: [] as string[] }));
const store = new Map<string, string>(), page = Object.assign(new EventTarget(), { baseURI: 'http://x/', hidden: false }), WAY = 'kathrika.cut.by';
vi.stubGlobal('document', page);
vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
vi.stubGlobal('fetch', async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) }));
type Side = { onmessage: ((e: { data: unknown }) => void) | null; postMessage(data: unknown): void };
/** Helpers run beside the page. Each has its own memory and its own `self`, and a graphics chip that was not used before. `loading`: the clock stands still until they are there. */
const own = new AsyncLocalStorage<Side>();
Object.defineProperty(globalThis, 'self', { get: () => own.getStore(), configurable: true });
let helpers = 0, loading: Promise<unknown> = Promise.resolve();
vi.stubGlobal('Worker', class implements Side {
  onmessage: Side['onmessage'] = null;
  private inside: Side = { onmessage: null, postMessage: (data) => queueMicrotask(() => this.onmessage?.({ data })) };
  constructor() { phone.silent = Infinity; loading = own.run(this.inside, () => import(/* @vite-ignore */ `@/engine/cut/worker?${++helpers}`)); }
  postMessage(data: unknown) { void loading.then(() => own.run(this.inside, () => this.inside.onmessage!({ data }))); }
  terminate() { this.onmessage = null; }
});
vi.mock('@/lib/db', () => ({ db: { get: async () => undefined, keys: async () => [], del: async () => {}, spare: async () => {} } }));
vi.mock('@/engine/media/assets', () => ({ assetOf: (id: string) => ({ id, kind: 'video', w: 32, h: 18, dur: 0.4 }), bitmapOf: () => null, ensureBitmap: async () => {}, loopOf: () => null }));
/** Ten pictures a second, with something bright in their middle. */
vi.mock('@/engine/media/watch', () => ({
  look: async (_: string, from: number, to: number, _side: number, begin: () => (d: unknown, t: number) => void | Promise<void>) => {
    const see = begin(), data = new Uint8ClampedArray(32 * 18 * 4).fill(20);
    for (let y = 5; y < 13; y++) data.fill(240, (y * 32 + 10) * 4, (y * 32 + 22) * 4);
    for (let n = Math.floor(from * 10 + 1e-6); n < to * 10; n++) await see({ data: data.slice(), width: 32, height: 18 }, n / 10);
  },
}));
/** The network that is asked about taps cuts out what is bright. */
vi.mock('@/engine/cut/net', () => ({
  Net: { open: async (way: string) => ({ free() {}, run: (x: Float32Array) => {
    phone.asked.push(way);
    if (way === 'gpu' && --phone.until < 0) { phone.silent = Math.min(phone.silent, performance.now()); return new Promise(() => {}); }
    return new Promise((ok) => setTimeout(ok, way === 'gpu' ? 2 : 20, x.filter((_, i) => i % 4 === 0).map((v) => +(v > 0.5))));
  } }) },
}));
vi.mock('@/engine/cut/gpu', () => ({ chip: () => true, lost: () => performance.now() - phone.silent >= phone.gone }));

let C: typeof import('@/engine/cut/cut'), M: typeof import('@/engine/model');
/** The app starts anew. What it loads later on is there already, since the played clock does not wait for it. */
const start = async () => { vi.resetModules(); C = await import('@/engine/cut/cut'); M = await import('@/engine/model'); await import('@/engine/cut/gpu'); await import('@/engine/cut/find'); };
let films = 0;
/** Somebody taps on something in one more film. Tells which engines looked at its pictures. */
const film = async () => {
  const m = M.newMedia(`film${++films}`, 0.4, { cut: { what: 'tap', at: [[0.5, 0.5, 0]] } }), was = phone.asked.length;
  let end = false;
  const job = C.cutClip(m, { on: () => {}, stop: new AbortController().signal }).finally(() => { end = true; });
  job.catch(() => {});
  while (!end) { await loading; await vi.advanceTimersByTimeAsync(100); }
  await job;
  for (const t of [0.05, 0.25, 0.35]) expect(C.cutAt(m, t)?.v[9 * 32 + 16], `cut out at ${t} s`).toBeGreaterThan(127);
  return [...new Set(phone.asked.slice(was))].join(', ');
};
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance'] });
  store.clear(); Object.assign(phone, { until: Infinity, gone: Infinity, asked: [] });
  return () => void vi.useRealTimers();
});

/** From now on the chip is silent after so many pictures; `after`: so many milliseconds later the phone takes it away. The next helper gets a new one. */
const loses = (until: number, after = Infinity) => Object.assign(phone, { until, gone: after });
const works = () => loses(Infinity);
/** Another app was open for a moment. */
const leave = () => { for (const hidden of [true, false]) { page.hidden = hidden; page.dispatchEvent(new Event('visibilitychange')); } };

describe('the graphics chip', () => {
  it('is compared with the processor once', async () => {
    await start();
    expect(await film()).toBe('cpu, gpu'); expect(store.get(WAY)).toBe('gpu');
    expect(await film()).toBe('gpu');
    await start(); expect(await film()).toBe('gpu');
  });
  it('is tried once more where an earlier version had given it up', async () => {
    store.set('kathrika.cut.way', 'cpu'); await start();
    expect(await film()).toBe('cpu, gpu'); expect(store.get(WAY)).toBe('gpu');
  });
  it('gets the next film again when the phone took it away once', async () => {
    store.set(WAY, 'gpu'); await start();
    loses(4, 300);
    const t = performance.now();
    expect(await film(), 'the processor goes on').toBe('gpu, cpu');
    expect(performance.now() - t, 'and does not wait long for an answer that never comes').toBeLessThan(5000);
    expect(store.get(WAY)).toBe('gpu');
    works(); expect(await film()).toBe('gpu');
    await start(); expect(await film()).toBe('gpu');
  });
  it('is compared again when the phone took it away while it was tried out', async () => {
    await start();
    loses(1, 300);
    expect(await film()).toBe('cpu, gpu'); expect(store.get(WAY)).toBeUndefined();
    works(); expect(await film()).toBe('cpu, gpu'); expect(store.get(WAY)).toBe('gpu');
  });
  it('may be lost as often as another app is open', async () => {
    store.set(WAY, 'gpu'); await start();
    for (let k = 0; k < 4; k++) { loses(3, 300); setTimeout(leave, 30); expect(await film()).toBe('gpu, cpu'); }
    expect(store.get(WAY)).toBe('gpu');
  });
  it('is given up when it cannot stand the work: lost for the third time with no other app open, or lost after it had hung', async () => {
    store.set(WAY, 'gpu'); await start();
    for (let k = 1; k < 4; k++) { loses(3, 300); expect(await film()).toBe('gpu, cpu'); expect(store.get(WAY)).toBe(k < 3 ? 'gpu' : 'cpu'); }
    works(); expect(await film()).toBe('cpu');
    store.set(WAY, 'gpu'); await start(); loses(3, 12000);
    expect(await film()).toBe('gpu, cpu'); expect(store.get(WAY)).toBe('cpu');
  });
  it('is given up when it hangs', async () => {
    store.set(WAY, 'gpu'); await start(); loses(3);
    expect(await film()).toBe('gpu, cpu'); expect(store.get(WAY)).toBe('cpu');
    await start(); works(); expect(await film()).toBe('cpu');
  });
});
