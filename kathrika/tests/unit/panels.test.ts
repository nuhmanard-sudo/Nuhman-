import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { TEMPLATES } from '@/data/templates';
import { TITLES } from '@/data/titles';
import { goodProject } from '@/engine/check';
import { collageOf, STILL, tidy } from '@/engine/collage';
import { assets } from '@/engine/media/assets';
import { duration, newAudio, newMedia, newProject, srcTime, newSticker, newText, tfAt, type LayerItem, type Mask, type MediaItem, type Project, type StickerItem, type Stroke, type TextItem } from '@/engine/model';
import { addAudio, addLayer, all, combine, compIdOf, duplicate, duplicateAll, find, hasKeys, insertMain, members, patch, place, setCanvas, setGroup, splitAll, toggleKey, uncombine } from '@/engine/ops';
import { addArea, addColorLayer, addFxLayer, addOver, addSound, addSticker, addText, addTitle, copySel, deleteSel, splitHere } from '@/ui/actions';
import { apartSel, copyItems, pasteItems, trimTo } from '@/ui/arrange';
import { boxOf, cutTo, onCanvas, SHAPES } from '@/ui/geometry';
import { Opacity, PlacePanel, turnTo } from '@/ui/panels/clip';
import { add, redrawn } from '@/ui/panels/draw';
import { shapeFor, wordsFor } from '@/ui/panels/mask';
import { asTemplate, templateOf } from '@/ui/projects';
import { chooseMany, chooseNone, chosenIds, edit, project, sel, undo } from '@/ui/state';
import { fillTemplate } from '@/ui/templates';

/** Where the line stands: there is no player here. `ruler` measures words, where a test needs their size. */
const line = vi.hoisted(() => ({ t: 0, ruler: false }));
vi.mock('@/ui/state', async (real) => {
  const { layoutText } = await import('@/engine/text/layout'), comp = { layout: (i: TextItem, p: Project) => layoutText(i.text, i.style, i.style.vert ? p.h : p.w, Math.min(p.w, p.h), i.marks) };
  return { ...(await real<typeof import('@/ui/state')>()), now: () => line.t, thePlayer: () => (line.ruler ? { comp } : null) };
});

beforeAll(() => {
  vi.stubGlobal('window', { setTimeout: () => 0 }); // a changed project is not written down
  // every letter is as wide as it is long in this ruler
  vi.stubGlobal('FontFace', class { load() { return new Promise(() => {}); } });
  vi.stubGlobal('document', { baseURI: 'http://x/', fonts: { add() {} }, createElement: () => ({ getContext: () => ({ font: '', measureText: (s: string) => ({ width: [...s].length * 10, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2, actualBoundingBoxLeft: 0, actualBoundingBoxRight: [...s].length * 10 }) }) }) });
  return () => vi.unstubAllGlobals();
});
beforeEach(() => {
  const a = (id: string, w: number, h: number) => [id, { id, kind: 'video', name: id, mime: '', size: 0, w, h, dur: 20, audio: true, created: 0 }] as const;
  assets.value = new Map([a('wide', 1920, 1080), a('tall', 1080, 1920)]);
  line.t = 0; line.ruler = false;
});
const film = (over: Partial<MediaItem> = {}, w = 1080, h = 1920): Project => insertMain(newProject({ w, h }), [newMedia('wide', 10, { id: 'c', ...over })], 0);
const get = <T = MediaItem>(p: Project, id: string) => find(p, id)!.item as T;

describe('drawing on the picture', () => {
  const stroke = (...p: number[]): Stroke => ({ p, w: 2, c: '#ff0000', pen: 'pen' });
  const art = () => project.peek()!.layers.map((l) => (l as StickerItem).art!.strokes.length);
  /** Where the points of a line are seen on the canvas, `t` seconds into the drawing. */
  const seen = (p: Project, i: StickerItem, n: number, t: number) => {
    const f = tfAt(i, t), k = (Math.min(p.w, p.h) / 100) * f.scale, r = (f.rot * Math.PI) / 180, q = i.art!.strokes[n].p;
    return Array.from({ length: q.length / 2 }, (_, m) => { const x = q[2 * m] * k * (f.flipX ? -1 : 1), y = q[2 * m + 1] * k; return [p.w * (0.5 + f.x) + x * Math.cos(r) - y * Math.sin(r), p.h * (0.5 + f.y) + x * Math.sin(r) + y * Math.cos(r)]; }).flat();
  };
  const apart = (a: number[], b: number[]) => Math.max(...a.map((v, n) => Math.abs(v - b[n])));

  it('adds a line to the drawing that is in the picture, and begins a new one where that is over', () => {
    project.value = film();
    line.t = 0.5; add(stroke(-10, 0, 10, 0));
    const id = sel.peek();
    line.t = 2; add(stroke(-10, 5, 10, 5)); expect(art()).toEqual([2]);
    line.t = 5; add(stroke(-10, 9, 10, 9)); expect(art()).toEqual([2, 1]);
    const n = get<StickerItem>(project.peek()!, sel.peek()!); expect(n.id).not.toBe(id); expect(n.start).toBe(5);
    // the picture still to be seen when the film is over is that of its last moment
    line.t = 9; add(stroke(-10, 0, 10, 0)); line.t = 10; add(stroke(-10, 3, 10, 3)); expect(art()).toEqual([2, 1, 2]);
    // nobody sees a line on a layer that is switched off
    project.value = { ...project.peek()!, layers: project.peek()!.layers.map((l) => ({ ...l, off: true })) }; add(stroke(-10, 6, 10, 6)); expect(art()).toEqual([2, 1, 2, 1]);
  });
  it('lies on the last seconds where the film is over, which does not get longer', () => {
    for (const [dur, at, start] of [[10, 10, 7], [10, 9.7, 7], [2, 2, 0]]) {
      project.value = film({ dur }); sel.value = null;
      line.t = 0.1; add(stroke(-10, 0, 10, 0)); sel.value = null;
      line.t = at; add(stroke(-10, 3, 10, 3)); add(stroke(-10, 6, 10, 6)); // the second line is still seen there, too
      expect(art()).toEqual([1, 2]); expect(get<StickerItem>(project.peek()!, sel.peek()!)).toMatchObject({ start, dur: Math.min(3, dur) }); expect(duration(project.peek()!)).toBe(dur);
    }
    project.value = newProject(); line.t = 0; add(stroke(-10, 0, 10, 0)); expect(project.peek()!.layers[0]).toMatchObject({ start: 0, dur: 3 });
  });
  it('leaves what was drawn before where it is, at every moment of a movement', () => {
    const p = film(), plain = newSticker('drawing', 0, 3, { art: { w: 22, h: 12, strokes: [stroke(-10, -5, 10, 5)] }, tf: { x: 0.1, y: -0.2, scale: 1.4, rot: 20, opacity: 1, flipX: true } });
    const moving = place(place(toggleKey(plain, 0.2), 1.5, { x: -0.2, scale: 0.7, rot: 80 }), 2.8, { x: 0.3, y: 0.3, scale: 2.5 });
    for (const [i, times] of [[plain, [1]], [moving, [0, 0.2, 0.9, 1.5, 2.2, 3]]] as [StickerItem, number[]][]) for (const more of [stroke(40, 30, 60, 35), stroke(-70, 2, -50, 8)]) {
      const n = redrawn(p, i, [...i.art!.strokes, more], 1)!;
      for (const t of times) expect(apart(seen(p, n, 0, t), seen(p, i, 0, t)), String(t)).toBeLessThan(0.3);
      expect(hasKeys(n, 'place')).toBe(i === moving); if (i === moving) expect(n.kf).toBe(i.kf);
      // the paper is large enough for the new line, and goes back with it
      const a = n.art!; for (const s of a.strokes) s.p.forEach((v, k) => expect(Math.abs(v)).toBeLessThan((k % 2 ? a.h : a.w) / 2));
      expect(redrawn(p, n, n.art!.strokes.slice(0, 1), 1)!.art!.w).toBeLessThan(25);
    }
    expect(redrawn(p, moving, [], 1)).toBeNull();
  });
});

