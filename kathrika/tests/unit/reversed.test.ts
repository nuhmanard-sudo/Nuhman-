/** A clip that runs backwards keeps its cut-out. The film, the networks and the turning round are played here: something walks to the right all the time, and something small behind it. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Shot, Wish } from '@/engine/cut/find';
import { newMedia, newProject, srcTime, type Cut, type MediaItem } from '@/engine/model';
import { insertMain, patch, split } from '@/engine/ops';

interface File { id: string; kind: 'video'; w: number; h: number; dur: number; rev?: { of: string; from: number; to: number } }
const files = vi.hoisted(() => new Map<string, File>());
const W = 64, EACH = 0.1, far = (t: number) => 14 + Math.floor(t * 4), small = (t: number) => 4 + Math.floor(t * 4);
vi.stubGlobal('document', { baseURI: 'http://x/', addEventListener() {} });
vi.mock('@/engine/media/assets', async (real) => ({ ...(await real<object>()), assetOf: (id: string) => files.get(id) }));
/** What happens while a clip is turned round, and while it is looked through. */
const meanwhile = vi.hoisted(() => ({ turning() {}, looking() {} }));
vi.mock('@/engine/media/tools', () => ({ reverseClip: async (of: string, from: number, to: number) => { meanwhile.turning(); files.set('r', { ...files.get(of)!, id: 'r', dur: to - from, rev: { of, from, to } }); return files.get('r'); } }));
vi.mock('@/engine/media/watch', () => ({
  // a picture knows which moment of the first film it shows. What was on from one moment to the next is on between the same two moments when it runs backwards
  look: async (id: string, from: number, to: number, _: number, begin: () => (d: ImageData, t: number) => void | Promise<void>, { stop }: { stop: AbortSignal }) => {
    const { Cancelled } = await import('@/engine/stop'), see = begin(), r = files.get(id)!.rev;
    meanwhile.looking();
    for (let n = Math.floor(from / 0.1 + 1e-6); n * 0.1 < Math.min(to, files.get(id)!.dur - 1e-6); n++) {
      const data = new Uint8ClampedArray(64 * 36 * 4); data[0] = r ? Math.round(r.to / 0.1) - 1 - n : n;
      await see({ data, width: 64, height: 36 } as ImageData, n * 0.1); if (stop.aborted) throw new Cancelled();
    }
  },
}));
vi.mock('@/engine/cut/find', () => ({
  Finder: class {
    way = 'cpu';
    free() {}
    async about() { return 'thing'; }
    async find({ px, w, h }: Shot, { what, taps = [], like }: Wish) {
      const mask = new Uint8Array(w * h), t = px[0] * EACH;
      for (const [a, b] of [[far(t), far(t) + 10], [small(t), small(t) + 4]]) if (what === 'tap' && (taps.some(([x]) => x * w >= a && x * w < b) || like?.mask[(a + b) >> 1])) for (let y = 0; y < h; y++) mask.fill(255, y * w + a, y * w + b);
      return { mask, what, share: mask.filter((v) => v).length / mask.length };
    }
  },
}));
vi.mock('@/ui/state', async () => {
  const { signal, computed } = await import('@preact/signals'), project = signal<{ main: { id: string }[] } | null>(null), sel = signal('');
  return { busy: signal(null), project, sel, selected: computed(() => project.value?.main.find((i) => i.id === sel.value) ?? null), say() {}, edit: (f: (p: unknown) => never) => { project.value = f(project.peek()); }, thePlayer: () => null };
});
const { reverseSel } = await import('@/ui/actions'), { cutAt, cutClip, lacksCut } = await import('@/engine/cut/cut'), { busy, edit, project, sel } = await import('@/ui/state');

