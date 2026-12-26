import { beforeAll, describe, expect, test } from 'vitest';
import { assetOf, assets } from '../../src/engine/media/assets';
import { clipAnimById, textAnimById } from '../../src/data';
import { CLIP_ANIMS } from '../../src/data/clipAnims';
import { TEXT_ANIMS } from '../../src/data/textAnims';
import { goodProject } from '../../src/engine/check';
import { bezier, duration, ease, inner, maskAt, newAdjust, newAudio, newFx, newMedia, newProject, newSticker, newText, shown, strengthAt, tfAt, type AnyItem, type AudioItem, type FxItem, type MediaItem, type Project, type TextItem } from '../../src/engine/model';
import * as O from '../../src/engine/ops';

beforeAll(() => {
  const a = (id: string, kind: 'video' | 'image' | 'audio', dur: number) => [id, { id, kind, name: id, mime: '', size: 0, w: 1920, h: 1080, dur, audio: kind === 'video', created: 0 }] as const;
  assets.value = new Map([a('v1', 'video', 10), a('v2', 'video', 6), a('img', 'image', 0), a('snd', 'audio', 30)]);
});
/** a 0–10, b 10–16, c 16–19; title t 11–13, sound s 12–13, music m 0–19 */
const base = (): Project => {
  let p = O.insertMain(newProject(), [newMedia('v1', 10, { id: 'a' }), newMedia('v2', 6, { id: 'b' }), newMedia('img', 3, { id: 'c' })], 0);
  p = O.addLayer(p, newText('hi', 11, 2, { id: 't' }));
  p = O.addAudio(p, newAudio('sfx:pop', 'pop', 12, 1, { id: 's' }));
  return O.addAudio(p, newAudio('music:x', 'song', 0, 19, { id: 'm' }));
};
const get = <T = MediaItem>(p: Project, id: string) => O.find(p, id)!.item as T;
const times = (l: AnyItem[]) => l.map((i) => [+i.start.toFixed(3), +i.dur.toFixed(3)]);

