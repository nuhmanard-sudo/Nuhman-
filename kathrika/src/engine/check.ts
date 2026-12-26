/**
 * Looks through what comes from somewhere else: a template somebody sent, or a backup. Such a file can be damaged, written by hand, or made to do harm.
 * Everything in it is compared with what the app itself would write. What fits is taken over, a number that is too large becomes as large as it may be,
 * and the rest is left out. Each table has a line for every field of its type, so a field that comes to the project document later cannot be forgotten here.
 */
import type { Credit } from '@/data/audio/online';
import type { Asset, Look } from './media/assets';
import {
  clamp, every, layoutMain, uid,
  type Adjust, type AdjustItem, type AnimRef, type AnyItem, type Art, type AudioItem, type Background, type BeatPlan, type Blend, type Chroma, type Collage, type ColorProps, type Crop, type Cut, type CutStroke, type Ease,
  type Edge, type FilterRef, type FxItem, type FxRef, type HslBand, type Id, type Item, type Keyframe, type Keyframes, type LayerItem, type LutRef, type Mark, type Marker, type Mask, type MediaItem, type NamedEase,
  type OwnTrans, type Paint, type Project, type SoundProps, type StickerItem, type Stroke, type TextItem, type TextStyle, type TransRef, type Transform,
} from './model';
import { compIdOf } from './ops';

/* ------------------------------------------------------------------ the parts tables are made of */

/** Gives back a good value, or nothing. */
export type Check<T> = (v: unknown) => T | undefined;
/** For a field that has to be there. When its value is no good, `or` takes its place; without that, the whole thing is no good. */
export interface Must<T> { good: Check<T>; or?: T }
export const must = <T>(good: Check<T>, or?: T): Must<T> => ({ good, or });
type Line<T, K extends keyof T> = {} extends Pick<T, K> ? Check<Exclude<T[K], undefined>> : Must<T[K]>;
export type Table<T> = { [K in keyof T]-?: Line<T, K> };

export function thing<T extends object>(table: Table<T>): Check<T> {
  const lines = Object.entries(table) as [string, Check<unknown> | Must<unknown>][];
  return (v) => {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
    const out: Record<string, unknown> = {};
    for (const [k, line] of lines) {
      const x = Object.hasOwn(v, k) ? (v as Record<string, unknown>)[k] : undefined, free = typeof line === 'function', y = x === undefined ? undefined : (free ? line : line.good)(x) as unknown;
      if (y !== undefined) out[k] = y;
      else if (!free) { if (line.or === undefined) return undefined; out[k] = line.or; }
    }
    return out as T;
  };
}
/** One of several kinds of thing, told apart by one field. */
const oneOf = <U extends object, B extends keyof U>(by: B, kinds: { [K in U[B] & string]: Check<Extract<U, Record<B, K>>> }): Check<U> => (v) => {
  const k = (v as U | null)?.[by];
  return typeof k === 'string' && Object.hasOwn(kinds, k) ? (kinds[k as U[B] & string] as Check<U>)(v) : undefined;
};
export const num = (lo = -1e6, hi = 1e6): Check<number> => (v) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : undefined);
export const count = (lo: number, hi: number): Check<number> => (v) => { const n = num(lo, hi)(v); return n === undefined ? undefined : Math.round(n); };
const step = <T extends number>(...l: T[]): Check<T> => (v) => (l.includes(v as T) ? (v as T) : undefined);
export const flag: Check<boolean> = (v) => (typeof v === 'boolean' ? v : undefined);
/** Words for people, cut off where they are too long. */
export const words = (most: number): Check<string> => (v) => (typeof v === 'string' ? v.slice(0, most) : undefined);
export const like = (re: RegExp): Check<string> => (v) => (typeof v === 'string' && re.test(v) ? v : undefined);
/** One of these words. The list must name every one of its type. */
export const among = <T extends string>(l: Record<T, 1>): Check<T> => (v) => (typeof v === 'string' && Object.hasOwn(l, v) ? (v as T) : undefined);
export const list = <T>(good: Check<T>, most: number): Check<T[]> => (v) => {
  if (!Array.isArray(v)) return undefined;
  const out: T[] = [];
  for (let i = 0; i < v.length && i < most; i++) { const y = good(v[i]); if (y !== undefined) out.push(y); }
  return out;
};
const row = <T extends readonly unknown[]>(...good: { [K in keyof T]: Check<T[K]> }): Check<T> => (v) => {
  if (!Array.isArray(v) || v.length !== good.length) return undefined;
  const out = good.map((g, i) => g(v[i]));
  return out.includes(undefined) ? undefined : (out as unknown as T);
};

