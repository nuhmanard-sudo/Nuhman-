/** Backgrounds that are taken away while the editing goes on: what is asked for, what changes meanwhile, and what is still there the next day. The film, the networks, the storage and the editor are played. */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Shot, Wish } from '@/engine/cut/find';
import type { Cut, MediaItem, Project } from '@/engine/model';

const play = vi.hoisted(() => ({ kept: new Map<string, unknown>(), /** Pictures in which something was looked for. */ asked: 0, /** What it was in each of them. */ kinds: [] as string[], /** Something is being looked at, and there is no answer yet. */ wait: null as Promise<void> | null, /** A finger drags something in the timeline. */ finger: null as null | Promise<void>, /** In these files nothing stands out. */ dull: '', said: [] as string[], /** Seconds in which there is nothing at all. */ empty: [0, 0], /** Films that are others turned round. */ turned: {} as Record<string, { of: string; from: number; to: number }> }));
const paper = (width = 0, height = 0) => ({ width, height, getContext: () => ({ drawImage() {}, fillRect() {}, clearRect() {}, getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }) }) });
vi.stubGlobal('document', { baseURI: 'http://x/', addEventListener() {}, createElement: () => paper() }); vi.stubGlobal('addEventListener', () => {}); vi.stubGlobal('OffscreenCanvas', paper);
vi.mock('@/lib/db', async (real) => ({ ...(await real<object>()), db: { get: async (_: string, k: string) => play.kept.get(k), keys: async () => [...play.kept.keys()], del: async (_: string, k: string) => void play.kept.delete(k), spare: async (_: string, k: string, v: unknown) => void play.kept.set(k, v) } }));
vi.mock('@/engine/media/assets', async (real) => ({ ...(await real<object>()), ensureBitmap: async () => paper(32, 18), bitmapOf: () => ({ src: {}, w: 32, h: 18 }), assetOf: (id: string) => (id.startsWith('photo') ? { id, kind: 'image', w: 32, h: 18, dur: 0 } : { id, kind: 'video', w: 32, h: 18, dur: 30, rev: play.turned[id] }) }));
vi.mock('@/engine/media/watch', async (real) => ({
  ...(await real<object>()),
  look: async (_: string, from: number, to: number, _side: number, begin: () => (d: ImageData, t: number) => void | Promise<void>, { stop }: { stop: AbortSignal }) => {
    const { Cancelled } = await import('@/engine/stop'), see = begin();
    for (let n = Math.floor(from * 5 + 1e-6); n / 5 < to; n++) { await see({ data: new Uint8ClampedArray(32 * 18 * 4).fill(n, 0, 1), width: 32, height: 18 } as ImageData, n / 5); if (stop.aborted) throw new Cancelled(); }
  },
}));
vi.mock('@/engine/cut/find', () => ({
  Finder: class {
    way = 'cpu';
    free() {}
    async about() { return 'thing'; }
    async find({ px, w, h }: Shot, { what, taps = [], like }: Wish) {
      play.asked++; play.kinds.push(what); await play.wait;
      const there = what !== play.dull && !(px[0] / 5 >= play.empty[0] && px[0] / 5 < play.empty[1]) && (what !== 'tap' || taps.length > 0 || !!like?.mask[0]);
      return { mask: new Uint8Array(w * h).fill(there ? 255 : 0), what, share: there ? 0.3 : 0 };
    }
  },
}));
vi.mock('@/ui/state', async () => {
  const { signal, computed } = await import('@preact/signals'), project = signal<Project | null>(null), sel = signal<string | null>(null), levels = signal<{ host: Project }[]>([]);
  return { project, sel, selected: computed(() => project.value?.main.find((i) => i.id === sel.value) ?? null), levels, whole: () => levels.peek()[0]?.host ?? project.peek(), panel: signal(null), now: () => 0, keepSoon() {}, lit() {}, setCoverMaker() {}, say: (s: string) => void play.said.push(s), calm: async () => { await play.finger; }, edit: (f: (p: Project) => Project) => { project.value = f(project.peek()!); }, thePlayer: () => null };
});

