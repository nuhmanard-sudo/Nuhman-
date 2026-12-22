/** Writings: which of them a text uses, and which a font can write. The table is shared with tools/build-fonts.py. */
import data from '@/data/scripts.json';

export type ScriptId = keyof typeof data;
/** `re`: its letters. `test`: letters a font must have. `say`: words to show and measure it with. */
interface Script { re: string; test: string; say: string }
export const SCRIPTS: Record<ScriptId, Script> = data;

/** Languages that share their letters: one font should write all of a text in them. The most demanding come first. */
const SHARED: Partial<Record<ScriptId, ScriptId[]>> = { latin: ['viet', 'aze', 'latx', 'west'], cyrl: ['cyrx', 'ukr', 'srb', 'cyrl'], ar: ['snd', 'pus', 'ckb', 'urd', 'fas', 'ar'] };
/** Every phone has letters for these, and fonts for them are large: they come from the phone unless a font is chosen that has them. */
const PHONE = ['kore', 'jpan', 'hans', 'hant'];

const groupOf = (id: ScriptId): ScriptId => (Object.keys(SHARED) as ScriptId[]).find((g) => SHARED[g]!.includes(id)) ?? id;
const GROUPS = new Set((Object.keys(SCRIPTS) as ScriptId[]).filter((id) => id !== 'ml' && id !== 'latin' && !PHONE.includes(id)).map(groupOf));
const TESTS = [...GROUPS].flatMap((group) => (SHARED[group] ?? [group]).map((id) => ({ id, group, re: new RegExp(`[${SCRIPTS[id].re}]`, 'u') })));
const PLAIN = /^[\0-\u00BF\u00D7\u00F7\u0964\u0965\u0D00-\u0D7F\u2000-\u2BFF\u3000-\u303F\uFE00-\uFE0F\u{1F000}-\u{1FBFF}\u{E0020}-\u{E007F}]*$/u;

/** For each writing beyond Malayalam and plain Latin: what a font needs to be able to write. */
export type Needs = ReadonlyMap<ScriptId, readonly ScriptId[]>;
const NONE: Needs = new Map();
export function needsOf(text: string): Needs {
  if (PLAIN.test(text)) return NONE;
  const out = new Map<ScriptId, ScriptId[]>();
  for (const { id, group, re } of TESTS) if (re.test(text)) { const l = out.get(group); if (l) l.push(id); else out.set(group, [id]); }
  return out;
}

const LETTERS = new Map([...GROUPS].map((group) => [group, new RegExp(`[${TESTS.filter((t) => t.group === group).map((t) => SCRIPTS[t.id].re).join('')}]`, 'u')]));
/** The one of these writings that a word is in. */
export function groupIn(word: string, needs: Needs): ScriptId | undefined {
  let accents: ScriptId | undefined;
  for (const g of needs.keys()) if (LETTERS.get(g)!.test(word)) { if (g !== 'latin') return g; accents = g; }
  return accents;
}

/** The writings in which a font with these letters can be used. */
export const writable = (has: (code: number) => boolean, share = 1): ScriptId[] =>
  (Object.keys(SCRIPTS) as ScriptId[]).filter((id) => { const l = [...SCRIPTS[id].test]; return l.filter((c) => has(c.codePointAt(0)!)).length >= l.length * share; });
