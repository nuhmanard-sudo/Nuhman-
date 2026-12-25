/** Font library: bundled families plus fonts the person imports, including legacy FML / ML-TT ones. */
import { signal } from '@preact/signals';
import bundled from '@/data/fonts.gen.json';
import type { LegacyFontInfo } from '@/ml/legacy';
import type { ImportedFont } from '@/ml/sfnt';
import { needsOf, type Needs, type ScriptId } from './scripts';

export type FontTag = 'clean' | 'round' | 'book' | 'title' | 'fancy' | 'hand' | 'mine';
export interface FontDef {
  id: string;
  name: string;
  ml?: string;
  tag: FontTag;
  /** The writing it was made for; 'phone' for the letters that the phone itself has. */
  script: ScriptId | 'phone';
  /** Every writing it can be used for. */
  can: ReadonlySet<string>;
  /** weight or "min max" for variable fonts -> file name (bundled) or '' (loaded from memory). */
  files: Record<string, string>;
  legacy?: LegacyFontInfo;
  custom?: boolean;
  /** How much larger it has to be drawn to look as large as the first font of its writing. */
  k?: number;
}

/** Not a font of ours: whatever the phone writes with. For the languages whose fonts are too large to bring along. */
const PHONE = 'phone';
export const fonts = new Map<string, FontDef>();
for (const f of bundled as unknown as (Omit<FontDef, 'can'> & { can: string })[]) fonts.set(f.id, { ...f, can: new Set([...(f.script === 'ml' ? ['ml'] : []), ...f.can.split(' ')]) });
fonts.set(PHONE, { id: PHONE, name: 'Phone letters', ml: 'ഫോണിലെ അക്ഷരം', tag: 'clean', script: 'phone', can: new Set(['kore', 'jpan', 'hans', 'hant']), files: {} });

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
  if (!def.files[key]) return true; // custom faces are registered when they are added, and the phone has its own
  // a font of a single weight says that it has them all: made bold by the browser, its letters would run together
  const alone = def.script !== 'ml' && Object.keys(def.files).length === 1;
  const { href, hash } = new URL(`fonts/${def.files[key]}`, document.baseURI), face = (from: string | ArrayBuffer) => new FontFace(`k-${id}`, from, { weight: alone ? '100 900' : key });
  track(k, hash ? part(href, hash).then(face) : face(`url("${href}")`));
  return false;
}

/** In a build for a claude.ai page the weights of a font share one file, see vite.config.ts. `hash`: "#from-to". */
async function part(href: string, hash: string): Promise<ArrayBuffer> {
  const r = await fetch(href), [from, to] = hash.slice(1).split('-').map(Number);
  if (!r.ok) throw new Error('no font');
  return (await r.arrayBuffer()).slice(from, to);
}

function track(k: string, font: FontFace | Promise<FontFace>): Promise<void> {
  const entry = { state: 'loading' as 'loading' | 'ready' | 'failed', done: Promise.resolve() };
  entry.done = Promise.resolve(font).then((f) => f.load()).then(
    (face) => { document.fonts.add(face); entry.state = 'ready'; fontVersion.value++; },
    () => { entry.state = 'failed'; setTimeout(() => faces.delete(k), 15000); }, // asked for again when it is next drawn, perhaps with a connection
  );
  faces.set(k, entry);
  return entry.done;
}

/** Fonts with colours of their own, and those with the same letters without them. */
const PLAIN = new Map([['cairo-play', 'cairo'], ['nupuram-color', 'nupuram'], ['blaka-ink', 'blaka'], ['reem-kufi-ink', 'reem-kufi'], ['aref-ruqaa-ink', 'aref-ruqaa']]);
/** Browsers do not make letters with colours bolder: they stay as they are in the file. */
const real = (id: string, weight: number) => parseInt(weightKey(fonts.get(id)!, weight));
/** A font, and the one with its letters in plain. */
const both = (id: string, weight: number): [string, number][] => [[id, weight], ...(PLAIN.has(id) ? [[PLAIN.get(id)!, real(id, weight)] as [string, number]] : [])];
/** What writes the same letters without colours of their own: for the line around them, their shadow and depth, and hollow words. Asked for the line of a letter that has some, browsers fill it in. */
export const plain = (css: string): string => css.replace(/(\d+) ([\d.]+px )"k-([\w-]+)"/, (as, w, px, id) => (PLAIN.has(id) ? `${real(id, +w)} ${px}"k-${PLAIN.get(id)}","k-${id}"` : as));

const palOf = (def: FontDef): string | null => {
  if (def.legacy) return LATIN_PAL[def.tag];
  if (def.custom) return def.can.has('ml') ? (def.can.has('latin') ? null : LATIN_PAL[def.tag]) : ML_PAL[def.tag];
  return def.script === 'ml' || def.script === 'phone' ? null : ML_PAL[def.tag];
};

