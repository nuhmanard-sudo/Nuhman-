import { zipSync } from 'fflate';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fonts } from '@/engine/text/fonts';
import { db } from '@/lib/db';
import { importFont } from '@/ml/sfnt';
import { addFontFiles, loadMyFonts, myFonts, retype, type MyFont } from '@/ui/fontstore';

/** The least that counts as a font: the characters from ! to ÿ, each of another width. The name of its file says what it is. */
const ttf = (() => {
  const n = 0xff - 0x21 + 2, u16 = (l: number[]) => l.flatMap((x) => [x >> 8, x & 255]), out: number[] = u16([1, 0, 5, 0, 0, 0]);
  const tables = { cmap: u16([0, 1, 3, 1, 0, 12, 12, 0, 0, 28, 0, 0, 0, 1, 0, 0x21, 0, 0xff, 0, 1]), head: Array(54).fill(0), hhea: [...Array(34).fill(0), ...u16([n])], hmtx: Array.from({ length: n }, (_, i) => u16([300 + ((i * 7919) % 500), 0])).flat(), maxp: u16([0, 1, n]) };
  let at = 12 + 5 * 16;
  for (const [t, d] of Object.entries(tables)) { out.push(...[...t].map((c) => c.charCodeAt(0)), 0, 0, 0, 0, ...u16([0, at, 0, d.length])); at += d.length; }
  return Uint8Array.from([...out, ...Object.values(tables).flat()]);
})();
const file = (name: string, data: Uint8Array<ArrayBuffer> = ttf) => new File([data], name), add = (...f: File[]) => addFontFiles(f, () => {});
/** Whether the browser can do something with the font. */
let good = true;

beforeAll(() => {
  vi.stubGlobal('document', { baseURI: 'http://x/', fonts: new Set() });
  vi.stubGlobal('FontFace', class { constructor(public family: string) {} load() { return good ? Promise.resolve(this) : Promise.reject(new Error('damaged')); } });
  return () => vi.unstubAllGlobals();
});
beforeEach(async () => { good = true; for (const f of myFonts.peek()) fonts.delete(f.id); myFonts.value = []; for (const k of await db.keys('fonts')) await db.del('fonts', k); });

describe('font files that people add', () => {
  it('stay in use while their list cannot be read', async () => {
    await add(file('fmlkar.ttf')); vi.spyOn(db, 'most').mockRejectedValueOnce(new Error('storage')); await loadMyFonts();
    expect([myFonts.value.length, fonts.has(myFonts.value[0]?.id)]).toEqual([1, true]);
  });
  it('are left out when they cannot be read, and the others still come', async () => {
    const away = Object.assign(file('away.ttf'), { arrayBuffer: () => Promise.reject(new DOMException('gone', 'NotReadableError')) }), r = await add(away, file('fmlkar.ttf'));
    expect([r.failed, r.added.map((f) => f.name)]).toEqual([['away.ttf'], ['fmlkar']]);
  });
  it('are named when there is none in a zip, and a film chosen by mistake is not read as a whole', async () => {
    const zip = (o: Record<string, Uint8Array>) => zipSync(o) as Uint8Array<ArrayBuffer>, read = vi.fn(async () => new ArrayBuffer(0));
    const r = await add(file('letter.docx', zip({ 'word/document.xml': new Uint8Array(50) })), file('pack.zip', zip({ 'fmlkar.ttf': ttf })), Object.defineProperties(file('film.mp4'), { size: { value: 3e9 }, arrayBuffer: { value: read } }));
    expect([r.failed, r.added.map((f) => f.name)]).toEqual([['letter.docx', 'film.mp4'], ['fmlkar']]); expect(read).not.toHaveBeenCalled();
  });
  it('are not kept when they are damaged, and the good file can come after them', async () => {
    good = false;
    const r = await add(file('fmlkar.ttf'));
    expect([r.failed, r.added, myFonts.value, await db.keys('fonts')]).toEqual([['fmlkar.ttf'], [], [], []]);
    expect([...fonts.values()].some((f) => f.name === 'fmlkar')).toBe(false);
    good = true;
    expect((await add(file('fmlkar.ttf'))).added).toHaveLength(1); expect((await add(file('fmlkar.ttf'))).had).toHaveLength(1);
  });
  it('take the place of a damaged one that is still kept, also in the texts written with it', async () => {
    const { family: name, ...font } = importFont(ttf, 'fmlkar.ttf');
    await db.put('fonts', 'my9', { id: 'my9', name, file: 'fmlkar.ttf', ...font, raw: ttf.buffer } satisfies MyFont & { italic: boolean });
    good = false; await loadMyFonts();
    expect([myFonts.value.map((f) => f.id), fonts.has('my9')]).toEqual([['my9'], false]); // in the list, to be deleted
    good = true;
    const r = await add(file('fmlkar.ttf'));
    expect([r.added.map((f) => f.id), myFonts.value.length, fonts.has('my9')]).toEqual([['my9'], 1, true]);
  });
  it('are given to the browser once, however often the list is read, and anew when another window has changed their kind', async () => {
    const [f] = (await add(file('fmlkar.ttf'))).added, mine = () => [...document.fonts].filter((x) => x.family === `k-${f.id}`), first = mine()[0];
    for (let i = 0; i < 3; i++) await loadMyFonts();
    expect(mine()).toEqual([first]);
    const { enc, codes, can, data } = importFont(ttf, 'fmlkar.ttf', 'mlb');
    await db.put('fonts', f.id, { ...f, enc, codes, can, data } satisfies MyFont);
    await loadMyFonts();
    expect([mine().length, mine()[0] === first, fonts.get(f.id)!.legacy!.enc]).toEqual([1, false, 'mlb']);
  });
});

describe('a font whose kind is changed by hand', () => {
  const kinds = async (id: string) => { const now = () => { const f = myFonts.value.find((x) => x.id === id)!; return [f.enc, f.codes.length] as const; }, l = [now()]; for (const e of ['mlb', 'ml'] as const) { await retype(id, e); l.push(now()); } return l; };
  it('has all its letters again when it is changed back, also when it came in a zip', async () => {
    const [alone] = (await add(file('fmlkar.ttf'))).added, want = await kinds(alone.id);
    expect(want.map((x) => x[1] > 100)).toEqual([true, true, true]); expect(want[2]).toEqual(want[0]);
    const { added } = await add(file('fonts.zip', zipSync({ 'a/fmlrev.ttf': ttf, 'a/fmlamb.ttf': ttf })));
    expect(added).toHaveLength(2);
    for (const f of added) expect(await kinds(f.id)).toEqual(want);
  });
  it('gets them back too when an earlier version has only kept it as it was built here', async () => {
    const { family: name, ...font } = importFont(ttf, 'fmlkar.ttf');
    await db.put('fonts', 'my8', { id: 'my8', name, file: 'fmlkar.ttf', ...font, raw: font.data } satisfies MyFont & { italic: boolean });
    await loadMyFonts();
    const l = await kinds('my8');
    expect(l[1][1]).toBeGreaterThan(100); expect(l[2]).toEqual(l[0]);
  });
  it('stays as it was when the browser cannot use it as the other kind', async () => {
    const [f] = (await add(file('fmlkar.ttf'))).added;
    let n = 0;
    vi.stubGlobal('FontFace', class { load() { return n++ ? Promise.resolve(this) : Promise.reject(new Error('damaged')); } });
    await expect(retype(f.id, 'mlb')).rejects.toThrow();
    expect([myFonts.value[0].enc, fonts.has(f.id)]).toEqual(['ml', true]);
  });
});
