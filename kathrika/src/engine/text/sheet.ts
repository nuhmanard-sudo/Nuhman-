/**
 * A sheet beside the picture, for words that Safari draws wrongly. Written in several colours, only the first letter of a word is there (seen with iOS 26.5). And the outline of every letter
 * throws a light or a shadow of its own there, which adds up to twice as much where wide ones lie over each other. Chrome does both right, and faster without a sheet.
 */
import { clusters } from '@/ml/script';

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

const EMOJI = /\p{Emoji_Presentation}|\uFE0F|\u20E3/u;
/** Writes the emoji of a text once more where other colours were laid over all of it: they have their own. In one colour, for in several Safari would write only their shape. */
export function emoji(c: Ctx, s: string, x: number, y: number, how: 'fillText' | 'strokeText' = 'fillText') {
  if (!EMOJI.test(s)) return;
  const all = c.measureText(s).width;
  c.fillStyle = c.strokeStyle = GREY;
  let before = '';
  for (const g of clusters(s)) {
    if (EMOJI.test(g)) {
      const a = c.measureText(before).width, at = c.direction === 'rtl' ? x + all - a - c.measureText(g).width : x + a;
      c.globalCompositeOperation = 'destination-out'; c[how](g, at, y); c.globalCompositeOperation = 'source-over'; c[how](g, at, y);
    }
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
