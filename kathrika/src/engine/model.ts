/** The project document: everything the editor saves, and the pure functions that read it. */

export type Id = string;

export type Ease =
  | 'linear' | 'in' | 'out' | 'inout' | 'backOut' | 'elasticOut' | 'bounceOut' | 'hold';

export interface Keyframe { t: number; v: number; e?: Ease }
export type KfProp = 'x' | 'y' | 'scale' | 'rot' | 'opacity' | 'vol';
export type Keyframes = Partial<Record<KfProp, Keyframe[]>>;

export interface Transform {
  /** Centre, as a fraction of the canvas measured from its middle. */
  x: number; y: number;
  /** 1 = fitted inside the canvas for media, natural size for text and stickers. */
  scale: number;
  /** Degrees, clockwise. */
  rot: number;
  opacity: number;
  flipX?: boolean; flipY?: boolean;
}
export const TF0: Transform = { x: 0, y: 0, scale: 1, rot: 0, opacity: 1 };

export type Blend =
  | 'normal' | 'multiply' | 'screen' | 'overlay' | 'softlight' | 'hardlight' | 'dodge' | 'burn' | 'darken' | 'lighten'
  | 'difference' | 'exclusion' | 'add' | 'subtract' | 'linearburn' | 'hue' | 'saturation' | 'color' | 'luminosity';

export interface Mask {
  type: 'line' | 'band' | 'circle' | 'rect' | 'heart' | 'star' | 'diamond';
  x: number; y: number; w: number; h: number; rot: number; feather: number; round: number; invert: boolean;
}

export interface Chroma { color: string; sim: number; smooth: number; spill: number }

export type RGB = [number, number, number];
export type HslBand = 'red' | 'orange' | 'yellow' | 'green' | 'aqua' | 'blue' | 'purple' | 'magenta';
export type CurvePts = [number, number][];

/** Colour correction. Sliders run -100..100 (or 0..100) with 0 meaning untouched. */
export interface Adjust {
  exp?: number; bri?: number; con?: number; sat?: number; vib?: number; temp?: number; tint?: number; hue?: number;
  hi?: number; sh?: number; wh?: number; bl?: number; fade?: number;
  sharp?: number; clar?: number; dehaze?: number; vig?: number; grain?: number; glow?: number;
  hsl?: Partial<Record<HslBand, [h: number, s: number, l: number]>>;
  curves?: { m?: CurvePts; r?: CurvePts; g?: CurvePts; b?: CurvePts };
  /** Colour wheels: x/y colour push -1..1 and a luminance offset -1..1. */
  wheels?: Partial<Record<'lift' | 'gamma' | 'gain', [x: number, y: number, l: number]>>;
}

export interface FilterRef { id: string; amt: number }
export interface LutRef { asset: Id; amt: number }
export interface FxRef { id: string; amt: number; speed: number; a?: number; b?: number; color?: string }
export interface AnimRef { id: string; dur: number }
export interface TransRef { id: string; dur: number }

export interface ColorProps { adj?: Adjust; filter?: FilterRef; lut?: LutRef }

export interface SoundProps {
  vol: number; muted?: boolean; fadeIn?: number; fadeOut?: number;
  /** Voice changer preset. */
  voice?: string;
  /** Noise reduction, 0..100. */
  denoise?: number;
  /** Lower this track while someone speaks in the main video. */
  duck?: boolean;
}

export interface Crop { x: number; y: number; w: number; h: number; turn: 0 | 1 | 2 | 3 }

/** Border around a picture. Sizes are percent of the canvas's short side; `foot` is extra room below, as on an instant photo. */
export interface Edge { c: string; w: number; foot?: number; shadow?: number }

export interface Item { id: Id; start: number; dur: number; lane: number }

export interface MediaItem extends Item, ColorProps, SoundProps {
  kind: 'media';
  asset: Id;
  /** Trim point in the source, seconds. */
  in: number;
  speed: number;
  /** Speed ramp: [position in the source 0..1, speed]. Replaces `speed` when present. */
  curve?: [number, number][];
  keepPitch: boolean;
  tf: Transform; kf?: Keyframes;
  fit: 'fit' | 'fill';
  crop?: Crop; mask?: Mask; chroma?: Chroma; blend?: Blend;
  /** A window of fixed shape, in fractions of the canvas. Whatever is put in fills it, so collages keep their shape. */
  frame?: [w: number, h: number];
  edge?: Edge;
  fx?: FxRef[];
  anim?: { in?: AnimRef; out?: AnimRef; loop?: AnimRef };
  cutout?: { on: boolean; feather: number; outline?: string; width?: number };
  /** Transition into the next clip. Main track only. */
  trans?: TransRef;
  /** Set on template placeholders until the person puts their own clip in. */
  slot?: number;
}

