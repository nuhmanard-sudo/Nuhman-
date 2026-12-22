/** Ready-made text looks. All use fonts with Malayalam letters. */
import type { TextPreset } from './types';
import type { Blend, Paint, TextStyle } from '@/engine/model';

type Plate = NonNullable<TextStyle['bg']>;
interface Look {
  /** Font and weight. */
  f: string; w?: number;
  /** One colour, or several from top to bottom; `a` turns the direction. */
  c: string | string[]; a?: number;
  /** Outlines from the letter outwards: colour, width. */
  k?: [string, number][];
  /** Shadow: colour, right, down, blur. */
  s?: [string, number, number, number];
  /** Glow: colour, size. */
  g?: [string, number];
  /** Depth: colour, length, direction. */
  d?: [string, number, number?];
  /** Plate: shape, colour, opacity, roundness, side room, room above and below, border. */
  p?: [Plate['shape'], string, number, number, number, number, string?];
  sp?: number; ln?: number; up?: boolean; hollow?: boolean; it?: boolean; blend?: Blend;
}
export const TEXT_PRESETS: TextPreset[] = [];
export const TEXT_PRESET_CATS: [id: string, en: string, ml: string][] = [
  ['basic', 'Basic', 'അടിസ്ഥാനം'], ['caption', 'Captions', 'വരികൾ'], ['title', 'Bold titles', 'തലക്കെട്ട്'], ['3d', '3D', '3D'], ['neon', 'Neon', 'നിയോൺ'], ['gold', 'Gold & metal', 'സ്വർണം, ലോഹം'],
  ['label', 'Labels', 'ലേബൽ'], ['kerala', 'Kerala', 'കേരളം'], ['cinema', 'Cinema', 'സിനിമ'], ['fun', 'Fun', 'രസം'], ['hand', 'Handwritten', 'കൈയെഴുത്ത്'], ['retro', 'Retro', 'പഴയകാലം'],
];
const look = (cat: string, id: string, name: string, ml: string, l: Look) => {
  const fill: Paint = typeof l.c === 'string' ? { t: 'solid', c: l.c } : { t: 'grad', c: l.c, a: l.a ?? 90 };
  const style: Partial<TextStyle> = { font: l.f, weight: l.w ?? 400, fill };
  if (l.k) style.strokes = l.k.map(([c, w]) => ({ c, w }));
  if (l.s) style.shadow = { c: l.s[0], x: l.s[1], y: l.s[2], blur: l.s[3] };
  if (l.g) style.glow = { c: l.g[0], size: l.g[1] };
  if (l.d) style.extrude = { c: l.d[0], depth: l.d[1], a: l.d[2] ?? 45 };
  if (l.p) style.bg = { shape: l.p[0], c: l.p[1], a: l.p[2], r: l.p[3], px: l.p[4], py: l.p[5], border: l.p[6] };
  if (l.sp) style.spacing = l.sp;
  if (l.ln) style.line = l.ln;
  if (l.up) style.upper = true;
  if (l.hollow) style.hollow = true;
  if (l.it) style.italic = true;
  TEXT_PRESETS.push({ id, name, ml, cat, style, blend: l.blend });
};

look('basic', 'plain', 'Plain', 'ലളിതം', { f: 'manjari', w: 700, c: '#ffffff', s: ['#000000a0', 0, 0.04, 0.12] });
look('basic', 'b-black', 'Black', 'കറുപ്പ്', { f: 'manjari', w: 700, c: '#111111' });
look('basic', 'b-edge', 'Black edge', 'കറുത്ത അരിക്', { f: 'baloo', w: 700, c: '#ffffff', k: [['#111111', 0.09]] });
look('basic', 'b-white', 'White edge', 'വെളുത്ത അരിക്', { f: 'baloo', w: 700, c: '#111111', k: [['#ffffff', 0.1]] });
look('basic', 'b-thin', 'Thin', 'നേർത്തത്', { f: 'anek', w: 200, c: '#ffffff', sp: 0.06, s: ['#000000cc', 0, 0.02, 0.16] });
look('basic', 'b-heavy', 'Heavy', 'കനത്തത്', { f: 'anek', w: 800, c: '#ffffff', s: ['#000000b3', 0, 0.03, 0.15] });
look('basic', 'b-soft', 'Soft shadow', 'മൃദു നിഴൽ', { f: 'gayathri', w: 700, c: '#ffffff', s: ['#000000c0', 0, 0.06, 0.35] });
look('basic', 'b-hard', 'Hard shadow', 'ഉറച്ച നിഴൽ', { f: 'malini', w: 900, c: '#ffffff', s: ['#e5482d', 0.05, 0.05, 0] });
look('basic', 'b-yellow', 'Yellow', 'മഞ്ഞ', { f: 'noto-sans', w: 900, c: '#ffd23f', k: [['#1a1917', 0.08]] });
look('basic', 'b-hollow', 'Hollow', 'പൊള്ളയായത്', { f: 'anek', w: 800, c: '#ffffff', hollow: true, k: [['#ffffff', 0.034]], s: ['#000000b3', 0, 0.02, 0.1] });
look('basic', 'b-serif', 'Book', 'പുസ്തകം', { f: 'rachana', w: 700, c: '#ffffff', s: ['#00000099', 0, 0.03, 0.12] });
look('basic', 'b-double', 'Two edges', 'ഇരട്ട അരിക്', { f: 'nupuram', w: 900, c: '#ffffff', k: [['#e5482d', 0.07], ['#ffffff', 0.07]] });

