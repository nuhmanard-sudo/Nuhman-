/** What somebody wrote for captions is not lost with them, nor what was mended in them. The panel is played: its field, its list, Undo, a file opened by mistake, and the app closed in between. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TextItem } from '@/engine/model';
import { parseCues } from '@/lib/cues';
import { linesOf, mended, opened, passed, typed, used, write, writtenFor, type Written } from '@/ui/lines';

const store = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
beforeEach(() => store.clear());

let ids = 0;
const cap = (text: string) => ({ id: `t${++ids}`, text }) as TextItem;
class Panel {
  list: TextItem[] = []; past: TextItem[][] = []; next: TextItem[][] = []; is!: Written; was: Written | null = null; page = 'write';
  constructor() { this.open(); }
  /** Closed, and opened again. */
  open() { this.is = mended(writtenFor('p'), this.list); this.was = null; this.page = this.list.length && (!this.is.text || this.is.made) ? 'list' : 'write'; return this; }
  keep(w: Written) { this.is = w; this.was = null; write(w); }
  see() { if (this.was) this.is = opened(this.was, this.list); else if (!this.list.length && this.is.aside) this.keep(mended(this.is, this.list)); if (!this.list.length) this.page = 'write'; return this; }
  edit(l: TextItem[]) { this.past.push(this.list); this.next = []; this.list = l; return this.see(); }
  undo() { if (this.past.length) { this.next.push(this.list); this.list = this.past.pop()!; } return this.see(); }
  redo() { if (this.next.length) { this.past.push(this.list); this.list = this.next.pop()!; } return this.see(); }
  type(...l: string[]) { this.keep(typed(this.is, l.join('\n'), this.list)); return this; }
  /** So many lines are tapped in time, or all of them spread. */
  tap(n = 1e9) { const is = this.is; this.edit(linesOf(is.text).slice(0, n).map(cap)); this.keep(used(is, this.list)); this.page = 'list'; return this; }
  /** Lines that have their times with them become captions by these. */
  times() { const is = this.is; this.edit(parseCues(is.text).map((c) => cap(c.text))); this.keep(used(is, this.list, true)); this.page = 'list'; return this; }
  file(...l: string[]) { const is = this.was ?? this.is, before = this.list; this.edit(l.map(cap)); this.keep(passed(is, before)); this.page = 'list'; return this; }
  pencil() { this.was = this.is; this.is = opened(this.is, this.list); this.page = 'write'; return this; }
  back() { this.is = this.was ?? this.is; this.was = null; this.page = 'list'; return this; }
  clear() { this.keep(mended(this.is, this.list)); return this.edit([]); }
  mend(k: number, text: string) { return this.edit(this.list.map((c, n) => (n === k ? { ...c, text } : c))); }
  drop(...k: number[]) { return this.edit(this.list.filter((_, n) => !k.includes(n))); }
  add(k: number, text: string) { return this.edit(this.list.toSpliced(k, 0, cap(text))); }
  /** Cut in two after so many words. */
  split(k: number, n = 1) { const w = this.list[k].text.split(/\s+/); return this.edit(this.list.toSpliced(k, 1, { ...this.list[k], has: undefined, text: w.slice(0, n).join(' ') }, cap(w.slice(n).join(' ')))); }
  join(k: number) { const [a, b] = this.list.slice(k); return this.edit(this.list.toSpliced(k, 2, { ...a, has: [...(a.has ?? []), b.id, ...(b.has ?? [])], text: `${a.text} ${b.text}` })); }
  /** Another one after it that says the same. */
  copy(k: number) { return this.edit(this.list.toSpliced(k + 1, 0, { ...this.list[k], id: `t${++ids}`, has: undefined })); }
  /** A line break after so many words. */
  enter(k: number, n: number) { const w = this.list[k].text.split(/\s+/); return this.mend(k, `${w.slice(0, n).join(' ')}\n${w.slice(n).join(' ')}`); }
}
const SONG = ['Kaattu by Anu', 'mazha peyyum neram', 'puzhayil oru thoni', 'ninte paattu kettu', 'raavil ninavu poothu', 'maanathoru thaaram', 'ente nenjil nee', 'words by Ravi'];
const lines = (p: Panel) => linesOf(p.is.text), said = (l: readonly TextItem[]) => l.map((c) => c.text), all = (more: Record<number, string> = {}) => SONG.map((l, k) => more[k] ?? l);