describe('how much one can see through an item', () => {
  it('is shown and changed where the line is, also with keyframes', () => {
    for (const i of [newText('a', 0, 4), newSticker('heart', 0, 4)]) {
      project.value = addLayer(film(), toggleKey(i, 1)); line.t = 3;
      const now = () => tfAt(get<typeof i>(project.peek()!, i.id), 3).opacity, slider = () => (Opacity({ i: get<typeof i>(project.peek()!, i.id) }) as unknown as { props: { value: number; onInput(v: number): void } }).props;
      slider().onInput(20);
      expect(now()).toBeCloseTo(0.2); expect(slider().value).toBe(20);
      line.t = 0; expect(slider().value).toBe(100);
    }
  });
});

describe('a picture that is cut to a shape', () => {
  const px = (p: Project, id = 'c') => { const f = get(p, id).frame!; return [f[0] * p.w, f[1] * p.h].map((v) => Math.round(v)); };
  const cut = (p: Project, r: string, id = 'c') => patch<MediaItem>(p, id, (i) => ({ ...i, frame: cutTo(p, i, SHAPES[r]) }));
  /** Its size after each of the shapes, tried one after the other. */
  const tried = (p: Project, id: string, ...r: string[]) => r.map((x) => px((p = cut(p, x, id)), id).join('x'));
  const windows = (p: Project) => [...p.main, ...p.layers].filter((i): i is MediaItem => i.kind === 'media' && !!i.frame), frames = (p: Project) => windows(p).map((i) => i.frame);
  /** A film from a template of the app, and one from the template that a person made of it: that says nothing about where it comes from. */
  const both = (id: string) => { const files = [assets.value.get('wide')!], p = fillTemplate(TEMPLATES.find((d) => d.id === id)!, files); return [p, fillTemplate(templateOf({ id: 'mine', name: 'n', p: asTemplate(p) }), files)]; };
  /** With a title at its beginning. */
  const titled = (p: Project) => { project.value = p; line.t = 0; addTitle('low-handle'); const q = project.peek()!; return [q, windows(q).find((l) => l.title)!.id] as const; };
  /** The pictures of a split screen, lying side by side in a film of their own. */
  const apart = () => { const sub = tidy(newProject(collageOf(['wide', 'tall', 'wide', 'tall'].map((x) => newMedia(x, 3))))); return uncombine(insertMain(newProject(), [newMedia(compIdOf(sub), 3, { id: 'k', sub })], 0), 'k')!.p; };

  it('is cut out of the whole picture, whatever it was cut to before', () => {
    // of one that fills the canvas, what can be seen of it: a larger window would change nothing
    expect(tried(film({ fit: 'fill' }), 'c', '1:1', '9:16', '1:1', '9:16', '16:9', '9:16')).toEqual(['1080x1080', '1080x1920', '1080x1080', '1080x1920', '1080x608', '1080x1920']);
    expect(tried(film(), 'c', '1:1', '9:16', '16:9', '4:5', '1:1')).toEqual(['608x608', '342x608', '1080x608', '486x608', '608x608']);
    // what an earlier version had made small, or stretched with the canvas
    for (const frame of [[0.2, 0.2 * (1080 / 1920)], [0.5, 0.1]] as [number, number][]) { expect(tried(film({ fit: 'fill', frame }), 'c', '1:1')).toEqual(['1080x1080']); expect(tried(addLayer(film(), newMedia('wide', 3, { id: 'o', frame })), 'o', '1:1')).toEqual(['608x608']); }
  });
  it('stays about as large as it is where a template, a collage or a title made it small', () => {
    for (const p of both('biz-product')) expect(tried(p, windows(p)[0].id, '1:1', '9:16', '16:9', '1:1', '9:16')).toEqual(['778x778', '437x778', '778x437', '778x778', '437x778']);
    for (const p of both('grid-nine')) expect(tried(p, windows(p)[0].id, '1:1', '9:16', '16:9', '1:1')).toEqual(['338x338', '190x338', '338x190', '338x338']);
    const s = apart(); expect(tried(s, windows(s)[0].id, '1:1', '9:16', '16:9', '1:1')).toEqual(['514x514', '289x514', '514x289', '514x514']);
    expect(tried(...titled(film()), '16:9', '9:16', '1:1')).toEqual(['140x79', '79x140', '140x140']);
  });
  it('keeps its shape on another canvas, and has its old size on the way back', () => {
    for (const fit of ['fit', 'fill'] as const) for (const r of Object.keys(SHAPES)) for (const [w, h] of [[1920, 1080], [1080, 1080], [1080, 1350]]) {
      const p = cut(film({ fit }), r), q = onCanvas(p, w, h), back = onCanvas(q, p.w, p.h), [a, b] = get(q, 'c').frame!;
      expect((a * w) / (b * h), `${fit} ${r} ${w}x${h}`).toBeCloseTo(SHAPES[r], 6);
      expect(px(q)).toEqual(px(cut(film({ fit }, w, h), r))); // as if it was cut there
      expect(px(back)).toEqual(px(p));
    }
    // the same for a picture in the picture, and for one that something else made smaller
    const small = addLayer(film(), newMedia('tall', 3, { id: 'over', frame: [0.25, (0.25 * 1080) / 1920] })), wide = onCanvas(small, 1920, 1080), [a, b] = get(wide, 'over').frame!;
    expect(a * 1920).toBeCloseTo(b * 1080); expect(px(onCanvas(wide, 1080, 1920), 'over')).toEqual([270, 270]);
  });
  it('gets larger and smaller with Fill and Fit, but not where it belongs to a template', () => {
    /** Presses one of the two, which are the first thing in the sheet for the place. */
    const tap = (v: 'fit' | 'fill') => { PlacePanel()!.props.children[0].props.children[0].props.onPick(v); return project.peek()!; };
    for (const id of ['c', 'o']) {
      project.value = cut(addLayer(film(), newMedia('wide', 3, { id: 'o' })), '1:1', id); sel.value = id; expect(px(project.peek()!, id)).toEqual([608, 608]);
      expect(px(tap('fill'), id)).toEqual([1080, 1080]); expect(px(onCanvas(project.peek()!, 1920, 1080), id)).toEqual([1080, 1080]); expect(px(tap('fit'), id)).toEqual([608, 608]);
    }
    for (const p of both('wed-gold')) { const { id, frame } = windows(p)[0]; project.value = p; sel.value = id; for (const v of ['fit', 'fill'] as const) expect(get(tap(v), id)).toMatchObject({ fit: v, frame }); }
    // one tap is one step for Undo, also when the clip lay somewhere else
    for (const tf of [{}, { x: 0.2, scale: 2 }]) { const p = patch<MediaItem>(film(), 'c', (i) => ({ ...i, tf: { ...i.tf, ...tf } })); project.value = p; sel.value = 'c'; expect(get(tap('fill'), 'c')).toMatchObject({ fit: 'fill', tf: { x: 0, y: 0, scale: 1 } }); undo(); expect(project.peek()).toBe(p); }
  });
  it('keeps the plates of a title in step with its words', () => {
    for (const f of [film(), ...both('biz-product')]) { const [p, id] = titled(f); expect(px(p, id)).toEqual([140, 140]); expect(px(onCanvas(p, 1920, 1080), id)).toEqual([140, 140]); }
  });
  it('is something else than the windows of templates and collages, which are shares of the canvas', () => {
    let n = 0;
    for (const d of TEMPLATES) for (const p of both(d.id)) for (const [w, h] of [[1920, 1080], [1080, 1920], [1080, 1080]]) { expect(frames(onCanvas(p, w, h)), d.id).toEqual(frames(p)); n += frames(p).length; }
    expect(n).toBeGreaterThan(600);
    const c = tidy(newProject({ w: 1080, h: 1080, ...collageOf(['wide', 'tall', 'wide', 'tall'].map((x) => newMedia(x, 3))) }));
    for (const p of [c, apart()]) expect(onCanvas(p, 1920, 1080)).toEqual(setCanvas(p, 1920, 1080));
  });
  it('goes with the canvas of a photo while that is cropped, and one that fills it goes on doing so', () => {
    const photo: Project = { ...film({}, 1920, 1080), photo: true };
    /** What the crop does to a photo: the canvas takes its new shape. */
    const crop = (p: Project, w: number) => onCanvas({ ...p, main: p.main.map((i) => ({ ...i, crop: { x: 0, y: 0, w, h: 1, turn: 0 as const } })) }, 1920 * w, 1080, p);
    expect(get(crop(cut(photo, '16:9'), 0.5), 'c').frame).toEqual([1, 1]);
    let p = cut(photo, '1:1');
    expect([0.9, 0.7, 0.5, 0.4, 0.6].map((w) => px((p = crop(p, w))))).toEqual([1080, 1080, 960, 768, 1080].map((s) => [s, s]));
  });
});

