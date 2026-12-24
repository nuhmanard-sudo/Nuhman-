/** Ready-made titles: a few words, shapes and stickers that move in together. They are put into a video as one group, and every word can be changed. */
import { duration, type LayerItem, type Mark } from '@/engine/model';
import { Film, type Words } from './templates/kit';
import type { Named } from './types';

export interface TitleDef extends Named { readonly cat: string; /** Where its middle goes, in fractions of the canvas. */ readonly at: readonly [number, number]; make(): { layers: LayerItem[]; dur: number } }

export const TITLE_CATS = [
  ['big', 'Headlines', 'തലക്കെട്ടുകൾ'], ['low', 'Names', 'പേരുകൾ'], ['kerala', 'Kerala', 'കേരളം'], ['info', 'Information', 'വിവരങ്ങൾ'],
  ['social', 'Channel', 'ചാനൽ'], ['cinema', 'Cinema', 'സിനിമ'],
] as const;

export const TITLES: TitleDef[] = [];
/** Built on a square, so its parts keep their distances on a canvas of any shape. One beat is one second. */
const title = (cat: string, id: string, name: string, ml: string, at: readonly [number, number], f: (m: Film) => void) => {
  TITLES.push({ id, name, ml, cat, at, make: () => { const m = new Film('ambient', '1:1'); f(m); return { layers: m.p.layers, dur: duration(m.p) }; } });
};
export const titleById = (id: string) => TITLES.find((x) => x.id === id);

const MID = [0, 0] as const, LOW = [0, 0.3] as const, TOP = [0, -0.28] as const;
/** Colour block: middle, width and height in parts of the short side. */
const box = (m: Film, c: string, at: number, len: number, r: [number, number, number, number], o: { in?: string; out?: string; round?: number; op?: number } = {}) => m.win('color:' + c, at, len, r, { slot: null, in: [o.in ?? 'wiper-in', 0.45], out: [o.out ?? 'wipel-out', 0.35], round: o.round, op: o.op });
const mark = (m: Film, s: string, at: number, len: number, look: string, marks: Mark[], o: Words) => { const i = m.text(s, at, len, look, o); i.marks = marks; return i; };
/** Lines that start on the left at the same place, whatever is typed. */
const left = (o: Words): Words => ({ al: 'l', ...o, st: { ...o.st, wide: true } });

/* ------------------------------------------------------------------ headlines */