let S: typeof import('@/ui/state'), W: typeof import('@/ui/cutting'), P: typeof import('@/ui/panels/cutout'), C: typeof import('@/engine/cut/cut'), O: typeof import('@/engine/ops'), M: typeof import('@/engine/model');
/** The app starts anew: only what was stored is left. */
const start = async () => {
  vi.resetModules();
  [S, W, P, C, O, M] = await Promise.all([import('@/ui/state'), import('@/ui/cutting'), import('@/ui/panels/cutout'), import('@/engine/cut/cut'), import('@/engine/ops'), import('@/engine/model')]);
  W.cutRules(() => '');
};
/** Every test has a file of its own, of which nothing is known. */
let file = 0;
const open = (...clips: Partial<MediaItem>[]) => { file++; S.project.value = O.insertMain(M.newProject(), clips.map((c, k) => M.newMedia(`x${file}`, 2, { id: `c${k}`, ...c })), 0); };
const clip = (k = 0) => S.project.peek()!.main[k], set = (d: Partial<Cut> | undefined, k = 0) => S.edit((p) => O.patch<MediaItem>(p, `c${k}`, (i) => ({ ...i, cut: d && { ...i.cut!, ...d } })));
/** Nothing is found until the test says so. */
const hold = () => { let go!: () => void; play.wait = new Promise((r) => { go = () => { play.wait = null; r(); }; }); return go; };
const soon = (f: () => void) => vi.waitFor(f, { interval: 4, timeout: 3000 });
/** Until something is being looked at. */
const looking = async (n = play.asked) => { await soon(() => expect(play.asked).toBeGreaterThan(n)); };
const still = async (ms = 60) => { await new Promise((r) => setTimeout(r, ms)); };
beforeAll(start);
beforeEach(() => { S.levels.value = []; S.project.value = null; S.sel.value = null; play.asked = 0; play.kinds = []; play.wait = null; play.dull = ''; play.empty = [0, 0]; play.said = []; W.tapping.value = true; });

