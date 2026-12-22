/** A video cut to music by itself. What is shown when follows from the plan alone, so the same clips can be put together again in another way. */
import { clamp, MIN_DUR, newAudio, newMedia, type BeatPlan, type Id, type MediaItem, type Project } from './model';
import { settle } from './ops';

export interface Source { id: Id; dur: number; still: boolean }

/** How the pictures follow each other: transitions in turn, or a movement inside every picture. */
export const JOINS: { id: string; name: string; ml: string; trans: string[]; loop?: string }[] = [
  { id: 'mix', name: 'Mixed', ml: 'പലതരം', trans: ['', 'rush-zoom', '', 'flash', 'whip-bounce', '', 'zoom-out', 'rgb-cut'] },
  { id: 'cut', name: 'Cuts only', ml: 'വെറും മുറി', trans: [''] },
  { id: 'pulse', name: 'Pulse', ml: 'തുടിപ്പ്', trans: [''], loop: 'l-beat' },
  { id: 'zoom', name: 'Zoom', ml: 'സൂം', trans: ['rush-zoom', 'zoom-out', 'punch-in'] },
  { id: 'whip', name: 'Whip', ml: 'വീശൽ', trans: ['whip-bounce', 'swoop', 'whip-corner'] },
  { id: 'flash', name: 'Flash', ml: 'ഫ്ലാഷ്', trans: ['flash', 'exposure'] },
  { id: 'spin', name: 'Spin', ml: 'കറക്കം', trans: ['spin-zoom', 'spin', 'twirl'] },
  { id: 'glitch', name: 'Glitch', ml: 'ഗ്ലിച്ച്', trans: ['rgb-cut', 'blocks', 'static-cut', 'frame-slip'] },
  { id: 'soft', name: 'Soft', ml: 'മൃദുവായി', trans: ['dissolve', 'blur-fade', 'light-blend'] },
];
/** Built-in tracks with a beat that is easy to cut to, best ones first. */
export const BEAT_MUSIC = ['edm', 'melam', 'afro', 'house', 'party', 'hiphop', 'trap', 'claps', 'happy', 'synth', 'vallam', 'nadan', 'mappila', 'onam', 'road', 'theyyam', 'eid', 'epic', 'rise', 'romance', 'lofi'];
/** Beats per picture when they vary: long ones to arrive, then quicker and quicker. */
const VARIED = [4, 4, 2, 2, 2, 2, 1, 1, 1, 1, 4, 2, 2, 1, 1, 2];
const MOVES = ['l-zoom', 'l-pan', 'l-out', 'l-panl'];
export const BEAT_SOUND = 'beat-music';

function dice(seed: number) { let a = (seed * 0x9e3779b1) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** Main clips for a plan. `beats` are the seconds of the music's beats. */
export function beatClips(plan: BeatPlan, src: Source[], beats: number[]): MediaItem[] {
  if (!src.length || beats.length < 3) return [];
  const roll = dice(plan.seed + 1), join = JOINS.find((j) => j.id === plan.join) ?? JOINS[0];
  // short lists come round more than once, long videos show more than one of their moments
  const times = src.map((s) => (s.still ? (src.length < 4 ? 3 : src.length < 9 ? 2 : 1) : clamp(Math.round(s.dur / 4), src.length < 4 ? 2 : 1, src.length < 3 ? 8 : 4)));
  const order: { s: number; k: number }[] = [];
  for (let k = 0; k < Math.max(...times); k++) {
    const turn = src.flatMap((_, s) => (times[s] > k ? [{ s, k }] : []));
    if (plan.seed || k) for (let i = turn.length - 1; i > 0; i--) { const j = Math.floor(roll() * (i + 1)); [turn[i], turn[j]] = [turn[j], turn[i]]; }
    if (turn.length > 1 && order.at(-1)?.s === turn[0].s) turn.push(turn.shift()!);
    order.push(...turn);
  }
  // the seconds at which the picture changes
  const cuts = [0], step = (beats.at(-1)! - beats[0]) / (beats.length - 1), shots: typeof order = [];
  let at = 0;
  for (const [n, o] of order.entries()) {
    const s = src[o.s], want = plan.pace || VARIED[n % VARIED.length], fits = s.still ? want : Math.max(1, Math.min(want, Math.floor((s.dur * 0.98) / step)));
    if (at + fits >= beats.length) break;
    at += fits;
    cuts.push(beats[at]); shots.push(o);
  }
  // the last picture stays until its bar is full
  const more = (4 - (at % 4)) % 4, last = shots.at(-1);
  if (last && more && at + more < beats.length && (src[last.s].still || src[last.s].dur > beats[at + more] - cuts[cuts.length - 2])) cuts[cuts.length - 1] = beats[at + more];
  const len = (n: number) => cuts[n + 1] - cuts[n], trans = shots.map((_, n) => { const id = join.trans[n % join.trans.length]; return id && n < shots.length - 1 ? { id, dur: +Math.min(join.id === 'soft' ? 0.5 : 0.32, Math.min(len(n), len(n + 1)) * 0.45).toFixed(3) } : undefined; });
  return shots.map(({ s, k }, n) => {
    const a = src[s], dur = len(n) + ((trans[n - 1]?.dur ?? 0) + (trans[n]?.dur ?? 0)) / 2, part = a.dur / times[s], speed = a.still || a.dur >= dur ? 1 : Math.max(0.3, a.dur / dur);
    return newMedia(a.id, Math.max(MIN_DUR, dur), {
      fit: 'fill', muted: true, speed, trans: trans[n],
      in: a.still ? 0 : +clamp(part * k + (part - dur) * (plan.seed ? roll() : 0.35), 0, Math.max(0, a.dur - dur * speed)).toFixed(3),
      anim: join.loop ? { loop: { id: join.loop, dur: step } } : a.still ? { loop: { id: MOVES[(n + plan.seed) % MOVES.length], dur } } : undefined,
    });
  });
}

/** Puts a plan into effect. Colours and crops the person gave a clip stay with it, and so does everything on the other tracks. */
export function makeBeat(p: Project, plan: BeatPlan, src: Source[], beats: number[], name: string): Project {
  const look = new Map<Id, Partial<MediaItem>>();
  for (const m of p.main) if (!look.has(m.asset)) look.set(m.asset, { filter: m.filter, adj: m.adj, lut: m.lut, crop: m.crop, fx: m.fx, flicker: m.flicker, steady: m.steady });
  const main = beatClips(plan, src, beats).map((m) => ({ ...m, ...look.get(m.asset) })), n = settle(p, { ...p, main }), end = n.main.length ? n.main.at(-1)!.start + n.main.at(-1)!.dur : 0;
  return { ...n, beat: plan, audio: [{ ...newAudio(plan.music, name, 0, end, { fadeOut: 0.8, beats }), id: BEAT_SOUND }, ...p.audio.filter((a) => a.id !== BEAT_SOUND)] };
}
