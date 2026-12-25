import { describe, expect, it, vi } from 'vitest';
import { unzipSync, zipSync } from 'fflate';
import { crc32, openZip, packZip } from '@/lib/zip';
import { asTemplate, templateOf } from '@/ui/projects';
import { newAudio, newMedia, newProject, newText } from '@/engine/model';

const bytes = (n: number) => Uint8Array.from({ length: n }, (_, i) => (i * 31 + (i >> 5)) & 255);

describe('zip', () => {
  it('has the right check sum', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
    const d = bytes(100001);
    expect(crc32(d.subarray(4003), crc32(d.subarray(0, 4003)))).toBe(crc32(d));
  });
  it('makes files that other programs read, and reads them back', async () => {
    const files = [{ name: 'kathrika.json', data: new Blob(['{"a":1}']) }, { name: 'files/പാട്ട്', data: new Blob([bytes(70001)]) }, { name: 'empty', data: new Blob([]) }], seen: number[] = [], z = await packZip(files, (s) => seen.push(s));
    const other = unzipSync(new Uint8Array(await z.arrayBuffer()));
    expect(Object.keys(other)).toEqual(files.map((f) => f.name)); expect(other['files/പാട്ട്']).toEqual(bytes(70001));
    const own = await openZip(z);
    expect(await own.get('kathrika.json')!.text()).toBe('{"a":1}'); expect(new Uint8Array(await own.get('files/പാട്ട്')!.arrayBuffer())).toEqual(bytes(70001)); expect(own.get('empty')!.size).toBe(0);
    expect(seen.at(-1)).toBeCloseTo(1);
  });
  it('count only the files that are in them when one could not be read', async () => {
    const gone = { size: 5, slice: () => ({ arrayBuffer: () => Promise.reject(new Error('gone')) }) } as unknown as Blob, left: string[] = []; vi.spyOn(console, 'warn').mockImplementationOnce(() => {});
    const z = await packZip([{ name: 'a.txt', data: new Blob(['a']) }, { name: 'b.mp4', data: gone }, { name: 'c.txt', data: new Blob(['c']) }], undefined, (n) => left.push(n)), end = new DataView(await z.slice(-22).arrayBuffer());
    expect([left, [...(await openZip(z)).keys()], end.getUint16(8, true), end.getUint16(10, true)]).toEqual([['b.mp4'], ['a.txt', 'c.txt'], 2, 2]);
  });
  it('also reads one that was packed again by the phone', async () => {
    const z = new Blob([zipSync({ 'a.txt': new TextEncoder().encode('hello '.repeat(200)) }) as Uint8Array<ArrayBuffer>]);
    expect(await (await openZip(z)).get('a.txt')!.text()).toBe('hello '.repeat(200));
    await expect(openZip(new Blob(['this is a text']))).rejects.toThrow();
  });
});

describe('own templates', () => {
  it('turns own files into places to fill, the same file once', () => {
    const p = newProject({ trash: 5, main: [newMedia('x1', 3), newMedia('scene:rain', 2, { start: 3 }), newMedia('x2', 3, { start: 5 }), newMedia('x1', 1, { start: 8 })], layers: [newText('a', 0, 3), newMedia('x3', 2, { start: 1 }), newMedia('comp:2:100x100:-:u', 2, { start: 4 })], audio: [newAudio('x9', 'song', 0, 9)] }), q = asTemplate(p);
    expect(q.main.map((m) => m.slot)).toEqual([0, undefined, 2, 0]);
    expect(q.layers.map((l) => (l.kind === 'media' ? l.slot : null))).toEqual([null, 1, undefined]);
    expect(q.trash).toBeUndefined(); expect(q.id).not.toBe(p.id);
    expect(templateOf({ id: 'a', name: 'n', p: q }).slots).toBe(3);
  });
});