describe('several items at once', () => {
  test('a group is found from any of its members and copies get a group of their own', () => {
    const p = O.setGroup(base(), ['b', 't', 's'], true);
    expect(O.members(p, ['t'])).toEqual(['b', 't', 's']);
    expect(O.members(p, ['a'])).toEqual(['a']);
    const d = O.duplicateAll(p, ['b', 't', 's']), g = new Set(d.ids.map((i) => get<AnyItem>(d.p, i).group));
    expect(g.size).toBe(1); expect(g.has(get(p, 'b').group)).toBe(false);
    expect(O.members(O.setGroup(p, ['b', 't', 's'], false), ['t'])).toEqual(['t']);
  });
  test('copies of a clip and its title land right behind, in step', () => {
    const p = base(), d = O.duplicateAll(p, ['b', 't', 's']);
    expect(d.p.main.map((c) => c.asset)).toEqual(['v1', 'v2', 'v2', 'img']);
    const [b2, t2, s2] = d.ids.map((i) => get<AnyItem>(d.p, i));
    expect([b2.start, t2.start, s2.start]).toEqual([16, 17, 18]);
    expect(get(d.p, 'c').start).toBe(22); expect(get(d.p, 't').start).toBe(11);
  });
  test('copying clips that are apart closes the gap between them', () => {
    let p = base();
    p = O.addLayer(p, newText('end', 17, 1, { id: 'e' }));
    const c = O.copyOut(p, ['a', 'c', 'e']);
    const r = O.pasteIn(newProject(), c, 0);
    expect(times(r.p.main)).toEqual([[0, 10], [10, 3]]); expect(times(r.p.layers)).toEqual([[11, 1]]);
  });
  test('moving together never pushes anything before the start', () => {
    const p = O.moveAll(base(), ['t', 's', 'b'], -50);
    expect([get(p, 't').start, get(p, 's').start, get(p, 'b').start]).toEqual([0, 1, 10]);
  });
  test('cutting everything under the line leaves locked items whole', () => {
    const p = O.patch(base(), 't', (i) => ({ ...i, lock: true })), q = O.splitAll(p, 12.5);
    expect([q.main.length, q.layers.length, q.audio.length]).toEqual([4, 1, 4]);
    expect(duration(q)).toBe(19);
  });
  test('looks go only where they fit, keyframes included', () => {
    let p = O.patch<MediaItem>(base(), 'a', (i) => ({ ...i, filter: { id: 'noir', amt: 0.6 }, vol: 0.4, speed: 2, kf: { str: [{ t: 0, v: 0 }, { t: 2, v: 1 }], x: [{ t: 0, v: 0.5 }] } }));
    p = O.pasteLook(p, get(p, 'a'), ['a', 'b', 't', 'm'], ['color', 'sound']);
    expect(get(p, 'b')).toMatchObject({ filter: { id: 'noir', amt: 0.6 }, vol: 0.4, speed: 1 });
    expect(Object.keys(get(p, 'b').kf!)).toEqual(['str']);
    expect(get(p, 'm').vol).toBe(0.4); expect('filter' in get(p, 't')).toBe(false);
    expect(O.sharedLooks(get(p, 'a'), get<TextItem>(p, 't'))).toEqual(['blend', 'place']); // words move in ways of their own
    const s = O.pasteLook(p, { ...get<MediaItem>(p, 'a'), speed: 2 }, ['b'], ['speed']);
    expect(get(s, 'b')).toMatchObject({ speed: 2, dur: 3 });
  });
  test('a clip has a list of effects and an effect layer exactly one, also after a look went from one to the other', () => {
    const blur = { id: 'blur', amt: 0.7, speed: 1 }, two = O.patch<MediaItem>(O.addLayer(base(), newFx('vhs', 1, 3, { id: 'l' })), 'a', (i) => ({ ...i, fx: [blur, { id: 'grain', amt: 1, speed: 1 }] })), own = get<FxItem>(two, 'l').fx;
    expect(get<FxItem>(O.pasteLook(two, get(two, 'a'), ['l'], ['fx']), 'l').fx).toEqual(blur);
    expect(get(O.pasteLook(two, get<FxItem>(two, 'l'), ['a', 'b'], ['fx']), 'b').fx).toEqual([own]);
    // one without effects has none to give to a layer, which would be nothing without one
    expect(O.sharedLooks(get(two, 'b'), get<FxItem>(two, 'l'))).toEqual([]); expect(O.pasteLook(two, get(two, 'b'), ['l'], ['fx'])).toEqual(two);
  });
  test('whatever a look is taken from and pasted on, the film is one that the app itself would make', () => {
    const mask = { type: 'rect' as const, x: 0, y: 0, w: 0.5, h: 0.5, rot: 0, feather: 0, round: 0, invert: false }, clip = { crop: { x: 0.1, y: 0, w: 0.5, h: 1, turn: 0 as const }, chroma: { color: '#00ff00', sim: 0.4, smooth: 0.1, spill: 0.5 }, cut: { what: 'people' as const }, fit: 'fill' as const };
    let p = O.patch<MediaItem>(base(), 'a', (i) => ({ ...i, ...clip, mask, blend: 'screen', fx: [{ id: 'blur', amt: 0.7, speed: 1 }], anim: { in: { id: CLIP_ANIMS.find((x) => x.kind === 'in')!.id, dur: 0.5 } }, filter: { id: 'noir', amt: 0.6 } }));
    p = O.patch<TextItem>(p, 't', (i) => ({ ...i, blend: 'multiply', anim: { in: { id: TEXT_ANIMS.find((x) => x.kind === 'in')!.id, dur: 0.4 } } }));
    for (const l of [newFx('vhs', 1, 3, { id: 'l' }), newAdjust(3, 2, { id: 'j' }), newSticker('heart', 5, 2, { id: 'k' })]) p = O.addLayer(p, l);
    const l = O.all(p), plain = (x: unknown) => JSON.parse(JSON.stringify(x)) as unknown, parts = ['color', 'speed', 'fx', 'anim', 'blend', 'place', 'shape', 'sound'] as O.LookPart[];
    expect(goodProject(plain(p))).toEqual(plain(p));
    for (const from of l) for (const to of l) {
      const q = O.pasteLook(p, from, [to.id], parts), n = get<AnyItem>(q, to.id), says = `${from.kind} ${from.id} to ${to.kind} ${to.id}`;
      expect(goodProject(plain(q)), says).toEqual(plain(q));
      if ('anim' in n) for (const a of Object.values(n.anim ?? {})) if (a) expect((n.kind === 'text' ? textAnimById : clipAnimById)(a.id), says).toBeDefined();
      if (to.id === 'a' && from.kind !== 'media') expect(n, says).toMatchObject(clip); // only another clip has any of these to give
    }
  });
  test('what belongs together is two groups after a cut, so that one half can go without the other', () => {
    const p = O.setGroup(base(), ['b', 't', 's', 'c'], true), q = O.splitAll(p, 12.5), l = O.all(q).filter((i) => i.group), [left, right] = [true, false].map((x) => l.filter((i) => i.start < 12.5 === x).map((i) => i.id));
    expect([left.length, right.length]).toEqual([3, 4]); // the clip c lies behind the cut as a whole
    expect(O.members(q, [left[1]]).sort()).toEqual([...left].sort()); expect(O.members(q, [right[1]]).sort()).toEqual([...right].sort());
    expect(get(q, 'b').group).toBe(get(p, 'b').group); expect(O.splitAll(p, 0)).toBe(p);
    // one alone is a group as well, as a title of one line; one of several stays with the others
    const one = O.split(O.setGroup(base(), ['t'], true), 't', 12)!; expect(O.members(one.p, ['t'])).toEqual(['t']); expect(O.members(one.p, [one.right])).toEqual([one.right]);
    const some = O.split(p, 't', 12)!; expect(O.members(some.p, [some.right]).sort()).toEqual(['b', 'c', 's', 't', some.right].sort());
  });
});