const work = (m: MediaItem) => cutClip(m, { on() {}, stop: new AbortController().signal }), clip = () => project.peek()!.main.find((i) => i.id === sel.peek()) as MediaItem;
/** Cut out by taps, looked at all the way, split in the middle; the left or the right half of it is chosen. */
const halves = async (at: NonNullable<Cut['at']>, left: boolean, known = true, id = 'v') => {
  files.set(id, { id, kind: 'video', w: 640, h: 360, dur: 10 });
  const m = newMedia(id, 10, { cut: { what: 'tap', at } });
  if (known) await work(m);
  const s = split(insertMain(newProject(), [m], 0), m.id, 5)!;
  project.value = s.p; sel.value = left ? m.id : s.right;
};
/** What is cut out in the clip, seen from the moment of the first film that is on: `far`, `small`, both, or `-`. */
const line = () => { const m = clip(), r = files.get(m.asset)!.rev; return [0.25, 1.25, 2.55, 3.85, 4.75].map((t) => { const s = srcTime(m, t), o = r ? r.to - s : s, k = cutAt(m, s), is = (x: number) => k && k.v[W * 9 + x] > 127; return `${is(far(o) + 5) ? 'far' : ''}${is(small(o) + 2) ? 'small' : ''}` || '-'; }).join(' '); };
const onFar = (t: number): [number, number, number] => [(far(t) + 5) / W, 0.5, t], onSmall = (t: number): [number, number, number] => [(small(t) + 2) / W, 0.5, t];
beforeEach(() => { files.clear(); Object.assign(meanwhile, { turning() {}, looking() {} }); });
const all = (s: string) => Array(5).fill(s).join(' ');

describe('half of a clip that runs backwards', () => {
  it.each([['left', 8], ['right', 2]])('keeps what was tapped on in the other half (%s)', async (half, t) => {
    await halves([onFar(t)], half === 'left');
    expect(line()).toBe(all('far'));
    await reverseSel();
    const { asset, cut } = clip();
    expect(asset).toBe('r'); for (const [, , s] of cut!.at!) expect(s >= 0 && s <= 5, `${s}`).toBe(true);
    await work(clip());
    expect(line()).toBe(all('far'));
    // and forwards again
    await reverseSel(); await work(clip());
    expect([clip().asset, line()]).toEqual(['v', all('far')]);
  });
  it('keeps everything that was tapped on, wherever that was', async () => {
    await halves([onFar(8), onSmall(6), onFar(1)], true);
    await reverseSel();
    expect(clip().cut!.at![0], 'a tap in this half is only at another time').toEqual([onFar(1)[0], 0.5, 4]);
    expect(await lacksCut(clip())).toBe(true); await work(clip());
    expect(line()).toBe(all('farsmall'));
  });
  it('keeps what was tapped on shortly before, and is found only while it is turned round', async () => {
    const found = () => { meanwhile.looking = () => {}; edit((p) => patch<MediaItem>(p, sel.peek()!, (m) => ({ ...m, cut: { ...m.cut!, at: [...m.cut!.at!, onSmall(3)] } }))); };
    // or a moment later, while something else is still being looked for in this half
    for (const [at, id, turning] of [[onFar(1), 'v', found], [onFar(8), 'late', () => { meanwhile.looking = found; }]] as const) {
      await halves([at], true, id === 'v', id);
      meanwhile.turning = turning;
      await reverseSel(); meanwhile.turning = () => {};
      expect(clip().cut!.at!.map(([, , t]) => t)).toContain(2);
      await work(clip());
      expect(line()).toBe(all('farsmall'));
    }
  });
  it('has what was tapped on in the other half looked for first, when nobody has seen it in this one yet', async () => {
    // one of two, and then the only one. Each film is a new one, of which nothing is known
    for (const [at, is, id] of [[[onFar(1), onSmall(8)], 'farsmall', 'two'], [[onFar(8)], 'far', 'one']] as const) {
      await halves([...at], true, false, id);
      if (at.length > 1) await work({ ...clip(), cut: { what: 'tap', at: [at[0]] } });
      await reverseSel(); await work(clip());
      expect(line()).toBe(all(is));
    }
  });
  it('stays as it is when somebody stops that', async () => {
    await halves([onFar(8)], true, false, 'stopped');
    const was = clip();
    meanwhile.looking = () => busy.peek()!.stop!();
    await reverseSel();
    expect(clip()).toBe(was); expect(busy.peek()).toBeNull();
  });
  it('has what stands out cut out when what was tapped on is not to be found', async () => {
    await halves([[0.99, 0.5, 9]], true, false, 'nobody');
    await reverseSel();
    expect(clip().cut).toMatchObject({ what: 'auto', at: undefined });
  });
});