describe('what somebody does while something is looked for', () => {
  const BLUR: Cut['back'] = { how: 'blur', amt: 0.4 };
  it('stays when it was found', async () => {
    open({ cut: { what: 'auto' } });
    const go = hold();
    W.askCut(clip(), 'thing'); await looking(0);
    set({ back: BLUR });
    go(); await soon(() => expect(W.asked.value).toBe(null));
    expect(clip().cut).toEqual({ what: 'thing', back: BLUR });
  });
  it('stays when what was tapped on was found', async () => {
    open({ cut: { what: 'auto', grow: 5 } });
    const go = hold();
    P.tapOn('c0', 0.5, 0.5, 1, 0, 0); await looking(0);
    set({ back: BLUR, grow: undefined });
    go(); await soon(() => expect(W.spots.value).toEqual([]));
    expect(clip().cut).toEqual({ what: 'tap', at: [[0.5, 0.5, 1]], back: BLUR });
  });
  it.each([['no cut-out any more', () => { W.takeBack('c0'); set(undefined); }, undefined], ['another kind', () => W.askCut(clip(), 'people'), { what: 'people' }], ['the points gone', () => { W.takeBack('c0'); set({ at: [] }); }, { what: 'tap', at: [] }]])('counts more than a tap: %s', async (_, then, is) => {
    open({ cut: { what: 'tap', at: [[0.2, 0.5, 1]] } });
    const go = hold();
    P.tapOn('c0', 0.5, 0.5, 1, 0, 0); P.tapOn('c0', 0.6, 0.5, 1, 0, 0); await looking(0);
    then();
    expect(W.spots.value).toEqual([]);
    go(); await soon(() => expect(W.asked.value).toBe(null)); await still();
    expect(clip().cut).toEqual(is); expect(play.said).toEqual([]);
  });
  it('is not thrown out again: what was found waits until a finger that drags something in the timeline has let go', async () => {
    const drag = () => { let off!: () => void; play.finger = new Promise((r) => { off = () => { play.finger = null; r(); }; }); return off; }, first = [[0.2, 0.5, 0.4]];
    open({}, {}, { cut: { what: 'tap', at: [[0.2, 0.5, 0.4], [0.6, 0.5, 1.2]] } }); let off = drag();
    W.askCut(clip(), 'thing'); await looking(0); await still(); expect(clip().cut).toBe(undefined);
    off(); await soon(() => expect(clip().cut).toEqual({ what: 'thing' })); await soon(() => expect(W.asked.value).toBe(null));
    off = drag(); P.tapOn('c1', 0.5, 0.5, 1, 0, 0); P.untap('c2', [0.6, 0.5, 1.2]); await still(); expect([clip(1).cut, clip(2).cut!.at!.length]).toEqual([undefined, 2]);
    off(); await soon(() => expect([clip(1).cut?.at, clip(2).cut?.at]).toEqual([[[0.5, 0.5, 1]], first])); await soon(() => expect(W.spots.value).toEqual([]));
  });
  it('does not lose a tap when the panel is closed or another clip is chosen', async () => {
    open({}, {});
    const go = hold();
    P.tapOn('c0', 0.5, 0.5, 1, 0, 0); P.tapOn('c0', 0.6, 0.5, 1.5, 0, 0); await looking(0);
    W.tapping.value = false; S.sel.value = 'c1'; P.tapOn('c1', 0.7, 0.5, 1, 0, 0); W.takeBack('c1');
    go(); await soon(() => expect(W.spots.value).toEqual([]));
    expect([clip().cut?.at, clip(1).cut]).toEqual([[[0.5, 0.5, 1], [0.6, 0.5, 1.5]], undefined]);
  });
  it('leaves a tap out that was meant for another film: the clip was turned round or replaced meanwhile', async () => {
    open({});
    const go = hold();
    P.tapOn('c0', 0.5, 0.5, 1, 0, 0); await looking(0);
    S.edit((p) => O.patch<MediaItem>(p, 'c0', (i) => ({ ...i, asset: 'another' })));
    go(); await soon(() => expect(W.spots.value).toEqual([]));
    expect([clip().cut, play.said]).toEqual([undefined, []]);
  });
  it('takes a point away as well when the clip is turned round before its turn comes', async () => {
    open({ cut: { what: 'tap', at: [[0.2, 0.5, 0.4]] } }); play.turned = { back: { of: clip().asset, from: 0, to: 2 } };
    const n = play.asked, go = hold();
    P.tapOn('c0', 0.5, 0.5, 1.5, 0, 0); P.untap('c0', [0.2, 0.5, 0.4]); await looking(n);
    S.edit((p) => O.patch<MediaItem>(p, 'c0', (i) => ({ ...i, asset: 'back', cut: { ...i.cut!, at: i.cut!.at!.map(([u, v, t]): [number, number, number] => [u, v, +(2 - t).toFixed(3)]) } })));
    go(); await soon(() => expect(clip().cut?.at).toEqual([[0.5, 0.5, 0.5]]));
  });
  it('takes the taps along that wait while the clip is turned round, and turned back again', async () => {
    open({}); const film = clip().asset; play.turned = { back: { of: film, from: 0, to: 2 } };
    // each time two taps at 1.5 s of the film that is on: that is 0.5 s of the other one
    const turn = (asset: string) => S.edit((p) => O.patch<MediaItem>(p, 'c0', (i) => ({ ...i, asset, cut: undefined })));
    for (const to of ['back', film]) {
      const n = play.asked, go = hold();
      P.tapOn('c0', 0.5, 0.5, 1.5, 0, 0); P.tapOn('c0', 0.7, 0.5, 1.5, 0, 0); await looking(n);
      turn(to); go(); await soon(() => expect(W.spots.value).toEqual([]));
      expect([clip().asset, clip().cut?.at]).toEqual([to, [[0.5, 0.5, 0.5], [0.7, 0.5, 0.5]]]);
    }
  });
  it('leaves out a tap on what was cut off before the clip was turned round', async () => {
    // only the second from 1 to 2 of the film was turned round: what is tapped on at its first and last picture is there, what comes before and after it is not
    for (const [s, at] of [[0.4, undefined], [1, 1], [1.5, 0.5], [2, 0], [2.4, undefined]] as [number, number | undefined][]) {
      open({ dur: 3 }); play.turned = { back: { of: clip().asset, from: 1, to: 2 } };
      const n = play.asked, go = hold();
      P.tapOn('c0', 0.5, 0.5, s, 0, 0); await looking(n);
      S.edit((p) => O.patch<MediaItem>(p, 'c0', (i) => ({ ...i, asset: 'back', in: 0, dur: 1 })));
      go(); await soon(() => expect(W.spots.value).toEqual([]));
      expect(clip().cut?.at?.[0][2], `at ${s} s`).toBe(at);
    }
  });
  it('gives a tap that waits also to the parts into which the clip is split meanwhile, but not to the same film when it is put in once more', async () => {
    const all = () => S.project.peek()!.main.map((i) => i as MediaItem).map((i) => [i.id[0], +i.in.toFixed(2), i.cut?.at ?? i.cut?.what]), at = [[0.5, 0.5, 1.2], [0.7, 0.5, 1.2]];
    for (const places of [[0.8], [1.2], [0.5, 1.3]]) {
      open({}, { dur: 0.2, in: 1.6 }); const film = clip().asset;
      const n = play.asked, go = hold();
      P.tapOn('c0', 0.5, 0.5, 1.2, 0, 0); P.tapOn('c0', 0.7, 0.5, 1.2, 0, 0); await looking(n);
      S.edit((p) => O.splitMany(p, 'c0', [...places, 1.8]).p);
      // the last part gets a cut-out of its own, and there are new clips: the whole film once more, a later piece of it, and another film
      S.edit((p) => O.patch<MediaItem>(p, p.main[places.length + 1].id, (i) => ({ ...i, id: 'last', cut: { what: 'people' } })));
      S.edit((p) => O.insertMain(p, [M.newMedia(film, 2, { id: 'fresh' }), M.newMedia(film, 0.4, { id: 'z', in: 5 }), M.newMedia('another', 0.2, { id: 'y', in: 1.6 })], 9));
      go(); await soon(() => expect(W.spots.value).toEqual([]));
      expect(all(), `split at ${places}`).toEqual([...[0, ...places].map((t) => ['c', t, at]), ['l', 1.8, 'people'], ['c', 1.6, undefined], ['f', 0, undefined], ['z', 5, undefined], ['y', 1.6, undefined]]);
    }
    // split, and then the first part turned round: there the moment is at another time
    open({}); play.turned = { back: { of: clip().asset, from: 0, to: 0.8 } };
    const n = play.asked, go = hold();
    P.tapOn('c0', 0.5, 0.5, 0.2, 0, 0); await looking(n);
    S.edit((p) => O.patch<MediaItem>(O.splitMany(p, 'c0', [0.8]).p, 'c0', (i) => ({ ...i, asset: 'back' })));
    go(); await soon(() => expect(W.spots.value).toEqual([]));
    expect(all()).toEqual([['c', 0, [[0.5, 0.5, 0.6]]], ['c', 0.8, [[0.5, 0.5, 0.2]]]]);
  });
  it('takes only one point away with two taps on it', async () => {
    open({ cut: { what: 'tap', at: [[0.2, 0.5, 1], [0.4, 0.5, 1], [0.6, 0.5, 1]] } });
    const [q] = clip().cut!.at!;
    P.untap('c0', q); P.untap('c0', q); await soon(() => expect(clip().cut!.at!.length).toBeLessThan(3)); await still();
    expect(clip().cut!.at).toEqual([[0.4, 0.5, 1], [0.6, 0.5, 1]]);
  });
});

