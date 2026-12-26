/** What an iPhone is told about the sound while camera and voice recorder come and go. It takes the microphone away from everybody as soon as it hears "playback". The phone is played. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

/** Milliseconds until the phone gives a camera or microphone, and until a recorder says that it has ended. */
let wake = 0, slow = 0, type = '';
interface Track { kind: string; readyState: string; stop(): void }
let mics: Track[] = [];
const adv = (ms: number) => vi.advanceTimersByTimeAsync(ms);
/** What the phone was told, and whether a microphone is in use with it: both have to say the same. */
const now = () => [type, mics.some((m) => m.readyState === 'live')];
const RECORDS = ['play-and-record', true], QUIET = ['playback', false];
beforeEach(() => {
  mics = []; type = 'auto'; wake = 150; slow = 60; vi.resetModules();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance'] });
  vi.stubGlobal('window', globalThis); vi.stubGlobal('localStorage', { getItem: () => null, setItem() {} });
  vi.stubGlobal('AudioContext', class { createAnalyser() { return { getFloatTimeDomainData() {} }; } createMediaStreamSource() { return { connect() {} }; } close() { return Promise.resolve(); } });
  vi.stubGlobal('MediaRecorder', class {
    static isTypeSupported = (t: string) => t === 'audio/mp4';
    state = 'inactive'; mimeType = 'audio/mp4'; ondataavailable?: (e: { data: Blob }) => void; onstop?: () => void;
    start() { this.state = 'recording'; }
    stop() { this.state = 'inactive'; setTimeout(() => { this.ondataavailable?.({ data: new Blob(['voice']) }); this.onstop?.(); }, slow); }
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
it('a camera that is refused leaves the sound as it was wanted', async () => {
  const { open } = await camera();
  (navigator.mediaDevices as { getUserMedia: unknown }).getUserMedia = async () => { throw Object.assign(new Error('no'), { name: 'NotAllowedError' }); };
  await expect(open()).rejects.toThrow('no'); expect(now()).toEqual(QUIET);
});
