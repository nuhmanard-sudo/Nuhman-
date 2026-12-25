/**
 * Draws every look of the app small: effects, transitions, filters, animations, stickers, words and what can be done to a clip. What a phone's graphics chip makes of them can then be
 * compared with how they should be, which is kept in looks.json (made by KEEP=1 npm run e2e -- looks).
 */
import * as D from '@/data';
import { TITLES } from '@/data/titles';
import { HOWS, OWN0 } from '@/data/transitions';
import { MASK_SHAPES } from '@/data/maskShapes';
import { STICKER_FONTS } from '@/data/stickers';
import { PENS } from '@/engine/art';
import { Compositor, PATTERNS, type FrameIn, type FrameProvider, type RenderOpts } from '@/engine/gl/compositor';
import { areaMask, inner, newAdjust, newFx, newMedia, newProject, newSticker, newText, TEXT0, type Adjust, type Blend, type Mask, type MediaItem, type Project, type TextItem } from '@/engine/model';
import { placeTitle } from '@/engine/ops';
import { loadFonts } from '@/engine/text/fonts';
import { easel } from '@/engine/text/sheet';

/* ---------------------------------------------------------------- pictures to work on */

/** A drawn picture in place of a clip: sky, sun, hills, a house, somebody in a striped shirt. Like a photo it lies in the memory, large as it is. */
function drawn(w: number, h: number, sky: [string, string], shirt: string, ground = '#3f7d46'): HTMLCanvasElement {
  const c = document.createElement('canvas'), x = easel(c, w, h, true), g = x.createLinearGradient(0, 0, 0, 16);
  x.scale(w / 9, h / 16);
  sky.forEach((s, i) => g.addColorStop(i, s));
  x.fillStyle = g; x.fillRect(0, 0, 9, 16);
  x.fillStyle = '#ffe9a8'; x.beginPath(); x.arc(6.8, 2.6, 1.1, 0, 7); x.fill();
  x.fillStyle = ground; x.beginPath(); x.moveTo(0, 9); x.lineTo(3, 6.5); x.lineTo(6, 9); x.lineTo(9, 7.4); x.lineTo(9, 16); x.lineTo(0, 16); x.fill();
  x.fillStyle = '#8c4a2f'; x.fillRect(0.5, 9, 2.6, 2.6); x.fillStyle = '#20242c'; x.fillRect(1.3, 10, 0.9, 1.6);
  for (let i = 0; i < 12; i++) { x.fillStyle = i % 2 ? '#f4f1ea' : shirt; x.fillRect(3.6 + i * 0.3, 11, 0.3, 5); }
  x.fillStyle = '#c98f6b'; x.beginPath(); x.arc(5.4, 9.4, 1.5, 0, 7); x.fill();
  x.fillStyle = '#1b1512'; x.beginPath(); x.arc(5.4, 8.9, 1.5, 3.3, 6.1); x.fill();
  return c;
}
const paint = () => ({
  a: drawn(540, 960, ['#2b6cb0', '#f6ad55'], '#c53030'), b: drawn(540, 960, ['#1a202c', '#6b46c1'], '#d69e2e', '#1f5f6b'),
  small: drawn(90, 160, ['#2b6cb0', '#f6ad55'], '#c53030'), photo: drawn(1440, 2560, ['#2b6cb0', '#f6ad55'], '#c53030'), wide: drawn(640, 360, ['#2b6cb0', '#f6ad55'], '#c53030'), key: drawn(540, 960, ['#10c040', '#10c040'], '#c53030', '#10c040'),
});
let painted: ReturnType<typeof paint> | undefined;
/** They are made when they are first needed, and go again with `end`. */
const pics = () => (painted ??= paint());
const grounds = new Map<string, HTMLCanvasElement>();
function ground(c: string): HTMLCanvasElement { let e = grounds.get(c); if (!e) { e = document.createElement('canvas'); const x = easel(e, 4, 4); x.fillStyle = c; x.fillRect(0, 0, 4, 4); grounds.set(c, e); } return e; }
/** What stays when somebody is cut out: the person, with a soft edge. */
const person = (() => { const w = 36, h = 64, v = new Uint8Array(w * h); for (let i = 0; i < v.length; i++) { const x = ((i % w) + 0.5) / 4 - 5.4, y = (Math.floor(i / w) + 0.5) / 4, d = Math.min(Math.hypot(x, y - 9.4) - 1.7, Math.max(Math.abs(x) - 1.8, 11 - y)); v[i] = Math.max(0, Math.min(255, 128 - d * 400)); } return { w, h, v, ver: '1' }; })();
/** What else the app may know about the picture of a clip. */
const more = (what: string): Partial<FrameIn> | undefined => ({
  still: { still: true }, steady: { stab: [0.03, -0.02, 0.05, 1.1] }, gain: { gain: 1.4 }, slow: { mix: 0.4, then: { key: 'then', src: pics().b, ver: 1 } }, side: { rot: 1 }, cut: { cut: person },
} as Record<string, Partial<FrameIn>>)[what];
const frames: FrameProvider = (m, t, p) => {
  if (m.sub) return { key: m.asset, w: m.sub.w, h: m.sub.h, sub: { p: inner(m), t } };
  if (m.asset.startsWith('scene:')) return { key: m.asset, w: p.w, h: p.h, scene: { id: m.asset.slice(6), t, seed: 1 } };
  if (m.asset.startsWith('color:')) return { key: m.asset, w: p.w, h: p.h, src: ground(m.asset.slice(6)), ver: 1 };
  const [name, how] = m.asset.split('?'), src = pics()[name as keyof ReturnType<typeof paint>];
  return { key: m.asset, w: src.width, h: src.height, src, ver: 1, ...more(how) };
};