describe('the parts of a title', () => {
  const parts = (p: Project) => p.layers.filter((l): l is Exclude<LayerItem, { kind: 'fx' | 'adjust' }> => !!l.title && 'tf' in l);
  /** Distances from the first part, sizes of plates and widths of lines, in shares of the short side. */
  const built = (p: Project, t = 0) => {
    const s = Math.min(p.w, p.h), l = parts(p), at = (i: (typeof l)[number]) => tfAt(i, t);
    return l.flatMap((i) => [(at(i).x - at(l[0]).x) * p.w, (at(i).y - at(l[0]).y) * p.h, ...(i.kind === 'media' && i.frame ? [i.frame[0] * p.w, i.frame[1] * p.h] : []), ...(i.kind === 'text' ? [i.style.width * (i.style.vert ? p.h : p.w)] : [])]).map((v) => v / s);
  };
  const same = (a: number[], b: number[]) => a.length === b.length && a.every((v, n) => Math.abs(v - b[n]) < 1e-9);
  const titled = (id: string, p = film()) => { project.value = p; sel.value = null; line.t = 0; addTitle(id); return project.peek()!; };

  it('keep their distances on another canvas, as the words keep their size, and come back to where they were', () => {
    expect(TITLES.length).toBeGreaterThan(30);
    for (const d of TITLES) {
      const p = titled(d.id);
      for (const [w, h] of [[1920, 1080], [1080, 1080], [1080, 1350], [3840, 2160]]) {
        const q = onCanvas(p, w, h), back = onCanvas(q, p.w, p.h);
        expect(same(built(q), built(p)), `${d.id} ${w}x${h}`).toBe(true);
        for (const i of parts(q)) expect(Math.max(Math.abs(i.tf.x), Math.abs(i.tf.y)), d.id).toBeLessThanOrEqual(0.5 + 1e-9);
        parts(back).forEach((i, n) => { const o = parts(p)[n].tf; expect(i.tf.x).toBeCloseTo(o.x, 6); expect(i.tf.y).toBeCloseTo(o.y, 6); });
      }
      expect(onCanvas(p, p.w, p.h)).toBe(p);
    }
  });
  it('do so in the middle of a movement as well, and near the edge they stay in the picture', () => {
    const p = titled('big-versus'), id = parts(p)[0].id, moving = patch(p, id, (x) => place(place(toggleKey(x as MediaItem, 0), 1, { x: -0.1, y: 0.1 }), 2, { x: -0.3, y: 0.05 })), q = onCanvas(moving, 1920, 1080);
    for (const t of [0, 0.6, 1, 1.7, 2.5]) expect(same(built(q, t), built(moving, t)), String(t)).toBe(true);
    const low = { ...p, layers: p.layers.map((l) => ('tf' in l ? { ...l, tf: { ...l.tf, y: l.tf.y + 0.44 } } : l)) };
    for (const i of parts(onCanvas(low, 1920, 1080))) expect(i.tf.y).toBeLessThanOrEqual(0.5);
  });
  /** How far a title reaches to the left, right, top and bottom, in shares of the canvas from its middle. */
  const reach = (p: Project) => {
    const b = parts(p).map((i) => boxOf(p, i, i.start + i.dur / 2)!), side = (f: (x: (typeof b)[number], w: number, h: number) => number) => b.map((x) => { const a = (x.rot * Math.PI) / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)); return f(x, (x.w * c + x.h * s) / 2, (x.w * s + x.h * c) / 2); });
    return [Math.min(...side((x, w) => x.cx - w)) / p.w - 0.5, Math.max(...side((x, w) => x.cx + w)) / p.w - 0.5, Math.min(...side((x, _, h) => x.cy - h)) / p.h - 0.5, Math.max(...side((x, _, h) => x.cy + h)) / p.h - 0.5];
  };
  const shift = (p: Project, x: number, y: number): Project => ({ ...p, layers: p.layers.map((i) => ('tf' in i ? { ...i, tf: { ...i.tf, x: i.tf.x + x, y: i.tf.y + y } } : i)) });
  it('stay in the picture with all of their words, wherever they were put before', () => {
    const wide = new Set<string>();
    for (const d of TITLES) for (const [w, h, W, H] of [[1920, 1080, 1080, 1920], [1920, 1080, 1080, 1080], [1080, 1920, 1920, 1080]]) {
      line.ruler = false; const p = titled(d.id, film({}, w, h)); line.ruler = true; const [l, r, o, u] = reach(p);
      for (const [x, y] of [[-0.48 - l, 0], [0.48 - r, 0], [-0.48 - l, 0.48 - u], [0.48 - r, -0.48 - o]]) {
        const moved = shift(p, x, y), was = reach(moved), q = onCanvas(moved, W, H), a = reach(q), what = `${d.id} ${w}x${h} to ${W}x${H}, ${a.map((v) => v.toFixed(2))}`;
        expect(same(built(q), built(p)), what).toBe(true);
        // the paper of one sticks out by a hair where it belongs, and goes on doing so; one that is larger than the picture sticks out on both sides alike
        for (const [n, m, k] of [[0, 1, (Math.min(W, H) * w) / W], [2, 3, (Math.min(W, H) * h) / H]]) {
          const out = (v: number) => 0.5 + (Math.max(0, v - 0.5) * k) / Math.min(w, h) + 1e-6;
          if (a[m] - a[n] <= 1) { expect(-a[n], what).toBeLessThanOrEqual(out(-was[n])); expect(a[m], what).toBeLessThanOrEqual(out(was[m])); } else { expect(a[n] + a[m], what).toBeCloseTo(0, 6); wide.add(d.id); }
        }
      }
    }
    expect([...wide]).toEqual([]);
  });
  it('come back to their corner when shapes are tried one after the other, and when a cropped photo is opened again', () => {
    const at = (p: Project) => parts(p).flatMap((i) => [i.tf.x, i.tf.y]), corner = (id: string, on: Project) => { line.ruler = false; const p = titled(id, on); line.ruler = true; const [l, , , u] = reach(p); return shift(p, -0.46 - l, 0.46 - u); }, now = () => project.peek()!;
    let moved = 0;
    for (const d of TITLES) {
      const p = corner(d.id, film({}, 1920, 1080)), back = () => { turnTo(1920, 1080); expect(same(at(now()), at(p)), d.id).toBe(true); };
      project.value = p; turnTo(1080, 1920); turnTo(1080, 1080); if (!same(at(onCanvas(now(), 1920, 1080)), at(p))) moved++; back();
      turnTo(1080, 1920); turnTo(1080, 1080); undo(); expect(now().h).toBe(1920); back();
      // something else that was done meanwhile stays
      turnTo(1080, 1920); edit((q) => ({ ...q, bg: { t: 'color', c: '#123456' } })); turnTo(1080, 1080); expect(now()).toMatchObject({ w: 1080, h: 1080, bg: { c: '#123456' } });
      let q = corner(d.id, { ...film({}, 1600, 1200), photo: true }); const first = at(q);
      for (const w of [0.8, 0.6, 0.4, 0.6, 0.8, 1]) q = onCanvas(patch<MediaItem>(q, 'c', (i) => ({ ...i, crop: { x: 0, y: 0, w, h: 1, turn: 0 } })), 1600 * w, 1200, q);
      at(q).forEach((v, n) => expect(Math.abs(v - first[n]), d.id).toBeLessThan(0.011));
    }
    expect(moved).toBeGreaterThan(20); // they do have to make room
  });
  it('stay where they are at a cut, too: its pieces are one title on every canvas', () => {
    for (const d of TITLES) for (const [w, h, W, H] of [[1920, 1080, 1080, 1920], [1080, 1920, 1920, 1080]]) {
      line.ruler = false; const p0 = titled(d.id, film({}, w, h)), end = Math.max(...p0.layers.map((l) => l.start + l.dur)); line.ruler = true; const [l, , , u] = reach(p0), p = shift(p0, -0.46 - l, 0.46 - u);
      // also where the first piece has only some of its parts, because the others come a moment later
      const starts = p.layers.map((i) => i.start), late = Math.max(...starts), c = [end * 0.8, end * 0.5, ...(late > 0.11 ? [late - 0.005] : [])].reduce((q, t) => splitAll(q, t), p), whole = onCanvas(p, W, H), q = onCanvas(c, W, H);
      for (const i of parts(q)) { const o = parts(whole).find((x) => x.kind === i.kind && (x as TextItem).text === (i as TextItem).text && x.lane === i.lane)!; expect(Math.abs(i.tf.x - o.tf.x) + Math.abs(i.tf.y - o.tf.y), `${d.id} ${w}x${h}`).toBeLessThan(1e-9); }
    }
  });
  it('are shares of the canvas once somebody has pulled them far apart', () => {
    const p = titled('big-two'), [a, b] = parts(p), far = { ...p, layers: p.layers.map((l) => (l.id === a.id ? { ...a, tf: { ...a.tf, y: -0.42 } } : l.id === b.id ? { ...b, tf: { ...b.tf, y: 0.42 } } : l)) };
    expect(parts(onCanvas(far, 1920, 1080)).map((i) => i.tf.y)).toEqual([-0.42, 0.42]);
  });
  it('keep their shape also when they are pasted into a film of another shape, or come out of a clip that was combined on one', () => {
    for (const d of ['big-versus', 'low-handle', 'info-list']) {
      const square = newMedia('tall', 3, { id: 'over', frame: [0.25, (0.25 * 1080) / 1920] }), p = addLayer(titled(d), square), ids = [...parts(p).map((i) => i.id), 'over'];
      const right = (q: Project) => { const o = q.layers.find((l): l is MediaItem => l.kind === 'media' && !l.title)!; expect(same(built(q), built(p)), d).toBe(true); expect(o.frame![0] * q.w).toBeCloseTo(o.frame![1] * q.h); };
      project.value = p; chooseMany(ids); copyItems(); chooseNone();
      project.value = film({}, 1920, 1080); line.t = 4; pasteItems(); right(project.peek()!); expect(Math.min(...parts(project.peek()!).map((i) => i.start))).toBeCloseTo(4);
      const c = combine(p, ids)!; project.value = onCanvas(c.p, 1920, 1080); chooseNone(); sel.value = c.id; apartSel(); right(project.peek()!);
      chooseNone();
    }
  });
});

