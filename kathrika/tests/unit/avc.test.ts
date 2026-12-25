import { describe, expect, test } from 'vitest';
import { righted } from '@/engine/media/avc';

const bytes = (s: string) => new Uint8Array(s.match(/../g)!.map((x) => parseInt(x, 16))), hex = (d: unknown) => [...(d as Uint8Array)].map((x) => x.toString(16).padStart(2, '0')).join('');
const HEAD = 'ffe100196742c029d901e06d6016a0202028', film = (flags: string) => ({ codec: `avc1.42${flags}29`, codedWidth: 480, description: bytes(`0142${flags}29${HEAD}`) });

describe('the name of an H.264 film', () => {
  test('with the flags the wrong way round it gets those of its own head', () => {
    const was = film('03'), now = righted(was);
    expect(now).toMatchObject({ codec: 'avc1.42c029', codedWidth: 480 });
    expect(hex(now.description)).toBe(`0142c029${HEAD}`);
    expect(hex(was.description)).toBe(`01420329${HEAD}`); // the encoder's own bytes are left alone
    // bytes that lie somewhere in a larger piece
    const large = bytes(`ffff01420329${HEAD}ff`);
    expect(righted({ ...was, description: large.subarray(2, large.length - 1) }).codec).toBe('avc1.42c029');
    expect(righted({ ...was, description: large.buffer.slice(2, -1) }).codec).toBe('avc1.42c029');
  });
  test('all others stay as they are', () => {
    for (const c of [film('c0'), film('00'), film('e0'), { codec: 'avc1.420329' }, { codec: 'avc1.420329', description: bytes('01420329ffe0') }, { codec: 'avc1.4d0329', description: bytes(`014d0329${HEAD}`) }, { codec: 'hev1.1.6.L93.B0', description: bytes(`01420329${HEAD}`) }, { codec: 'vp09.00.10.08' }]) expect(righted(c)).toBe(c);
  });
});
