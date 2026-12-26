/** The project document: everything the editor saves, and the pure functions that read it. */

export type Id = string;

export type NamedEase = 'linear' | 'in' | 'out' | 'inout' | 'backOut' | 'elasticOut' | 'bounceOut' | 'hold';
/** A named curve, or one drawn by hand: its two handles, as in CSS. */
export type Ease = NamedEase | readonly [x1: number, y1: number, x2: number, y2: number];

export interface Keyframe { t: number; v: number; e?: Ease }
/** Placement, volume, strength of the look, and the mask's place, size, turn and softness. */
export type KfProp = 'x' | 'y' | 'scale' | 'rot' | 'opacity' | 'vol' | 'str' | 'mx' | 'my' | 'mw' | 'mh' | 'mr' | 'mf';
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

/** One stroke of the finger: points as x, y, x, y, … */
export interface Stroke {
  p: number[]; w: number;
  /** Rubs out what is under it. */
  rub?: boolean;
  c?: string; c2?: string;
  pen?: string;
}

export interface Mask {
  type: 'line' | 'band' | 'circle' | 'rect' | 'heart' | 'star' | 'diamond' | 'shape' | 'pen' | 'text' | 'brush';
  x: number; y: number; w: number; h: number; rot: number; feather: number; round: number; invert: boolean;
  /** Which outline, for 'shape'. */
  id?: string;
  text?: string; font?: string; weight?: number;
  /** Corners of a drawn outline inside the mask's box, -0.5..0.5. A 1 makes the line bend smoothly through the point. */
  pts?: [x: number, y: number, smooth: 0 | 1][];
  /** Painted by hand, in fractions of the picture from its middle; widths in fractions of its height. */
  strokes?: Stroke[];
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
  /** Picture noise reduction, 0..100. */
  nr?: number;
  hsl?: Partial<Record<HslBand, [h: number, s: number, l: number]>>;
  curves?: { m?: CurvePts; r?: CurvePts; g?: CurvePts; b?: CurvePts };
  /** Colour wheels: x/y colour push -1..1 and a luminance offset -1..1. */
  wheels?: Partial<Record<'lift' | 'gamma' | 'gain', [x: number, y: number, l: number]>>;
}

export interface FilterRef { id: string; amt: number }
export interface LutRef { asset: Id; amt: number }
export interface FxRef { id: string; amt: number; speed: number; a?: number; b?: number; color?: string }
export interface AnimRef { id: string; dur: number }
export interface TransRef { id: string; dur: number; /** How the transition somebody made looks. Only when `id` is 'own'. */ own?: OwnTrans }
/** A transition somebody made. 0..1 where nothing else is said. */
export interface OwnTrans {
  /** How the new picture takes the place of the old one. */
  how: 'fade' | 'line' | 'circle' | 'diamond' | 'star' | 'heart' | 'clock' | 'blinds' | 'blocks' | 'cloud';
  /** Where things travel to, in degrees: 0 is to the right, 90 down. */
  dir: number;
  move: number;
  /** -1..1, more than 0 goes into the picture. */
  zoom: number;
  /** Degrees. */
  turn: number;
  blur: number; soft: number;
  flash: number; color: string;
  shake: number; split: number;
  e: Ease;
}

export interface ColorProps { adj?: Adjust; filter?: FilterRef; lut?: LutRef }

export interface SoundProps {
  vol: number; muted?: boolean; fadeIn?: number; fadeOut?: number;
  /** Voice changer preset. */
  voice?: string;
  /** Noise reduction, 0..100. */
  denoise?: number;
  /** What it keeps: a voice and nothing else. Without this it only turns down what sounds all the time. */
  clean?: 'voice';
  /** Lower this track while someone speaks in the main video. */
  duck?: boolean;
  /** Semitones up or down, without changing the speed. */
  pitch?: number;
  /** Equaliser: decibels for 60 Hz, 230 Hz, 910 Hz, 3.6 kHz and 12 kHz. */
  eq?: number[];
  /** Brings quiet and loud recordings to the same loudness. */
  even?: boolean;
}

export interface Crop {
  x: number; y: number; w: number; h: number; turn: 0 | 1 | 2 | 3;
  /** Straightening, in degrees. The picture grows just enough to leave no empty corners. */
  tilt?: number;
  /** Perspective from side to side and from top to bottom, -100..100. */
  kx?: number; ky?: number;
}

/** Border around a picture. Sizes are percent of the canvas's short side; `foot` is extra room below, as on an instant photo. */
export interface Edge { c: string; w: number; foot?: number; shadow?: number }