/* ------------------------------------------------------------------ small things */

const DAY = 86400;
const time = num(0, DAY), share = num(0, 1), percent = num(-100, 100), strong = num(0, 100), name = words(300);
/** Name of an effect, a font, a layout … Unknown ones do nothing. */
export const key = like(/^[\w.:-]{1,80}$/);
/** Only as numbers. A word could be an address, which the phone would go and look up. */
export const colour = like(/^#[\da-f]{3,8}$/i);
/** Something of the person's own. */
const own = like(/^[\w-]{1,80}$/);
const place: Check<Id> = (v) => own(v) ?? like(/^(scene:[\w-]{1,60}(\?[\da-f,]{1,60})?|color:#[\da-f]{3,8}|comp:[\w.:-]{1,90})$/i)(v);
const sound: Check<Id> = (v) => own(v) ?? like(/^((sfx|music):[\w.-]{1,80}|comp:[\w.:-]{1,90})$/)(v);

const named = among<NamedEase>({ linear: 1, in: 1, out: 1, inout: 1, backOut: 1, elasticOut: 1, bounceOut: 1, hold: 1 });
const drawn = row<readonly [number, number, number, number]>(num(-10, 10), num(-10, 10), num(-10, 10), num(-10, 10));
const ease: Check<Ease> = (v) => named(v) ?? drawn(v);
const keys = list(thing<Keyframe>({ t: must(num(-DAY, DAY)), v: must(num()), e: ease }), 50000);
const kf = thing<Keyframes>({ x: keys, y: keys, scale: keys, rot: keys, opacity: keys, vol: keys, str: keys, mx: keys, my: keys, mw: keys, mh: keys, mr: keys, mf: keys });
const tf = thing<Transform>({ x: must(num(-100, 100), 0), y: must(num(-100, 100), 0), scale: must(num(0, 200), 1), rot: must(num(), 0), opacity: must(share, 1), flipX: flag, flipY: flag });
const blend = among<Blend>({ normal: 1, multiply: 1, screen: 1, overlay: 1, softlight: 1, hardlight: 1, dodge: 1, burn: 1, darken: 1, lighten: 1, difference: 1, exclusion: 1, add: 1, subtract: 1, linearburn: 1, hue: 1, saturation: 1, color: 1, luminosity: 1 });
const strokes = list(thing<Stroke>({ p: must(list(num(-1e4, 1e4), 40000)), w: must(num(0, 1000)), rub: flag, c: colour, c2: colour, pen: key }), 5000);
const mask = thing<Mask>({
  type: must(among<Mask['type']>({ line: 1, band: 1, circle: 1, rect: 1, heart: 1, star: 1, diamond: 1, shape: 1, pen: 1, text: 1, brush: 1 })), x: must(num(-100, 100), 0), y: must(num(-100, 100), 0), w: must(num(0, 100), 1), h: must(num(0, 100), 1),
  rot: must(num(), 0), feather: must(num(0, 10), 0), round: must(num(0, 10), 0), invert: must(flag, false), id: key, text: words(500), font: key, weight: num(1, 1000), pts: list(row<[number, number, 0 | 1]>(num(-100, 100), num(-100, 100), step(0, 1)), 500), strokes,
});
const chroma = thing<Chroma>({ color: must(colour), sim: must(num(-10, 10), 0.4), smooth: must(num(-10, 10), 0.1), spill: must(num(-10, 10), 0.1) });

const points = list(row<[number, number]>(num(-1, 2), num(-1, 2)), 100), band = row<[number, number, number]>(num(-360, 360), percent, percent), wheel = row<[number, number, number]>(num(-5, 5), num(-5, 5), num(-5, 5));
const adjust = thing<Adjust>({
  exp: percent, bri: percent, con: percent, sat: percent, vib: percent, temp: percent, tint: percent, hue: num(-360, 360), hi: percent, sh: percent, wh: percent, bl: percent, fade: percent, sharp: percent, clar: percent, dehaze: percent, vig: percent,
  grain: percent, glow: percent, nr: strong, hsl: thing<Partial<Record<HslBand, [number, number, number]>>>({ red: band, orange: band, yellow: band, green: band, aqua: band, blue: band, purple: band, magenta: band }),
  curves: thing<NonNullable<Adjust['curves']>>({ m: points, r: points, g: points, b: points }), wheels: thing<NonNullable<Adjust['wheels']>>({ lift: wheel, gamma: wheel, gain: wheel }),
});
const filter = thing<FilterRef>({ id: must(key), amt: must(num(0, 10), 1) });
const COLOR: Table<ColorProps> = { adj: adjust, filter, lut: thing<LutRef>({ asset: must(own), amt: must(num(0, 10), 1) }) };
const SOUND: Table<SoundProps> = {
  vol: must(num(0, 20), 1), muted: flag, fadeIn: time, fadeOut: time, voice: key, denoise: strong, clean: among<'voice'>({ voice: 1 }), duck: flag, pitch: num(-48, 48), even: flag,
  eq: row<[number, number, number, number, number]>(num(-60, 60), num(-60, 60), num(-60, 60), num(-60, 60), num(-60, 60)),
};
const effect = thing<FxRef>({ id: must(key), amt: must(num(0, 10), 1), speed: must(num(0, 50), 1), a: num(), b: num(), color: colour }), effects = list(effect, 50);
const move = thing<AnimRef>({ id: must(key), dur: must(num(0.01, DAY), 0.6) }), moves = thing<NonNullable<TextItem['anim']>>({ in: move, out: move, loop: move });
const ownTrans = thing<OwnTrans>({
  how: must(among<OwnTrans['how']>({ fade: 1, line: 1, circle: 1, diamond: 1, star: 1, heart: 1, clock: 1, blinds: 1, blocks: 1, cloud: 1 })), dir: must(num(), 0), move: must(num(0, 10), 0), zoom: must(num(-10, 10), 0), turn: must(num(), 0),
  blur: must(num(0, 10), 0), soft: must(num(0, 10), 0), flash: must(num(0, 10), 0), color: must(colour, '#ffffff'), shake: must(num(0, 10), 0), split: must(num(0, 10), 0), e: must(ease, 'inout'),
});
const crop = thing<Crop>({ x: must(num(-2, 2), 0), y: must(num(-2, 2), 0), w: must(num(0.001, 4), 1), h: must(num(0.001, 4), 1), turn: must(step<Crop['turn']>(0, 1, 2, 3), 0), tilt: num(-90, 90), kx: percent, ky: percent });
const cut = thing<Cut>({
  what: must(among<Cut['what']>({ auto: 1, people: 1, thing: 1, tap: 1 })), fine: flag, at: list(row<[number, number, number]>(num(-1, 2), num(-1, 2), time), 200), grow: percent, soft: strong, invert: flag,
  brush: list(thing<CutStroke>({ add: flag, w: must(share), p: must(list(num(-5, 5), 40000)) }), 5000), back: thing<NonNullable<Cut['back']>>({ how: must(among<NonNullable<Cut['back']>['how']>({ blur: 1, grey: 1, dark: 1, color: 1 })), amt: must(share, 1), c: colour }),
});

const tones = list(colour, 20), most = <T>(good: Check<T[]>, least: number): Check<T[]> => (v) => { const l = good(v); return l && l.length >= least ? l : undefined; };
const paint: Check<Paint> = oneOf<Paint, 't'>('t', { solid: thing({ t: must(among<'solid'>({ solid: 1 })), c: must(colour, '#ffffff') }), grad: thing({ t: must(among<'grad'>({ grad: 1 })), c: must(most(tones, 1)), a: must(num(), 0) }) });
const ground: Check<Background> = oneOf<Background, 't'>('t', {
  color: thing({ t: must(among<'color'>({ color: 1 })), c: must(colour, '#000000') }), grad: thing({ t: must(among<'grad'>({ grad: 1 })), c: must(most(tones, 1)), a: must(num(), 0) }), blur: thing({ t: must(among<'blur'>({ blur: 1 })), amt: must(share, 0.5) }),
  pattern: thing({ t: must(among<'pattern'>({ pattern: 1 })), id: must(key), c: must(most(tones, 1)) }), image: thing({ t: must(among<'image'>({ image: 1 })), asset: must(own) }),
});
type Part<K extends keyof TextStyle> = NonNullable<TextStyle[K]>;
const near = num(-10, 10);
export const textStyle = thing<TextStyle>({
  font: must(key, 'manjari'), weight: must(num(1, 1000), 400), italic: flag, size: must(num(0.1, 1000), 9), fill: must(paint, { t: 'solid', c: '#ffffff' }), strokes: list(thing({ c: must(colour), w: must(num(0, 5)) }), 20),
  shadow: thing<Part<'shadow'>>({ c: must(colour), x: must(near, 0), y: must(near, 0), blur: must(num(0, 10), 0) }), glow: thing<Part<'glow'>>({ c: must(colour), size: must(num(0, 10), 0) }), extrude: thing<Part<'extrude'>>({ c: must(colour), depth: must(num(0, 10), 0), a: must(num(), 0) }),
  bg: thing<Part<'bg'>>({ c: must(colour), a: must(share, 1), r: must(num(0, 10), 0), px: must(num(0, 10), 0), py: must(num(0, 10), 0), shape: must(among<Part<'bg'>['shape']>({ box: 1, line: 1, skew: 1, ticket: 1, brush: 1, under: 1, speech: 1 }), 'box'), border: colour }),
  spacing: must(near, 0), line: must(num(0.1, 20), 1.25), align: must(among<TextStyle['align']>({ l: 1, c: 1, r: 1 }), 'c'), hollow: flag, upper: flag, under: flag, width: must(num(0.01, 50), 0.86), fit: num(0.1, 1000), curve: percent, vert: flag,
  dir: among<Part<'dir'>>({ ltr: 1, rtl: 1 }), wide: flag,
});
const LETTERS = 20000;
const marks = list(thing<Mark>({ a: must(count(0, LETTERS)), b: must(count(0, LETTERS)), c: colour, bg: colour, k: num(0.01, 50), font: key, weight: num(1, 1000) }), LETTERS);

/* ------------------------------------------------------------------ the project */

const ITEM: Table<Item> = { id: must(key), start: must(time, 0), dur: must(num(0.01, DAY)), lane: must(count(0, 500), 0), group: key, off: flag, lock: flag, title: key };
const CLIP = { asset: must(place), in: must(time, 0), speed: must(num(0.01, 1000), 1), curve: most(list(row<[number, number]>(num(-1, 2), num(0.01, 1000)), 500), 1), keepPitch: must(flag, true) };

/** Steep enough for everything that was ever made, and too little to keep a phone busy for ever. */
const MOST = 20000, DEEPEST = 8;
let room = 0, deep = 0;
const counted = <T extends AnyItem>(good: Check<T>): Check<T> => (v) => (room-- > 0 ? good(v) : undefined);
const inside: Check<Project> = (v) => { if (deep >= DEEPEST) return undefined; deep++; try { return timeline(v); } finally { deep--; } };

const mediaLine = thing<MediaItem>({
  ...ITEM, ...COLOR, ...SOUND, ...CLIP, kind: must(among<'media'>({ media: 1 })), tf: must(tf, { x: 0, y: 0, scale: 1, rot: 0, opacity: 1 }), kf, fit: must(among<MediaItem['fit']>({ fit: 1, fill: 1 }), 'fit'),
  crop, mask, chroma, blend, cut, frame: row<[number, number]>(num(0.0001, 20), num(0.0001, 20)), pan: thing({ x: must(num(-5, 5), 0), y: must(num(-5, 5), 0), z: must(num(0.05, 100), 1) }), cell: count(0, 500),
  edge: thing<Edge>({ c: must(colour), w: must(num(0, 200), 0), foot: num(0, 200), shadow: strong }), fx: effects, anim: moves, str: share, steady: step<1 | 2 | 3>(1, 2, 3), flicker: flag, mblur: strong, smooth: flag, bg: ground, sub: inside,
  trans: thing<TransRef>({ id: must(key), dur: must(num(0, 600), 0.6), own: ownTrans }), slot: count(0, 5000),
});
/** A combined clip is nothing without what is in it, and its name says how long and how large that is. */
const media: Check<MediaItem> = (v) => {
  const m = mediaLine(v);
  if (!m || m.asset.startsWith('comp:') !== !!m.sub) return undefined;
  if (!m.sub) return m;
  const good = compIdOf(m.sub), plain = (id: Id) => id.slice(0, id.lastIndexOf(':'));
  return plain(good) === plain(m.asset) ? m : { ...m, asset: good };
};
const area = { all: flag, str: share, mask, kf };
const layer: Check<LayerItem> = oneOf<LayerItem, 'kind'>('kind', {
  media,
  text: thing<TextItem>({
    ...ITEM, kind: must(among<'text'>({ text: 1 })), text: must(words(LETTERS), ''), style: must(textStyle), marks, tf: must(tf, { x: 0, y: 0, scale: 1, rot: 0, opacity: 1 }), kf, blend, anim: moves, cap: flag, has: list(key, 1000),
    karaoke: thing<NonNullable<TextItem['karaoke']>>({ c: must(colour), mode: must(among<NonNullable<TextItem['karaoke']>['mode']>({ color: 1, box: 1, pop: 1, fill: 1 }), 'color') }),
  }),
  sticker: thing<StickerItem>({ ...ITEM, kind: must(among<'sticker'>({ sticker: 1 })), sticker: must(key), art: thing<Art>({ w: must(num(0, 5000)), h: must(num(0, 5000)), strokes: must(strokes), write: time }), text: words(2000), color: colour, tf: must(tf, { x: 0, y: 0, scale: 1, rot: 0, opacity: 1 }), kf, blend, anim: moves }),
  fx: thing<FxItem>({ ...ITEM, ...area, kind: must(among<'fx'>({ fx: 1 })), fx: must(effect) }),
  adjust: thing<AdjustItem>({ ...ITEM, ...COLOR, ...area, kind: must(among<'adjust'>({ adjust: 1 })) }),
});
const audio = thing<AudioItem>({ ...ITEM, ...SOUND, ...CLIP, asset: must(sound), kind: must(among<'audio'>({ audio: 1 })), name: must(name, ''), kf, beats: list(time, 50000), sub: inside });

const day = num(0, 1e14);
const line = thing<Project>({
  v: must(step<1>(1)), id: must(key), name: must(name, ''), created: must(day, 0), updated: must(day, 0), w: must(count(16, 8192)), h: must(count(16, 8192)), fps: must(num(1, 240), 30), bg: must(ground, { t: 'color', c: '#000000' }),
  main: must(list(counted(media), MOST)), layers: must(list(counted(layer), MOST)), audio: must(list(counted(audio), MOST)), link: must(flag, true), cover: thing<NonNullable<Project['cover']>>({ t: must(time, 0), asset: own, sub: inside }),
  markers: list(thing<Marker>({ t: must(time), c: must(colour), name }), 5000), template: key, photo: flag, trash: day, collage: thing<Collage>({ id: must(like(/^[\w+-]{1,80}$/)), gap: must(strong, 0), pad: must(strong, 0), round: must(strong, 0) }),
  beat: thing<BeatPlan>({ music: must(sound), pace: must(num(0, 1000)), join: must(key), clips: must(list(own, MOST)), seed: must(num(-1e12, 1e12)) }),
});
/** Clips sit end to end, and each item has a name of its own. */
function timeline(v: unknown): Project | undefined {
  const p = line(v), seen = new Set<Id>();
  if (!p) return undefined;
  for (const i of [...p.main, ...p.layers, ...p.audio]) { if (seen.has(i.id)) i.id = uid('i'); seen.add(i.id); }
  const q = { ...p, main: p.main.map((c) => ({ ...c })) };
  layoutMain(q);
  return q.main.some((c, i) => Math.abs(c.start - p.main[i].start) > 1e-6 || c.lane !== p.main[i].lane) ? q : p;
}

/** The project in it, fit for use, or nothing when it is none. */
export const goodProject: Check<Project> = (v) => { room = MOST; deep = 0; return timeline(v); };
/** The same film without what the app cannot deal with. One in which all is right comes back as it is. */
export function mended(p: Project): Project {
  const q = goodProject(p), said = (o: Project) => JSON.stringify(o, (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
  return q && said(q) !== said(p) ? q : p;
}
/** What pasting a look could make of a film in earlier versions, and no page can show: an effect layer without its effect, and a clip whose effects are no list. */
export const torn = (p: Project): boolean => { let yes = false; every(p, (i) => { yes ||= i.kind === 'fx' ? !i.fx?.id : i.kind === 'media' && !!i.fx && !Array.isArray(i.fx); }); return yes; };

/* ------------------------------------------------------------------ files and looks */

const page = like(/^https?:\/\/[^\s"'<>]{1,1000}$/), picture = like(/^data:image\/(jpeg|png|webp|gif);base64,[\w+/=]{0,600000}$/);
export const goodPicture = picture;
/** What is written about a file. The file itself is read as carefully as any other. */
export const goodAsset = thing<Omit<Asset, 'film' | 'gone'>>({
  id: must(own), kind: must(among<Asset['kind']>({ video: 1, image: 1, audio: 1, scene: 1, lut: 1 })), name: must(name, ''), mime: must(like(/^[\w.+/-]{0,100}$/), ''), size: must(num(0, 1e13), 0), w: must(num(0, 1e5), 0), h: must(num(0, 1e5), 0), dur: must(num(0, 1e7), 0),
  fps: num(0, 1000), loop: num(0, 1e5), audio: flag, hdr: among<NonNullable<Asset['hdr']>>({ hlg: 1, pq: 1, no: 1 }), created: must(day, 0), thumb: picture, temp: flag, rev: thing<NonNullable<Asset['rev']>>({ of: must(own), from: must(num(0, 1e7)), to: must(num(0, 1e7)) }), look: thing<Look>({ filter, fx: effects, crop }),
  credit: thing<Credit>({ title: must(name, ''), by: must(name, ''), lic: must(words(100), ''), terms: page, page, src: must(page, '') }),
});
/** Looks the person kept. */
export const LOOKS = { blend, anim: moves, fx: effects, own: ownTrans, ...COLOR };
