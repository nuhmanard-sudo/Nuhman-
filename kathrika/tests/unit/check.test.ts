import { beforeAll, describe, expect, it } from 'vitest';
import { TEMPLATES } from '@/data/templates';
import { TITLES } from '@/data/titles';
import { CLIP_ANIMS } from '@/data/clipAnims';
import { moments } from '@/engine/ahead';
import { sounds } from '@/engine/audio/mix';
import { goodAsset, goodProject, mended, torn } from '@/engine/check';
import { assets } from '@/engine/media/assets';
import { duration, every, newAudio, newFx, newMedia, newProject, newText, shown, srcTime, type AnyItem, type FxItem, type FxRef, type Project } from '@/engine/model';
import * as O from '@/engine/ops';

beforeAll(() => {
  const a = (id: string, kind: 'video' | 'image' | 'audio', dur: number) => [id, { id, kind, name: id, mime: '', size: 0, w: 1920, h: 1080, dur, audio: kind === 'video', created: 0 }] as const;
  assets.value = new Map([a('v1', 'video', 10), a('img', 'image', 0), a('snd', 'audio', 30)]);
});
/** What is left of a project after it was written to a file and read again. */
const read = (p: unknown): Project | undefined => goodProject(JSON.parse(JSON.stringify(p)));

/** One of everything a project can hold. */
const full = (): Project => {
  const stroke = { p: [0, 0, 5, 5], w: 3, rub: true, c: '#ff0000', c2: '#00ff00aa', pen: 'neon' }, mask = { type: 'pen', x: 0.1, y: -0.2, w: 0.5, h: 0.6, rot: 20, feather: 0.2, round: 0.3, invert: true, id: 'cloud', text: 'ഓണം', font: 'chilanka', weight: 700, pts: [[-0.5, 0, 1], [0.5, 0.5, 0]], strokes: [stroke] };
  const looks = { adj: { exp: 10, sat: -100, hue: 180, nr: 40, hsl: { red: [10, 20, -30] }, curves: { m: [[0, 0], [0.5, 0.7], [1, 1]] }, wheels: { lift: [0.1, -0.2, 0.3] } }, filter: { id: 'vivid', amt: 0.5 }, lut: { asset: 'cube1', amt: 1 } };
  const sound = { vol: 1.5, muted: false, fadeIn: 1, fadeOut: 2, voice: 'robot', denoise: 90, clean: 'voice', duck: true, pitch: -3, eq: [1, 2, 3, -4, 5], even: true }, anim = { in: { id: 'pop-in', dur: 0.5 }, out: { id: 'fade-out', dur: 0.4 }, loop: { id: 'l-breathe', dur: 2 } };
  const kf = { x: [{ t: 0, v: 0, e: 'linear' }, { t: 1, v: 1, e: [0.1, 0.2, 0.3, 1.4] }], vol: [{ t: 2, v: 0 }], mf: [{ t: 0, v: 1 }] }, tf = { x: 0.1, y: 0.2, scale: 1.5, rot: -30, opacity: 0.5, flipX: true, flipY: false }, item = { group: 'g1', off: true, lock: true, title: 'news' };
  const main = newMedia('v1', 4, {
    ...item, ...looks, ...sound, kf, tf, mask, anim, in: 1, speed: 2, curve: [[0, 1], [1, 3]], keepPitch: false, fit: 'fill', crop: { x: 0.1, y: 0.1, w: 0.5, h: 0.6, turn: 3, tilt: 4, kx: 10, ky: -10 }, chroma: { color: '#00ff00', sim: 0.4, smooth: 0.1, spill: 0.2 }, blend: 'screen',
    cut: { what: 'tap', fine: true, at: [[0.5, 0.5, 1]], grow: -5, soft: 20, invert: true, brush: [{ add: true, w: 0.1, p: [0, 0, 1, 1] }], back: { how: 'color', amt: 1, c: '#ffffff' } }, frame: [0.5, 1], pan: { x: 0.1, y: 0.2, z: 1.5 }, cell: 2, edge: { c: '#ffffff', w: 2, foot: 5, shadow: 40 },
    fx: [{ id: 'comic', amt: 1, speed: 1, a: 0.3, b: 0.4, color: '#123456' }], str: 0.7, steady: 2, flicker: true, mblur: 30, smooth: true, bg: { t: 'blur', amt: 0.6 }, slot: 3,
    trans: { id: 'own', dur: 0.8, own: { how: 'heart', dir: 90, move: 1, zoom: -0.5, turn: 20, blur: 0.4, soft: 0.2, flash: 0.1, color: '#ffffff', shake: 0.3, split: 0.2, e: 'inout' } },
  } as object);
  const words = newText('Hello <b>&amp;', 1, 2, {
    ...item, kf, tf, anim, blend: 'add', cap: true, karaoke: { c: '#ffd166', mode: 'pop' }, marks: [{ a: 0, b: 5, c: '#ff0000', bg: '#00ff00', k: 1.4, font: 'baloo', weight: 800 }],
    style: {
      font: 'my1abc', weight: 700, italic: true, size: 12, fill: { t: 'grad', c: ['#ffffff', '#000000'], a: 90 }, strokes: [{ c: '#000000', w: 0.05 }], shadow: { c: '#00000066', x: 0.1, y: 0.1, blur: 0.2 }, glow: { c: '#ff00ff', size: 0.4 }, extrude: { c: '#222222', depth: 0.1, a: 45 },
      bg: { c: '#ffffff', a: 0.8, r: 0.3, px: 0.3, py: 0.2, shape: 'ticket', border: '#ff0000' }, spacing: 0.1, line: 1.3, align: 'l', hollow: true, upper: true, under: true, width: 0.8, fit: 2, curve: -50, vert: true, dir: 'rtl', wide: true,
    },
  } as object);
  let p = newProject({
    name: 'Everything', main: [main, newMedia('img', 3, { bg: { t: 'image', asset: 'img' } }), newMedia('scene:gold-bokeh?ff0000,00ff00', 2), newMedia('color:#ff8800', 1)], markers: [{ t: 1, c: '#ff0000', name: 'here' }, { t: 2, c: '#00ff00' }], template: 'onam-1', photo: false, trash: 5,
    collage: { id: 'two-a', gap: 2, pad: 1, round: 3 }, beat: { music: 'music:onam', pace: 2, join: 'cut', clips: ['v1'], seed: 7 }, cover: { t: 1.5, asset: 'img', sub: newProject({ layers: [newText('Cover', 0, 3)] }) }, bg: { t: 'pattern', id: 'dots', c: ['#ffffff', '#000000'] },
    layers: [
      words, { ...item, ...looks, kind: 'adjust', id: 'a1', start: 0, dur: 3, lane: 4, all: true, str: 0.5, mask, kf }, { ...item, kind: 'fx', id: 'f1', start: 0, dur: 3, lane: 5, fx: { id: 'petals', amt: 0.5, speed: 1.5 }, all: false, str: 1, mask, kf },
      { ...item, kind: 'sticker', id: 's1', start: 0, dur: 3, lane: 6, sticker: 'heart', art: { w: 50, h: 40, strokes: [stroke], write: 1.5 }, text: 'WOW', color: '#ffffff', tf, kf, blend: 'multiply', anim }, newMedia('v1', 2, { start: 1, lane: 7 }),
    ] as Project['layers'],
    audio: [newAudio('snd', 'My song', 0, 9, { ...item, ...sound, in: 2, speed: 1.2, keepPitch: false, kf: { vol: kf.vol }, beats: [0.5, 1, 1.5] } as object), newAudio('sfx:pop', 'pop', 12, 1), newAudio('music:onam', 'onam', 0, 9, { lane: 1 })],
  });
  p = O.settle(p, p);
  const inner = O.combine(p, [p.main[1].id, p.main[2].id])!, sound2 = O.detachAudio(inner.p, inner.id)!;
  return sound2.p;
};

