/**
 * A sheet beside the picture, for words that Safari draws wrongly. Written in several colours, only the first letter of a word is there (seen with iOS 26.5). And the outline of every letter
 * throws a light or a shadow of its own there, which adds up to twice as much where wide ones lie over each other. Chrome does both right, and faster without a sheet.
 */
import { clusters } from '@/ml/script';
import { fontVersion, plain } from './fonts';

type Ctx = CanvasRenderingContext2D;
export type Put = (s: string, x: number, y: number) => void;

export const beside = () => !/Chrome\/\d/.test(navigator.userAgent);
/**
 * The size of a canvas, and what to draw on it with, when its picture goes straight on to the graphics chip. In Chrome a small one is drawn by the processor: it is done at once, and the chip has no second
 * drawing to keep in step with the film's. On the simulated Android 16 phone the chip stood still for good over that, mostly at the stickers.
 */
export function easel(cv: HTMLCanvasElement, w: number, h: number, small = w * h < SMALL): Ctx {
  cv.width = w; cv.height = h;
  return cv.getContext('2d', { willReadFrequently: small && !beside() })!;
}
/** In dots. */
export const SMALL = 1e5;
/** What letters are written in before their colours are laid over them: some browsers make letters a little thinner or wider when they are light or dark, and take the middle for several colours. */
export const GREY = '#7f807f';

let paper: Ctx | undefined;
/** What `draw` puts on an empty sheet. It is there until the next one is asked for. */
export function sheet(w: number, h: number, draw: (c: Ctx) => void): HTMLCanvasElement {
  const c = (paper ??= document.createElement('canvas').getContext('2d')!), e = c.canvas;
  if (e.width < w || e.height < h) { e.width = Math.max(e.width, w); e.height = Math.max(e.height, h); } else c.clearRect(0, 0, e.width, e.height); // all of it: in Safari what lies beside the part that is taken throws its light as well
  c.save(); draw(c); c.restore();
  return e;
}
/** Gives back the room of a large one. */
export function putAway() { const e = paper?.canvas; if (e && e.width * e.height > 2e6) e.width = e.height = 1; }

/** Lays `style` over what is drawn already, within the canvas's present clip. */
export function lay(c: Ctx, style: CanvasGradient, x: number, y: number, w: number, h: number) { c.globalCompositeOperation = 'source-atop'; c.fillStyle = style; c.fillRect(x, y, w, h); c.globalCompositeOperation = 'source-over'; }

const EMOJI = /\p{Emoji_Presentation}|\u20E3/u, EITHER = /\p{Extended_Pictographic}/u;
/** The fonts with colours of their own, where they stand first and so write the words. */
const INK = /^[^,]*\bk-(?:nupuram-color|blaka-ink|reem-kufi-ink|(aref-ruqaa-ink))\b/;
const known = new Map<string, boolean>();
let small: Ctx | undefined;
/** Whether a sign brings its own colours, and so looks the same whatever it is written in. Emoji do or do not, as the font and the phone will have it (❤, ✈, and some fonts have plain ones of their own), and so does all that is written in a font with colours. */
function picture(font: string, g: string): boolean {
  if (!EMOJI.test(g) && !EITHER.test(g) && !INK.test(font)) return false;
  const f = font.replace(/[\d.]+px/, '24px'), key = `${fontVersion.peek()} ${f} ${g}`; let is = known.get(key);
  if (is === undefined) {
    const c = (small ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true })!), [a, b] = ['#fff', '#000'].map((x) => { c.canvas.width = c.canvas.height = 48; c.font = f; c.fillStyle = x; c.fillText(g, 8, 32); return c.getImageData(0, 0, 48, 48).data; });
    let n = 0; for (let i = 0; i < a.length; i += 4) if (a[i + 3] > 60) n += Math.abs(a[i] - b[i]) < 60 ? 1 : -1;
    known.set(key, (is = n > 0));
  }
  return is;
}
const JOINS = /^(?=\p{scx=Arabic})\p{L}/u;
/** A word in pieces, and which of them bring their own colours. Arabic letters hang together, so they stay in one; and in Aref Ruqaa the whole word does, for beside them its signs are others than alone. */
function pieces(font: string, s: string): [string, boolean][] {
  const ink = INK.exec(font), l: [string, boolean][] = []; let before = '';
  if (!ink && !EMOJI.test(s) && !EITHER.test(s)) return [[s, false]];
  if (ink?.[1] && /\p{Script=Arabic}/u.test(s)) return [[s, true]];
  for (const g of clusters(s)) {
    const own = picture(font, g), last = l[l.length - 1];
    if (last && (last[1] === own || (JOINS.test(before) && JOINS.test(g)))) { last[0] += g; last[1] ||= own; } else l.push([g, own]);
    before = g;
  }
  return l;
}
/**
 * Writes what takes the colour of the words, or with `rest` only what brings its own: emoji, and what is written in a font with colours. So one can be laid over the first before the second is written.
 * `rest` is seen where a sign among these has none after all. It is one colour, for in several Safari would write only their shape.
 */
