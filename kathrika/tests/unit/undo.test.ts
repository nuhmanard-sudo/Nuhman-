import { beforeEach, describe, expect, it, vi } from 'vitest';
import { newMedia, newProject, newText, type TextItem } from '@/engine/model';
import { addLayer, insertMain, patch, remove } from '@/engine/ops';
import { canRedo, canUndo, edit, project, redo, seal, undo } from '@/ui/state';

const texts = () => project.value!.layers.map((l) => (l as TextItem).text);
const write = (id: string, text: string) => edit((p) => patch<TextItem>(p, id, (i) => ({ ...i, text })), 'write' + id);

describe('going back and forward', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('window', globalThis); /* so that nothing is written down meanwhile */ while (canUndo.value) undo(); project.value = insertMain(newProject(), [newMedia('color:#2fa36b', 3)], 0); });
  it('does not bring back a new text that nobody has written anything into', () => {
    edit((p) => addLayer(p, newText('', 1, 2)));
    undo();
    expect([texts(), canRedo.value]).toEqual([[], false]);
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
  it('goes through everything else step by step', () => {
    const a = newText('A', 0, 1), b = newText('B', 1, 1);
    edit((p) => addLayer(p, a)); edit((p) => addLayer(p, b)); write(b.id, ''); seal(); write(b.id, 'C'); seal(); edit((p) => remove(p, [a.id]));
    const seen = [['A', 'C'], ['A', ''], ['A', 'B'], ['A'], []];
    for (const s of seen) { undo(); expect(texts()).toEqual(s); }
    for (const s of [...seen.slice(0, -1).reverse(), ['C']]) { redo(); expect(texts()).toEqual(s); }
    expect(canRedo.value).toBe(false);
  });
});