title('big', 'big-two', 'Small and big', 'ചെറുതും വലുതും', MID, (m) => {
  m.text('ഇന്നത്തെ', 0, 4, 'plain', { s: 7, y: -0.115, in: 't-drop-in', f: ['manjari', 700] });
  m.text('വിശേഷം', 0.2, 3.8, 't-block', { s: 19, y: 0.02, w: 0.94, in: 't-slam-in', out: 't-zoom-out' });
});
title('big', 'big-word', 'Marked word', 'അടയാളമിട്ട വാക്ക്', MID, (m) => {
  mark(m, 'ഇത് കണ്ടാൽ ഞെട്ടും', 0, 4, 'plain', [{ a: 2, b: 3, bg: '#e5482d', c: '#ffffff', k: 1.25 }], { s: 11, w: 0.8, ln: 1.3, in: 't-wpop-in', out: 't-fade-out', f: ['manjari', 700] });
});
title('big', 'big-stack', 'Three sizes', 'മൂന്ന് വലുപ്പം', MID, (m) => {
  mark(m, 'ഒരു\nഅടിപൊളി\nയാത്ര', 0, 4, 'b-heavy', [{ a: 1, b: 2, k: 1.55, c: '#ffd23f' }], { s: 12, w: 0.94, ln: 1.02, in: 't-lslide-in', out: 't-lslide-out', f: ['baloo', 800], st: { fit: 3 } });
});
title('big', 'big-frame', 'Corner brackets', 'ബ്രാക്കറ്റ്', MID, (m) => {
  m.stick('brackets', 0, 4, { s: 2.35, c: '#ffffff', in: ['zoom-in', 0.5], out: ['zoom-out', 0.3] });
  m.text('ശ്രദ്ധിക്കൂ', 0.25, 3.7, 'plain', { s: 10, w: 0.42, in: 't-type-in', f: ['manjari', 700] });
});
title('big', 'big-hollow', 'Hollow and full', 'പൊള്ളയും നിറവും', MID, (m) => {
  mark(m, 'വേറെ ലെവൽ', 0, 4, 'b-hollow', [{ a: 1, b: 2, c: '#ffffff' }], { s: 20, w: 0.94, ln: 1.05, in: 't-lrise-in', out: 't-lrise-out', st: { fit: 2 } });
});
title('big', 'big-burst', 'Comic burst', 'കോമിക് പൊട്ടിത്തെറി', MID, (m) => {
  m.stick('burst-plain', 0, 3.5, { s: 2.5, c: '#ffd23f', in: ['pop-in', 0.4], loop: 'l-breathe' });
  m.text('പൊളിച്ചു!', 0.15, 3.35, 'f-comic', { s: 13, w: 0.56, rot: -6, in: 't-pop-in' });
});
title('big', 'big-count', 'Big number', 'വലിയ അക്കം', MID, (m) => {
  m.text('10', 0, 4, 't-sunset', { s: 40, x: -0.23, w: 0.44, in: 't-roll-in', f: ['anton', 400] });
  m.text('അറിഞ്ഞിരിക്കേണ്ട\nകാര്യങ്ങൾ', 0.3, 3.7, 'plain', left({ s: 8.5, x: 0.235, w: 0.46, ln: 1.25, in: 't-lslide-in', f: ['manjari', 700] }));
});
title('big', 'big-versus', 'One against one', 'ഇതോ അതോ', MID, (m) => {
  box(m, '#2c4bd8', 0, 4, [-0.25, 0, 0.5, 0.3], { in: 'left-in', out: 'left-out' });
  box(m, '#e5482d', 0, 4, [0.25, 0, 0.5, 0.3], { in: 'right-in', out: 'right-out' });
  m.text('പുട്ട്', 0.25, 3.7, 'plain', { s: 13, x: -0.27, w: 0.36, f: ['baloo', 800] });
  m.text('ദോശ', 0.25, 3.7, 'plain', { s: 13, x: 0.27, w: 0.36, f: ['baloo', 800] });
  m.text('VS', 0.45, 3.45, 'l-pill', { s: 9, w: 0.3, in: 't-slam-in', f: ['anton', 400] });
});
title('big', 'big-brush', 'Paint stroke', 'ബ്രഷ് വര', MID, (m) => {
  m.stick('brush-patch', 0, 4, { s: 1.5, c: '#e5482d', in: ['wiper-in', 0.5], out: ['wipel-out', 0.35] });
  m.text('നാടൻ രുചികൾ', 0.3, 3.65, 'plain', { s: 11, w: 0.8, in: 't-swipe-in', f: ['karuna', 400] });
});
title('big', 'big-neon', 'Neon sign', 'നിയോൺ ബോർഡ്', MID, (m) => {
  m.stick('neon-frame', 0, 4, { s: 2.1, c: '#3ad6ff', in: ['blink-in', 0.7], out: ['fade-out', 0.3] });
  m.text('തട്ടുകട', 0.2, 3.8, 'n-pink', { s: 14, w: 0.62, in: 't-flick-in', loop: 'tl-neon' });
});
title('big', 'big-tall', 'Letters downwards', 'താഴേക്ക് എഴുത്ത്', MID, (m) => {
  m.text('കേരളം', 0, 4, 't-block', { s: 17, x: -0.12, in: 't-drop-in', st: { vert: true, width: 0.9 } });
  m.text('ദൈവത്തിന്റെ\nസ്വന്തം\nനാട്', 0.5, 3.5, 'plain', left({ s: 6.5, x: 0.2, w: 0.36, ln: 1.35, in: 't-lrise-in', f: ['manjari', 700] }));
});
title('big', 'big-ask', 'Question', 'ചോദ്യം', MID, (m) => {
  m.text('?', 0, 4, 't-lime', { s: 38, x: 0.325, rot: 10, w: 0.3, in: 't-swing-in', f: ['archivo-black', 400] });
  m.text('എന്തുകൊണ്ട്\nഇങ്ങനെ?', 0.2, 3.8, 'plain', left({ s: 11, x: -0.15, w: 0.62, ln: 1.2, in: 't-wrise-in', f: ['manjari', 700] }));
});
title('big', 'big-arc', 'Badge with a bend', 'വളഞ്ഞ ബാഡ്ജ്', MID, (m) => {
  m.text('ഞങ്ങളുടെ സ്വന്തം', 0, 4, 'plain', { s: 7, y: -0.13, w: 0.9, curve: 42, in: 't-spread-in', f: ['manjari', 700] });
  m.text('അടുക്കള', 0.2, 3.8, 't-sunset', { s: 18, y: 0.02, w: 0.9, in: 't-pop-in', f: ['chingam', 400] });
  m.stick('underline-wave', 0.5, 3.5, { y: 0.14, s: 0.8, c: '#ffd23f', in: ['wiper-in', 0.4] });
});

/* ------------------------------------------------------------------ names */

