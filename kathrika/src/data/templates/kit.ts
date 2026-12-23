/** Building blocks for the ready-made videos. Times are in beats of the template's own music, so every cut lands on the beat. */
import type { Named } from '../types';
import { TEXT_PRESETS } from '../textPresets';
import { SFX_LEN } from '../audio/lengths.gen';
import { clipAnimById, textAnimById } from '@/data';
import {
  freeLane, layoutMain, mainEnd, MIN_DUR, newAdjust, newAudio, newFx, newMedia, newProject, newSticker, newText, TEXT0, TF0, duration,
  type AnimRef, type Background, type Blend, type Edge, type FxItem, type LayerItem, type Mask, type MediaItem, type Project, type StickerItem, type TextItem, type TextStyle,
} from '@/engine/model';

export interface TemplateDef extends Named { readonly slots: number; readonly w: number; readonly h: number; /** Who made it. Without a name: it came with the app. */ readonly by?: string; make(): Project }

/** Music track and its beats per minute. A unit test keeps this in step with the library. */
export const TUNES = {
  onam: 100, melam: 120, thiruvathira: 84, vallam: 108, nadan: 112, temple: 60, mappila: 104, veena: 72, kettu: 100, romance: 76, waltz: 90, sad: 68, lofi: 80, rain: 72,
  house: 124, edm: 128, trap: 140, afro: 110, hiphop: 90, dub: 140, synth: 100, road: 116, hills: 96, happy: 120, claps: 110, party: 128, kids: 120, rise: 80, epic: 90,
  tension: 110, horror: 60, clean: 108, news: 120, funny: 116, quiz: 100, calm: 64, eid: 88, bells: 112, ambient: 60,
} as const;
export type Tune = keyof typeof TUNES;
export type Shape = '9:16' | '16:9' | '1:1' | '4:5' | '2.35:1';
const SIZE: Record<Shape, [number, number]> = { '9:16': [1080, 1920], '16:9': [1920, 1080], '1:1': [1080, 1080], '4:5': [1080, 1350], '2.35:1': [1920, 816] };

/** An animation by id, or with its length in seconds. */
type Act = string | [string, number];
interface Moves { in?: Act; out?: Act; loop?: Act }
interface At { /** Place, in fractions of the canvas from its middle. */ x?: number; y?: number; rot?: number; op?: number; blend?: Blend }
export interface Pic extends Moves, At {
  /** Slow zoom from one size to another. */
  z?: [number, number];
  fit?: 'fit' | 'fill';
  filter?: Act; fx?: Act; trans?: Act; speed?: number; curve?: [number, number][];
  mask?: Mask['type']; edge?: Edge; round?: number;
  /** Same place as an earlier picture (its number), or null when it is part of the design and not the person's. */
  slot?: number | null;
  /** Keep the clip's own sound. */
  loud?: boolean;
  s?: number;
}
export interface Words extends Moves, At {
  s?: number; w?: number; al?: 'l' | 'r'; c?: string; f?: [string, number]; ln?: number; sp?: number; curve?: number;
  kara?: [string, NonNullable<TextItem['karaoke']>['mode']]; st?: Partial<TextStyle>;
}
export interface Stick extends Moves, At { s?: number; text?: string; c?: string }

export const CARD: Edge = { c: '#fdfbf5', w: 2.2, foot: 7, shadow: 55 };
export const WHITE: Edge = { c: '#ffffff', w: 1.5 };
export const GOLD: Edge = { c: '#c9a227', w: 0.9 };
export const SOFT: Edge = { c: '#ffffff', w: 0, shadow: 60 };

const looks = new Map(TEXT_PRESETS.map((x) => [x.id, x]));
const act = (a: Act | undefined, len: (id: string) => number | undefined): AnimRef | undefined => (a === undefined ? undefined : typeof a === 'string' ? { id: a, dur: len(a) ?? 0.6 } : { id: a[0], dur: a[1] });
const moves = (o: Moves, len: (id: string) => number | undefined, max: number) => {
  const cap = (r: AnimRef | undefined, k: number) => r && { ...r, dur: Math.min(r.dur, max * k) };
  const a = { in: cap(act(o.in, len), 0.6), out: cap(act(o.out, len), 0.4), loop: act(o.loop, len) };
  return a.in || a.out || a.loop ? a : undefined;
};
const mask = (type: Mask['type'], round = 0): Mask => ({ type, x: 0, y: 0, w: 1, h: 1, rot: 0, feather: 0, round, invert: false });