look('caption', 'c-box', 'Black box', 'കറുത്ത ബോക്സ്', { f: 'manjari', w: 700, c: '#ffffff', p: ['line', '#000000', 0.72, 0.22, 0.3, 0.14] });
look('caption', 'c-white', 'White box', 'വെളുത്ത ബോക്സ്', { f: 'manjari', w: 700, c: '#161616', p: ['line', '#ffffff', 0.95, 0.22, 0.3, 0.14] });
look('caption', 'c-yellow', 'Film yellow', 'സിനിമാ മഞ്ഞ', { f: 'noto-sans', w: 700, c: '#ffe14d', k: [['#000000', 0.05]], s: ['#000000aa', 0.02, 0.03, 0.06] });
look('caption', 'c-clean', 'Clean', 'വൃത്തിയുള്ളത്', { f: 'anek', w: 600, c: '#ffffff', k: [['#000000a6', 0.05]], s: ['#000000', 0, 0.02, 0.16] });
look('caption', 'c-pop', 'Pop yellow', 'പോപ് മഞ്ഞ', { f: 'baloo', w: 800, c: '#fff200', k: [['#000000', 0.12]], s: ['#000000', 0.03, 0.06, 0] });
look('caption', 'c-green', 'Highlighter', 'ഹൈലൈറ്റർ', { f: 'anek', w: 700, c: '#111111', p: ['line', '#c8f250', 1, 0.05, 0.22, 0.06] });
look('caption', 'c-red', 'Red strip', 'ചുവന്ന പട്ട', { f: 'noto-sans', w: 700, c: '#ffffff', p: ['line', '#d62828', 1, 0.08, 0.28, 0.1] });
look('caption', 'c-glass', 'Glass', 'ഗ്ലാസ്', { f: 'anek', w: 600, c: '#ffffff', p: ['box', '#ffffff', 0.2, 0.4, 0.45, 0.24, '#ffffff66'], s: ['#00000055', 0, 0.02, 0.1] });
look('caption', 'c-cool', 'Cool blue', 'നീല', { f: 'gayathri', w: 700, c: '#eaf6ff', g: ['#2f8bff', 0.28], k: [['#0b2545', 0.04]] });
look('caption', 'c-serif', 'Quiet serif', 'ശാന്തം', { f: 'noto-serif', w: 700, c: '#fff8ea', s: ['#000000bb', 0, 0.02, 0.18] });
look('caption', 'c-pink', 'Pink box', 'പിങ്ക് ബോക്സ്', { f: 'baloo', w: 700, c: '#ffffff', p: ['line', '#ff4f8b', 1, 0.35, 0.32, 0.12] });
look('caption', 'c-kara', 'Karaoke', 'കരോക്കെ', { f: 'noto-sans', w: 900, c: '#ffffff', k: [['#1b3fae', 0.1]], s: ['#00000088', 0, 0.04, 0.1] });