title('low', 'low-bar', 'Red bar', 'ചുവന്ന വര', LOW, (m) => {
  box(m, '#e5482d', 0, 4.5, [-0.42, 0, 0.014, 0.15], { in: 'wiped-in', out: 'wipeu-out' });
  m.text('നിങ്ങളുടെ പേര്', 0.15, 4.2, 'plain', left({ s: 7.5, x: 0.02, y: -0.027, w: 0.82, in: 't-left-in', out: 't-left-out', f: ['manjari', 700] }));
  m.text('എന്തു ചെയ്യുന്നു', 0.3, 4.05, 'plain', left({ s: 4.4, x: 0.02, y: 0.05, w: 0.82, c: '#e9e4da', in: 't-left-in', out: 't-left-out', f: ['manjari', 400] }));
});
title('low', 'low-boxes', 'Two boxes', 'രണ്ട് പെട്ടി', LOW, (m) => {
  m.text('അതിഥിയുടെ പേര്', 0, 4.5, 'plain', left({ s: 6.4, x: 0, y: -0.035, w: 0.86, c: '#1a1917', in: 't-swipe-in', out: 't-swipe-out', f: ['manjari', 700], st: { shadow: undefined, bg: { c: '#ffffff', a: 1, r: 0, px: 0.4, py: 0.22, shape: 'line' } } }));
  m.text('ഗായകൻ, തൃശ്ശൂർ', 0.2, 4.2, 'plain', left({ s: 4.4, x: 0, y: 0.058, w: 0.86, c: '#ffffff', in: 't-swipe-in', out: 't-swipe-out', f: ['manjari', 700], st: { shadow: undefined, bg: { c: '#e5482d', a: 1, r: 0, px: 0.58, py: 0.28, shape: 'line' } } }));
});
title('low', 'low-line', 'Thin line', 'നേർത്ത വര', LOW, (m) => {
  m.text('പേര് ഇവിടെ', 0.2, 4.2, 'plain', { s: 7.5, y: -0.045, w: 0.86, in: 't-rise-in', out: 't-drop-out', f: ['manjari', 700] });
  box(m, '#ffffff', 0, 4.5, [0, 0.012, 0.5, 0.004], { in: 'split-in', out: 'split-out' });
  m.text('സംവിധായകൻ', 0.3, 4, 'plain', { s: 4.6, y: 0.055, w: 0.86, sp: 0.04, in: 't-drop-in', out: 't-rise-out', f: ['manjari', 400] });
});
title('low', 'low-pill', 'Round label', 'ഉരുണ്ട ലേബൽ', LOW, (m) => {
  m.text('പേര്  ·  സ്ഥലം', 0, 4.5, 'plain', { s: 6, w: 0.86, c: '#1a1917', in: 't-pop-in', out: 't-pop-out', f: ['anek', 700], st: { shadow: undefined, bg: { c: '#ffd23f', a: 1, r: 1, px: 0.75, py: 0.36, shape: 'box' } } });
});
title('low', 'low-gold', 'Gold name', 'സ്വർണ്ണ പേര്', LOW, (m) => {
  m.stick('flourish', 0, 4.5, { y: -0.095, s: 0.75, c: '#e6c15a', in: ['split-in', 0.7] });
  m.text('അനു & അഖിൽ', 0.2, 4.3, 'g-gold', { s: 11, w: 0.9, in: 't-focus-in', f: ['nupuram-calligraphy', 400] });
  m.text('12 · 05 · 2027', 0.5, 3.9, 'plain', { s: 5, y: 0.1, sp: 0.1, c: '#ffffff', f: ['cinzel', 700] });
});
title('low', 'low-place', 'Place', 'സ്ഥലം', LOW, (m) => {
  m.stick('emoji', 0, 4.5, { text: '📍', x: -0.33, s: 0.62, in: ['drop-in', 0.6] });
  m.text('ആലപ്പുഴ', 0.25, 4.2, 'plain', left({ s: 9, x: 0.1, y: -0.022, w: 0.66, in: 't-wipe-in', f: ['manjari', 700] }));
  m.text('കേരളം, ഇന്ത്യ', 0.4, 4, 'plain', left({ s: 4.4, x: 0.1, y: 0.062, w: 0.66, in: 't-fade-in', f: ['manjari', 400] }));
});
title('low', 'low-handle', 'Your page', 'നിങ്ങളുടെ പേജ്', LOW, (m) => {
  box(m, '#ff2f6d', 0, 4.5, [-0.33, 0, 0.13, 0.13], { in: 'pop-in', out: 'pop-out', round: 0.3 });
  m.text('@', 0.1, 4.3, 'plain', { s: 9, x: -0.33, w: 0.2, in: 't-spin-in', f: ['poppins', 700], st: { shadow: undefined } });
  m.text('yourpage', 0.25, 4.2, 'plain', left({ s: 7, x: 0.09, y: -0.022, w: 0.66, in: 't-left-in', f: ['poppins', 700] }));
  m.text('ഫോളോ ചെയ്യൂ', 0.35, 4.05, 'plain', left({ s: 4.2, x: 0.09, y: 0.045, w: 0.66, in: 't-left-in', f: ['manjari', 700] }));
});
title('low', 'low-kasavu', 'Kasavu strip', 'കസവ് പട്ട', LOW, (m) => {
  box(m, '#fbf3df', 0, 4.5, [0, 0, 0.86, 0.17]);
  box(m, '#c9a227', 0.1, 4.35, [0, -0.07, 0.86, 0.012]);
  box(m, '#c9a227', 0.1, 4.35, [0, 0.07, 0.86, 0.012]);
  m.text('കുടുംബത്തിന്റെ പേര്', 0.3, 4, 'plain', { s: 7, w: 0.76, c: '#7a1f1f', in: 't-wipe-in', f: ['keraleeyam', 400], st: { shadow: undefined } });
});
title('low', 'low-slant', 'Slanted', 'ചരിഞ്ഞത്', LOW, (m) => {
  m.text('കളിക്കാരന്റെ പേര്', 0, 4.5, 'plain', { s: 7, x: 0, y: -0.03, w: 0.8, in: 't-left-in', out: 't-right-out', f: ['baloo', 800], st: { shadow: undefined, italic: true, bg: { c: '#111315', a: 0.92, r: 0, px: 0.6, py: 0.2, shape: 'skew' } } });
  m.text('10  ·  KERALA', 0.2, 4.1, 'plain', { s: 4.6, x: 0.04, y: 0.068, w: 0.8, c: '#111315', in: 't-right-in', out: 't-left-out', f: ['oswald', 600], st: { shadow: undefined, bg: { c: '#ffd23f', a: 1, r: 0, px: 0.6, py: 0.2, shape: 'skew' } } });
});
title('low', 'low-note', 'Handwritten', 'കൈയെഴുത്ത്', LOW, (m) => {
  m.text('അമ്മമ്മ', 0, 4.5, 'plain', { s: 12, y: -0.02, w: 0.8, rot: -3, in: 't-swipe-in', f: ['chilanka', 400] });
  m.stick('underline-brush', 0.35, 4.1, { y: 0.075, s: 0.85, rot: -3, c: '#ff8a00', in: ['wiper-in', 0.4] });
});

