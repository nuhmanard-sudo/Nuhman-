/** What the compositor asks the graphics chip for. The chip itself is a stand-in (chip.ts); what pictures look like is checked in a browser (tests/e2e). */
import { describe, expect, test } from 'vitest';
import { newFx, newMedia, newProject, type Background, type Crop, type Mask, type MediaItem, type Project } from '../../src/engine/model';
import { Compositor, keyOf, type FrameIn, type FrameProvider, type RenderOpts } from '../../src/engine/gl/compositor';
import { FILTERS } from '../../src/data';
import { chip } from './chip';

const photo = (id: string) => ({ id }) as unknown as TexImageSource;
/** Photos of 1920 x 1080 points, combined clips, and scenes as `stillFrame` gives them. */
const frames: FrameProvider = (m, t, p) => (m.sub ? { key: m.asset, w: m.sub.w, h: m.sub.h, sub: { p: m.sub, t } }
  : m.asset.startsWith('scene:') ? { key: m.asset, w: p.w, h: p.h, scene: { id: m.asset.slice(6), t, seed: 1 } }
  : { key: m.asset, w: 1920, h: 1080, src: photo(m.asset), ver: 1, still: true });
function draw(p: Project, W: number, H: number, o: RenderOpts = {}, f = frames) {
  const c = chip(), comp = new Compositor(c.canvas);
  comp.resize(W, H);
  comp.render(p, 0.5, f, o);
  return c.drawn();
}
const one = (over: Partial<MediaItem>, w = 1080, h = 1920): Project => newProject({ w, h, main: [newMedia('pic', 4, over)] });

describe('a combined clip is drawn in its own shape', () => {
  const sub = newProject({ w: 1920, h: 1080, main: [newMedia('inside', 4)] });
  /** Size of the canvas inside, and points across and down for each point of the film. */
  const inside = (over: Partial<MediaItem>, W = 405, H = 720) => {
    const all = draw(one({ sub, ...over }), W, H), [w, h] = all.find((d) => d.u.uTex?.src?.id === 'inside')!.u.uCanvas;
    return { w, h, side: Math.max(w, h), shape: w / h };
  };
  const crop: Crop = { x: 0.2, y: 0, w: 0.5625, h: 1, turn: 0 };
  test('as it is, it is as large as it is shown', () => expect(inside({})).toMatchObject({ w: 405, h: 228 }));
  test.each<[string, Partial<MediaItem>, number, number]>([
    ['cropped to a square', { crop }, 405, 720],
    ['cropped to a slice', { crop: { ...crop, x: 0.4, w: 0.1 } }, 405, 720],
    ['cropped flat', { crop: { ...crop, x: 0, y: 0.4, w: 1, h: 0.2 } }, 405, 720],
    ['turned', { crop: { ...crop, x: 0, w: 1, turn: 1 } }, 405, 720],
    ['cropped and turned', { crop: { ...crop, turn: 3 } }, 405, 720],
    ['in the window of a collage', { frame: [1, 1 / 3] }, 405, 720],
    ['in a window, cropped, turned and made larger', { frame: [0.5, 0.5], crop: { ...crop, turn: 1 }, pan: { x: 0.3, y: 0, z: 1.8 } }, 405, 720],
    ['filling an upright film', { fit: 'fill' }, 1080, 1920],
    ['filling an upright film in 4K', { fit: 'fill' }, 2160, 3840],
  ])('%s, it keeps its shape', (_, over, W, H) => {
    const s = inside(over, W, H);
    expect(Math.abs(s.shape / (16 / 9) - 1)).toBeLessThan(0.01);
    expect(s.side).toBeLessThanOrEqual(W > 2100 || H > 2100 ? 4096 : 2048);
  });
  test('the part that shows has all the points it needs', () => {
    expect(inside({ crop }).h).toBe(405); // a square as wide as the film
    expect(inside({ crop: { ...crop, x: 0, w: 1, turn: 1 } })).toMatchObject({ w: 720, h: 405 });
  });
});

test('a scene that is cropped or turned keeps its shape, and is told the size in which it is made', () => {
  const crop: Crop = { x: 0, y: 0.2, w: 1, h: 0.4, turn: 0 };
  for (const c of [undefined, crop, { ...crop, w: 0.3, turn: 2 as const }]) {
    const { w, h, u } = draw(one({ asset: 'scene:marble', crop: c }), 405, 720).find((d) => 'uSeed' in d.u)!;
    expect(w / h).toBeCloseTo(405 / 720, 2);
    expect(u.uRes).toEqual([w, h]);
  }
});