const helpers = new Map<string, string | null>();
/** The font that writes `group` when `def` cannot write all that is needed: one of the same style if there is one. Fancy fonts have little in common with each other, a strong plain one suits them better. */
export function helperFor(def: FontDef, group: ScriptId, needs: readonly ScriptId[]): string | null {
  if (group === 'ml') return def.can.has('ml') || def.legacy ? null : ML_PAL[def.tag];
  if (needs.every((n) => def.can.has(n))) return null;
  const tag = def.tag === 'mine' ? 'clean' : def.tag === 'fancy' ? 'title' : def.tag, key = `${tag}/${needs}`;
  let id = helpers.get(key);
  if (id === undefined) {
    const home = group === 'cyrl' ? 'latin' : group, l = [...fonts.values()].filter((f) => f.script === home && !f.custom), full = (n: number, t?: FontTag) => l.find((f) => (!t || f.tag === t) && needs.filter((x) => f.can.has(x)).length >= n);
    let hit: FontDef | undefined;
    for (let n = needs.length; n && !hit; n--) hit = full(n, tag) ?? full(n, 'clean') ?? full(n);
    helpers.set(key, (id = hit?.id ?? null));
  }
  return id;
}

/** `lost`: a font could not be fetched, and others stand in for it. It may still come, so what is measured now must not be kept. */
export interface FontUse { css: string; pal: string; legacy?: LegacyFontInfo; ready: boolean; lost: boolean; key: string }
const quoted = (id: string) => (id === PHONE ? 'system-ui,sans-serif' : `"k-${id}"`);

/**
 * CSS font strings for a size in px. `pal` draws the letters a legacy font cannot. `help` is a second font: with `whole` it writes
 * everything it can, so that no word is put together from two fonts, otherwise only the letters that the first one lacks.
 */
export function useFont(id: string, weight: number, italic: boolean | undefined, px: number, help?: string | null, whole = true): FontUse {
  const def = fonts.get(id) ?? fonts.get('manjari')!;
  const pal = palOf(def), all = [def.id, pal, help].flatMap((f) => (f ? both(f, weight) : []));
  const ready = all.map(([f, w]) => requestFont(f, w)).every(Boolean);
  const lost = all.some(([f, w]) => faces.get(`${f}/${weightKey(fonts.get(f)!, w)}`)?.state === 'failed');
  const slant = italic ? 'italic ' : '', size = `${slant}${weight} ${px}px `;
  const tail = `${help && !whole ? `"k-${help}",` : ''}${pal ? `"k-${pal}",` : ''}"k-manjari","k-poppins",${EMOJI},sans-serif`;
  return {
    css: `${size}${help && whole ? `"k-${help}",` : ''}${quoted(def.id)},${tail}`,
    pal: size + tail,
    legacy: help && whole ? undefined : def.legacy, ready, lost, key: `${help ? `${help}${whole ? '>' : '<'}` : ''}${def.id}/${weight}/${italic ? 1 : 0}`,
  };
}

/** The fonts that a text needs beside its own. */
export function helpersOf(id: string, needs: Needs): string[] {
  const def = fonts.get(id) ?? fonts.get('manjari')!, out: string[] = [];
  for (const [group, n] of needs) { const h = helperFor(def, group, n); if (h) out.push(h); }
  return out;
}

/** Waits until every listed font is usable, with those that help it to write `text`. Used before export and thumbnails. */
export async function loadFonts(list: { id: string; weight: number; text?: string }[]): Promise<void> {
  const jobs: Promise<void>[] = [];
  for (const { id, weight, text } of list) {
    const def = fonts.get(id) ?? fonts.get('manjari')!;
    for (const [f, w] of [def.id, palOf(def), 'manjari', ...(text ? helpersOf(def.id, needsOf(text)) : [])].flatMap((f) => (f ? both(f, weight) : []))) {
      requestFont(f, w);
      const e = faces.get(`${f}/${weightKey(fonts.get(f)!, w)}`);
      if (e) jobs.push(e.done);
    }
  }
  await Promise.all(jobs);
}

/** Registers imported files. Several weights of one family become one entry. Throws when the browser cannot use the file, as when part of it is missing: its text would be drawn in another font. */
export async function addCustomFont(id: string, name: string, f: Pick<ImportedFont, 'enc' | 'codes' | 'weight' | 'can'>, data: ArrayBuffer): Promise<FontDef> {
  const codes = new Set(f.codes);
  const old = fonts.get(id);
  const def: FontDef = old ?? {
    id, name, tag: 'mine', script: f.can.find((s) => s !== 'latin' && s !== 'west') ?? 'latin', can: new Set(f.can), files: {}, custom: true,
    legacy: f.enc === 'unicode' ? undefined : { enc: f.enc, has: (c) => codes.has(c) },
  };
  const w = String(f.weight), k = `${id}/${w}`;
  def.files = { ...def.files, [w]: '' };
  fonts.set(id, def);
  await track(k, new FontFace(`k-${id}`, data, { weight: w }));
  if (faces.get(k)?.state === 'failed') { removeCustomFont(id); throw new Error('damaged-font'); }
  return def;
}
export function removeCustomFont(id: string) {
  fonts.delete(id);
  for (const k of [...faces.keys()]) if (k.startsWith(id + '/')) faces.delete(k);
  for (const f of document.fonts) if (f.family.replace(/"/g, '') === `k-${id}`) document.fonts.delete(f);
  fontVersion.value++;
}
