/** Fonts the person adds: read, repaired when they are FML / ML-TT, kept on the phone. */
import { signal } from '@preact/signals';
import { db } from '@/lib/db';
import { uid } from '@/engine/model';
import { addCustomFont, removeCustomFont } from '@/engine/text/fonts';
import { importFont, importFontFile, type ImportedFont } from '@/ml/sfnt';

export interface MyFont { id: string; name: string; file: string; enc: ImportedFont['enc']; unsure: boolean; codes: number[]; weight: number; malayalam: boolean; latin: boolean; data: ArrayBuffer; raw: ArrayBuffer }
export const myFonts = signal<MyFont[]>([]);

export async function loadMyFonts() {
  const list = await db.all<MyFont>('fonts').catch(() => []);
  await Promise.all(list.map((f) => addCustomFont(f.id, f.name, f, f.data).catch(() => {})));
  myFonts.value = list.sort((a, b) => a.name.localeCompare(b.name));
}

export async function addFontFiles(files: File[], step: (done: number) => void): Promise<{ added: MyFont[]; failed: string[] }> {
  const added: MyFont[] = [], failed: string[] = [];
  for (const [n, file] of files.entries()) {
    step(n / files.length);
    let r: ReturnType<typeof importFontFile>;
    const bytes = new Uint8Array(await file.arrayBuffer());
    try { r = importFontFile(bytes, file.name); } catch { failed.push(file.name); continue; }
    failed.push(...r.failed);
    for (const { name, font } of r.fonts) {
      if (myFonts.peek().some((f) => f.name === font.family && f.weight === font.weight) || added.some((f) => f.name === font.family && f.weight === font.weight)) continue;
      const zip = r.fonts.length > 1 || /\.zip$/i.test(file.name);
      const f: MyFont = { id: uid('my'), name: font.family, file: name, enc: font.enc, unsure: font.unsure, codes: font.codes, weight: font.weight, malayalam: font.malayalam, latin: font.latin, data: font.data, raw: zip ? font.data : (bytes.buffer as ArrayBuffer) };
      try { await addCustomFont(f.id, f.name, f, f.data.slice(0)); added.push(f); await db.put('fonts', f.id, f).catch(() => {}); } catch { failed.push(name.replace(/^.*\//, '')); }
      if (added.length % 8 === 0) await new Promise((ok) => setTimeout(ok));
    }
  }
  myFonts.value = [...myFonts.peek(), ...added].sort((a, b) => a.name.localeCompare(b.name));
  return { added, failed };
}

/** Reads the file again as another kind of font, for the few whose kind cannot be told. */
export async function retype(id: string, enc: ImportedFont['enc']) {
  const f = myFonts.peek().find((x) => x.id === id);
  if (!f) return;
  const g = importFont(new Uint8Array(f.raw), f.file, enc), n: MyFont = { ...f, enc: g.enc, codes: g.codes, malayalam: g.malayalam, latin: g.latin, data: g.data, unsure: false };
  removeCustomFont(id);
  await addCustomFont(id, n.name, n, n.data.slice(0));
  await db.put('fonts', id, n).catch(() => {});
  myFonts.value = myFonts.peek().map((x) => (x.id === id ? n : x));
}
export async function dropFont(id: string) {
  removeCustomFont(id);
  myFonts.value = myFonts.peek().filter((f) => f.id !== id);
  await db.del('fonts', id).catch(() => {});
}