export type Paint = { t: 'solid'; c: string } | { t: 'grad'; c: string[]; a: number };
export interface TextStyle {
  font: string; weight: number; italic?: boolean;
  /** Letter size in percent of the canvas's short side. */
  size: number;
  fill: Paint;
  strokes?: { c: string; w: number }[];
  shadow?: { c: string; x: number; y: number; blur: number };
  glow?: { c: string; size: number };
  extrude?: { c: string; depth: number; a: number };
  bg?: { c: string; a: number; r: number; px: number; py: number; shape: 'box' | 'line' | 'skew' | 'ticket' | 'brush' | 'under' | 'speech'; border?: string };
  spacing: number; line: number; align: 'l' | 'c' | 'r';
  hollow?: boolean; upper?: boolean; under?: boolean;
  /** Longest line as a fraction of the canvas width. */
  width: number;
  /** Room for this many lines at full size. Longer words are drawn smaller instead of growing out of their place, as in templates. */
  fit?: number;
  /** Arc, -100..100. */
  curve?: number;
}

export interface TextItem extends Item {
  kind: 'text';
  text: string;
  style: TextStyle;
  tf: Transform; kf?: Keyframes; blend?: Blend;
  anim?: { in?: AnimRef; out?: AnimRef; loop?: AnimRef };
  /** Word-by-word highlight for lyrics. */
  karaoke?: { c: string; mode: 'color' | 'box' | 'pop' | 'fill' };
  /** Belongs to the caption track, so style changes can apply to all captions. */
  cap?: boolean;
}

export interface StickerItem extends Item {
  kind: 'sticker';
  sticker: string;
  /** Emoji or label text for stickers that take one. */
  text?: string;
  color?: string;
  tf: Transform; kf?: Keyframes; blend?: Blend;
  anim?: { in?: AnimRef; out?: AnimRef; loop?: AnimRef };
}

export interface FxItem extends Item { kind: 'fx'; fx: FxRef; all?: boolean }
export interface AdjustItem extends Item, ColorProps { kind: 'adjust'; all?: boolean }
export type LayerItem = MediaItem | TextItem | StickerItem | FxItem | AdjustItem;

export interface AudioItem extends Item, SoundProps {
  kind: 'audio';
  asset: Id;
  in: number; speed: number; keepPitch: boolean;
  name: string;
  /** Beat markers in source seconds. */
  beats?: number[];
}

export type AnyItem = LayerItem | AudioItem;

export type Background =
  | { t: 'color'; c: string }
  | { t: 'grad'; c: string[]; a: number }
  | { t: 'blur'; /** 0..1 */ amt: number }
  | { t: 'pattern'; id: string; c: string[] }
  | { t: 'image'; asset: Id };

export interface Project {
  v: 1;
  id: Id; name: string; created: number; updated: number;
  w: number; h: number; fps: number;
  bg: Background;
  main: MediaItem[];
  layers: LayerItem[];
  audio: AudioItem[];
  /** Keep text, overlays and sounds attached to the clip they start on. */
  link: boolean;
  cover?: { t: number };
  template?: string;
}

/* ------------------------------------------------------------------ helpers */

let seq = 0;
export const uid = (p = 'i'): Id => p + Date.now().toString(36) + (seq++).toString(36) + Math.random().toString(36).slice(2, 6);
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const MIN_DUR = 0.1;

export function ease(e: Ease | undefined, t: number): number {
  switch (e) {
    case 'in': return t * t * t;
    case 'out': return 1 - (1 - t) ** 3;
    case 'inout': return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
    case 'backOut': return 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2;
    case 'elasticOut': return t <= 0 ? 0 : t >= 1 ? 1 : 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
    case 'bounceOut': {
      const n = 7.5625, d = 2.75;
      if (t < 1 / d) return n * t * t;
      if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
      if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
      return n * (t -= 2.625 / d) * t + 0.984375;
    }
    case 'hold': return t >= 1 ? 1 : 0;
    default: return t;
  }
}

