/**
 * The mixer. `mix` is a pure function of the project and a time window, used by both live playback and export,
 * so the exported file sounds exactly like the preview.
 */
import { clamp, duration, kfValue, QUIET, srcSpan, srcTime, transDur, type Id, type Keyframe, type Project, type SoundProps } from '../model';
import { assetOf } from '../media/assets';
import { ensurePcm, ensureWork, finish, hold, makers, needsWork, pcmNow, release, repeats, SR, unheard, workNow, type Pcm, type Shape } from './pcm';
import { tap } from './dsp';

export interface Sound extends Shape {
  id: Id; start: number;
  vol: number; fadeIn: number; fadeOut: number;
  /** Crossfade with the neighbouring clip. */
  xIn: number; xOut: number;
  kf?: Keyframe[];
  duck: boolean;
  /** Speech-like sources that other tracks duck under. */
  lead: boolean;
  even: boolean;
}

/** Timelines inside combined clips, by the clip's asset. */
const subs = new Map<Id, Project>();
makers.comp = async (id) => {
  const p = subs.get(id);
  if (!p) throw new Error('missing-file');
  const list = sounds(p), n = mixLength(p), L = new Int16Array(n), R = new Int16Array(n), me = {};
  hold(me, list);
  try {
    await prepareSounds(p);
    for (let at = 0; at < n; at += SR * 2) {
      const k = Math.min(SR * 2, n - at), [l, r] = mix(list, at, k);
      for (let i = 0; i < k; i++) { L[at + i] = l[i] * 32767; R[at + i] = r[i] * 32767; }
      await new Promise((f) => setTimeout(f));
    }
  } finally { release(me); }
  return finish([L, R], SR);
};

/** Every audible thing on the timeline. */
export function sounds(p: Project): Sound[] {
  const out: Sound[] = [];
  const add = (c: Shape & SoundProps & { id: Id; start: number; off?: boolean; sub?: Project; kf?: { vol?: Keyframe[] } }, lead: boolean, xIn = 0, xOut = 0) => {
    if (c.sub) subs.set(c.asset, c.sub);
    if (c.off || c.muted || c.speed > QUIET || (c.vol <= 0 && !c.kf?.vol?.length)) return;
    out.push({
      id: c.id, asset: c.asset, start: c.start, dur: c.dur, in: c.in, speed: c.speed, curve: c.curve, keepPitch: c.keepPitch, voice: c.voice, denoise: c.denoise, clean: c.clean, pitch: c.pitch, eq: c.eq, even: !!c.even,
      vol: c.vol, fadeIn: c.fadeIn ?? 0, fadeOut: c.fadeOut ?? 0, xIn, xOut, kf: c.kf?.vol, duck: !!c.duck, lead: lead && !c.duck,
    });
  };
  p.main.forEach((c, i) => { if (assetOf(c.asset)?.audio) add(c, true, i ? transDur(p.main[i - 1], c) : 0, transDur(c, p.main[i + 1])); });
  for (const l of p.layers) if (l.kind === 'media' && assetOf(l.asset)?.audio) add(l, true);
  for (const a of p.audio) add(a, !a.asset.startsWith('music:') && !a.asset.startsWith('sfx:'));
  return out;
}

export const sameSounds = (a: Sound[], b: Sound[]): boolean => a.length === b.length && a.every((x, i) => { const y = b[i]; return (Object.keys(x) as (keyof Sound)[]).every((k) => x[k] === y[k]); });

const find = (s: Sound): { pcm: Pcm; worked: boolean } | null => {
  if (needsWork(s)) { const w = workNow(s); return w ? { pcm: w, worked: true } : null; }
  const r = pcmNow(s.asset);
  return r ? { pcm: r, worked: false } : null;
};

/**
 * Starts whatever decoding the project still needs, a few at a time. Resolves when all of it is ready. Whoever calls it holds the sounds. `again`: also what
 * could not be read before. That can take as long as reading it, for a film without a sound that this phone knows.
 */
export async function prepareSounds(p: Project, onStep?: (done: number, all: number) => void, again = true): Promise<void> {
  const list = sounds(p), todo = list.filter((s) => again || !unheard(s));
  const all = todo.length;
  let n = 0;
  const one = async () => {
    for (let s = todo.shift(); s; s = todo.shift()) {
      try { if (needsWork(s)) await ensureWork(s, srcSpan(s)); else await ensurePcm(s.asset); } catch { /* silent rather than stuck: the clip simply has no usable sound */ }
      onStep?.(++n, all);
    }
  };
  await Promise.all([one(), one(), one()]);
}
/** Nothing more has to be done for this one: it can be heard, or never will be. */
export const soundReady = (s: Sound): boolean => !!find(s) || unheard(s);
export const soundsReady = (p: Project): boolean => sounds(p).every(soundReady);
/** Names of the files that should be heard in this project, also inside its combined clips, and cannot be. */
export const lostSounds = (p: Project): string[] => [...new Set(sounds(p).flatMap((s) => { const q = s.asset.startsWith('comp:') ? subs.get(s.asset) : null; return unheard(s) ? [assetOf(s.asset)?.name || s.asset] : q ? lostSounds(q) : []; }))];

