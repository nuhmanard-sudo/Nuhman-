/** Draws one frame of a project. Preview, thumbnails and export all go through here, so they always agree. */
import {
  clamp, covers, maskAt, strengthAt, tfAt, transDur, TF0, srcTime,
  type AdjustItem, type Background, type Blend, type Chroma, type ColorProps, type FxItem, type FxRef, type Id, type LayerItem, type Mark, type Mask, type MediaItem,
  type Project, type StickerItem, type TextItem, type TextStyle, type Transform,
} from '../model';
import { Gl, type GlOpts, type Target, type Tex, type Uniform } from './gl';
import { BG_FS, DOWN_FS, fxSource, hdrSource, prepSource, QUAD_FS, QUAD_VS, RIM_FS, sceneSource, transSource, UP_FS } from './shaders';
import { activeAnims, mirror, pose, rankOf, rnd, staggered, type Active, type Pose, type TextAnimDef } from '../anim';
import { baking, finish, hasPointwise, hex, hexA, LUT_N, type LutData } from '../color/lut';
import { layoutText, type Layout, type Unit } from '../text/layout';
import { buildSprite, type Cell, type Sprite } from '../text/sprite';
import { beside, SMALL } from '../text/sheet';
import { flat, type Light } from '../media/hdr';
import { drawArt } from '../art';
import { fieldKey, isDrawn, maskField, usable } from './field';
import { ID, pictureMap } from './map';
import { fontVersion } from '../text/fonts';
import { slate } from '../stop';
import { clipAnimById, filterById, fxById, sceneById, stickerById, textAnimById, transById } from '@/data';
import { ownUniforms } from '@/data/transitions';

/** A picture for a media layer: pixels to upload, or a procedural scene. */
export interface FrameIn {
  key: string;
  w: number; h: number;
  src?: TexImageSource;
  /** Changes whenever the pixels change. */
  ver?: number | string;
  /** Quarter turns still to be applied, clockwise. */
  rot?: 0 | 1 | 2 | 3;
  /** Mirrored after that, as the file says. */
  mirror?: boolean;
  /** It shows light that is brighter than the screen: how its numbers come (media/hdr.ts). */
  hdr?: Light;
  /** Still pictures get mipmaps for clean downscaling. */
  still?: boolean;
  /** Share of its full size that `src` really has, when a photo was read smaller. */
  real?: number;
  scene?: { id: string; t: number; seed: number; colors?: string[] };
  /** A combined clip: its own timeline, at time `t`. */
  sub?: { p: Project; t: number };
  /** Where to look for the steady picture: shift in fractions of the picture, turn in radians, zoom. */
  stab?: [x: number, y: number, rot: number, zoom: number];
  /** Brightness correction against flicker. */
  gain?: number;
  /** What is cut out: one byte for every point of the upright picture, 255 where it stays. */
  cut?: { w: number; h: number; v: Uint8Array; ver: string };
  /** Share of the following picture, for smooth slow motion. Without `then`, this picture is the following one and the last one shown is mixed in. */
  mix?: number;
  then?: { key: string; src: TexImageSource; ver: number | string };
  /** False while the exact frame is still being decoded. */
  exact?: boolean;
}
/** `p` is the project the item belongs to, which inside a combined clip is not the one on the timeline. */
export type FrameProvider = (item: MediaItem, srcT: number, p: Project) => FrameIn | null;

export interface RenderOpts {
  hide?: ReadonlySet<Id>;
  /** Cheaper colour tables while a slider is being dragged. */
  live?: boolean;
  /** Leave the background see-through. */
  transparent?: boolean;
  /** The pictures alone, for measuring them: without ground, borders, shadows, dark corners and grain, inside combined clips too. */
  bare?: boolean;
  /** Show the picture before any colour or effects. */
  original?: boolean;
  /** Shows what is cut away from this clip, dimmed, while somebody works on it. */
  ghost?: Id;
  lut?: (asset: Id) => LutData | undefined;
  /** Draw nothing when the canvas already shows just this picture. `fresh` tells. */
  lazy?: boolean;
  /** Take more care with pictures that are made larger or much smaller. For finished films and photos. */
  fine?: boolean;
}

const BLENDS: Blend[] = ['normal', 'multiply', 'screen', 'overlay', 'softlight', 'hardlight', 'dodge', 'burn', 'darken', 'lighten', 'difference', 'exclusion', 'add', 'subtract', 'linearburn', 'hue', 'saturation', 'color', 'luminosity'];
const MASKS: Mask['type'][] = ['line', 'band', 'circle', 'rect', 'heart', 'star', 'diamond'];
export const PATTERNS = ['', '', 'dots', 'stripes', 'checks', 'grid', 'spot', 'rays', 'chevron', 'kolam', 'marble'];
const UNITS: Unit[] = ['all', 'line', 'word', 'char'];
const RAD = Math.PI / 180;
const FULL = [0, 0, 1, 1] as const;
const NONE = [0, 0, 0, 0];

const ids = new WeakMap<object, number>();
let nextId = 1;
const oid = (o: object | undefined): number => { if (!o) return 0; let i = ids.get(o); if (!i) ids.set(o, (i = nextId++)); return i; };

/** Size of a media layer on a W x H canvas at scale 1. */
export function mediaBox(item: MediaItem, sw: number, sh: number, W: number, H: number): { w: number; h: number; cw: number; ch: number } {
  const c = item.crop, f = item.frame;
  let cw = sw * (c?.w ?? 1), ch = sh * (c?.h ?? 1);
  if (c && c.turn % 2) [cw, ch] = [ch, cw];
  if (f) { const w = f[0] * W, h = f[1] * H, k = Math.max(w / cw, h / ch) * (item.pan?.z ?? 1); return { w, h, cw: w / k, ch: h / k }; }
  const k = (item.fit === 'fill' ? Math.max : Math.min)(W / cw, H / ch);
  return { w: cw * k, h: ch * k, cw, ch };
}

/** What shows of the upright picture, `sw` x `sh` points large: its crop, and in the window of a collage as much as its shape can show. */
export function shownPart(c: MediaItem, sw: number, sh: number, box: { cw: number; ch: number }): { x: number; y: number; w: number; h: number } {
  let { x, y, w, h } = c.crop ?? { x: 0, y: 0, w: 1, h: 1 };
  if (c.frame) {
    const side = (c.crop?.turn ?? 0) % 2 === 1, a = (side ? box.ch : box.cw) / (sw * w), b = (side ? box.cw : box.ch) / (sh * h);
    const [ox, oy] = turnBack(c.pan?.x ?? 0, c.pan?.y ?? 0, c.crop?.turn ?? 0);
    x += (w * (1 - a) * (1 + ox)) / 2; y += (h * (1 - b) * (1 + oy)) / 2; w *= a; h *= b;
  }
  return { x, y, w, h };
}

/**
 * How a colour is taken out: similarity, smoothness, spill, and how much brightness counts. A green cloth is told from the rest by its tint alone, whatever light falls on it.
 * White, black and grey have none: with them only brightness tells hair and skin from the ground, and they leave no tint on what stays.
 */
export function keyOf(k: Chroma): [sim: number, smooth: number, spill: number, grey: number] {
  const [r, g, b] = hex(k.color), tint = Math.hypot(0.5 * b - 0.1687 * r - 0.3313 * g, 0.5 * r - 0.4187 * g - 0.0813 * b), x = clamp((tint - 0.03) / 0.06, 0, 1), grey = 1 - x * x * (3 - 2 * x);
  return [k.sim * 0.45, k.smooth * 0.35, k.spill * (1 - grey), grey];
}

const blurry = (o: Pose) => o.blur > 0.001 || Math.abs(o.mx) > 0.001 || Math.abs(o.my) > 0.001 || Math.abs(o.zoom) > 0.001;