describe('what is asked for', () => {
  it('for one clip after the other is found for all of them', async () => {
    open({}, { in: 5 }, { in: 10 });
    const go = hold();
    W.askCut(clip(0), 'people'); await looking(0); W.askCut(clip(1), 'thing'); W.askCut(clip(2), 'auto');
    go(); await soon(() => expect(W.asked.value).toBe(null));
    expect(S.project.value!.main.map((m) => m.cut?.what)).toEqual(['people', 'thing', 'auto']);
  });
  it('and where nothing stands out, the others still get theirs', async () => {
    open({}, { in: 5 }); play.dull = 'people';
    W.askCut(clip(0), 'people'); W.askCut(clip(1), 'thing');
    await soon(() => expect(W.asked.value).toBe(null));
    expect(S.project.value!.main.map((m) => m.cut?.what)).toEqual([undefined, 'thing']); expect(play.said).toEqual(['cut_none_p']);
  });
  it('is taken back by the kind that the clip has', async () => {
    open({ cut: { what: 'people' } });
    const go = hold();
    W.askCut(clip(), 'thing'); await looking(0); W.askCut(clip(), 'people');
    expect(W.asked.value).toBe(null);
    go(); await still();
    expect(clip().cut).toEqual({ what: 'people' });
  });
  it('comes before what is being done without a hurry, and that goes on afterwards', async () => {
    open({ dur: 12, cut: { what: 'people' } }, { in: 20, cut: { what: 'thing' } });
    let go = hold();
    await looking(0); W.askCut(clip(), 'thing'); go();
    await soon(() => expect(W.asked.value).toBe(null));
    expect([clip().cut, play.kinds.filter((k) => k === 'people').length < 8]).toEqual([{ what: 'thing' }, true]);
    // the same with a clip that has nothing to do with it
    await soon(() => expect(W.cutting.value).toBe(null)); await vi.waitFor(async () => expect((await Promise.all(S.project.peek()!.main.map(C.lacksCut))).includes(true)).toBe(false), { timeout: 5000 });
    set({ what: 'people' }); play.kinds = []; go = hold(); await looking(); W.askCut(clip(1), 'auto'); go();
    await soon(() => expect(W.asked.value).toBe(null));
    expect([clip(1).cut, play.kinds.filter((k) => k === 'people').length < 8]).toEqual([{ what: 'auto' }, true]);
    await vi.waitFor(async () => expect(await C.lacksCut(clip())).toBe(false), { timeout: 5000 });
  });
  it('for a clip outside waits while a combined clip is open, and what is asked for in there does not', async () => {
    open({}, { in: 5 });
    const host = S.project.peek()!, inner = M.newProject({ main: [M.newMedia(`x${file}`, 2, { id: 'in', start: 0, in: 10 })] });
    const go = hold();
    W.askCut(clip(), 'thing'); await looking(0);
    // as the editor does it: the video around it is kept aside, with the clip in which this one lies
    S.levels.value = [{ host: { ...host, main: [...host.main, { ...host.main[1], id: 'c2', sub: inner }] } } as never]; S.project.value = inner;
    W.askCut(clip(), 'people'); go();
    await soon(() => expect(clip().cut).toEqual({ what: 'people' })); await still();
    expect(W.asked.value!.map((w) => w.id)).toEqual(['c0']);
    S.levels.value = []; S.project.value = host;
    await soon(() => expect(W.asked.value).toBe(null));
    expect(clip().cut).toEqual({ what: 'thing' }); expect(play.said).toEqual([]);
  });
  it('is forgotten when the clip is deleted', async () => {
    open({}, { in: 5 });
    const go = hold();
    W.askCut(clip(1), 'thing'); await looking(0); W.askCut(clip(0), 'thing');
    S.edit((p) => ({ ...p, main: p.main.slice(1) })); go();
    await soon(() => expect(W.asked.value).toBe(null));
    expect(clip().cut).toEqual({ what: 'thing' });
  });
  it('for a clip in a combined one that is there twice is found for both, whatever the others are given meanwhile', async () => {
    open({ cut: { what: 'auto' } }, { cut: { what: 'auto' } }, {}); const go = hold(); W.askCut(clip(1), 'people'); await looking(0);
    const c = O.combine(S.project.peek()!, ['c1', 'c2'])!; S.edit(() => O.duplicate(c.p, c.id)!.p);
    W.editCuts(O.applyAll(S.project.peek()!, 'c0', ['cut'])); go(); await soon(() => expect(W.asked.value).toBe(null));
    expect(S.project.peek()!.main.map((m) => (m.sub?.main[0] ?? m).cut!.what)).toEqual(['auto', 'people', 'people']);
  });
  it('can be stopped by itself, while others wait', async () => {
    open({}, { in: 5 });
    const go = hold();
    W.askCut(clip(0), 'thing'); await looking(0); W.askCut(clip(1), 'thing');
    W.stopCutting(); go();
    await soon(() => expect(W.asked.value).toBe(null));
    expect(S.project.value!.main.map((m) => m.cut?.what)).toEqual([undefined, 'thing']); expect(W.paused.value.size).toBe(0);
  });
});

