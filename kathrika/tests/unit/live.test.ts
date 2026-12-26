/** Which pictures of a playing video the preview gets, and when two of them may fade into each other. */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { assets, type Asset } from '../../src/engine/media/assets';
import { LiveFrames } from '../../src/engine/media/live';
import { newMedia, newProject, shown, type MediaItem, type Project } from '../../src/engine/model';

vi.mock('../../src/engine/media/light', () => ({ playUrl: () => Promise.resolve({ url: 'blob:film', light: false }) }));
/** The small pictures of the timeline, one a second. */
vi.mock('../../src/engine/media/assets', async (real) => ({ ...(await real<typeof import('../../src/engine/media/assets')>()), stripOf: () => ({ step: 1, frames: Array.from({ length: 60 }, (_, i) => ({ small: i })), aspect: 16 / 9 }) }));

/** A video element whose pictures come when the test says so. */
class Film {
  readyState = 4; paused = true; ended = false; playbackRate = 1; videoWidth = 640; videoHeight = 360; duration = 60; currentTime = 0; src = ''; style = {};
  private heard: Record<string, () => void> = {};
  /** Whoever waits for the next picture. Each is told once. */
  private next = new Map<number, (now: number, meta: { mediaTime: number }) => void>(); private asked = 0;
  requestVideoFrameCallback(f: (now: number, meta: { mediaTime: number }) => void) { this.wished = performance.now(); this.next.set(++this.asked, f); return this.asked; }
  /** Chrome's rule for a video that nobody sees: when nobody has asked for a picture within the last second, it begins with four a second. This says how the last start was. */
  lively = false; wished = -1e9;
  cancelVideoFrameCallback(n: number) { this.next.delete(n); }
  addEventListener(k: string, f: () => void) { this.heard[k] = f; }
  play() { this.paused = false; this.since = performance.now(); this.lively = this.since - this.wished < 1000; return Promise.resolve(); } pause() { this.paused = true; }
  /** When it was told to play. */
  since = 0;
  load() {} setAttribute() {} removeAttribute() {} remove() {} append() {}
  arrive() { this.heard.seeked(); }
  /** Its file cannot be read any more. */
  fail() { this.readyState = 1; this.heard.error(); }
  /** The phone has ended the process that plays, and loads the video once more by itself. */
  empty() { this.readyState = 0; this.currentTime = 0; for (const k of ['emptied', 'loadstart']) this.heard[k]?.(); }
  loaded() { this.readyState = 4; this.heard.loadeddata(); }
  /** And has forgotten who waits for its pictures. */
  forget() { this.next.clear(); }
  picture(t: number) { this.currentTime = t; const l = [...this.next.values()]; this.next.clear(); for (const f of l) f(0, { mediaTime: t }); }
}
let film: Film, films: Film[] = [];
beforeEach(() => {
  films = [];
  vi.stubGlobal('document', { createElement: (tag: string) => { const e = new Film(); if (tag === 'video') films.push(film = e); return e; }, body: { append() {} } });
  assets.value = new Map([['v', { id: 'v', kind: 'video', name: 'v', mime: '', size: 1, w: 640, h: 360, dur: 60, fps: 30, created: 0 } satisfies Asset]]);
});
afterEach(() => vi.unstubAllGlobals());

test('a video that the phone loads anew in the middle of a jump shows the right picture afterwards', async () => {
  const clip = newMedia('v', 20, { id: 'a' }), p = newProject({ main: [clip] }), live = new LiveFrames(() => {}), see = (t: number) => { live.sync(p, t, false); return live.provider(clip, t, p); };
  see(4); await Promise.resolve(); await Promise.resolve();
  see(4); film.arrive();
  expect(see(4)?.exact).toBe(true);
  see(9); film.empty(); // nothing more comes from that jump
  expect(see(9)?.exact).toBe(false);
  film.loaded();
  expect(film.currentTime).toBeCloseTo(9, 2);
  film.arrive();
  expect(see(9)).toMatchObject({ src: film, exact: true });
  live.dispose();
});

