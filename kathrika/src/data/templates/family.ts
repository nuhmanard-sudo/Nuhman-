import { CARD, film, GOLD, WHITE } from './kit';

const C = 'fam';
film(C, 'bday-pop', 'Birthday party', 'പിറന്നാൾ പാർട്ടി', { tune: 'party', grade: ['juicy', 0.4] }, (m) => {
  m.back('confetti?ff5d8f,ffd23f,3aa0ff', 6, { trans: ['circle-open', 0.8] }); m.text('ഹാപ്പി\nബർത്ത്ഡേ!', 0.3, 5.7, 'f-candy', { y: -0.08, s: 17, in: 't-drop-in', loop: 'tl-jump' }); m.text('അമ്മു', 2, 4, 'd-purple', { y: 0.2, s: 19, in: 't-elastic-in' });
  ['friends', 'kite', 'couple', 'friends'].forEach((x, i) => m.clip(x, 4, { trans: [['star-open', 'heart-open', 'circle-open', 'star-open'][i], 0.8], z: i % 2 ? [1.12, 1] : [1, 1.12] }));
  m.text('കേക്ക് മുറിച്ചു!', 6.5, 3, 'c-pink', { y: 0.34, s: 9.5, in: 't-pop-in' }); m.text('ഡാൻസ് ടൈം', 10.5, 3, 'c-pink', { y: 0.34, s: 10.5, in: 't-pop-in' }); m.text('സമ്മാനപ്പൊതികൾ', 14.5, 3, 'c-pink', { y: 0.34, s: 9.5, in: 't-pop-in' });
  m.back('sunburst?ff9ff3,feca57,ffffff', 8); m.win('kite', 22.3, 7.7, [0, -0.1, 0.7, 0.394], { mask: 'circle', edge: { c: '#ffffff', w: 2, shadow: 40 }, in: 'pop-in', loop: 'l-sway' }); m.text('ആയിരം\nജന്മദിനാശംസകൾ', 23, 7, 'f-candy', { y: 0.26, s: 11, in: 't-elastic-in', loop: 'tl-wave' });
  m.fx('balloons', 0, 6, 0.8); m.fx('confetti', 22, 8, 0.8); m.hit('party-horn', 0, 0.6); [6, 10, 14, 18, 22].forEach((b) => m.hit('pop', b, 0.7)); m.hit('cheer', 22, 0.6); m.hit('tada', 2, 0.5);
});
film(C, 'bday-gold', 'Birthday in gold', 'സ്വർണ പിറന്നാൾ', { tune: 'house' }, (m) => {
  m.back('gold-bokeh?f2c14e,5a4210,0a0805', 6, { trans: ['glitter-wipe', 1] }); m.text('ഇന്ന് നിന്റെ ദിവസം', 0.5, 5.5, 'g-foil', { s: 10, in: 't-focus-in' });
  ['viewpoint', 'couple', 'friends'].forEach((x, i) => m.clip(x, 4, { trans: ['glitter-wipe', 1], z: i % 2 ? [1.15, 1] : [1, 1.15], filter: ['noir', 0.7] }));
  m.back('gold-bokeh?f2c14e,5a4210,0a0805', 10); m.win('viewpoint', 18.4, 9.6, [0, -0.15, 0.66, 0.42], { edge: { c: '#e8b923', w: 0.8, shadow: 50 }, round: 0.08, in: 'soft-in' });
  m.text('ജന്മദിനാശംസകൾ', 19.2, 8.8, 'g-block', { y: 0.15, s: 9.4, in: 't-mid-in', loop: 'tl-shine' }); m.text('രോഹിത്', 20, 8, 'g-foil', { y: 0.25, s: 12 }); m.fx('gold-frame', 0, 28, 0.7, { all: true }); m.hit('riser-quick', 3, 0.4); m.hit('sparkle', 6, 0.5); m.hit('tada', 18, 0.6);
});
film(C, 'bday-first', 'First birthday', 'ഒന്നാം പിറന്നാൾ', { tune: 'kids', grade: ['porcelain', 0.5] }, (m) => {
  m.back('soft-clouds?a7e3ff,ffd6ec,ffffff', 6, { trans: ['circle-close', 0.8] }); m.text('1', 0.3, 5.7, 'd-toy', { y: -0.12, s: 60, in: 't-elastic-in', loop: 'tl-bounce', st: { font: 'baloo' } }); m.text('കുഞ്ഞാവയ്ക്ക്\nഒന്നാം പിറന്നാൾ', 1.3, 4.7, 'f-bubble', { y: 0.2, s: 11, in: 't-wpop-in' });
  ['kite', 'friends', 'kite', 'couple', 'kite'].forEach((x, i) => m.clip(x, 4, { trans: [['push', 'cube', 'circle-open', 'flip-side', 'circle-close'][i], 0.8], z: i % 2 ? [1.1, 1] : [1, 1.1] }));
  ['ആദ്യ ചിരി', 'ആദ്യ ചുവട്', 'ആദ്യ വാക്ക്', 'ആദ്യ മഴ', 'ആദ്യ കേക്ക്'].forEach((w, i) => m.text(w, 6.5 + i * 4, 3, 'f-kid', { y: 0.34, s: 13, in: 't-drop-in' }));
  m.back('soft-clouds?a7e3ff,ffd6ec,ffffff', 8); m.win('kite', 26.4, 7.6, [0, -0.1, 0.72, 0.405], { mask: 'circle', edge: { c: '#ffffff', w: 2.2, shadow: 35 }, in: 'pop-in', loop: 'l-float' }); m.text('വളരൂ വാവേ,\nസ്നേഹത്തോടെ', 27.2, 6.8, 'f-bubble', { y: 0.25, s: 11.5 });
  m.fx('balloons', 0, 6, 0.5); m.fx('confetti', 6, 20, 0.35); m.fx('balloons', 26, 8, 0.5); [6, 10, 14, 18, 22, 26].forEach((b) => m.hit('bubble-pop', b, 0.7)); m.hit('boing', 0.3, 0.5);
});
film(C, 'bday-string', 'Birthday photo string', 'പിറന്നാൾ ഫോട്ടോമാല', { tune: 'happy', grade: ['honey', 0.4] }, (m) => {
  m.back('paper-waves?ff8fab,ffc2d1,fff0f3', 28); m.text('ഹാപ്പി ബർത്ത്ഡേ\nചങ്കേ!', 0.4, 27.6, 'd-red', { y: -0.36, s: 11.5, in: 't-heavy-in', loop: 'tl-swing' });
  ['friends', 'viewpoint', 'kite', 'couple', 'concert', 'friends'].forEach((x, i) => m.win(x, 2 + i * 3, 26 - i * 3, [[-0.24, 0.24][i % 2], [-0.14, 0.09, 0.32][Math.floor(i / 2)], 0.42, 0.18], { edge: { c: '#ffffff', w: 1.6, foot: 4, shadow: 45 }, rot: [-6, 5, 4, -5, -3, 6][i], in: ['drop-in', 0.6], loop: 'l-swing' }));
  m.fx('confetti', 0, 28, 0.6); for (let i = 0; i < 6; i++) m.hit('shutter', 2 + i * 3, 0.6); m.hit('party-horn', 21, 0.5);
});
film(C, 'baby-name', 'Naming ceremony', 'പേരിടീൽ', { tune: 'calm', grade: ['peach', 0.4] }, (m) => {
  m.back('soft-clouds?fff1d6,ffd9b8,ffffff', 16); m.stick('flourish', 0.3, 15.7, { y: -0.4, s: 0.7, c: '#c9853d' }); m.text('പേരിടീൽ ചടങ്ങ്', 0.6, 15.4, 'h-callig', { y: -0.32, s: 10.5, c: '#8a4b1f', st: { shadow: undefined }, in: 't-soft-in' });
  m.win('kite', 1.5, 14.5, [0, -0.09, 0.66, 0.371], { mask: 'circle', edge: { c: '#ffffff', w: 2, shadow: 40 }, in: 'soft-in', loop: 'l-breathe' });
  m.text('ഞങ്ങളുടെ കുഞ്ഞിന്റെ', 3, 13, 'b-serif', { y: 0.13, s: 6.4, c: '#8a4b1f', st: { shadow: undefined } }); m.text('ആദ്യത്തെ പേരുവിളി', 3.8, 12.2, 'k-kasavu', { y: 0.222, s: 8.6 }); m.text('ജൂൺ 14, രാവിലെ 11 മണി\nഞങ്ങളുടെ വീട്ടിൽ', 5, 11, 'b-serif', { y: 0.35, s: 6, c: '#8a4b1f', ln: 1.5, st: { shadow: undefined }, in: 't-lrise-in' });
  m.fx('jasmine-fall', 0, 16, 0.4); m.hit('kaimani', 0.5, 0.4); m.hit('twinkle-up', 3.8, 0.5);
});
film(C, 'baby-months', 'Baby, month by month', 'മാസം തോറും', { tune: 'kids', grade: ['fresh', 0.4] }, (m) => {
  m.back('paper-waves?ffd166,06d6a0,118ab2', 28); m.text('എന്റെ ആദ്യ വർഷം', 0.2, 27.8, 'f-kid', { y: -0.4, s: 10, in: 't-drop-in' });
  const s = ['kite', 'friends', 'couple', 'viewpoint'];
  for (let i = 0; i < 12; i++) m.win(s[i % 4], 1 + i * 1.6, 27 - i * 1.6, [[-0.31, 0, 0.31][i % 3], -0.24 + Math.floor(i / 3) * 0.19, 0.28, 0.155], { edge: { c: '#ffffff', w: 1, shadow: 30 }, round: 0.2, in: ['pop-in', 0.4] });
  for (let i = 0; i < 12; i++) m.text(String(i + 1), 1.4 + i * 1.6, 26.6 - i * 1.6, 'l-pill', { x: [-0.41, -0.1, 0.21][i % 3], y: -0.31 + Math.floor(i / 3) * 0.19, s: 5, st: { bg: { shape: 'box', c: '#ff5d8f', a: 1, r: 1, px: 0.5, py: 0.2 } }, in: ['t-pop-in', 0.3] });
  m.text('എത്ര പെട്ടെന്ന്!', 21, 7, 'd-purple', { y: 0.45, s: 9, in: 't-wpop-in' }); for (let i = 0; i < 12; i++) m.hit('pop', 1 + i * 1.6, 0.6); m.hit('tada', 21, 0.5);
});
film(C, 'mother-love', 'For mother', 'അമ്മയ്ക്ക്', { tune: 'romance', grade: ['cozy', 0.5] }, (m) => {
  m.clip('nilavilakku', 5, { z: [1, 1.1], trans: ['dissolve', 1.5] }); m.text('അമ്മ', 0.8, 4, 'h-callig', { y: -0.24, s: 26, in: 't-soft-in' });
  ['viewpoint', 'sadya', 'kite'].forEach((x, i) => m.clip(x, 5, { z: i % 2 ? [1.1, 1] : [1, 1.1], trans: ['light-leak', 1.5] }));
  ['വിളിക്കാൻ ഏറ്റവും\nഎളുപ്പമുള്ള പേര്', 'വിശക്കും മുമ്പേ\nവിളമ്പുന്ന കൈ', 'വീഴും മുമ്പേ\nതാങ്ങുന്ന തണൽ'].forEach((w, i) => m.text(w, 5.8 + i * 5, 3.8, 'h-pen', { y: 0.32, s: 9, in: 't-lrise-in' }));
  m.back('silk?7a3b2e,d99a6c,ffe6cc', 7); m.win('couple', 20.5, 6.5, [0, -0.1, 0.72, 0.42], { edge: CARD, rot: -2, in: 'soft-in' }); m.text('നന്ദി അമ്മേ', 21.5, 5.5, 'h-callig', { y: 0.25, s: 14, in: 't-soft-in' }); m.fx('light-leak', 0, 27, 0.35, { all: true }); m.hit('harp', 0, 0.4);
});
film(C, 'father-hero', 'For father', 'അച്ഛന്', { tune: 'hills', grade: ['daylight', 0.5] }, (m) => {
  m.clip('viewpoint', 5, { z: [1, 1.12], trans: ['wipe', 1] }); m.text('അച്ഛൻ', 0.6, 4.2, 'b-heavy', { y: -0.3, s: 24, in: 't-up-in' });
  ['highway', 'village-path', 'friends'].forEach((x, i) => m.clip(x, 5, { z: i % 2 ? [1.1, 1] : [1, 1.1], trans: ['wipe', 1] })); ['കൈപിടിച്ച് നടത്തി', 'വഴി കാട്ടി', 'എന്നും കൂടെ നിന്നു'].forEach((w, i) => m.text(w, 5.6 + i * 5, 3.8, 'l-under', { y: 0.33, s: 9.4, in: 't-lwipe-in' }));
  m.clip('viewpoint', 7, { z: [1.12, 1], filter: ['noir', 0.8] }); m.text('എന്റെ ആദ്യത്തെ\nഹീറോ', 20.8, 6, 'g-foil', { y: 0.27, s: 13, in: 't-focus-in' }); m.hit('page', 5, 0.4); m.hit('cine-hit', 20.5, 0.4);
});
film(C, 'friends-chunks', 'Friends forever', 'ചങ്ക്സ്', { tune: 'claps', grade: ['juicy', 0.5] }, (m) => {
  m.clip('friends', 4, { z: [1, 1.2], trans: ['shake-cut', 0.6] }); m.text('ചങ്ക്സ്', 0, 4, 'f-comic', { s: 27, in: 't-slam-in', loop: 'tl-wiggle' });
  ['highway', 'chaya', 'beach-top', 'concert', 'friends', 'biriyani'].forEach((x, i) => m.clip(x, 3, { trans: [['whip', 'shake-cut', 'spin'][i % 3], 0.6], z: i % 2 ? [1.12, 1] : [1, 1.12] })); ['ഒരു പ്ലാൻ ഇട്ടാൽ', 'ചായ ഉറപ്പ്', 'ട്രിപ്പ് മാറ്റിവച്ചു', 'പക്ഷേ വൈബ് പൊളി', 'ആരും പോകണ്ട', 'ബിരിയാണി വന്നു!'].forEach((w, i) => m.text(w, 4.3 + i * 3, 2.5, 'l-speech', { x: i % 2 ? 0.07 : -0.07, y: i % 2 ? 0.28 : -0.3, s: 7.6, w: 0.7, in: 't-pop-in' }));
  m.clip('viewpoint', 6, { z: [1.15, 1] }); m.text('കൂട്ടിന്\nകാലഹരണമില്ല', 22.5, 5.5, 'm-mass', { y: 0.22, s: 12, in: 't-heavy-in' }); [4, 7, 10, 13, 16, 19, 22].forEach((b, i) => m.hit(['whoosh-short', 'pop', 'swish'][i % 3], b - 0.2, 0.6)); m.hit('hey', 0, 0.6); m.hit('sad-trombone', 10.3, 0.35);
});
film(C, 'house-warm', 'House warming', 'ഗൃഹപ്രവേശം', { tune: 'nadan', grade: ['kasavu', 0.4] }, (m) => {
  m.clip('tharavadu', 5, { z: [1, 1.12], trans: ['doors', 1] }); m.text('ഗൃഹപ്രവേശം', 0.6, 4.2, 'k-leaf', { y: -0.3, s: 11.5, in: 't-heavy-in' });
  m.back('kasavu', 14); m.win('tharavadu', 5.6, 13.4, [0, -0.17, 0.8, 0.24], { edge: GOLD, round: 0.06, in: 'tilt-in' }); m.text('പുതിയ വീട്, പുതിയ തുടക്കം', 6.8, 12.2, 'b-serif', { y: -0.005, s: 6.4, c: '#6b4a05', st: { shadow: undefined } });
  m.text('സെപ്റ്റംബർ 5, രാവിലെ 9.15', 8, 11, 'k-leaf', { y: 0.066, s: 6.6 }); m.text('പാലുകാച്ചലിനും ഊണിനും\nനിങ്ങളും വേണം', 9.2, 9.8, 'k-boat', { y: 0.17, s: 7.2, in: 't-lrise-in' }); m.text('ജോസഫും കുടുംബവും', 10.5, 8.5, 'b-serif', { y: 0.27, s: 6.4, c: '#6b4a05', st: { shadow: undefined } });
  m.hit('door-slam', 4.3, 0.3); m.hit('temple-bell', 5, 0.5); m.hit('kaimani', 8, 0.5);
});
film(C, 'pet-star', 'My pet', 'എന്റെ കുറുമ്പൻ', { tune: 'funny', grade: ['clear', 0.6] }, (m) => {
  m.back('stripes?ffb703,fb8500,ffffff', 4, { trans: ['circle-open', 0.7] }); m.text('ഇതാണ്\nഞങ്ങളുടെ ബോസ്', 0.3, 3.7, 't-berry', { s: 13, in: 't-wpop-in' }); ['kite', 'village-path', 'friends', 'beach-top', 'kite'].forEach((x, i) => m.clip(x, 4, { trans: [['circle-close', 'swap', 'zigzag'][i % 3], 0.7], z: i % 2 ? [1.15, 1] : [1, 1.15] }));
  ['ജോലി: ഉറക്കം', 'ഇഷ്ടം: ബിസ്കറ്റ്', 'പേടി: കുളി', 'കുറ്റം: ചെരിപ്പ് കടി', 'ശിക്ഷ: ഉമ്മ'].forEach((w, i) => m.text(w, 4.4 + i * 4, 3.3, 'l-note', { y: 0.32, s: 9, rot: i % 2 ? 3 : -3, in: 't-pop-in' })); m.fx('hearts', 20, 4, 0.7);
  [4, 8, 12, 16, 20].forEach((b, i) => m.hit(['dog', 'crunch', 'splat', 'record-scratch', 'kiss'][i], b, 0.6));
});
film(C, 'family-reel', 'Family memories', 'ഓർമ്മച്ചെപ്പ്', { tune: 'lofi', grade: ['film200', 0.8] }, (m) => {
  m.back('countdown', 4, { trans: ['flash', 0.6] }); m.text('ഓർമ്മച്ചെപ്പ്', 0.5, 3.5, 'r-type', { s: 10, in: 't-type-in' }); ['tharavadu', 'village-path', 'friends', 'sadya', 'kite', 'viewpoint'].forEach((x, i) => m.clip(x, 4, { trans: ['film-burn', 1], fx: ['home-movie', 0.8], z: i % 2 ? [1.08, 1] : [1, 1.08] }));
  ['1998 · തറവാട്', 'സ്കൂളിലേക്കുള്ള വഴി', 'കൂട്ടുകാർ', 'ഞായറാഴ്ച ഊണ്', 'അവധിക്കാലം'].forEach((w, i) => m.text(w, 4.6 + i * 4, 3, 'r-type', { y: 0.36, s: 6.6, in: 't-type-in' })); m.text('തിരിച്ചുകിട്ടാത്ത\nനല്ല കാലം', 24.6, 3.4, 'h-callig', { s: 11.5 });
  m.fx('film-dust', 0, 28, 0.6, { all: true }); m.hit('projector', 0, 0.5); m.hit('shutter', 4, 0.5);
});
film(C, 'school-days', 'School days', 'സ്കൂൾ കാലം', { tune: 'happy', grade: ['daylight', 0.4] }, (m) => {
  m.back('paper?f7f3e3,b8cbe0,2b4a8b', 26); m.text('ക്ലാസ് 10 B', 0.4, 25.6, 'h-chalk', { y: -0.38, s: 12, in: 't-type-in' }); ['friends', 'village-path', 'kite', 'concert', 'friends'].forEach((x, i) => m.win(x, 2 + i * 4.4, i === 4 ? 6.4 : 5, [i % 2 ? 0.03 : -0.03, 0.0, 0.8, 0.46], { edge: WHITE, rot: i % 2 ? 2.5 : -2.5, in: [['left-in', 'right-in', 'drop-in'][i % 3], 0.6], out: i === 4 ? undefined : ['fade-out', 0.3] }));
  ['ബെല്ലടിച്ചാൽ ഓട്ടം', 'മഴയത്ത് ഒരു കുട', 'ഗ്രൗണ്ടിലെ ഫൈനൽ', 'ആനിവേഴ്സറി ഡാൻസ്', 'അവസാനത്തെ ദിവസം'].forEach((w, i) => m.text(w, 2.6 + i * 4.4, i === 4 ? 5.8 : 3.8, 'h-ink', { y: 0.34, s: 8.4, in: 't-swipe-in' })); m.hit('school-bell', 0, 0.5); for (let i = 0; i < 5; i++) m.hit('page', 2 + i * 4.4, 0.6);
});
