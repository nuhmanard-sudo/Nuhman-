import { createHash, randomBytes } from 'node:crypto';
import { expect, test } from 'vitest';
import { Sha256, sha256Of } from '@/lib/sha256';

const text = (s: string) => new TextEncoder().encode(s);

test('the sums that everybody knows', () => {
  expect(new Sha256().hex()).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  expect(new Sha256().add(text('abc')).hex()).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  expect(new Sha256().add(text('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq')).hex()).toBe('248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1');
});

test('the same as the computer says, however the pieces are cut', () => {
  for (const n of [1, 55, 56, 63, 64, 65, 119, 120, 1000, 70001]) {
    const all = randomBytes(n), want = createHash('sha256').update(all).digest('hex');
    for (const cut of [1, 7, 64, 100, n]) { const s = new Sha256(); for (let at = 0; at < n; at += cut) s.add(all.subarray(at, at + cut)); expect(s.hex(), `${n} bytes in pieces of ${cut}`).toBe(want); }
  }
});

test('a file is read piece by piece', async () => {
  const all = randomBytes(300000);
  expect(await sha256Of(new Blob([all]), 4096)).toBe(createHash('sha256').update(all).digest('hex'));
});
