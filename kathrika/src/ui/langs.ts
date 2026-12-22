/** The languages this person writes in: which fonts each of them gets, and languages of their own making. */
import { computed } from '@preact/signals';
import { BASE, EVERY_LANG, type Lang } from '@/data/langs';
import { fonts, type FontDef } from '@/engine/text/fonts';
import { needsOf, SCRIPTS, type ScriptId } from '@/engine/text/scripts';
import { prefs, setPref } from './state';

/** A language that is not in our list, with font files that the person brought. */
export interface OwnLang { id: string; name: string; say: string; fonts: string[] }

/** What stands above the fonts, in this order. */
export interface Tab { id: string; name: string; say: string; need?: ScriptId; own?: OwnLang }
const tabOf = (l: Lang): Tab => ({ id: l.id, name: l.own, say: l.say, need: l.need });
export const tabs = computed<Tab[]>(() => [
  ...BASE.map(tabOf), ...prefs.value.langs.flatMap((id) => { const l = EVERY_LANG.find((x) => x.id === id); return l ? tabOf(l) : []; }),
  ...prefs.value.ownLangs.map((o) => ({ id: o.id, name: o.name, say: o.say, own: o })),
]);
export const hasLang = (id: string) => tabs.value.some((x) => x.id === id);

export function addLang(id: string) { if (!prefs.peek().langs.includes(id)) setPref({ langs: [...prefs.peek().langs, id] }); keepNear(id); }
export function dropLang(id: string) { const p = prefs.peek(); setPref({ langs: p.langs.filter((x) => x !== id), ownLangs: p.ownLangs.filter((o) => o.id !== id) }); }
export function setOwnLang(o: OwnLang) { const l = prefs.peek().ownLangs, k = l.findIndex((x) => x.id === o.id); setPref({ ownLangs: k < 0 ? [...l, o] : l.map((x, i) => (i === k ? o : x)) }); }

/** Fonts are made for one writing, but many can do more: Latin ones also Russian or Hindi. Those made for it come first. */
const HOME: Partial<Record<ScriptId, ScriptId>> = { west: 'latin', viet: 'latin', aze: 'latin', latx: 'latin', cyrx: 'latin', ukr: 'latin', srb: 'latin', cyrl: 'latin', snd: 'ar', pus: 'ar', ckb: 'ar', urd: 'ar', fas: 'ar', hant: 'hans' };
const LATIN: ScriptId[] = ['latin', 'west', 'viet', 'aze', 'latx'];
const RANK = ['clean', 'title', 'round', 'book', 'hand', 'fancy', 'mine'];
/** Urdu and its neighbours are mostly read in Nastaliq, the hanging hand, so those fonts come first. */
const NASTALIQ = ['noto-nastaliq', 'gulzar'], FIRST: Record<string, string[]> = { ur: NASTALIQ, pnb: NASTALIQ, ks: NASTALIQ };
export function fontsFor(tab: Tab): FontDef[] {
  const all = [...fonts.values()];
  if (tab.own) { const ids = tab.own.fonts, needs = [...needsOf(tab.say).values()].flat(); return all.filter((f) => ids.includes(f.id) || (needs.length > 0 && needs.every((n) => f.can.has(n)))).sort((a, b) => +ids.includes(b.id) - +ids.includes(a.id)); }
  const need = tab.need!, home = HOME[need] ?? need, first = FIRST[tab.id];
  const at = (f: FontDef) => (f.custom ? 0 : f.script === 'phone' || first?.includes(f.id) ? 1 : f.script === home ? 2 : 3);
  // nearly every font has English letters too, but there its own language is what it is for
  return all.filter((f) => f.can.has(need) && (f.custom ? need !== 'latin' || !f.can.has('ml') : !LATIN.includes(need) || f.script === 'latin')).sort((a, b) => at(a) - at(b) || (at(a) === 3 ? RANK.indexOf(a.tag) - RANK.indexOf(b.tag) : 0));
}

const LETTER = new Map<ScriptId, RegExp>();
/** Whether some of the text is written the way this language is. */
export function writtenIn(text: string, need: ScriptId): boolean {
  if (need === 'ml') return /[\u0D00-\u0D7F]/.test(text);
  if (LATIN.includes(need)) return /[A-Za-z]/.test(text);
  let re = LETTER.get(need);
  if (!re) { const k = HOME[need] === 'ar' ? 'ar' : HOME[need] === 'latin' ? 'cyrl' : need; LETTER.set(need, (re = new RegExp(`[${SCRIPTS[k].re}${k === 'jpan' ? SCRIPTS.hans.re : ''}]`, 'u'))); }
  return re.test(text);
}
/** The language to open the fonts in: that of the text, or that of the font it has now. */
export function langOf(text: string, font?: FontDef): string {
  const l = tabs.peek(), needs = [...needsOf(text).values()].map((n) => n[0]);
  const hit = l.find((x) => x.need && needs.includes(x.need)) ?? l.find((x) => x.need && !LATIN.includes(x.need) && writtenIn(text, x.need)) ?? l.find((x) => x.own && [...x.say].some((c) => c.trim() && c > '\u024F' && text.includes(c)));
  if (hit) return hit.id;
  if (font?.custom) return 'mine';
  return /[A-Za-z]/.test(text) ? 'en' : font?.script === 'latin' ? 'en' : font?.script === 'ar' ? 'ar' : 'ml';
}
/** A language the text is in, whose fonts have not been added yet. */
export function missing(text: string): Lang | null {
  const phone = /[\u3040-\u30FF]/.test(text) ? 'jpan' : (['kore', 'hans'] as const).find((n) => writtenIn(text, n)); // not among the needs: the phone has letters for them
  for (const n of [...needsOf(text).values(), ...(phone ? [[phone]] : [])] as ScriptId[][]) {
    if (LATIN.includes(n[0]) || tabs.value.some((x) => x.need && ((HOME[x.need] ?? x.need) === n[0] || n.every((k) => k === x.need || SAME[x.need!]?.includes(k))))) continue;
    const fit = EVERY_LANG.filter((l) => l.need === n[0]), mine = navigator.languages.map((l) => l.split('-')[0]);
    const hit = fit.find((l) => mine.includes(l.id)) ?? fit[0];
    if (hit && !tabs.value.some((x) => x.id === hit.id)) return hit;
  }
  return null;
}
/** Fonts for the first of these can also write the others. */
const SAME: Partial<Record<ScriptId, ScriptId[]>> = { ar: [], fas: ['ar'], urd: ['fas', 'ar'], pus: ['fas', 'ar', 'urd'], snd: ['fas', 'ar', 'urd'], ckb: ['fas', 'ar'], ukr: ['cyrl'], srb: ['cyrl'], cyrx: ['cyrl', 'ukr'] };

/** Where the app was opened as a page, the fonts come over the net: they are fetched once, and the page's keeper has them from then on. */
function keepNear(id: string) {
  const l = EVERY_LANG.find((x) => x.id === id);
  if (!l || !navigator.serviceWorker?.controller) return;
  void (async () => { for (const f of fontsFor(tabOf(l))) for (const file of Object.values(f.files)) if (file && !f.custom) await fetch(new URL(`fonts/${file}`, document.baseURI)).catch(() => {}); })();
}