/** Value of a keyframed property at `t` seconds into the item. */
export function kfValue(ks: Keyframe[] | undefined, t: number, fallback: number): number {
  if (!ks?.length) return fallback;
  if (t <= ks[0].t) return ks[0].v;
  for (let i = 1; i < ks.length; i++) {
    if (t <= ks[i].t) {
      const a = ks[i - 1], b = ks[i];
      return lerp(a.v, b.v, ease(a.e ?? 'inout', (t - a.t) / Math.max(1e-6, b.t - a.t)));
    }
  }
  return ks[ks.length - 1].v;
}

export function tfAt(item: { tf: Transform; kf?: Keyframes }, t: number): Transform {
  const { tf, kf } = item;
  if (!kf) return tf;
  return {
    ...tf,
    x: kfValue(kf.x, t, tf.x), y: kfValue(kf.y, t, tf.y), scale: kfValue(kf.scale, t, tf.scale),
    rot: kfValue(kf.rot, t, tf.rot), opacity: kfValue(kf.opacity, t, tf.opacity),
  };
}

/** Shortened when the neighbouring clips are too short for the transition that was asked for. */
export const transDur = (a: MediaItem, b: MediaItem | undefined): number =>
  a.trans && b ? clamp(a.trans.dur, 0, Math.min(a.dur, b.dur) * 0.5) : 0;

/** Main-track clips sit end to end; a transition overlaps its two clips. Rewrites `start` in place. */
export function layoutMain(p: Project): void {
  let t = 0;
  p.main.forEach((c, i) => {
    c.start = t;
    c.lane = 0;
    t += c.dur - transDur(c, p.main[i + 1]);
  });
}

export const mainEnd = (p: Project): number => {
  const l = p.main[p.main.length - 1];
  return l ? l.start + l.dur : 0;
};

/** Length of the finished video. Layers can outlast the main track; music alone never extends it. */
export function duration(p: Project): number {
  let end = mainEnd(p);
  for (const l of p.layers) if (l.kind === 'media' || l.kind === 'text' || l.kind === 'sticker') end = Math.max(end, l.start + l.dur);
  if (!end) for (const a of p.audio) end = Math.max(end, a.start + a.dur);
  return end;
}

export const covers = (i: Item, t: number): boolean => t >= i.start - 1e-6 && t < i.start + i.dur - 1e-6;

/* ------------------------------------------------------------------ speed */

const CURVE_N = 240;
const curveCache = new WeakMap<[number, number][], { out: Float64Array; mean: number }>();

function speedAt(pts: [number, number][], x: number): number {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    if (x <= pts[i][0]) {
      const [x0, v0] = pts[i - 1], [x1, v1] = pts[i];
      // straight lines in log speed: cutting a ramp anywhere leaves both halves exactly as they were
      return Math.exp(lerp(Math.log(v0), Math.log(v1), (x - x0) / Math.max(1e-6, x1 - x0)));
    }
  }
  return pts[pts.length - 1][1];
}

/** For a ramp: table of output position at each source position, and the mean speed. */
function curveTable(pts: [number, number][]) {
  let c = curveCache.get(pts);
  if (!c) {
    const out = new Float64Array(CURVE_N + 1);
    for (let i = 1; i <= CURVE_N; i++) out[i] = out[i - 1] + 1 / (CURVE_N * Math.max(0.05, speedAt(pts, (i - 0.5) / CURVE_N)));
    c = { out, mean: 1 / out[CURVE_N] };
    curveCache.set(pts, c);
  }
  return c;
}

type Timed = { in: number; dur: number; speed: number; curve?: [number, number][] };
/** Average playback speed. */
export const meanSpeed = (c: Timed): number => (c.curve?.length ? curveTable(c.curve).mean : c.speed);
/** Seconds of source used by the clip. */
export const srcSpan = (c: Timed): number => c.dur * meanSpeed(c);