export function part(c: Ctx, s: string, x: number, y: number, how: 'fillText' | 'strokeText' = 'fillText', rest?: string) {
  const l = pieces(c.font, s), own = rest !== undefined, wide = (t: string) => c.measureText(t).width; let to = '';
  if (own) c.fillStyle = c.strokeStyle = rest;
  for (const [t, is] of l) {
    to += t;
    if (is === own) c[how](t, l.length < 2 ? x : c.direction === 'rtl' ? x + wide(s) - wide(to) : x + wide(to) - wide(t), y);
  }
}

/** Where the coloured Aref Ruqaa of the usual weight sets س and ش elsewhere than its sister does, and so tears them off: before ف and ق, when a letter hangs on in front of them. */
const TORN = /[بتثجحخسشصضطظعغفقكلمنهيئـ]\p{M}*[سش]\p{M}*(?:ف|ق(?=\p{M}*\p{L}))/u;
/**
 * A word for the font that has the same letters without colours: pieces, how far from its beginning each stands, and the font for it. A few signs are wider in one of the two (+ in Blaka), so what is beside them is
 * put where it stands in colour. From right to left, where signs change places and « has another shape in Aref Ruqaa, such a word keeps its colours. What the font does not have at all (another writing, ★) is
 * written by the next one in the list, in the weight that was asked for, and stays with it.
 */
export function bared(s: string, font: string, rtl?: boolean): [string, number, string][] {
  const to = plain(font); if (to === font) return [[s, 0, font]];
  const c = (small ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true })!), wide = (t: string, f = font) => { c.font = f; return c.measureText(t).width; };
  c.direction = rtl ? 'rtl' : 'ltr';
  const own = INK.test(font) ? pieces(font, s) : [];
  if (own.length === 1 && !own[0][1]) return [[s, 0, font]];
  if (!rtl && own.some(([, is]) => !is)) { let all = ''; return own.flatMap(([t, is]) => { all += t; const x = wide(all) - wide(t); return is ? bared(t, font).map(([u, v, f]): [string, number, string] => [u, x + v, f]) : [[t, x, font]]; }); }
  if (!(/^400 .*"k-aref-ruqaa"/.test(to) && TORN.test(s)) && Math.abs(wide(s) - wide(s, to)) < parseFloat(/[\d.]+px/.exec(font)![0]) * 0.03) return [[s, 0, to]];
  if (rtl) return [[s, 0, font]];
  const l: string[] = [], word = /^[\p{L}\p{N}]/u; for (const g of clusters(s)) if (word.test(g) && word.test(l[l.length - 1] ?? '')) l[l.length - 1] += g; else l.push(g);
  let all = ''; return l.map((t) => { all += t; return [t, wide(all) - wide(t), to]; });
}

/** Lets `write` put words that may have several colours on a picture that has something on it already. They lie in the box, with room for their swings. */
export function dyed(c: Ctx, style: string | CanvasGradient, [x, y, w, h]: [x: number, y: number, w: number, h: number], write: (put: Put) => void) {
  if (typeof style === 'string' || !beside()) { c.fillStyle = style; write((t, u, v) => c.fillText(t, u, v)); return; }
  const m = c.getTransform(), at = (k: 0 | 1) => [[x, y], [x + w, y], [x, y + h], [x + w, y + h]].map(([u, v]) => (k ? m.b * u + m.d * v + m.f : m.a * u + m.c * v + m.e)), { width, height } = c.canvas;
  const left = Math.max(0, Math.floor(Math.min(...at(0)))), top = Math.max(0, Math.floor(Math.min(...at(1)))), wide = Math.min(width, Math.ceil(Math.max(...at(0)))) - left, high = Math.min(height, Math.ceil(Math.max(...at(1)))) - top;
  if (!(wide > 0 && high > 0)) return;
  const e = sheet(wide, high, (s) => {
    s.font = c.font; s.direction = c.direction; s.textAlign = c.textAlign; s.textBaseline = c.textBaseline;
    s.setTransform(m.a, m.b, m.c, m.d, m.e - left, m.f - top); s.fillStyle = GREY; write((t, u, v) => part(s, t, u, v));
    lay(s, style, x - w, y - h, w * 3, h * 3); write((t, u, v) => part(s, t, u, v, 'fillText', GREY));
  });
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(e, 0, 0, wide, high, left, top, wide, high); c.restore();
}