describe('what is made of a clip while something is looked for in it', () => {
  const item = (id: string) => O.find(S.project.peek()!, id)!.item as MediaItem, THING = (id: string) => W.askCut(item(id), 'thing'), TAP = (id: string) => P.tapOn(id, 0.5, 0.5, item(id).in, 0, 0);
  /** Where each clip begins in its film, and its cut-out, also of those in combined clips. */
  const all = (p = S.project.peek()!): string[] => p.main.flatMap((i) => (i.sub ? all(i.sub).map((x) => `(${x})`) : [`${+i.in.toFixed(2)} ${i.cut?.at ? 'tap' : (i.cut?.what ?? '-')}`]));
  const calm = async () => { await soon(() => expect([W.asked.value, W.spots.value]).toEqual([null, []])); await still(); };
  const split = (id: string, at: number) => S.edit((p) => O.split(p, id, at)!.p), combined = (id: string) => { const r = O.combine(S.project.peek()!, [id])!; S.edit(() => r.p); return r.id; };
  /** As the editor does it: what is open now is the inside of a combined clip, and the video around it is kept aside. */
  const enter = (id: string) => { const host = S.project.peek()!; S.project.value = item(id).sub!; S.levels.value = [{ host }] as never; return () => { S.levels.value = []; S.project.value = host; }; };
  describe.each([['with a tap', TAP, 'tap'], ['with "Object"', THING, 'thing']] as const)('%s', (_, ask, is) => {
    it.each([['film', '1.5'], ['photo', '0']])('is found for both parts of a %s that is split', async (kind, next) => {
      open({ dur: 3, asset: `${kind}${file}` }); const go = hold();
      ask('c0'); await looking(0); split('c0', 1.5); go(); await calm();
      expect(all()).toEqual([`0 ${is}`, `${next} ${is}`]);
    });
    it('is found for the part that is left when the other one is deleted, also before its turn has come', async () => {
      open({ dur: 3 }); let go = hold();
      ask('c0'); await looking(0); split('c0', 1.5); S.edit((p) => O.remove(p, ['c0'])); go(); await calm();
      expect(all()).toEqual([`1.5 ${is}`]);
      open({ dur: 3 }, { in: 5 }); const n = play.asked; go = hold();
      ask('c1'); await looking(n); ask('c0'); split('c0', 1.5); S.edit((p) => O.remove(p, ['c0'])); go(); await calm();
      expect(all()).toEqual([`1.5 ${is}`, `5 ${is}`]);
    });
    it('is not given to what was there before, to the same film when it is put in once more, or to a part that got something else', async () => {
      open({ dur: 3 }); split('c0', 2.5); const go = hold();
      ask('c0'); await looking(0); S.edit((p) => O.splitMany(p, 'c0', [1, 2]).p);
      S.edit((p) => O.patch<MediaItem>(p, p.main[1].id, (i) => ({ ...i, cut: { what: 'people' } }))); S.edit((p) => O.insertMain(p, [M.newMedia(clip().asset, 1)], 9)); go(); await calm();
      expect(all()).toEqual([`0 ${is}`, '1 people', `2 ${is}`, '2.5 -', '0 -']);
    });
    it('is not given to what is made of a neighbour that was one with it before, to that one when Undo brings it back, or to a new part of one that got something else', async () => {
      const again = (id: string) => S.edit((p) => O.duplicate(p, id)!.p);
      open({ dur: 3 }); split('c0', 1); const b = clip(1).id; let go = hold();
      ask('c0'); await looking(0); split(b, 2); again(b); go(); await calm();
      expect(all()).toEqual([`0 ${is}`, '1 -', '1 -', '2 -']);
      open({ dur: 3 }); split('c0', 1); const before = S.project.peek()!; S.edit((p) => O.remove(p, [clip(1).id])); let n = play.asked; go = hold();
      ask('c0'); await looking(n); S.project.value = before; go(); await calm();
      expect(all()).toEqual([`0 ${is}`, '1 -']);
      open({ dur: 3 }); n = play.asked; go = hold();
      ask('c0'); await looking(n); split('c0', 1); again('c0'); W.takeBack('c0'); split('c0', 0.5); go(); await calm(); // the copy was made before that
      expect(all()).toEqual(['0 -', '0.5 -', `0 ${is}`, `1 ${is}`]);
    });
    it('does not take the place of a cut-out that was handed on to the clip meanwhile, while any other pasted look does not stop it', async () => {
      const PEOPLE = { what: 'people' as const }, on = (what: 'all' | 'look', part: 'blend' | 'color' = 'blend') => W.editCuts(what === 'all' ? O.applyAll(S.project.peek()!, 'c1', ['cut']) : O.pasteLook(S.project.peek()!, item('c1'), ['c0'], [part]));
      for (const [what, part, cut, wanted] of [['all', 'blend', PEOPLE, 'people'], ['look', 'blend', PEOPLE, 'people'], ['look', 'blend', undefined, is], ['look', 'color', PEOPLE, is]] as const) {
        open({ dur: 3 }, { cut }); await still(); const n = play.asked, go = hold();
        ask('c0'); await looking(n); on(what, part); go(); await calm();
        expect(all()[0], `${what} ${part}`).toBe(`0 ${wanted}`);
      }
    });
    it('is found for its copies, and in a clip that is taken apart', async () => {
      open({ dur: 3 }); const go = hold();
      ask('c0'); await looking(0); S.edit((p) => O.duplicate(p, 'c0')!.p); S.edit((p) => O.pasteIn(p, O.copyOut(p, ['c0']), 9).p);
      const id = combined('c0'); split(id, 1); S.edit((p) => O.uncombine(p, p.main[1].id)!.p); go(); await calm();
      expect(all()).toEqual([`(0 ${is})`, `1 ${is}`, `0 ${is}`, `0 ${is}`]);
    });
    it('is given to all of them in one step, so that one Undo takes it away again', async () => {
      open({ dur: 3 }); const go = hold(); let steps = 0;
      ask('c0'); await looking(0); S.edit((p) => O.splitMany(p, 'c0', [1, 2]).p);
      const off = S.project.subscribe(() => { steps++; }); go(); await calm(); off();
      expect([steps - 1, ...all()]).toEqual([1, `0 ${is}`, `1 ${is}`, `2 ${is}`]);
    });
    it('is not wanted any more in the part for which it is taken back, and in none when that is the last one', async () => {
      open({ dur: 3 }); const go = hold();
      ask('c0'); await looking(0); split('c0', 1.5); W.takeBack('c0');
      expect((W.asked.value ?? W.spots.value).length).toBe(1);
      go(); await calm(); expect(all()).toEqual(['0 -', `1.5 ${is}`]);
      open({ dur: 3 }); const n = play.asked, on = hold();
      ask('c0'); await looking(n); split('c0', 1.5); for (const m of S.project.peek()!.main) W.takeBack(m.id);
      expect([W.asked.value, W.spots.value]).toEqual([null, []]); on(); await still(); expect(all()).toEqual(['0 -', '1.5 -']);
    });
    it('is found in a combined clip that is left at once, but not for what lies outside of it, or in a copy of it', async () => {
      open({ dur: 3 }); split('c0', 1.5); let id = combined('c0'), leave = enter(id), go = hold();
      ask('c0'); await looking(0); leave(); go(); await calm();
      expect(all()).toEqual([`(0 ${is})`, '1.5 -']);
      open({ dur: 3 }); id = combined('c0'); S.edit((p) => O.duplicate(p, id)!.p); leave = enter(id); const n = play.asked; go = hold();
      ask('c0'); await looking(n); leave(); go(); await still(400);
      expect(all()).toEqual(['(0 -)', '(0 -)']);
      // nobody knows in which of them it was asked for, until one is open
      enter(id); await soon(() => expect(all()).toEqual([`0 ${is}`]));
    });
    it('waits while a combined clip is open that it does not lie in', async () => {
      open({ dur: 3 }, { in: 5 }); const id = combined('c1'), go = hold();
      ask('c0'); await looking(0); const leave = enter(id); go(); await still(400);
      expect([all(), (W.asked.value ?? W.spots.value).length]).toEqual([['5 -'], 1]);
      leave(); await calm(); expect(all()).toEqual([`0 ${is}`, '(5 -)']);
    });
  });
  it('is found with a tap also when the first part is another film by then, and not given to a still of it', async () => {
    open({ dur: 3 }); const go = hold();
    TAP('c0'); await looking(0); split('c0', 1.5); S.edit((p) => O.freeze(p, 'c0', 1, 'photo', 0.5).p); S.edit((p) => O.patch<MediaItem>(p, 'c0', (i) => ({ ...i, asset: 'another' }))); go(); await calm();
    expect(all()).toEqual(['0 -', '0 -', '1 tap', '1.5 tap']);
  });
  it('is looked for in the next part when there is nothing in the first one, and it is said once when there is nothing in any of them', async () => {
    // a little beyond the end of a clip is looked at as well
    open({ dur: 6 }); play.empty = [0, 4]; let go = hold();
    THING('c0'); await looking(0); split('c0', 2); go(); await calm();
    expect([all(), play.said]).toEqual([['0 thing', '2 thing'], []]);
    open({ dur: 6 }); play.empty = [0, 9]; const n = play.asked; go = hold();
    THING('c0'); await looking(n); split('c0', 2); go(); await calm();
    expect([all(), play.said]).toEqual([['0 -', '2 -'], ['cut_none']]);
  });
  it('comes to an end where there is nothing to find, also when one of the parts was given another kind by then, or its neighbour was cut that has one', async () => {
    const people = (id: string) => S.edit((p) => O.patch<MediaItem>(p, id, (i) => ({ ...i, cut: { what: 'people' } })));
    open({ dur: 6 }); play.empty = [0, 9]; let go = hold();
    THING('c0'); await looking(0); split('c0', 2); people(clip(1).id); go(); await calm();
    expect([all(), play.said]).toEqual([['0 -', '2 people'], ['cut_none']]);
    open({ dur: 6 }); split('c0', 2); people(clip(1).id); await still(); play.empty = [0, 9]; const n = play.asked; go = hold();
    THING('c0'); await looking(n); split(clip(1).id, 4); go(); await calm();
    expect([all(), play.said]).toEqual([['0 -', '2 people', '4 people'], ['cut_none', 'cut_none']]);
  });
});

