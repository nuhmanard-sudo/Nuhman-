/**
 * A tiny sequencer. A track is written as short lines of text (chords, tunes, drum steps) and played by the instruments in ../tuned and ../drums.
 * Everything goes round: notes, reverb and echoes that ring past the last bar are added to the first, so the loop has no seam.
 * Beat 1 of bar 1 is always at sample 0 and the tempo never changes, because video templates cut on these beats.
 */
import type { MusicDef, Stereo } from '../types';
import { add, clamp, coarse, db, echo, finish, hp, loudness, lp, midi, plate, put, rng, stereo, type Buf, type Mod, type Room, type Sound } from '../synth';
import type { Inst, Line } from '../tuned';

/** A note: start and length in beats, pitch as a MIDI number, strength 0..1. `lag` is a delay in seconds, for strums. */
export interface N { t: number; d: number; m: number; v: number; slide?: boolean; shake?: number; lag?: number }
export interface Chord { t: number; d: number; bass: number; root: number; tones: number[] }

const BLOCK = 2048;
/** Beats made of thirds do not add up exactly, so "on the beat" allows a little room. */
const onBeat = (t: number, of = 1): boolean => Math.abs(t / of - Math.round(t / of)) < 1e-3;

export const MAJOR = [0, 2, 4, 5, 7, 9, 11], MINOR = [0, 2, 3, 5, 7, 8, 10], DORIAN = [0, 2, 3, 5, 7, 9, 10], MIXO = [0, 2, 4, 5, 7, 9, 10], LYDIAN = [0, 2, 4, 6, 7, 9, 11];
export const HARMONIC = [0, 2, 3, 5, 7, 8, 11], HIJAZ = [0, 1, 4, 5, 7, 8, 10], MAYA = [0, 1, 4, 5, 7, 8, 11];

/**
 * Reads a tune, one word per step. 1-7 are steps of the scale; ' and , move an octave; # and b a semitone; - holds, . rests.
 * ~ slides in from the note before, ^ is an accent, * shakes the note, ! cuts it short. [1 2 3] squeezes notes into one step.
 */
export function tune(root: number, scale: number[], step: number, text: string, at = 0): N[] {
  const out: N[] = [];
  let t = at;
  spy.text?.('tune', text, step);
  const word = (w: string, d: number): void => {
    if (w === '-') { if (out.length) out[out.length - 1].d += d; } else if (w !== '.') {
      const m = /^([~^]*)([#b]?)([1-9])([',]*)([*!]*)$/.exec(w);
      if (!m) throw new Error(`tune: ${w}`);
      const [, pre, acc, deg, oct, end] = m, k = +deg - 1, up = [...oct].reduce((n, c) => n + (c === "'" ? 1 : -1), Math.floor(k / scale.length));
      out.push({ t, d: end.includes('!') ? d * 0.45 : d, m: root + scale[k % scale.length] + 12 * up + (acc === '#' ? 1 : acc === 'b' ? -1 : 0), v: pre.includes('^') ? 1 : 0.8, slide: pre.includes('~') || undefined, shake: end.includes('*') ? 0.8 : undefined });
    }
    t += d;
  };
  for (const w of text.match(/\[[^\]]*\]|[^\s|]+/g) ?? []) if (w[0] === '[') { const g = w.slice(1, -1).trim().split(/\s+/); g.forEach((x) => word(x, step / g.length)); } else word(w, step);
  return out;
}

const PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const pc = (s: string): number => (PC[s[0]] + (s[1] === '#' ? 1 : s[1] === 'b' ? 11 : 0)) % 12;
const KIND: Record<string, number[]> = {
  '': [0, 4, 7], m: [0, 3, 7], 5: [0, 7, 12], 6: [0, 4, 7, 9], m6: [0, 3, 7, 9], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], mmaj7: [0, 3, 7, 11],
  9: [0, 4, 7, 10, 14], m9: [0, 3, 7, 10, 14], maj9: [0, 4, 7, 11, 14], add9: [0, 4, 7, 14], madd9: [0, 3, 7, 14], 13: [0, 4, 10, 14, 21], '7b9': [0, 4, 7, 10, 13], m11: [0, 3, 7, 10, 17],
  sus4: [0, 5, 7], sus2: [0, 2, 7], '7sus4': [0, 5, 7, 10], '9sus4': [0, 5, 7, 10, 14], dim: [0, 3, 6], dim7: [0, 3, 6, 9], m7b5: [0, 3, 6, 10], aug: [0, 4, 8],
};
/** Chord notes packed around `mid`, so that one chord moves to the next in small steps. The bass already plays the root, so that is among the first to go. */
export function voicing(c: Chord, mid: number, n: number): number[] {
  let t = c.tones;
  for (const drop of t.includes(11) ? [0, 7] : [7, 0]) if (t.length > n) t = t.filter((x) => x !== drop);
  const v = t.slice(0, n).map((x) => { const p = c.root + x - (mid - 6); return mid - 6 + (((p % 12) + 12) % 12); }).sort((a, b) => a - b), len = v.length;
  // A root right above its major seventh sounds sour, so the root goes to the bottom.
  if (t.includes(11) && t.includes(0)) { const i = v.findIndex((m) => (m - c.root) % 12 === 0); v.unshift(v.splice(i, 1)[0] - (i ? 12 : 0)); }
  while (v.length < n) v.push(v[v.length - len] + 12);
  return v;
}