/* ------------------------------------------------------------------ Kerala */

title('kerala', 'ker-onam', 'Onam', 'ഓണം', MID, (m) => {
  m.text('ഹൃദയം നിറഞ്ഞ', 0, 5, 'plain', { s: 6.5, y: -0.15, w: 0.9, in: 't-spread-in', f: ['manjari', 700] });
  m.text('ഓണാശംസകൾ', 0.3, 4.7, 'k-onam', { s: 15, y: -0.015, w: 0.94, in: 't-zoom-in' });
  m.stick('flourish', 0.8, 4.1, { y: 0.115, s: 0.9, c: '#ffd23f', in: ['split-in', 0.6] });
});
title('kerala', 'ker-vishu', 'Vishu', 'വിഷു', MID, (m) => {
  m.text('ഐശ്വര്യത്തിന്റെ', 0, 5, 'plain', { s: 6.5, y: -0.14, w: 0.9, in: 't-drop-in', f: ['manjari', 700] });
  m.text('വിഷു ആശംസകൾ', 0.3, 4.7, 'k-vishu', { s: 13, w: 0.94, in: 't-gather-in' });
  m.stick('twinkles', 0.4, 4.5, { x: 0.36, y: -0.15, s: 0.8, c: '#ffd23f', loop: 'l-glow' });
});
title('kerala', 'ker-pooram', 'Pooram', 'പൂരം', MID, (m) => {
  m.text('പൂരം', 0, 4, 'k-pooram', { s: 30, w: 0.94, in: 't-slam-in', loop: 'tl-beat' });
  m.text('കൊടിയേറ്റം മുതൽ കൊടിയിറക്കം വരെ', 0.5, 3.5, 'plain', { s: 5, y: 0.32, w: 0.9, in: 't-type-in', f: ['manjari', 700] });
});
title('kerala', 'ker-mass', 'Mass entry', 'മാസ്സ് എൻട്രി', MID, (m) => {
  m.text('വരുന്നുണ്ട്', 0, 4, 'plain', { s: 7, y: -0.17, w: 0.9, sp: 0.06, in: 't-fade-in', f: ['manjari', 700] });
  m.text('അവൻ', 0.5, 3.5, 'm-mass', { s: 34, w: 0.84, in: 't-heavy-in', loop: 'tl-shine' });
  m.text('ഈ വെള്ളിയാഴ്ച', 1, 3, 'l-slant', { s: 5.5, y: 0.2, w: 0.8, in: 't-left-in' });
});
title('kerala', 'ker-cloth', 'On kasavu', 'കസവിൽ', MID, (m) => {
  box(m, '#fbf3df', 0, 5, [0, 0, 1, 0.42], { in: 'split-in', out: 'split-out' });
  for (const y of [-0.182, -0.158, 0.158, 0.182]) box(m, '#c9a227', 0.2, 4.7, [0, y, 1, y === -0.182 || y === 0.182 ? 0.022 : 0.006]);
  m.text('സ്വാഗതം', 0.5, 4.2, 'plain', { s: 18, y: -0.03, w: 0.86, in: 't-focus-in', f: ['keraleeyam', 400], st: { shadow: undefined, fill: { t: 'grad', c: ['#c99a22', '#7d5a08'], a: 90 } } });
  m.text('നിങ്ങളുടെ വരവാണ് ഞങ്ങളുടെ സന്തോഷം', 0.9, 3.8, 'plain', { s: 4.4, y: 0.105, w: 0.84, c: '#5b4a1c', f: ['manjari', 700], st: { shadow: undefined } });
});
title('kerala', 'ker-wedding', 'Wedding', 'കല്യാണം', MID, (m) => {
  m.text('അഞ്ജലി', 0, 5, 'g-gold', { s: 15, y: -0.13, w: 0.9, in: 't-left-in', f: ['nupuram-calligraphy', 400] });
  m.text('&', 0.3, 4.7, 'g-gold', { s: 10, w: 0.4, in: 't-spin-in', f: ['great-vibes', 400] });
  m.text('അരവിന്ദ്', 0.15, 4.85, 'g-gold', { s: 15, y: 0.14, w: 0.9, in: 't-right-in', f: ['nupuram-calligraphy', 400] });
});
title('kerala', 'ker-birthday', 'Birthday', 'പിറന്നാൾ', MID, (m) => {
  m.stick('bunting', 0, 5, { y: -0.24, s: 1.4, in: ['drop-in', 0.6], text: 'HAPPY' });
  m.text('പിറന്നാൾ', 0.2, 4.8, 'f-candy', { s: 17, y: -0.02, w: 0.94, in: 't-pop-in', loop: 'tl-jump' });
  m.text('ആശംസകൾ', 0.4, 4.6, 'plain', { s: 9, y: 0.13, w: 0.9, in: 't-pop-in', f: ['baloo', 800] });
});
title('kerala', 'ker-eid', 'Eid', 'പെരുന്നാൾ', MID, (m) => {
  m.text('عيد مبارك', 0, 5, 'g-gold', { s: 17, y: -0.09, w: 0.94, in: 't-focus-in', f: ['amiri', 700] });
  m.text('പെരുന്നാൾ ആശംസകൾ', 0.5, 4.5, 'plain', { s: 8.5, y: 0.11, w: 0.94, in: 't-rise-in', f: ['manjari', 700] });
});
title('kerala', 'ker-xmas', 'Christmas', 'ക്രിസ്മസ്', MID, (m) => {
  m.text('ക്രിസ്മസ്', 0, 5, 'k-xmas', { s: 18, y: -0.06, w: 0.94, in: 't-swing-in' });
  m.text('പുതുവത്സര ആശംസകൾ', 0.4, 4.6, 'plain', { s: 7, y: 0.09, w: 0.94, in: 't-rise-in', f: ['manjari', 700] });
  m.stick('star-lantern', 0.2, 4.8, { x: 0, y: -0.27, s: 0.7, c: '#e5482d', in: ['drop-in', 0.7], loop: 'l-swing' });
});
title('kerala', 'ker-bus', 'Bus board', 'ബസ് ബോർഡ്', MID, (m) => {
  m.text('ആന വണ്ടി', 0, 4, 'k-bus', { s: 15, w: 0.94, in: 't-roll-in' });
  m.text('വഴി: ആലുവ, അങ്കമാലി, ചാലക്കുടി', 0.4, 3.6, 'l-newsb', { s: 4.6, y: 0.14, w: 0.94, in: 't-swipe-in' });
});