describe('the pencil shows the captions as they are now', () => {
  it('with words that were mended, and without lines that were deleted', () => {
    const p = new Panel().type(...SONG).tap().mend(2, 'puzhayil oru vanchi').drop(0, 7);
    expect(lines(p.pencil())).toEqual(all({ 2: 'puzhayil oru vanchi' }).slice(1, 7));
    expect(lines(p.back().open().pencil())).toEqual(all({ 2: 'puzhayil oru vanchi' }).slice(1, 7));
    // and new captions are made of these
    p.tap(); expect(said(p.list)).toEqual(all({ 2: 'puzhayil oru vanchi' }).slice(1, 7));
  });
  it('also when every line was put into other words', () => {
    const p = new Panel().type(...SONG).tap(), ml = SONG.map((_, k) => `വരി${k + 1}`);
    ml.forEach((l, k) => p.mend(k, l));
    expect(lines(p.pencil())).toEqual(ml); expect(lines(p.back().clear())).toEqual(ml);
  });
  it('with lines that were cut in two, joined or put between, and with those after them that are not captions yet', () => {
    const p = new Panel().type(...SONG).tap(4).split(1, 1).join(3).add(1, 'a new line');
    expect(lines(p.pencil())).toEqual(['Kaattu by Anu', 'a new line', 'mazha', 'peyyum neram', 'puzhayil oru thoni ninte paattu kettu', ...SONG.slice(4)]);
    expect(lines(p.back().open().pencil())).toEqual(['Kaattu by Anu', 'a new line', 'mazha', 'peyyum neram', 'puzhayil oru thoni ninte paattu kettu', ...SONG.slice(4)]);
  });
  it('and with captions of something else it shows those', () => {
    const p = new Panel().type(...SONG).tap().file('one', 'two').mend(1, 'TWO');
    expect(lines(p.pencil())).toEqual(['one', 'TWO']);
    expect(lines(p.back().open().pencil())).toEqual(['one', 'TWO']);
  });
  it('but not in place of what was written since and is no captions yet: the panel opens with that', () => {
    const p = new Panel().type(...SONG).tap().pencil().type(...SONG, 'one more');
    expect(p.open().page).toBe('write'); expect(lines(p.back().mend(0, 'Kaattu').pencil())).toEqual([...all({ 0: 'Kaattu' }), 'one more']);
    expect(p.type(...all({ 0: 'Kaattu' })).open().page).toBe('list'); // taken out again: the captions are all there is
    p.pencil().type('one', 'two'); expect(p.open().page).toBe('write'); expect(lines(p.back().pencil())).toEqual(['one', 'two']);
  });
});