export interface Item {
  id: Id; start: number; dur: number; lane: number;
  /** Items with the same group are selected and moved together. */
  group?: Id;
  /** Hidden and silent, but kept on the timeline. */
  off?: boolean;
  /** Safe from accidental changes. */
  lock?: boolean;
  /** Part of this ready-made title. */
  title?: string;
}

/** What is cut out of its background. The masks themselves are worked out on the phone and kept beside the file (engine/cut). */
export interface Cut {
  what: 'auto' | 'people' | 'thing' | 'tap';
  /** Finer edges in videos, for more time. */
  fine?: boolean;
  /** Points on what is wanted: shares of the upright picture, and the time in the file. */
  at?: [x: number, y: number, t: number][];
  /** Edge further out or in, -100..100, and how soft it is, 0..100. */
  grow?: number; soft?: number;
  /** Leaves the background and takes the thing out. */
  invert?: boolean;
  /** Painted by hand, in shares of the upright picture. `w` is a share of its longer side. */
  brush?: CutStroke[];
  /** What becomes of the rest, and how strongly, 0..1. Without it, one sees through. */
  back?: { how: 'blur' | 'grey' | 'dark' | 'color'; amt: number; c?: string };
}
export interface CutStroke { add?: boolean; w: number; p: number[] }
/** The same way of cutting out for another file. What was tapped on and painted belongs to one picture only. */
export const cutAnew = (c: Cut | undefined): Cut | undefined => c && { ...c, what: c.what === 'tap' ? 'auto' : c.what, at: undefined, brush: undefined };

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
  /** Cut out of its background. */
  cut?: Cut;
  /** A window of fixed shape, in fractions of the canvas. Whatever is put in fills it, so collages keep their shape. */
  frame?: [w: number, h: number];
  /** Which part of the picture shows in its window: how far off the middle (-1..1, as far as it goes) and how much closer. */
  pan?: { x: number; y: number; z: number };
  /** Place in the collage. */
  cell?: number;
  edge?: Edge;
  fx?: FxRef[];
  anim?: { in?: AnimRef; out?: AnimRef; loop?: AnimRef };
  /** Strength of filter, colour and effects together, 0..1. Can have keyframes. */
  str?: number;
  /** Stabiliser: how strongly the shake is taken out. */
  steady?: 1 | 2 | 3;
  /** Evens out flickering light. */
  flicker?: boolean;
  /** Blur along the way when the clip moves, 0..100. */
  mblur?: number;
  /** Fades between frames in slow motion instead of repeating them. */
  smooth?: boolean;
  /** Background behind this clip only. */
  bg?: Background;
  /** The timeline inside a combined clip. Its `asset` is `comp:…`. */
  sub?: Project;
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
  /** Letters stand one below the other. */
  vert?: boolean;
  /** Which way the lines run, where that is not left to the words themselves. */
  dir?: 'ltr' | 'rtl';
  /** The block always takes up its whole width, so lines on the left keep their edge whatever is typed. */
  wide?: boolean;
}

/** Words that look different from the rest, counted through the whole text: from `a` up to, not including, `b`. */
export interface Mark { a: number; b: number; c?: string; /** Coloured ground behind them. */ bg?: string; /** Size against the rest. */ k?: number; font?: string; weight?: number }

export interface TextItem extends Item {
  kind: 'text';
  text: string;
  style: TextStyle;
  marks?: Mark[];
  tf: Transform; kf?: Keyframes; blend?: Blend;
  anim?: { in?: AnimRef; out?: AnimRef; loop?: AnimRef };
  /** Word-by-word highlight for lyrics. */
  karaoke?: { c: string; mode: 'color' | 'box' | 'pop' | 'fill' };
  /** Belongs to the caption track, so style changes can apply to all captions. `has`: those that were joined to this one and are wholly in it. */
  cap?: boolean; has?: Id[];
}

/** A drawing: its size in percent of the canvas's short side, strokes in the same measure from the middle. */
export interface Art { w: number; h: number; strokes: Stroke[]; /** Seconds it takes to draw itself. */ write?: number }

export interface StickerItem extends Item {
  kind: 'sticker';
  sticker: string;
  art?: Art;
  /** Emoji or label text for stickers that take one. */
  text?: string;
  color?: string;
  tf: Transform; kf?: Keyframes; blend?: Blend;
  anim?: { in?: AnimRef; out?: AnimRef; loop?: AnimRef };
}

/** Effects and colour over everything below. With a mask only that part of the picture changes. */
export interface FxItem extends Item { kind: 'fx'; fx: FxRef; all?: boolean; str?: number; mask?: Mask; kf?: Keyframes }
export interface AdjustItem extends Item, ColorProps { kind: 'adjust'; all?: boolean; str?: number; mask?: Mask; kf?: Keyframes }
export type LayerItem = MediaItem | TextItem | StickerItem | FxItem | AdjustItem;