/* ---------------------------------------------------------------- the looks */

type Look = [id: string, make: () => Project, t: number, o?: RenderOpts];
const clip = (asset = 'a', over: Partial<MediaItem> = {}, dur = 4) => newMedia(asset, dur, { fit: 'fill', ...over });
const film = (over: Partial<MediaItem> = {}, layers: Project['layers'] = [], asset = 'a') => newProject({ w: 1080, h: 1920, main: [clip(asset, over)], layers });
const plain = (layers: Project['layers'], c = '#46525e') => newProject({ w: 1080, h: 1920, bg: { t: 'color', c }, layers });
const small = { x: 0.04, y: 0.03, scale: 0.72, rot: 8, opacity: 1 };
const mask = (over: Partial<Mask>): Mask => ({ type: 'rect', x: 0.03, y: 0.02, w: 0.62, h: 0.36, rot: 12, feather: 0, round: 0.2, invert: false, ...over });
const WORDS = 'എന്റെ കേരളം', letters = (over: Partial<TextItem['style']> = {}) => ({ ...structuredClone(TEXT0), size: 19, ...over });
const words = (over: Partial<TextItem> = {}, text = WORDS) => film({}, [newText(text, 0, 4, { style: letters(), ...over })]);

function all(): Look[] {
  const l: Look[] = [], add = (id: string, make: () => Project, t = 1.3, o?: RenderOpts) => { l.push([id, make, t, o]); };

  add('clip as it is', () => film()); add('clip made larger', () => film({}, [], 'small')); add('clip made larger, simply', () => film({}, [], 'small'), 1, { fine: false }); add('photo made smaller', () => film({}, [], 'photo?still'));
  add('clip that fits', () => newProject({ w: 1080, h: 1920, bg: { t: 'blur', amt: 0.6 }, main: [newMedia('wide', 4)] })); add('clip filmed sideways', () => film({}, [], 'wide?side'));
  add('clip mirrored', () => film({ tf: { ...small, flipX: true } })); add('clip upside down', () => film({ tf: { ...small, flipY: true, opacity: 0.6 } }));
  for (const turn of [1, 2, 3] as const) add(`clip turned ${turn}`, () => film({ crop: { x: 0.1, y: 0.05, w: 0.7, h: 0.8, turn } }));
  add('clip straightened', () => film({ crop: { x: 0, y: 0, w: 1, h: 1, turn: 0, tilt: 11 } })); add('clip in perspective', () => film({ crop: { x: 0, y: 0, w: 1, h: 1, turn: 0, kx: 60, ky: -40 } }));
  add('clip steadied', () => film({}, [], 'a?steady')); add('clip against flicker', () => film({}, [], 'a?gain')); add('clip in slow motion', () => film({}, [], 'a?slow'));
  add('clip without its key colour', () => newProject({ w: 1080, h: 1920, bg: { t: 'color', c: '#7a2f5e' }, main: [clip('key', { chroma: { color: '#10c040', sim: 0.5, smooth: 0.3, spill: 0.5 } })] }));
  add('clip with a border', () => film({ tf: small, edge: { c: '#fff4dd', w: 3, foot: 9, shadow: 0.6 } })); add('clip in a window', () => film({ frame: [0.6, 0.4], pan: { x: 0.4, y: -0.3, z: 1.4 } }));
  add('clip with motion blur', () => film({ mblur: 90, kf: { x: [{ t: 0, v: -0.4 }, { t: 2, v: 0.4 }], scale: [{ t: 0, v: 0.6 }, { t: 2, v: 0.9 }] } })); add('clip in a clip', () => film({ asset: 'comp:1', tf: small, sub: film({ filter: { id: D.FILTERS[2].id, amt: 1 } }, [newText(WORDS, 0, 4, { style: letters() })]) }));
  add('person cut out', () => film({}, [], 'a?cut')); add('background taken', () => film({ cut: { what: 'auto', invert: true } }, [], 'a?cut')); add('person with an outline', () => film({ edge: { c: '#ffffff', w: 2, shadow: 0.6 } }, [], 'a?cut'));
  for (const how of ['blur', 'grey', 'dark', 'color'] as const) add(`background ${how}`, () => film({ cut: { what: 'auto', back: { how, amt: 0.8, c: '#1f6f8b' } } }, [], 'a?cut'));
  add('background filled behind a cut out person', () => newProject({ w: 1080, h: 1920, bg: { t: 'blur', amt: 0.6 }, main: [clip('a?cut', { tf: small })] }));
  add('colours of a look that somebody brought', () => film({ lut: { asset: 'l', amt: 0.9 } }), 1, { lut: () => { const n = 9, data = new Float32Array(n ** 3 * 3); for (let i = 0; i < n ** 3; i++) { const r = (i % n) / 8, g = (Math.floor(i / n) % n) / 8, b = Math.floor(i / n / n) / 8; data.set([g, b, r * r], i * 3); } return { size: n, data }; } });

  const both: (keyof Adjust)[] = ['exp', 'bri', 'con', 'sat', 'vib', 'temp', 'tint', 'hue', 'hi', 'sh', 'wh', 'bl'], one: (keyof Adjust)[] = ['fade', 'sharp', 'clar', 'dehaze', 'vig', 'grain', 'glow', 'nr'];
  for (const k of [...both, ...one]) add(`colour ${k}`, () => film({ adj: { [k]: 70 } }));
  for (const k of both) add(`colour ${k} down`, () => film({ adj: { [k]: -70 } }));
  add('colours one by one', () => film({ adj: { hsl: { red: [60, 20, -20], orange: [-30, 60, 0], blue: [80, 0, 30], green: [-90, 40, 0], purple: [20, 20, 20] } } }));
  add('colour curves', () => film({ adj: { curves: { m: [[0, 0.1], [0.4, 0.6], [1, 0.95]], r: [[0, 0], [0.5, 0.3], [1, 1]], b: [[0, 0.3], [1, 0.7]] } } })); add('colour wheels', () => film({ adj: { wheels: { lift: [0.4, -0.3, 0.1], gamma: [-0.3, 0.3, 0.1], gain: [0.3, 0.4, -0.1] } } }));
  add('colour over everything', () => film({}, [newAdjust(0, 4, { adj: { temp: 80, con: 30, vig: 50, clar: 40 } })])); add('colour in one place', () => film({}, [newAdjust(0, 4, { adj: { sat: -100, exp: 40 }, mask: areaMask({ w: 1080, h: 1920 }, 'circle', 0.7) })]));
  for (const f of D.FILTERS) add(`filter ${f.id}`, () => film({ filter: { id: f.id, amt: 1 } }));

  for (const b of ['multiply', 'screen', 'overlay', 'softlight', 'hardlight', 'dodge', 'burn', 'darken', 'lighten', 'difference', 'exclusion', 'add', 'subtract', 'linearburn', 'hue', 'saturation', 'color', 'luminosity'] as Blend[]) add(`mixed by ${b}`, () => film({}, [newMedia('b', 4, { tf: small, blend: b, fit: 'fill' })]));
  const cut = (id: string, over: Partial<Mask>) => { add(`mask ${id}`, () => film({}, [newMedia('b', 4, { fit: 'fill', mask: mask(over) })])); };
  for (const type of ['line', 'band', 'circle', 'rect', 'heart', 'star', 'diamond'] as const) { cut(type, { type }); cut(`${type} soft, inside out`, { type, feather: 0.4, invert: true }); }
  for (const s of MASK_SHAPES) cut(`shape ${s.id}`, { type: 'shape', id: s.id, h: 0.42 });
  cut('words', { type: 'text', text: WORDS, w: 0.9, h: 0.3 }); cut('drawn', { type: 'pen', pts: [[-0.5, -0.4, 1], [0.4, -0.5, 0], [0.5, 0.3, 1], [-0.2, 0.5, 0]], feather: 0.1 });
  cut('painted', { type: 'brush', x: 0, y: 0, w: 1, h: 1, rot: 0, strokes: [{ p: [-0.3, -0.3, 0, 0, 0.3, -0.2], w: 0.2 }, { p: [-0.1, -0.1, 0.1, 0.2], w: 0.08, rub: true }] });
  for (const id of PATTERNS.filter(Boolean)) add(`ground ${id}`, () => newProject({ w: 1080, h: 1920, bg: { t: 'pattern', id, c: ['#1f3a36', '#f3ece0'] }, main: [newMedia('wide', 4)] }));
  add('ground in three colours', () => newProject({ w: 1080, h: 1920, bg: { t: 'grad', c: ['#e5482d', '#f3ece0', '#2f6f6a'], a: 60 }, main: [newMedia('wide', 4)] }));
  add('ground from a photo', () => newProject({ w: 1080, h: 1920, bg: { t: 'image', asset: 'photo?still' }, main: [newMedia('wide', 4)] }));

  for (const e of D.EFFECTS) add(`effect ${e.id}`, () => film({}, [newFx(e.id, 0, 4, { fx: { id: e.id, amt: e.amt ?? 0.8, speed: 1 } })]));
  add('effect on one clip', () => film({ tf: small, fx: [{ id: D.EFFECTS[3].id, amt: 0.8, speed: 1 }] })); add('effect in one place', () => film({}, [newFx(D.EFFECTS[5].id, 0, 4, { fx: { id: D.EFFECTS[5].id, amt: 1, speed: 1 }, mask: areaMask({ w: 1080, h: 1920 }, 'rect', 0.7) })]));
  const change = (trans: MediaItem['trans']) => { const p = newProject({ w: 1080, h: 1920, main: [clip('a', { trans }, 2), clip('b', { start: 1 }, 2)] }); return p; };
  for (const d of D.TRANSITIONS) { add(`transition ${d.id}`, () => change({ id: d.id, dur: 1 }), 1.3); add(`transition ${d.id}, later`, () => change({ id: d.id, dur: 1 }), 1.7); }
  for (const how of HOWS) add(`transition of one's own, ${how}`, () => change({ id: 'own', dur: 1, own: { ...OWN0, how, move: 0, blur: 0, soft: 0.2 } }), 1.45);
  add(`transition of one's own, everything`, () => change({ id: 'own', dur: 1, own: { ...OWN0, how: 'line', dir: 30, move: 0.6, zoom: 0.4, turn: 40, blur: 0.6, soft: 0.4, flash: 0.3, color: '#ffcc66', shake: 0.4, split: 0.6 } }), 1.45);
  const when = (a: { kind: string; dur?: number }, d: number) => (a.kind === 'in' ? d * 0.4 : a.kind === 'out' ? 4 - d * 0.5 : Math.min(3.5, d * 0.7));
  for (const a of D.CLIP_ANIMS) add(`moving clip ${a.id}`, () => film({ anim: { [a.kind]: { id: a.id, dur: a.dur ?? 0.6 } } }), when(a, a.dur ?? 0.6));

  for (const s of D.SCENES) add(`scene ${s.id}`, () => newProject({ w: 1080, h: 1920, main: [newMedia('scene:' + s.id, 8, { fit: 'fill' })] }), 2.3);
  for (const s of D.STICKERS) if (s.id !== 'emoji') add(`sticker ${s.id}`, () => plain([newSticker(s.id, 0, 5, { tf: { x: 0, y: 0, scale: Math.min(3.2, 3.6 / (s.ar ?? 1)), rot: 0, opacity: 1 } })]), 0.9);
  for (const pen of PENS) add(`pen ${pen.id}`, () => plain([newSticker('', 0, 4, { art: { w: 80, h: 80, strokes: [{ p: [-36, -20, -10, 30, 8, -28, 34, 22], w: 9, c: '#ffcf4a', c2: '#e5482d', pen: pen.id }] } })]));

  for (const x of D.TEXT_PRESETS) add(`words like ${x.id}`, () => film({}, [newText(x.sample ?? WORDS, 0, 4, { style: letters({ size: 17, ...x.style }), blend: x.blend })], 'b'));
  for (const a of D.TEXT_ANIMS) add(`moving words ${a.id}`, () => words({ anim: { [a.kind]: { id: a.id, dur: a.dur ?? 0.8 } } }), when(a, a.dur ?? 0.8));
  for (const mode of ['color', 'box', 'pop', 'fill'] as const) { add(`words lit by ${mode}`, () => words({ karaoke: { c: '#ffd23f', mode } }), 1.7); add(`Arabic words lit by ${mode}`, () => words({ karaoke: { c: '#ffd23f', mode }, style: letters({ font: 'amiri' }) }, 'كيرالا بلدي الجميل'), 1.7); }
  add('words on a curve', () => words({ style: letters({ curve: 60 }) })); add('words from top to bottom', () => words({ style: letters({ vert: true, size: 12 }) }));
  add('words with marks', () => words({ marks: [{ a: 0, b: 5, c: '#ffd23f', bg: '#8a1f3c', k: 1.4 }] }));
  for (const d of TITLES) { const { layers, dur } = d.make(); add(`title ${d.id}`, () => { const p = film({}, [], 'b'); p.layers = placeTitle(p, { layers, at: d.at }); return p; }, Math.min(3.8, dur * 0.5)); }
  return l;
}

