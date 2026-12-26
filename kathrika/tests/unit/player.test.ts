/** The preview's transport: who may go on after waiting for clips and for the sound card, and what is drawn while nothing plays. */
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { pcmVersion } from '../../src/engine/audio/pcm';
import { newMedia, newProject } from '../../src/engine/model';
import { chip } from './chip';

/** Seconds until the clips at a place can be seen, and until the sound card has woken up. `jump`: how long a video needs to get from place to place, `to`: where it goes or stands, `there`: when it is there. */
const slow = vi.hoisted(() => ({ clip: {} as Record<number, number>, card: 0, told: [] as { on: boolean; still: number; t: number; at: number | null }[], jump: 0, to: 0, there: 0 }));
vi.mock('../../src/engine/media/live', () => ({ LiveFrames: class {
  size = [760, 1350]; later = () => null;
  provider = (m: { asset: string }) => ({ key: m.asset, w: 1920, h: 1080, src: { id: m.asset }, ver: 1, still: true });
  sync(_: unknown, t: number, on: boolean, still = 0) {
    const now = performance.now(), way = now < slow.there;
    slow.told.push({ on, still, t, at: way ? null : slow.to }); if (slow.jump && !on && !way && slow.to !== t) { slow.to = t; slow.there = now + slow.jump; }
  }
  drawn() {} prime() {} pauseAll() {} renew() {} dispose() {}
  waiting(_: unknown, from: number) { return performance.now() < slow.there || performance.now() / 1000 < (slow.clip[from] ?? 0); }
} }));

class Card {
  static nodes: { on: boolean; buffer?: { length: number } }[] = []; static all: Card[] = []; static late = 0.02;
  /** So many seconds the speaker needs to wake up when nothing was played for half a minute. The clock goes on for a moment and stands then until it is awake, as in Chrome on Android. */
  static sleeps = 0; private loud = 0; private halts: [number, number][] = [];
  halt(sec: number, after = 0) { const a = performance.now() / 1000 + after; this.halts.push([a, a + sec]); }
  /** Where the clock of this one stands still, although it says that it runs. `stand`: that of every new one does. `wakes`: so many seconds pass before it begins, as with earphones that sleep. `steps`: it moves on only every so many seconds. */
  still?: number; static stand = false; static wakes = 0; static steps = 0;
  state = 'suspended'; outputLatency = Card.late; destination = {}; private from = 0;
  constructor() { Card.all.push(this); if (Card.stand) this.still = 0; }
  get currentTime() { const now = performance.now() / 1000, t = this.state === 'running' ? Math.max(0, now - this.from - this.halts.reduce((s, [a, b]) => s + Math.max(0, Math.min(now, b) - a), 0)) : 0; return this.still ?? (Card.steps ? Math.floor(t / Card.steps) * Card.steps : t); }
  resume() { return new Promise<void>((r) => setTimeout(() => { if (this.state !== 'running') { this.from = performance.now() / 1000 + Card.wakes; this.state = 'running'; } r(); }, slow.card * 1000)); }
  createGain() { return { gain: { value: 1 }, connect() {}, disconnect() {} }; }
  createMediaStreamDestination() { return { stream: { getAudioTracks: () => [{}] } }; }
  createBuffer(_: number, length: number) { const d = new Float32Array(length); return { length, copyToChannel(x: Float32Array) { x.forEach((v, i) => { d[i] ||= v; }); }, getChannelData: () => d }; }
  createBufferSource() {
    const played = () => { const now = performance.now() / 1000; if (Card.sleeps && now - this.loud > 30) this.halt(Card.sleeps, 0.04); this.loud = now; };
    const n = { on: false, buffer: undefined as ReturnType<Card['createBuffer']> | undefined, connect() {}, disconnect() {}, start() { n.on = true; if (n.buffer?.getChannelData().some(Boolean)) played(); }, stop() { n.on = false; } }; Card.nodes.push(n); return n;
  }
  close() { this.state = 'closed'; return Promise.resolve(); }
}

/** Whom the screen tells that a finger touches it, and whether another app is on it. */
const touched = new Set<() => void>(), page = { hidden: false };

