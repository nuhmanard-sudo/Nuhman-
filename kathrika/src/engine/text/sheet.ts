/**
 * A sheet beside the picture, for words that Safari draws wrongly. Written in several colours, only the first letter of a word is there (seen with iOS 26.5). And the outline of every letter
 * throws a light or a shadow of its own there, which adds up to twice as much where wide ones lie over each other. Chrome does both right, and faster without a sheet.
 */
import { clusters } from '@/ml/script';
import { fontVersion } from './fonts';

type Ctx = CanvasRenderingContext2D;
export type Put = (s: string, x: number, y: number) => void;

export const beside = () => !/Chrome\/\d/.test(navigator.userAgent);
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

const EMOJI = /\p{Emoji_Presentation}|\uFE0F|\u20E3/u, EITHER = /\p{Extended_Pictographic}/u;
const known = new Map<string, boolean>();
let small: Ctx | undefined;
/** Whether a sign is a picture. ❤, ☀ and ✈ without the mark that asks for one are a picture or a letter, as the font and the phone will have it: a picture looks the same whatever it is written in. */
function picture(font: string, g: string): boolean {
  if (EMOJI.test(g) || !EITHER.test(g)) return EMOJI.test(g);
  const f = font.replace(/[\d.]+px/, '24px'), key = `${fontVersion.peek()} ${f} ${g}`; let is = known.get(key);
  if (is === undefined) {
    const c = (small ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true })!), [a, b] = ['#fff', '#000'].map((x) => { c.canvas.width = c.canvas.height = 48; c.font = f; c.fillStyle = x; c.fillText(g, 8, 32); return c.getImageData(0, 0, 48, 48).data; });
    let n = 0; for (let i = 0; i < a.length; i += 4) if (a[i + 3] > 200) n += Math.abs(a[i] - b[i]) < 60 ? 1 : -1;
    known.set(key, (is = n > 0));
  }
  return is;
}
/** The fonts with colours of their own, where they stand first and so write the words: two have them for all letters, two only for the Arabic ones. */
const INK = /^[^,]*\bk-(?:nupuram-color|blaka-ink|((?:reem-kufi|aref-ruqaa)-ink))\b/;
/** Writes what has colours of its own once more where others were laid over all of a text: its emoji, and words in one of those fonts. In one colour, for in several Safari would write only their shape: `rest`, which is seen where a letter has none after all. */
export function emoji(c: Ctx, s: string, x: number, y: number, how: 'fillText' | 'strokeText' = 'fillText', rest = GREY) {
  const font = INK.exec(c.font), ink = !!font && (!font[1] || /\p{Script=Arabic}/u.test(s));
  if (!ink && !EMOJI.test(s) && !EITHER.test(s)) return;
  const all = c.measureText(s).width, again = (g: string, at: number) => { c.globalCompositeOperation = 'destination-out'; c[how](g, at, y); c.globalCompositeOperation = 'source-over'; c[how](g, at, y); };
  c.fillStyle = c.strokeStyle = rest;
  if (ink) return again(s, x);
  let before = '';
  for (const g of clusters(s)) {
    if (picture(c.font, g)) { const a = c.measureText(before).width; again(g, c.direction === 'rtl' ? x + all - a - c.measureText(g).width : x + a); }
    before += g;
  }
}

/** Lets `write` put words that may have several colours on a picture that has something on it already. They lie in the box, with room for their swings. */
export function dyed(c: Ctx, style: string | CanvasGradient, [x, y, w, h]: [x: number, y: number, w: number, h: number], write: (put: Put) => void) {
  if (typeof style === 'string' || !beside()) { c.fillStyle = style; write((t, u, v) => c.fillText(t, u, v)); return; }
  const m = c.getTransform(), at = (k: 0 | 1) => [[x, y], [x + w, y], [x, y + h], [x + w, y + h]].map(([u, v]) => (k ? m.b * u + m.d * v + m.f : m.a * u + m.c * v + m.e)), { width, height } = c.canvas;
  const left = Math.max(0, Math.floor(Math.min(...at(0)))), top = Math.max(0, Math.floor(Math.min(...at(1)))), wide = Math.min(width, Math.ceil(Math.max(...at(0)))) - left, high = Math.min(height, Math.ceil(Math.max(...at(1)))) - top;
  if (!(wide > 0 && high > 0)) return;
  const e = sheet(wide, high, (s) => {
    s.font = c.font; s.direction = c.direction; s.textAlign = c.textAlign; s.textBaseline = c.textBaseline;
    s.setTransform(m.a, m.b, m.c, m.d, m.e - left, m.f - top); s.fillStyle = GREY; write((t, u, v) => s.fillText(t, u, v));
    lay(s, style, x - w, y - h, w * 3, h * 3); write((t, u, v) => emoji(s, t, u, v));
  });
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(e, 0, 0, wide, high, left, top, wide, high); c.restore();
}
