/** Which pictures of a playing video the preview gets, and when two of them may fade into each other. */
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { assets, type Asset } from '../../src/engine/media/assets';
import { LiveFrames } from '../../src/engine/media/live';
import { newMedia, newProject, shown, type MediaItem, type Project } from '../../src/engine/model';

vi.mock('../../src/engine/media/light', () => ({ playUrl: () => Promise.resolve({ url: 'blob:film', light: false }) }));
/** The small pictures of the timeline, one a second. */
const strip = vi.hoisted(() => ({ step: 1, frames: Array.from({ length: 60 }, (_, small) => ({ small })) as ({ small: number } | undefined)[], aspect: 16 / 9 }));
vi.mock('../../src/engine/media/assets', async (real) => ({ ...(await real<typeof import('../../src/engine/media/assets')>()), stripOf: () => strip }));

/** A video element whose pictures come when the test says so. */
class Film {
  readyState = 4; paused = true; ended = false; playbackRate = 1; videoWidth = 640; videoHeight = 360; duration = 60; currentTime = 0; src = ''; style = {};
  private heard: Record<string, () => void> = {};
  /** Whoever waits for the next picture. Each is told once. */
  private next = new Map<number, (now: number, meta: { mediaTime: number }) => void>(); private asked = 0;
  /** No word comes from any that stands still. */
  static silent = false;
  requestVideoFrameCallback(f: (now: number, meta: { mediaTime: number }) => void) { this.wished = performance.now(); this.next.set(++this.asked, f); return this.asked; }
  /** Chrome's rule for a video that nobody sees: when nobody has asked for a picture within the last second, it begins with four a second. This says how the last start was. */
  lively = false; wished = -1e9;
  cancelVideoFrameCallback(n: number) { this.next.delete(n); }
  addEventListener(k: string, f: () => void) { this.heard[k] = f; }
  play() { this.paused = false; this.since = performance.now(); this.lively = this.since - this.wished < 1000; return Promise.resolve(); } pause() { this.paused = true; }
  /** When it was told to play. */
  since = 0;
  load() {} setAttribute() {} removeAttribute() {} remove() {} append() {}
  /** It is at its place. The word about its picture comes with that, as in Chrome, or later, as in Safari. */
  arrive(word = true) { this.heard.seeked(); if (word) this.tell(this.currentTime); }
  /** Its file cannot be read any more. */
  fail() { this.readyState = 1; this.heard.error(); }
  /** The phone has ended the process that plays, and loads the video once more by itself. */
  empty() { this.readyState = 0; this.currentTime = 0; for (const k of ['emptied', 'loadstart']) this.heard[k]?.(); }
  loaded() { this.readyState = 4; this.heard.loadeddata(); }
  /** And has forgotten who waits for its pictures. */
  forget() { this.next.clear(); }
  picture(t: number, from = t) { this.currentTime = t; this.tell(from); }
  private tell(mediaTime: number) { if (Film.silent && this.paused) return; const l = [...this.next.values()]; this.next.clear(); for (const f of l) f(0, { mediaTime }); }
}
let film: Film, films: Film[] = [];
const nth = (n: number) => films[n];
beforeEach(() => {
  films = []; Film.silent = false;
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
    live.sync(p, line, true, wait, true);
    films.forEach((f, i) => { if (f.currentTime !== stood[i]) { jumps.set(f, 3); f.readyState = 1; } });
    for (const { m } of shown(p, line)) { const f = live.provider(m, line, p) as { key: string; src?: Film } | null; seen.push({ t: line, clip: m.id, at: f?.src instanceof Film ? f.src.currentTime : f?.key.startsWith('st:') ? 'small' : f?.key.startsWith('v:') ? 'the last one' : 'nothing' }); }
    live.drawn();
    films.forEach((f, i) => { if (f.currentTime !== stood[i] && !jumps.get(f)) { jumps.set(f, 3); f.readyState = 1; } });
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

describe('while a finger pulls the timeline', () => {
  beforeEach(() => { vi.useFakeTimers({ now: 5000, toFake: ['performance', 'setTimeout', 'clearTimeout'] }); });
  afterEach(() => { vi.useRealTimers(); });
  /**
   * Sixty draws a second, while the line goes from one second to another, `v` seconds in each. A video needs `jump` draws to get somewhere. `late`: it is one of Safari, which does not say that it has
   * no picture on the way, and hands out the new one so many draws after it says that it is there, or never, when it was sent on before. `stands`: how long each picture of the file is there, as in the
   * recording of a screen. Says what each draw has of every clip on the screen.
   */
  async function pull(film: Project | ((t: number) => [p: Project, line: number]), from: number, to: number, v: number, jump: number, late = 0, live = new LiveFrames(() => {}), stands = 0) {
    const seen: { t: number; clip: string; at: number; small: boolean; none: boolean; exact: boolean }[] = [], way = new Map<Film, number>(), shows = new Map<Film, number>(), held = new Map<string, number>();
    const draw = (time: number) => {
      const [p, t] = typeof film === 'function' ? film(time) : [film, time], stood = films.map((f) => f.currentTime), had = new Map(held); held.clear();
      live.sync(p, t, false, 0, true);
      for (const { m, at } of shown(p, t)) {
        const place = m.in + at * m.speed, f = live.provider(m, place, p)!, small = f.key.startsWith('st:');
        if (f.src instanceof Film) held.set(f.key, shows.get(f.src) ?? 99); else if (!small && had.has(f.key)) held.set(f.key, had.get(f.key)!); // what stays has to be there from the draw before
        seen.push({ t, clip: m.id, at: (small ? +f.key.split(':')[2] + 0.5 : held.get(f.key) ?? 99) - place, small, none: !small && !held.has(f.key), exact: f.exact !== false });
      }
      live.drawn();
      const off = (f: Film) => { way.set(f, jump); if (!late) f.readyState = 1; };
      films.forEach((f, i) => { if (f.currentTime !== stood[i]) off(f); });
      vi.advanceTimersByTime(1000 / 60);
      for (const f of films) {
        const left = (way.get(f) ?? -99) - 1, { currentTime } = f; way.set(f, left);
        if (!left) { f.readyState = 4; f.arrive(false); if (f.currentTime !== currentTime) { off(f); continue; } }
        if (left === -late) { shows.set(f, currentTime); f.picture(currentTime, stands ? Math.floor(currentTime / stands) * stands : currentTime); }
      }
    };
    for (let i = 0; i < 40; i++) { draw(from); await Promise.resolve(); await Promise.resolve(); }
    seen.length = 0;
    for (let t = from; Math.abs(t - from) < Math.abs(to - from); t += (v / 60) * Math.sign(to - from)) draw(t);
    const n = seen.length; for (let i = 0; i < 60; i++) draw(to);
    return { live, seen: seen.slice(0, n), end: seen.slice(n) };
  }
  const film50 = () => newProject({ main: [newMedia('v', 50, { id: 'a' })] }), many = (l: { at: number; t: number; small: boolean }[]) => new Set(l.filter((x) => !x.small).map((x) => (x.at + x.t).toFixed(2))).size;

  test.each([[0.2, 3, 0], [0.5, 2, 0], [0.5, 3, 0], [1, 3, 0], [2, 3, 0], [2, 6, 0], [3, 6, 0], [-1, 3, 0], [-2, 6, 0], [0.5, 2, 2], [1, 3, 2], [2, 4, 3]])('at %s s of film a second, where a jump takes %s draws and its picture comes %s later, sharp pictures go along with it, one after the other', async (v, jump, late) => {
    const { seen, end } = await pull(film50(), 20, 20 + v * 3, Math.abs(v), jump, late);
    expect(seen.filter((x) => x.small || x.none || (x.exact && !late && Math.abs(x.at) > 0.03))).toEqual([]);
    expect(Math.max(...seen.map((x) => Math.abs(x.at)))).toBeLessThan(0.05 + (Math.abs(v) * (2 * (jump + late) + 4)) / 60);
    expect(many(seen)).toBeGreaterThan(Math.min(Math.abs(v) * 60, 180 / (jump + late + 3)));
    seen.forEach((x, i) => { if (i) expect((x.t + x.at - seen[i - 1].t - seen[i - 1].at) * Math.sign(v)).toBeGreaterThan(-0.001); }); // none goes back
    expect(end.at(-1)).toMatchObject({ small: false, exact: true }); expect(Math.abs(end.at(-1)!.at)).toBeLessThan(0.013);
  });
  test.each([[4, 6, 0], [4, 9, 0], [8, 9, 0], [6, 7, 3]])('and where that is faster than the video, at %s s of film a second and %s draws for a jump, the small ones of the timeline do, without taking turns with sharp ones that lie behind', async (v, jump, late) => {
    const { seen, end } = await pull(film50(), 5, 5 + v * 4, v, jump, late);
    expect(seen.filter((x) => x.none || Math.abs(x.at) > 0.85)).toEqual([]);
    expect(seen.filter((x, i) => i && x.small !== seen[i - 1].small).length).toBeLessThan(2);
    expect(Math.abs(end.at(-1)!.at)).toBeLessThan(0.013);
  });
  test('and over the cuts nothing comes on the screen that does not belong there: no picture from before a clip’s beginning, none of where it was looked at before, and it is never black', async () => {
    const one = newMedia('v', 4, { id: 'a', in: 10 }), two = newMedia('v', 4, { id: 'b', start: 4, in: 30 }), split = newMedia('v', 4, { id: 'c', start: 8, in: 34 }), p = newProject({ main: [one, two, split] }), l = new LiveFrames(() => {});
    expect((await pull(p, 3.4, 4.8, 1, 3)).seen.filter((x) => x.small || x.none)).toEqual([]); // the second one is ready when the finger comes there
    for (const from of [6.5, 4, 4.4]) { // where the second clip was looked at before
      await pull(p, from, from + 0.3, 1, 3, 0, l);
      const { seen } = await pull(p, 3.4, 4.8, 1, 3, 0, l), b = seen.filter((x) => x.clip === 'b');
      expect(seen.filter((x) => x.none)).toEqual([]); expect(b.length).toBeGreaterThan(40);
      expect(b.filter((x) => !x.small && x.at + x.t - 4 < -0.04)).toEqual([]);
      expect(Math.max(...seen.map((x) => Math.abs(x.at)))).toBeLessThan(0.55);
    }
    expect((await pull(p, 7.2, 8.8, 1, 3, 0, l)).seen.filter((x) => x.small || x.none)).toEqual([]); // where a clip was only split nothing is to be seen of it
  });
  test.each([['front', 1, 3, 0], ['front', -1, 3, 0], ['end', 1, 3, 0], ['end', -1, 6, 0], ['front', 1, 3, 2]])('and also while it pulls the %s of a clip', async (edge, to, jump, late) => {
    const at = (t: number): [Project, number] => edge === 'front' ? [newProject({ main: [newMedia('v', 5, { id: 'a', in: t })] }), 0] : [newProject({ main: [newMedia('v', t, { id: 'a', in: 10 })] }), t - 0.03];
    const { seen, end } = await pull(at, 8, 8 + to * 1.5, 1, jump, late);
    expect(seen.filter((x) => x.small || x.none || Math.abs(x.at) > 0.3)).toEqual([]);
    expect(many(seen.map((x, i) => ({ ...x, t: i / 60 * to })))).toBeGreaterThan(90 / (jump + late + 3));
    expect(Math.abs(end.at(-1)!.at)).toBeLessThan(0.013);
  });
  test.each(['at the very end of its file', 'in a video that cannot be read any more'])('and once the finger rests %s nothing is drawn again and again', async (where) => {
    const p = newProject({ main: [newMedia('v', 50, { id: 'a', in: 10 })] }), { live } = await pull(p, 49, 49.995, 1, 3), broken = where.startsWith('in'), see = (t: number) => { live.sync(p, t, false, 0, true); const f = live.provider(p.main[0] as MediaItem, t + 10, p)!; live.drawn(); return f.exact; };
    if (broken) { film.fail(); film.readyState = 4; }
    expect(see(broken ? 49.6 : 49.995)).toBe(true);
  });
  test('and also in the recording of a screen, whose pictures stand for seconds', async () => {
    const { seen } = await pull(film50(), 20, 23, 1, 3, 0, undefined, 4);
    expect(seen.filter((x) => x.small || x.none)).toEqual([]); expect(many(seen)).toBeGreaterThan(20);
  });
  test('and also where no word comes about the pictures of a video that stands, after it was played', async () => {
    const p = film50(), l = new LiveFrames(() => {}); await pull(p, 4, 4.1, 1, 3, 0, l);
    l.sync(p, 4.1, true); film.picture(4.13); Film.silent = true;
    const { seen, end } = await pull(p, 20, 23, 1, 3, 1, l);
    expect(seen.filter((x) => x.small || x.none)).toEqual([]); expect(many(seen)).toBeGreaterThan(15); expect(end.at(-1)).toMatchObject({ small: false, exact: true });
  });
  test('and a tap behind a cut shows neither what lies before the beginning of that clip, where its video was made ready, nor what was looked at there long ago', async () => {
    const one = newMedia('v', 4, { id: 'a', in: 10 }), two = newMedia('v', 4, { id: 'b', start: 4, in: 30 }), p = newProject({ main: [one, two] }), l = new LiveFrames(() => {});
    for (const [seen, tap] of [[6, 4.02], [4.3, 4.4]]) {
      await pull(p, seen, seen + 0.1, 1, 3, 0, l); await pull(p, 3.6, 3.7, 1, 3, 0, l);
      expect(films.some((f) => Math.abs(f.currentTime - 29.75) < 0.01)).toBe(true);
      l.sync(p, tap, false, 0, true); expect(l.provider(two, 30 + tap - 4, p)?.key).toMatch(/^st:/); l.drawn();
      for (const f of films) { f.readyState = 4; f.arrive(); }
    }
  });
  test.each([0, 1, 2, 4])('and after a tap at another place the picture from before it does not come back, also where the new one comes %s draws after the video', async (late) => {
    const { end } = await pull(film50(), 4, 30, 26 * 60, 6, late), wrong = (l: typeof end) => l.filter((x) => x.none || Math.abs(x.at) > 0.6 || (x.exact && (x.small || Math.abs(x.at) > 0.013)));
    expect(wrong(end)).toEqual([]); expect(end[6 + late]).toMatchObject({ small: false, exact: true });
  });
  test.each([4.02, 4.1, 4.4])('and one at %s, behind a cut, never shows what lies before the beginning of that clip, also in Safari, where a video has a picture while it jumps', async (tap) => {
    const p = newProject({ main: [newMedia('v', 4, { id: 'a', in: 10 }), newMedia('v', 4, { id: 'b', start: 4, in: 30 })] }), { end } = await pull(p, 3.7, tap, (tap - 3.7) * 60, 6, 2);
    expect(end.filter((x) => x.none || (!x.small && x.at + x.t - 4 < -0.04))).toEqual([]); expect(end[8]).toMatchObject({ small: false, exact: true });
  });
  test('and a picture that stays is given up when another video draws in its place', async () => {
    const over = newMedia('v', 4.02, { id: 'c', in: 10 }), next = newMedia('v', 4, { id: 'b', start: 4, in: 14.4 }), black = newMedia('color:#000000', 4, { id: 'a' }), live = new LiveFrames(() => {});
    const film = newProject({ main: [black], layers: [over] }), p = newProject({ main: [black, next], layers: [over] });
    const see = (q: Project, t: number) => { live.sync(q, t, false, 0, true); const l = shown(q, t).filter((x) => x.m.asset === 'v').map(({ m, at }) => [m.id, live.provider(m, m.in + at, q)!.key.split(':').slice(0, 2).join(':')].join(' ')); live.drawn(); return l; };
    for (let i = 0; i < 3; i++) { see(film, 3.9); await Promise.resolve(); await Promise.resolve(); nth(0).arrive(); }
    expect(see(film, 3.9)).toEqual(['c v:c']);
    expect(see(p, 4.03)).toEqual(['b v:c']); // the clip that has just been added takes the video of the one that is over, and its picture stays for the moment
    see(p, 4.01); await Promise.resolve(); await Promise.resolve(); see(p, 4.01); nth(1).arrive(); // but that one is not over yet, and gets another
    expect(see(p, 4.01).sort()).toEqual(['b st:v', 'c v:c']);
  });
  test('and where something was cut out of a clip the sharp picture from the other side of that place stays until the next one is there', async () => {
    const one = newMedia('v', 4, { id: 'a', in: 10 }), two = newMedia('v', 4, { id: 'b', start: 4, in: 14.4 }), p = newProject({ main: [one, two] }), { live } = await pull(p, 4.3, 4.1, 1, 3);
    live.sync(p, 3.97, false, 0, true); expect(live.provider(one, 13.97, p)).toMatchObject({ key: 'v:b', src: undefined });
  });
  test('and it goes on from a picture that nothing is heard of any more', async () => {
    const p = film50(), { live } = await pull(p, 20, 20.5, 1, 3), at = (t: number) => { live.sync(p, t, false, 0, true); const f = live.provider(p.main[0] as MediaItem, t, p)!; live.drawn(); return { place: +film.currentTime.toFixed(2), sharp: f.key === 'v:a', exact: f.exact }; };
    expect(at(21)).toEqual({ place: 21, sharp: true, exact: false }); // where the old one is still to be seen, as in Safari
    film.arrive(false); expect(at(21.1)).toEqual({ place: 21, sharp: true, exact: false }); // the new one may still come
    vi.advanceTimersByTime(60); expect(at(21.2).place).toBe(21.2);
  });
  test('and the first picture of a file that has only just been read, of which the word comes late, is not taken for the one of the place where the video goes', async () => {
    const p = newProject({ main: [newMedia('v', 20, { id: 'a', in: 10 })] }), live = new LiveFrames(() => {}), see = () => { live.sync(p, 4, false, 0, true); const { src, exact } = live.provider(p.main[0] as MediaItem, 14, p)!; live.drawn(); return [src instanceof Film, exact]; };
    live.sync(p, 4, false); film.readyState = 0; await Promise.resolve(); await Promise.resolve(); see(); film.currentTime = 0;
    film.loaded(); expect(film.currentTime).toBeCloseTo(14, 2); film.picture(film.currentTime, 0); film.arrive(false); // as in Safari, which says that a video is there before its picture is
    expect(see()).toEqual([false, false]); film.picture(film.currentTime); expect(see()).toEqual([true, true]); live.dispose();
  });
  test('and a tap on "play" waits until the videos are where the finger was last, and the picture stays until then', async () => {
    const p = film50(), { live } = await pull(p, 20, 21, 1, 3);
    live.sync(p, 21.3, false, 0, true); live.drawn(); live.sync(p, 21.5, false, 0, true); live.drawn(); // it is on its way to one place, and another is wanted already
    film.arrive(); expect(film.currentTime).toBeCloseTo(21.3, 2);
    live.sync(p, 21.5, false, 0, true); live.drawn(); expect(live.waiting(p, 21.5)).toBe(true); // its picture has not come yet
    live.sync(p, 21.5, false); expect(film.currentTime).toBeCloseTo(21.5, 2); expect(live.waiting(p, 21.5)).toBe(true); // also in Safari, which says that it has a picture: the old one
    film.readyState = 1; for (let i = 0; i < 25; i++) { live.sync(p, 21.5, false); expect(live.waiting(p, 21.5)).toBe(true); }
    expect(live.provider(p.main[0] as MediaItem, 21.5, p)).toMatchObject({ key: 'v:a', src: undefined });
    film.readyState = 4; film.arrive(); expect(live.waiting(p, 21.5)).toBe(false);
  });
});

test('where more videos lie side by side than there are elements for them, the last ones keep their small pictures, and nobody waits for better ones', async () => {
  const p = newProject({ layers: Array.from({ length: 9 }, (_, i) => newMedia('v', 5, { id: 'c' + i, lane: i })) }), live = new LiveFrames(() => {});
  for (let i = 0; i < 3; i++) { live.sync(p, 2, false); await Promise.resolve(); await Promise.resolve(); for (const f of films) f.arrive(); }
  const all = () => p.layers.map((m) => live.provider(m as MediaItem, 2.5, p)!), late = () => all().filter((f) => f.exact === false).length;
  expect([films.length, all().filter((f) => f.src instanceof Film).length, all().filter((f) => f.key.startsWith('st:')).length]).toEqual([6, 6, 3]);
  expect(late()).toBe(0); // or it would be drawn again and again
  expect(live.waiting(p, 2)).toBe(false); // or every tap on "play" would take a second longer
  const small = strip.frames[2]; strip.frames[2] = undefined; expect(late()).toBe(3); // the small one that belongs there is still being made
  strip.frames[2] = small; expect(late()).toBe(0);
  live.dispose();
});

test('while somebody pulls the timeline the picture under the finger comes first, and the clip behind the cut gets to its beginning when that one has got somewhere', async () => {
  const one = newMedia('v', 4, { id: 'a', in: 10 }), two = newMedia('v', 3, { id: 'b', start: 4, in: 40 }), p = newProject({ main: [one, two] }), live = new LiveFrames(() => {}), at = () => films.map((f) => +f.currentTime.toFixed(2));
  const rest = async (t: number) => { for (let i = 0; i < 3; i++) { live.sync(p, t, false); await Promise.resolve(); await Promise.resolve(); for (const f of films) f.arrive(); } };
  await rest(3.8); expect(at()).toEqual([13.8, 39.8]);
  for (const t of [3.82, 3.85, 3.9]) live.sync(p, t, false); // the finger moves on before the first picture is there
  expect(at()).toEqual([13.82, 39.8]);
  films[0].arrive(); films[0].picture(13.82); live.sync(p, 3.9, false, 0, true); expect(at()).toEqual([13.82, 40]); // the picture that is there is drawn
  live.drawn(); expect(at()).toEqual([13.9, 40]);
  for (const f of films) { f.arrive(); f.picture(f.currentTime); }
  live.sync(p, 3.9, false, 0, true); live.drawn(); expect(at()).toEqual([13.9, 39.9]); // the finger rests: from there it would run up to the cut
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
