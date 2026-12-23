/** A film is put together piece by piece. When it does not fit on the phone that has to come out at once, and not when somebody wants to see it. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BufferSource, Input, MP4, Mp4OutputFormat, Output, EncodedAudioPacketSource, EncodedPacket } from 'mediabunny';
import { blobTarget, sure } from '@/engine/export/blobTarget';
import { NoRoom } from '@/engine/stop';

afterEach(() => vi.restoreAllMocks());
/** Blobs from `size` bytes on cannot be read back, as on a full phone. */
function small(size: number) {
  const { slice } = Blob.prototype;
  vi.spyOn(Blob.prototype, 'slice').mockImplementation(function (this: Blob, ...a) {
    const b = slice.apply(this, a);
    if (this.size > size) b.arrayBuffer = () => Promise.reject(Object.assign(new Error('The requested file could not be read'), { name: 'NotReadableError' }));
    return b;
  });
}
async function film(to: ReturnType<typeof blobTarget>, seconds: number, on = () => {}) {
  const out = new Output({ format: new Mp4OutputFormat({ fastStart: false }), target: to.target }), sound = new EncodedAudioPacketSource('aac');
  out.addAudioTrack(sound);
  await out.start();
  for (let i = 0; i < seconds; i++, on()) await sound.add(new EncodedPacket(new Uint8Array(5000).fill(i), 'key', i, 1), { decoderConfig: { codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 2, description: new Uint8Array([0x11, 0x90]) } });
  await out.finalize();
  return to.blob('video/mp4');
}

describe('blobTarget', () => {
  it('puts all pieces and later changes together', async () => {
    const b = await film(blobTarget(20000), 60), input = new Input({ source: new BufferSource(await b.arrayBuffer()), formats: [MP4] });
    expect([b.type, b.size > 300000]).toEqual(['video/mp4', true]);
    expect(await input.computeDuration()).toBeCloseTo(60);
  });
  it('says at once when the film does not fit on the phone', async () => {
    small(100000);
    let seconds = 0;
    await expect(film(blobTarget(20000), 9000, () => { seconds++; })).rejects.toBeInstanceOf(NoRoom);
    expect(seconds).toBeLessThan(3000); // the pieces reach the target 4 MB at a time
  });
  it('looks at small ones too, and lets empty ones pass', async () => {
    expect((await sure(new Blob([]))).size).toBe(0);
    expect((await sure(new Blob(['x']))).size).toBe(1);
    small(0);
    await expect(sure(new Blob(['x']))).rejects.toBeInstanceOf(NoRoom);
  });
});