/* ---------------------------------------------------------------- drawing them */

const W = 144, H = 256, X = 5, Y = 8;
let list: Look[] | undefined, comp: Compositor | undefined;

/** What `draw` says of all it was asked for when the graphics chip was taken away meanwhile. */
export const GAVE_UP = '!the graphics chip gave up';
/** What lay on the graphics chip is gone with it: the drawer, and in Chrome also what was painted on canvases. */
const forget = () => { comp = undefined; painted = undefined; grounds.clear(); };
function drawer(): Compositor {
  comp?.dispose();
  const c = new Compositor(document.createElement('canvas'), { once: true });
  c.g.gl.canvas.addEventListener('webglcontextlost', () => { if (comp === c) forget(); });
  return c;
}
/** The names of all looks, in their order. */
export const names = () => (list ??= all()).map((l) => l[0]);

/** Draws `n` looks from number `from` on. For each: the middle colour of 5 × 8 fields as red, green and blue, in base64; or, after a "!", what went wrong. */
export async function draw(from: number, n: number): Promise<Record<string, string>> {
  const out: Record<string, string> = {}, some = (list ??= all()).slice(from, from + n).map(([id, make, t, o]) => ({ id, p: make(), t, o })), need = [...STICKER_FONTS];
  for (const { p } of some) for (const x of [p, ...p.main.flatMap((m) => m.sub ?? [])]) for (const l of x.layers) if (l.kind === 'text') need.push({ id: l.style.font, weight: l.style.weight }, ...(l.marks ?? []).map((m) => ({ id: m.font ?? l.style.font, weight: m.weight ?? l.style.weight })));
  await loadFonts(need.map((f) => ({ ...f, text: WORDS + 'كيرالا' })));
  if (from === 0 || !comp) comp = drawer();
  const mine = comp, { g } = mine;
  for (const { id, p, t, o } of some) {
    try {
      mine.size(W, H);
      const made = mine.start(p, t, frames, { fine: true, ...o });
      if (!made) { out[id] = '!nothing was drawn'; continue; }
      const little = g.target(X * 16, Y * 16);
      g.copy(made.pic, little);
      const px = g.read(little), mean = new Float64Array(X * Y * 3), w = little.w;
      g.release(made.pic, little);
      for (let i = 0; i < w * little.h; i++) for (let c = 0; c < 3; c++) mean[(Math.floor(Math.floor(i / w) / 16) * X + Math.floor((i % w) / 16)) * 3 + c] += px[i * 4 + c] / 256;
      out[id] = made.ok ? btoa(String.fromCharCode(...mean.map(Math.round))) : '!something was not ready';
    } catch (e) { out[id] = '!' + String((e as Error).message ?? e).slice(0, 300); }
  }
  // Chrome tells a page only a moment later that its graphics process has ended: until then nothing is drawn, and all that is read is black
  if (Object.values(out).some((x) => x[0] === '!' || /^A+$/.test(x))) for (let k = 0; k < 10 && comp === mine; k++) await new Promise((r) => setTimeout(r, 50));
  if (comp !== mine || g.gone) { forget(); for (const { id } of some) out[id] = GAVE_UP; }
  return out;
}
/** Lets the memory go. */
export function end() {
  comp?.dispose(); comp = undefined; list = undefined;
  for (const c of [...Object.values(painted ?? {}), ...grounds.values()]) c.width = 0;
  painted = undefined; grounds.clear();
}