describe('what was written comes back', () => {
  it('when most of the captions are gone: they were taken away then, not mended, and those that are there stay as they are now, each line in its place', () => {
    const p = new Panel().type(...SONG).tap().mend(4, 'raavil nilavu').split(4).drop(0, 1, 2, 6, 7, 8), now = ['Kaattu by Anu', 'mazha peyyum neram', 'puzhayil oru thoni', 'ninte paattu kettu', 'raavil', 'nilavu', 'maanathoru thaaram', 'ente nenjil nee', 'words by Ravi'];
    expect(said(p.list)).toEqual(['ninte paattu kettu', 'raavil', 'nilavu']);
    expect(lines(p.pencil())).toEqual(now); expect(lines(p.back().open().pencil())).toEqual(now);
    // Undo brings the captions back, and with them their words, once
    p.back().undo(); expect(lines(p.pencil())).toEqual(now); expect(lines(p.back().open().undo().undo().pencil())).toEqual(all());
  });
  it('and two that were joined before are not there twice', () => {
    const p = new Panel().type(...SONG).tap().join(2).drop(3, 4, 5, 6);
    expect(said(p.list)).toEqual(['Kaattu by Anu', 'mazha peyyum neram', 'puzhayil oru thoni ninte paattu kettu']);
    expect(lines(p.pencil())).toEqual(['Kaattu by Anu', 'mazha peyyum neram', 'puzhayil oru thoni ninte paattu kettu', ...SONG.slice(4)]);
  });
  it('as often as it is sung, also behind two that were joined', () => {
    const song = ['oru nalla naal', 'la la la', 'ente veedu', 'la la la', 'ninte veedu', 'la la la', 'veedu'], p = new Panel().type(...song).tap().drop(2, 3, 4, 5, 6);
    expect(lines(p.pencil())).toEqual(song); expect(lines(p.back().open().clear())).toEqual(song);
    p.tap().join(1).join(2).drop(2, 3, 4); expect(said(p.list)).toEqual(['oru nalla naal', 'la la la ente veedu']);
    expect(lines(p.pencil())).toEqual(['oru nalla naal', 'la la la ente veedu', ...song.slice(3)]);
    // also when a line had other words before it was joined. But where it was written behind the other one by hand it is rather there once too often than lost
    const other = () => p.type('ente veedu', 'ninte la la', 'la la', ...song.slice(4)).tap().mend(1, 'ninte oru la la');
    expect(lines(other().join(0).drop(1, 2, 3, 4).pencil())).toEqual(['ente veedu ninte oru la la', 'la la', ...song.slice(4)]);
    expect(lines(other().mend(0, 'ente veedu ninte oru la la').drop(1, 2, 3, 4, 5).pencil())).toEqual(['ente veedu ninte oru la la', 'ninte la la', 'la la', ...song.slice(4)]);
  });
  it('when all that is left was put in between or copied, also where one of the lines was joined to it', () => {
    let p = new Panel().type(...SONG).tap().add(1, 'la la').join(1).drop(0, 2, 3, 4, 5, 6, 7); expect(said(p.list)).toEqual([`la la ${SONG[1]}`]);
    expect(lines(p.pencil())).toEqual(said(p.list)); expect(lines(p.back().open().clear())).toEqual(SONG);
    p = new Panel().type(...SONG).tap().join(0).copy(0).mend(1, 'la la').drop(0, 2, 3, 4, 5, 6, 7); expect(said(p.list)).toEqual(['la la']); expect(lines(p.clear())).toEqual(SONG);
    // the joined one was taken away, and what is there is a copy of it
    p = new Panel().type(...SONG).tap().join(0).copy(0).drop(0, 2, 3, 4, 5, 6, 7); expect(lines(p.clear())).toEqual(SONG);
  });
  it('once, with a line break between two that were joined, by the button or by hand', () => {
    const p = new Panel().type(...SONG).tap(), q = new Panel(); for (const k of [0, 1, 2, 3]) p.join(k).enter(k, 3);
    expect(lines(p.drop(3).pencil())).toEqual(SONG.slice(0, 6)); expect(lines(p.back().clear())).toEqual(SONG.slice(0, 6)); // the last two were deleted by hand
    p.type(...SONG).tap(6).join(0).join(0).enter(0, 3).join(1).join(1).enter(1, 3); expect(said(p.list)).toEqual(['Kaattu by Anu\nmazha peyyum neram puzhayil oru thoni', 'ninte paattu kettu\nraavil ninavu poothu maanathoru thaaram']);
    expect(lines(p.pencil())).toEqual([...said(p.list).join('\n').split('\n'), ...SONG.slice(6)]);
    // a word was taken out of the first line before
    p.type(...SONG.slice(0, 3)).tap().mend(0, 'Kaattu Anu').join(0).join(0); expect(lines(p.pencil())).toEqual(['Kaattu Anu mazha peyyum neram puzhayil oru thoni']);
    // by hand, and then the end of the film goes with the two that are left
    q.type(...SONG).tap(); for (const k of [0, 1, 2]) q.mend(k, `${SONG[2 * k]}\n${SONG[2 * k + 1]}`).drop(k + 1);
    expect(lines(q.drop(3, 4).pencil())).toEqual(SONG);
  });
  it('however often it is asked for, with captions that were cut in two, and when the film was cut once more', () => {
    const p = new Panel().type(...SONG).tap().split(0).split(2).drop(5, 6, 7, 8, 9), now = ['Kaattu', 'by Anu', 'mazha', 'peyyum neram', ...SONG.slice(2)];
    expect(said(p.list)).toEqual(['Kaattu', 'by Anu', 'mazha', 'peyyum neram', 'puzhayil oru thoni']);
    for (let k = 0; k < 3; k++) { expect(lines(p.open()), `${k}`).toEqual(now); expect(lines(p.pencil()), `${k}`).toEqual(now); p.back(); }
    p.drop(4); for (let k = 0; k < 2; k++) expect(lines(p.open()), `${k}`).toEqual(now);
    // with the second part there again the first one is still gone
    p.undo(); for (let k = 0; k < 2; k++) expect(lines(p.open()), `${k}`).toEqual(now);
    p.drop(0, 1, 2, 3); for (let k = 0; k < 2; k++) expect(lines(p.open()), `${k}`).toEqual(SONG); // both parts of a line are gone: it is there as it was written
    expect(lines(p.undo().open())).toEqual(now); expect(lines(p.clear())).toEqual(now); expect(lines(p.undo().undo().open())).toEqual(SONG.toSpliced(0, 2, ...now.slice(0, 4)));
  });
  it('also when more is cut off, and Undo brings only that back', () => {
    const p = new Panel().type(...SONG).tap().drop(3, 4, 5, 6, 7), now = ['Kaattu', 'by', 'Anu', 'mazha', 'peyyum', 'neram', 'puzhayil', 'oru', 'thoni', ...SONG.slice(3)];
    p.clear(); p.undo().split(0).split(1).split(3).split(4).split(6).split(7); expect(lines(p.clear())).toEqual(now);
    p.undo().drop(1, 2, 3, 4, 5, 6, 7, 8); expect(lines(p.clear())).toEqual(now); expect(said(p.undo().undo().list)).toEqual(now.slice(0, 9)); expect(lines(p.open())).toEqual(now);
  });
  it('but not a line that is deleted by hand after that: when Undo has brought the captions back, or others were made', () => {
    const cut = () => new Panel().type(...SONG).tap().drop(3, 4, 5, 6, 7), but = (k: number, l = SONG) => l.toSpliced(k, 1);
    let p = cut(); p.clear(); expect(said(p.undo().undo().list)).toEqual(SONG); expect(lines(p.drop(4).open())).toEqual(but(4)); expect(lines(p.clear())).toEqual(but(4));
    // four lines were joined to one, and most of what is behind it cut off: what was joined never comes back, and is not waited for
    p = new Panel().type(...SONG).tap().join(0).join(0).join(0).drop(2, 3, 4); const now = [SONG.slice(0, 4).join(' '), ...SONG.slice(4)];
    expect(lines(p.clear())).toEqual(now); expect(said(p.undo().undo().list)).toEqual(now); expect(lines(p.drop(1).open())).toEqual(but(1, now));
    p = cut().pencil(); p.type(...all({ 6: 'ente manassil nee' })).back().drop(1); expect(lines(p.open())).toEqual(but(1, all({ 6: 'ente manassil nee' })));
    p = cut().pencil().tap().drop(6); expect(lines(p.open())).toEqual(but(6));
  });
  it('as it was mended, when a file was opened by mistake, with Undo and without', () => {
    const p = new Panel().type(...SONG).tap().mend(1, 'mazha peyyunna neram').file('one', 'two'), want = all({ 1: 'mazha peyyunna neram' });
    expect(lines(p.clear())).toEqual(want);
    p.undo().undo(); expect(said(p.list)).toEqual(want); expect(lines(p.pencil())).toEqual(want); expect(lines(p.back().clear())).toEqual(want);
  });
  it('also those lines that were no captions yet', () => {
    const p = new Panel().type(...SONG).tap(3).join(0).file('one', 'two').undo(), want = ['Kaattu by Anu mazha peyyum neram', ...SONG.slice(2)];
    expect(lines(p.pencil())).toEqual(want);
    p.type(...want.slice(0, -1), 'words by Ravi x'); expect(lines(p.back().open().clear())).toEqual([...want.slice(0, -1), 'words by Ravi x']);
  });
  it('when it took the place of other captions, and Undo brings those back', () => {
    const p = new Panel().file('one', 'two').pencil().type(...SONG).tap().undo();
    expect(lines(p.pencil())).toEqual(['one', 'two']); expect(lines(p.back().open().clear())).toEqual(SONG);
  });
  it('when somebody mends a word of other captions in the field, where nobody saw it', () => {
    for (const end of ['clear', 'undo', 'drop'] as const) {
      const p = new Panel().type(...SONG).file('one', 'two').pencil().type('one', 'two!').type('one', 'two more');
      if (end === 'drop') p.back().drop(0).open().drop(0); else p[end]();
      expect(lines(p.open()), end).toEqual(['one', 'two more', ...SONG]);
      expect(lines(p.tap().clear()), end).toEqual(['one', 'two more', ...SONG]);
    }
  });
  it('but not what somebody has taken out of the field', () => {
    const p = new Panel().type(...SONG).tap().pencil().type('something else');
    expect(lines(p.back().clear())).toEqual(['something else']); expect(lines(p.type('').open())).toEqual([]);
    p.type(...SONG).file('one', 'two').pencil().type(''); expect(lines(p.open().clear())).toEqual(SONG); // only the words of the other captions were taken out here
  });
  it('once, when the lines had their times with them: as they were pasted, or without the times as they were mended', () => {
    const PASTED = ['[ar:Anu]', '[00:01.00]mazha peyyum neram', '[00:03.50]puzhayil oru thoni', '[00:06.00]ninte paattu kettu'], plain = SONG.slice(1, 4), now = plain.with(1, 'puzhayil oru vanchi');
    const p = new Panel().type(...PASTED).times(); expect(said(p.list)).toEqual(plain);
    expect(lines(p.pencil())).toEqual(plain); expect(lines(p.back().open().clear())).toEqual(PASTED);
    expect(lines(p.undo().open().undo())).toEqual(PASTED); expect(p.page).toBe('write');
    // mended in the list, in the field, and with a file opened by mistake
    expect(lines(p.times().mend(1, now[1]).clear())).toEqual(now);
    p.type(...PASTED).times().pencil().type(...now); expect(lines(p.clear())).toEqual(now);
    p.type(...PASTED).times().mend(1, now[1]).file('one', 'two'); expect(lines(p.clear())).toEqual(now); expect(lines(p.undo().undo().pencil())).toEqual(now);
    // those without a time stay as well, and so do lines that waited
    p.back().clear().type(...PASTED, 'words by Ravi').times().mend(1, now[1]); expect(lines(p.clear())).toEqual([...now, 'words by Ravi']);
    p.type(...SONG).tap().file('one', 'two').pencil().type(...PASTED).times(); expect(lines(p.clear())).toEqual([...PASTED, ...SONG]);
    expect(lines(p.undo().mend(1, now[1]).clear())).toEqual([...now, ...SONG]);
    // and what was written since they were captions is not covered by these
    p.type(...PASTED).times().undo().type(...PASTED, 'one more').redo(); expect(lines(p.pencil())).toEqual([...PASTED, 'one more']);
  });
  it('for the last twenty films in which something was written', () => {
    for (let k = 1; k <= 25; k++) write({ of: `film${k}`, text: `line ${k}` });
    write({ of: 'empty', text: ' ' }); write({ of: 'film7', text: 'line 7, once more' });
    expect([1, 5, 6, 7, 25].map((k) => writtenFor(`film${k}`).text)).toEqual(['', '', 'line 6', 'line 7, once more', 'line 25']);
  });
});