export interface AudioItem extends Item, SoundProps {
  kind: 'audio';
  asset: Id;
  in: number; speed: number; keepPitch: boolean;
  /** Speed ramp of the clip this sound was taken off, so that it stays in step with it. */
  curve?: [number, number][];
  name: string;
  kf?: Keyframes;
  /** Beat markers in source seconds. */
  beats?: number[];
  /** Sound that was split off a combined clip: what can be heard of the timeline in it. Its `asset` is `comp:…`. */
  sub?: Project;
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
  /** A moment of the video, or a picture instead of it, or `sub`: either one with things put on top. */
  cover?: { t: number; asset?: Id; sub?: Project };
  markers?: Marker[];
  template?: string;
  /** A picture instead of a video: one moment, and everything in it lasts as long as it does. */
  photo?: boolean;
  /** When it was put in the bin. */
  trash?: number;
  collage?: Collage;
  beat?: BeatPlan;
}
/** Several pictures side by side. Distances are percent of the canvas's short side. */
export interface Collage { id: string; gap: number; pad: number; round: number }
/** A video cut to music by itself, and what it was made from, so that it can be made again in another way. */
export interface BeatPlan { music: Id; pace: number; join: string; clips: Id[]; seed: number }
export interface Marker { t: number; c: string; name?: string }

/* ------------------------------------------------------------------ helpers */

let seq = 0;
export const uid = (p = 'i'): Id => p + Date.now().toString(36) + (seq++).toString(36) + Math.random().toString(36).slice(2, 6);
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const MIN_DUR = 0.1;
/** Limits of a clip's speed. Faster than QUIET it has no sound: nothing in it could be told apart. */
export const SLOWEST = 0.1, FASTEST = 100, QUIET = 16;

/** Height of a CSS-like curve at `x`. */
export function bezier([x1, y1, x2, y2]: readonly [number, number, number, number], x: number): number {
  if (x <= 0 || x >= 1) return clamp(x, 0, 1);
  const f = (a: number, b: number, t: number) => 3 * (1 - t) * (1 - t) * t * a + 3 * (1 - t) * t * t * b + t * t * t;
  let lo = 0, hi = 1, t = x;
  for (let i = 0; i < 30; i++) { const v = f(x1, x2, t); if (Math.abs(v - x) < 1e-6) break; if (v < x) lo = t; else hi = t; t = (lo + hi) / 2; }
  return f(y1, y2, t);
}