look('title', 't-block', 'Block', 'ബ്ലോക്ക്', { f: 'tnjoy', w: 800, c: '#ffffff', k: [['#e5482d', 0.1]], s: ['#1a1917', 0.05, 0.07, 0] });
look('title', 't-poster', 'Poster', 'പോസ്റ്റർ', { f: 'sundar', c: ['#fff3c4', '#ffb703'], k: [['#7a1f0b', 0.08]], s: ['#000000aa', 0.03, 0.05, 0.08] });
look('title', 't-red', 'Red title', 'ചുവപ്പ്', { f: 'indira', w: 700, c: '#e0261c', k: [['#ffffff', 0.09], ['#1a1917', 0.05]] });
look('title', 't-mint', 'Mint', 'പുതിന', { f: 'keraleeyam', w: 700, c: '#063d32', k: [['#b8f2d8', 0.12]], s: ['#00000055', 0, 0.06, 0.12] });
look('title', 't-sky', 'Sky', 'ആകാശം', { f: 'bahadur', w: 700, c: ['#ffffff', '#8fd3ff'], k: [['#0b3d91', 0.09]], s: ['#00000066', 0, 0.05, 0.1] });
look('title', 't-sunset', 'Sunset', 'അസ്തമയം', { f: 'nupuram-display', c: ['#ffd166', '#ef476f', '#7b2cbf'], k: [['#ffffff', 0.05]], s: ['#00000088', 0, 0.05, 0.15] });
look('title', 't-berry', 'Berry', 'ഞാവൽ', { f: 'kutty', w: 700, c: ['#ffffff', '#ffc2e2'], k: [['#6a0f49', 0.1]], s: ['#2a0420', 0.04, 0.06, 0] });
look('title', 't-lime', 'Lime', 'നാരങ്ങ', { f: 'dyuthi', c: ['#f4ff9a', '#7ed321'], k: [['#17420d', 0.08]], s: ['#00000077', 0.03, 0.05, 0.05] });
look('title', 't-fire', 'Fire', 'തീ', { f: 'keram', w: 700, c: ['#fff59d', '#ff9800', '#d50000'], k: [['#3e0d00', 0.05]], g: ['#ff5a00', 0.35] });
look('title', 't-ice', 'Ice', 'മഞ്ഞുകട്ട', { f: 'chingam', c: ['#ffffff', '#b3ecff', '#3aa0ff'], k: [['#ffffff', 0.03]], g: ['#5cc8ff', 0.3] });
look('title', 't-ink', 'Big ink', 'മഷി', { f: 'uroob', c: '#14213d', k: [['#fca311', 0.09]], s: ['#00000055', 0.04, 0.05, 0.04] });
look('title', 't-rose', 'Rose', 'റോസ്', { f: 'malini', w: 900, c: ['#ff9a9e', '#ff3d71'], k: [['#ffffff', 0.08]], s: ['#7a0f3355', 0, 0.06, 0.14] });

look('3d', 'd-orange', 'Orange 3D', 'ഓറഞ്ച് 3D', { f: 'tnjoy', w: 800, c: ['#ffe29a', '#ff8a00'], d: ['#8a2f00', 0.16, 60], k: [['#5a1e00', 0.02]] });
look('3d', 'd-blue', 'Blue 3D', 'നീല 3D', { f: 'baloo', w: 800, c: ['#e3f6ff', '#54b9ff'], d: ['#0c3c86', 0.18, 90] });
look('3d', 'd-red', 'Red 3D', 'ചുവപ്പ് 3D', { f: 'keram', w: 700, c: '#ffffff', k: [['#8f0f08', 0.028]], d: ['#c3170e', 0.2, 45], s: ['#00000088', 0.2, 0.24, 0.1] });
look('3d', 'd-white', 'Paper 3D', 'കടലാസ് 3D', { f: 'nupuram', w: 900, c: '#ffffff', d: ['#b9bec7', 0.14, 90], s: ['#00000077', 0, 0.2, 0.16] });
look('3d', 'd-green', 'Leaf 3D', 'ഇല 3D', { f: 'indira', w: 700, c: ['#eaffb0', '#5fc43a'], d: ['#1c5410', 0.15, 120] });
look('3d', 'd-purple', 'Purple 3D', 'പർപ്പിൾ 3D', { f: 'malini', w: 900, c: ['#ffd6ff', '#b56bff'], d: ['#3f1470', 0.17, 45], k: [['#2a0b4f', 0.02]] });
look('3d', 'd-toy', 'Toy', 'കളിപ്പാട്ടം', { f: 'baloo', w: 800, c: '#ffe14d', k: [['#ffffff', 0.05]], d: ['#e5482d', 0.16, 90], s: ['#00000055', 0, 0.2, 0.12] });
look('3d', 'd-steel', 'Steel', 'സ്റ്റീൽ', { f: 'noto-sans', w: 900, c: ['#fdfdfd', '#9fa6b2', '#e8ebf0'], d: ['#3a3f4a', 0.13, 60] });
look('3d', 'd-line', 'Line 3D', 'വര 3D', { f: 'anek', w: 800, c: '#141414', k: [['#ffffff', 0.025]], d: ['#ff3d71', 0.1, 45] });
look('3d', 'd-night', 'Night block', 'രാത്രി', { f: 'sundar', c: ['#a5f3fc', '#22d3ee'], d: ['#083344', 0.2, 135] });