/** What a sound is multiplied by before its volume. */
const own = (s: Sound, pcm: Pcm) => (pcm.gain ?? 1) * (s.even ? evenGain(pcmNow(s.asset) ?? pcm) : 1);
/** How far to pull a ducked track down at time t. */
function duckAt(leads: Sound[], t: number): number {
  let loud = 0;
  for (const s of leads) {
    if (t < s.start - 0.25 || t > s.start + s.dur + 0.4) continue;
    const f = find(s);
    if (!f) continue;
    for (let d = -0.35; d <= 0.15; d += 0.1) { // looks back for a slow release and slightly ahead so music dips before the words
      const u = t + d - s.start;
      if (u < 0 || u > s.dur) continue;
      const at = f.worked ? u : srcTime(s, u);
      loud = Math.max(loud, (f.pcm.rms[Math.floor(at * 20)] ?? 0) * own(s, f.pcm) * (s.kf?.length ? kfValue(s.kf, u, s.vol) : s.vol)); // as loud as it is heard
    }
  }
  return 1 - 0.72 * clamp((loud - 0.012) / 0.03, 0, 1);
}

function envelope(s: Sound, t: number, leads: Sound[]): number {
  let g = s.kf?.length ? kfValue(s.kf, t, s.vol) : s.vol;
  if (s.fadeIn > 0 && t < s.fadeIn) g *= Math.sin((t / s.fadeIn) * Math.PI * 0.5);
  if (s.fadeOut > 0 && t > s.dur - s.fadeOut) g *= Math.sin((Math.max(0, s.dur - t) / s.fadeOut) * Math.PI * 0.5);
  if (s.xIn > 0 && t < s.xIn) g *= Math.sin((t / s.xIn) * Math.PI * 0.5);
  if (s.xOut > 0 && t > s.dur - s.xOut) g *= Math.sin((Math.max(0, s.dur - t) / s.xOut) * Math.PI * 0.5);
  // a few milliseconds at every edge, so cuts never click
  g *= clamp(t / 0.004, 0, 1) * clamp((s.dur - t) / 0.004, 0, 1);
  if (s.duck && leads.length) g *= duckAt(leads, s.start + t);
  return g;
}

const evens = new WeakMap<Pcm, number>();
/** Brings a recording to the usual loudness of speech and music, measured over its louder parts so pauses do not count. */
export function evenGain(p: Pcm): number {
  let g = evens.get(p);
  if (g === undefined) {
    const mean = (f: number) => { let s = 0, n = 0; for (const v of p.rms) if (v > f) { s += v * v; n++; } return n ? Math.sqrt(s / n) : 0; };
    const all = mean(0.0016), loud = mean(all * 0.32);
    evens.set(p, (g = loud ? clamp(0.13 / loud, 0.12, 9) : 1));
  }
  return g;
}

/** Mixes `n` samples starting at sample `from`. */
export function mix(list: Sound[], from: number, n: number): [Float32Array, Float32Array] {
  const L = new Float32Array(n), R = new Float32Array(n);
  const leads = list.filter((s) => s.lead);
  const STEP = 240; // gain is worked out every 5 ms and joined with straight lines
  for (const s of list) {
    const a = Math.max(0, Math.ceil(s.start * SR) - from), b = Math.min(n, Math.floor((s.start + s.dur) * SR) - from);
    if (b <= a) continue;
    const f = find(s);
    if (!f) continue;
    const { ch, sr } = f.pcm, l = ch[0], r = ch[1] ?? ch[0];
    const base = from / SR - s.start;
    const k0 = own(s, f.pcm);
    const direct = sr === SR && (f.worked || (s.speed === 1 && !s.curve?.length));
    const off = direct ? Math.round((base + (f.worked ? 0 : s.in)) * SR) : 0, again = direct && !f.worked && repeats(s.asset);
    for (let i = a; i < b; i += STEP) {
      const e = Math.min(b, i + STEP), g0 = k0 * envelope(s, base + i / SR, leads), g1 = k0 * envelope(s, base + e / SR, leads);
      if (g0 <= 0 && g1 <= 0) continue;
      const k = (g1 - g0) / (e - i);
      if (again) for (let j = i; j < e; j++) { const g = (g0 + k * (j - i)) / 32768, x = (off + j) % l.length; L[j] += l[x] * g; R[j] += r[x] * g; }
      else if (direct) for (let j = i; j < e; j++) { const g = (g0 + k * (j - i)) / 32768; L[j] += (l[off + j] ?? 0) * g; R[j] += (r[off + j] ?? 0) * g; }
      else {
        const at = (t: number) => (f.worked ? t : srcTime(s, t)) * sr;
        const p0 = at(base + i / SR), p1 = at(base + e / SR), dp = (p1 - p0) / (e - i);
        const lf = l as unknown as Float32Array, rf = r as unknown as Float32Array;
        for (let j = i; j < e; j++) { const g = (g0 + k * (j - i)) / 32768, x = p0 + dp * (j - i); L[j] += tap(lf, x) * g; R[j] += r === l ? tap(lf, x) * g : tap(rf, x) * g; }
      }
    }
  }
  // soft ceiling instead of harsh clipping when many tracks add up
  for (const c of [L, R]) for (let i = 0; i < n; i++) { const v = c[i], m = Math.abs(v); if (m > 0.8) c[i] = Math.sign(v) * (0.8 + 0.19 * Math.tanh((m - 0.8) / 0.35)); }
  return [L, R];
}

export const mixLength = (p: Project) => Math.round(duration(p) * SR);