describe('cutting at many places', () => {
  test('pieces come back in order', () => {
    const r = O.splitMany(base(), 'a', [7, 2, 4.5, 0.01]);
    expect(times(r.p.main)).toEqual([[0, 2], [2, 2.5], [4.5, 2.5], [7, 3], [10, 6], [16, 3]]);
    expect(r.ids.map((i) => get(r.p, i).in)).toEqual([0, 2, 4.5, 7]);
  });
  test('keeping stretches closes the gaps and takes titles along', () => {
    const p = O.addLayer(base(), newText('late', 8.5, 1, { id: 'l' })), q = O.keepOnly(p, 'a', [[0, 2], [5, 6], [8, 10]]);
    expect(times(q.main)).toEqual([[0, 2], [2, 1], [3, 2], [5, 6], [11, 3]]);
    expect(q.main.slice(0, 3).map((c) => c.in)).toEqual([0, 5, 8]);
    expect([get(q, 'l').start, get(q, 't').start]).toEqual([3.5, 6]);
    const a = O.keepOnly(p, 'm', [[0, 4], [10, 19]]).audio.filter((x) => x.asset === 'music:x');
    expect(times(a)).toEqual([[0, 4], [4, 9]]); expect(a[1].in).toBe(10);
  });
});

describe('combined clips', () => {
  test('clips, titles and sounds become one clip of the same length, and nothing after it moves', () => {
    const p = base(), r = O.combine(p, ['b', 't', 's'])!, c = get(r.p, r.id);
    expect(times(r.p.main)).toEqual([[0, 10], [10, 6], [16, 3]]);
    expect([r.p.layers.length, r.p.audio.length]).toEqual([0, 1]);
    expect(times(c.sub!.main)).toEqual([[0, 6]]); expect(times(c.sub!.layers)).toEqual([[1, 2]]); expect(times(c.sub!.audio)).toEqual([[2, 1]]);
    expect(assetOf(c.asset)).toMatchObject({ kind: 'video', dur: 6, audio: true, w: 1080, h: 1920 });
    const u = O.uncombine(r.p, r.id)!;
    expect(times(u.p.main)).toEqual(times(p.main)); expect(times(u.p.layers)).toEqual([[11, 2]]); expect(u.p.audio.map((x) => x.start).sort()).toEqual([0, 12]);
  });
  test('clips in between come along and longer layers are cut at the edge', () => {
    let p = O.addLayer(base(), newFx('grain', 8, 14, { id: 'f' }));
    p = O.patch<MediaItem>(p, 'b', (i) => ({ ...i, trans: { id: 'dissolve', dur: 1 } }));
    const r = O.combine({ ...p, link: false }, ['a', 'b', 'f'])!, c = get(r.p, r.id);
    expect(c.sub!.main.map((x) => x.id)).toEqual(['a', 'b']); expect(c.trans?.id).toBe('dissolve');
    expect(times(c.sub!.layers)).toEqual([[8, 8]]);
    expect(times(r.p.layers.filter((l) => l.kind === 'fx'))).toEqual([[16, 6]]);
    expect(O.combine(p, ['a', 'c'])!.p.main.length).toBe(1);
  });
  test('titles alone become a see-through overlay', () => {
    const p = O.addLayer(base(), newText('two', 12, 3, { id: 't2' })), r = O.combine(p, ['t', 't2'])!, c = get(r.p, r.id);
    expect(r.p.main).toEqual(p.main); expect([c.start, c.dur]).toEqual([11, 4]); expect(c.sub!.main).toEqual([]);
    expect(O.combine(p, ['s'])).toBeNull();
    const cut = O.split(r.p, r.id, 13)!, u = O.uncombine(cut.p, cut.right)!;
    expect(times(u.ids.map((i) => get<AnyItem>(u.p, i)))).toEqual([[13, 2]]); // the first title ended there, the second is cut in two
  });
  test('pictures inside are found with their own time, speed and a name of their own', () => {
    let p = O.combine(base(), ['b', 't'])!.p;
    const id = p.main[1].id;
    p = O.setSpeed(p, id, 2);
    const [s] = shown(p, 11);
    expect(s).toMatchObject({ at: 2, k: 2, wait: 0 }); expect(s.m.id).toBe(id + '/b');
    expect(shown(p, 9.5, 1).map((x) => [x.m.asset, +x.wait.toFixed(3)])).toEqual([['v1', 0], ['v2', 0.5]]);
    expect(inner(p.main[1])).toBe(inner(p.main[1]));
    expect([...O.assetIds(p)].sort()).toEqual(['img', 'music:x', 'sfx:pop', 'v1', 'v2']);
  });
  test('sound that is split off one needs its files also when the clip is gone', () => {
    const r = O.combine(base(), ['b', 'c', 't', 's'])!, d = O.detachAudio(r.p, r.id)!, p = O.remove(d.p, [r.id]), a = get<AudioItem>(p, d.id);
    expect(a.asset).toBe(get(r.p, r.id).asset);
    expect(times(a.sub!.main)).toEqual([[0, 6], [6, 3]]); expect(a.sub!.layers).toEqual([]); expect(a.sub!.audio.length).toBe(1);
    expect([...O.assetIds(p)].filter((i) => !i.startsWith('color:')).sort()).toEqual(['music:x', 'sfx:pop', 'v1', 'v2']);
    expect(O.detachAudio(base(), 'a')!.p.audio.every((x) => !x.sub)).toBe(true);
  });
});