test('a video that the phone loads anew while nothing moves is drawn anew, and its pictures count again when it plays', async () => {
  const clip = newMedia('v', 20, { id: 'a' }), p = newProject({ main: [clip] }), live = new LiveFrames(() => {}), see = (t: number, on = false) => { live.sync(p, t, on); return live.provider(clip, t, p); };
  see(4); await Promise.resolve(); await Promise.resolve();
  see(4); film.arrive();
  const { ver } = see(4)!;
  film.empty(); film.forget(); film.currentTime = 4; film.loaded(); // back at its place by itself, so that no jump is needed
  expect(see(4)).toMatchObject({ src: film, exact: true });
  expect(see(4)!.ver).not.toBe(ver);
  see(4, true);
  const seen = [1, 2, 3].map((i) => { film.picture(4 + i / 30); return see(4 + i / 30, true)!.ver; });
  expect(new Set(seen).size).toBe(3);
  // and only once each
  const n = (v: unknown) => Number(String(v).split(':').at(-1));
  expect(n(seen[2]) - n(seen[1])).toBe(1);
  live.dispose();
});

test('a video begins to move at once, however long it has stood: it is asked for its next picture with every start', async () => {
  vi.useFakeTimers({ now: 0, toFake: ['performance', 'setTimeout', 'clearTimeout'] });
  try {
    const clip = newMedia('v', 20, { id: 'a' }), p = newProject({ main: [clip] }), live = new LiveFrames(() => {}), see = (t: number, on = false) => { live.sync(p, t, on); return live.provider(clip, t, p); };
    see(4); await Promise.resolve(); await Promise.resolve();
    see(4); film.arrive();
    const starts = [100, 3000, 60000].map((ms) => { vi.advanceTimersByTime(ms); see(4, true); const { lively } = film; film.picture(film.currentTime + 0.03); see(4); return lively; });
    expect(starts).toEqual([true, true, true]);
    live.dispose();
  } finally { vi.useRealTimers(); }
});

test('while the line waits for a sound that comes late, the videos stand, and start as much earlier as they need to get going', async () => {
  const one = newMedia('v', 3, { id: 'a' }), two = newMedia('v', 3, { id: 'b', start: 3, in: 20 }), p = newProject({ main: [one, two] }), live = new LiveFrames(() => {}), see = (t: number, on: boolean, still = 0) => { live.sync(p, t, on, still); return live.provider(one, t, p); };
  see(1, false); await Promise.resolve(); await Promise.resolve();
  see(1, false); film.arrive();
  live.prime(); expect(film.paused).toBe(true); // started from the tap, and stopped at once
  await Promise.resolve();
  const at = [0.3, 0.2, 0.12, 0.08, 0].map((still) => { see(1, true, still); return film.paused; });
  expect(at).toEqual([true, true, true, false, false]);
  expect(film.currentTime).toBeCloseTo(1, 2);
  live.dispose();
});

test('a video that went on before anybody knew that the sound is late does not jump back: it stands until the line has come to it', async () => {
  const clip = newMedia('v', 20, { id: 'a' }), p = newProject({ main: [clip] }), live = new LiveFrames(() => {}), see = (t: number, on: boolean, still = 0) => { live.sync(p, t, on, still); return [film.paused, Math.round(film.currentTime * 100) / 100]; };
  see(1, false); await Promise.resolve(); await Promise.resolve();
  see(1, false); film.arrive();
  expect(see(1, true)).toEqual([false, 1]);
  film.picture(1.1);
  expect([see(1.02, true, 1), see(1.02, true, 0.05), see(1.03, true)]).toEqual([[true, 1.1], [true, 1.1], [false, 1.1]]);
  // one that is at quite another place goes to the right one, and one that is behind as well
  film.currentTime = 1.5; expect(see(1.04, true, 1)).toEqual([true, 1.04]); film.arrive();
  film.currentTime = 0.9; expect(see(1.04, true, 1)).toEqual([true, 1.04]);
  live.dispose();
});

