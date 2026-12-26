/**
 * Font import. Reads TTF/OTF/WOFF files, works out whether a font is ordinary Unicode or a legacy FML / ML-TT / MLB
 * font, and rebuilds legacy fonts so browsers draw them reliably (see puaOf in legacy.ts).
 */
import { unzipSync, unzlibSync } from 'fflate';
import { writable, type ScriptId } from '@/engine/text/scripts';
import { codeOf, legacyCodesOf, puaOf, type LegacyEnc } from './legacy';

export interface ImportedFont {
  family: string;
  weight: number;
  italic: boolean;
  enc: 'unicode' | LegacyEnc;
  /** Could not be told from the file; the person can switch it by hand. */
  unsure: boolean;
  /** Legacy codes the font can draw. Empty for Unicode fonts. */
  codes: number[];
  /** What it can write, Malayalam first. */
  can: ScriptId[];
  data: ArrayBuffer;
}

interface Sfnt { flavor: number; tables: Map<string, Uint8Array> }

const view = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);
const tagOf = (v: DataView, o: number) => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3));

export function readSfnt(bytes: Uint8Array): Sfnt {
  const v = view(bytes);
  let sig = v.getUint32(0);
  const tables = new Map<string, Uint8Array>();
  if (sig === 0x774f4646) { // wOFF
    const flavor = v.getUint32(4);
    const n = v.getUint16(12);
    for (let i = 0; i < n; i++) {
      const o = 44 + i * 20;
      const off = v.getUint32(o + 4), comp = v.getUint32(o + 8), orig = v.getUint32(o + 12);
      const raw = bytes.subarray(off, off + comp);
      tables.set(tagOf(v, o), comp < orig ? unzlibSync(raw) : raw);
    }
    return { flavor, tables };
  }
  let base = 0;
  if (sig === 0x74746366) { base = v.getUint32(12); sig = v.getUint32(base); } // font collection: take the first
  if (sig !== 0x00010000 && sig !== 0x4f54544f && sig !== 0x74727565) throw new Error('not-a-font');
  const n = v.getUint16(base + 4);
  for (let i = 0; i < n; i++) {
    const o = base + 12 + i * 16;
    const off = v.getUint32(o + 8), len = v.getUint32(o + 12);
    if (off < bytes.length) tables.set(tagOf(v, o), bytes.subarray(off, Math.min(bytes.length, off + len)));
  }
  return { flavor: sig, tables };
}

function readCmap(t: Uint8Array): { uni: Map<number, number>; sym: Map<number, number>; mac: Map<number, number> } {
  const v = view(t);
  const res = { uni: new Map<number, number>(), sym: new Map<number, number>(), mac: new Map<number, number>() };
  const n = v.getUint16(2);
  for (let i = 0; i < n; i++) {
    const pid = v.getUint16(4 + i * 8), eid = v.getUint16(6 + i * 8), off = v.getUint32(8 + i * 8);
    const into = pid === 1 ? res.mac : pid === 3 && eid === 0 ? res.sym : res.uni;
    try { readSubtable(v, off, into); } catch { /* damaged subtable: the others may be fine */ }
  }
  return res;
}