/** Runs an instrument at half rate. It loses only what is above 9 kHz and costs half as much. */
export const half = (inst: Inst): Inst => (sr, f, sec, v, take) => coarse(sr, 2, (low) => inst(low, f, sec, v, take));

/** Every part is first brought to the same loudness, judged by its first note at full strength. So `g` compares directly: 1 is a lead, 0.5 is 6 dB below it. */
const level = (z: Sound, sr: number, v = 1): number => db(-14 - loudness(z, sr)) * v;

export interface Opt {
  /** Level, place, and how much goes to the reverb and to the echo. */
  g?: number; pan?: number; wet?: number; echo?: number;
  /** How strongly the pump (see `pump`) turns it down. */
  duck?: number;
  /** Bars in which it plays: from, to, from, to... The first bar is 0. */
  on?: number[];
  /** Level by bar, for swells. */
  dyn?: (bar: number) => number;
  /** Most a note comes late, in seconds, and how many versions of each note there are. */
  late?: number; takes?: number;
  /** Fixed low and high cut, and a low-pass that moves with the bars. */
  hp?: number; lp?: number; cut?: (bar: number) => number; res?: number;
  oct?: number;
  /** Lets every note sound for this many seconds, whatever its length: bells, bars, harp. */
  ring?: number;
  fx?: (y: Stereo) => unknown;
}
export interface Steps extends Opt { /** Beats per step. */ step?: number; mid?: number; n?: number; strum?: number; /** Longest note in beats. */ len?: number; low?: number }
export interface Style { beats?: number; swing?: number; unit?: number; seed?: number; room?: Room; delay?: [beats: number, feedback: number, damp?: number]; loud?: number; glue?: number }
export type Row = [steps: string, hit: (sr: number, v: number, take: number) => Sound, g?: number, pan?: number, wet?: number];

/** Set by tests to see what is written, what is played and how loud each part is. */
export const spy: { text?: (kind: string, text: string, step: number) => void; note?: (kind: string, n: N) => void; chords?: (c: Chord[]) => void; part?: (y: Stereo, g: number) => void } = {};

export class Song {
  /** Seconds in a beat, beats in all, samples in all. */
  readonly beat: number; readonly total: number; readonly size: number;
  private dry: Stereo; private wet: Buf; private tap: Stereo | null = null; private dip: Float32Array | null = null; private r: () => number;
  /** The page a part is drawn on, and which stretches of it have been used. */
  private page: Stereo; private used: Uint8Array;
  /** Sounds made so far, by the instrument that made them, so that parts can share them. */
  private bank = new Map<unknown, Map<string, Sound>>();

  constructor(readonly sr: number, readonly bpm: number, readonly bars: number, readonly o: Style) {
    this.beat = 60 / bpm; this.total = bars * (o.beats ?? 4);
    const sec = this.total * this.beat;
    this.dry = stereo(sr, sec); this.page = stereo(sr, sec); this.wet = new Float32Array(this.dry[0].length); this.size = this.wet.length; this.used = new Uint8Array(Math.ceil(this.size / BLOCK)); this.r = rng(o.seed ?? 1);
  }
  get bar(): number { return this.o.beats ?? 4; }