/* ------------------------------------------------------------------ information */

title('info', 'info-step', 'Step', 'ഘട്ടം', LOW, (m) => {
  box(m, '#ffd23f', 0, 4.5, [-0.34, 0, 0.17, 0.17], { in: 'pop-in', out: 'pop-out', round: 1 });
  m.text('1', 0.1, 4.3, 'plain', { s: 13, x: -0.34, w: 0.2, c: '#1a1917', in: 't-pop-in', f: ['poppins', 700], st: { shadow: undefined } });
  m.text('ആദ്യം വെള്ളം തിളപ്പിക്കുക', 0.25, 4.2, 'plain', left({ s: 7, x: 0.11, w: 0.66, ln: 1.2, in: 't-lslide-in', f: ['manjari', 700], st: { fit: 2 } }));
});
title('info', 'info-list', 'Ingredients', 'ചേരുവകൾ', MID, (m) => {
  box(m, '#141415', 0, 6, [0, 0, 0.84, 0.6], { in: 'fold-in', out: 'fade-out', round: 0.06, op: 0.86 });
  m.text('ചേരുവകൾ', 0.2, 5.7, 'plain', left({ s: 9, y: -0.2, w: 0.72, c: '#ffd23f', in: 't-wipe-in', f: ['baloo', 800], st: { shadow: undefined } }));
  m.text('✓  അരി – 2 കപ്പ്\n✓  തേങ്ങ – 1\n✓  ശർക്കര – 200 ഗ്രാം\n✓  ഏലക്ക – 4', 0.5, 5.3, 'plain', left({ s: 6, y: 0.06, w: 0.72, ln: 1.6, in: ['t-lrise-in', 1.4], f: ['manjari', 700], st: { shadow: undefined } }));
});
title('info', 'info-tip', 'Tip', 'നുറുങ്ങ്', LOW, (m) => {
  box(m, '#fff8df', 0, 5, [0, 0, 0.88, 0.2], { in: 'up-in', out: 'down-out', round: 0.2 });
  m.stick('emoji', 0.2, 4.6, { text: '💡', x: -0.35, s: 0.6, in: ['pop-in', 0.4], loop: 'l-glow' });
  m.text('അറിയാമോ? ഇത് ചെയ്താൽ സമയം ലാഭിക്കാം.', 0.3, 4.5, 'plain', left({ s: 5.8, x: 0.07, w: 0.64, ln: 1.25, c: '#2b2412', in: 't-soft-in', f: ['manjari', 700], st: { shadow: undefined, fit: 2 } }));
});
title('info', 'info-date', 'Day and place', 'ദിവസവും സ്ഥലവും', MID, (m) => {
  m.text('12', 0, 5, 'plain', { s: 34, x: -0.24, w: 0.4, in: 't-roll-in', f: ['anton', 400] });
  box(m, '#e5482d', 0.2, 4.7, [-0.015, 0, 0.012, 0.28], { in: 'wiped-in', out: 'wipeu-out' });
  mark(m, 'ജനുവരി\nവൈകുന്നേരം 5 മണി\nടൗൺ ഹാൾ', 0.35, 4.5, 'plain', [{ a: 0, b: 1, k: 1.45, c: '#ffd23f' }], left({ s: 5.6, x: 0.245, w: 0.46, ln: 1.35, in: 't-lslide-in', f: ['manjari', 700], st: { fit: 3 } }));
});
title('info', 'info-price', 'Offer', 'ഓഫർ', MID, (m) => {
  m.text('₹999', 0, 4.5, 'plain', { s: 11, x: 0, y: -0.16, w: 0.6, c: '#d5d0c6', in: 't-fade-in', f: ['poppins', 700] });
  m.stick('underline-brush', 0.5, 4, { y: -0.157, s: 0.36, c: '#e5482d', in: ['wiper-in', 0.3] });
  m.text('₹499', 0.8, 3.7, 't-lime', { s: 27, y: 0.03, w: 0.94, in: 't-slam-in', f: ['archivo-black', 400] });
  m.text('ഇന്ന് മാത്രം', 1.1, 3.4, 'l-sale', { s: 6.5, y: 0.2, w: 0.8, in: 't-pop-in' });
});
title('info', 'info-news', 'Breaking', 'ബ്രേക്കിംഗ്', [0, 0.33], (m) => {
  box(m, '#c4161c', 0, 5, [-0.31, -0.085, 0.34, 0.075], { in: 'left-in', out: 'left-out' });
  m.text('ബ്രേക്കിംഗ്', 0.2, 4.7, 'plain', { s: 5.2, x: -0.31, y: -0.085, w: 0.32, in: 't-fade-in', loop: 'tl-blink', f: ['manjari', 700], st: { shadow: undefined } });
  box(m, '#ffffff', 0.1, 4.9, [0, 0, 0.96, 0.1]);
  m.text('വാർത്തയുടെ തലക്കെട്ട് ഇവിടെ എഴുതുക', 0.35, 4.5, 'plain', left({ s: 6, w: 0.9, c: '#111315', in: 't-wipe-in', f: ['manjari', 700], st: { shadow: undefined } }));
  box(m, '#1b2a5b', 0.2, 4.8, [0, 0.073, 0.96, 0.05]);
  m.text('കൂടുതൽ വിവരങ്ങൾ ഇവിടെ', 0.5, 4.3, 'plain', left({ s: 3.8, y: 0.073, w: 0.9, in: 't-fade-in', f: ['manjari', 700], st: { shadow: undefined } }));
});
title('info', 'info-quote', 'Quote', 'ഉദ്ധരണി', MID, (m) => {
  m.text('“', 0, 6, 't-sunset', { s: 40, x: -0.32, y: -0.13, w: 0.4, in: 't-pop-in', f: ['playfair', 700] });
  m.text('വായിച്ചാലും വളരും വായിച്ചില്ലേലും വളരും', 0.3, 5.7, 'plain', { s: 9, y: 0.02, w: 0.8, ln: 1.3, in: 't-wrise-in', f: ['manjari', 700], st: { fit: 3 } });
  m.text('– കുഞ്ഞുണ്ണി മാഷ്', 0.9, 5, 'plain', { s: 5, x: 0.18, y: 0.23, w: 0.6, c: '#ffd23f', in: 't-fade-in', f: ['manjari', 700] });
});
title('info', 'info-before', 'Before and after', 'മുമ്പും ശേഷവും', TOP, (m) => {
  m.text('മുമ്പ്', 0, 4, 'plain', { s: 7, x: -0.25, w: 0.4, in: 't-left-in', f: ['baloo', 800], st: { shadow: undefined, bg: { c: '#3a3a40', a: 0.95, r: 1, px: 0.7, py: 0.28, shape: 'box' } } });
  m.text('ശേഷം', 0.2, 3.8, 'plain', { s: 7, x: 0.25, w: 0.4, in: 't-right-in', f: ['baloo', 800], st: { shadow: undefined, bg: { c: '#2fa36b', a: 1, r: 1, px: 0.7, py: 0.28, shape: 'box' } } });
});