look('neon', 'n-pink', 'Pink neon', 'പിങ്ക് നിയോൺ', { f: 'arima', w: 700, c: '#ffe3f1', k: [['#ff2d95', 0.025]], g: ['#ff2d95', 0.5] });
look('neon', 'n-blue', 'Blue neon', 'നീല നിയോൺ', { f: 'arima', w: 700, c: '#e2fbff', k: [['#19c8ff', 0.025]], g: ['#19c8ff', 0.5] });
look('neon', 'n-green', 'Green neon', 'പച്ച നിയോൺ', { f: 'gayathri', w: 700, c: '#eaffea', k: [['#2bff88', 0.02]], g: ['#2bff88', 0.5] });
look('neon', 'n-amber', 'Amber neon', 'ആമ്പർ നിയോൺ', { f: 'chilanka', c: '#fff4d6', k: [['#ff9d00', 0.02]], g: ['#ff9d00', 0.5] });
look('neon', 'n-tube', 'Glass tube', 'ട്യൂബ്', { f: 'anek', w: 600, c: '#ffffff', hollow: true, k: [['#ff5ad1', 0.028]], g: ['#ff2dc4', 0.45] });
look('neon', 'n-cyan', 'Cyan tube', 'സയൻ ട്യൂബ്', { f: 'baloo', w: 600, c: '#ffffff', hollow: true, k: [['#7df9ff', 0.03]], g: ['#00c2ff', 0.5] });
look('neon', 'n-violet', 'Violet', 'വയലറ്റ്', { f: 'nupuram', w: 700, c: '#f0e2ff', g: ['#8a3dff', 0.6] });
look('neon', 'n-red', 'Bar sign', 'ചുവന്ന ബോർഡ്', { f: 'ezhuthu', c: '#ffe5e0', k: [['#ff3b1f', 0.022]], g: ['#ff2200', 0.5] });
look('neon', 'n-duo', 'Two-tone', 'ഇരുനിറം', { f: 'malini', w: 700, c: ['#ff8ae2', '#8af6ff'], a: 0, g: ['#a24bff', 0.45] });
look('neon', 'n-white', 'White glow', 'വെള്ളത്തിളക്കം', { f: 'manjari', w: 700, c: '#ffffff', g: ['#ffffff', 0.45] });