function readSubtable(v: DataView, o: number, into: Map<number, number>) {
  const put = (c: number, g: number) => { if (g && !into.has(c)) into.set(c, g); };
  const fmt = v.getUint16(o);
  if (fmt === 0) for (let c = 0; c < 256; c++) put(c, v.getUint8(o + 6 + c));
  else if (fmt === 6) {
    const first = v.getUint16(o + 6), count = v.getUint16(o + 8);
    for (let k = 0; k < count; k++) put(first + k, v.getUint16(o + 10 + k * 2));
  } else if (fmt === 4) {
    const seg = v.getUint16(o + 6) / 2;
    const ends = o + 14, starts = ends + seg * 2 + 2, deltas = starts + seg * 2, ranges = deltas + seg * 2;
    for (let s = 0; s < seg; s++) {
      const e = v.getUint16(ends + s * 2), b = v.getUint16(starts + s * 2), d = v.getUint16(deltas + s * 2), r = v.getUint16(ranges + s * 2);
      for (let c = b; c <= e && c < 0xffff; c++) {
        let g: number;
        if (!r) g = (c + d) & 0xffff;
        else {
          const at = ranges + s * 2 + r + (c - b) * 2;
          if (at + 2 > v.byteLength) break;
          g = v.getUint16(at);
          if (g) g = (g + d) & 0xffff;
        }
        put(c, g);
      }
    }
  } else if (fmt === 12) {
    const groups = v.getUint32(o + 12);
    for (let k = 0; k < groups; k++) {
      const a = v.getUint32(o + 16 + k * 12), b = v.getUint32(o + 20 + k * 12), g = v.getUint32(o + 24 + k * 12);
      for (let c = a; c <= b && c - a < 70000; c++) put(c, g + c - a);
    }
  }
}

function readNames(t: Uint8Array | undefined): Record<number, string> {
  const out: Record<number, string> = {};
  if (!t) return out;
  const v = view(t);
  const n = v.getUint16(2), base = v.getUint16(4);
  for (let i = 0; i < n; i++) {
    const o = 6 + i * 12;
    const pid = v.getUint16(o), lang = v.getUint16(o + 4), id = v.getUint16(o + 6), len = v.getUint16(o + 8), off = base + v.getUint16(o + 10);
    if (id > 17 || off + len > t.length) continue;
    let s = '';
    if (pid === 1) for (let k = 0; k < len; k++) s += String.fromCharCode(t[off + k]);
    else for (let k = 0; k + 1 < len; k += 2) s += String.fromCharCode(v.getUint16(off + k));
    s = s.replace(/\0/g, '').trim();
    if (s && (!out[id] || (pid === 3 && lang === 0x409))) out[id] = s;
  }
  return out;
}

/** Glyphs with nothing to draw: some legacy fonts map unused codes to empty boxes. */
function blankTest(f: Sfnt): (g: number) => boolean {
  const head = f.tables.get('head'), loca = f.tables.get('loca'), maxp = f.tables.get('maxp');
  if (!head || !loca || !maxp || !f.tables.get('glyf')) return () => false;
  const long = view(head).getInt16(50) === 1, l = view(loca), count = view(maxp).getUint16(4);
  const at = (i: number) => (long ? l.getUint32(i * 4) : l.getUint16(i * 2) * 2);
  return (g) => g >= count || (g + 1) * (long ? 4 : 2) + (long ? 4 : 2) > l.byteLength || at(g) === at(g + 1);
}

/** Letters with an accent and the plain letter under it. Alike in width in every ordinary Latin font; a legacy font has unrelated Malayalam letters there. */
const ACCENTS = [[0xe9, 0x65], [0xe8, 0x65], [0xe1, 0x61], [0xe0, 0x61], [0xf1, 0x6e], [0xf3, 0x6f], [0xfc, 0x75], [0xe7, 0x63]];
function widthOf(f: Sfnt): (g: number | undefined) => number {
  const hhea = f.tables.get('hhea'), h = f.tables.get('hmtx')!, n = hhea && hhea.length > 35 ? view(hhea).getUint16(34) : 0, v = view(h);
  return (g) => { if (g === undefined || !n) return -1; const at = Math.min(g, n - 1) * 4; return at + 2 > h.length ? -1 : v.getUint16(at); };
}

const macToUnicode = (() => {
  let t: string | undefined;
  return (c: number) => {
    t ??= new TextDecoder('macintosh').decode(Uint8Array.from({ length: 256 }, (_, i) => i));
    return t.charCodeAt(c);
  };
})();