describe('the shadow of a picture', () => {
  const mask: Mask = { type: 'band', x: 0, y: 0, w: 1, h: 0.4, rot: 0, feather: 0.2, round: 0, invert: false };
  const shadow = (over: Partial<MediaItem>) => {
    const all = draw(one(over), 405, 720), pic = all.find((d) => d.u.uTex?.src?.id === 'pic')!.to;
    const [dark, ...more] = all.filter((d) => d.u.uTint?.join() === '0,0,0,1'), last = all.filter((d) => 'uTint' in d.u && d.u.uTex === pic).at(-1)!;
    expect(more).toEqual([]);
    return { own: dark.u.uTex === pic, mask: [dark.u.uMask, ...dark.u.uMaskB], shown: [last.u.uMask, ...last.u.uMaskB] };
  };
  test('without a border is that of what can be seen, not of the whole rectangle', () => {
    expect(shadow({ edge: { c: '#ffffff', w: 0, shadow: 60 } }).own).toBe(true);
    const cut = shadow({ edge: { c: '#ffffff', w: 0, shadow: 60 }, mask });
    expect(cut.own).toBe(true);
    expect(cut.mask).toEqual(cut.shown); // the part that is masked away throws none
  });
  test('with a border is that of the card it lies on', () => {
    expect(shadow({ edge: { c: '#ffffff', w: 2, shadow: 60 } }).own).toBe(false);
    expect(shadow({ edge: { c: '#ffffff', w: 0, foot: 7, shadow: 60 } }).own).toBe(false);
  });
});

test('to be measured, pictures are drawn without ground, borders, shadows, dark corners and grain, inside combined clips too', () => {
  const bg: Background = { t: 'grad', c: ['#102030', '#ffffff'], a: 90 }, edge = { c: '#ffffff', w: 2, shadow: 60 };
  const sub = newProject({ w: 1080, h: 1920, bg, main: [newMedia('inside', 4, { edge })] }), p = { ...one({ sub, edge }), bg };
  /** How many grounds are drawn, and how many shadows and borders. */
  const around = (o: RenderOpts) => { const all = draw(p, 405, 720, o); expect(all.some((d) => d.u.uTex?.src?.id === 'inside')).toBe(true); return [all.filter((d) => 'uKind' in d.u).length, all.filter((d) => d.u.uTint?.[3] === 1).length]; };
  expect(around({})).toEqual([2, 4]);
  expect(around({ transparent: true })).toEqual([1, 4]); // a photo saved without its ground keeps what a combined clip in it brings along
  expect(around({ bare: true })).toEqual([0, 0]);
  const last = (o: RenderOpts) => draw(one({ adj: { exp: 20, vig: 50, grain: 50 } }), 405, 720, o).find((d) => d.u.uVig)!.u, [seen, bare] = [last({}), last({ bare: true })];
  expect(seen.uVig).toEqual([0.5, 0.14]); expect(bare.uVig).toEqual([0, 0]); expect(bare.uLut).toBeTruthy();
});

test('in smooth slow motion nothing of the old place shines through after a jump', () => {
  const c = chip(), comp = new Compositor(c.canvas), p = one({}, 1920, 1080);
  let f: Partial<FrameIn> = {};
  comp.resize(640, 360);
  /** Shows a picture and tells what was drawn: the picture, and the one that is faded in over it. */
  const show = (pic: string, mix?: number) => {
    f = { src: photo(pic), ver: pic, mix };
    comp.render(p, 0.5, () => ({ key: 'v', w: 1920, h: 1080, ...f }));
    const { u } = c.drawn().find((d) => 'uMap' in d.u)!;
    return [u.uTex.src.id, u.uMix ? u.uTex2.src.id : ''];
  };
  show('red 1', 0.5);
  expect(show('red 2', 0.5)).toEqual(['red 1', 'red 2']);
  expect(show('red 3', 0.5)).toEqual(['red 2', 'red 3']);
  // paused, moved elsewhere and played on from there
  expect(show('blue 1')).toEqual(['blue 1', '']);
  expect(show('blue 1', 0.5)).toEqual(['blue 1', '']);
  expect(show('blue 2', 0.5)).toEqual(['blue 1', 'blue 2']);
  // the clip was not on screen for a while, and comes back at another place
  for (let i = 0; i < 9; i++) comp.render(newProject({ w: 1920, h: 1080 }), 0, () => null);
  c.drawn();
  expect(show('green 1', 0.5)).toEqual(['green 1', '']);
});

test('a canvas that is new because the chip was taken away is not told to forget what it shows', () => {
  const c = chip(), comp = new Compositor(c.canvas), p = { ...one({}), layers: [newFx('blur', 0, 4)] }; // the effect goes straight to the canvas and covers all of it
  let told: unknown[] = [];
  c.canvas.getContext('webgl2')!.invalidateFramebuffer = (_, what) => { told.push(...what); };
  const forgets = () => { told = []; comp.render(p, 0.5, frames); return told.includes('COLOR'); };
  comp.resize(405, 720);
  expect([forgets(), forgets()]).toEqual([false, true]);
  c.lose(); c.back();
  expect([forgets(), forgets()]).toEqual([false, true]);
});