describe('keyframes for more than place', () => {
  test('volume, strength and mask each have a set of their own', () => {
    let i = newMedia('v1', 10, { vol: 0.8, mask: { type: 'circle', x: 0, y: 0, w: 0.5, h: 0.5, rot: 0, feather: 0, round: 0, invert: false } });
    i = O.toggleKey(i, 1, 'vol'); i = O.setProps(i, 3, { vol: 0.2 }); i = O.setProps(i, 3, { str: 0.5 });
    expect(O.keyTimes(i, 'vol')).toEqual([1, 3]); expect(O.hasKeys(i, 'place')).toBe(false); expect(i.str).toBe(0.5);
    i = O.toggleKey(i, 2, 'mask'); i = O.setProps(i, 4, { mx: 0.4, mw: 1 });
    expect(maskAt(i, 2)!.x).toBe(0); expect(maskAt(i, 4)).toMatchObject({ x: 0.4, w: 1, h: 0.5 });
    expect(maskAt(newMedia('v1', 1, { mask: i.mask }), 0)).toBe(i.mask);
    const s = O.split(O.insertMain(newProject(), [i], 0), i.id, 3)!;
    expect(maskAt(get(s.p, s.right), 0)!.x).toBeCloseTo(maskAt(i, 3)!.x, 5);
    i = O.toggleKey(O.toggleKey(i, 2, 'mask'), 4, 'mask');
    expect(O.hasKeys(i, 'mask')).toBe(false); expect(i.mask!.x).toBe(0.4); expect(O.hasKeys(i, 'vol')).toBe(true);
    expect(strengthAt({ kf: { str: [{ t: 0, v: 0, e: 'linear' }, { t: 2, v: 1 }] } }, 1)).toBeCloseTo(0.5);
  });
  test('each set moves in its own way, and goes without the others', () => {
    let i = O.toggleKey(O.toggleKey(newMedia('v1', 10, { mask: { type: 'circle', x: 0, y: 0, w: 0.5, h: 0.5, rot: 0, feather: 0, round: 0, invert: false } }), 1), 1, 'vol');
    i = O.setProps(O.toggleKey(i, 1, 'mask'), 3, { mx: 1 });
    i = O.setEase(i, 1, 'linear', 'mask');
    expect(i.kf!.mx![0].e).toBe('linear'); expect(i.kf!.vol![0].e).toBeUndefined(); expect(i.kf!.x![0].e).toBeUndefined();
    expect(O.keyTimes(O.dropKeys(i, 'place'), 'vol')).toEqual([1]); expect(O.hasKeys(O.dropKeys(i, 'place'), 'place')).toBe(false);
    // a frozen picture keeps the mask of its moment
    const p = O.insertMain(newProject(), [i], 0), f = O.freeze(p, i.id, 2, 'still');
    expect(get(f.p, f.id).mask!.x).toBeCloseTo(0.5, 5); expect(get(f.p, f.id).kf).toBeUndefined();
    // the volume heard now goes to every clip, also where it had keyframes
    const q = O.insertMain(p, [O.setProps(O.toggleKey(newMedia('v2', 5), 1, 'vol'), 1, { vol: 0 })], 1), all = O.applyAll(q, i.id, ['vol'], { vol: 0.4 });
    expect(O.valueAt(all.main[1], 'vol', 1)).toBe(0.4);
  });
  test('a curve goes to the movement that came to rest at the line, not to the last keyframe, from where nothing moves on', () => {
    // a keyframe at 1 s, then the clip is dragged at 3 s, and that is where the line still stands
    const i = O.place(O.toggleKey(newMedia('v1', 10), 1), 3, { x: 0.4 }), n = O.setEase(i, 3, 'bounceOut', 'place'), x = (m: MediaItem, t: number) => tfAt(m, t).x;
    expect([O.easeAt(i, 3, 'place'), O.easeAt(n, 3, 'place'), O.easeAt(newMedia('v1', 1), 0, 'place')]).toEqual(['inout', 'bounceOut', undefined]);
    expect([x(n, 1), x(n, 3)]).toEqual([0, 0.4]); expect(x(n, 1.5) - x(i, 1.5)).toBeGreaterThan(0.1);
    for (const t of [0, 1, 2, 9]) expect(O.setEase(i, t, 'bounceOut', 'place'), String(t)).toEqual(n);
    // what is changed there afterwards moves in the same way, and one keyframe alone keeps the curve for the second
    expect(O.place(n, 3, { scale: 2 }).kf!.scale![0].e).toBe('bounceOut');
    expect(O.place(O.setEase(O.toggleKey(newMedia('v1', 10), 1), 1, 'linear', 'place'), 3, { x: 0.4 }).kf!.x!.map((k) => k.e)).toEqual(['linear', undefined]);
  });
  test('on a keyframe in the middle a curve is for what follows, and each property has ways of its own', () => {
    const e = (m: MediaItem, k: 'x' | 'scale') => m.kf![k]!.map((q) => q.e);
    let i = O.toggleKey(newMedia('v1', 10), 1);
    for (const [t, scale] of [[2, 2], [3, 1]]) i = O.place(i, t, { scale });
    expect(e(O.setEase(i, 2, 'linear', 'place'), 'scale')).toEqual([undefined, 'linear', undefined]);
    i = O.place(i, 6, { x: 0.4 });
    const n = O.setEase(i, 6, 'linear', 'place'), m = O.setEase(i, 2.5, 'linear', 'place');
    expect([e(n, 'x'), e(n, 'scale')]).toEqual([['linear', undefined], [undefined, undefined, undefined]]);
    expect([e(m, 'x'), e(m, 'scale')]).toEqual([['linear', undefined], [undefined, 'linear', undefined]]);
    // where nothing moves, the movement before
    const gap: MediaItem = { ...i, kf: { opacity: [{ t: 2, v: 0 }, { t: 3, v: 1 }], x: [{ t: 5, v: 0 }, { t: 6, v: 1 }] } };
    expect(O.setEase(gap, 4, 'linear', 'place').kf).toEqual({ opacity: [{ t: 2, v: 0, e: 'linear' }, { t: 3, v: 1 }], x: gap.kf!.x });
  });
  test('a keyframe slides between its neighbours only', () => {
    let i = O.toggleKey(newMedia('v1', 10), 1);
    i = O.toggleKey(O.toggleKey(i, 4), 6);
    expect(O.keyTimes(O.moveKey(i, 4, 5))).toEqual([1, 5, 6]);
    expect(O.keyTimes(O.moveKey(i, 4, 0))[1]).toBeCloseTo(1.06, 2);
    expect(O.keyTimes(O.moveKey(i, 6, 99))[2]).toBe(10);
  });
  test('own curves match the ones browsers draw', () => {
    expect(bezier([0.25, 0.1, 0.25, 1], 0.5)).toBeCloseTo(0.8024, 3); // CSS "ease"
    expect(bezier([0.42, 0, 0.58, 1], 0.5)).toBeCloseTo(0.5, 5);
    expect(ease([0.3, 1.6, 0.6, 1], 0.6)).toBeGreaterThan(1); // may overshoot
    expect([ease([0, 0, 1, 1], 0), ease([0, 0, 1, 1], 1)]).toEqual([0, 1]);
  });
  test('a measured path keeps its shape with few points', () => {
    const ks = Array.from({ length: 101 }, (_, k) => ({ t: k / 10, v: k < 50 ? k / 50 : 1 }));
    expect(O.thin(ks, 0.01).map((k) => k.t)).toEqual([0, 5, 10]);
    expect(O.followPath(newMedia('v1', 10), { x: ks }, { x: 0.01 }).kf!.x!.every((k) => k.e === 'linear')).toBe(true);
  });
});

test('markers switch on and off at the same place', () => {
  let p = O.toggleMarker(O.toggleMarker(base(), 5), 2);
  expect(p.markers!.map((m) => m.t)).toEqual([2, 5]);
  p = O.toggleMarker(p, 5.02);
  expect(p.markers!.map((m) => m.t)).toEqual([2]);
});