/** Plays a film whose videos go on by themselves, 0.08 s after they were told to, and need 0.05 s for a jump to another place. Says at each picture what every clip on the screen shows: the second in its file, 'small' for a small picture of the timeline, 'the last one' where that stays, or nothing. `pace`: they run that much slower than they are told to, as real ones do. */
async function play(p: Project, from: number, to: number, before?: (look: (t: number) => Promise<void>) => Promise<void>, still = 0.3, pace = 1) {
  const live = new LiveFrames(() => {}), rest = async () => { for (let i = 0; i < 4; i++) { await Promise.resolve(); for (const f of films) f.arrive(); } };
  const look = async (t: number) => { live.sync(p, t, false); await rest(); live.sync(p, t, false); await rest(); }, seen: { t: number; clip: string; at: number | string }[] = [];
  await before?.(look); await look(from); live.prime(); live.sync(p, from, false); await Promise.resolve();
  const step = 1 / 60, jumps = new Map<Film, number>(); let line = from;
  for (let n = 0; line < to; n++) {
    const wait = Math.max(0, still - n * step), stood = films.map((f) => f.currentTime); if (!wait) line += step;
    live.sync(p, line, true, wait);
    films.forEach((f, i) => { if (f.currentTime !== stood[i]) { jumps.set(f, 3); f.readyState = 1; } });
    for (const { m } of shown(p, line)) { const f = live.provider(m, line, p) as { key: string; src?: Film } | null; seen.push({ t: line, clip: m.id, at: f?.src instanceof Film ? f.src.currentTime : f?.key.startsWith('st:') ? 'small' : f?.key.startsWith('v:') ? 'the last one' : 'nothing' }); }
    vi.advanceTimersByTime(1000 / 60);
    for (const f of films) {
      const left = (jumps.get(f) ?? 0) - 1;
      if (left >= 0) { jumps.set(f, left); if (!left) { f.readyState = 4; f.arrive(); } } else if (!f.paused && performance.now() - f.since >= 80) {
        const to = f.currentTime + step * f.playbackRate * pace, n = (t: number) => Math.floor(t * 30 + 1e-6); if (n(to) !== n(f.currentTime)) f.picture(to); else f.currentTime = to;
      }
    }
    await Promise.resolve();
  }
  live.dispose();
  /** How far each picture is from the one that belongs there, in seconds of its file. */
  const off = (s: (typeof seen)[number]) => { const m = [...p.main, ...p.layers].find((x) => x.id === s.clip) as MediaItem; return typeof s.at === 'string' ? s.at : +(s.at - (m.in + (s.t - m.start) * m.speed)).toFixed(2); };
  return seen.map((s) => ({ ...s, off: off(s) }));
}
const wrong = (l: Awaited<ReturnType<typeof play>>, most = 0.06) => l.filter((x) => typeof x.off === 'string' || Math.abs(x.off) > most).map((x) => `${x.clip} at ${x.t.toFixed(2)}: ${x.off}`).join(', ');

