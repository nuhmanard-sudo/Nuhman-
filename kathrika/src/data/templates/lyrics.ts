/** The sample lines were written for these templates; people replace them with their own. */
import { CARD, film, type Film, type Words } from './kit';

const C = 'lyric';
/** One line after another, each `len` beats. */
const lines = (m: Film, at: number, len: number, look: string, list: string[], o: Words | ((i: number) => Words)) => list.forEach((w, i) => m.text(w, at + i * len, len - 0.25, look, typeof o === 'function' ? o(i) : o));

film(C, 'lyr-glow', 'Glowing lyrics', 'തിളങ്ങുന്ന വരികൾ', { tune: 'romance' }, (m) => {
  m.back('gold-bokeh?f2a65a,772f1a,120608', 26); lines(m, 1, 6, 'n-white', ['മഴ തോർന്ന വഴിയിൽ\nനിന്റെ കാലൊച്ച കേട്ടു', 'ഒരു കാറ്റു പോലെ\nനീ വന്നു പോയി', 'ഇലകൾ പറഞ്ഞു\nനിന്റെ പേര് മാത്രം', 'ഞാനത് കേട്ടു\nചിരിച്ചു നിന്നു'], { s: 9.6, ln: 1.5, kara: ['#ffd166', 'fill'], in: 't-soft-in' }); m.fx('dust-motes', 0, 26, 0.7);
});
film(C, 'lyr-rain', 'Rainy status', 'മഴ സ്റ്റാറ്റസ്', { tune: 'rain', grade: ['monsoon', 0.6] }, (m) => {
  m.clip('rain-window', 10, { z: [1, 1.1], trans: ['dissolve', 1.5] }); m.clip('city-night', 10, { z: [1.1, 1], fx: ['monsoon', 0.6] }); lines(m, 0.8, 4.8, 'h-pen', ['പുറത്ത് മഴ', 'അകത്ത് നീ', 'രണ്ടും തോരാതെ', 'പെയ്തുകൊണ്ടിരിക്കുന്നു'], (i) => ({ y: [-0.1, 0.02, -0.06, 0.05][i], s: [15, 16, 13, 10][i], in: 't-swipe-in' })); m.hit('rain', 0, 0.5); m.hit('thunder-far', 9, 0.4);
});
film(C, 'lyr-neon', 'Neon lyrics', 'നിയോൺ വരികൾ', { tune: 'synth' }, (m) => {
  m.back('neon-rings', 25); lines(m, 0.5, 4, 'n-pink', ['രാത്രി', 'ഉറങ്ങാത്ത നഗരം', 'നിന്റെ കണ്ണിലെ', 'വെളിച്ചം തേടി', 'ഞാൻ', 'നടന്നു'], (i) => ({ s: [24, 11, 13, 14, 32, 22][i], y: i % 2 ? 0.08 : -0.08, in: 't-flick-in', loop: 'tl-neon', st: i % 2 ? { glow: { c: '#19c8ff', size: 0.5 }, strokes: [{ c: '#19c8ff', w: 0.025 }] } : {} })); m.hit('power-on', 0, 0.5);
});
film(C, 'lyr-type', 'Typewriter letter', 'ടൈപ്പ്റൈറ്റർ കത്ത്', { tune: 'ambient' }, (m) => {
  m.back('paper?efe6d0,d6c6a4,8a7350', 17); m.text('പ്രിയപ്പെട്ട നിനക്ക്,\nഎഴുതാൻ ഒരുപാടുണ്ട്.\nപക്ഷേ ഓരോ വരിയും\nനിന്റെ പേരിൽ തുടങ്ങി\nനിന്റെ പേരിൽ തീരുന്നു.\n— ഞാൻ', 0.5, 16.5, 'r-type', { y: -0.04, s: 7.6, al: 'l', ln: 2.1, in: ['t-type-in', 9.5], st: { bg: undefined } }); for (let i = 0; i < 5; i++) m.hit('typewriter', 0.5 + i * 2, 0.5);
});
film(C, 'lyr-kara', 'Karaoke', 'കരോക്കെ', { tune: 'nadan', r: '16:9' }, (m) => {
  m.back('coconut-grove', 12, { trans: ['dissolve', 1.5] }); m.back('backwater', 13); m.text('പാട്ടിന്റെ പേര്', 0.3, 3.4, 'k-boat', { y: -0.1, s: 13, in: 't-heavy-in' }); m.text('പാടിയത്: നിങ്ങൾ', 0.8, 2.9, 'c-clean', { y: 0.1, s: 6.5 });
  lines(m, 4, 5.2, 'c-kara', ['ഓളങ്ങൾ താളമിട്ടു പാടി', 'തീരങ്ങൾ ഏറ്റു പാടി', 'കാറ്റേ നീ കൂടെ വാ', 'ഈ വഴി നമുക്കൊന്നായ് പോകാം'], { y: 0.33, s: 9.4, kara: ['#ffd23f', 'fill'] });
});
film(C, 'lyr-big', 'Big words', 'വലിയ വാക്കുകൾ', { tune: 'hiphop' }, (m) => {
  const w: [string, number, string, string, string][] = [['ഞാൻ', 34, 't-slam-in', '#f3ece0', '#1a1917'], ['വീണിടത്ത്', 15, 't-left-in', '#1a1917', '#e5482d'], ['നിന്ന്', 28, 't-heavy-in', '#ffe14d', '#1a1917'], ['എഴുന്നേറ്റു', 15, 't-up-in', '#1a1917', '#f3ece0'], ['പിന്നെ', 24, 't-karate-in', '#f3ece0', '#2c4bd8'], ['ഓടി', 38, 't-stretch-in', '#1a1917', '#ffe14d'], ['ഓടി', 44, 't-slam-in', '#ffe14d', '#1a1917'], ['ജയിച്ചു!', 21, 't-explode-in', '#ffffff', '#e5482d']];
  w.forEach(([t, s, a, c, b], i) => { m.back('color:' + b, i === 7 ? 4 : 2); m.text(t, i * 2, i === 7 ? 4 : 2, 'b-heavy', { s, c, in: [a, 0.45], out: ['t-fade-out', 0.05], loop: i === 7 ? 'tl-beat' : undefined, st: { shadow: undefined } }); m.hit(i % 2 ? 'whoosh-short' : 'thud', i * 2, 0.5); }); m.fx('film-grain', 0, 18, 0.4, { all: true }); m.hit('cheer', 14, 0.5);
});
film(C, 'lyr-love', 'Love status', 'പ്രണയ സ്റ്റാറ്റസ്', { tune: 'waltz', grade: ['blush', 0.4] }, (m) => {
  m.back('silk?5a1030,c2185b,ffc1d9', 27); m.win('couple', 0.5, 26.5, [0, -0.12, 0.74, 0.416], { mask: 'heart', in: 'pop-in', loop: 'l-beat' }); lines(m, 2, 6, 'm-love', ['നിന്നെ കണ്ട നാൾ മുതൽ', 'എന്റെ വഴികളെല്ലാം', 'നിന്നിലേക്കാണ്', 'എന്നും എപ്പോഴും'], { y: 0.25, s: 10, in: 't-soft-in', kara: ['#ffd1dc', 'pop'] }); m.fx('hearts', 0, 27, 0.7); m.hit('heartbeat', 0, 0.5);
});
film(C, 'lyr-sad', 'Lonely status', 'ഒറ്റയ്ക്ക്', { tune: 'sad', grade: ['noir', 0.8] }, (m) => {
  m.clip('viewpoint', 9, { z: [1, 1.12], trans: ['fade-black', 1.5] }); m.clip('rain-window', 9, { z: [1.12, 1] }); lines(m, 1, 4.2, 'c-serif', ['ചിലർ വരും', 'വെളിച്ചം തരും', 'പിന്നെ പോകും', 'ഇരുട്ടിന്റെ വില പഠിപ്പിച്ച്'], (i) => ({ y: 0.3, s: i === 3 ? 7.6 : 11, in: 't-blur-in' })); m.fx('film-scratch', 0, 18, 0.4, { all: true }); m.hit('wind', 0, 0.3);
});
film(C, 'lyr-player', 'Music player', 'മ്യൂസിക് പ്ലെയർ', { tune: 'lofi', grade: ['dreamy', 0.4] }, (m) => {
  const a = m.back('viewpoint', 24, { fx: ['blur', 1] }); a.slot = 0; m.slots = 1; m.win('viewpoint', 0.3, 23.7, [0, -0.13, 0.74, 0.416], { slot: 0, edge: { c: '#ffffff', w: 0, shadow: 70 }, round: 0.08, in: 'soft-in' });
  m.text('പാട്ടിന്റെ പേര്', 0.8, 23.2, 'b-heavy', { x: -0.13, y: 0.13, s: 8, al: 'l', w: 0.6 }); m.text('ഗായകർ · ആൽബം', 1.2, 22.8, 'c-clean', { x: -0.17, y: 0.18, s: 5, op: 0.8, al: 'l', w: 0.6 }); lines(m, 2, 5.4, 'c-clean', ['നിലാവു വീണ മുറ്റത്ത്', 'നമ്മൾ മിണ്ടാതെ ഇരുന്നു', 'പറയാതെ പറഞ്ഞതെല്ലാം', 'ഇന്നും കേൾക്കാം'], { y: 0.3, s: 7.6, in: 't-lrise-in', kara: ['#ffd23f', 'color'] }); m.hit('vinyl', 0, 0.4);
});
film(C, 'lyr-bars', 'Audio spectrum', 'ഓഡിയോ സ്പെക്ട്രം', { tune: 'house' }, (m) => {
  m.back('equaliser', 24); m.win('concert', 0.2, 23.8, [0, -0.17, 0.62, 0.349], { mask: 'circle', edge: { c: '#ffffff', w: 1.2, shadow: 50 }, in: 'zoom-in', loop: 'l-pulse' }); m.text('പുതിയ പാട്ട്', 0.8, 23.2, 'b-heavy', { y: 0.09, s: 13, in: 't-mid-in' }); m.text('ഇപ്പോൾ കേൾക്കൂ', 1.6, 22.4, 'l-pill', { y: 0.19, s: 6.4 }); m.fx('beat-zoom', 0, 24, 0.35, { all: true });
});
film(C, 'lyr-sea', 'Sea of words', 'കടൽ കവിത', { tune: 'ambient', grade: ['d-sea', 0.5] }, (m) => {
  m.clip('beach-top', 8, { z: [1, 1.15], trans: ['wave-wipe', 1.5] }); m.clip('sunset', 9, { z: [1.15, 1] }); lines(m, 0.8, 4, 'h-callig', ['തിര പിൻവാങ്ങും', 'തീരം കാത്തിരിക്കും', 'വീണ്ടും വരുമെന്ന', 'ഒറ്റ വാക്കിൽ'], (i) => ({ y: [-0.2, -0.05, -0.28, -0.16][i], s: [11, 10, 10, 13][i], in: 't-wave-in' })); m.hit('sea', 0, 0.6);
});
film(C, 'lyr-polaroid', 'Memory card status', 'ഓർമ്മക്കാർഡ്', { tune: 'lofi', grade: ['polaroid', 0.6] }, (m) => {
  m.back('gold-bokeh?e0a96d,6b4226,1c120b', 22); const cards = ['couple', 'chaya', 'viewpoint'].map((x, i) => m.win(x, i * 7, i === 2 ? 8 : 7.6, [0, 0, 0.8, 0.46], { edge: { ...CARD, foot: 20 }, rot: [-3, 2, -1][i], in: ['tilt-in', 0.7], out: i === 2 ? undefined : ['fade-out', 0.4] })); ['നീ ചിരിച്ച നിമിഷം\nഞാൻ സൂക്ഷിച്ചു', 'ചൂടാറിയ ചായയും\nതീരാത്ത കഥകളും', 'ബാക്കി വച്ചത്\nഈ വെളിച്ചം മാത്രം'].forEach((w, i) => m.foot(cards[i], w, i * 7 + 1, i === 2 ? 7 : 5.8, 'h-pen', { s: 6.4, ln: 1.35, c: '#3a2a1c', in: ['t-type-in', 1.5], st: { shadow: undefined, strokes: undefined } })); m.hit('vinyl', 0, 0.4); [0, 7, 14].forEach((b) => m.hit('shutter', b, 0.5));
});