describe('something new', () => {
  const made = () => get(project.peek()!, sel.peek()!), put = (p: Project, at: number, f: () => void) => { project.value = p; sel.value = null; line.t = at; f(); return project.peek()!; }, same = (a: object, b: object) => JSON.stringify(a) === JSON.stringify(b);
  const layers = { text: () => { addText(); }, sticker: () => addSticker('heart'), effect: () => addFxLayer('glitch', 1), colour: () => addColorLayer({}) };

  it('lies on the last seconds where the film is over, which does not get longer', () => {
    for (const [at, start, dur] of [[2, 2, 3], [8.5, 8.5, 1.5], [9.3, 9, 1], [9.8, 7, 3], [10, 7, 3]]) for (const [what, f] of Object.entries(layers)) {
      expect(duration(put(film(), at, f)), what).toBe(10);
      expect(made().start, `${what} ${at}`).toBeCloseTo(start); expect(made().dur, `${what} ${at}`).toBeCloseTo(dur);
    }
    for (const d of TITLES) for (const at of [9, 10]) { const p = put(film(), at, () => addTitle(d.id)), l = p.layers.map((i) => [i.start, i.start + i.dur]).flat(); expect(Math.max(...l), d.id).toBeLessThanOrEqual(10 + 1e-6); expect(Math.min(...l)).toBeLessThan(9); }
    expect(duration(put(film({ dur: 2 }), 2, layers.text))).toBe(2); expect(made()).toMatchObject({ start: 0, dur: 2 });
    put(film(), 10, addArea); expect(made()).toMatchObject({ start: 0, dur: 10 }); // the spot is hidden for the whole clip there
    const photo = { ...assets.value.get('tall')!, kind: 'image' as const, dur: 0 };
    expect(duration(put(film(), 10, () => addOver([photo])))).toBe(10); expect(made().start + made().dur).toBeCloseTo(10);
    // stickers put in one after the other do not lie on top of each other
    put(film(), 10, () => { addSticker('heart'); addSticker('heart'); }); const [a, b] = project.peek()!.layers as StickerItem[]; expect([a.tf.x, a.tf.y]).not.toEqual([b.tf.x, b.tf.y]);
  });
  it('a ready-made title on a film of a tenth of a second is kept as it was made', () => {
    const plain = (p: Project) => JSON.parse(JSON.stringify(p)) as Project;
    for (const d of TITLES) { const p = put(film({ dur: 0.1 }), 0, () => addTitle(d.id)); expect(p.layers.length, d.id).toBeGreaterThan(0); expect(goodProject(plain(p)), d.id).toEqual(plain(p)); }
  });
  it('a title in place of another one lies where that lay, and makes the film no longer', () => {
    const lies = () => { const l = project.peek()!.layers.filter((i) => i.title); return [Math.min(...l.map((i) => i.start)), Math.max(...l.map((i) => i.start + i.dur))]; }, next = (d: (typeof TITLES)[number]) => addTitle(d.id, project.peek()!.layers.find((i) => i.title)!.group);
    for (const dur of [0.4, 2, 6, 10]) for (const share of [0, 0.5, 0.8, 1]) for (const [n, d] of TITLES.entries()) {
      const p = put(film({ dur }), dur * share, () => addTitle(d.id)), [from] = lies(), other = TITLES[(n + 7) % TITLES.length], says = `${d.id}, ${other.id}, ${dur} s, at ${share}`;
      next(other); expect(duration(project.peek()!), says).toBeCloseTo(duration(p), 6); expect(lies()[0], says).toBeCloseTo(from); expect(goodProject(JSON.parse(JSON.stringify(project.peek()))), says).toEqual(JSON.parse(JSON.stringify(project.peek())));
    }
    // where the film goes on behind its pictures anyway, it has its own length
    const long = addLayer(film({ dur: 6 }), { ...newText('a', 5, 9), id: 't' }); put(long, 5, () => addTitle('low-handle')); next(TITLES.find((d) => d.id === 'big-two')!); expect(lies()[1] - lies()[0]).toBeGreaterThan(2);
  });
  it('a title in place of half of one, or of a shorter one, is as short, and none runs into the next', () => {
    const own = (g: string) => project.peek()!.layers.filter((i) => i.group === g && i.title), lies = (g: string) => [Math.min(...own(g).map((i) => i.start)), Math.max(...own(g).map((i) => i.start + i.dur))].map((x) => +x.toFixed(3)), tap = (id: string) => chooseMany(members(project.peek()!, [id]));
    for (const [n, d] of TITLES.entries()) for (const other of [TITLES[(n + 7) % TITLES.length], TITLES[(n + 20) % TITLES.length]]) {
      put(film({ dur: 20 }), 1, () => addTitle(d.id)); const g = project.peek()!.layers[0].group!, [, end] = lies(g), says = `${d.id}, ${other.id}`;
      line.t = +((1 + end) / 2).toFixed(2); tap(project.peek()!.layers[0].id); splitHere(); const right = project.peek()!.layers.filter((i) => i.group !== g);
      chooseNone(); addTitle(other.id, g); expect(lies(g), says).toEqual([1, line.t]); expect(right.every((i) => same(i, project.peek()!.layers.find((x) => x.id === i.id)!)), says).toBe(true);
      // one that is there as a whole gets another one in full length, but for what comes next
      put(film({ dur: 20 }), 1, () => addTitle(d.id)); const one = project.peek()!.layers[0].group!; line.t = end; addTitle('low-handle'); const next = project.peek()!.layers.at(-1)!.group!, was = lies(next);
      addTitle(other.id, one); expect(lies(one), says).toEqual([1, +Math.min(1 + other.make().dur, end).toFixed(3)]); expect(lies(next), says).toEqual(was);
    }
    put(film(), 1, () => addTitle('low-handle')); const g = project.peek()!.layers[0].group!; tap(project.peek()!.layers[0].id); line.t = 2.5; trimTo('r'); expect(lies(g)).toEqual([1, 2.5]);
    for (const d of TITLES.slice(0, 12)) { addTitle(d.id, g); expect(lies(g), d.id).toEqual([1, 2.5]); }
  });
  it('titles tried one after the other give back what was written, also where one between them has fewer lines, but no words of an earlier one', () => {
    const lines = () => project.peek()!.layers.filter((l): l is TextItem => l.kind === 'text'), texts = (d: (typeof TITLES)[number]) => d.make().layers.flatMap((l) => (l.kind === 'text' ? [l.text] : [])), mine = ['എന്റെ പേര്', 'എന്റെ ജോലി', 'എന്റെ നാട്'];
    const write = () => { let n = 0; edit((p) => ({ ...p, layers: p.layers.map((l) => (l.kind === 'text' ? { ...l, text: mine[n++] ?? l.text } : l)) })); }, few = TITLES.filter((d) => texts(d).length === 1), two = TITLES.filter((d) => texts(d).length === 2), many = TITLES.filter((d) => texts(d).length > 2);
    expect([few.length > 2, two.length > 9, many.length > 3]).toEqual([true, true, true]);
    for (const a of two) for (const b of few) {
      const c = two[(two.indexOf(a) + 3) % two.length], m = many[two.indexOf(a) % many.length], says = `${a.id}, ${b.id}, ${c.id}`; put(film(), 1, () => addTitle(a.id)); write(); const g = lines()[0].group!;
      addTitle(b.id, g); expect(lines().map((l) => l.text), says).toEqual(mine.slice(0, 1)); sel.value = lines()[0].id; edit((p) => patch<TextItem>(p, sel.peek()!, (l) => ({ ...l, text: 'അനു' })));
      addTitle(c.id, g); expect(lines().map((l) => l.text), says).toEqual(['അനു', mine[1]]); addTitle(m.id, g); expect(lines().map((l) => l.text), says).toEqual(['അനു', mine[1], ...texts(m).slice(2)]);
      // a deleted line does not come back, and neither does what an earlier title had there
      put(film(), 1, () => addTitle(a.id)); const h = lines()[0].group!; sel.value = lines()[0].id; deleteSel(); addTitle(c.id, h); expect(lines().map((l) => l.text), says).toEqual(texts(c));
    }
  });
  it('the parts of a title lie over each other as they were made, also where something else is in the way for a moment', () => {
    const order = (l: LayerItem[]) => l.flatMap((a, n) => l.slice(n + 1).flatMap((b, m) => (a.start < b.start + b.dur - 0.01 && b.start < a.start + a.dur - 0.01 && a.kind !== 'media' === (b.kind !== 'media') ? [`${n} ${n + 1 + m} ${Math.sign(a.lane - b.lane)}`] : [])));
    let there = 0;
    for (const d of TITLES) for (const dur of [0.15, 0.4, 1]) {
      put(film(), 1, () => addTitle(d.id)); const alone = order(project.peek()!.layers); put(addLayer(film(), { ...newText('a', 1, dur), id: 'before' }), 1, () => addTitle(d.id));
      const l = project.peek()!.layers.filter((i) => i.id !== 'before'); expect(order(l), `${d.id} ${dur}`).toEqual(alone); there += alone.length;
      // and so do copies of them
      const q = duplicateAll(addLayer(project.peek()!, { ...newText('b', Math.max(...l.map((i) => i.start + i.dur)), dur), id: 'behind' }), l.map((i) => i.id)); expect(order(q.ids.map((id) => find(q.p, id)!.item as LayerItem)), `a copy of ${d.id} ${dur}`).toEqual(alone);
    }
    expect(there).toBeGreaterThan(200);
  });
  it('several that are cut at once: what lies behind the cut is chosen from then on, as with a single one, and also what began just before it', () => {
    put(film(), 1, () => addTitle('big-versus')); const l = project.peek()!.layers, g = l[0].group!; chooseMany(members(project.peek()!, [l[0].id])); line.t = 2.2; splitHere();
    const p = project.peek()!, right = p.layers.filter((i) => i.start > 2.1); expect(new Set(chosenIds())).toEqual(new Set(right.map((i) => i.id))); expect(right.some((i) => i.group === g)).toBe(false); deleteSel(); expect(project.peek()!.layers.every((i) => i.start + i.dur < 2.2 + 1e-6)).toBe(true);
    // too short a moment to be a piece of its own: it goes with the second half, and does not stay with the first
    let q = addLayer(addLayer(film(), { ...newText('a', 1, 4), id: 'a' }), { ...newText('b', 2.15, 3), id: 'b' }); q = setGroup(q, ['a', 'b'], true); project.value = q; chooseMany(['a', 'b']); line.t = 2.2; splitHere();
    const [a, b, half] = [get(project.peek()!, 'a'), get(project.peek()!, 'b'), project.peek()!.layers.find((i) => i.id !== 'a' && i.id !== 'b')!]; expect([a.dur, b.start, b.dur, half.start].map((x) => +x.toFixed(3))).toEqual([1.2, 2.15, 3, 2.2]);
    expect([a.group === b.group, b.group === half.group]).toEqual([false, true]); expect(new Set(chosenIds())).toEqual(new Set(['b', half.id])); chooseNone();
  });
  it('a title in place of another one leaves what was grouped with that', () => {
    const photo = newMedia('tall', 3, { id: 'over', start: 1 }), words = { ...newText('mine', 1, 3), id: 'mine' };
    let p = put(addLayer(addLayer(film(), photo), words), 1, () => addTitle('low-handle')); p = setGroup(p, p.layers.map((l) => l.id), true); project.value = p;
    const g = p.layers[0].group!; addTitle('big-two', g); const q = project.peek()!;
    expect(['over', 'mine'].map((id) => get<TextItem>(q, id)).map((i) => [i.start, i.dur, i.group])).toEqual([[1, 3, g], [1, 3, g]]);
    expect(new Set(q.layers.map((l) => l.group))).toEqual(new Set([g])); expect(new Set(q.layers.map((l) => l.title))).toEqual(new Set([undefined, 'big-two']));
  });
  it('one half of a title that was cut in two can be deleted, and changed, by itself', () => {
    for (const d of TITLES) {
      put(film(), 1, () => addTitle(d.id)); const all0 = project.peek()!.layers, end = Math.max(...all0.map((l) => l.start + l.dur));
      line.t = (1 + end) / 2; chooseMany(members(project.peek()!, [all0[0].id])); splitHere(); chooseNone(); const l = project.peek()!.layers, right = l.filter((i) => i.start >= line.t - 1e-3);
      expect(right.length, d.id).toBeGreaterThan(0); expect(l.length, d.id).toBeGreaterThan(right.length);
      const rest = (what: () => void) => { chooseMany(members(project.peek()!, [right[0].id])); what(); const q = project.peek()!.layers; undo(); return q; }, left = l.filter((i) => !right.includes(i));
      expect(rest(deleteSel), d.id).toEqual(left);
      // the other title may need more rows, and what lies above what stays as it was
      const other = rest(() => addTitle(d.id === 'big-two' ? 'low-handle' : 'big-two', right[0].group)); const rows = (q: LayerItem[]) => [...q].sort((a, b) => a.lane - b.lane).map(({ lane: _, ...i }) => i), stay = new Set(left.map((i) => i.id)); expect(rows(other.filter((i) => stay.has(i.id))), d.id).toEqual(rows(left)); expect(other.length, d.id).toBeGreaterThan(left.length);
    }
  });
  it('a picture that is put on a photo lies above those that are there, also above a copy of the photo itself', () => {
    const image = (id: string) => ({ ...assets.value.get('tall')!, id, kind: 'image' as const, dur: 0 }), order = () => project.peek()!.layers.filter((l) => l.kind === 'media').sort((a, b) => a.lane - b.lane).map((l) => (l as MediaItem).asset);
    assets.value = new Map([...assets.value, ...['a', 'b', 'c'].map((id) => [id, image(id)] as const)]);
    project.value = tidy({ ...insertMain(newProject(), [newMedia('a', STILL, { id: 'x' })], 0), photo: true }); sel.value = 'x'; line.t = 0; copySel();
    addOver([image('b')]); addOver([image('c')]); expect(order()).toEqual(['a', 'b', 'c']);
    // and a copy of the photo lies above what was put on it before
    sel.value = 'x'; copySel(); expect(order()).toEqual(['a', 'b', 'c', 'a']); addOver([image('b')]); expect(order()).toEqual(['a', 'b', 'c', 'a', 'b']);
  });
  it('does so in a split screen, too, which has nothing on its main track', () => {
    const split = (): Project => tidy({ ...newProject({ w: 1080, h: 1920 }), ...collageOf([newMedia('tall', 7, { id: 'a' }), newMedia('tall', 7, { id: 'b' })]) }), ends = () => project.peek()!.layers.filter((l) => l.id !== 'a' && l.id !== 'b').map((l) => l.start + l.dur);
    for (const at of [6.8, 7]) for (const [what, f] of Object.entries(layers)) { expect(duration(put(split(), at, f)), what).toBe(7); expect([made().start, made().dur], what).toEqual([4, 3]); }
    expect(duration(put(split(), 7, () => addTitle(TITLES[0].id)))).toBe(7); expect(Math.max(...ends())).toBeCloseTo(7);
    expect(duration(put(split(), 7, () => addOver([{ ...assets.value.get('tall')!, kind: 'image', dur: 0 }])))).toBe(7); expect(ends()[0]).toBeCloseTo(7);
    const words = addLayer(split(), { ...newText('a', 4, 3), id: 't' }), copy = duplicate(words, 't')!; expect([get(copy.p, copy.id).start, duration(copy.p)]).toEqual([4, 7]);
    project.value = words; chooseMany(['t']); copyItems(); chooseNone(); put(split(), 7, pasteItems); expect([...ends(), duration(project.peek()!)]).toEqual([7, 7]);
  });
  it('does so when it is pasted, too', () => {
    const copied = (...ids: string[]) => { let p = addLayer(film(), { ...newText('a', 1, 3), id: 't' }); p = addAudio(addLayer(p, { ...newSticker('heart', 2, 4), id: 's' }), { ...newAudio('sfx:pop', 'n', 2, 1), id: 'a' }); project.value = p; chooseMany(ids); copyItems(); chooseNone(); };
    const pasted = (at: number, p = film()) => { put(p, at, pasteItems); const q = project.peek()!; return [...q.layers, ...q.audio].map((i) => [i.start, i.start + i.dur]); };
    copied('t', 's'); expect(pasted(10)).toEqual([[5, 8], [6, 10]]); expect(pasted(4)).toEqual([[4, 7], [5, 9]]); expect(pasted(2, film({ dur: 2 }))).toEqual([[0, 3], [1, 5]]);
    copied('a', 't'); expect(pasted(10)).toEqual([[7, 10], [8, 9]]);
    copied('c', 't'); expect(pasted(10)).toEqual([[11, 14]]); // a clip makes the film longer, and what belongs to it comes along
  });
  it('follows what is there where nothing but layers is, or where they go on behind the pictures', () => {
    const words = (p: Project, start: number, dur: number) => addLayer(p, { ...newText('a', start, dur), id: 't' });
    for (const [p, at] of [[words(newProject(), 0, 3), 3], [words(film(), 9, 4), 13], [newProject(), 0]] as [Project, number][]) for (const f of Object.values(layers)) { put(p, at, f); expect(made()).toMatchObject({ start: at, dur: 3 }); }
  });
  it('is heard: a song begins with a film that is over, and a short sound ends with it', () => {
    const at = (t: number, id: string, dur: number, p = film()) => { put(p, t, () => { addSound(id, 'n', dur); }); const { start, dur: d } = made(); return [start, d]; };
    expect(at(10, 'sfx:pop', 2)).toEqual([8, 2]); expect(at(1, 'own', 2, film({ dur: 1 }))).toEqual([0, 2]);
    expect(at(10, 'music:calm', 30)).toEqual([0, 10]); expect(at(9.9, 'own', 200)).toEqual([0, 10]);
    expect(at(4, 'music:calm', 30)).toEqual([4, 6]); expect(at(4, 'sfx:pop', 2)).toEqual([4, 2]);
    expect(at(0, 'own', 200, newProject())).toEqual([0, 200]);
  });
  it('is heard as well where the film ends with something that lies over its clips, also when it was copied', () => {
    const at = (t: number, id: string, dur: number, p: Project) => { put(p, t, () => { addSound(id, 'n', dur); }); const { start, dur: d } = made(); return [start, d]; };
    const photo = addLayer(film(), newMedia('tall', 3, { id: 'over', start: 8 })), words = addLayer(film({ dur: 8 }), { ...newText('a', 6, 5), id: 't' }), alone = addLayer(newProject(), newMedia('tall', 11, { id: 'over' }));
    for (const p of [photo, words, alone]) {
      expect(duration(p)).toBe(11); expect(at(11, 'music:calm', 30, p)).toEqual([0, 11]); expect(at(10.9, 'own', 200, p)).toEqual([0, 11]); expect(at(11, 'sfx:pop', 2, p)).toEqual([9, 2]); expect(at(8, 'sfx:pop', 2, p)).toEqual([8, 2]);
      project.value = addAudio(film(), { ...newAudio('sfx:pop', 'n', 2, 1), id: 'a' }); chooseMany(['a']); copyItems(); chooseNone(); put(p, 11, pasteItems); expect(project.peek()!.audio.map((a) => [a.start, a.dur])).toEqual([[10, 1]]);
      const last = addAudio(p, { ...newAudio('sfx:pop', 'n', 9, 2), id: 'a' }); for (const q of [duplicate(last, 'a')!.p, duplicateAll(last, ['a']).p]) expect(q.audio.map((a) => a.start)).toEqual([9, 9]);
    }
    // under words alone a sound makes the film longer, as it always did
    const poem = addLayer(newProject(), { ...newText('a', 0, 5), id: 't' }); expect(at(5, 'own', 30, poem)).toEqual([5, 30]); expect(duration(project.peek()!)).toBe(35);
  });
});

