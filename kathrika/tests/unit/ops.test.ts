import { beforeAll, describe, expect, test } from 'vitest';
import { assets } from '../../src/engine/media/assets';
import { duration, newAudio, newMedia, newProject, newText, srcSpan, srcTime, tfAt, type MediaItem, type Project } from '../../src/engine/model';
import * as O from '../../src/engine/ops';

beforeAll(() => {
  const a = (id: string, kind: 'video' | 'image' | 'audio', dur: number) => [id, { id, kind, name: id, mime: '', size: 0, w: 1920, h: 1080, dur, audio: kind === 'video', created: 0 }] as const;
  assets.value = new Map([a('v1', 'video', 10), a('v2', 'video', 6), a('img', 'image', 0), a('snd', 'audio', 30)]);
});
const base = (): Project => O.insertMain(newProject(), [newMedia('v1', 10, { id: 'a' }), newMedia('v2', 6, { id: 'b' }), newMedia('img', 3, { id: 'c' })], 0);
const get = <T = MediaItem>(p: Project, id: string) => O.find(p, id)!.item as T;
const text = (id: string, start: number, dur: number) => ({ ...newText('x', start, dur), id });

describe('a cut-out', () => {
  const cut = { what: 'tap' as const, at: [[0.5, 0.4, 3]] as [number, number, number][], soft: 20, brush: [{ w: 0.05, p: [0, 0, 1, 1] }], back: { how: 'blur' as const, amt: 0.4 } };
  const p = O.patch<MediaItem>(O.insertMain(base(), [newMedia('v1', 4, { id: 'd' })], 3), 'a', (i) => ({ ...i, cut }));
  // for another file only the way of cutting out counts, not the points on the old one
  const anew = { what: 'auto', soft: 20, back: { how: 'blur', amt: 0.4 } }, plain = (c: MediaItem['cut']) => JSON.parse(JSON.stringify(c ?? null));
  test('goes along with a look, as it is for the same file and anew for others', () => {
    const q = O.pasteLook(p, get(p, 'a'), ['b', 'd'], ['blend']);
    expect(plain(get(q, 'b').cut)).toEqual(anew); expect(get(q, 'd').cut).toEqual(cut);
    const r = O.applyAll(p, 'a', ['cut']);
    expect(['b', 'c', 'd'].map((x) => plain(get(r, x).cut))).toEqual([anew, anew, cut]);
  });
  test('starts anew when the file is replaced, and belongs to a still as it was then', () => {
    expect(plain(get(O.replaceAsset(p, 'a', 'v2'), 'a').cut)).toEqual(anew);
    const now = { what: 'tap' as const, at: [[0.2, 0.3, 0]] as [number, number, number][] }, f = O.freeze(p, 'a', 3, 'img', 2, now);
    expect(get(f.p, f.id).cut).toEqual(now); expect(get(f.p, 'a').cut).toEqual(cut);
    const g = O.freeze(p, 'a', 3, 'img', 2); expect(get(g.p, g.id).cut).toBeUndefined();
  });
});