/** Numbers by chance, the same ones in every run of the tests. */
const chance = (a: number) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

it('whatever was done with the captions: with a part of the film gone, no word of the song is', () => {
  for (let run = 1; run <= 4000; run++) {
    store.clear(); const r = chance(run), pick = (n: number) => Math.floor(r() * n), did: string[] = [], do1 = (what: string, f: () => unknown) => { did.push(what); f(); };
    const song = Array.from({ length: 6 + pick(8) }, (_, k) => (r() < 0.35 ? ['la la la', 'la la', 'ente ponne'][pick(3)] : `a${k} b${k} c${k}`)), p = new Panel().type(...song).tap(), count = (l: string[]) => { const m = new Map<string, number>(); for (const w of l.join(' ').split(' ')) m.set(w, (m.get(w) ?? 0) + 1); return m; };
    const look = () => { if (r() < 0.4) do1('close', () => p.open()); if (r() < 0.3) do1('pencil', () => p.pencil().back()); };
    // a stretch of the film is left, and with it at least one caption that began as a line, the first time fewer than half of these. Not a cut through a line: its beginning is all that it says then
    const parts = new Set<string>(), cut = (first: boolean) => { const a = pick(p.list.length); let b = a + 1 + pick(p.list.length - a); while (parts.has(p.list[b]?.id)) b++; const l = p.list.slice(a, b), few = (by: string[]) => { const n = by.filter((id) => l.some((c) => c.id === id)).length; return n && (!first || n * 2 < by.filter((id) => !p.list.some((c) => c.has?.includes(id))).length); }; if (l.length === p.list.length || !few(p.is.by!) || !few(writtenFor('p').by!)) return false; do1(`only ${a} to ${a + l.length - 1}`, () => p.edit(l)); look(); return true; };
    for (let n = pick(5); n > 0; n--) { const k = pick(p.list.length), w = p.list[k].text.split(' ').length; if (r() < 0.6) { if (w > 1) { const at = 1 + pick(w - 1); do1(`split ${k} after ${at}`, () => p.split(k, at)); parts.add(p.list[k + 1].id); } } else if (p.list[k + 1]) { do1(`join ${k}`, () => p.join(k)); if (r() < 0.3) do1(`Enter in ${k}`, () => p.enter(k, w)); } look(); }
    if (!cut(true)) continue;
    const twice = r() < 0.6 && cut(false); if (twice && r() < 0.6) { do1('undo', () => p.undo()); look(); if (r() < 0.3) { do1('undo', () => p.undo()); look(); } }
    const now = count([...lines(p.open().pencil()), ...linesOf(p.is.aside ?? '')]); // aside, when all that is left was cut off a line: nobody knows then what it was
    expect([...count(song)].filter(([w, n]) => (now.get(w) ?? 0) < n).map(([w]) => w), `run ${run}: ${song.join(' | ')}: ${did.join('; ')}`).toEqual([]);
  }
});

