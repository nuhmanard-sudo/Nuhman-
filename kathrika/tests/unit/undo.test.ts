import { beforeEach, describe, expect, it, vi } from 'vitest';
import { collageOf, STILL, tidy } from '@/engine/collage';
import { newMedia, newProject, newText, type Id, type Project, type TextItem } from '@/engine/model';
import { addLayer, combine, copyOut, duplicateAll, insertMain, pasteIn, patch, remove, split, splitAll, uncombine } from '@/engine/ops';
import { addTitle, setCaptions } from '@/ui/actions';
import { canRedo, canUndo, edit, project, redo, revert, seal, sel, selected, states, undo } from '@/ui/state';

const texts = () => project.value!.layers.map((l) => (l as TextItem).text);
const write = (id: string, text: string) => edit((p) => patch<TextItem>(p, id, (i) => ({ ...i, text })), 'write' + id);

describe('going back and forward', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('window', globalThis); /* so that nothing is written down meanwhile */ while (canUndo.value) undo(); project.value = insertMain(newProject(), [newMedia('color:#2fa36b', 3)], 0); });
  it('does not bring back a new text that nobody has written anything into', () => {
    edit((p) => addLayer(p, newText('', 1, 2)));
    undo();
    expect([texts(), canRedo.value]).toEqual([[], false]);
  });
  it('does not do so in a photo or a collage either, where every change makes all layers anew', () => {
    const pics = ['a', 'b'].map((id) => newMedia('color:#2fa36b', STILL, { id }));
    for (const p of [{ ...insertMain(newProject(), pics.slice(0, 1), 0), photo: true }, { ...newProject(), photo: true, ...collageOf(pics) }]) {
      project.value = tidy(p); edit((q) => addLayer(q, newText('one', 1.5, 1.5)));
      edit((q) => addLayer(q, newText('', 1.5, 1.5)));
      undo();
      expect([texts().filter((x) => x !== undefined), canRedo.value]).toEqual([['one'], false]); // the pictures of a collage are layers as well
    }
  });
  it('brings a new text back with its words, also when its look was chosen before them', () => {
    const i = newText('', 1, 2);
    edit((p) => addLayer(p, i)); edit((p) => patch<TextItem>(p, i.id, (x) => ({ ...x, blend: 'screen' }))); write(i.id, 'Hap'); write(i.id, 'Happy Onam'); seal();
    undo(); undo(); undo();
    expect(texts()).toEqual([]);
    redo();
    expect([texts(), canRedo.value]).toEqual([['Happy Onam'], false]);
    undo();
    expect(texts()).toEqual([]);
  });
  // a title often keeps one of its lines empty, and a copy of it brings a new empty text along
  for (const [what, f] of [
    ['duplicated', (p, ids) => duplicateAll(p, ids).p], ['pasted', (p, ids) => pasteIn(p, copyOut(p, ids), 5).p], ['cut at the line', (p) => splitAll(p, 2)],
    ['put into one clip and taken out again', (p, ids) => { const c = combine(p, ids)!; return uncombine(c.p, c.id)!.p; }],
  ] as [string, (p: Project, ids: Id[]) => Project][]) it(`loses nothing that came after a title with an empty line was ${what}`, () => {
    addTitle('big-two');
    const ids = project.value!.layers.map((l) => l.id);
    write(ids[0], ''); seal(); edit((p) => f(p, ids));
    for (const name of ['a', 'b', 'c']) edit((p) => ({ ...p, name }));
    const end = project.value!; let n = 0;
    while (canUndo.value) { undo(); n++; }
    while (canRedo.value) { redo(); n--; }
    expect(n).toBe(0);
    expect(project.value).toBe(end);
  });
  it('chooses the title that is there again, so that the next one from the list comes in its place and not on top of it', () => {
    // what a tap on a title in the open list does (titles.tsx)
    const tap = (id: string) => { const g = selected.peek()?.group; addTitle(id, project.peek()!.layers.some((l) => l.title && l.group === g) ? g : undefined); }, there = () => [...new Set(project.peek()!.layers.map((l) => `${l.title} ${l.group}`))];
    tap('big-two'); const [one] = there(); tap('low-handle'); const [two] = there(); undo(); expect(there()).toEqual([one]); expect(selected.peek()).toMatchObject({ kind: 'text', title: 'big-two' });
    redo(); expect(there()).toEqual([two]); expect(selected.peek()?.title).toBe('low-handle'); undo(); tap('low-handle'); expect(there()).toEqual([two]); tap('big-two'); undo(); undo(); tap('info-list'); expect(there().length).toBe(1);
    // the first one is gone with Undo, and one line that was cut is whole again: nothing is chosen then, as before
    undo(); undo(); expect([there(), sel.peek()]).toEqual([[], null]);
    tap('big-two'); const id = sel.peek()!; edit((p) => { const s = split(p, id, 1)!; sel.value = s.right; return s.p; }); undo(); expect(sel.peek()).toBe(null);
  });
  it('keeps what else was done while a new text had no words yet', () => {
    edit((p) => addLayer(p, newText('', 1, 2))); edit((p) => ({ ...p, name: 'Onam' }));
    undo(); undo(); redo();
    expect(project.value!.name).toBe('Onam');
  });
  it('knows after a gesture that was called off what could be done again before it', () => {
    const a = newText('A', 0, 1);
    edit((p) => addLayer(p, a)); edit((p) => remove(p, [a.id])); undo();
    const was = project.value;
    write(a.id, 'B'); write(a.id, 'C');
    expect([canRedo.value, states().some((p) => !p.layers.length && p !== was)]).toEqual([false, true]); // its files are still needed
    revert();
    expect([project.value === was, canRedo.value]).toEqual([true, true]);
    redo();
    expect(texts()).toEqual([]);
  });
  it('takes lines that were put between the captions away in one step, with the room that was made for them', () => {
    const caps = () => project.value!.layers.filter((l) => l.kind === 'text' && l.cap).sort((a, b) => a.start - b.start).map((l) => [(l as TextItem).text, +l.start.toFixed(2), +(l.start + l.dur).toFixed(2)]);
    setCaptions([{ start: 0, end: 1, text: 'one' }, { start: 1, end: 2, text: 'two' }]); const one = project.value!.layers[0]; write(one.id, 'mended'); seal();
    setCaptions([{ start: 0.6, end: 1.4, text: 'more' }, { start: 2.2, end: 2.8, text: 'end' }], true);
    expect(caps()).toEqual([['mended', 0, 0.6], ['more', 0.6, 1], ['two', 1, 2], ['end', 2.2, 2.8]]);
    undo(); expect(caps()).toEqual([['mended', 0, 1], ['two', 1, 2]]);
    // the song under an hour of talk: as long as it takes to put in the lines alone, and not a thousand times over
    const many = (at: number, what: string) => Array.from({ length: 1000 }, (_, k) => ({ start: k * 2.4 + at, end: (k + 1) * 2.4 + at, text: `${what} ${k}` })); let t = performance.now();
    setCaptions(many(0, 'said')); seal(); const alone = performance.now() - t; t = performance.now();
    setCaptions(many(1, 'sung'), true); expect(performance.now() - t).toBeLessThan(800 + 20 * alone);
    expect([caps().length, ...caps().slice(0, 3)]).toEqual([2000, ['said 0', 0, 1], ['sung 0', 1, 2.4], ['said 1', 2.4, 3.4]]);
  });
  it('goes through everything else step by step', () => {
    const a = newText('A', 0, 1), b = newText('B', 1, 1);
    edit((p) => addLayer(p, a)); edit((p) => addLayer(p, b)); write(b.id, ''); seal(); write(b.id, 'C'); seal(); edit((p) => remove(p, [a.id]));
    const seen = [['A', 'C'], ['A', ''], ['A', 'B'], ['A'], []];
    for (const s of seen) { undo(); expect(texts()).toEqual(s); }
    for (const s of [...seen.slice(0, -1).reverse(), ['C']]) { redo(); expect(texts()).toEqual(s); }
    expect(canRedo.value).toBe(false);
  });
});
