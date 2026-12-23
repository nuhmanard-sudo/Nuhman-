import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

test('no shader asks how large a texture is, because some phones say 0', () => {
  const all = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f));
  expect(all.length).toBeGreaterThan(50);
  expect(all.filter((f) => /\btextureSize\s*\(/.test(readFileSync(`src/${f}`, 'utf8')))).toEqual([]);
});