/** A direction in the picture as shown, in terms of the file before it was turned. */
const turnBack = (x: number, y: number, turn: number): [number, number] => (turn === 1 ? [y, -x] : turn === 2 ? [-x, -y] : turn === 3 ? [-y, x] : [x, y]);

/** Room a border adds around a layer, in canvas pixels. */
export function edgeRoom(item: MediaItem, W: number, H: number): { b: number; foot: number } {
  const u = Math.min(W, H) / 100;
  return { b: (item.edge?.w ?? 0) * u, foot: (item.edge?.foot ?? 0) * u };
}

/** A clip's picture at its place in the pipeline. Most are only made once it is known where they go, so they can be drawn right there. */
interface Layer { w: number; h: number; pic: Target | null; make: { tex: WebGLTexture; w: number; h: number; c: ColorProps; extra: Record<string, Uniform>; str: number; big: boolean }; from: Target | null; behind?: Target | null }
type Box = { cx: number; cy: number; w: number; h: number };

export class Compositor {
  readonly g: Gl;
  W = 1; H = 1;
  /** False when the last `render` found its picture on the canvas already. */
  fresh = true;
  private texs = new Map<string, Tex>();
  private luts = new Map<string, { tex: WebGLTexture; used: number }>();
  /** Colour tables for later that are worked on bit by bit. */
  private baking = new Map<string, { job: Generator<void, Uint16Array, void>; n: number }>();
  private sprites = new Map<string, { s: Sprite; used: number }>();
  private layouts = new Map<string, Layout>();
  /** Where stickers are drawn: the large ones, and the small ones as `easel` has them. */
  private stick = [false, true].map((small) => slate({ willReadFrequently: small && !beside() }));
  private white: Target | null = null;
  private p!: Project;
  private frames!: FrameProvider;
  private o: RenderOpts = {};
  private ok = true;
  private t = 0;

  constructor(readonly canvas: HTMLCanvasElement | OffscreenCanvas, opts?: GlOpts) {
    this.g = new Gl(canvas, opts);
    this.g.onRestore = () => { this.texs.clear(); this.luts.clear(); this.baking.clear(); this.sprites.clear(); this.white = null; };
  }

