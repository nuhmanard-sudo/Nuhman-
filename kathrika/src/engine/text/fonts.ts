/** Font library: bundled families plus fonts the person imports, including legacy FML / ML-TT ones. */
import { signal } from '@preact/signals';
import bundled from '@/data/fonts.gen.json';
import type { LegacyFontInfo } from '@/ml/legacy';
import type { ImportedFont } from '@/ml/sfnt';

export type FontTag = 'clean' | 'round' | 'book' | 'title' | 'fancy' | 'hand' | 'mine';
export interface FontDef {
  id: string;
  name: string;
  ml?: string;
  tag: FontTag;
  script: 'ml' | 'latin' | 'ar';
  /** weight or "min max" for variable fonts -> file name (bundled) or '' (loaded from memory). */
  files: Record<string, string>;
  legacy?: LegacyFontInfo;
  custom?: boolean;
  /** Imported fonts: which scripts they can write. */
  hasMl?: boolean;
  hasLatin?: boolean;
}

export const fonts = new Map<string, FontDef>();
for (const f of bundled as unknown as FontDef[]) fonts.set(f.id, f);

/** Goes up whenever a face finishes loading, so text drawn with a stand-in is redrawn. */
export const fontVersion = signal(0);

/** Syllables a bundled font draws with a letter missing, as found by tools/check-fonts.py, and a spelling it draws in full. */
const MENDS: Record<string, [RegExp, string]> = { ezhuthu: [/യ്തു/g, 'യ്\u200Cതു'] };
export const mendFor = (id: string, s: string): string => { const m = MENDS[id]; return m ? s.replace(m[0], m[1]) : s; };

/** Malayalam and Latin partners for fonts that only cover one of the two. */
const ML_PAL: Record<FontTag, string> = { clean: 'manjari', round: 'baloo', book: 'rachana', title: 'tnjoy', fancy: 'nupuram', hand: 'chilanka', mine: 'manjari' };
const LATIN_PAL: Record<FontTag, string> = { clean: 'poppins', round: 'fredoka', book: 'playfair', title: 'oswald', fancy: 'righteous', hand: 'caveat', mine: 'poppins' };
const EMOJI = '"Apple Color Emoji","Noto Color Emoji","Segoe UI Emoji"';

const faces = new Map<string, { state: 'loading' | 'ready' | 'failed'; done: Promise<void> }>();

export function weightKey(def: FontDef, weight: number): string {
  let best = '', dist = Infinity;
  for (const k of Object.keys(def.files)) {
    const [a, b = a] = k.split(' ').map(Number);
    const d = weight < a ? a - weight : weight > b ? weight - b : 0;
    if (d < dist) { dist = d; best = k; }
  }
  return best;
}
export const weightsOf = (def: FontDef): number[] => {
  const out = new Set<number>();
  for (const k of Object.keys(def.files)) {
    const [a, b = a] = k.split(' ').map(Number);
    for (const w of [100, 300, 400, 500, 600, 700, 800, 900]) if (w >= a && w <= b) out.add(w);
    if (a === b) out.add(a);
  }
  return [...out].sort((x, y) => x - y);
};

/** Starts loading if needed. True once the real font can be used. */
export function requestFont(id: string, weight: number): boolean {
  const def = fonts.get(id);
  if (!def) return true;
  const key = weightKey(def, weight);
  const k = `${id}/${key}`;
  const f = faces.get(k);
  if (f) return f.state !== 'loading';
  if (!def.files[key]) return true; // custom faces are registered when they are added
  const face = new FontFace(`k-${id}`, `url("${new URL(`fonts/${def.files[key]}`, document.baseURI).href}")`, { weight: key });
  track(k, face);
  return false;
}

function track(k: string, face: FontFace): Promise<void> {
  const entry = { state: 'loading' as 'loading' | 'ready' | 'failed', done: Promise.resolve() };
  entry.done = face.load().then(
    () => { document.fonts.add(face); entry.state = 'ready'; fontVersion.value++; },
    () => { entry.state = 'failed'; },
  );
  faces.set(k, entry);
  return entry.done;
}

const palOf = (def: FontDef): string | null => {
  if (def.legacy) return LATIN_PAL[def.tag];
  if (def.custom) return def.hasMl ? (def.hasLatin ? null : LATIN_PAL[def.tag]) : ML_PAL[def.tag];
  return def.script === 'ml' ? null : ML_PAL[def.tag];
};

export interface FontUse { css: string; pal: string; legacy?: LegacyFontInfo; ready: boolean; key: string }

/** CSS font strings for a size in px. `pal` draws the letters a legacy font cannot. */
export function useFont(id: string, weight: number, italic: boolean | undefined, px: number): FontUse {
  const def = fonts.get(id) ?? fonts.get('manjari')!;
  const pal = palOf(def);
  let ready = requestFont(def.id, weight);
  if (pal) ready = requestFont(pal, weight) && ready;
  const slant = italic ? 'italic ' : '';
  const tail = `${pal ? `"k-${pal}",` : ''}"k-manjari","k-poppins",${EMOJI},sans-serif`;
  return {
    css: `${slant}${weight} ${px}px "k-${def.id}",${tail}`,
    pal: `${slant}${weight} ${px}px ${tail}`,
    legacy: def.legacy, ready, key: `${def.id}/${weight}/${italic ? 1 : 0}`,
  };
}

/** Waits until every listed font is usable. Used before export and thumbnails. */
export async function loadFonts(list: { id: string; weight: number }[]): Promise<void> {
  const jobs: Promise<void>[] = [];
  for (const { id, weight } of list) {
    const def = fonts.get(id) ?? fonts.get('manjari')!;
    for (const f of [def.id, palOf(def), 'manjari']) {
      if (!f) continue;
      requestFont(f, weight);
      const e = faces.get(`${f}/${weightKey(fonts.get(f)!, weight)}`);
      if (e) jobs.push(e.done);
    }
  }
  await Promise.all(jobs);
}

/** Registers imported files. Several weights of one family become one entry. */
export async function addCustomFont(id: string, name: string, f: Pick<ImportedFont, 'enc' | 'codes' | 'weight' | 'malayalam' | 'latin'>, data: ArrayBuffer): Promise<FontDef> {
  const codes = new Set(f.codes);
  const old = fonts.get(id);
  const def: FontDef = old ?? {
    id, name, tag: 'mine', script: f.malayalam || f.enc !== 'unicode' ? 'ml' : 'latin', files: {}, custom: true,
    hasMl: f.malayalam || f.enc !== 'unicode', hasLatin: f.latin,
    legacy: f.enc === 'unicode' ? undefined : { enc: f.enc, has: (c) => codes.has(c) },
  };
  const w = String(f.weight);
  def.files = { ...def.files, [w]: '' };
  fonts.set(id, def);
  await track(`${id}/${w}`, new FontFace(`k-${id}`, data, { weight: w }));
  return def;
}
export function removeCustomFont(id: string) {
  fonts.delete(id);
  for (const k of [...faces.keys()]) if (k.startsWith(id + '/')) faces.delete(k);
  for (const f of document.fonts) if (f.family.replace(/"/g, '') === `k-${id}`) document.fonts.delete(f);
  fontVersion.value++;
}