describe('what was worked out', () => {
  /** Nine pieces of one film, each with something of its own tapped on. */
  const pieces = () => M.newProject({ main: Array.from({ length: 9 }, (_, k) => M.newMedia('film', 2, { id: `c${k}`, start: k * 2, in: k * 3, cut: { what: 'tap', at: [[0.5, 0.5, k * 3 + 1]] } })) });
  /** Until there is nothing left to do. The clock is played. */
  const done = async () => { for (let quiet = 0, was = -1; quiet < 40; was = play.asked) { await vi.advanceTimersByTimeAsync(100); quiet = play.asked === was ? quiet + 1 : 0; } };
  const lacking = async () => (await Promise.all(S.project.peek()!.main.map(C.lacksCut))).filter(Boolean).length;
  beforeEach(async () => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] }); play.kept.clear(); await start(); return () => void vi.useRealTimers(); });

  it('is still there after the next start, however many pieces of a film have points of their own', async () => {
    S.project.value = pieces(); expect(await lacking()).toBe(9);
    await done(); expect(await lacking()).toBe(0);
    for (const day of [2, 3]) {
      await start(); play.asked = 0; S.project.value = pieces();
      expect(await lacking(), `day ${day}`).toBe(0);
      await done(); expect(play.asked, `pictures looked at again on day ${day}`).toBe(0);
    }
  });
  it('is there for a still taken from the clip right after the next start', async () => {
    open({ cut: { what: 'people', soft: 10 } }); await done(); const m = clip(); await start(); // nobody has drawn the clip yet
    const cut = await C.stillCut(m, 0.5, 'still'); expect(cut).toEqual({ what: 'people', soft: 10 });
    expect(await C.lacksCut({ ...M.newMedia('still', 3), cut })).toBe(false);
  });
  it('is looked for once more in a photo that was empty because the phone took the graphics chip away meanwhile', async () => {
    const { wentDark } = await import('@/engine/stop'), go = hold();
    play.empty = [0, 1]; S.project.value = M.newProject({ main: [M.newMedia('photo', 3, { id: 'c0', cut: { what: 'people' } })] });
    for (let k = 0; k < 2000 && !play.asked; k++) await vi.advanceTimersByTimeAsync(5);
    wentDark(); go(); await vi.advanceTimersByTimeAsync(50); play.empty = [0, 0]; await done();
    expect(C.cutInfo(clip())?.share).toBeCloseTo(0.3);
    await start(); const m = M.newMedia('photo', 3, { cut: { what: 'people' } }); expect(await C.lacksCut(m)).toBe(false); expect(C.cutInfo(m)?.share).toBeCloseTo(0.3);
  });
  it('stays while something else is tried out again and again, also for a clip that is hidden', async () => {
    S.project.value = pieces(); await done();
    S.edit((p) => O.patch<MediaItem>(p, 'c0', (i) => ({ ...i, off: true })));
    for (let k = 1; k < 13; k++) { set({ at: [[0.5, 0.5, 4], [k / 100, 0.5, 4]] }, 1); await done(); }
    await start(); S.project.value = pieces();
    expect(await C.lacksCut(clip(0))).toBe(false); expect(await C.lacksCut(clip(8))).toBe(false);
  });
  it('stays when the project is closed while the last of it is still being worked out', async () => {
    const p = pieces();
    S.project.value = { ...p, main: p.main.slice(0, 8) }; await done();
    S.project.value = p; play.asked = 0;
    for (let k = 0; k < 2000 && play.asked < 6; k++) await vi.advanceTimersByTimeAsync(5);
    S.project.value = null; await done();
    await start(); S.project.value = pieces();
    expect(await lacking()).toBe(1);
  });
  it('stays when the project is closed the next day, while one more tap is being worked out', async () => {
    S.project.value = pieces(); await done();
    await start(); S.project.value = pieces(); await done(); // everything is there, and nobody has had to ask what is needed
    play.asked = 0; set({ at: [[0.5, 0.5, 4], [0.3, 0.5, 4]] }, 1);
    const p = S.project.peek()!;
    for (let k = 0; k < 2000 && play.asked < 6; k++) await vi.advanceTimersByTimeAsync(5);
    S.project.value = null; await done();
    await start(); S.project.value = p;
    expect(await lacking()).toBe(1);
  });
  it('goes when nobody needs it any more, the oldest first', async () => {
    S.project.value = M.newProject({ main: pieces().main.slice(0, 1) });
    for (let k = 1; k < 13; k++) { set({ at: [[k / 100, 0.5, 1]] }); await done(); }
    expect([...play.kept.keys()]).toEqual(Array.from({ length: 8 }, (_, k) => `cut:film:tap:${(k + 5) / 100},0.5,1`));
  });
});

// at the end: it starts the app anew, and what is still going on in the old one would disturb the tests above
describe('what is asked for with a tap', () => {
  it('begins at once, and does not wait for more changes as the rest does', async () => {
    S.project.value = null; await start();
    open({}, { in: 5, cut: { what: 'people' } }); const t0 = performance.now(); W.askCut(clip(), 'thing'); await looking(0);
    expect(play.kinds[0]).toBe('thing'); expect(performance.now() - t0).toBeLessThan(500);
  });
});