  /** `turned`: the canvas gets every picture lying on its side, a quarter turn against the clock, for an encoder that takes it only so. The size is the picture's own all the same. */
  resize(w: number, h: number, turned = false) {
    w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h));
    const [cw, ch] = turned ? [h, w] : [w, h];
    if (this.canvas.width !== cw || this.canvas.height !== ch || this.g.turned !== turned) { this.canvas.width = cw; this.canvas.height = ch; this.g.turned = turned; this.g.forget(); }
    this.W = w; this.H = h;
  }
  /** For pictures that do not go on the canvas yet, which would be emptied by another size. */
  size(w: number, h: number) { this.W = Math.max(2, Math.round(w)); this.H = Math.max(2, Math.round(h)); }

  /** Returns false when some picture was not ready, so the caller knows to draw again. */
  render(p: Project, t: number, frames: FrameProvider, o: RenderOpts = {}): boolean {
    const pic = this.compose(p, t, frames, o);
    if (!pic) return false;
    this.fresh = this.g.show(pic, o.lazy);
    this.g.release(pic);
    this.sweep();
    return this.ok;
  }

  /** Has a picture drawn off screen. `put` shows it later, when the graphics chip is done and nothing has to wait for it. `ok` as with `render`. */
  start(p: Project, t: number, frames: FrameProvider, o: RenderOpts = {}): { pic: Target; ok: boolean } | null {
    const pic = this.compose(p, t, frames, o);
    if (!pic) return null;
    this.g.run();
    this.sweep();
    return { pic, ok: this.ok };
  }
  put(pic: Target) { this.resize(pic.w, pic.h); this.g.show(pic); this.g.release(pic); }

  /** Goes through a picture that comes later without drawing it, so that its shaders, words, photos and colour tables are there in time. False when something is still loading. */
  rehearse(p: Project, t: number, frames: FrameProvider, o: RenderOpts = {}): boolean {
    this.g.dry = true;
    try { return !!this.compose(p, t, frames, o) && this.ok; } catch { return true; /* comes up again when it is drawn */ } finally { this.g.dry = false; }
  }

  /** The names of what `rehearse` left to be done. */
  left(): string[] { return [...this.baking.keys(), ...this.g.left()]; }

  /** Spends a few milliseconds on what `rehearse` left to be done. False when there was nothing. */
  work(ms = 3): boolean {
    const end = performance.now() + ms;
    for (const [key, { job, n }] of this.baking) {
      for (;;) {
        const r = job.next();
        if (r.done) { this.baking.delete(key); if (!this.luts.has(key)) this.luts.set(key, { tex: this.g.lut3d(undefined, n, r.value), used: this.g.frame }); return true; }
        if (performance.now() > end) return true;
      }
    }
    return this.g.finish();
  }

  /** Same picture, kept off screen. The caller releases it. */
  compose(p: Project, t: number, frames: FrameProvider, o: RenderOpts = {}): Target | null {
    if (this.g.gone) return null;
    this.g.begin();
    this.p = p; this.t = t; this.frames = frames; this.o = o; this.ok = true;
    return this.stack(p, t);
  }

  /** A combined clip, drawn like a project of its own. Without main clips it is see-through, unless it is a collage. */
  private nested(p: Project, t: number, w: number, h: number): Target {
    const { p: p0, t: t0, W, H, o } = this;
    this.p = p; this.t = t; this.W = Math.max(2, Math.round(w)); this.H = Math.max(2, Math.round(h)); this.o = { ...o, transparent: !p.main.length && !p.collage };
    try { return this.stack(p, t); } finally { this.p = p0; this.t = t0; this.W = W; this.H = H; this.o = o; }
  }

  private stack(p: Project, t: number): Target {
    const { o } = this;
    const i = p.main.findIndex((c) => covers(c, t));
    const a = p.main[i], b = a && p.main[i + 1];
    let pic = this.clipPicture(a, t);
    if (a && b && covers(b, t)) {
      const d = transDur(a, b);
      const def = transById(a.trans!.id);
      const to = this.clipPicture(b, t);
      if (d > 0 && def) {
        const next = this.g.target(this.W, this.H), at = clamp((t - b.start) / d, 0, 1), own = a.trans!.own;
        this.g.draw(this.g.program('t:' + def.id, () => transSource(def.glsl)), next, {
          uFrom: pic.tex, uTo: to.tex, uRes: [this.W, this.H], uProg: at, uRatio: this.W / this.H,
          uA: def.a ?? 0, uColor: hex(own?.color ?? def.color ?? '#ffffff'), ...(own && ownUniforms(own, at)),
        });
        this.g.release(pic, to);
        pic = next;
      } else { this.g.release(pic); pic = to; }
    }

    const live = p.layers.filter((l) => !l.off && covers(l, t) && !o.hide?.has(l.id));
    const by = (f: (l: LayerItem) => boolean) => live.filter(f).sort((x, y) => x.lane - y.lane);
    const screen = (l: LayerItem): l is FxItem | AdjustItem => l.kind === 'fx' || l.kind === 'adjust';
    for (const l of by((x) => screen(x) && !x.all)) pic = this.screenLayer(pic, l as FxItem | AdjustItem);
    for (const l of by((x) => x.kind === 'media')) this.mediaLayer(pic, l as MediaItem);
    for (const l of by((x) => x.kind === 'text' || x.kind === 'sticker')) if (l.kind === 'text') this.textLayer(pic, l); else this.stickerLayer(pic, l as StickerItem);
    for (const l of by((x) => screen(x) && !!x.all)) pic = this.screenLayer(pic, l as FxItem | AdjustItem);
    return pic;
  }

  /* ---------------------------------------------------------------- main track */

  private clipPicture(c: MediaItem | undefined, t: number): Target {
    const { g, W, H } = this;
    const out = g.target(W, H);
    const layer = c && !c.off && !this.o.hide?.has(c.id) ? this.prep(c, t) : null;
    this.background(out, c?.bg ?? this.p.bg, layer);
    if (c && layer) { this.place(out, layer, c, t); this.done(layer); }
    return out;
  }

  private background(to: Target, bg: Background, clip: Layer | null) {
    const { g, W, H } = this;
    if (this.o.transparent || this.o.bare) return g.clear(to);
    if (bg.t === 'blur' && clip) {
      const small = g.target(W / 4, H / 4);
      const k = Math.max(W / clip.w, H / clip.h) * 1.08;
      g.clear(small, [0, 0, 0, 1]);
      const m = clip.make, box = { cx: small.w / 2, cy: small.h / 2, w: (clip.w * k) / 4, h: (clip.h * k) / 4 }, size = { W: small.w, H: small.h };
      if (m.extra.uCut) { // the hole that is left where something was cut out is filled from around it, wider and wider
        const rest = this.grade(m.tex, box.w, box.h, m.c, { ...m.extra, uCutK: [...(m.extra.uCutK as number[]).slice(0, 3), 6] }, m.str);
        for (const r of [0.5, 0.2, 0.05]) { const b = this.blur(rest.tex, rest.w, rest.h, r * rest.h); this.quad(small, b.tex, box, null, size); g.release(b); }
        g.release(rest);
      } else this.quad(small, this.picture(clip).tex, box, null, size);
      const soft = this.blur(small.tex, small.w, small.h, Math.max(2, bg.amt * small.h * 0.09));
      g.clear(to, [0, 0, 0, 1]);
      this.quad(to, soft.tex, { cx: W / 2, cy: H / 2, w: W, h: H }, null, { tint: [0, 0, 0, 0.18] });
      g.release(small, soft);
      return;
    }
    if (bg.t === 'image') {
      const f = this.frames({ kind: 'media', id: 'bg', asset: bg.asset, start: 0, dur: 1e9, lane: 0, in: 0, speed: 1, keepPitch: true, vol: 0, fit: 'fill', tf: TF0 }, 0, this.p);
      const tex = f && this.texture(f);
      g.clear(to, [0, 0, 0, 1]);
      if (f && tex) { const k = Math.max(W / f.w, H / f.h); this.quad(to, tex, { cx: W / 2, cy: H / 2, w: f.w * k, h: f.h * k }, null); }
      return;
    }
    const cs = bg.t === 'color' ? [bg.c] : bg.t === 'grad' || bg.t === 'pattern' ? bg.c : ['#000000'];
    const kind = bg.t === 'grad' ? 1 : bg.t === 'pattern' ? Math.max(0, PATTERNS.indexOf(bg.id)) : 0;
    if (!kind) return g.clear(to, [...hex(cs[0]), 1]);
    g.draw(g.program('bg', () => BG_FS), to, {
      uC0: hexA(cs[0]), uC1: hexA(cs[1] ?? cs[0]), uC2: hexA(cs[2] ?? cs[cs.length - 1]), uKind: kind, uN: cs.length,
      uAngle: (bg.t === 'grad' ? bg.a : 0) * RAD, uRes: [W, H],
    });
  }

  /* ---------------------------------------------------------------- media */

  /** Bytes of clips and photos taken in since the last time some were let go. */
  private taken = 0;
  /** Uploads the picture if it changed. Null for scenes. */
  private texture(f: FrameIn, mip = !!f.still): WebGLTexture | null {
    const kind = f.hdr === 'flat' ? undefined : f.hdr, plain = kind && (() => hdrSource(kind)), key = 'hdr:' + kind;
    if (this.g.dry && !(f.still && f.src)) { if (plain) this.g.warm(key, plain); return this.g.nothing; }
    if (f.exact === false) this.ok = false;
    const old = this.texs.get(f.key);
    if (old && old.ver === f.ver && old.w === f.w) { old.used = this.g.frame; return old.tex; }
    if (!f.src) return null;
    let into = old;
    if (old && f.mix !== undefined && !f.then && this.g.frame - old.used < 4) { into = this.texs.get(f.key + '~'); this.texs.set(f.key + '~', old); } // the picture before this one is still needed
    else if (old) this.forget(f.key + '~'); // this one comes from another place, so nothing may fade out of what was there
    try {
      let t: Tex;
      if (plain) {
        const raw = this.g.upload(this.texs.get('raw'), f.src, f.w, f.h, 0, false, true); // one for all clips, as each is needed only for a moment
        raw.bytes = f.w * f.h * 4;
        this.texs.set('raw', raw);
        t = this.g.redraw(into, this.g.program(key, plain), { uTex: raw.tex, uMap: ID }, f.w, f.h, f.ver ?? 0, mip);
      } else t = this.g.upload(into, f.hdr === 'flat' ? flat(f.src as HTMLVideoElement) : f.src, f.w, f.h, f.ver ?? 0, mip);
      this.texs.set(f.key, t);
      const bytes = f.w * f.h * (f.real ?? 1) ** 2 * (mip ? 5.3 : 4);
      if (!into) this.taken += bytes;
      t.bytes = bytes;
      return t.tex;
    } catch {
      this.ok = false;
      return old?.tex ?? null;
    }
  }

  private scene(f: FrameIn, w: number, h: number): Target | null {
    const def = sceneById(f.scene!.id);
    if (!def) return null;
    const out = this.g.target(w, h);
    const c = f.scene!.colors ?? def.c ?? [];
    this.g.draw(this.g.program('s:' + def.id, () => sceneSource(def.glsl)), out, {
      uRes: [out.w, out.h], uTime: f.scene!.t, uSeed: f.scene!.seed, uC0: hex(c[0] ?? '#000'), uC1: hex(c[1] ?? '#fff'), uC2: hex(c[2] ?? '#888'),
    });
    return out;
  }

  /** The clip's own picture: cropped, keyed, graded and with its effects, at the size it is shown. */
  private prep(c: MediaItem, t: number): Layer | null {
    const { g, W, H } = this;
    const local = t - c.start;
    const f = this.frames(c, srcTime(c, local), this.p);
    if (!f) { this.ok = false; return null; }
    const turned = (f.rot ?? 0) % 2 === 1;
    const sw = turned ? f.h : f.w, sh = turned ? f.w : f.h;
    const box = mediaBox(c, sw, sh, W, H);
    const show = tfAt(c, local).scale;
    const step = show <= 0.3 ? 0.3 : show <= 0.55 ? 0.55 : show <= 1.02 ? 1 : show <= 1.5 ? 1.5 : 2;
    const real = (box.cw / box.w) * (f.real ?? 1), cap = f.scene || f.sub ? 1 : Math.max(0.05, real);
    const q = Math.min(step, Math.max(cap, 0.25), (Math.max(W, H) * 1.6) / Math.max(box.w, box.h));
    const lw = Math.max(2, Math.round(box.w * q)), lh = Math.max(2, Math.round(box.h * q));

    // points of the file for each point of the canvas
    const dense = f.scene || f.sub ? 1 : real / show, mip = f.still || (this.o.fine && dense > 2.1);

    let tex = this.texture(f, mip), sceneT: Target | null = null, tex2: WebGLTexture | undefined, mix = 0;
    if (f.scene || f.sub) { // drawn whole and in its own shape, so large that the part of it that shows has as many points as it needs
      const z = Math.min((box.w * q) / box.cw, this.room / Math.max(sw, sh));
      sceneT = f.sub ? this.nested(f.sub.p, f.sub.t, sw * z, sh * z) : this.scene(f, sw * z, sh * z);
      tex = sceneT?.tex ?? null;
    }
    if (tex && f.mix !== undefined) {
      if (f.then) { tex2 = this.texture({ key: f.then.key, src: f.then.src, ver: f.then.ver, w: f.w, h: f.h, hdr: f.hdr }, mip) ?? undefined; mix = tex2 ? f.mix : 0; }
      else { const last = this.texs.get(f.key + '~'); if (last) { last.used = g.frame; tex2 = tex; tex = last.tex; mix = Math.max(0.001, f.mix); } }
    }
    if (!tex) { this.ok = false; return null; }

    const part = shownPart(c, sw, sh, box);
    const str = strengthAt(c, local), look = { crop: c.crop, flipX: c.tf.flipX, flipY: c.tf.flipY, stab: f.stab };
    const l: Layer = { w: box.w, h: box.h, pic: null, from: sceneT, make: { tex, w: lw, h: lh, c: this.o.original ? {} : c, str, big: !!this.o.fine && dense < 0.87, extra: {
      uMap: pictureMap(part, sw, sh, { ...look, rot: f.rot, mirror: f.mirror }), uGain: f.gain ?? 0, uPoints: [f.w * (f.real ?? 1), f.h * (f.real ?? 1)],
      ...(tex2 ? { uTex2: tex2, uMix: mix } : {}),
      ...(c.chroma && !this.o.original ? { uKey: [...hex(c.chroma.color), 1], uKeyB: keyOf(c.chroma) } : {}),
    } } };
    if (f.cut && !this.o.original) this.cutting(l, c, f.cut, pictureMap(part, sw, sh, look), Math.max(sw, sh) / 1024, box);
    if (c.fx && !this.o.original && str > 0.002) for (const r of c.fx) l.pic = this.runFx(this.picture(l), str < 1 ? { ...r, amt: r.amt * str } : r, local, local / c.dur);
    return l;
  }
  private picture(l: Layer): Target { const m = l.make; return (l.pic ??= this.grade(m.tex, m.w, m.h, m.c, m.extra, m.str, m.big)); }
  private done(l: Layer) { this.g.release(l.pic, l.from, l.behind); }

  /** Cuts a clip out of its background. `u` is a thousandth of the picture's longer side, in points of the file. */
  private cutting(l: Layer, c: MediaItem, m: NonNullable<FrameIn['cut']>, map: number[], u: number, box: { cw: number; ch: number }) {
    const { g } = this, key = 'cut:' + c.id, b = c.cut?.back, e = l.make.extra, amt = b?.amt ?? 1;
    let t = this.texs.get(key);
    if (!g.dry && t?.ver !== m.ver) this.texs.set(key, (t = g.bytes(t, m.v, m.w, m.h, m.ver)));
    if (t) t.used = g.frame;
    const how = this.o.ghost === c.id ? 5 : b ? ['', 'blur', 'grey', 'dark', 'color'].indexOf(b.how) : 0;
    Object.assign(e, { uCut: g.dry ? g.nothing : t!.tex, uCutMap: map, uCutK: [u / box.cw, u / box.ch, c.cut?.invert ? 1 : 0, how], uCutC: [...hex(how === 5 ? '#e5482d' : (b?.c ?? '#000000')), how === 5 ? 1 : amt] });
    if (how !== 1) return;
    // only what lies behind is blurred, so nothing of the person smears into it. Its light is evened out already, whatever becomes of the person
    const { tex, w, h } = l.make, rest = this.grade(tex, w / 2, h / 2, {}, { ...e, uKey: undefined, uCutK: [u / box.cw, u / box.ch, c.cut?.invert ? 1 : 0, 6] });
    l.behind = this.blur(rest.tex, rest.w, rest.h, Math.max(1.5, amt * 0.085 * Math.min(rest.w, rest.h)));
    e.uBehind = l.behind.tex;
    g.release(rest);
  }

  /** Crop, key colour, detail and colour. With `at` the result is put at that place in a target instead of being a picture of its own. */
  private grade(tex: WebGLTexture, w: number, h: number, c: ColorProps, extra: Record<string, Uniform> = {}, str = 1, big = false, at?: { to: Target; spot: Record<string, Uniform>; op: number }): Target {
    const { g } = this;
    const a = c.adj ?? {}, f = c.filter && filterById(c.filter.id);
    const amt = c.filter?.amt ?? 0;
    // spatial parts of a filter scale with its strength and add to the person's own settings
    const sum = (k: 'sharp' | 'clar' | 'dehaze' | 'vig' | 'grain' | 'glow') => (((a[k] ?? 0) + (f?.r[k] ?? 0) * amt) / 100) * str;
    const detail = [sum('sharp') * 1.6, sum('clar') * 0.9, sum('dehaze') * 0.75, sum('glow')];
    const lut = str > 0.002 ? this.lut(c) : null;
    let base: Record<string, Uniform> = { uTex: tex, uRes: [w, h], uNr: ((a.nr ?? 0) / 100) * str, uMap: ID, ...extra }, [vig, grain] = this.o.bare ? [0, 0] : [sum('vig'), sum('grain') * 0.28];
    const prep = (parts: string) => g.program('prep:' + parts, () => prepSource(parts), parts.endsWith('@') ? QUAD_VS : undefined);
    let own = `${base.uMix ? 'm' : ''}${base.uGain ? 'g' : ''}${base.uNr as number > 0 ? 'n' : ''}${base.uKey ? 'k' : ''}`, soft: Target | null = null, calm: Target | null = null;
    const cut = base.uCut ? 'c' : '', wide = detail[1] || detail[2] || detail[3];
    if (detail[0] && own.includes('n')) {
      // sharpness looks at a point's neighbours, and would bring their noise back if they had not been calmed first
      calm = g.target(w, h);
      g.draw(prep((big ? 'b' : '') + own.replace(/[gk]/g, '')), calm, base);
      // brightness and key colour come after, together with what lies behind a cut-out; and it has the size of the layer only, so it is still to be made larger as finely
      base = { ...base, uTex: calm.tex, uMap: ID, uPoints: [calm.w, calm.h] }; own = own.replace(/[mn]/g, '');
    }
    if (wide) {
      const small = g.target(w / 2, h / 2);
      g.draw(prep(own), small, { ...base, uRes: [small.w, small.h] });
      soft = this.blur(small.tex, small.w, small.h, small.h * 0.035);
      g.release(small);
    }
    const out = at?.to ?? g.target(w, h);
    g.draw(prep(`${big ? 'b' : ''}${cut}${own}${detail[0] ? 's' : ''}${wide ? 'd' : ''}${lut ? 'l' : ''}${vig ? 'v' : ''}${grain > 0 ? 'r' : ''}${at ? '@' : ''}`), out, {
      ...base, uSoftTex: soft?.tex, uDetail: detail, uVig: [vig, grain], uTime: this.t, uLut: lut?.tex, uLutOn: str, uLutSize: lut?.n ?? LUT_N, ...at?.spot, uAlpha: at?.op,
    }, at ? 'over' : 'none');
    g.release(soft, calm);
    return out;
  }

  private lut(c: ColorProps): { tex: WebGLTexture; n: number } | null {
    const f = c.filter && filterById(c.filter.id);
    const user = c.lut && this.o.lut?.(c.lut.asset);
    if (!hasPointwise(c.adj) && !(f && c.filter!.amt > 0) && !user) return null;
    const n = this.o.live ? 17 : LUT_N;
    const key = `${n}|${hasPointwise(c.adj) ? oid(c.adj) : 0}|${f ? `${f.id}:${c.filter!.amt}` : ''}|${user ? `${oid(user)}:${c.lut!.amt}` : ''}`;
    let l = this.luts.get(key);
    if (!l) {
      const job = this.baking.get(key)?.job ?? baking({ adj: c.adj, filter: f ? { r: f.r, amt: c.filter!.amt } : undefined, lut: user ? { data: user, amt: c.lut!.amt } : undefined }, n);
      if (this.g.dry) { this.baking.set(key, { job, n }); return { tex: this.g.nothing, n }; }
      this.baking.delete(key);
      l = { tex: this.g.lut3d(undefined, n, finish(job)), used: 0 };
      this.luts.set(key, l);
    }
    l.used = this.g.frame;
    return { tex: l.tex, n };
  }

  private poseOf(item: MediaItem | StickerItem, t: number): Pose {
    const o = pose();
    if (this.o.ghost === item.id) return o; // it holds still for the finger
    const local = t - item.start;
    for (const a of activeAnims(item.anim, local, item.dur, clipAnimById)) a.def.fn(o, a.p, a.t);
    return o;
  }

  private place(to: Target, l: Layer, c: MediaItem, t: number) {
    const o = this.poseOf(c, t);
    const local = t - c.start;
    let mask = maskAt(c, local);
    if (mask && !usable(mask)) mask = undefined;
    const tf = tfAt(c, local);
    // without a mask, a border or anything else that needs the finished picture, it is made where it belongs
    if (!l.pic && !mask && !c.edge && !c.mblur && !(o.fx && o.fxAmt > 0) && !o.reveal && !(o.tint[3] > 0) && !blurry(o) && (c.blend ?? 'normal') === 'normal') {
      const r = this.rect(l.w, l.h, tf, o), op = tf.opacity * o.op, m = l.make;
      if (Math.abs(r.w) >= 0.5 && Math.abs(r.h) >= 0.5 && op > 0.002) this.grade(m.tex, m.w, m.h, m.c, m.extra, m.str, m.big, { to, spot: this.spot(r, o, tf.rot), op });
      return;
    }
    const own = this.picture(l);
    let { w, h } = l, pic = own;
    if (o.fx && o.fxAmt > 0) pic = this.runFx(pic, { id: o.fx, amt: o.fxAmt, speed: 1 }, local, 1 - o.fxAmt, true);
    if (c.edge && !this.o.bare) {
      const k = l.make.extra.uCut && !c.cut?.back ? this.around(pic, w, h, c, mask) : this.card(pic, w, h, c, mask);
      if (pic !== own) this.g.release(pic);
      ({ pic, w, h } = k); mask = undefined;
    }
    if (c.mblur) this.trail(o, c, w, h, tf, t);
    this.quad(to, pic.tex, this.rect(w, h, tf, o), o, { op: tf.opacity, blend: c.blend, mask, rot: tf.rot });
    if (pic !== own) this.g.release(pic);
  }

  /** Motion blur: how far the layer moves and grows while the shutter is open. */
  private trail(o: Pose, c: MediaItem, w: number, h: number, tf: Transform, t: number) {
    const open = (c.mblur! / 50) / this.p.fps, end = c.start + c.dur - 1e-3;
    const at = (x: number) => { x = clamp(x, c.start, end); return this.rect(w, h, tfAt(c, x - c.start), this.poseOf(c, x)); };
    const a = at(t - open / 2), b = at(t + open / 2), r = -(tf.rot + o.rot) * RAD, dx = b.cx - a.cx, dy = b.cy - a.cy;
    const lw = Math.max(1, Math.abs(a.w + b.w) / 2), lh = Math.max(1, Math.abs(a.h + b.h) / 2);
    o.mx += clamp((dx * Math.cos(r) - dy * Math.sin(r)) / lw, -1, 1);
    o.my += clamp((dx * Math.sin(r) + dy * Math.cos(r)) / lh, -1, 1);
    o.zoom += clamp(Math.abs(b.w - a.w) / lw, 0, 0.6);
  }

  /** The picture with its border and shadow as one layer, so animations move them together. */
  private card(pic: Target, w: number, h: number, c: MediaItem, mask: Mask | undefined): { pic: Target; w: number; h: number } {
    const { g } = this, u = Math.min(this.W, this.H) / 100, { b, foot } = edgeRoom(c, this.W, this.H), sh = c.edge!.shadow ?? 0, pad = sh ? 5 * u : 0;
    const ow = w + 2 * b, oh = h + 2 * b + foot, tw = ow + 2 * pad, th = oh + 2 * pad, q = pic.w / w;
    const m = mask && mask.type !== 'line' && mask.type !== 'band' ? mask : undefined;
    // the outer corners are rounder than the picture's by the width of the border
    // drawn outlines keep their size and are widened evenly all round
    const outer: Mask | undefined = m && isDrawn(m) ? { ...m, feather: 0, x: (m.x * w) / ow, y: (m.y * h - foot / 2) / oh, w: (m.w * w) / ow, h: (m.h * h) / oh, round: b / oh } : m && { ...m, feather: 0, round: m.type === 'rect' ? Math.min(1, ((m.round * Math.min(w * m.w, h * m.h)) / 2 + b) / (Math.min(ow * m.w, oh * m.h) / 2)) : m.round };
    // without a border the shadow is that of what can be seen: the picture may be see-through in places, or its green ground taken away
    const bare = !b && !foot, own = m && isDrawn(m) ? { ...m, round: 0 } : mask;
    const at = (k: number, dy: number, qw: number, qh: number) => ({ cx: (tw * k) / 2, cy: (th / 2 + dy) * k, w: qw * k, h: qh * k });
    const out = g.target(Math.max(2, Math.round(tw * q)), Math.max(2, Math.round(th * q))), size = { W: out.w, H: out.h };
    g.clear(out);
    if (sh) {
      const k = q / 2, s = g.target(Math.max(2, Math.round(tw * k)), Math.max(2, Math.round(th * k)));
      g.clear(s);
      this.quad(s, bare ? pic.tex : this.solid(), at(k, u, ow, oh), null, { W: s.w, H: s.h, mask: bare ? own : outer, tint: [0, 0, 0, 1], op: Math.min(1, sh / 100) });
      const soft = this.blur(s.tex, s.w, s.h, Math.max(2, 1.6 * u * k));
      this.quad(out, soft.tex, at(q, 0, tw, th), null, size);
      g.release(s, soft);
    }
    if (!bare) this.quad(out, this.solid(), at(q, 0, ow, oh), null, { ...size, mask: outer, tint: [...hex(c.edge!.c), 1] });
    this.quad(out, pic.tex, at(q, -foot / 2, w, h), null, { ...size, mask: own });
    return { pic: out, w: tw, h: th };
  }

  /** The same for something that was cut out: the border follows its outline. */
  private around(pic: Target, w: number, h: number, c: MediaItem, mask: Mask | undefined): { pic: Target; w: number; h: number } {
    const { g } = this, u = Math.min(this.W, this.H) / 100, b = (c.edge!.w ?? 0) * u, sh = c.edge!.shadow ?? 0, pad = b + (sh ? 5 * u : 0) + 1;
    const tw = w + 2 * pad, th = h + 2 * pad, q = Math.min(1.5, pic.w / w), out = g.target(Math.max(2, Math.round(tw * q)), Math.max(2, Math.round(th * q))), k = Math.min(q, 720 / Math.max(tw, th));
    const at = (z: number, dy = 0) => ({ cx: (tw * z) / 2, cy: (th / 2 + dy) * z, w: tw * z, h: th * z });
    const own = g.target(Math.max(2, Math.round(tw * k)), Math.max(2, Math.round(th * k))), size = { W: out.w, H: out.h };
    g.clear(own);
    this.quad(own, pic.tex, { ...at(k), w: w * k, h: h * k }, null, { W: own.w, H: own.h, mask });
    let rim = own;
    if (b > 0.2) { rim = g.target(own.w, own.h); g.draw(g.program('rim', () => RIM_FS), rim, { uTex: own.tex, uR: [b / tw, b / th] }); }
    g.clear(out);
    if (sh) {
      const soft = this.blur(rim.tex, rim.w, rim.h, Math.max(2, 1.6 * u * k));
      this.quad(out, soft.tex, at(q, u), null, { ...size, tint: [0, 0, 0, 1], op: Math.min(1, sh / 100) });
      g.release(soft);
    }
    if (rim !== own) this.quad(out, rim.tex, at(q), null, { ...size, tint: [...hex(c.edge!.c), 1] });
    this.quad(out, pic.tex, { ...at(q), w: w * q, h: h * q }, null, { ...size, mask });
    g.release(own, rim === own ? null : rim);
    return { pic: out, w: tw, h: th };
  }

  private rect(w: number, h: number, tf: Transform, o: Pose): Box {
    return { cx: this.W * (0.5 + tf.x + o.x), cy: this.H * (0.5 + tf.y + o.y), w: w * tf.scale * o.s * o.sx, h: h * tf.scale * o.s * o.sy };
  }

  private mediaLayer(to: Target, c: MediaItem) {
    const l = this.prep(c, this.t);
    if (!l) return;
    this.place(to, l, c, this.t);
    this.done(l);
  }

  /* ---------------------------------------------------------------- drawing */

  /** Where a layer goes, for QUAD_VS. */
  private spot(r: Box, o: Pose | null, rot = 0, W = this.W, H = this.H, pad = 0): Record<string, Uniform> {
    return {
      uCanvas: [W, H], uSize: [Math.abs(r.w), Math.abs(r.h)], uCenter: [r.cx, r.cy], uPivot: o ? [o.px, o.py] : [0, 0], uSkew: o ? [o.kx, o.ky] : [0, 0],
      uRot: [(o?.rx ?? 0) * RAD, (o?.ry ?? 0) * RAD, (rot + (o?.rot ?? 0)) * RAD], uPersp: Math.max(W, H) * 1.5, uPad: pad,
    };
  }

  private quad(
    to: Target, tex: WebGLTexture, r: Box, o: Pose | null,
    x: { op?: number; blend?: Blend; mask?: Mask; rot?: number; uv?: readonly number[]; tint?: number[]; W?: number; H?: number; prog?: number; reveal?: number; soft?: number } = {},
  ) {
    const { g } = this;
    if (Math.abs(r.w) < 0.5 || Math.abs(r.h) < 0.5) return;
    const op = (x.op ?? 1) * (o?.op ?? 1);
    if (op <= 0.002) return;
    const W = x.W ?? this.W, H = x.H ?? this.H;
    const blend = Math.max(0, BLENDS.indexOf(x.blend ?? 'normal'));
    let back: Target | null = null;
    if (blend) { back = g.target(to.w, to.h); g.copy(to, back); }
    const soft = o && blurry(o);
    const m = x.mask, drawn = m && isDrawn(m) ? this.field(m, Math.abs(r.w * m.w) / Math.max(1, Math.abs(r.h * m.h))) : null;
    const uv = x.uv ?? FULL;
    const src = [r.w < 0 ? uv[2] : uv[0], r.h < 0 ? uv[3] : uv[1], r.w < 0 ? uv[0] : uv[2], r.h < 0 ? uv[1] : uv[3]];
    g.draw(g.program('quad', () => QUAD_FS, QUAD_VS), to, {
      uTex: tex, uBack: back?.tex, ...this.spot(r, o, x.rot, W, H, soft ? Math.min(0.6, o.blur + Math.max(Math.abs(o.mx), Math.abs(o.my)) * 0.5) : 0),
      uSrc: src, uAlpha: op, uBlend: blend, uTaps: soft ? 26 : 0, uBlur: o ? [o.blur, o.mx, o.my, o.zoom] : [0, 0, 0, 0],
      uMask: drawn ? 8 : m ? MASKS.indexOf(m.type) + 1 : 0, uMaskTex: drawn, uMaskA: m ? [m.x, m.y, 0, 0] : [0, 0, 0, 0], uMaskB: m ? [m.w, m.h, m.feather, m.round] : [0, 0, 0, 0],
      uMaskInv: m?.invert ? 1 : 0, uMaskRot: (m?.rot ?? 0) * RAD,
      uReveal: x.reveal ?? o?.reveal ?? 0, uProg: x.prog ?? o?.prog ?? 1, uSoft: x.soft ?? o?.soft ?? 0.05, uTint: x.tint ?? o?.tint ?? [0, 0, 0, 0],
    }, blend ? 'none' : 'over');
    g.release(back);
  }

  /** Distances to the edge of a drawn mask, for a box of this shape. */
  private field(m: Mask, ar: number): WebGLTexture {
    // steps of four percent, so a mask that grows does not have to be drawn anew for every frame
    ar = clamp(1.04 ** Math.round(Math.log(Math.max(ar, 1e-3)) / Math.log(1.04)), 0.05, 20);
    const n = this.o.live ? 176 : 352, key = 'mask:' + fieldKey(m, ar, n);
    let t = this.texs.get(key);
    if (!t) {
      const d = maskField(m, ar, n);
      if (!d.ready) this.ok = false;
      this.texs.set(key, (t = this.g.field(undefined, d.data, d.w, d.h, 1)));
    }
    t.used = this.g.frame;
    return t.tex;
  }

  /** Wide, smooth blur. The result is half the size of the input. */
  blur(tex: WebGLTexture, w: number, h: number, radius: number): Target {
    const { g } = this;
    const lv = clamp(Math.floor(Math.log2(Math.max(2, radius))), 1, 6);
    const off = clamp(radius / 2 ** lv, 0.6, 2);
    const down = g.program('down', () => DOWN_FS), up = g.program('up', () => UP_FS);
    const chain: Target[] = [];
    let src = tex, sw = w, sh = h;
    for (let i = 0; i < lv; i++) {
      const t = g.target(Math.max(2, Math.ceil(w / 2 ** (i + 1))), Math.max(2, Math.ceil(h / 2 ** (i + 1))));
      g.draw(down, t, { uTex: src, uPx: [(0.5 * off) / sw * 2, (0.5 * off) / sh * 2] });
      chain.push(t); src = t.tex; sw = t.w; sh = t.h;
    }
    let cur = chain.pop()!;
    while (chain.length) {
      const next = chain.pop()!;
      const t = g.target(next.w, next.h);
      g.draw(up, t, { uTex: cur.tex, uPx: [(0.5 * off) / cur.w, (0.5 * off) / cur.h] });
      g.release(cur, next);
      cur = t;
    }
    return cur;
  }

  /** Runs an effect and swaps the picture for the result. */
  runFx(pic: Target, r: FxRef, time: number, prog: number, keep = false): Target {
    const def = fxById(r.id);
    if (!def) return pic;
    const { g } = this;
    const soft = def.blur ? this.blur(pic.tex, pic.w, pic.h, Math.max(2, def.blur * pic.h)) : null;
    const out = g.target(pic.w, pic.h);
    g.draw(g.program('f:' + def.id, () => fxSource(def.glsl)), out, {
      uTex: pic.tex, uBlur: soft?.tex, uRes: [pic.w, pic.h], uTime: time * r.speed, uProg: clamp(prog, 0, 1), uAmt: r.amt,
      uA: r.a ?? def.a?.def ?? 0.5, uB: r.b ?? def.b?.def ?? 0.5, uColor: hex(r.color ?? def.color ?? '#ffffff'),
    });
    g.release(soft);
    if (!keep) g.release(pic);
    return out;
  }

  private screenLayer(pic: Target, l: FxItem | AdjustItem): Target {
    if (this.o.original) return pic;
    const local = this.t - l.start, str = strengthAt(l, local);
    if (str <= 0.002) return pic;
    const area = maskAt(l, local);
    if (area && !usable(area)) return pic; // its outline is still being drawn
    const out = l.kind === 'fx' ? this.runFx(pic, str < 1 ? { ...l.fx, amt: l.fx.amt * str } : l.fx, local, local / l.dur, true) : this.grade(pic.tex, pic.w, pic.h, l, {}, str);
    if (out === pic) return pic;
    if (!area) { this.g.release(pic); return out; }
    this.quad(pic, out.tex, { cx: this.W / 2, cy: this.H / 2, w: this.W, h: this.H }, null, { mask: area });
    this.g.release(out);
    return pic;
  }

  /** Largest side of the pictures that are made on the way: scenes, words, drawings. More for 2K and 4K, so that they stay sharp there. */
  private get room() { return Math.max(this.W, this.H) > 2100 ? Math.min(4096, this.g.maxTex) : 2048; }

  /* ---------------------------------------------------------------- text */

  layout(item: { text: string; style: TextStyle; marks?: Mark[] }, p: Project): Layout {
    const key = `${item.text}\u0001${oid(item.style)}\u0001${item.marks ? oid(item.marks) : ''}\u0001${p.w}x${p.h}\u0001${fontVersion.value}`;
    let l = this.layouts.get(key);
    if (!l) {
      l = layoutText(item.text, item.style, item.style.vert ? p.h : p.w, Math.min(p.w, p.h), item.marks);
      if (this.layouts.size > 80) this.layouts.clear();
      this.layouts.set(key, l);
    }
    return l;
  }

  private sprite(item: TextItem, L: Layout, unit: Unit, scale: number, hi?: string): { s: Sprite; tex: WebGLTexture } {
    const step = 1.25 ** Math.ceil(Math.log(clamp(scale, 0.05, 6)) / Math.log(1.25));
    const key = `${item.text}\u0001${oid(item.style)}\u0001${item.marks ? oid(item.marks) : ''}\u0001${unit}\u0001${step.toFixed(3)}\u0001${hi ?? ''}\u0001${this.p.w}x${this.p.h}\u0001${fontVersion.value}`;
    let e = this.sprites.get(key);
    if (!e) {
      e = { s: buildSprite(L, item.style, unit, step, hi, item.marks, this.room), used: 0 };
      this.sprites.set(key, e);
      const c = e.s.canvas;
      this.texs.set('txt:' + key, this.g.upload(undefined, c, c.width, c.height, 1));
      c.width = c.height = 1; // the pixels live on the GPU now
    }
    e.used = this.g.frame;
    if (!e.s.ready) this.ok = false;
    const tx = this.texs.get('txt:' + key)!;
    tx.used = this.g.frame;
    return { s: e.s, tex: tx.tex };
  }

  private textLayer(to: Target, item: TextItem) {
    if (!item.text.trim()) return;
    const { g, W, H } = this;
    const local = this.t - item.start;
    const tf = tfAt(item, local);
    const L = this.layout(item, this.p);
    const act = activeAnims(item.anim, local, item.dur, textAnimById);
    let unit: Unit = 'all';
    const finer = (u: Unit) => { if (UNITS.indexOf(u) > UNITS.indexOf(unit)) unit = u; };
    for (const a of act) finer(a.def.unit);
    const kar = item.karaoke;
    if (kar) finer(kar.mode === 'fill' ? 'char' : 'word');
    const k = W / this.p.w;
    const { s, tex } = this.sprite(item, L, unit, k * tf.scale, kar?.c);

    const flat = !item.blend || item.blend === 'normal';
    const dst = flat && tf.opacity >= 0.999 ? to : g.target(W, H);
    if (dst !== to) g.clear(dst);

    const em = L.px, kk = k * tf.scale, c = Math.cos(tf.rot * RAD), sn = Math.sin(tf.rot * RAD);
    const cx = W * (0.5 + tf.x), cy = H * (0.5 + tf.y);
    const at = (cell: Cell, o: Pose) => {
      const x = (cell.cx + o.x * em) * kk * (tf.flipX ? -1 : 1), y = (cell.cy + o.y * em) * kk * (tf.flipY ? -1 : 1);
      return { cx: cx + x * c - y * sn, cy: cy + x * sn + y * c, w: cell.w * kk * o.s * o.sx * (tf.flipX ? -1 : 1), h: cell.h * kk * o.s * o.sy * (tf.flipY ? -1 : 1) };
    };


    // the highlight takes as long for a word as the word has letters
    const prog = clamp(local / Math.max(0.1, item.dur * 0.94), 0, 1) * L.letters;
    const span = new Map<number, [number, number]>();
    if (kar) for (const y of L.syls) { const e = span.get(y.word); if (e) e[1] = y.at + y.n; else span.set(y.word, [y.at, y.at + y.n]); }
    const now = (cell: Cell) => { const e = span.get(cell.word); return !!e && prog >= e[0] && prog < e[1]; };

    const poses = s.cells.map((cell) => {
      const o = pose();
      for (const a of act) if (!a.def.side) this.glyphPose(o, a, cell, s, L, unit);
      if (L.rtl) mirror(o);
      for (const a of act) if (a.def.side) this.glyphPose(o, a, cell, s, L, unit);
      if (kar?.mode === 'pop' && now(cell)) { // a long word grows less: there is only a space between it and the words beside it
        const e = span.get(cell.word)!, u = clamp((prog - e[0]) / Math.max(0.6, (e[1] - e[0]) * 0.4), 0, 1);
        o.s *= 1 + Math.min(0.16, (0.2 * em) / Math.max(1e-6, item.style.vert ? cell.tall : cell.w * (cell.b - cell.a))) * Math.sin(u * Math.PI * 0.5);
      }
      return o;
    });

    const plateP = this.platePose(act, L.rtl);
    for (const pl of s.plates) { const o = pl.with === undefined ? plateP : poses[pl.with]; this.quad(dst, tex, at(pl, o), o, { uv: pl.fill, rot: tf.rot }); }

    if (kar?.mode === 'box') s.cells.forEach((cell, i) => {
      if (!now(cell)) return;
      // around the letters, and further down where signs hang from them
      const pad = em * 0.16, more = Math.max(0, cell.low + em * 0.06 - pad), r = at({ ...cell, cx: cell.cx - Math.sin(cell.rot) * more / 2, cy: cell.cy + Math.cos(cell.rot) * more / 2 }, poses[i]);
      const lw = (cell.w * (cell.b - cell.a) + pad * 2) * kk, lh = (cell.tall + pad * 2 + more) * kk;
      this.quad(dst, this.solid(), { ...r, w: lw, h: lh }, null, { rot: tf.rot + cell.rot / RAD, tint: [...hex(kar.c), 1], mask: { type: 'rect', x: 0, y: 0, w: 1, h: 1, rot: 0, feather: 0, round: 0.35, invert: false } });
    });

    for (const layer of ['under', 'fill'] as const) s.cells.forEach((cell, i) => {
      const uv = cell[layer];
      // a colour wave runs over the letters, not over their outline and shadow
      if (uv) this.quad(dst, tex, at(cell, poses[i]), poses[i], { uv, rot: tf.rot + cell.rot / RAD, tint: layer === 'under' && !item.style.hollow ? NONE : undefined });
    });
    if (kar && kar.mode !== 'box') s.cells.forEach((cell, i) => {
      if (!cell.hi) return;
      if (kar.mode === 'fill') {
        const f = clamp((prog - cell.at) / Math.max(1, cell.n), 0, 1), from = cell.rtl ? 1 - cell.b : cell.a;
        if (f > 0) this.quad(dst, tex, at(cell, poses[i]), poses[i], { uv: cell.hi, rot: tf.rot + cell.rot / RAD, ...(f < 1 ? { reveal: cell.rtl ? 2 : 1, prog: from + (cell.b - cell.a) * f, soft: 0.02 } : {}) });
      } else if (now(cell)) this.quad(dst, tex, at(cell, poses[i]), poses[i], { uv: cell.hi, rot: tf.rot + cell.rot / RAD });
    });

    if (dst !== to) {
      this.quad(to, dst.tex, { cx: W / 2, cy: H / 2, w: W, h: H }, null, { op: tf.opacity, blend: item.blend });
      g.release(dst);
    }
  }

  private glyphPose(o: Pose, a: Active<TextAnimDef>, cell: Cell, s: Sprite, L: Layout, unit: Unit) {
    const u = a.def.unit;
    const i = u === unit ? cell.i : u === 'word' ? cell.word : u === 'line' ? cell.line : u === 'all' ? 0 : cell.i;
    const n = u === unit ? s.units : u === 'word' ? L.words : u === 'line' ? L.lines.length : 1;
    const p = a.def.kind === 'loop' ? a.p : staggered(a.p, rankOf(a.def.order, i, n), n, a.def.win ?? 1);
    a.def.fn(o, p, { i, n, r: rnd(i, 1), r2: rnd(i, 2), t: a.t, cx: (cell.cx / Math.max(1, s.w)) * (L.rtl && !a.def.side ? -1 : 1), cy: cell.cy / Math.max(1, s.h), word: cell.word, line: cell.line });
  }

  /** Backgrounds of animated text fade and settle in with the first letters. */
  private platePose(act: Active<TextAnimDef>[], rtl: boolean): Pose {
    const o = pose();
    for (const a of act) {
      if (a.def.unit === 'all') a.def.fn(o, a.p, { i: 0, n: 1, r: 0.5, r2: 0.5, t: a.t, cx: 0, cy: 0, word: 0, line: 0 });
      else if (a.def.kind !== 'loop') { const e = clamp(a.p * 3, 0, 1); o.op *= e; o.sx *= 0.86 + 0.14 * (1 - (1 - e) ** 3); }
    }
    if (rtl) mirror(o);
    return o;
  }

  private solid(): WebGLTexture {
    if (this.g.dry) return this.g.nothing;
    if (!this.white) { this.white = this.g.target(4, 4); this.g.clear(this.white, [1, 1, 1, 1]); }
    return this.white.tex;
  }

  /* ---------------------------------------------------------------- stickers */

  private stickerLayer(to: Target, item: StickerItem) {
    const def = stickerById(item.sticker), { art } = item;
    const local = this.t - item.start;
    const tf = tfAt(item, local);
    const { w: w0, h: h0 } = stickerSize(item, this.p), h = h0 * (this.W / this.p.w), w = w0 * (this.W / this.p.w), ar = w / h;
    const px = clamp(Math.ceil((h * tf.scale) / 48) * 48, 48, art ? Math.min(this.room, this.room / ar) : Math.max(768, Math.min(this.W, this.H) * 0.7));
    const part = art?.write ? clamp(local / Math.max(0.05, art.write), 0, 1) : 1, tick = art ? Math.round(part * 600) : def?.anim ? Math.floor(local * 30) : 0;
    const key = `stk:${item.id}`;
    const ver = `${item.sticker}|${oid(art)}|${item.text ?? ''}|${item.color ?? ''}|${px}|${tick}|${art ? 0 : fontVersion.value}`;
    let tex = this.texs.get(key);
    if (!tex || (tex.ver !== ver && !this.g.dry)) {
      const cw = Math.max(1, Math.round(px * ar)), ch = Math.round(px), c = this.stick[cw * ch < SMALL ? 1 : 0](), cv = c.canvas;
      cv.width = cw; cv.height = ch;
      c.save();
      c.translate(cv.width / 2, cv.height / 2);
      c.scale(px / (art?.h ?? 100), px / (art?.h ?? 100));
      if (art) drawArt(c, art, part); else if (def) def.draw(c, tick / 30, { color: item.color ?? def.color ?? '#ffffff', text: item.text ?? def.text ?? '' });
      c.restore();
      tex = this.g.upload(tex, cv, cv.width, cv.height, ver);
      this.texs.set(key, tex);
    }
    tex.used = this.g.frame;
    const o = this.poseOf(item, this.t);
    const r = this.rect(w, h, tf, o);
    if (tf.flipX) r.w = -r.w;
    if (tf.flipY) r.h = -r.h;
    this.quad(to, tex.tex, r, o, { op: tf.opacity, blend: item.blend, rot: tf.rot });
  }

  /* ---------------------------------------------------------------- upkeep */

  /** Frees textures that have not been drawn for a while. */
  private sweep() {
    const now = this.g.frame;
    if (now % 40 && this.taken < 100e6) return;
    this.taken = 0;
    const { gl } = this.g;
    const drop = (k: string, t: Tex) => { gl.deleteTexture(t.tex); this.texs.delete(k); if (k.startsWith('txt:')) this.sprites.delete(k.slice(4)); };
    // words and stickers may have been made for later, so they stay as long as there is room; clips and photos are large and go soon
    const small: [string, Tex][] = [], large: [string, Tex][] = [];
    for (const [k, t] of this.texs) if (/^(txt|stk):/.test(k)) small.push([k, t]); else if (now - t.used > 150) drop(k, t); else large.push([k, t]);
    let room = 160e6;
    for (const [k, t] of large.sort((a, b) => b[1].used - a[1].used)) if ((room -= t.bytes ?? 0) < 0 && now - t.used > 4) drop(k, t);
    room = 64e6;
    for (const [k, t] of small.sort((a, b) => b[1].used - a[1].used)) if ((room -= t.w * t.h * 4) < 0 && now - t.used > 90) drop(k, t);
    if (this.luts.size > 32) for (const [k, l] of this.luts) if (now - l.used > 90) { gl.deleteTexture(l.tex); this.luts.delete(k); }
  }

  /** Forgets a picture, for example when its file was replaced. */
  forget(key: string) {
    const t = this.texs.get(key);
    if (t) { this.g.gl.deleteTexture(t.tex); this.texs.delete(key); }
  }

  /** Small copy of a frame's pixels for scopes, auto colour and colour match. First row is the top. */
  pixels(p: Project, t: number, frames: FrameProvider, o: RenderOpts = {}, size = 160): { px: Uint8Array; w: number; h: number } | null {
    const pic = this.compose(p, t, frames, o);
    if (!pic) return null;
    const k = size / Math.max(pic.w, pic.h);
    const small = this.g.target(pic.w * k, pic.h * k);
    this.g.copy(pic, small);
    const px = this.g.read(small);
    this.g.release(pic, small);
    return this.g.gone ? null : { px, w: small.w, h: small.h };
  }

  dispose() { this.g.dispose(); }
}

/** Size of a sticker or drawing at scale 1, in project pixels. */
export function stickerSize(i: StickerItem, p: { w: number; h: number }): { w: number; h: number } {
  const s = Math.min(p.w, p.h);
  if (i.art) return { w: (i.art.w / 100) * s, h: (i.art.h / 100) * s };
  return { w: s * 0.26 * (stickerById(i.sticker)?.ar ?? 1), h: s * 0.26 };
}