  /** Beats to seconds, with swing: every second step of `unit` beats comes late by that share of a step. */
  private sec(t: number): number { const { swing = 0, unit = 0.5 } = this.o, k = t / unit, r = Math.round(k); return (t + (swing && Math.abs(k - r) < 0.01 && r & 1 ? swing * unit : 0)) * this.beat; }
  private plays(t: number, on?: number[]): boolean { if (!on) return true; const b = (t + 1e-6) / this.bar; for (let i = 0; i < on.length; i += 2) if (b >= on[i] && b < on[i + 1]) return true; return false; }

  /** Chords for the whole track: `C Am7/G F:2 G:2`, a bar each unless a length in beats follows. Repeats until the end. */
  chords(text: string): Chord[] {
    const one: Chord[] = [], out: Chord[] = [];
    let t = 0;
    spy.text?.('chords', text, this.bar);
    for (const w of text.match(/[^\s|]+/g) ?? []) {
      const m = /^([A-G][#b]?)([^/:]*)(?:\/([A-G][#b]?))?(?::([\d.]+))?$/.exec(w), tones = m && KIND[m[2]];
      if (!m || !tones) throw new Error(`chord: ${w}`);
      const d = m[4] ? +m[4] : this.bar;
      one.push({ t, d, root: pc(m[1]), bass: pc(m[3] ?? m[1]), tones }); t += d;
    }
    for (let k = 0; k < this.total - 1e-6; k += t) for (const c of one) if (k + c.t < this.total - 1e-6) out.push({ ...c, t: k + c.t });
    spy.chords?.(out);
    return out;
  }
  private at(c: Chord[], t: number): number { let i = c.length - 1; while (i > 0 && c[i].t > t + 1e-6) i--; return i; }

  /** Spreads a line of steps over the track. Returns [beat, length, character]. */
  private steps(text: string, step: number): [number, number, string][] {
    spy.text?.('steps', text, step);
    const s = text.replace(/[\s|]/g, ''), out: [number, number, string][] = [];
    for (let i = 0; i * step < this.total - 1e-6; i++) { const c = s[i % s.length]; if (c === '-') { if (out.length) out[out.length - 1][1] += step; } else if (c !== '.') out.push([i * step, step, c]); }
    return out;
  }

  /** Draws one part on a clean page, treats it, and adds it to the mix, the reverb and the echo. Only the stretches that were drawn on are touched. */
  private part(o: Opt, draw: (lay: (z: Sound, sec: number, g: number) => void) => void): this {
    const { page: y, used, sr, size: n } = this, pan = o.pan ?? 0;
    draw((z, sec, g) => {
      const at = Math.round(sec * sr), len = z instanceof Float32Array ? z.length : z[0].length, b = used.length;
      for (let k = Math.floor(at / BLOCK), e = Math.floor((at + len) / BLOCK) + 1; k <= e; k++) used[k % b] = 1;
      // Going round the end of the loop, the first stretch is only partly covered by the last one.
      if (at + len > n) used[0] = used[Math.min(b - 1, Math.floor(((at + len) % n) / BLOCK))] = 1;
      add(y, z, at, g, pan, true);
    });
    if (o.fx || o.cut) {
      // The filter hears the end of the loop before the start, so it does not jump at the joint.
      const m = Math.round(sr * 0.2), z = y.map((c) => { const e = new Float32Array(n + m); e.set(c.subarray(n - m)); e.set(c, m); return e; }) as Stereo, len = this.bar * this.beat;
      if (o.cut) { const f = o.cut, all = this.bars; lp(z, sr, (t) => f((((t - 0.2) / len) + all) % all), o.res ?? 0.7); }
      o.fx?.(z);
      y[0].set(z[0].subarray(m)); y[1].set(z[1].subarray(m)); used.fill(1);
    }
    const g = o.g ?? 1, w = (g * (o.wet ?? 0.15)) / 2, e = (g * (o.echo ?? 0)) / 2, [l, r] = y, [L, R] = this.dry, W = this.wet, q = o.duck ? this.dip : null, duck = o.duck ?? 0;
    if (e) this.tap ??= [new Float32Array((n >> 1) + 1), new Float32Array((n >> 1) + 1)];
    const tap = this.tap;
    spy.part?.(y, g);
    for (let b = 0; b < used.length; b++) if (used[b]) {
      const from = b * BLOCK, to = Math.min(n, from + BLOCK);
      if (q) for (let i = from; i < to; i++) { const k = 1 - duck * q[i >> 4]; l[i] *= k; r[i] *= k; }
      used[b] = 0;
      for (let i = from; i < to; i++) { const a = l[i], c = r[i]; L[i] += a * g; R[i] += c * g; W[i] += (a + c) * w; }
      if (e && tap) { const [A, B] = tap; for (let i = from; i < to; i++) { A[i >> 1] += l[i] * e; B[i >> 1] += r[i] * e; } }
      l.fill(0, from, to); r.fill(0, from, to);
    }
    return this;
  }
  private shelf(inst: unknown): Map<string, Sound> { let m = this.bank.get(inst); if (!m) this.bank.set(inst, (m = new Map())); return m; }

  /** Plays notes on an instrument. Notes and chords that come again are made once. */
  play(inst: Inst, notes: N[], o: Opt = {}, kind = 'play'): this {
    const { sr } = this, made = this.shelf(inst), late = o.late ?? 0.005, takes = o.takes ?? 2, key = `${o.oct ?? 0} ${o.hp ?? ''} ${o.lp ?? ''}`;
    let k = 0;
    return this.part(o, (lay) => {
      for (let i = 0, e = 0, hit = 0; i < notes.length; i = e, hit++) {
        const x = notes[i];
        for (e = i + 1; e < notes.length && notes[e].t === x.t && notes[e].d === x.d;) e++;
        if (!this.plays(x.t, o.on)) continue;
        const v = clamp(x.v * (0.94 + 0.12 * this.r()), 0.2, 1), tone = v < 0.45 ? 0.4 : v < 0.65 ? 0.6 : v < 0.85 ? 0.8 : 1, sec = o.ring ?? Math.max(0.04, Math.round((this.sec(x.t + x.d) - this.sec(x.t)) * 50) / 50), take = 1 + (hit % takes);
        const one = (m: number): Sound => {
          const id = `${m} ${sec} ${tone} ${take} ${key}`;
          let z = made.get(id);
          if (!z) { z = inst(sr, midi(m + 12 * (o.oct ?? 0)), sec, tone, take); if (o.hp) hp(z, sr, o.hp); if (o.lp) lp(z, sr, o.lp); made.set(id, z); }
          k ||= level(z, sr, 0.45 + 0.55 * tone);
          return z;
        };
        const all = notes.slice(i, e), name = all.map((c) => `${c.m} ${(c.lag ?? 0).toFixed(4)}`).join() + ` ${sec} ${tone} ${take} ${key}`;
        let z = all.length > 1 ? made.get(name) : one(x.m);
        if (!z) {
          const list = all.map((c) => [one(c.m), Math.round((c.lag ?? 0) * sr)] as const), len = Math.max(...list.map(([s, d]) => (s instanceof Float32Array ? s : s[0]).length + d));
          if (list.every(([s]) => s instanceof Float32Array)) { const y = new Float32Array(len); for (const [s, d] of list) put(y, s as Buf, d); z = y; } else { const y: Stereo = [new Float32Array(len), new Float32Array(len)]; for (const [s, d] of list) add(y, s, d, s instanceof Float32Array ? Math.SQRT2 : 1); z = y; }
          made.set(name, z);
        }
        for (const c of all) spy.note?.(kind, c);
        const dyn = o.dyn ? o.dyn(x.t / this.bar) : 1;
        if (dyn > 0.001) lay(z, this.sec(x.t) + (x.t ? late * this.r() : 0) + (all.length > 1 ? 0 : (x.lag ?? 0)), (dyn * k * (0.45 + 0.55 * v)) / (0.45 + 0.55 * tone));
      }
    });
  }
  /** Plays a tune on an instrument that joins its notes. It breathes where there is a gap. */
  line(inst: Line, notes: N[], o: Opt = {}): this {
    const { sr } = this, made = this.shelf(inst), runs: N[][] = [];
    for (const x of notes) if (this.plays(x.t, o.on)) { spy.note?.('line', x); const p = runs[runs.length - 1], q = p?.[p.length - 1]; if (q && x.t - q.t - q.d < 0.6) p.push(x); else runs.push([x]); }
    let k = 0;
    return this.part(o, (lay) => {
      for (const run of runs) {
        const t0 = this.sec(run[0].t), list = run.map((x) => ({ t: this.sec(x.t) - t0, d: x.d * this.beat, m: x.m + 12 * (o.oct ?? 0), v: x.v, slide: x.slide, shake: x.shake })), id = JSON.stringify([list, o.hp, o.lp]);
        let z = made.get(id);
        if (!z) { z = inst(sr, list); if (o.hp) hp(z, sr, o.hp); if (o.lp) lp(z, sr, o.lp); made.set(id, z); }
        k ||= level(z, sr);
        lay(z, t0, (o.dyn ? o.dyn(run[0].t / this.bar) : 1) * k);
      }
    });
  }
  /** Chords in a rhythm. Digits are strengths. Stronger strums go down, weaker ones up. */
  comp(inst: Inst, c: Chord[], text: string, o: Steps = {}): this {
    const { step = 0.5, mid = 60, n = 3, strum = 0, len = 99 } = o;
    return this.play(inst, this.steps(text, step).flatMap(([t, d, ch]) => { const k = c[this.at(c, t)], v = voicing(k, mid, n), hit = +ch / 9; return v.map((m, i): N => ({ t, d: Math.min(d, len, k.t + k.d - t), m, v: hit * (i === v.length - 1 ? 1 : 0.92), lag: strum * (hit > 0.7 ? i : v.length - 1 - i) })); }), { ...o, g: (o.g ?? 1) / Math.sqrt(n) }, 'comp');
  }
  /** One long chord for each change. */
  pad(inst: Inst, c: Chord[], o: Steps = {}): this { const { mid = 60, n = 3 } = o; return this.play(inst, c.flatMap((k) => voicing(k, mid, n).map((m): N => ({ t: k.t, d: k.d, m, v: 0.7 }))), { late: 0, takes: 1, ...o, g: (o.g ?? 1) / Math.sqrt(n) }, 'comp'); }
  /** Broken chords. Digits pick a note of the chord, counted from the bottom and going on into the next octave. With `ring` the notes sound on, but only until the chord changes. */
  arp(inst: Inst, c: Chord[], text: string, o: Steps = {}): this {
    const { step = 0.5, mid = 60, n = 3, len, ring = 0, ...rest } = o;
    return this.play(inst, this.steps(text, step).map(([t, d, ch], i): N => { const h = c[this.at(c, t)], v = voicing(h, mid, n), k = parseInt(ch, 36); return { t, d: len ?? Math.max(d, Math.min(ring / this.beat, h.t + h.d - t)), m: v[k % n] + 12 * Math.floor(k / n), v: onBeat(t) ? 0.85 : 0.68 + 0.08 * (i % 2) }; }), rest, 'arp');
  }
  /** Bass: R root (r softly), 3 5 7 of the chord, 8 the octave, n and w lead to the next root from a half or a whole step below. */
  bass(inst: Inst, c: Chord[], text: string, o: Steps = {}): this {
    const { step = 0.5, low = 28, len = 99 } = o, home = (p: number): number => low + ((((p - low) % 12) + 12) % 12);
    return this.play(inst, this.steps(text, step).map(([t, d, ch]): N => {
      const i = this.at(c, t), k = c[i], b = home(k.bass), next = home(c[(i + 1) % c.length].bass), third = k.tones.find((x) => x === 3 || x === 4) ?? 7, sev = k.tones.find((x) => x === 10 || x === 11) ?? 10, fifth = k.tones.find((x) => x > 5 && x < 9) ?? 7;
      const m = ch === '5' ? home(k.root) + fifth : ch === '3' ? home(k.root) + third : ch === '7' ? home(k.root) + sev : ch === '8' ? b + 12 : ch === 'n' ? next - 1 : ch === 'w' ? next - 2 : b;
      return { t, d: Math.min(d, len), m, v: ch === 'r' ? 0.5 : onBeat(t, this.bar) ? 0.95 : 0.82 };
    }), { late: 0.002, ...o }, 'bass');
  }
  /** Drum steps. Digits are strengths; a, b and c are 2, 3 and 4 quick strokes in one step. */
  drums(rows: Row[], o: Steps = {}): this {
    const { step = 0.25, takes = 3, late = 0.003 } = o, { sr } = this;
    for (const [text, hit, g = 1, pan = 0, wet = 0.08] of rows) {
      const made = this.shelf(hit);
      let u = 0;
      this.part({ ...o, g: g * (o.g ?? 1), pan, wet }, (lay) => this.steps(text, step).forEach(([t, d, ch], i) => {
        if (!this.plays(t, o.on)) return;
        const roll = 'abc'.indexOf(ch) + 2, many = roll > 1 ? roll : 1, v = many > 1 ? 0.7 : +ch / 9, dyn = o.dyn ? o.dyn(t / this.bar) : 1;
        for (let k = 0; k < many; k++) {
          const s = many > 1 ? v * (0.75 + (0.35 * k) / many) : v, tone = s < 0.5 ? 0.45 : s < 0.8 ? 0.72 : 1, id = `${tone} ${1 + ((i + k) % takes)} ${o.hp ?? ''} ${o.lp ?? ''}`;
          let z = made.get(id);
          if (!z) { z = hit(sr, tone, 1 + ((i + k) % takes)); if (o.hp) hp(z, sr, o.hp); if (o.lp) lp(z, sr, o.lp); made.set(id, z); }
          u ||= level(z, sr);
          if (dyn > 0.001) lay(z, this.sec(t) + (d / many) * k * this.beat + (k === 0 && !onBeat(t) ? late * this.r() : 0), s * dyn * u);
        }
      }));
    }
    return this;
  }
  /** Turns down the parts that have `duck` each time the kick plays, so the beat breathes. */
  pump(text: string, depth = 0.7, tau = 0.13, on?: number[], step = 0.25): this {
    const q = (this.dip = new Float32Array((this.size >> 4) + 2)), k = 16 / this.sr, L = q.length;
    for (const [t] of this.steps(text, step)) if (this.plays(t, on)) { const a = Math.round((t * this.beat) / k); for (let i = 0; i * k < tau * 5; i++) { const j = (a + i) % L; q[j] = Math.max(q[j], depth * Math.min(1, (i * k) / 0.003) * Math.exp(-Math.max(0, i * k - 0.03) / tau)); } }
    return this;
  }
  /** Adds a finished sound at a bar: rain, a riser, a swell. It may be longer than the track. */
  put(x: Sound, bar = 0, o: Opt = {}): this { const k = level(x, this.sr); return this.part(o, (lay) => lay(x, bar * this.bar * this.beat, k)); }
  /** A sound that fills the whole loop. */
  bed(make: (sr: number, sec: number) => Sound, o: Opt = {}): this { return this.put(make(this.sr, this.total * this.beat), 0, { wet: 0, ...o }); }

  done(): Stereo {
    const { sr, o, dry, wet, size: n } = this, half = new Float32Array((n >> 1) + 1);
    // Echo and reverb run at half rate. Nothing above 9 kHz is left in them anyway, and they cost half as much.
    for (let i = 0, j = 0; i < n; i += 2, j++) half[j] = 0.5 * wet[i] + 0.25 * (wet[i ? i - 1 : n - 1] + wet[i + 1 < n ? i + 1 : 0]);
    const back = coarse(sr, 2, (low) => {
      let e: Stereo | null = null;
      if (this.tap) { const [b, fb, damp] = o.delay ?? [0.75, 0.35]; e = echo(this.tap, low, b * this.beat, fb, { damp: damp ?? 3200 }); for (let i = 0; i < e[0].length; i++) half[i % half.length] += (e[0][i] + e[1][i]) * 0.12; }
      const y = plate(half, low, { t60: 1.6, damp: 5200, low: 180, pre: 0.018, ...o.room });
      if (!e) return y;
      const z: Stereo = [new Float32Array(Math.max(y[0].length, e[0].length)), new Float32Array(Math.max(y[0].length, e[0].length))];
      return add(add(z, y), e);
    });
    add(dry, back, 0, 1, 0, true);
    return finish(dry, sr, { loud: o.loud ?? -15, win: 3, loop: 'beat', dense: o.glue ?? 1.3, squash: 4, fout: 0.002 }) as Stereo;
  }
}
/** A steady value that rises from a to b between two bars, for `dyn` and `cut`. */
export const ramp = (a: number, b: number, from: number, to: number) => (bar: number): number => a * (b / a) ** clamp((bar - from) / (to - from), 0, 1);
export type { Mod };

/** Collects the tracks of one file. */
export function album() {
  const list: MusicDef[] = [];
  return {
    list,
    song: (id: string, name: string, ml: string, cat: string, bpm: number, bars: number, style: Style, write: (s: Song) => unknown): void => {
      list.push({ id, name, ml, cat, bpm, dur: (bars * (style.beats ?? 4) * 60) / bpm, gen: (sr) => { const s = new Song(sr, bpm, bars, style); write(s); return s.done(); } });
    },
  };
}