export class Film {
  readonly p: Project;
  readonly beat: number;
  slots = 0;
  /** Where the next main clip begins, in beats. */
  now = 0;
  private n = 0;
  constructor(readonly tune: Tune, shape: Shape, bg?: Background) {
    const [w, h] = SIZE[shape];
    this.p = newProject({ w, h, bg: bg ?? { t: 'color', c: '#000000' } });
    this.beat = 60 / TUNES[tune];
  }
  private sec = (b: number) => b * this.beat;

  private pic(scene: string, at: number, len: number, o: Pic): MediaItem {
    const dur = this.sec(len), own = o.slot !== null;
    const m = newMedia(scene.includes(':') ? scene : 'scene:' + scene, dur, { start: this.sec(at), in: +((this.n++ * 1.7) % 6).toFixed(2), fit: o.fit ?? 'fill', tf: { ...TF0, x: o.x ?? 0, y: o.y ?? 0, rot: o.rot ?? 0, opacity: o.op ?? 1, scale: o.z?.[0] ?? o.s ?? 1 } });
    if (own) { m.slot = o.slot ?? this.slots; this.slots = Math.max(this.slots, m.slot + 1); if (!o.loud) m.muted = true; }
    if (o.z) m.kf = { scale: [{ t: 0, v: o.z[0], e: 'linear' }, { t: dur, v: o.z[1] }] };
    const pair = (a: Act, d: number): [string, number] => (typeof a === 'string' ? [a, d] : a);
    if (o.filter) { const [id, amt] = pair(o.filter, 1); m.filter = { id, amt }; }
    if (o.fx) { const [id, amt] = pair(o.fx, 0.7); m.fx = [{ id, amt, speed: 1 }]; }
    if (o.speed) m.speed = o.speed;
    if (o.curve) m.curve = o.curve;
    if (o.blend) m.blend = o.blend;
    if (o.mask || o.round) m.mask = mask(o.mask ?? 'rect', o.round ?? 0);
    if (o.edge) m.edge = o.edge;
    m.anim = moves(o, (id) => clipAnimById(id)?.dur, dur);
    return m;
  }

  /** Next clip on the main track. `trans` is the change into the clip after it, and its length is in beats. */
  clip(scene: string, len: number, o: Pic = {}): MediaItem {
    const m = this.pic(scene, this.now, len, o), last = this.p.main[this.p.main.length - 1];
    // a change overlaps two clips, so the later one starts early and is longer by that much: cuts stay on the beat
    const lead = last?.trans ? last.trans.dur : 0;
    m.dur += lead;
    if (m.kf?.scale) m.kf.scale[1].t = m.dur;
    if (o.trans) { const [id, b] = typeof o.trans === 'string' ? [o.trans, 1] : o.trans; m.trans = { id, dur: Math.min(this.sec(b), this.sec(len) * 0.45) }; }
    this.p.main.push(m);
    layoutMain(this.p);
    this.now += len;
    return m;
  }
  /** Background that belongs to the design. */
  back(scene: string, len: number, o: Pic = {}): MediaItem { return this.clip(scene, len, { ...o, slot: null }); }

  private add<T extends LayerItem>(i: T): T {
    const g = i.kind === 'media' ? 'm' : i.kind === 'fx' || i.kind === 'adjust' ? 'f' : 't';
    i.lane = freeLane(this.p.layers.filter((l) => (l.kind === 'media' ? 'm' : l.kind === 'fx' || l.kind === 'adjust' ? 'f' : 't') === g), i.start, i.dur);
    this.p.layers.push(i);
    return i;
  }
  /** Picture in a window: centre and size in fractions of the canvas. */
  win(scene: string, at: number, len: number, [x, y, w, h]: [number, number, number, number], o: Pic = {}): MediaItem {
    const m = this.pic(scene, at, len, { ...o, x, y });
    m.frame = [w, h];
    return this.add(m);
  }
  /** Picture over the whole canvas. */
  over(scene: string, at: number, len: number, o: Pic = {}): MediaItem { return this.add(this.pic(scene, at, len, { slot: null, ...o })); }