describe('editing', () => {
  test('main clips sit end to end and transitions overlap them', () => {
    const p = base();
    expect(p.main.map((c) => c.start)).toEqual([0, 10, 16]);
    const q = O.patch<MediaItem>(p, 'a', (i) => ({ ...i, trans: { id: 'dissolve', dur: 1 } }));
    expect(q.main.map((c) => c.start)).toEqual([0, 9, 15]); expect(duration(q)).toBe(18);
    expect(p.main[1].start).toBe(10); // the old version is untouched, so undo works
  });
  test('splitting keeps every frame in order and hands out the ends correctly', () => {
    const p = O.patch<MediaItem>(base(), 'a', (i) => ({ ...i, in: 1, dur: 8, anim: { in: { id: 'x', dur: 1 }, out: { id: 'y', dur: 1 } }, fadeIn: 1, fadeOut: 2, trans: { id: 'dissolve', dur: 1 } }));
    const s = O.split(p, 'a', 3)!;
    const l = get(s.p, 'a'), r = get(s.p, s.right);
    expect([l.dur, r.dur, r.in, r.start]).toEqual([3, 5, 4, 3]);
    expect(l.anim?.out).toBeUndefined(); expect(r.anim?.in).toBeUndefined(); expect(l.trans).toBeUndefined(); expect(r.trans?.id).toBe('dissolve');
    expect(l.fadeOut).toBeUndefined(); expect(r.fadeOut).toBe(2);
    expect(O.split(p, 'a', 0.02)).toBeNull();
  });
  test('splitting a speed ramp changes nothing on screen', () => {
    let p = O.setSpeed(base(), 'a', 1, [[0, 1], [0.3, 0.4], [0.6, 3], [1, 1]]);
    p = O.patch<MediaItem>(p, 'a', (i) => ({ ...i, kf: { x: [{ t: 1, v: -0.2 }, { t: 6, v: 0.4, e: 'linear' }] } }));
    const a = get(p, 'a'), cut = 4.2, s = O.split(p, 'a', cut)!;
    const l = get(s.p, 'a'), r = get(s.p, s.right);
    for (const t of [0.5, 2, 4]) { expect(Math.abs(srcTime(l, t) - srcTime(a, t))).toBeLessThan(0.02); expect(tfAt(l, t).x).toBeCloseTo(tfAt(a, t).x, 1); }
    for (const t of [4.5, 6, 8]) expect(Math.abs(srcTime(r, t - r.start) - srcTime(a, t))).toBeLessThan(0.02);
    expect(srcTime(l, l.dur)).toBeCloseTo(srcTime(a, cut), 5); expect(srcTime(r, 0)).toBeCloseTo(srcTime(a, cut), 5);
    expect(srcSpan(l) + srcSpan(r)).toBeCloseTo(srcSpan(a), 5);
  });
  test('trimming stops at the ends of the footage', () => {
    const p = base();
    expect(get(O.trim(p, 'a', 'r', 50), 'a').dur).toBe(10);
    const q = O.trim(p, 'a', 'l', 4);
    expect([get(q, 'a').in, get(q, 'a').dur, get(q, 'a').start, get(q, 'b').start]).toEqual([4, 6, 0, 6]);
    expect(get(O.trim(q, 'a', 'l', -20), 'a').in).toBe(0);
    expect(get(O.trim(p, 'c', 'r', 30), 'c').dur).toBe(14); // stills can be any length
  });
  test('trimming a scene of twenty minutes or an effect over two hours takes off no more than what was pulled', () => {
    // up to ten minutes and an hour is only how long somebody can make one by pulling: under a long song or talk they are longer
    const p = O.addLayer(O.insertMain(newProject(), [newMedia('scene:nila', 1200, { id: 'x' })], 0), { ...text('y', 0, 7200) }), of = (q: Project, id: string) => [get(q, id).start, +get(q, id).dur.toFixed(3)];
    expect(of(O.trim(p, 'x', 'l', 0.5), 'x')).toEqual([0, 1199.5]); expect(of(O.trim(p, 'x', 'r', 1199), 'x')).toEqual([0, 1199]);
    expect(of(O.trim(p, 'y', 'r', 7199), 'y')).toEqual([0, 7199]); expect(of(O.trim(p, 'y', 'l', 20), 'y')).toEqual([20, 7180]);
    // pulled outwards they stay as they are, and shorter ones still grow to those lengths
    expect(of(O.trim(p, 'x', 'l', -5), 'x')).toEqual([0, 1200]); expect(of(O.trim(p, 'y', 'r', 9000), 'y')).toEqual([0, 7200]);
    expect(of(O.trim(base(), 'c', 'l', -2000), 'c')[1]).toBe(600); expect(of(O.trim(base(), 'c', 'r', 9000), 'c')[1]).toBe(3600);
  });
  test('titles stay with their clip when earlier clips change, music does not', () => {
    let p = O.addLayer(base(), newText('hi', 12, 2, { id: 't' }));
    p = O.addAudio(p, newAudio('music:x', 'song', 11, 60, { id: 'm' }));
    p = O.addAudio(p, newAudio('sfx:pop', 'pop', 12, 1, { id: 's' }));
    const q = O.trim(p, 'a', 'r', 6);
    expect([get(q, 't').start, get(q, 'm').start, get(q, 's').start]).toEqual([8, 11, 8]);
    expect(get(O.reorder(p, 'b', 0), 't').start).toBe(2);
    expect(get(O.trim({ ...p, link: false }, 'a', 'r', 6), 't').start).toBe(12);
    expect(get(O.trim(p, 'b', 'l', 11), 't').start).toBe(11); // same moment of the picture
    expect(get(O.remove(p, ['b']), 't').start).toBe(12);
  });
  test('items on a lane never overlap', () => {
    let p = base();
    for (const [id, s] of [['t1', 0], ['t2', 1], ['t3', 5]] as const) p = O.addLayer(p, newText(id, s, 3, { id }));
    expect(['t1', 't2', 't3'].map((i) => get(p, i).lane)).toEqual([0, 1, 0]);
    const q = O.move(p, 't3', 1, 0);
    expect(get(q, 't3').lane).toBe(2);
    expect(get(O.trim(p, 't1', 'r', 7), 't3').lane).not.toBe(get(O.trim(p, 't1', 'r', 7), 't1').lane);
    expect(get(O.remove(p, ['t1', 't3']), 't2').lane).toBe(0);
  });
  test('speed keeps the footage and changes the length', () => {
    const p = O.setSpeed(base(), 'a', 2);
    expect([get(p, 'a').dur, srcSpan(get(p, 'a')), get(p, 'b').start]).toEqual([5, 10, 5]);
    expect(get(O.setSpeed(base(), 'a', 500), 'a').speed).toBe(100); expect(get(O.setSpeed(base(), 'a', 100), 'a').dur).toBeCloseTo(0.1, 6);
    const short = O.trim(base(), 'a', 'r', 2); expect(get(O.setSpeed(short, 'a', 100), 'a')).toMatchObject({ speed: 20, dur: 0.1 });
    const q = O.setSpeed(p, 'a', 1, [[0, 3], [0.5, 0.5], [1, 3]]);
    expect(srcSpan(get(q, 'a'))).toBeCloseTo(10, 5); expect(srcTime(get(q, 'a'), get(q, 'a').dur)).toBeCloseTo(10, 2);
  });
  test('what moves goes on moving the same way when a clip becomes a layer, and when it comes back', () => {
    const at = (p: Project, id: string, t: number) => { const { x, y, scale, rot, opacity } = tfAt(get(p, id), t); return [x, y, scale, rot, opacity].map((v) => +v.toFixed(3)); };
    const zoom = { scale: [{ t: 0, v: 1 }, { t: 4, v: 1.5 }], x: [{ t: 0, v: 0 }, { t: 4, v: 0.1 }], opacity: [{ t: 0, v: 0 }, { t: 1, v: 1 }] };
    const p = O.patch<MediaItem>(base(), 'b', (i) => ({ ...i, kf: zoom })), o = O.toOverlay(p, 'b'), back = O.toMain(o, 'b');
    expect([at(o, 'b', 0), at(o, 'b', 4)]).toEqual([[0, 0, 0.6, 0, 0], [0.1, 0, 0.9, 0, 1]]);
    expect([at(back, 'b', 0), at(back, 'b', 4)]).toEqual([at(p, 'b', 0), at(p, 'b', 4)]);
    // one that grows in a corner, half see-through and mirrored, fills the picture then
    const small = newMedia('v2', 4, { id: 'z', tf: { x: 0.3, y: -0.3, scale: 0.4, rot: 10, opacity: 0.5, flipX: true }, kf: { x: [{ t: 0, v: 0.3 }], y: [{ t: 0, v: -0.3 }], rot: [{ t: 0, v: 10 }, { t: 2, v: 20 }], scale: [{ t: 0, v: 0.4 }, { t: 2, v: 0.5 }], opacity: [{ t: 0, v: 0.5 }] } });
    const m = O.toMain(O.addLayer(base(), small), 'z');
    expect([at(m, 'z', 0), at(m, 'z', 2), get(m, 'z').tf.flipX]).toEqual([[0, 0, 1, 0, 1], [0, 0, 1.25, 10, 1], true]);
    // one that grows from its corner to the whole picture does the same on the main track, and a strong zoom has its old size again
    const corner = newMedia('v2', 4, { id: 'z', tf: { x: 0.33, y: -0.33, scale: 0.25, rot: 0, opacity: 1 }, kf: { x: [{ t: 0, v: 0.33 }, { t: 2, v: 0 }], y: [{ t: 0, v: -0.33 }, { t: 2, v: 0 }], scale: [{ t: 0, v: 0.25 }, { t: 2, v: 1 }] } });
    const grown = O.toMain(O.addLayer(base(), corner), 'z'); expect([at(grown, 'z', 0), at(grown, 'z', 2)]).toEqual([[0.33, -0.33, 0.25, 0, 1], [0, 0, 1, 0, 1]]); expect(get(grown, 'z').tf).toMatchObject({ x: 0, y: 0, scale: 1 });
    const far = O.patch<MediaItem>(base(), 'b', (i) => ({ ...i, kf: { scale: [{ t: 0, v: 1 }, { t: 4, v: 3 }] } })); expect(at(O.toMain(O.toOverlay(far, 'b'), 'b'), 'b', 4)).toEqual([0, 0, 3, 0, 1]);
    // one that comes in from outside ends where it did, one that is moved a little fills the picture, and a fade that begins where the layer rests stays one
    const ends = (tf: Partial<MediaItem['tf']>, kf: NonNullable<MediaItem['kf']>) => { const l = O.addLayer(base(), newMedia('v2', 4, { id: 'z', tf: { x: 0, y: 0, scale: 1, rot: 0, opacity: 1, ...tf }, kf })), n = O.toMain(l, 'z'); return [at(l, 'z', 4), at(n, 'z', 0), at(n, 'z', 4)]; };
    const [there, from, to] = ends({ x: -1 }, { x: [{ t: 0, v: -1 }, { t: 1, v: 0 }] }); expect([from, to]).toEqual([[-1, 0, 1, 0, 1], there]); expect(there).toEqual([0, 0, 1, 0, 1]);
    expect(ends({ y: 0.8, scale: 0.4 }, { y: [{ t: 0, v: 0.8 }, { t: 1, v: 0.1 }] })[2]).toEqual([0, 0.1, 1, 0, 1]); expect(ends({ scale: 0.05 }, { scale: [{ t: 0, v: 0.05 }, { t: 1, v: 0.55 }] })[2]).toEqual([0, 0, 0.55, 0, 1]);
    expect(ends({ x: 0.3, y: 0.3, scale: 0.3 }, { x: [{ t: 0, v: 0.3 }, { t: 4, v: 0.25 }], y: [{ t: 0, v: 0.3 }] }).slice(1)).toEqual([[0, 0, 1, 0, 1], [-0.05, 0, 1, 0, 1]]);
    expect(ends({ opacity: 0.1 }, { opacity: [{ t: 0, v: 0.1 }, { t: 1, v: 1 }] }).slice(1)).toEqual([[0, 0, 1, 0, 0.1], [0, 0, 1, 0, 1]]);
  });
  test('a copy comes behind the first one, or lies on the last pictures of the film where that would be behind them', () => {
    const film = O.addLayer(O.addLayer(base(), text('t', 1, 3)), text('u', 5, 2)), end = duration(film), late = O.addLayer(base(), text('t', end - 3, 3));
    const copy = (p: Project, id: string) => { const r = O.duplicate(p, id)!, i = get(r.p, r.id); return [i.start, duration(r.p)]; };
    expect(copy(film, 't')).toEqual([4, end]); expect(copy(late, 't')).toEqual([end - 3, end]); expect(copy(O.addLayer(base(), text('t', end - 5, 3)), 't')).toEqual([end - 3, end]);
    const song = O.addAudio(base(), { ...newAudio('v1', 'n', 0, end), id: 'm' }); expect(copy(song, 'm')).toEqual([0, end]);
    // several at once keep their distance, and what goes on behind the pictures already may go on
    const two = O.duplicateAll(film, ['t', 'u']); expect(two.ids.map((id) => get(two.p, id).start)).toEqual([7, 11]);
    // where both are seen at once the copy lies a little aside, also when it moves; behind the first one it has its place
    const where = (p: Project, id: string, over = false) => { const r = O.duplicate(p, id, over)!, a = tfAt(get(p, id), 1), b = tfAt(get(r.p, r.id), 1); return [b.x - a.x, b.y - a.y].map((v) => +v.toFixed(3)); };
    const moving = O.patch(late, 't', (i) => ({ ...i, kf: { x: [{ t: 0, v: 0 }, { t: 2, v: 0.4 }] } }) as typeof i);
    for (const p of [late, moving]) expect(where(p, 't')).toEqual([0.06, 0.05]); expect(where(film, 't')).toEqual([0, 0]); expect(where(film, 't', true)).toEqual([0.06, 0.05]);
    const over = O.duplicate(film, 't', true)!; expect(get(over.p, over.id)).toMatchObject({ start: 1, dur: 3 }); expect(get(over.p, over.id).lane).not.toBe(get(film, 't').lane);
    const last = O.addLayer(late, text('u', end - 5, 1)), both = O.duplicateAll(last, ['t', 'u']); expect(both.ids.map((id) => +(get(both.p, id).tf.x).toFixed(3))).toEqual([0.06, 0.06]); expect(both.ids.map((id) => get(both.p, id).start).sort((a, b) => a - b)).toEqual([end - 5, end - 3]); expect(duration(both.p)).toBe(end);
    expect(copy(O.addLayer(base(), text('t', end - 1, 3)), 't')).toEqual([end + 2, end + 5]); expect(copy(O.addLayer(newProject(), text('t', 0, 3)), 't')).toEqual([3, 6]);
  });
  test('freeze frame, replace, detach sound, overlay and back', () => {
    const p = base();
    const f = O.freeze(p, 'a', 4, 'img', 2);
    expect(f.p.main.map((c) => c.asset)).toEqual(['v1', 'img', 'v1', 'v2', 'img']); expect(duration(f.p)).toBe(21);
    const r = get(O.replaceAsset(p, 'a', 'v2'), 'a');
    expect(r.dur * r.speed).toBeCloseTo(6, 5); expect(r.speed).toBeGreaterThanOrEqual(0.5);
    const d = O.detachAudio(p, 'a')!;
    expect(d.p.audio[0]).toMatchObject({ asset: 'v1', start: 0, dur: 10 }); expect(get(d.p, 'a').muted).toBe(true);
    const set = { vol: 0.7, pitch: 3, eq: [1, 2, 3, 4, 5], even: true, voice: 'robot', kf: { vol: [{ t: 1, v: 0.2 }] } };
    expect(O.detachAudio(O.patch(p, 'a', (i) => ({ ...i, ...set }) as typeof i), 'a')!.p.audio[0]).toMatchObject(set);
    const o = O.toOverlay(p, 'b');
    expect(o.main.length).toBe(2); expect(o.layers[0]).toMatchObject({ id: 'b', kind: 'media' });
    expect(O.toMain(o, 'b').main.length).toBe(3);
  });
  test('keyframes record moves, toggle off, and keep the picture still', () => {
    let i = newMedia('v1', 10);
    i = O.toggleKey(i, 1);
    i = O.place(i, 4, { x: 0.3 });
    expect(tfAt(i, 1).x).toBe(0); expect(tfAt(i, 4).x).toBeCloseTo(0.3); expect(O.keyTimes(i)).toEqual([1, 4]);
    i = O.toggleKey(i, 4);
    expect(O.keyTimes(i)).toEqual([1]);
    i = O.toggleKey(i, 1);
    expect(i.kf).toBeUndefined();
    expect(O.place(newMedia('v1', 5), 2, { scale: 2 }).tf.scale).toBe(2);
  });
});
