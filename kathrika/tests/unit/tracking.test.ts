/** Things that move along with something in the picture. What finds it there is played: it walks to the right and up, and is behind something from 2 to 3 s and from 4 to 4.5 s. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { areaMask, maskAt, newFx, newMedia, newProject, newText, tfAt, type FxItem, type TextItem } from '@/engine/model';
import { addLayer, insertMain, patch, split } from '@/engine/ops';

const thing = (t: number) => ({ x: -0.3 + 0.1 * t, y: 0.05 - 0.03 * t }), HIDDEN = [[2, 3], [4, 4.5]], size = (t: number) => 1 + t / 10;
vi.stubGlobal('document', { baseURI: 'http://x/', addEventListener() {} });
vi.mock('@/engine/export/export', () => ({ exportFrame: async () => null }));
vi.mock('@/engine/media/follow', () => ({
  // wherever the frame is put, that place is followed; sizes count from the first picture
  followOn: async (_p: unknown, _hide: unknown, box: { x: number; y: number }, from: number, to: number) => {
    const steps: { t: number; x: number; y: number; k: number }[] = [], end = HIDDEN.map(([a]) => a).find((a) => a > from) ?? to;
    for (let t = from; t < end; t += 1 / 30) steps.push({ t, x: thing(t).x + box.x - thing(from).x, y: thing(t).y + box.y - thing(from).y, k: size(t) / size(from) });
    return { steps, lost: end < to };
  },
}));
const line = vi.hoisted(() => ({ at: 0 }));
vi.mock('@/ui/state', async () => {
  const { signal, computed } = await import('@preact/signals'), project = signal<{ layers: { id: string }[] } | null>(null), sel = signal('');
  return { busy: signal(null), project, sel, selected: computed(() => project.value?.layers.find((i) => i.id === sel.value) ?? null), panel: signal(null), now: () => line.at, say() {}, enter() {}, edit: (f: (p: unknown) => never) => { project.value = f(project.peek()); }, thePlayer: () => ({ pause() {}, async play() {}, seek: (t: number) => { line.at = t; }, until: 0 }) };
});
const { target, trackSel } = await import('@/ui/jobs'), { project, sel } = await import('@/ui/state');

const area = (): FxItem => newFx('pixelate', 0, 6, { id: 'i', fx: { id: 'pixelate', amt: 0.8, a: 1, speed: 1 }, mask: { ...areaMask(newProject(), 'rect'), ...thing(0), w: 0.15, h: 0.25 } });
const text = (): TextItem => newText('name', 0, 6, { id: 'i', tf: { ...thing(0), y: thing(0).y - 0.2, scale: 1, rot: 0, opacity: 1 } });
/** How far the item is from the thing at time `t`. */
const off = (t: number) => { const i = project.peek()!.layers.find((l) => l.start <= t && t < l.start + l.dur) as FxItem | TextItem, q = i.kind === 'text' ? tfAt(i, t - i.start) : maskAt(i, t - i.start)!; return [q.x - thing(t).x, q.y - thing(t).y]; };
/** The frame is put on the thing, and it is followed from there. */
const follow = async (from: number, resize = false, frame = thing(from)) => { line.at = from; target.value = { ...frame, w: 0.15, h: 0.25 }; await trackSel(resize); };
const near = (t: number, x: number, y: number) => { const [a, b] = off(t); expect(a, `beside it at ${t} s`).toBeCloseTo(x, 2); expect(b, `above it at ${t} s`).toBeCloseTo(y, 2); };
beforeEach(() => { sel.value = 'i'; });

describe('what follows a thing that gets lost and is found again', () => {
  it.each([['an area that hides it', area, 0], ['a name above it', text, -0.2]] as const)('%s keeps its distance, each time', async (_, item, y) => {
    project.value = addLayer(insertMain(newProject(), [newMedia('v', 6)], 0), item());
    await follow(0); for (const t of [0, 1, 1.9]) near(t, 0, y);
    await follow(3); for (const t of [1, 3, 3.9]) near(t, 0, y);
    await follow(4.5); for (const t of [1, 3.5, 4.6, 5.9]) near(t, 0, y);
  });
  it('and one that grows with it keeps it in the size it has by then', async () => {
    project.value = addLayer(insertMain(newProject(), [newMedia('v', 6)], 0), text());
    await follow(0, true); near(1.9, 0, -0.2 * size(1.9));
    await follow(3, true); near(3, 0, -0.2 * size(59 / 30)); near(3.9, 0, -0.2 * size(59 / 30) * (size(3.9) / size(3)));
  });
  it('also when what is left of it was cut off meanwhile', async () => {
    project.value = addLayer(insertMain(newProject(), [newMedia('v', 6)], 0), area());
    await follow(0);
    const s = split(project.peek()!, 'i', 2.5)!; project.value = s.p; sel.value = s.right;
    await follow(3); for (const t of [3.1, 3.9]) near(t, 0, 0);
  });
  it('but one that was put somewhere else by hand has its distance from there', async () => {
    project.value = addLayer(insertMain(newProject(), [newMedia('v', 6)], 0), text());
    await follow(0);
    project.value = patch<TextItem>(project.peek()!, 'i', (i) => ({ ...i, kf: undefined, tf: { ...i.tf, x: thing(3).x + 0.1, y: thing(3).y + 0.1 } }));
    await follow(3); for (const t of [3, 3.9]) near(t, 0.1, 0.1);
  });
  it('and an area with the frame around itself stays on what is under it', async () => {
    project.value = addLayer(insertMain(newProject(), [newMedia('v', 6)], 0), area());
    await follow(0, false, { x: thing(0).x + 0.2, y: thing(0).y }); // something beside it that moves the same way
    const { x, y } = maskAt(project.peek()!.layers[0] as FxItem, 3)!;
    await follow(3, false, { x, y }); near(3, x - thing(3).x, y - thing(3).y); near(3.9, x - thing(3).x, y - thing(3).y);
  });
});