export function importFont(bytes: Uint8Array, fileName = '', force?: ImportedFont['enc']): ImportedFont {
  const f = readSfnt(bytes);
  const cmapT = f.tables.get('cmap');
  if (!cmapT || !f.tables.get('head') || !f.tables.get('maxp') || !f.tables.get('hmtx')) throw new Error('not-a-font');
  const cmap = readCmap(cmapT);
  const names = readNames(f.tables.get('name'));
  const file = fileName.replace(/^.*[\\/]/, '').replace(/\.\w+$/, '');
  const family = names[16] || names[1] || file || 'Font';
  const style = `${names[17] || ''} ${names[2] || ''} ${names[4] || ''} ${file}`;

  const malayalam = cmap.uni.has(0x0d15) && cmap.uni.has(0x0d2e), others = writable((c) => cmap.uni.has(c), 0.85).filter((s) => s !== 'ml' && s !== 'latin' && s !== 'west');
  const byCode = new Map<number, number>();
  // fonts out of a zip were once kept as built below instead of as they came: read again as another kind, they need their codes back
  const built = !!force && [...cmap.uni.keys()].every((c) => codeOf(c) !== c);
  for (const [c, g] of cmap.uni) byCode.set(built ? codeOf(c) : c, g);
  if (!byCode.size) for (const [c, g] of cmap.sym) byCode.set(c >= 0xf000 && c <= 0xf0ff ? c - 0xf000 : c, g);
  if (!byCode.size) for (const [c, g] of cmap.mac) byCode.set(macToUnicode(c), g);

  const blank = blankTest(f);
  const drawn = (c: number) => { const g = byCode.get(c); return g !== undefined && !blank(g); };

  let enc: ImportedFont['enc'] = 'unicode';
  let unsure = false;
  if (force) enc = force;
  else if (!malayalam && !others.length) {
    const label = `${family} ${names[4] || ''} ${file}`, width = widthOf(f), latin = ACCENTS.filter(([a, b]) => drawn(a) && drawn(b) && width(byCode.get(a)) === width(byCode.get(b))).length >= 6;
    // MLB fonts are told by their characters: file names such as MLBH0NTT (ML + Bhavana) look the same
    if (latin) enc = 'unicode';
    else if (drawn(0x2260) && drawn(0x221e) && drawn(0x2202) && legacyCodesOf('mlb').filter(drawn).length > 150) enc = 'mlb';
    else if (/\b(FML|MLW?|MLT)[-_ ]?(TT|KV)?/i.test(label) || /^ML[A-Z]{2}\w{1,3}TT$/i.test(file)) enc = 'ml';
    else {
      // the ML layout keeps an empty glyph at "-" and fills nearly all of ¡ to å
      let high = 0;
      for (let c = 0xa1; c <= 0xe4; c++) if (drawn(c)) high++;
      if (high >= 60 && byCode.has(0x2d) && !drawn(0x2d) && !drawn(0xad)) enc = 'ml';
      else if (cmap.sym.size && !cmap.uni.size && high >= 50) { enc = 'ml'; unsure = true; } else unsure = !byCode.has(0xe9) || high >= 66;
    }
  }

  const os2 = f.tables.get('OS/2');
  let weight = os2 && os2.length > 6 ? view(os2).getUint16(4) : 400;
  if (weight < 100 || weight > 950) weight = weight < 10 ? weight * 100 || 400 : 400;
  if (weight <= 500 && /bold|heavy|black/i.test(style)) weight = 700;
  const italic = /italic|oblique/i.test(style) || !!(view(f.tables.get('head')!).getUint16(44) & 2);

  const latin: ScriptId[] = byCode.has(0x61) ? ['latin'] : [], can: ScriptId[] = enc === 'unicode' ? [...(malayalam ? ['ml' as const] : []), ...others, ...latin] : ['ml', ...(enc === 'mlb' ? ['latin' as const] : [])];
  const info = { family, weight, italic, enc, unsure, can };
  if (enc === 'unicode') {
    const data = f.tables.get('OS/2') && cmap.uni.size && !built ? bytes.slice().buffer : build(f, byCode);
    return { ...info, codes: [], data: data as ArrayBuffer };
  }
  const codes = legacyCodesOf(enc).filter(drawn);
  // Latin letters stay available in bilingual fonts
  const map = new Map<number, number>();
  for (const c of codes) map.set(puaOf(c), byCode.get(c)!);
  fixWidths(f, map.values());
  return { ...info, codes, data: build(f, map) };
}