look('gold', 'g-gold', 'Gold', 'സ്വർണം', { f: 'rachana', w: 700, c: ['#fff7cf', '#f2c838', '#c98f1e', '#ffe58a'], k: [['#5c3a03', 0.03]], s: ['#000000cc', 0.02, 0.04, 0.12] });
look('gold', 'g-rose', 'Rose gold', 'റോസ് ഗോൾഡ്', { f: 'noto-serif', w: 700, c: ['#fff1ea', '#eeb5a2', '#c98270', '#ffdcd0'], k: [['#5a2418', 0.035]], s: ['#000000b3', 0.02, 0.03, 0.12] });
look('gold', 'g-silver', 'Silver', 'വെള്ളി', { f: 'nupuram-display', c: ['#ffffff', '#aab2bd', '#6d7683', '#eef1f5'], k: [['#30363f', 0.02]], s: ['#00000099', 0.02, 0.04, 0.08] });
look('gold', 'g-bronze', 'Bronze', 'വെങ്കലം', { f: 'panmana', c: ['#ffdcb0', '#b5702f', '#6b3a12', '#e6a566'], k: [['#3a1c05', 0.03]], s: ['#000000b3', 0.02, 0.04, 0.1] });
look('gold', 'g-block', 'Gold block', 'സ്വർണക്കട്ട', { f: 'tnjoy', w: 800, c: ['#fff3b0', '#f2b705', '#c98a00'], d: ['#5e3c00', 0.14, 60], s: ['#00000088', 0.14, 0.2, 0.1] });
look('gold', 'g-royal', 'Royal', 'രാജകീയം', { f: 'chingam', c: ['#fff1b8', '#d9a520', '#fff1b8'], k: [['#4a0d1c', 0.09]], s: ['#000000aa', 0, 0.05, 0.1] });
look('gold', 'g-foil', 'Gold line', 'സ്വർണരേഖ', { f: 'anjali', c: '#fff6d8', k: [['#c9a227', 0.03]], s: ['#000000aa', 0, 0.03, 0.14] });
look('gold', 'g-chrome', 'Chrome', 'ക്രോം', { f: 'noto-sans', w: 900, c: ['#f8fbff', '#7fa3c7', '#1d2b3d', '#c9d9e8', '#ffffff'], k: [['#0c1522', 0.025]], s: ['#00000088', 0.02, 0.05, 0.05] });
look('gold', 'g-ruby', 'Ruby', 'മാണിക്യം', { f: 'keraleeyam', w: 700, c: ['#ffb3b3', '#e01e37', '#6a040f'], k: [['#ffe08a', 0.035]], s: ['#000000aa', 0.02, 0.05, 0.08] });
look('gold', 'g-emerald', 'Emerald', 'മരതകം', { f: 'keraleeyam', w: 700, c: ['#c8ffdf', '#12a150', '#04471f'], k: [['#ffe08a', 0.035]], s: ['#000000aa', 0.02, 0.05, 0.08] });

look('label', 'l-tag', 'Tag', 'ടാഗ്', { f: 'anek', w: 700, c: '#1a1917', p: ['box', '#f3ece0', 1, 0.18, 0.4, 0.2] });
look('label', 'l-slant', 'Slant', 'ചരിവ്', { f: 'noto-sans', w: 900, c: '#ffffff', p: ['skew', '#e5482d', 1, 0.05, 0.5, 0.16] });
look('label', 'l-slanty', 'Yellow slant', 'മഞ്ഞ ചരിവ്', { f: 'malini', w: 900, c: '#111111', p: ['skew', '#ffd400', 1, 0.05, 0.5, 0.16] });
look('label', 'l-ticket', 'Ticket', 'ടിക്കറ്റ്', { f: 'baloo', w: 700, c: '#5a1e00', p: ['ticket', '#ffd9a0', 1, 0.2, 0.6, 0.26] });
look('label', 'l-brush', 'Brush', 'ബ്രഷ്', { f: 'karumbi', c: '#ffffff', p: ['brush', '#d62839', 1, 0.2, 0.5, 0.2] });
look('label', 'l-brushb', 'Black brush', 'കറുത്ത ബ്രഷ്', { f: 'nupuram-calligraphy', w: 700, c: '#ffe7a8', p: ['brush', '#111111', 0.95, 0.2, 0.5, 0.2] });
look('label', 'l-under', 'Underline', 'അടിവര', { f: 'gayathri', w: 700, c: '#ffffff', p: ['under', '#ffd23f', 1, 0.2, 0.1, 0.1], s: ['#00000099', 0, 0.02, 0.1] });
look('label', 'l-speech', 'Speech', 'സംഭാഷണം', { f: 'chilanka', c: '#111111', p: ['speech', '#ffffff', 1, 0.45, 0.5, 0.3] });
look('label', 'l-speechb', 'Chat', 'ചാറ്റ്', { f: 'manjari', w: 700, c: '#ffffff', p: ['speech', '#2979ff', 1, 0.5, 0.45, 0.26] });
look('label', 'l-frame', 'Frame', 'ഫ്രെയിം', { f: 'noto-serif', w: 700, c: '#ffffff', p: ['box', '#000000', 0.15, 0, 0.6, 0.35, '#ffffff'] });
look('label', 'l-news', 'News', 'വാർത്ത', { f: 'noto-sans', w: 900, c: '#ffffff', p: ['line', '#b80c09', 1, 0, 0.35, 0.14] });
look('label', 'l-newsb', 'Headline', 'തലവാചകം', { f: 'noto-sans', w: 900, c: '#0b2545', p: ['line', '#ffffff', 1, 0, 0.35, 0.14] });
look('label', 'l-sale', 'Sale', 'വിലക്കുറവ്', { f: 'baloo', w: 800, c: '#ffef5a', k: [['#7a0010', 0.04]], p: ['box', '#e4002b', 1, 0.25, 0.5, 0.22, '#ffef5a'] });
look('label', 'l-pill', 'Pill', 'ഗുളിക', { f: 'anek', w: 700, c: '#ffffff', p: ['box', '#1fa36b', 1, 1, 0.6, 0.22] });
look('label', 'l-note', 'Sticky note', 'കുറിപ്പ്', { f: 'ezhuthu', c: '#3b2f00', p: ['box', '#ffe873', 1, 0.02, 0.45, 0.35], s: ['#00000022', 0, 0.01, 0.02] });