  text(text: string, at: number, len: number, look: string, o: Words = {}): TextItem {
    const l = looks.get(look);
    if (!l) throw new Error('no text look ' + look);
    const st: TextStyle = { ...structuredClone(TEXT0), ...structuredClone(l.style), size: o.s ?? 9, width: o.w ?? 0.88, fit: text.split('\n').length };
    if (!l.style.shadow) delete st.shadow;
    if (o.al) st.align = o.al;
    if (o.c) st.fill = { t: 'solid', c: o.c };
    if (o.f) [st.font, st.weight] = o.f;
    if (o.ln) st.line = o.ln;
    if (o.sp !== undefined) st.spacing = o.sp;
    if (o.curve) st.curve = o.curve;
    Object.assign(st, o.st);
    const dur = this.sec(len), i = newText(text, this.sec(at), dur, { style: st, tf: { ...TF0, x: o.x ?? 0, y: o.y ?? 0, rot: o.rot ?? 0, opacity: o.op ?? 1 }, blend: o.blend ?? l.blend });
    i.anim = moves({ in: ['t-fade-in', 0.4], out: ['t-fade-out', 0.3], ...o }, (id) => textAnimById(id)?.dur, dur);
    if (o.kara) i.karaoke = { c: o.kara[0], mode: o.kara[1] };
    return this.add(i);
  }
  /** Words on the lower rim of a card, turned with it. */
  foot(card: MediaItem, text: string, at: number, len: number, look: string, o: Words = {}): TextItem {
    const { w, h } = this.p, u = Math.min(w, h) / 100, d = (card.frame![1] * h + card.edge!.w * u) / 2, a = (card.tf.rot * Math.PI) / 180;
    return this.text(text, at, len, look, { rot: card.tf.rot, x: card.tf.x - (Math.sin(a) * d) / w, y: card.tf.y + (Math.cos(a) * d) / h, ...o });
  }
  stick(id: string, at: number, len: number, o: Stick = {}): StickerItem {
    const dur = this.sec(len), i = newSticker(id, this.sec(at), dur, { tf: { ...TF0, x: o.x ?? 0, y: o.y ?? 0, rot: o.rot ?? 0, opacity: o.op ?? 1, scale: o.s ?? 1 }, text: o.text, color: o.c, blend: o.blend });
    i.anim = moves({ in: ['zoom-in', 0.4], out: ['fade-out', 0.3], ...o }, (a) => clipAnimById(a)?.dur, dur);
    return this.add(i);
  }
  fx(id: string, at: number, len: number, amt = 0.7, o: { all?: boolean; color?: string; a?: number; b?: number; speed?: number } = {}): FxItem {
    return this.add(newFx(id, this.sec(at), this.sec(len), { fx: { id, amt, speed: o.speed ?? 1, color: o.color, a: o.a, b: o.b }, all: o.all || undefined }));
  }
  /** Sound effect. */
  hit(id: string, at: number, vol = 0.8): void {
    const start = Math.max(0, this.sec(at)), dur = Math.max(MIN_DUR, SFX_LEN[id]), a = newAudio('sfx:' + id, id, start, dur, { vol });
    a.lane = 1 + freeLane(this.p.audio.filter((x) => x.lane > 0).map((x) => ({ ...x, lane: x.lane - 1 })), start, dur);
    this.p.audio.push(a);
  }
  /** Closes the video: one colour look over everything, and the music. */
  end(grade?: Act, vol = 0.85): Project {
    const p = this.p, end = duration(p);
    if (grade) {
      const [id, amt] = typeof grade === 'string' ? [grade, 0.8] : grade;
      // the adjustment layer reaches the main track only; the person's pictures in windows carry the look themselves
      for (const l of p.layers) if (l.kind === 'media' && l.slot !== undefined && !l.filter) l.filter = { id, amt };
      this.add(newAdjust(0, end, { filter: { id, amt } }));
    }
    p.audio = p.audio.filter((a) => a.start < end - 0.1).map((a) => ({ ...a, dur: Math.min(a.dur, end - a.start) }));
    p.audio.unshift(newAudio('music:' + this.tune, this.tune, 0, end, { vol, fadeOut: Math.min(1.5, end / 5) }));
    if (Math.abs(mainEnd(p) - end) > 0.02 && p.main.length) for (const l of p.layers) l.dur = Math.min(l.dur, Math.max(0.1, mainEnd(p) - l.start));
    return p;
  }
}

export const TEMPLATES: TemplateDef[] = [];
export interface Setup { r?: Shape; tune: Tune; grade?: Act; vol?: number; bg?: Background }
export function film(cat: string, id: string, name: string, ml: string, o: Setup, f: (m: Film) => void): void {
  let slots = -1;
  const run = () => { const m = new Film(o.tune, o.r ?? '9:16', o.bg); f(m); const p = m.end(o.grade, o.vol); slots = m.slots; return p; };
  const [w, h] = SIZE[o.r ?? '9:16'];
  TEMPLATES.push({ id, name, ml, cat, w, h, get slots() { if (slots < 0) run(); return slots; }, make: run });
}