describe('projects from somewhere else', () => {
  it('lets everything pass that the app makes', () => {
    for (const t of TEMPLATES) { const p = t.make(); expect(read(p), t.id).toEqual(p); }
    for (const t of TITLES) { const p = newProject({ main: [newMedia('scene:sunset', 9)], layers: O.placeTitle({ w: 1080, h: 1920 }, { layers: t.make().layers, at: t.at }) }); expect(read(p), t.id).toEqual(p); }
    const p = full(), kept = read(p)!;
    expect(kept).toEqual(p);
    expect(kept.main[1].sub!.main.length).toBe(2); expect(kept.audio.some((a) => a.sub)).toBe(true);
  });
  it('knows no project where there is none', () => {
    for (const x of [null, 5, 'p', [], {}, { ...full(), v: 2 }, { ...full(), w: 'wide' }, { ...full(), id: '../x' }]) expect(goodProject(x)).toBeUndefined();
  });
  it('takes no address, no script and no camera', () => {
    const p = JSON.parse(JSON.stringify(full())) as Record<string, never> & Project;
    (p.main[0] as { asset: string }).asset = 'color:url(https://example.com/x.png)'; p.main[2].asset = 'live:camera'; p.main.push(newMedia('https://example.com/a.mp4', 3));
    (p.layers[0] as { style: { fill: unknown } }).style.fill = { t: 'solid', c: 'url(https://example.com/y.png)' };
    p.markers = [{ t: 1, c: 'red;background:url(//example.com)' }];
    const q = goodProject(p)!, text = JSON.stringify(q);
    expect(text).not.toMatch(/example|camera|url\(/); expect(q.main.length).toBe(p.main.length - 3); expect(q.markers).toEqual([]);
    expect(goodAsset({ id: 'x1', kind: 'image', name: 'a', mime: 'image/png', thumb: 'https://example.com/t.png', credit: { title: 'a', by: 'b', lic: 'CC BY', src: 'javascript:alert(1)', page: 'data:text/html,x' } })).toEqual({ id: 'x1', kind: 'image', name: 'a', mime: 'image/png', size: 0, w: 0, h: 0, dur: 0, created: 0, credit: { title: 'a', by: 'b', lic: 'CC BY', src: '' } });
    expect(goodAsset({ id: '__proto__', kind: 'image' })?.id).toBe('__proto__'); // only ever used as a key of a map
    expect(goodAsset({ id: 'files/../../x', kind: 'image' })).toBeUndefined();
  });
  it('is not kept busy for ever', () => {
    const many = newProject({ layers: Array.from({ length: 60000 }, (_, i) => newText('x', i, 1)) }), t0 = performance.now();
    expect(read(many)!.layers.length).toBe(20000);
    let deep: Project = newProject({ main: [newMedia('scene:sunset', 2)] });
    for (let i = 0; i < 60; i++) deep = newProject({ main: [newMedia(O.compIdOf(deep), 2, { sub: deep })] });
    let n = 0; for (let q = read(deep) as Project | undefined; q; q = q.main[0]?.sub) n++;
    expect(n).toBeLessThan(12);
    const huge = read({ ...full(), w: 1e9, fps: 1e9, main: [newMedia('scene:sunset', 1e12), newMedia('scene:sunset', -4)] })!;
    expect([huge.w, huge.fps, huge.main[0].dur, huge.main[1].dur]).toEqual([8192, 240, 86400, 0.01]);
    expect(performance.now() - t0).toBeLessThan(4000);
  });
  it('gives a film back as it is, the very same one, when there is nothing to repair', () => {
    for (const p of [full(), newProject(), ...TEMPLATES.filter((_, i) => i % 5 === 0).map((t) => t.make())]) { expect(mended(p)).toBe(p); expect(torn(p)).toBe(false); }
  });
  it('repairs a film in which a look was pasted that did not fit, and leaves the rest of it alone', () => {
    const p = full(), effect = { id: 'vhs', amt: 1, speed: 1 }, empty = { ...newFx('vhs', 1, 3, { id: 'empty' }), fx: undefined } as unknown as FxItem, inside = newMedia('comp:x', 3, { sub: { ...newProject(), layers: [empty] } });
    const layer = { ...p, layers: [...p.layers, empty] }, clip = { ...p, main: [{ ...p.main[0], fx: effect as unknown as FxRef[] }, ...p.main.slice(1)] };
    for (const q of [layer, clip, { ...p, main: [...p.main, inside] }]) expect(torn(q)).toBe(true);
    expect(mended(layer)).toEqual(p); expect(torn(mended(clip))).toBe(false); expect(mended(clip).main.length).toBe(p.main.length); expect(mended(clip).layers).toEqual(p.layers);
  });
  it('gives items with the same name new ones, and puts clips end to end', () => {
    const p = read({ ...full(), main: [newMedia('scene:sunset', 2, { id: 'a', start: 9 }), newMedia('scene:rain', 2, { id: 'a', start: 0, lane: 3 })], layers: [], audio: [] })!;
    expect(new Set(p.main.map((m) => m.id)).size).toBe(2); expect(p.main.map((m) => [m.start, m.lane])).toEqual([[0, 0], [2, 0]]);
  });

  it('makes something usable out of every damaged file', () => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648), odd = [null, undefined, '', 'x', 'constructor', '__proto__', 'toString', -1, 0, 1e300, NaN, 5.5, [], {}, [[]], [null], { length: 5 }, true, '#ff0000', 'url(//x)', 1e9];
    const all = [full(), ...TEMPLATES.filter((_, i) => i % 9 === 0).map((t) => t.make())], names = new Set<string>();
    const spots = (x: unknown, out: [Record<string, unknown>, string][] = []) => { if (x && typeof x === 'object') for (const k of Object.keys(x)) { out.push([x as Record<string, unknown>, k]); spots((x as Record<string, unknown>)[k], out); } return out; };
    for (let n = 0; n < 1500; n++) {
      const p = JSON.parse(JSON.stringify(all[Math.floor(rnd() * all.length)])), l = spots(p);
      for (let k = 1 + Math.floor(rnd() * 6); k > 0; k--) { const [at, key] = l[Math.floor(rnd() * l.length)]; if (rnd() < 0.25) delete at[key]; else at[key] = rnd() < 0.3 ? l[Math.floor(rnd() * l.length)][0] : odd[Math.floor(rnd() * odd.length)]; }
      let text: string;
      try { text = JSON.stringify(p); } catch { continue; } // something was put into itself
      const q = goodProject(JSON.parse(text));
      if (!q) continue;
      const end = duration(q);
      expect(Number.isFinite(end)).toBe(true);
      every(q, (i: AnyItem) => { expect(Number.isFinite(i.start + i.dur)).toBe(true); if ('in' in i) expect(Number.isFinite(srcTime(i, i.dur / 2))).toBe(true); names.add(i.kind); });
      O.assetIds(q); sounds(q); moments(q); shown(q, end / 2); O.settle(q, q);
      expect(goodProject(JSON.parse(JSON.stringify(q)))).toEqual(q); // what is good stays as it is
    }
    expect(names.size).toBe(6); expect(CLIP_ANIMS.length).toBeGreaterThan(0);
  }, 60000);
});
