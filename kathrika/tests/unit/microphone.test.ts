/** What an iPhone is told about the sound while camera and voice recorder come and go. It takes the microphone away from everybody as soon as it hears "playback". The phone is played. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

/** Milliseconds until the phone gives a camera or microphone, until a recorder says that it has begun, and until it says that it has ended. */
let wake = 0, word = 0, slow = 0, type = '';
/** Milliseconds until a recorder has something to write. */
let warm = 0;
/** The kinds of sound the phone says yes to, and the one of which it then writes nothing. */
let kinds: string[] = [], dumb = '';
interface Track { kind: string; readyState: string; stop(): void }
let mics: Track[] = [];
const adv = (ms: number) => vi.advanceTimersByTimeAsync(ms);
/** What the phone was told, and whether a microphone is in use with it: both have to say the same. */
const now = () => [type, mics.some((m) => m.readyState === 'live')];
const RECORDS = ['play-and-record', true], QUIET = ['playback', false];
beforeEach(() => {
  mics = []; type = 'auto'; wake = 150; word = 52; slow = 60; warm = 0; kinds = ['audio/mp4']; dumb = ''; vi.resetModules();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance'] });
  vi.stubGlobal('window', globalThis); vi.stubGlobal('localStorage', { getItem: () => null, setItem() {} });
  vi.stubGlobal('AudioContext', class { createAnalyser() { return { getFloatTimeDomainData() {} }; } createMediaStreamSource() { return { connect() {} }; } close() { return Promise.resolve(); } });
  vi.stubGlobal('MediaRecorder', class {
    static isTypeSupported = (t: string) => kinds.includes(t);
    state = 'inactive'; mimeType; every = 0; from = 0; ondataavailable?: (e: { data: Blob }) => void; onstart?: () => void; onstop?: () => void;
    constructor(_: unknown, o: { mimeType: string }) { this.mimeType = o.mimeType; }
    give() { if (this.mimeType !== dumb && performance.now() - this.from >= warm) this.ondataavailable?.({ data: new Blob(['voice']) }); }
    start(ms: number) { this.state = 'recording'; this.from = performance.now(); this.every = window.setInterval(() => this.give(), ms); setTimeout(() => this.onstart?.(), word); }
    stop() { this.state = 'inactive'; clearInterval(this.every); setTimeout(() => { this.give(); this.onstop?.(); }, this.mimeType === dumb ? 1 : slow); }
  });
  const track = (kind: string): Track => { const t: Track & { getSettings(): object } = { kind, readyState: 'live', stop() { t.readyState = 'ended'; }, getSettings: () => ({ width: 1920, height: 1080 }) }; if (kind === 'audio') mics.push(t); return t; };
  vi.stubGlobal('navigator', { vendor: 'Apple Computer, Inc.', audioSession: { get type() { return type; }, set type(v: string) { type = v; if (v !== 'play-and-record') mics.forEach((m) => m.stop()); } }, mediaDevices: { getUserMedia: async (o: { video?: object; audio?: object }) => {
    await new Promise((r) => { setTimeout(r, wake); });
    const all = [...(o.video ? [track('video')] : []), ...(o.audio ? [track('audio')] : [])];
    return { active: true, getTracks: () => all, getVideoTracks: () => all.filter((t) => t.kind === 'video') };
  } } });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
const voice = async () => { const { startRecording } = await import('@/engine/media/tools'), p = startRecording(() => {}); await adv(200); return p; };
const camera = async () => { const { openCamera, closeCamera } = await import('@/engine/media/camera'); return { open: () => openCamera(false, 1080), closeCamera }; };

it('a second voice right after the first keeps its microphone', async () => {
  const a = await voice(); expect(now()).toEqual(RECORDS);
  const got = a.stop(); await adv(100); expect((await got).size).toBe(5); expect(now()).toEqual(QUIET);
  const b = await voice(); await adv(9000); expect(now()).toEqual(RECORDS);
  void b.stop(); await adv(100); expect(now()).toEqual(QUIET);
});
it('nor does a recorder that ends late, or never says so, take it from the next one', async () => {
  const a = await voice(); slow = 1e9; void a.stop(); await adv(1000);
  slow = 60; const b = await voice(); await adv(9000); expect(now()).toEqual(RECORDS);
  b.cancel(); await adv(100); expect(now()).toEqual(QUIET);
});
it('a voice is whole, also where the phone writes nothing with the recorder that was asked first', async () => {
  kinds = ['audio/mp4', 'audio/webm']; dumb = 'audio/mp4';
  const a = await voice(); await adv(1100); const got = a.stop(); await adv(100); const b = await got;
  expect([b.type, b.size]).toEqual(['audio/webm', 15]); // two pieces on the way and one at the end, which comes after the other recorder has said that it is over
});
/** How long after it was asked to begin a recording of 4 s begins, by what the app thinks: the phone says "begun" after so many ms, and the file is as long as `dur` says. */
const said = async (after: number, dur: (all: number) => number) => { word = after; const a = await voice(); await adv(4000); const all = performance.now() - a.began, got = a.stop(); await adv(100); await got; return a.first(dur(all) / 1000) - a.began; };
it('and it begins when it was asked to, not when the phone gets round to saying so', async () => {
  Object.assign(navigator, { vendor: 'Google Inc.' });
  expect(await said(52, (all) => all - 40)).toBe(0); // the last packet is always missing
  expect(await said(260, (all) => all - 40)).toBe(0); // a phone that is busy with the film that starts
  const late = await said(370, (all) => all - 320); expect(late).toBeGreaterThanOrEqual(220); expect(late).toBeLessThanOrEqual(300); // the microphone woke up 300 ms later
  expect(await said(52, (all) => all - 900)).toBe(52); // something is missing at its end: it has not begun after the word of it
});
it('an iPhone says so before any sound has come: there it begins where the length of the file says', async () => {
  for (const after of [1, 40, 150]) {
    expect(await said(after, (all) => all - 40)).toBe(0);
    for (const off of [100, 300, 500]) { const at = await said(after, (all) => all - off - 40); expect(at).toBeGreaterThanOrEqual(off - 80); expect(at).toBeLessThanOrEqual(off); }
    expect(await said(after, (all) => all - 900)).toBe(500); // something is missing in it: not after its first piece has come
  }
});
it('the camera that is opened last keeps its microphone when an earlier one comes after all, as when somebody taps "switch" at once', async () => {
  const { open, closeCamera } = await camera(); wake = 600;
  const first = open(); await adv(300); const second = open(); await adv(300); closeCamera(await first); await adv(5000);
  expect(now()).toEqual(RECORDS);
  closeCamera(await second); expect(now()).toEqual(QUIET);
});
it('nor does a camera that comes when its screen is closed take it from a voice', async () => {
  const { open, closeCamera } = await camera(); wake = 3000;
  const late = open(); await adv(100); closeCamera(null); wake = 100;
  await voice(); await adv(3000); closeCamera(await late); expect(now()).toEqual(RECORDS);
});
it('two quick taps on the red button do not take the good recorder of a phone away, and one that writes nothing for longer goes', async () => {
  Object.assign(navigator, { vendor: 'Google Inc.' }); kinds = ['video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus'];
  const { open } = await camera(), { film } = await import('@/engine/media/camera'), p = open(); await adv(700); const c = await p;
  const after = async (ms: number) => { const f = film(c); await adv(ms); const got = f.stop().then(() => 'a film', (e: Error) => e.message); await adv(100); return [await got, c.kinds[0]]; };
  warm = 400; expect(await after(200)).toEqual(['nothing was filmed as video/mp4', 'video/mp4']);
  warm = 1e9; expect(await after(2000)).toEqual(['nothing was filmed as video/mp4', 'video/webm;codecs=vp9,opus']);
});
it('a camera that is refused leaves the sound as it was wanted', async () => {
  const { open } = await camera();
  (navigator.mediaDevices as { getUserMedia: unknown }).getUserMedia = async () => { throw Object.assign(new Error('no'), { name: 'NotAllowedError' }); };
  await expect(open()).rejects.toThrow('no'); expect(now()).toEqual(QUIET);
});
