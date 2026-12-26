/** Fonts the person adds: read, repaired when they are FML / ML-TT, kept on the phone. */
import { signal } from '@preact/signals';
import { db } from '@/lib/db';
import { uid } from '@/engine/model';
import { addCustomFont, fonts, removeCustomFont } from '@/engine/text/fonts';
import { importFont, importFontFile, type ImportedFont } from '@/ml/sfnt';

export interface MyFont { id: string; name: string; file: string; enc: ImportedFont['enc']; unsure: boolean; codes: number[]; weight: number; can: ImportedFont['can']; data: ArrayBuffer; raw: ArrayBuffer }
export const myFonts = signal<MyFont[]>([]);
const MOST = 300e6;

export async function loadMyFonts() {
  const list = await db.most<MyFont>('fonts').then((r) => r.list, () => null);
  if (!list) return; // cannot be read now
  for (const f of list) if (!f.can) { // kept by an earlier version, which only asked for Malayalam and English
    try { f.can = importFont(new Uint8Array(f.raw), f.file, f.enc).can; } catch { f.can = ['ml', 'latin']; }
    void db.put('fonts', f.id, f).catch(() => {});
  }
  await Promise.all(list.map((f) => {
    const d = fonts.get(f.id);
    // those that are here already stay, or the browser would keep one more copy of each every time; in another window one may have been told to be of another kind
    if (d) { if ((d.legacy?.enc ?? 'unicode') === f.enc) return; removeCustomFont(f.id); }
    return addCustomFont(f.id, f.name, f, f.data).catch(() => {});
  }));
  myFonts.value = list.sort((a, b) => a.name.localeCompare(b.name));
}

export async function addFontFiles(files: File[], step: (done: number) => void): Promise<{ added: MyFont[]; failed: string[]; /** Were here already. */ had: MyFont[] }> {
  const added: MyFont[] = [], failed: string[] = [], had: MyFont[] = [];
  for (const [n, file] of files.entries()) {
    step(n / files.length);
    let r: ReturnType<typeof importFontFile>;
    // one that lies in a cloud and not on the phone cannot always be read, and a film or a backup chosen by mistake may be larger than the phone's memory: no pack of fonts is that large
    try { if (file.size > MOST) throw new RangeError('fonts'); r = importFontFile(new Uint8Array(await file.arrayBuffer()), file.name); } catch { failed.push(file.name); continue; }
    failed.push(...r.failed);
    for (const { name, font, raw } of r.fonts) {
      const old = [...myFonts.peek(), ...added].find((f) => f.name === font.family && f.weight === font.weight);
      if (old && fonts.has(old.id)) { had.push(old); continue; }
      // a damaged file that an earlier version has kept makes way for a good one, also in the texts written with it
      const f: MyFont = { id: old?.id ?? uid('my'), name: font.family, file: name, enc: font.enc, unsure: font.unsure, codes: font.codes, weight: font.weight, can: font.can, data: font.data, raw };
      try { await addCustomFont(f.id, f.name, f, f.data.slice(0)); added.push(f); await db.put('fonts', f.id, f).catch(() => {}); } catch { failed.push(name.replace(/^.*\//, '')); }
      if (added.length % 8 === 0) await new Promise((ok) => setTimeout(ok));
    }
  }
  myFonts.value = [...myFonts.peek().filter((f) => !added.some((x) => x.id === f.id)), ...added].sort((a, b) => a.name.localeCompare(b.name));
  return { added, failed, had };
}

/** Reads the file again as another kind of font, for the few whose kind cannot be told. */
export async function retype(id: string, enc: ImportedFont['enc']) {
  const f = myFonts.peek().find((x) => x.id === id);
  if (!f) return;
  const g = importFont(new Uint8Array(f.raw), f.file, enc), n: MyFont = { ...f, enc: g.enc, codes: g.codes, can: g.can, data: g.data, unsure: false };
  removeCustomFont(id);
  try { await addCustomFont(id, n.name, n, n.data.slice(0)); } catch (e) { // it stays what it was
    await addCustomFont(id, f.name, f, f.data.slice(0)).catch(() => {});
    myFonts.value = [...myFonts.peek()];
    throw e;
  }
  await db.put('fonts', id, n).catch(() => {});
  myFonts.value = myFonts.peek().map((x) => (x.id === id ? n : x));
}
export async function dropFont(id: string) {
  removeCustomFont(id);
  myFonts.value = myFonts.peek().filter((f) => f.id !== id);
  await db.del('fonts', id).catch(() => {});
}