beforeEach(() => {
  vi.useFakeTimers({ now: 0, toFake: ['setTimeout', 'clearTimeout', 'performance', 'Date'] });
  vi.stubGlobal('window', globalThis);
  page.hidden = false;
  vi.stubGlobal('document', { get hidden() { return page.hidden; }, addEventListener(k: string, f: () => void) { if (k === 'pointerdown') touched.add(f); }, removeEventListener(_: string, f: () => void) { touched.delete(f); } });
  vi.stubGlobal('requestAnimationFrame', (f: () => void) => setTimeout(f, 16));
  vi.stubGlobal('cancelAnimationFrame', (n: number) => clearTimeout(n));
  vi.stubGlobal('AudioContext', Card);
  Card.nodes = []; Card.all = []; Card.stand = false; Card.wakes = 0; Card.sleeps = 0; Card.steps = 0; Card.late = 0.02; slow.clip = {}; slow.card = 0; slow.told = []; slow.jump = slow.to = slow.there = 0;
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

const open = async () => {
  const { Player } = await import('../../src/engine/player'), c = chip(), pl = new Player(c.canvas);
  pl.setProject(newProject({ main: [newMedia('pic', 20)] }));
  await vi.advanceTimersByTimeAsync(1000);
  return { pl, c };
};
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);
/** What is on now. The one sample that wakes the speaker is not heard. */
const heard = () => Card.nodes.filter((n) => n.on && n.buffer!.length > 1).length;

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

test('"play" tapped while a video is still on its way to where the finger was before waits until it has got to the right place', async () => {
  const { pl } = await open();
  slow.jump = 300; pl.seek(5); await pass(100); pl.seek(5.4); await pass(50);
  expect(slow.to).toBe(5); // on its way
  void pl.play(); await pass(1500);
  const first = slow.told.find((x) => x.on)!;
  expect([first.t, first.at]).toEqual([5.4, 5.4]);
  pl.dispose();
});

test('a very low stage, as beside the keyboard of a phone that lies on its side, shows the film in its own shape', async () => {
  const { pl } = await open(), seen: number[] = [];
  for (const [w, h] of [[600, 35], [20, 300], [0, 0], [300, 500]]) { pl.setBox(w, h); await pass(100); const c = pl.comp.canvas; expect(Math.min(c.width, c.height)).toBeGreaterThanOrEqual(64); seen.push(Math.round((c.width / c.height) * 100)); }
  expect(seen).toEqual([56, 56, 56, 56]);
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
  await pass(700); // the picture has gone on without it
  expect(pl.time.peek()).toBeGreaterThan(0.05);
  expect(heard()).toBe(0);
  pl.pause(); void pl.play(8);
  await pass(1500);
  expect(heard()).toBeGreaterThan(0);
  expect(pl.time.peek()).toBeGreaterThan(8.5);
  expect(pl.time.peek()).toBeLessThan(9.6);
  pl.dispose();
});

test('and it does so as well when somebody touches the screen in the very moment in which it wakes up', async () => {
  for (let at = 560; at <= 760; at += 20) {
    Card.wakes = 0.6; const { pl } = await open(); await pass(26000); // the app has been open for a while, and nothing was heard yet
    void pl.play(0); await pass(at); touched.forEach((f) => f()); await pass(3000);
    expect([at, heard() > 0]).toEqual([at, true]); pl.dispose();
  }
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

test('a sound card whose clock stands still does not hold the line, and another one takes over', async () => {
  const { pl } = await open(), [first] = [(void pl.play(0), await pass(1500), Card.all[0])], at = pl.time.peek();
  expect(at).toBeGreaterThan(1);
  first.still = first.currentTime;
  await pass(4000);
  expect(pl.time.peek()).toBeGreaterThan(at + 1.5);
  expect([Card.all.length, first.state, heard() > 0]).toEqual([2, 'closed', true]);
  const now = pl.time.peek(); await pass(2000);
  expect(pl.time.peek()).toBeCloseTo(now + 2, 1);
  pl.dispose();
});

test('a sound of the library is heard again with the second tap when the sound card has died meanwhile. One that is well stays', async () => {
  const { pl } = await open(), l = new Float32Array(48000), tap = async () => { const q = pl.audition(l, l); await pass(1500); const n = await q, on = heard() > 0 && !Card.all.at(-1)!.still; n?.stop(); return on; };
  void pl.play(0); await pass(1000); pl.pause();
  expect([await tap(), await tap(), await tap(), Card.all.length]).toEqual([true, true, true, 1]);
  Card.all[0].still = Card.all[0].currentTime;
  expect([await tap(), await tap(), await tap(), Card.all.length]).toEqual([false, true, true, 2]);
  pl.dispose();
});

test('quick taps on sounds, or on "play", do not cost earphones that are waking up their sound card', async () => {
  const { pl } = await open(), l = new Float32Array(48000); Card.wakes = 1.2;
  for (let i = 0; i < 4; i++) { const q = pl.audition(l, l); await pass(400); await q; }
  expect([Card.all.length, Card.all[0].currentTime > 0.3]).toEqual([1, true]);
  pl.dispose();
  Card.all = []; const { pl: b } = await open();
  for (let i = 0; i < 4; i++) { void b.play(0); await pass(200); b.pause(); await pass(200); }
  expect(Card.all.length).toBe(1);
  b.dispose();
});

test('while the phone rings the line waits with the sound, and both go on together with the same sound card', async () => {
  const { pl } = await open(); void pl.play(0); await pass(1500);
  const [card] = Card.all as unknown as { still?: number; state: string; currentTime: number; from: number }[], at = pl.time.peek();
  card.still = card.currentTime; card.state = 'interrupted'; // as Safari calls it
  const line: number[] = [];
  for (let i = 0; i < 100; i++) { await pass(80); line.push(pl.time.peek()); }
  expect([pl.time.peek() - at < 0.1, Card.all.length]).toEqual([true, 1]);
  expect(Math.max(...line) - Math.min(...line)).toBeLessThan(0.001); // and does not tremble
  card.from += 8; card.still = undefined; card.state = 'running';
  await pass(2000);
  expect(pl.time.peek()).toBeCloseTo(at + 2, 1);
  expect([Card.all.length, heard() > 0]).toEqual([1, true]);
  pl.dispose();
});

test('a sound card is heard also when the iPhone is set to silent, but one that is made while a voice is recorded leaves the microphone what it needs', async () => {
  const session = { type: 'auto' }; vi.stubGlobal('navigator', { ...navigator, audioSession: session });
  const [a, b] = [await open(), await open()], { microphone } = await import('../../src/engine/audio/session');
  void a.pl.play(0); await pass(100);
  expect(session.type).toBe('playback');
  const free = microphone(); b.pl.silent = true; void b.pl.play(0); await pass(300);
  expect([session.type, b.pl.time.peek() > 0]).toEqual(['play-and-record', true]);
  free(); expect(session.type).toBe('playback');
  a.pl.dispose(); b.pl.dispose();
});

test('the picture waits for a sound that comes late out of the earphones, but not when nobody hears it: while somebody speaks to the film, and while it is recorded', async () => {
  Card.late = 0.25;
  const after = async (how: (pl: Awaited<ReturnType<typeof open>>['pl']) => void) => { const { pl } = await open(); how(pl); void pl.play(0); await pass(500); pl.pause(); void pl.play(0); await pass(2000); const t = pl.time.peek(); pl.dispose(); return 2 - t; };
  const [heard, spoken, recorded] = [await after(() => {}), await after((pl) => { pl.silent = true; }), await after((pl) => { pl.tap(); })];
  expect(heard).toBeCloseTo(0.3, 1); expect(spoken).toBeLessThan(0.1); expect(recorded).toBeLessThan(0.1);
});

test('a film to which somebody speaks goes by the clock of the page, whatever becomes of the sound of the phone, and says when it was where', async () => {
  const goes = async (how: (card: { state: string; still?: number } | undefined) => void) => {
    Card.all = []; const { pl } = await open(); void pl.play(0); await pass(1000); how(Card.all[0]); await pass(500);
    pl.pause(); pl.silent = true; const t0 = performance.now(); await pl.play(3); const began = pl.passes(3), l: number[] = [];
    for (let i = 0; i < 40; i++) { await pass(50); l.push(pl.time.peek() - 3 - (performance.now() - began) / 1000); } // against what it said, at every look
    const cards = Card.all.length; pl.dispose();
    return [began - t0 < 60, Math.max(...l.map(Math.abs)) < 0.02, cards];
  };
  expect(await goes(() => {})).toEqual([true, true, 1]);
  expect(await goes((c) => { c!.state = 'interrupted'; })).toEqual([true, true, 1]); // an iPhone that has just turned to its microphone
  expect(await goes((c) => { c!.still = 1; })).toEqual([true, true, 1]);
  slow.card = 1.2; expect(await goes(() => {})).toEqual([true, true, 1]);
});

test('what gets ready while another app is on the screen does not begin to play there, and the next tap on "play" plays all of it', async () => {
  const { pl } = await open();
  page.hidden = true; pl.until = 6; await pl.play(2);
  await pass(5000);
  expect([pl.playing.peek(), pl.time.peek(), Card.nodes.length]).toEqual([false, 0, 0]);
  page.hidden = false; void pl.play(5); await pass(3000);
  expect([pl.playing.peek(), pl.time.peek() > 7]).toEqual([true, true]);
  pl.dispose();
});

test('the preview is never dark: its size, which empties it, is changed together with its picture. Also where a slow phone draws it smaller while it plays', async () => {
  const { pl, c } = await open(), el = c.canvas as unknown as { width: number }; let w = el.width, sizes = 0, empty = false, dark = 0;
  Object.defineProperty(el, 'width', { get: () => w, set: (v: number) => { w = v; sizes++; empty = true; } });
  const look = async (ms: number) => { for (let i = 0; i < ms / 4; i++) { if (c.drawn().some((d) => d.to === null)) empty = false; if (empty) dark++; await pass(4); } };
  await look(100); pl.speed = 0.64; slow.card = 0.2;
  for (const act of [() => void pl.play(0), () => pl.pause(), () => void pl.play(), () => pl.setBox(300, 500), () => pl.seek(18), () => { pl.quality = 'low'; }, () => { pl.quality = 'auto'; void pl.play(); }]) { act(); await look(700); }
  await look(3000); // to its end
  expect([sizes > 6, pl.playing.peek(), dark]).toEqual([true, false, 0]);
  pl.dispose();
});

test('a player that is done with draws nothing more, also when it was playing', async () => {
  const { pl, c } = await open(); void pl.play(0); await pass(1000);
  pl.dispose(); slow.told = []; c.drawn(); await pass(5000);
  expect([slow.told.length, c.drawn().length]).toEqual([0, 0]);
});

test('the videos are told how long the line still waits for its sound, and it goes when that time is over', async () => {
  for (const late of [0.02, 0.1, 0.25]) {
    Card.late = late; const { pl } = await open(); slow.told = [];
    void pl.play(4); await pass(1000);
    const l = slow.told.filter((x) => x.on), n = l.findIndex((x) => x.still < 0.001);
    expect(l[0].still).toBeCloseTo(late + 0.05, 2);
    expect(l.slice(0, n).every((x, i) => x.t === 4 && x.still < (l[i - 1]?.still ?? 1))).toBe(true); // it stands, and the time gets less
    expect([l[n].t < 4.03, l[n + 2].t > 4.01, l.slice(n).every((x) => x.still === 0)]).toEqual([true, true, true]);
    pl.dispose();
  }
});

test('while the clock of the sound stands for a moment, line and videos stand where they are, and go on with it. Nothing goes back', async () => {
  const { pl } = await open(); void pl.play(0); await pass(1500);
  const line = [pl.time.peek()]; Card.all[0].halt(0.7); slow.told = [];
  for (let i = 0; i < 100; i++) { await pass(16); line.push(pl.time.peek()); }
  const stood = line.filter((t, i) => i && t === line[i - 1]).length * 16, told = slow.told.map((x) => x.still);
  expect(line.every((t, i) => !i || t >= line[i - 1])).toBe(true);
  expect([stood > 620, stood < 760]).toEqual([true, true]);
  expect(pl.time.peek()).toBeCloseTo(line[0] + 1.6 - 0.7, 1);
  expect(told.slice(told.indexOf(1), told.lastIndexOf(1)).every((x) => x === 1)).toBe(true); // and no video is told to go meanwhile
  expect(told.at(-1)).toBe(0);
  pl.dispose();
});

test.each([0.01, 0.05, 0.1, 0.16, 0.22])('a clock that moves in steps of %s s, as with some earphones, is not taken for one that stands', async (steps) => {
  Card.steps = steps; const { pl } = await open(); void pl.play(0); while (!pl.time.peek()) await pass(8);
  slow.told = []; const line: number[] = []; for (let i = 0; i < 200; i++) { await pass(16); line.push(pl.time.peek()); }
  expect(slow.told.every((x) => !x.still)).toBe(true); // the videos run without a halt, and so does the line
  const far = line.slice(1).map((t, i) => t - line[i]);
  expect([Math.min(...far) > 0.008, Math.max(...far) < 0.024]).toEqual([true, true]);
  Card.all[0].halt(0.8); await pass(700); const at = pl.time.peek(); await pass(90); // and one that does stand is known all the same
  expect(pl.time.peek()).toBe(at);
  pl.dispose();
});

test('a finger on the screen wakes the speaker, which sleeps after half a minute of silence, and the film goes on once it has begun', async () => {
  const { pl } = await open(); void pl.play(0); await pass(1000); pl.pause(); Card.sleeps = 0.3;
  /** ms from the tap until the line goes, and for how long it stands after that. */
  const begin = async (tap = 90) => {
    for (const f of touched) f();
    await pass(tap);
    const l: number[] = []; void pl.play(0); for (let i = 0; i < 90; i++) { await pass(10); l.push(pl.time.peek()); }
    pl.pause(); const n = l.findIndex((t) => t > 0); return { after: n * 10, stood: Math.max(...l.slice(n).map((t, i, a) => a.findIndex((x, k) => k > i && x > t) - i)) * 10 };
  };
  await pass(40000); const slept = await begin();
  expect([slept.after > 200, slept.after < 450, slept.stood < 40]).toEqual([true, true, true]);
  await pass(40000); const quick = await begin(20); // the clock still goes on when the finger has left the screen
  expect([quick.after < 550, quick.stood < 40]).toEqual([true, true]);
  await pass(20000); const awake = await begin();
  expect([awake.after < 110, awake.stood < 40]).toEqual([true, true]);
  // whoever goes on editing keeps it awake
  for (let i = 0; i < 6; i++) { await pass(20000); for (const f of touched) f(); }
  await pass(20000); const edited = await begin();
  expect([edited.after < 110, edited.stood < 40]).toEqual([true, true]);
  pl.dispose(); expect(touched.size).toBe(0);
});

test('a film that has no sound for a while keeps the speaker awake, or it would stop where the sound begins again', async () => {
  const { pl } = await open(), last = () => performance.now() / 1000 - (Card.all[0] as unknown as { loud: number }).loud;
  void pl.play(0); await pass(15000);
  expect(last()).toBeLessThan(1);
  pl.pause(); pl.silent = true; void pl.play(0); await pass(15000); // somebody speaks to it: nothing is to be heard
  expect(last()).toBeGreaterThan(9);
  pl.dispose();
});

test('a sound that joins the picture later does not make it stand still', async () => {
  Card.late = 0.25; const { pl } = await open();
  slow.card = 0.9; void pl.play(0); await pass(600);
  const line = [pl.time.peek()]; for (let i = 0; i < 40; i++) { await pass(50); line.push(pl.time.peek()); }
  const steps = line.slice(1).map((t, i) => t - line[i]);
  expect(heard()).toBeGreaterThan(0);
  expect([Math.min(...steps) > 0.025, Math.max(...steps) < 0.075]).toEqual([true, true]);
  pl.dispose();
});

test('when no sound card runs, the picture plays without sound, and the next tap on "play" asks for another one', async () => {
  const { pl } = await open();
  Card.stand = true;
  void pl.play(0); await pass(10000);
  expect(pl.time.peek()).toBeGreaterThan(5);
  expect([Card.all.length, heard()]).toEqual([2, 0]);
  Card.stand = false;
  pl.pause(); void pl.play(0); await pass(1500);
  expect([pl.time.peek() > 1, heard() > 0]).toEqual([true, true]);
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