look('kerala', 'k-kasavu', 'Kasavu', 'കസവ്', { f: 'chingam', c: ['#d9a520', '#a8740c', '#7a4f06'], p: ['box', '#fdf8ea', 1, 0.02, 0.6, 0.35, '#c9a227'], k: [['#6b4a05', 0.012]] });
look('kerala', 'k-onam', 'Onam', 'ഓണം', { f: 'keraleeyam', w: 700, c: ['#fff3a3', '#ff9f1c', '#e71d36'], k: [['#ffffff', 0.07], ['#1b5e20', 0.05]], s: ['#00000066', 0, 0.05, 0.1] });
look('kerala', 'k-vishu', 'Vishu', 'വിഷു', { f: 'dyuthi', c: ['#fffbd1', '#ffd000'], k: [['#8a5a00', 0.06]], g: ['#ffcf33', 0.35] });
look('kerala', 'k-pooram', 'Pooram', 'പൂരം', { f: 'uroob', c: ['#fff1b8', '#ffb703', '#d62828'], d: ['#3d0c02', 0.12, 90], g: ['#ff7b00', 0.25] });
look('kerala', 'k-theyyam', 'Theyyam', 'തെയ്യം', { f: 'karuna', w: 700, c: '#ff3b1f', k: [['#1a0500', 0.05], ['#ffd23f', 0.05]], s: ['#000000aa', 0, 0.06, 0.12] });
look('kerala', 'k-mural', 'Mural', 'ചുവർചിത്രം', { f: 'thaara', c: '#7b2d12', k: [['#f4c95d', 0.06], ['#1f4d2b', 0.035]] });
look('kerala', 'k-boat', 'Boat race', 'വള്ളംകളി', { f: 'bahadur', w: 700, c: '#ffffff', k: [['#006d77', 0.1]], s: ['#83c5be', 0.05, 0.07, 0] });
look('kerala', 'k-leaf', 'Banana leaf', 'വാഴയില', { f: 'baloo', w: 700, c: '#f6ffdb', p: ['box', '#2d6a1e', 1, 0.5, 0.6, 0.28, '#7fb84a'] });
look('kerala', 'k-toddy', 'Shap board', 'ഷാപ്പ് ബോർഡ്', { f: 'indira', w: 700, c: '#ffffff', p: ['box', '#0a2a66', 1, 0.03, 0.5, 0.26, '#ffffff'] });
look('kerala', 'k-bus', 'Bus board', 'ബസ് ബോർഡ്', { f: 'tnjoy', w: 700, c: '#ffef3e', p: ['box', '#111111', 1, 0.06, 0.45, 0.2, '#ffef3e'] });
look('kerala', 'k-wed', 'Wedding', 'കല്യാണം', { f: 'nupuram-calligraphy', w: 700, c: ['#fff6d6', '#f0c24e'], k: [['#5b0f1a', 0.05]], s: ['#000000cc', 0, 0.04, 0.18] });
look('kerala', 'k-party', 'Wall slogan', 'ചുവരെഴുത്ത്', { f: 'karumbi', c: '#e10600', k: [['#ffffff', 0.05]] });
look('kerala', 'k-eid', 'Eid', 'പെരുന്നാൾ', { f: 'lasya', c: ['#fff6c9', '#e0b93b'], k: [['#0b3d2e', 0.026]], g: ['#ffe27a', 0.22] });
look('kerala', 'k-xmas', 'Christmas', 'ക്രിസ്മസ്', { f: 'ala', c: '#ffffff', k: [['#b3001b', 0.08]], s: ['#0b5d1e', 0.05, 0.06, 0] });