describe('a mask of a ready shape', () => {
  const M0: Mask = { type: 'shape', x: 0, y: 0, w: 0.6, h: 0.6, rot: 0, feather: 0, round: 0, invert: false };
  it('has its size again after others were tried that would be too high, and keeps one that was given by hand', () => {
    for (const [w, h] of [[1920, 1080], [1080, 1920]]) {
      project.value = film({}, w, h);
      const i = get(project.peek()!, 'c'), try_ = (ids: string[], from: Mask | null = null) => ids.map((id) => { from = { ...M0, id, ...shapeFor(i, id, from) }; return [from.w, from.h]; });
      const l = try_(['star8', 'lamp', 'boat', 'lamp', 'star6', 'star8']);
      expect(l[5]).toEqual(l[0]); expect(l[3]).toEqual(l[1]); expect(Math.max(...l.map((x) => x[1]))).toBeLessThanOrEqual(0.8);
      // the handles have made it small, and later on the panel is opened anew
      const small = { ...M0, id: 'star8', w: 0.2, h: 0.2 };
      expect(try_(['lamp', 'star8'], small)[1][0]).toBeCloseTo(0.2);
      expect(try_(['star8'])).toEqual([l[0]]);
      // a plain shape keeps the size of the one before it, and that is not one given by hand
      const [star, lamp] = [try_(['star8'])[0], try_(['star8', 'lamp'])[1]]; try_(['star8', 'lamp']);
      expect(try_(['star8'], { ...M0, type: 'circle', id: undefined, w: lamp[0], h: lamp[1] })).toEqual([star]);
      expect(try_(['star8'], { ...M0, type: 'circle', id: undefined, w: 0.25, h: 0.25 })[0][0]).toBeCloseTo(0.25);
    }
  });
});