describe('a chip that is taken away in the middle of a picture', () => {
  const p = { ...one({ filter: { id: FILTERS[4].id, amt: 1 }, mask: { type: 'circle', x: 0, y: 0, w: 0.5, h: 0.5, rot: 0, feather: 0.2, round: 0, invert: false } }), layers: [newFx('blur', 0, 4)] }, o = { live: true };
  /** Everything that is done with a chip: a picture on the canvas, one that is got ready and put there later, and one that is read back. */
  const ways: Record<string, (c: Compositor) => unknown> = {
    'on the canvas': (c) => c.render(p, 0.5, frames, o),
    'got ready, and put there later': (c) => { c.rehearse(p, 0.5, frames, o); while (c.work(1e3)); const got = c.start(p, 0.5, frames, o), mark = c.g.mark(); if (mark) c.g.passed(mark); if (got) c.put(got.pic); return got?.ok; },
    'read back': (c) => !!c.pixels(p, 0.5, frames, o),
  };
  // they share most of their steps, so each tries every third one, and no two the same
  test.each(Object.entries(ways).map(([says, way], k) => [says, way, k] as const))('raises no error, wherever that is, and all is right when it is back: %s', (_, way, k) => {
    const from = (n: number) => { const c = chip(); c.goes(n); const comp = new Compositor(c.canvas); comp.resize(405, 720); return { c, comp }; };
    const whole = from(1e9); expect(way(whole.comp)).toBe(true);
    const all = whole.c.asked(), want = whole.c.drawn().map((d) => [d.code, d.w, d.h]);
    expect(all).toBeGreaterThan(200);
    for (let n = k; n < all; n += 3) {
      const { c, comp } = from(n);
      expect(() => way(comp), `gone after ${n} of ${all}`).not.toThrow();
      expect(comp.g.gone).toBe(true);
      expect(comp.render(p, 0.5, frames, o)).toBe(false); // nobody was told yet, and still nothing is taken for a picture
      expect(comp.pixels(p, 0.5, frames, o)).toBe(null);
      c.lose(); c.back(); c.drawn();
      expect(comp.g.maxTex).toBe(4096);
      expect(way(comp)).toBe(true);
      expect(c.drawn().map((d) => [d.code, d.w, d.h])).toEqual(want);
    }
  });
  test('a drawer that makes one film or one picture never gets it back: others could copy nothing but empty pictures from its canvas', () => {
    const c = chip(), comp = new Compositor(c.canvas, { once: true });
    comp.resize(405, 720); expect(comp.render(p, 0.5, frames, o)).toBe(true);
    c.lose(); c.back();
    expect([comp.g.gone, comp.render(p, 0.5, frames, o), comp.pixels(p, 0.5, frames, o)]).toEqual([true, false, null]);
  });
  test('what is made ahead of time raises no error either, when it fails before anybody is told', () => {
    const c = chip(), comp = new Compositor(c.canvas), gl = c.canvas.getContext('webgl2')!;
    comp.resize(405, 720); comp.rehearse(p, 0.5, frames, o);
    const n = comp.left().length, asks = gl.getProgramParameter; expect(n).toBeGreaterThan(3);
    // Chrome: the chip is gone, `isContextLost` says no for some milliseconds more, and no program can be linked, without a word why
    Object.assign(gl, { getProgramParameter: (...a: Parameters<typeof asks>) => ((a[1] as unknown) !== 'LINK_STATUS' && asks.apply(gl, a)), getShaderInfoLog: () => '', getProgramInfoLog: () => '' });
    let k = 0; while (comp.work(1e3)) k++;
    expect([k, comp.left()]).toEqual([n, []]);
    expect(() => comp.render(p, 0.5, frames, o)).toThrow('gpu'); // a picture that somebody waits for does say so
    Object.assign(gl, { getProgramParameter: asks });
    expect(comp.render(p, 0.5, frames, o)).toBe(true);
  });
  test('one that gives nothing although it is there has a fault, and that is said', () => {
    const c = chip(), comp = new Compositor(c.canvas), gl = c.canvas.getContext('webgl2')!;
    comp.resize(405, 720);
    Object.assign(gl, { createShader: () => null });
    expect(() => comp.render(p, 0.5, frames)).toThrow('gpu');
  });
});

describe('taking a colour out', () => {
  const key = (color: string) => ({ color, sim: 0.4, smooth: 0.2, spill: 0.5 });
  test('white, black and grey, which have no tint, are told from skin and hair by their brightness, and leave no tint to take away', () => {
    for (const c of ['#ffffff', '#000000', '#808080', '#f4f1ea']) expect(keyOf(key(c)).map((v) => +v.toFixed(3)), c).toEqual([0.18, 0.07, 0, 1]);
  });
  test('a green or blue cloth is known by its tint alone, however the light falls on it', () => {
    for (const c of ['#00b140', '#0047bb', '#10c040', '#1d5a2c']) expect(keyOf(key(c)).map((v) => +v.toFixed(3)), c).toEqual([0.18, 0.07, 0.5, 0]);
  });
  test('the chip is told', () => expect(draw(one({ chroma: key('#ffffff') }), 405, 720).find((d) => d.u.uKeyB)!.u.uKeyB).toEqual(keyOf(key('#ffffff'))));
});