look('cinema', 'm-title', 'Film title', 'സിനിമാപ്പേര്', { f: 'anek', w: 300, c: '#ffffff', sp: 0.22, s: ['#000000aa', 0, 0.02, 0.2] });
look('cinema', 'm-epic', 'Epic', 'ഇതിഹാസം', { f: 'panmana', c: ['#fffaf0', '#e3c58c', '#b08a4e'], sp: 0.08, k: [['#2a1c08', 0.025]], s: ['#000000', 0, 0.05, 0.25] });
look('cinema', 'm-thrill', 'Thriller', 'ത്രില്ലർ', { f: 'indira', w: 700, c: ['#ffffff', '#c8d0d8'], s: ['#c1121f', 0.02, 0.02, 0.02], sp: 0.04 });
look('cinema', 'm-horror', 'Horror', 'ഭീതി', { f: 'karumbi', c: ['#ffb3a3', '#ff2a1a', '#e01010'], k: [['#240000', 0.05]], g: ['#c00000', 0.32] });
look('cinema', 'm-love', 'Love story', 'പ്രണയകഥ', { f: 'nupuram-calligraphy', w: 700, c: '#fff0f4', k: [['#9c1b45', 0.035]], g: ['#ff4f86', 0.3], s: ['#000000b3', 0, 0.03, 0.14] });
look('cinema', 'm-mass', 'Mass', 'മാസ്', { f: 'keram', w: 700, c: ['#ffffff', '#ffd166', '#e85d04'], k: [['#000000', 0.05]], d: ['#370617', 0.13, 60], it: true });
look('cinema', 'm-credit', 'Credits', 'ക്രെഡിറ്റ്', { f: 'manjari', w: 400, c: '#f1ede4', sp: 0.05, ln: 1.6 });
look('cinema', 'm-doc', 'Documentary', 'ഡോക്യുമെന്ററി', { f: 'noto-serif', w: 400, c: '#ffffff', sp: 0.03, s: ['#000000aa', 0, 0.02, 0.14] });
look('cinema', 'm-blue', 'Night city', 'നഗരരാത്രി', { f: 'nupuram', w: 300, c: '#d7ecff', sp: 0.14, g: ['#3f8cff', 0.35] });
look('cinema', 'm-burn', 'Burnt', 'കരിഞ്ഞത്', { f: 'rachana', w: 700, c: ['#ffe8c2', '#e76f51'], s: ['#000000cc', 0.02, 0.04, 0.12], blend: 'screen' });

look('fun', 'f-candy', 'Candy', 'മിഠായി', { f: 'baloo', w: 800, c: ['#ff4fa0', '#ff9500', '#12a5f4'], a: 0, k: [['#ffffff', 0.075], ['#5a1a86', 0.045]], s: ['#00000066', 0, 0.07, 0.1] });
look('fun', 'f-comic', 'Comic', 'കോമിക്', { f: 'karumbi', c: '#ffe600', k: [['#000000', 0.07]], s: ['#e5002b', 0.06, 0.06, 0] });
look('fun', 'f-rainbow', 'Rainbow', 'മഴവില്ല്', { f: 'malini', w: 900, c: ['#ff5e5e', '#ffb84d', '#ffee58', '#66d17a', '#4db6ff', '#a97bff'], a: 0, k: [['#ffffff', 0.06]], s: ['#00000055', 0, 0.05, 0.08] });
look('fun', 'f-bubble', 'Bubble', 'കുമിള', { f: 'baloo', w: 800, c: ['#ffffff', '#8fe0ff'], k: [['#0069a8', 0.095]], s: ['#003a5c', 0, 0.07, 0] });
look('fun', 'f-dots', 'Dots', 'കുത്തുകൾ', { f: 'nupuram-dots', c: '#ffffff', g: ['#ff9d00', 0.25] });
look('fun', 'f-kid', 'Kids', 'കുട്ടികൾ', { f: 'ala', c: '#f5226f', k: [['#ffffff', 0.075], ['#1f6fe0', 0.05]], s: ['#00000055', 0, 0.06, 0.1] });
look('fun', 'f-shock', 'Shock', 'ഞെട്ടൽ', { f: 'keram', w: 700, c: '#ffffff', k: [['#e5002b', 0.09], ['#ffe600', 0.06]], it: true });
look('fun', 'f-slime', 'Slime', 'പച്ചപ്പശ', { f: 'ala', c: ['#eaff8f', '#7ed957'], k: [['#1d3b09', 0.06]], s: ['#1d3b09', 0, 0.08, 0] });
look('fun', 'f-meme', 'Meme', 'ട്രോൾ', { f: 'noto-sans', w: 900, c: '#ffffff', k: [['#000000', 0.11]] });
look('fun', 'f-cotton', 'Cotton', 'പഞ്ഞി', { f: 'arima', w: 700, c: '#ffffff', k: [['#ffb3c6', 0.08]], g: ['#ffd6e0', 0.3] });

