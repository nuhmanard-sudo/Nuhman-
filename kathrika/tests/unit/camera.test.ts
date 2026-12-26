/** Which kind of film the phone's camera is asked for. Played are the camera and its recorder. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** Of which kinds something comes. */
let comes: (type: string) => boolean;
class Recorder {
  static isTypeSupported = () => true;
  state = 'inactive'; ondataavailable: ((e: unknown) => void) | null = null; onerror: (() => void) | null = null;
  constructor(_: unknown, private readonly o: { mimeType: string }) {}
  start() { this.state = 'recording'; setTimeout(() => { if (comes(this.o.mimeType)) this.ondataavailable?.({ data: { size: 900 } }); }, 500); }
  stop() { this.state = 'inactive'; }
}
const page = { hidden: false, addEventListener() {}, removeEventListener() {} }, track = { getCapabilities: () => ({}), getSettings: () => ({ width: 1920, height: 1080, facingMode: 'environment' }), stop() {} };
beforeEach(() => {
  vi.resetModules(); vi.useFakeTimers(); page.hidden = false; vi.spyOn(console, 'warn').mockImplementation(() => {});
  for (const [k, v] of Object.entries({ document: page, MediaRecorder: Recorder, localStorage: { getItem: () => null, setItem() {} }, navigator: { vendor: 'Google Inc.', userAgent: 'Chrome/140', mediaDevices: { getUserMedia: async () => ({ active: true, getVideoTracks: () => [track], getTracks: () => [track] }) } } })) vi.stubGlobal(k, v);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const open = async () => { const { openCamera } = await import('@/engine/media/camera'), c = await openCamera(false, 1080), first = [...c.kinds]; await vi.advanceTimersByTimeAsync(60e3); return { first, kinds: c.kinds }; };

describe('the kind of film', () => {
  it('is another one when nothing comes of the first', async () => {
    comes = (t) => /webm/.test(t); const { first, kinds } = await open(); expect(first[0]).toMatch(/mp4/); expect(kinds[0]).toMatch(/webm/); expect(first).toContain(kinds[0]);
  });
  it('stays when nothing came because another app lay over this one', async () => {
    comes = () => false; page.hidden = true; const { first, kinds } = await open(); expect(kinds).toEqual(first);
  });
});