describe('a mask of words', () => {
  it('has its width again after a word was changed that got too high on the way', () => {
    project.value = film({}, 1920, 1080);
    let w = 0.8; const sizes: { w: number; h: number }[] = [];
    for (const text of ['keralam', 'ker', 'k', '', 'k', 'keralam']) { const b = wordsFor(get(project.peek()!, 'c'), { text, font: 'manjari', weight: 700 }, w); w = b.w; sizes.push(b); }
    expect(sizes.map((b) => b.w)).toEqual(sizes.map(() => 0.8)); expect(sizes[5]).toEqual(sizes[0]);
    expect(Math.max(...sizes.map((b) => b.h))).toBe(0.8); // and it never gets higher than the picture
  });
});

describe('several chosen things', () => {
  it('are cut at the line together, and show there what they showed before', () => {
    let seed = 11; const r = (n = 1) => { seed = (seed * 16807) % 2147483647; return (seed / 2147483647) * n; };
    let tried = 0;
    for (let k = 0; k < 600; k++) {
      let p = insertMain(newProject({ w: 1080, h: 1920 }), Array.from({ length: 1 + Math.floor(r(4)) }, (_, n) => newMedia(r() < 0.5 ? 'wide' : 'tall', 1 + r(6), { id: `m${n}`, in: r(8), speed: r() < 0.3 ? 0.5 + r() : 1 })), 0);
      const end = duration(p);
      for (let n = 0; n < 3; n++) { const start = r(end), dur = 0.3 + r(6); p = addLayer(p, r() < 0.5 ? newText('x', start, dur, { id: `l${n}` }) : newMedia('wide', dur, { id: `l${n}`, start, in: r(8) })); }
      p = addAudio(p, newAudio('wide', 'n', r(end), 1 + r(8), { id: 'a', in: r(8) }));
      const at = r(end), can = all(p).filter((i) => at >= i.start + 0.1 && at <= i.start + i.dur - 0.1 && r() < 0.7), side = r() < 0.5 ? 'l' : 'r', main = p.main.find((m) => can.includes(m));
      if (can.length < 2) continue;
      tried++; project.value = p; chooseMany(can.map((i) => i.id)); line.t = at; trimTo(side);
      const q = project.peek()!, to = side === 'l' && main ? get(q, main.id).start : at;
      for (const i of can) {
        const j = get<MediaItem>(q, i.id); expect(side === 'l' ? j.start : j.start + j.dur, `${k} ${i.id}`).toBeCloseTo(to, 6);
        if (i.kind === 'media' || i.kind === 'audio') expect(srcTime(j, to - j.start), `${k} ${i.id}`).toBeCloseTo(srcTime(i, at - i.start), 6);
      }
    }
    expect(tried).toBeGreaterThan(200);
  });
});