look('hand', 'h-pen', 'Pen', 'പേന', { f: 'ezhuthu', c: '#ffffff', k: [['#00000059', 0.02]], s: ['#000000d9', 0, 0.02, 0.16] });
look('hand', 'h-ink', 'Blue ink', 'നീലമഷി', { f: 'chilanka', c: '#1b3a93', p: ['line', '#fffdf4', 0.96, 0.08, 0.3, 0.16] });
look('hand', 'h-chalk', 'Chalk', 'ചോക്ക്', { f: 'chilanka', c: '#f4f4ee', p: ['box', '#254336', 1, 0.06, 0.5, 0.3, '#8a5a2b'] });
look('hand', 'h-letter', 'Letter', 'കത്ത്', { f: 'lekha', c: '#4a2f16', p: ['box', '#f3e3c3', 1, 0.03, 0.5, 0.34] });
look('hand', 'h-callig', 'Calligraphy', 'കാലിഗ്രഫി', { f: 'nupuram-calligraphy', w: 700, c: '#ffffff', s: ['#000000e6', 0.02, 0.04, 0.17] });
look('hand', 'h-marker', 'Marker', 'മാർക്കർ', { f: 'karuna', w: 700, c: '#111111', p: ['brush', '#fff04d', 0.95, 0.2, 0.4, 0.12] });
look('hand', 'h-love', 'Love note', 'പ്രണയക്കുറിപ്പ്', { f: 'ezhuthu', c: '#ff4d6d', k: [['#ffffff', 0.05]], s: ['#00000044', 0, 0.03, 0.08] });
look('hand', 'h-soft', 'Soft script', 'മൃദു ലിപി', { f: 'nupuram-calligraphy', c: '#fff3e2', g: ['#c97b2e', 0.2], s: ['#000000cc', 0, 0.02, 0.14] });

look('retro', 'r-seventies', 'Seventies', 'എഴുപതുകൾ', { f: 'uroob', c: '#ffb703', k: [['#fb8500', 0.05], ['#9b2226', 0.05]], s: ['#3d0c02', 0.05, 0.07, 0] });
look('retro', 'r-vhs', 'VHS', 'VHS', { f: 'noto-sans', w: 700, c: '#ffffff', s: ['#ff004ccc', 0.03, 0, 0], g: ['#00e5ff', 0.12] });
look('retro', 'r-synth', 'Synthwave', 'സിന്ത്', { f: 'nupuram-display', c: ['#fdf0ff', '#ff5edb', '#3d1a78'], k: [['#7df9ff', 0.02]], g: ['#ff2dc4', 0.35] });
look('retro', 'r-type', 'Typewriter', 'ടൈപ്പ്റൈറ്റർ', { f: 'meera', c: '#2b2620', p: ['line', '#efe4cc', 1, 0, 0.25, 0.12] });
look('retro', 'r-poster', 'Old poster', 'പഴയ പോസ്റ്റർ', { f: 'sundar', c: '#f7e1a0', k: [['#a4161a', 0.07]], s: ['#1b263b', 0.06, 0.06, 0] });
look('retro', 'r-radio', 'Radio', 'റേഡിയോ', { f: 'tnjoy', w: 700, c: '#fff1d6', k: [['#2a6f6b', 0.08]], s: ['#d1495b', 0.05, 0.06, 0] });
look('retro', 'r-calendar', 'Calendar', 'കലണ്ടർ', { f: 'chingam', c: ['#fff7ae', '#ff7b54'], k: [['#590d22', 0.06]], s: ['#000000aa', 0.03, 0.05, 0.02] });
look('retro', 'r-stamp', 'Stamp', 'സീൽ', { f: 'indira', w: 700, c: '#c1121f', p: ['box', '#ffffff', 0, 0.08, 0.4, 0.22, '#c1121f'], sp: 0.05 });