export function ease(e: Ease | undefined, t: number): number {
  if (typeof e === 'object') return bezier(e, t);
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

/** Strength of an item's look `t` seconds into it. */
export const strengthAt = (i: { str?: number; kf?: Keyframes }, t: number): number => clamp(kfValue(i.kf?.str, t, i.str ?? 1), 0, 1);

export const MASK_KEYS = { mx: 'x', my: 'y', mw: 'w', mh: 'h', mr: 'rot', mf: 'feather' } as const;
/** The mask `t` seconds into the clip. The same object when nothing about it moves. */
export function maskAt(i: { mask?: Mask; kf?: Keyframes }, t: number): Mask | undefined {
  const { mask, kf } = i;
  if (!mask || !kf) return mask;
  let m = mask;
  for (const k of Object.keys(MASK_KEYS) as (keyof typeof MASK_KEYS)[]) if (kf[k]?.length) { if (m === mask) m = { ...mask }; m[MASK_KEYS[k]] = kfValue(kf[k], t, mask[MASK_KEYS[k]]); }
  return m;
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

/** Made for reels and shorts, which lay their buttons over the picture. */
export const tall = (p: { w: number; h: number }) => p.h / p.w > 1.5;
/** Whether a sound can make the film longer: only where there are no pictures. Behind the end of any other film nobody hears it. */
export const soundsLast = (p: Project) => !p.main.length && !p.layers.some((l) => l.kind === 'media');
/** Length of the finished video. Layers can outlast the main track, music never does. Where there are only words over a song, the song does: the first line that is written must not end the film with that line. */
export function duration(p: Project): number {
  let end = mainEnd(p);
  for (const l of p.layers) if (l.kind === 'media' || l.kind === 'text' || l.kind === 'sticker') end = Math.max(end, l.start + l.dur);
  if (soundsLast(p)) for (const a of p.audio) end = Math.max(end, a.start + a.dur);
  return end;
}

export const covers = (i: Item, t: number): boolean => t >= i.start - 1e-6 && t < i.start + i.dur - 1e-6;
/** The moment whose picture is seen when the line stands at `t`: where the film is over, the last one is still there. */
export const seenAt = (p: Project, t: number): number => Math.min(t, Math.max(0, duration(p) - 0.01));

/* ------------------------------------------------------------------ combined clips */

/** Virtual file name of a combined clip. Carries what the rest of the app wants to know about a file. */
export const compId = (sub: Project, sound: boolean): Id => `comp:${duration(sub).toFixed(4)}:${sub.w}x${sub.h}:${sound ? 'a' : '-'}:${uid('n')}`;

const insides = new WeakMap<Project, Map<Id, Project>>();
/** A combined clip's own timeline. Ids start with the clip's id, so two copies of one clip never share a player or a cached picture. */
export function inner(c: MediaItem): Project {
  const sub = c.sub!;
  let m = insides.get(sub);
  if (!m) insides.set(sub, (m = new Map()));
  let q = m.get(c.id);
  if (!q) {
    const f = <T extends AnyItem>(l: T[]) => l.map((i) => ({ ...i, id: `${c.id}/${i.id}` }));
    m.set(c.id, (q = { ...sub, main: f(sub.main), layers: f(sub.layers), audio: f(sub.audio) }));
  }
  return q;
}

/** A picture on screen or about to be, inside combined clips too. */
export interface Shown {
  m: MediaItem;
  /** Seconds into it. */
  at: number;
  /** Speed of the combined clips around it. */
  k: number;
  /** Seconds until it appears; 0 when it is on screen. */
  wait: number;
}
export function shown(p: Project, t: number, lead = 0, k = 1, wait = 0, out: Shown[] = []): Shown[] {
  const see = (m: MediaItem) => {
    const at = t - m.start, gap = at < -1e-6 ? -at : 0;
    if (m.off || gap > lead || at >= m.dur - 1e-6) return;
    const from = Math.max(0, at);
    if (m.sub) { const v = speedNow(m, from); shown(inner(m), srcTime(m, from), (lead - gap) * v, k * v, wait + gap / k, out); }
    else out.push({ m, at: from, k, wait: wait + gap / k });
  };
  p.main.forEach(see);
  for (const l of p.layers) if (l.kind === 'media') see(l);
  return out;
}

/** Every item, inside combined clips too. */
export function every(p: Project, f: (i: AnyItem, p: Project) => void): void {
  for (const i of [...p.main, ...p.layers, ...p.audio] as AnyItem[]) { f(i, p); if ('sub' in i && i.sub) every(i.sub, f); }
}

/* ------------------------------------------------------------------ speed */

const CURVE_N = 240;
const curveCache = new WeakMap<[number, number][], { out: Float64Array; mean: number }>();

/** Speed of a ramp at `x`, a share of its piece of footage. Before its beginning and behind its end it runs on as fast as there. */
export function rampAt(pts: [number, number][], x: number): number {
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
    for (let i = 1; i <= CURVE_N; i++) out[i] = out[i - 1] + 1 / (CURVE_N * Math.max(0.05, rampAt(pts, (i - 0.5) / CURVE_N)));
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
  return rampAt(c.curve, clamp((srcTime(c, t) - c.in) / Math.max(1e-6, srcSpan(c)), 0, 1));
}
/** The other way round: how many seconds into the clip this moment of its source is seen. Less than 0, or more than the clip's length, for one that was cut off. */
export function timeOf(c: Timed, s: number): number {
  const from = s - c.in, span = srcSpan(c);
  if (!c.curve?.length) return from / c.speed;
  if (from <= 0) return from / rampAt(c.curve, 0);
  if (from >= span) return c.dur + (from - span) / rampAt(c.curve, 1);
  const { out } = curveTable(c.curve), x = (from / span) * CURVE_N, i = Math.min(CURVE_N - 1, Math.floor(x));
  return (out[i] + (out[i + 1] - out[i]) * (x - i)) * span;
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
  { id: '1.85:1', w: 1920, h: 1038, hint: 'Film' },
  { id: '21:9', w: 1920, h: 822, hint: 'Ultra wide' },
  { id: '9:19.5', w: 1080, h: 2340, hint: 'Whole phone' },
  { id: '2:3', w: 1080, h: 1620, hint: 'Pinterest' },
  { id: '5:4', w: 1350, h: 1080, hint: 'Photo print' },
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
/** A frame in the middle for an effect that is only wanted in one place, `k` of the short side wide. */
export const areaMask = (p: { w: number; h: number }, type: Mask['type'], k = 0.4): Mask => { const s = Math.min(p.w, p.h) * k; return { type, x: 0, y: 0, w: s / p.w, h: s / p.h, rot: 0, feather: 0, round: type === 'rect' ? 0.15 : 0, invert: false }; };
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
