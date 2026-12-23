/**
 * The film that "Test this phone" makes, and what has to be in it. It is cut from a clip that says of itself what it shows (tools/trial-clip.mjs): along its top edge 8 fields
 * give the number of the picture, the first one counting 1, the next 2, then 4 (white means yes), below them the opposite, and below those the colours of COLOURS. A beep starts with
 * every second of the clip.
 */
import { TRANSITIONS } from '@/data';
import { layoutMain, newAudio, newFx, newMedia, newProject, newText, TEXT0, transDur, type Project } from '@/engine/model';

export const COLOURS = ['#c53030', '#2f855a', '#2b6cb0', '#d69e2e', '#c98f6b', '#808080', '#6b46c1', '#f4f1ea'];
export const FPS = 30;
const PIECE = 4, SOFT = 0.5;
/**
 * The filters of the film. Under these, white and black stay about 100 of 255 apart, so the number of a picture is read safely. Not every filter is like that:
 * "solar" makes the two nearly alike, and "invert" turns the number into another one.
 */
export const MILD = ['fresh', 'daylight', 'vivid', 'crisp', 'morning', 'monsoon', 'backwater', 'kasavu', 'tharavadu', 'teahills', 'sandhya', 'sadya', 'beach', 'pooram', 'honey', 'bronze', 'studio', 'tealorange', 'noirblue', 'desert', 'bleach', 'chrome', 'calendar', 'bw'];

/** Pieces from all over the clip, with filters and transitions, words, effects and music. */
export function testFilm(clip: string, secs: number): Project {
  const p = newProject({ w: 1080, h: 1920 }), n = Math.round(secs / PIECE);
  for (let i = 0; i < n; i++) {
    const soft = i % 3 === 1 && i < n - 1, at = i * PIECE;
    p.main.push(newMedia(clip, PIECE + (soft ? SOFT : 0), {
      in: [0, 2.5, 1, 3.5, 0.5, 3][i % 6], fit: 'fill', filter: i % 2 ? { id: MILD[(i >> 1) % MILD.length], amt: 1 } : undefined, trans: soft ? { id: TRANSITIONS[i % TRANSITIONS.length].id, dur: SOFT } : undefined,
    }));
    p.layers.push(newText('എന്റെ കേരളം', at + 0.4, 3.2, { style: { ...structuredClone(TEXT0), size: 15 }, tf: { x: 0, y: 0.3, scale: 1, rot: 0, opacity: 1 }, anim: { in: { id: 't-wpop-in', dur: 0.8 } } }));
    // not at full strength: a vignette makes the corners black, and then the number of the picture cannot be read there
    if (i % 4 === 3) { const id = ['film-grain', 'light-leak', 'bokeh', 'vignette'][(i >> 2) % 4]; p.layers.push(newFx(id, at, PIECE, { lane: 1, fx: { id, amt: 0.6, speed: 1 } })); }
  }
  p.audio.push(newAudio('music:onam', '', 0, secs, { vol: 0.12 }));
  layoutMain(p);
  return p;
}

/** Takes at most `n` of them, from everywhere. */
export const some = <T,>(l: T[], n: number) => (l.length <= n ? l : Array.from({ length: n }, (_, i) => l[Math.floor((i * l.length) / n)]));
/** Every piece of the clip while no other is mixed with it: from when to when. */
const alone = (p: Project) => p.main.map((m, i) => ({ m, from: m.start + (i ? transDur(p.main[i - 1], m) : 0), to: m.start + m.dur - transDur(m, p.main[i + 1]) }));

/** The first and the last picture of every piece: which one of the film that is, and which one of the clip has to be there. `plain`: in its own colours. */
export const picturesIn = (p: Project) => alone(p).flatMap(({ m, from, to }) => [Math.round(from * FPS), Math.round(to * FPS) - 1].map((i) => ({
  i, want: Math.round((m.in + i / FPS - m.start) * FPS), plain: !m.filter && !p.layers.some((l) => l.kind === 'fx' && l.start < (i + 1) / FPS && l.start + l.dur > i / FPS),
})));
/** When it has to beep. */
export const beepsIn = (p: Project) => alone(p).flatMap(({ m, from, to }) => { const l: number[] = []; for (let s = Math.ceil(m.in + from - m.start - 1e-6); s + 0.1 < m.in + to - m.start; s++) l.push(m.start + s - m.in); return l; });

/** What stands along the top edge of a picture, of which the upper eighth was drawn 64 points wide and 24 high: its number, or null when that cannot be read, and the eight colours. */
export function strip(d: ArrayLike<number>): { n: number | null; tones: number[][] } {
  const field = (x: number, y: number) => { const s = [0, 0, 0]; for (let b = 2; b < 6; b++) for (let a = 2; a < 6; a++) for (let c = 0; c < 3; c++) s[c] += d[((y * 8 + b) * 64 + x * 8 + a) * 4 + c] / 16; return s; };
  let n: number | null = 0;
  for (let x = 0; x < 8 && n !== null; x++) { const [a, b] = [0, 1].map((y) => field(x, y).reduce((s, v) => s + v, 0) / 3); if (Math.abs(a - b) < 24) n = null; else if (a > b) n += 2 ** x; }
  return { n, tones: COLOURS.map((_, x) => field(x, 2)) };
}
/** How far those colours are from what they should be, at most. */
export const offBy = (tones: number[][]) => Math.max(...tones.flatMap((t, i) => t.map((y, j) => Math.abs(y - parseInt(COLOURS[i].slice(1 + j * 2, 3 + j * 2), 16)))));