/* ------------------------------------------------------------------ channel */

title('social', 'soc-subscribe', 'Subscribe', 'സബ്സ്ക്രൈബ്', LOW, (m) => {
  m.text('സബ്സ്ക്രൈബ്', 0, 4, 'plain', { s: 8, x: -0.07, w: 0.66, in: 't-pop-in', out: 't-pop-out', loop: 'tl-pulse', f: ['manjari', 700], st: { shadow: undefined, bg: { c: '#e01e26', a: 1, r: 0.3, px: 0.6, py: 0.36, shape: 'box' } } });
  m.stick('bell', 0.35, 3.6, { x: 0.36, s: 0.62, c: '#ffd23f', in: ['pop-in', 0.4], loop: 'l-swing' });
});
title('social', 'soc-three', 'Like, comment, share', 'ലൈക്ക്, കമന്റ്, ഷെയർ', LOW, (m) => {
  (['like', 'comments', 'share'] as const).forEach((id, k) => { m.stick(id, k * 0.2, 4 - k * 0.2, { x: (k - 1) * 0.27, y: -0.035, s: 0.7, in: ['pop-in', 0.4], loop: 'l-breathe' }); });
  m.text('ലൈക്ക്  ·  കമന്റ്  ·  ഷെയർ', 0.6, 3.4, 'plain', { s: 5, y: 0.105, w: 0.94, in: 't-soft-in', f: ['manjari', 700] });
});
title('social', 'soc-follow', 'Follow us', 'ഫോളോ ചെയ്യൂ', LOW, (m) => {
  m.text('ഇതുപോലെ കൂടുതൽ കാണാൻ', 0, 4, 'plain', { s: 5.4, y: -0.115, w: 0.9, in: 't-rise-in', f: ['manjari', 700] });
  m.stick('follow', 0.3, 3.7, { y: 0.03, s: 1.05, in: ['pop-in', 0.4], loop: 'l-beat' });
});
title('social', 'soc-part', 'Part number', 'ഭാഗം', TOP, (m) => {
  m.text('ഭാഗം 2', 0, 4, 'l-ticket', { s: 9, w: 0.7, in: 't-swing-in', out: 't-pop-out' });
});
title('social', 'soc-wait', 'Wait for the end', 'അവസാനം വരെ', TOP, (m) => {
  mark(m, 'അവസാനം വരെ കാണണേ', 0, 4, 'plain', [{ a: 0, b: 2, c: '#ffd23f' }], { s: 8.5, w: 0.9, in: 't-wpop-in', loop: 'tl-float', f: ['baloo', 800], st: { strokes: [{ c: '#000000', w: 0.09 }] } });
});
title('social', 'soc-comment', 'Ask for comments', 'കമന്റ് ചെയ്യൂ', LOW, (m) => {
  m.stick('bubble-round', 0, 4.5, { y: -0.02, s: 1.35, c: '#ffffff', in: ['pop-in', 0.4], out: ['pop-out', 0.3], text: ' ' });
  m.text('നിങ്ങളുടെ അഭിപ്രായം കമന്റ് ചെയ്യൂ', 0.25, 4.1, 'plain', { s: 5.6, y: -0.045, w: 0.42, ln: 1.2, c: '#1a1917', in: 't-wpop-in', f: ['manjari', 700], st: { shadow: undefined, fit: 3 } });
});
title('social', 'soc-thanks', 'Thank you', 'നന്ദി', MID, (m) => {
  m.text('നന്ദി', 0, 5, 't-berry', { s: 28, y: -0.05, w: 0.9, in: 't-elastic-in' });
  m.text('കണ്ടതിനും കൂടെ നിന്നതിനും', 0.4, 4.5, 'plain', { s: 6, y: 0.13, w: 0.94, in: 't-soft-in', f: ['manjari', 700] });
});