describe('at the cuts', () => {
  beforeEach(() => { vi.useFakeTimers({ now: 5000, toFake: ['performance', 'setTimeout', 'clearTimeout'] }); });
  afterEach(() => { vi.useRealTimers(); });
  const piece = (id: string, start: number, dur: number, at: number, more = {}) => newMedia('v', dur, { id, start, in: at, ...more });

  test('of a clip that was split twice its video just goes on, and nothing is shown twice', async () => {
    const p = newProject({ main: [piece('a', 0, 4, 10), piece('b', 4, 1, 14), piece('c', 5, 3, 15)] });
    expect(wrong(await play(p, 3, 7))).toBe('');
    expect(films.length).toBe(1);
  });
  test('and also when a video still stands where somebody has looked at the last piece before', async () => {
    const p = newProject({ main: [piece('a', 0, 4, 10), piece('b', 4, 1, 14), piece('c', 5, 3, 15)], layers: [piece('over', 7, 3, 50)] });
    expect(wrong(await play(p, 4.2, 5.5, async (look) => { await look(9); await look(7.5); }))).toBe('');
  });
  test('and a copy that lies over the second piece has a video of its own, and it is ready', async () => {
    const p = newProject({ main: [piece('a', 0, 4, 10), piece('b', 4, 3, 14)], layers: [piece('over', 4, 3, 14)] });
    expect(wrong(await play(p, 2, 6))).toBe('');
  });
  test.each([2, 4, 8])('behind a piece that is %s times as fast the next one is in step from its first picture on', async (speed) => {
    const p = newProject({ main: [piece('a', 0, 3, 1, { speed }), piece('b', 3, 3, 1 + 3 * speed)] });
    expect(wrong((await play(p, 0.5, 5, undefined, 0.3, 0.94)).filter((x) => x.clip === 'b'))).toBe('');
  });
  test('and slow pieces, whose next picture is long in coming, do not make the app believe that a video needs so long to get going', async () => {
    const slow = { speed: 0.1 }, p = newProject({ main: [piece('a', 0, 1, 10, slow), piece('b', 1, 1, 20, slow), piece('c', 2, 1, 30, slow), piece('d', 3, 3, 40)] });
    expect(wrong((await play(p, 0.5, 5)).filter((x) => x.clip === 'd'))).toBe('');
  });
  test('and one that is too fast to be played goes from picture to picture, without a blur between them', async () => {
    const p = newProject({ main: [piece('a', 0, 2, 1, { speed: 20 })] }), l = await play(p, 0.2, 1.8);
    expect(l.filter((x) => x.off === 'small' || x.off === 'nothing').length).toBe(0);
    expect(new Set(l.map((x) => x.at)).size).toBeGreaterThan(15);
  });
  test.each([0.02, 0.05, 0.1, 0.2, 0.3, 0.6])('to another place in the file: also when playing begins %s s before one', async (before) => {
    const p = newProject({ main: [piece('a', 0, 4, 10), piece('b', 4, 3, 40)] });
    expect(wrong(await play(p, 4 - before, 6, undefined, 0.08))).toBe('');
  });
});

test('at a pause the picture on the screen stays until the right one is there. Only for a place that is far away a small one of the timeline is shown meanwhile', async () => {
  const clip = newMedia('v', 50, { id: 'a' }), p = newProject({ main: [clip] }), live = new LiveFrames(() => {}), see = (t: number, on = false) => { live.sync(p, t, on); const f = live.provider(clip, t, p); return [f?.key.split(':')[0], f?.src instanceof Film, f?.exact]; };
  see(4); film.readyState = 1; await Promise.resolve(); await Promise.resolve();
  expect(see(4)).toEqual(['st', false, false]); // nothing else is there yet
  film.readyState = 4; film.arrive(); see(4, true); film.picture(4.1); expect(see(4.07, true)).toEqual(['v', true, true]);
  // the video goes back by a picture, and has nothing to show until it is there
  film.readyState = 1; expect(see(4.07)).toEqual(['v', false, false]);
  film.readyState = 4; film.arrive(); expect(see(4.07)).toEqual(['v', true, true]);
  film.readyState = 1; expect(see(9)).toEqual(['st', false, false]);
  // whose file cannot be read any more: the small ones are all there is, and nobody has to wait for anything
  film.readyState = 4; film.arrive(); film.picture(9); see(9); film.fail(); expect(see(9.1)).toEqual(['st', false, true]);
  live.dispose();
});