/** Source time shown `t` seconds into the clip. */
export function srcTime(c: Timed, t: number): number {
  t = clamp(t, 0, c.dur);
  if (!c.curve?.length) return c.in + t * c.speed;
  const { out, mean } = curveTable(c.curve);
  const span = c.dur * mean;
  const target = t / span; // both in units of "source length at speed 1"
  let lo = 0, hi = CURVE_N;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (out[m] <= target) lo = m; else hi = m;
  }
  const u = (target - out[lo]) / Math.max(1e-9, out[hi] - out[lo]);
  return c.in + ((lo + clamp(u, 0, 1)) / CURVE_N) * span;
}

/** Momentary speed `t` seconds into the clip. */
export function speedNow(c: Timed, t: number): number {
  if (!c.curve?.length) return c.speed;
  return speedAt(c.curve, clamp((srcTime(c, t) - c.in) / Math.max(1e-6, srcSpan(c)), 0, 1));
}

/* ------------------------------------------------------------------ factories */

export const RATIOS: { id: string; w: number; h: number; hint: string }[] = [
  { id: '9:16', w: 1080, h: 1920, hint: 'Reels, Shorts, Status' },
  { id: '16:9', w: 1920, h: 1080, hint: 'YouTube' },
  { id: '1:1', w: 1080, h: 1080, hint: 'Square post' },
  { id: '4:5', w: 1080, h: 1350, hint: 'Feed post' },
  { id: '3:4', w: 1080, h: 1440, hint: 'Portrait' },
  { id: '4:3', w: 1440, h: 1080, hint: 'Classic TV' },
  { id: '2.35:1', w: 1920, h: 816, hint: 'Cinema' },
  { id: '2:1', w: 1920, h: 960, hint: 'Wide' },
];

export const ratioOf = (p: { w: number; h: number }): string =>
  RATIOS.find((r) => Math.abs(r.w / r.h - p.w / p.h) < 0.01)?.id ?? `${p.w}:${p.h}`;

export function newProject(over: Partial<Project> = {}): Project {
  const now = Date.now();
  return {
    v: 1, id: uid('p'), name: '', created: now, updated: now, w: 1080, h: 1920, fps: 30,
    bg: { t: 'color', c: '#000000' }, main: [], layers: [], audio: [], link: true, ...over,
  };
}

export const newMedia = (asset: Id, dur: number, over: Partial<MediaItem> = {}): MediaItem => ({
  kind: 'media', id: uid('m'), asset, start: 0, dur, lane: 0, in: 0, speed: 1, keepPitch: true, vol: 1, fit: 'fit', tf: { ...TF0 }, ...over,
});

export const TEXT0: TextStyle = {
  font: 'manjari', weight: 700, size: 9, fill: { t: 'solid', c: '#ffffff' }, spacing: 0, line: 1.25, align: 'c', width: 0.86,
  shadow: { c: '#000000a0', x: 0, y: 0.04, blur: 0.12 },
};
export const newText = (text: string, start: number, dur: number, over: Partial<TextItem> = {}): TextItem => ({
  kind: 'text', id: uid('t'), text, start, dur, lane: 0, style: structuredClone(TEXT0), tf: { ...TF0 }, ...over,
});
export const newSticker = (sticker: string, start: number, dur: number, over: Partial<StickerItem> = {}): StickerItem => ({
  kind: 'sticker', id: uid('s'), sticker, start, dur, lane: 0, tf: { ...TF0 }, ...over,
});
export const newFx = (id: string, start: number, dur: number, over: Partial<FxItem> = {}): FxItem => ({
  kind: 'fx', id: uid('f'), fx: { id, amt: 1, speed: 1 }, start, dur, lane: 0, ...over,
});
export const newAdjust = (start: number, dur: number, over: Partial<AdjustItem> = {}): AdjustItem => ({
  kind: 'adjust', id: uid('a'), start, dur, lane: 0, ...over,
});
export const newAudio = (asset: Id, name: string, start: number, dur: number, over: Partial<AudioItem> = {}): AudioItem => ({
  kind: 'audio', id: uid('u'), asset, name, start, dur, lane: 0, in: 0, speed: 1, keepPitch: true, vol: 1, ...over,
});

/** Puts an item on the first lane where it does not overlap others of its group. */
export function freeLane(items: Item[], start: number, dur: number, ignore?: Id): number {
  for (let lane = 0; ; lane++)
    if (!items.some((i) => i.id !== ignore && i.lane === lane && i.start < start + dur - 1e-3 && i.start + i.dur > start + 1e-3)) return lane;
}
