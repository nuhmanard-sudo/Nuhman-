/** Caption lines as a list: cut in two, joined, and words changed in all of them at once. */
import { clamp, duration, MIN_DUR, uid, type Id, type Mark, type Project, type TextItem } from './model';
import { addLayer, find, move, patch, remove, split } from './ops';
import { keepMarks, wordsOf } from './text/layout';
import type { Cue } from '@/lib/cues';

export const captionsOf = (p: Project): TextItem[] => p.layers.filter((l): l is TextItem => l.kind === 'text' && !!l.cap).sort((a, b) => a.start - b.start);
export const withoutCaptions = (p: Project): Project => ({ ...p, layers: p.layers.filter((l) => !(l.kind === 'text' && l.cap)) });
/** How long the film is without its captions. One without a clip, such as the words of a song over a colour, goes on for as long as its sound, and not only until its title is over. */
export const filmEnd = (p: Project): number => Math.max(duration(withoutCaptions(p)), ...(p.main.length ? [] : p.audio.map((a) => a.start + a.dur)));
/** New lines end with the film at the latest. Text counts for its length, so one that went on would add seconds to it in which there is nothing but that line on black.
 *  Lines out of a file that begin `later` stay where they are: it may be the file of a longer film, of which this is the beginning. */
export function toTheEnd(l: readonly Cue[], p: Project, later = false): Cue[] {
  const end = filmEnd(p);
  return end ? l.map((c) => (later && c.start > end - 0.3 ? c : { ...c, start: Math.max(0, Math.min(c.start, end - 0.3)), end: Math.min(c.end, end) })) : [...l];
}

/** The marks on the words `from`..`to`, counted from the first of them. */
const part = (marks: readonly Mark[] | undefined, from: number, to: number): Mark[] | undefined => {
  const out = marks?.map((m) => ({ ...m, a: Math.max(m.a, from) - from, b: Math.min(m.b, to) - from })).filter((m) => m.b > m.a);
  return out?.length ? out : undefined;
};

/** Cuts a line in two at a letter. The time is shared out by the length of the parts, and both keep look and animation. */
export function splitLine(p: Project, id: Id, at: number): { p: Project; right: Id } | null {
  const i = find(p, id)?.item;
  if (i?.kind !== 'text') return null;
  const l = i.text.slice(0, at).trim(), r = i.text.slice(at).trim(), least = MIN_DUR * 1.1, long = (s: string) => s.length + 2;
  if (!l || !r || i.dur < least * 2) return null;
  const s = split(p, id, i.start + clamp((i.dur * long(l)) / (long(l) + long(r)), least, i.dur - least));
  if (!s) return null;
  const n = wordsOf(i.text).length;
  const q = patch<TextItem>(s.p, id, (x) => ({ ...x, text: l, has: undefined, marks: part(i.marks, 0, wordsOf(l).length), anim: i.anim }));
  return { p: patch<TextItem>(q, s.right, (x) => ({ ...x, text: r, has: undefined, marks: part(i.marks, n - wordsOf(r).length, n), anim: i.anim })), right: s.right };
}

/** Makes one line of two. It lasts until the second one ends. */
export function joinLines(p: Project, a: Id, b: Id): Project {
  const x = find(p, a)?.item, y = find(p, b)?.item;
  if (x?.kind !== 'text' || y?.kind !== 'text') return p;
  const n = wordsOf(x.text).length, marks = [...(x.marks ?? []), ...(y.marks ?? []).map((m) => ({ ...m, a: m.a + n, b: m.b + n }))];
  const q = patch<TextItem>(remove(p, [b]), a, (i) => ({ ...i, has: [...(x.has ?? []), b, ...(y.has ?? [])], text: `${x.text.trim()} ${y.text.trim()}`.trim(), marks: marks.length ? marks : undefined, dur: Math.max(i.start + i.dur, y.start + y.dur) - i.start }));
  return move(q, a, x.start); // another text may stand where it is longer now
}

/**
 * Gives all captions the look, the movement and the place of one of them. The words stay with their line, and so do the colours of single words.
 * `was`: the film before something was changed on that one. Its movement is only handed on when it was that: a line that was cut in two moves in
 * at the first part and out at the second.
 */
export function lookAlike(p: Project, id: Id, was?: Project | null): Project {
  const i = find(p, id)?.item, old = was ? (find(was, id)?.item as TextItem | undefined) : undefined;
  return i?.kind !== 'text' || !i.cap ? p : { ...p, layers: p.layers.map((l) => (l.kind === 'text' && l.cap && l.id !== id ? { ...l, style: i.style, blend: i.blend, karaoke: i.karaoke, anim: old && old.anim === i.anim ? l.anim : i.anim, tf: i.tf } : l)) };
}

/** An empty line with the same look after another one: in the pause that follows, or, where there is none, in the second half of its time. */
export function lineAfter(p: Project, id: Id): { p: Project; id: Id } | null {
  const i = find(p, id)?.item;
  if (i?.kind !== 'text') return null;
  const end = i.start + i.dur, till = captionsOf(p).find((c) => c.id !== id && c.start > i.start + 0.001)?.start ?? Math.max(duration(p), end), free = till - end, half = i.dur / 2;
  if (free < 0.5 && half < MIN_DUR) return null;
  const [start, dur] = free < 0.5 ? [end - half, half] : [end, Math.min(free, 2.5)], line: TextItem = { ...structuredClone(i), id: uid('t'), text: '', has: undefined, marks: undefined, start, dur };
  return { p: addLayer(free < 0.5 ? patch<TextItem>(p, id, (x) => ({ ...x, dur: half })) : p, line), id: line.id };
}

const wanted = (s: string) => new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
export const countWords = (list: readonly TextItem[], what: string): number => (what ? list.reduce((n, i) => n + (i.text.match(wanted(what))?.length ?? 0), 0) : 0);
/** Puts other words in place of some. A line with nothing left in it goes. */
export function replaceWords(p: Project, ids: readonly Id[], what: string, to: string): Project {
  if (!what) return p;
  let q = p;
  for (const id of ids) q = patch<TextItem>(q, id, (i) => { const text = i.text.replace(wanted(what), () => to); return text === i.text ? i : { ...i, text, marks: keepMarks(i.text, text, i.marks) }; });
  return remove(q, ids.filter((id) => { const i = find(q, id)?.item; return i?.kind === 'text' && !i.text.trim(); }));
}