/* ------------------------------------------------------------------ cinema */

title('cinema', 'cin-title', 'Film title', 'സിനിമാ പേര്', MID, (m) => {
  m.text('ഒരു നാടൻ കഥ', 0, 6, 'm-title', { s: 13, y: -0.03, w: 0.94, in: ['t-spread-in', 1.6], out: ['t-blur-out', 0.8] });
  box(m, '#d9c08a', 0.8, 5, [0, 0.075, 0.34, 0.003], { in: 'split-in', out: 'split-out' });
  m.text('സംവിധാനം നിങ്ങൾ', 1.2, 4.6, 'plain', { s: 4.6, y: 0.12, w: 0.9, sp: 0.06, in: ['t-fade-in', 0.9], out: ['t-fade-out', 0.7], f: ['manjari', 400] });
});
title('cinema', 'cin-credit', 'Credit', 'പേരെഴുത്ത്', [0.12, 0.22], (m) => {
  m.text('ഛായാഗ്രഹണം', 0, 4, 'plain', { s: 5, y: -0.05, w: 0.7, sp: 0.04, c: '#f0ebe0', in: ['t-fade-in', 0.7], f: ['manjari', 700] });
  m.text('പേര് ഇവിടെ', 0.3, 3.7, 'plain', { s: 8, y: 0.03, w: 0.7, in: ['t-focus-in', 0.9], f: ['rachana', 700] });
});
title('cinema', 'cin-chapter', 'Chapter', 'അധ്യായം', MID, (m) => {
  m.text('അധ്യായം ഒന്ന്', 0, 5, 'plain', { s: 6, y: -0.1, w: 0.9, sp: 0.06, c: '#ffd978', in: ['t-spread-in', 1], f: ['manjari', 700] });
  m.text('മഴക്കാലം', 0.4, 4.6, 'plain', { s: 16, y: 0.03, w: 0.94, in: ['t-blur-in', 1], f: ['rachana', 700] });
});
title('cinema', 'cin-place', 'Place and year', 'സ്ഥലവും വർഷവും', [-0.12, 0.34], (m) => {
  m.text('കോഴിക്കോട്, 1987', 0, 5, 'r-type', { s: 6.4, w: 0.72, in: ['t-type-in', 1.4], out: 't-type-out' });
});
title('cinema', 'cin-trailer', 'Coming soon', 'ഉടൻ വരുന്നു', MID, (m) => {
  m.text('ഉടൻ', 0, 4, 'm-epic', { s: 26, y: -0.05, w: 0.94, in: ['t-zoom-in', 0.8] });
  m.text('വരുന്നു', 0.8, 3.2, 'plain', { s: 9, y: 0.14, w: 0.94, sp: 0.2, in: ['t-flash-in', 0.6], f: ['manjari', 700] });
});
title('cinema', 'cin-end', 'The end', 'ശുഭം', MID, (m) => {
  m.text('ശുഭം', 0, 5, 'plain', { s: 24, w: 0.94, in: ['t-iris-in', 1.2], out: ['t-fade-out', 1], f: ['rachana', 700] });
  m.stick('divider', 0.8, 4, { y: 0.17, s: 0.8, c: '#e6c15a', in: ['split-in', 0.7] });
});
