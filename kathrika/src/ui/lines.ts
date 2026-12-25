/**
 * Lines of lyrics and captions as somebody wrote them, those of the last twenty projects. They outlast the captions made of them, the panel, and the app too:
 * a phone may close it while somebody looks for the words of a song in another one.
 */
import type { Id, TextItem } from '@/engine/model';
import { untimed } from '@/lib/cues';

/**
 * `made`: since they were written, captions were made. `by`: which one each line became, from the first line on. The others are still to be used, and all come back when the captions are taken away.
 * `gone`: those of them that were taken away, together as they went, since most of all were: with a part of the film, for example. Their lines stay, until they are there again.
 * `aside`: lines that waited while the words of other captions were in the field. They are there again when the captions are not.
 * `timed`: the lines had their times with them. This is what they said without those when they became captions. `text` has them as they were pasted, until a word of them is mended.
 */
export interface Written { of: Id; text: string; made?: boolean; by?: Id[]; gone?: Id[][]; aside?: string; timed?: string }
type Captions = readonly TextItem[];

const KEY = 'kathrika.lines';
const all = (): Written[] => { try { return [JSON.parse(localStorage.getItem(KEY) ?? '[]')].flat().filter((w) => typeof w?.text === 'string'); } catch { return []; } };
export const writtenFor = (of: Id): Written => all().find((w) => w.of === of) ?? { of, text: '' };
export function write(w: Written) {
  try { localStorage.setItem(KEY, JSON.stringify([...(w.text.trim() || w.aside ? [w] : []), ...all().filter((x) => x.of !== w.of)].slice(0, 20))); } catch { /* they last as long as the panel then */ }
}

export const linesOf = (s: string) => s.split('\n').map((l) => l.trim()).filter(Boolean);
const rowsOf = (list: Captions) => list.flatMap((c) => linesOf(c.text).map((text) => ({ id: c.id, text })));
const idsOf = (rows: { id: Id }[]) => rows.map((r) => r.id), textOf = (rows: { text: string }[]) => rows.map((r) => r.text).join('\n');
const both = (w: Written) => [w.text, w.aside].filter(Boolean).join('\n');

/**
 * The lines as they are now: those that became captions as they have been mended since, and the others after them. A caption that is gone was not wanted. But where more than half are gone,
 * they were taken away, with a part of the film for example: then their lines are there as they were written.
 */
export function mended(w: Written, list: Captions): Written {
  if (!list.length && w.aside) return { ...w, text: both(w), aside: undefined, timed: w.timed && `${w.timed}\n${w.aside}` };
  if (w.timed) { const now = bare(w, list); return now.text === w.timed ? w : now; }
  const by = w.by ?? [], l = linesOf(w.text), rows = rowsOf(list), says = new Set(idsOf(rows)), joined = new Set(list.flatMap((c) => (says.has(c.id) ? c.has ?? [] : [])).filter((id) => !says.has(id))), there = new Set([...says, ...joined]), mine = new Set(by), words = (s = '') => s.trim().split(/\s+/);
  if (!by.some((id) => there.has(id))) return w;
  // this is kept: asked once more, by the pencil or by Clear, a line that has come back would count as one that is there, and so would both parts of a caption that was cut in two
  const off = (of: Id[]) => of.filter((id) => !there.has(id)), most = (of: Id[]) => off(of).length * 2 > of.filter((id) => !joined.has(id)).length;
  const still = (w.gone ?? []).filter(most), known = new Set(still.flat()), rest = by.filter((id) => !known.has(id)), gone = still.length || most(rest) ? [...still, off(rest)] : [], back = new Set<Id>();
  if (gone.length) {
    const all = new Map(list.map((c) => [c.id, words(c.text)])), own = new Map<Id, number>(); by.forEach((id, k) => own.set(id, (own.get(id) ?? 0) + words(l[k]).length));
    let at = 0, more = ' '; // where a line would come back, and what the caption before it says after its own: the next ones may have been joined to it, or written there by hand. Not a line that is only sung again
    by.forEach((id, k) => {
      const line = ` ${words(l[k]).join(' ')} `, n = more.indexOf(line);
      if (says.has(id)) { while (rows.slice(at).some((r) => r.id === id)) at++; more = ` ${all.get(id)!.slice(own.get(id)).join(' ')} `; return; }
      more = n < 0 ? ' ' : more.slice(n + line.length - 1);
      if (n >= 0 || joined.has(id)) return;
      while (rows[at] && !mine.has(rows[at].id)) at++; // after what was cut off the one before it, or written behind it
      rows.splice(at++, 0, { id, text: l[k] }); back.add(id);
    });
  }
  return { ...w, text: [...rows.map((r) => r.text), ...l.slice(by.length)].join('\n'), by: idsOf(rows), gone: gone.length ? gone.map((g) => g.filter((id) => back.has(id))) : undefined };
}
/** The same for lines that were pasted with their times, and without these. */
const bare = (w: Written, list: Captions): Written => mended({ ...w, text: w.timed!, timed: undefined }, list);
/** What the pencil puts into the field: the lines as they are now. But when the captions were made of something else since, a file or what was heard, it is the words of those, and the lines wait aside. */
export function opened(w: Written, list: Captions): Written {
  const rows = rowsOf(list);
  if (!rows.length || (w.text && !(w.made && !rows.some((r) => w.by?.includes(r.id))))) return rows.length && w.timed ? bare(w, list) : mended(w, list);
  return { of: w.of, text: textOf(rows), by: idsOf(rows), made: true, aside: both(w) || undefined };
}
/** The field says `text` now, beside these captions. */
export function typed(w: Written, text: string, list: Captions): Written {
  const rows = rowsOf(list), l = linesOf(text), n = rows.every((r, k) => r.text === l[k]) ? rows.length : 0;
  return { ...w, text, by: idsOf(rows.slice(0, n)), made: !!n && n === l.length, gone: undefined, timed: undefined };
}
/** These captions were made of the first lines in the field, or of those in it that have their `times` with them. */
export const used = (w: Written, list: Captions, times = false): Written => ({ ...w, by: idsOf(rowsOf(list)), made: true, gone: undefined, timed: times ? [textOf(rowsOf(list)), ...untimed(w.text)].join('\n') : undefined });
/** Captions were made of something else, in place of those that were there `before`. Undo may bring those back. */
export const passed = (w: Written, before: Captions): Written => ({ ...mended(w, before), made: true });