it('whatever somebody does: a song in which lines repeat is kept like one in which all are different', () => {
  for (let run = 1; run <= 3000; run++) {
    const r = chance(run), pick = (n: number) => Math.floor(r() * n), bare = (s: string) => s.replace(/#\d+#/g, ''), did: string[] = []; let n = 0;
    // two panels in which the same is done, each with its own memory
    const two = [(s: string) => s, bare].map((as) => { store.clear(); return { as, p: new Panel(), kept: new Map<string, string>() }; }), [one] = two;
    const both = (what: string, f: (p: Panel, as: (s: string) => string) => void) => { did.push(what); for (const x of two) { store.clear(); x.kept.forEach((v, k) => store.set(k, v)); f(x.p, x.as); x.kept = new Map(store); } };
    const line = () => `#${++n}#${['aa', 'bb', 'cc', 'aa bb'][pick(4)]}`;
    for (let step = 0; step < 10; step++) {
      const x = r(), y = r(), k = pick(one.p.list.length), now = lines(one.p).length;
      if (x < 0.12) both('undo', (p) => p.undo()); else if (x < 0.15) both('redo', (p) => p.redo()); else if (x < 0.2) both('close', (p) => p.open());
      else if (one.p.page === 'write') {
        if (!now || y < 0.1) { const l = Array.from({ length: 3 + pick(5) }, line); both(`paste ${l.join()}`, (p, as) => p.type(...l.map(as))); } else if (y < 0.3) { const l = line(); both(`type ${l}`, (p, as) => p.type(...lines(p), as(l))); }
        else if (y < 0.65) both('spread', (p) => p.tap()); else if (y < 0.75) { const m = 1 + pick(now); both(`tap ${m}`, (p) => p.tap(m)); } else if (y < 0.85) both('file', (p) => p.file('f1', 'f2')); else if (one.p.list.length) both('back', (p) => p.back());
      } else if (y < 0.15) both(`mend ${k}`, (p) => p.mend(k, `${p.list[k].text}y`)); else if (y < 0.3) both(`delete ${k}`, (p) => p.drop(k));
      else if (y < 0.55) { const l = one.p.list.map((_, q) => q).filter(() => r() < 0.6); if (l.length < one.p.list.length) both(`cut off ${l.join()}`, (p) => p.drop(...l)); } else if (y < 0.65) { const l = line(); both(`add ${l} at ${k}`, (p, as) => p.add(k, as(l))); }
      else if (y < 0.85) both('pencil', (p) => p.pencil()); else if (y < 0.95) both('clear', (p) => p.clear()); else both('file', (p) => p.file('g1', 'g2'));
      expect(lines(two[1].p), `run ${run}: ${did.join('; ')}`).toEqual(lines(one.p).map(bare));
    }
  }
});

it('whatever somebody does: no line that was written is out of reach, unless it was taken out by hand', () => {
  for (let run = 1; run <= 3000; run++) {
    store.clear(); const r = chance(run), pick = (n: number) => Math.floor(r() * n);
    const p = new Panel(), did: string[] = [], there = new Set<string>(), loose = new Set<string>(), over = new Set<string>(), names = (s: string): string[] => s.match(/w\d+/g) ?? []; let n = 0;
    const line = () => { const w = `w${++n} word${pick(3)}`; there.add(`w${n}`); return w; }, say = (s: string) => void did.push(s);
    for (let step = 0; step < 14; step++) {
      const x = r(), k = pick(p.list.length), now = lines(p);
      // a line that was added in the list goes with Undo, and one that was deleted there comes back with it, for as long as there are captions
      if (x < 0.13) { const was = names(said(p.list).join(' ')); if (x < 0.1) { say('undo'); p.undo(); } else { say('redo'); p.redo(); } const is = names(said(p.list).join(' ')); for (const w of was) if (loose.has(w) && !is.includes(w)) there.delete(w); for (const w of is) if (!over.has(w)) there.add(w); }
      else if (x < 0.2) { say('close'); p.open(); }
      else if (p.page === 'write') {
        const y = r();
        if (!now.length || y < 0.1) { say('paste'); for (const w of names(p.is.text)) { there.delete(w); over.add(w); } const at = r() < 0.3; if (at) say('with times'); p.type(...Array.from({ length: 3 + pick(5) }, (_, m) => `${at && r() < 0.9 ? `[00:0${m}.00]` : ''}${line()}`)); }
        else if (y < 0.3) { say('type'); p.type(...now, line()); for (const w of names(p.is.text)) { if (!loose.has(w)) there.add(w); over.delete(w); } } else if (y < 0.4) { say('mend in the field'); const m = pick(now.length); p.type(...now.with(m, `${now[m]}x`)); }
        else if (y < 0.75 && parseCues(p.is.text).length) { say('by their times'); p.times(); } else if (y < 0.65) { say('spread'); p.tap(); } else if (y < 0.75) { say('tap some'); p.tap(1 + pick(now.length)); } else if (y < 0.88) { say('file'); p.file('f1', 'f2', 'f3'); } else if (p.list.length) { say('back'); p.back(); }
      } else {
        const y = r();
        if (y < 0.25) { say('mend'); p.mend(k, `${p.list[k].text}y`); } else if (y < 0.45) { say('delete'); for (const w of names(p.list[k].text)) { there.delete(w); loose.add(w); } p.drop(k); }
        else if (y < 0.55) { if (p.list[k].text.includes(' ')) { say('split'); p.split(k); } } else if (y < 0.65) { if (p.list[k + 1]) { say('join'); p.join(k); } } else if (y < 0.7) { say('add'); const l = line(); loose.add(names(l)[0]); p.add(k, l); }
        else if (y < 0.85) { say('pencil'); p.pencil(); } else if (y < 0.93) { say('clear'); p.clear(); } else { say('file'); p.file('g1', 'g2'); }
      }
      const reach = new Set(names([p.is.text, p.list.length ? p.is.aside : '', p.was?.text, ...[p.list, ...p.past, ...p.next].flatMap(said)].join(' ')));
      expect([...there].filter((w) => !reach.has(w)), `run ${run}: ${did.join(', ')}`).toEqual([]);
    }
  }
});
