import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

test('no shader asks how large a texture is, because some phones say 0', () => {
  const all = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f));
  expect(all.length).toBeGreaterThan(50);
  expect(all.filter((f) => /\btextureSize\s*\(/.test(readFileSync(`src/${f}`, 'utf8')))).toEqual([]);
});

/** Every shader with its name. */
async function sources() {
  const { EFFECTS, TRANSITIONS, SCENES } = await import('@/data'), S = await import('@/engine/gl/shaders');
  // the files that hold shaders outside the lists of effects, transitions and scenes are read as they are
  const files = readdirSync('src/engine/gl').map((f) => readFileSync(`src/engine/gl/${f}`, 'utf8').match(/`[^`]*(?:void main|vec4 [a-z]+\()[^`]*`/g) ?? []).flat();
  const all = [...EFFECTS, ...TRANSITIONS, ...SCENES].map((x) => [x.id, x.glsl] as const).concat(Object.entries(S).filter(([, v]) => typeof v === 'string') as [string, string][], [undefined, 'hlg' as const, 'pq' as const].map((k) => [`hdrSource ${k}`, S.hdrSource(k)] as const), files.map((code, i) => [`shader ${i} in src/engine/gl`, code] as const));
  expect(all.length).toBeGreaterThan(400);
  return all;
}

test('no shader reckons with whole numbers in ways that some phones get wrong', async () => {
  const all = await sources();
  // tables of int, shifts, "&", "|", "^" and "%": the chip of a simulated Android phone gave other results than every computer. Whole numbers go through idiv and imod
  const bad = all.filter(([, code]) => /\bint\s*\[|>>|<<|[^&]&[^&]|[^|]\|[^|]|\^|%|\bu?int\s+[A-Za-z_]\w*\s*=\s*(?!0\s*;)[^;]*[/]/.test(code.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\$\{[^}]*\}/g, '0')));
  expect(bad.map(([id]) => id)).toEqual([]);
});

test('no shader squares with pow, which is free to make holes of negative numbers', async () => {
  /** What stands in the brackets of every pow: the number and the power it is raised to. */
  const pows = (code: string) => [...code.matchAll(/\bpow\s*\(/g)].map((m) => {
    const from = m.index + m[0].length; let i = from, comma = from;
    for (let deep = 1; deep && i < code.length; i++) { if (code[i] === '(') deep++; else if (code[i] === ')') deep--; else if (code[i] === ',' && deep === 1) comma = i; }
    return [code.slice(from, comma).trim(), code.slice(comma + 1, i - 1).trim()];
  });
  const all = (await sources()).flatMap(([id, code]) => pows(code).map(([x, y]) => [id, x, y]));
  expect(all.length).toBeGreaterThan(60);
  expect(all.filter(([, , y]) => +y === 2).map(([id, x]) => `${id}: write sqr(${x})`)).toEqual([]);
});