/** A few home-made fonts have letters followed by several ems of nothing. Trim those back to the drawn width. */
function fixWidths(f: Sfnt, glyphs: Iterable<number>) {
  const loca = f.tables.get('loca'), glyf = f.tables.get('glyf'), hhea = f.tables.get('hhea');
  if (!loca || !glyf || !hhea) return;
  const head = view(f.tables.get('head')!), l = view(loca), g = view(glyf);
  const em = head.getUint16(18), long = head.getInt16(50) === 1, metrics = view(hhea).getUint16(34);
  const hmtx = f.tables.get('hmtx')!.slice();
  const h = view(hmtx);
  for (const id of glyphs) {
    if (id >= metrics || id * 4 + 2 > hmtx.length) continue;
    const at = long ? l.getUint32(id * 4) : l.getUint16(id * 2) * 2;
    if (at + 10 > glyf.length) continue;
    const xMax = g.getInt16(at + 6);
    if (h.getUint16(id * 4) > Math.max(xMax, 0) + em) h.setUint16(id * 4, Math.max(xMax, 0) + Math.round(em * 0.06));
  }
  f.tables.set('hmtx', hmtx);
}

/** Writes a clean font with the given character map and no layout tables that could disturb legacy text. */
function build(f: Sfnt, map: Map<number, number>): ArrayBuffer {
  const drop = new Set(['cmap', 'DSIG', 'kern', 'GPOS', 'GSUB', 'GDEF', 'BASE', 'JSTF', 'morx', 'mort', 'feat', 'kerx', 'hdmx', 'VDMX', 'LTSH', 'gasp', 'PCLT', 'EBDT', 'EBLC', 'EBSC', 'FFTM', 'TSI0', 'TSI1', 'TSI2', 'TSI3', 'TSI5', 'MATH', 'meta', 'vhea', 'vmtx', 'VORG']);
  const tables = new Map<string, Uint8Array>();
  for (const [t, d] of f.tables) if (!drop.has(t) && /^[\x20-\x7e]{4}$/.test(t)) tables.set(t, d);
  tables.set('cmap', writeCmap(map));
  if (!tables.get('OS/2') || tables.get('OS/2')!.length < 68) tables.set('OS/2', writeOs2(f, map));
  tables.set('post', new Uint8Array([0, 3, 0, 0, ...new Array(28).fill(0)])); // version 3: no glyph names to validate

  const tags = [...tables.keys()].sort();
  const n = tags.length;
  let size = 12 + n * 16;
  const offs = tags.map((t) => { const o = size; size += (tables.get(t)!.length + 3) & ~3; return o; });
  const out = new Uint8Array(size);
  const v = view(out);
  const log = Math.floor(Math.log2(n));
  v.setUint32(0, f.flavor === 0x74727565 ? 0x00010000 : f.flavor);
  v.setUint16(4, n); v.setUint16(6, 16 << log); v.setUint16(8, log); v.setUint16(10, n * 16 - (16 << log));
  tags.forEach((t, i) => {
    const d = tables.get(t)!;
    out.set(d, offs[i]);
    if (t === 'head') v.setUint32(offs[i] + 8, 0); // checkSumAdjustment is computed over a zeroed field
    let sum = 0;
    const end = offs[i] + ((d.length + 3) & ~3);
    for (let o = offs[i]; o < end; o += 4) sum = (sum + v.getUint32(o)) >>> 0;
    const r = 12 + i * 16;
    for (let k = 0; k < 4; k++) out[r + k] = t.charCodeAt(k);
    v.setUint32(r + 4, sum); v.setUint32(r + 8, offs[i]); v.setUint32(r + 12, d.length);
  });
  let total = 0;
  for (let o = 0; o < size; o += 4) total = (total + v.getUint32(o)) >>> 0;
  v.setUint32(offs[tags.indexOf('head')] + 8, (0xb1b0afba - total) >>> 0);
  return out.buffer;
}