test('and while a finger pulls the timeline the preview goes along, also when no picture of the video is ever drawn, because the next one is wanted already when it comes', async () => {
  const clip = newMedia('v', 50, { id: 'a' }), p = newProject({ main: [clip] }), live = new LiveFrames(() => {}), see = (t: number) => { live.sync(p, t, false); return live.provider(clip, t, p); };
  see(4); await Promise.resolve(); await Promise.resolve(); see(4); film.arrive(); film.picture(4); let on = 4; expect(see(4)?.src).toBe(film);
  const off: number[] = [];
  for (let t = 4; t < 9; t += 1 / 60) {
    film.readyState = 1; const f = see(t)!; // on its way, as Chrome tells it
    if (f.key.startsWith('st:')) on = +f.key.split(':')[2] + 0.5;
    off.push(Math.abs(on - t));
    if (off.length % 4 === 0) { film.readyState = 4; film.arrive(); film.picture(t - 0.02); }
  }
  expect(Math.max(...off)).toBeLessThan(0.55);
  live.dispose();
});

test('while somebody pulls the timeline the picture under the finger comes first, and the clip behind the cut gets to its place when that one is there', async () => {
  const one = newMedia('v', 4, { id: 'a', in: 10 }), two = newMedia('v', 3, { id: 'b', start: 4, in: 40 }), p = newProject({ main: [one, two] }), live = new LiveFrames(() => {}), at = () => films.map((f) => +f.currentTime.toFixed(2));
  const rest = async (t: number) => { for (let i = 0; i < 3; i++) { live.sync(p, t, false); await Promise.resolve(); await Promise.resolve(); for (const f of films) f.arrive(); } };
  await rest(3.8); expect(at()).toEqual([13.8, 39.8]);
  for (const t of [3.82, 3.85, 3.9]) live.sync(p, t, false); // the finger moves on before the first picture is there
  expect(at()).toEqual([13.82, 39.8]);
  films[0].arrive(); live.sync(p, 3.9, false); expect(at()).toEqual([13.9, 39.8]);
  films[0].arrive(); live.sync(p, 3.9, false); expect(at()).toEqual([13.9, 39.9]);
  live.dispose();
});

test('the recording of a screen, where nothing moves for seconds, goes on at once where something moves again', async () => {
  vi.useFakeTimers({ now: 0, toFake: ['performance', 'setTimeout', 'clearTimeout'] });
  try {
    const clip = newMedia('v', 50, { id: 'a' }), p = newProject({ main: [clip] }), live = new LiveFrames(() => {});
    live.sync(p, 4, false); await Promise.resolve(); await Promise.resolve(); live.sync(p, 4, false); film.arrive();
    const since: number[] = []; for (let t = 4; t < 9; t += 1 / 60) { live.sync(p, t, true); film.currentTime = t; vi.advanceTimersByTime(1000 / 60); since.push(performance.now() - film.wished); }
    expect(Math.max(...since)).toBeLessThan(600);
    live.dispose();
  } finally { vi.useRealTimers(); }
});

test('in smooth slow motion a picture fades into the next one, but never out of one from another place', async () => {
  const clip = newMedia('v', 200, { id: 'a', speed: 0.2, smooth: true }), p = newProject({ main: [clip] }), live = new LiveFrames(() => {});
  const see = (t: number) => { live.sync(p, t / 0.2, true); return live.provider(clip, t, p)?.mix; };
  see(4); await Promise.resolve(); await Promise.resolve();
  film.arrive(); film.picture(4); see(4.01);
  film.picture(4 + 1 / 30);
  expect(see(4 + 1.5 / 30)).toBeCloseTo(0.5, 1);
  // to another place while it plays
  see(20);
  film.arrive();
  expect(see(20)).toBeUndefined();
  film.picture(20);
  expect(see(20.01)).toBeUndefined();
  film.picture(20 + 1 / 30);
  expect(see(20 + 1.5 / 30)).toBeCloseTo(0.5, 1);
  live.dispose();
});