function writeCmap(map: Map<number, number>): Uint8Array {
  const codes = [...map.keys()].filter((c) => c < 0xffff).sort((a, b) => a - b);
  // runs where glyph ids rise together with codes share a segment
  const segs: [start: number, end: number, delta: number][] = [];
  for (const c of codes) {
    const delta = (map.get(c)! - c) & 0xffff;
    const s = segs[segs.length - 1];
    if (s && s[1] === c - 1 && s[2] === delta) s[1] = c; else segs.push([c, c, delta]);
  }
  segs.push([0xffff, 0xffff, 1]);
  const n = segs.length, len = 16 + n * 8;
  const out = new Uint8Array(4 + 16 + len);
  const v = view(out);
  v.setUint16(2, 2);
  v.setUint16(4, 0); v.setUint16(6, 3); v.setUint32(8, 20);
  v.setUint16(12, 3); v.setUint16(14, 1); v.setUint32(16, 20);
  const o = 20, log = Math.floor(Math.log2(n));
  v.setUint16(o, 4); v.setUint16(o + 2, len); v.setUint16(o + 6, n * 2);
  v.setUint16(o + 8, 2 << log); v.setUint16(o + 10, log); v.setUint16(o + 12, n * 2 - (2 << log));
  segs.forEach(([s, e, d], i) => {
    v.setUint16(o + 14 + i * 2, e);
    v.setUint16(o + 16 + n * 2 + i * 2, s);
    v.setUint16(o + 16 + n * 4 + i * 2, d);
  });
  return out;
}

function writeOs2(f: Sfnt, map: Map<number, number>): Uint8Array {
  const out = new Uint8Array(96);
  const v = view(out);
  const hhea = f.tables.get('hhea');
  const asc = hhea ? view(hhea).getInt16(4) : 800, desc = hhea ? view(hhea).getInt16(6) : -200;
  const codes = [...map.keys()];
  v.setUint16(0, 4); v.setInt16(2, 500); v.setUint16(4, 400); v.setUint16(6, 5);
  v.setUint16(62, 0x40);
  v.setUint16(64, Math.min(...codes)); v.setUint16(66, Math.min(0xffff, Math.max(...codes)));
  v.setInt16(68, asc); v.setInt16(70, desc); v.setUint16(74, Math.max(0, asc)); v.setUint16(76, Math.max(0, -desc));
  return out;
}

/** `raw`: the bytes of the font's own file, to read it again as another kind. */
export interface FontFileResult { fonts: { name: string; font: ImportedFont; raw: ArrayBuffer }[]; failed: string[] }

/** Accepts font files and zip packs, which is how FML collections are usually passed around. */
export function importFontFile(bytes: Uint8Array, name: string): FontFileResult {
  const res: FontFileResult = { fonts: [], failed: [] };
  const one = (b: Uint8Array, n: string) => {
    try { res.fonts.push({ name: n, font: importFont(b, n), raw: (b.length === b.buffer.byteLength ? b : b.slice()).buffer as ArrayBuffer }); } catch { res.failed.push(n.replace(/^.*\//, '')); }
  };
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    const files = unzipSync(bytes, { filter: (f) => /\.(ttf|otf|ttc|woff)$/i.test(f.name) && !f.name.startsWith('__MACOSX') && f.originalSize < 20e6 });
    for (const [n, b] of Object.entries(files)) one(b, n);
    if (!Object.keys(files).length) res.failed.push(name); // no font in it, as in a Word document, which is a zip file too
  } else one(bytes, name);
  return res;
}
