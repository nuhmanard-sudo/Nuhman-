import { CARD, film, WHITE } from './kit';

const C = 'greet';
film(C, 'quote-paper', 'Quote on paper', 'കടലാസിലെ വരികൾ', { tune: 'ambient' }, (m) => {
  m.back('paper?f1e6cf,dac7a0,8f774c', 14); m.text('“', 0.3, 13.7, 'b-serif', { x: -0.33, y: -0.27, s: 40, c: '#c0452b', st: { shadow: undefined }, in: 't-drop-in' }); m.text('വഴി തെറ്റിയവർക്കേ\nപുതിയ വഴികൾ\nകണ്ടെത്താൻ കഴിയൂ', 1, 13, 'b-serif', { y: -0.05, s: 10, ln: 1.55, al: 'l', c: '#3b2a1a', st: { shadow: undefined }, in: ['t-type-in', 2.4] }); m.text('— നിങ്ങളുടെ പേര്', 5, 9, 'h-letter', { x: 0.12, y: 0.22, s: 6.4, st: { bg: undefined } }); m.fx('dust-motes', 0, 14, 0.5); m.hit('typewriter', 1, 0.4); m.hit('page', 0, 0.5);
});
film(C, 'greet-morning', 'Good morning', 'സുപ്രഭാതം', { tune: 'veena', grade: ['morning', 0.6] }, (m) => {
  m.clip('tea-hills', 8, { z: [1, 1.12], trans: ['light-blend', 1.5] }); m.clip('chaya', 8, { z: [1.12, 1] }); m.text('സുപ്രഭാതം', 0.8, 14.8, 'h-callig', { y: -0.3, s: 14.5, in: 't-soft-in' }); m.text('ഓരോ പുലരിയും\nഒരു പുതിയ താളാണ്', 2.5, 5, 'c-clean', { y: 0.3, s: 7.6, in: 't-lrise-in' }); m.text('നല്ലതു മാത്രം\nഎഴുതിത്തുടങ്ങാം', 8.6, 6.8, 'c-clean', { y: 0.3, s: 7.6, in: 't-lrise-in' }); m.fx('god-rays', 0, 16, 0.5); m.hit('birds', 0, 0.6); m.hit('rooster', 1, 0.35);
});
film(C, 'greet-night', 'Good night', 'ശുഭരാത്രി', { tune: 'calm' }, (m) => {
  m.back('night-sky', 14, { z: [1, 1.1] }); m.text('ശുഭരാത്രി', 0.8, 13.2, 'h-callig', { y: -0.2, s: 15, in: 't-soft-in' }); m.text('ഇന്നത്തെ ഭാരങ്ങൾ\nഇന്നുതന്നെ ഇറക്കിവയ്ക്കൂ.\nനാളെ വീണ്ടും തുടങ്ങാം.', 2.4, 11.6, 'c-serif', { y: 0.06, s: 6.8, ln: 1.6, in: 't-lrise-in' }); m.text('നിങ്ങളുടെ പേര്', 5, 9, 'l-frame', { y: 0.33, s: 5 }); m.fx('fireflies', 0, 14, 0.6); m.hit('crickets', 0, 0.45);
});
film(C, 'greet-motivate', 'Motivation', 'പ്രചോദനം', { tune: 'epic', grade: ['drama', 0.6] }, (m) => {
  m.clip('viewpoint', 6, { z: [1, 1.12], trans: ['dissolve', 1] }); m.clip('highway', 6, { z: [1.12, 1], trans: ['dissolve', 1] }); m.clip('viewpoint', 7, { z: [1, 1.15] }); m.text('വീഴ്ച\nതോൽവിയല്ല', 0.6, 5, 'b-heavy', { s: 15, in: 't-heavy-in' }); m.text('എഴുന്നേൽക്കാതെ\nകിടക്കുന്നതാണ്', 6.5, 5, 'b-yellow', { s: 12, in: 't-wrise-in' }); m.text('തുടരൂ.', 12.6, 6, 'b-heavy', { s: 26, in: 't-slam-in' }); m.hit('war-drum', 0, 0.6); m.hit('war-drum', 6, 0.6); m.hit('cine-hit', 12.6, 0.7);
});
film(C, 'greet-love', 'Love note', 'പ്രണയക്കുറിപ്പ്', { tune: 'romance', grade: ['rose', 0.4] }, (m) => {
  m.back('silk?3c0d1f,a4133c,ff758f', 16); m.win('couple', 0.4, 15.6, [0, -0.17, 0.72, 0.42], { edge: CARD, rot: -3, in: 'soft-in', loop: 'l-sway' }); m.text('നീ വന്നതിനു ശേഷം\nഎനിക്കു വാക്കുകൾ കുറഞ്ഞു,\nഅർത്ഥങ്ങൾ കൂടി.', 2, 14, 'm-love', { y: 0.23, s: 8, ln: 1.45, in: 't-lrise-in' }); m.text('എന്നും നിന്റേത്', 6, 10, 'h-pen', { x: 0.14, y: 0.39, s: 8 }); m.fx('petals', 0, 16, 0.5, { color: '#ff6b8a' }); m.hit('heartbeat', 0, 0.4);
});
film(C, 'greet-thanks', 'Thank you', 'നന്ദി', { tune: 'hills', grade: ['honey', 0.4] }, (m) => {
  m.back('soft-clouds?ffe8c9,ffbf69,ffffff', 14); m.text('നന്ദി', 0.4, 13.6, 'h-callig', { y: -0.27, s: 32, c: '#b5541c', st: { shadow: undefined }, in: 't-soft-in' }); m.win('friends', 1.5, 12.5, [0, 0.02, 0.8, 0.32], { edge: WHITE, round: 0.1, in: 'up-in' }); m.text('കൂടെ നിന്നതിന്,\nകൈ പിടിച്ചതിന്,\nചിരിപ്പിച്ചതിന്.', 3, 11, 'b-serif', { y: 0.32, s: 7.2, ln: 1.5, c: '#6b3410', st: { shadow: undefined }, in: 't-lrise-in' }); m.hit('wind-chimes', 0.4, 0.5);
});
film(C, 'greet-friend', 'Friendship card', 'സൗഹൃദക്കുറി', { tune: 'happy', grade: ['juicy', 0.4] }, (m) => {
  m.back('blobs?ff6b6b,feca57,48dbfb', 16); m.win('friends', 0.4, 15.6, [0, -0.13, 0.84, 0.44], { edge: CARD, rot: 3, in: 'drop-in' }); m.text('ചങ്കേ,', 1.4, 14.6, 'h-pen', { x: -0.2, y: 0.16, s: 13, c: '#1c2a6b', st: { shadow: undefined, strokes: undefined }, in: 't-swipe-in' }); m.text('നീയില്ലെങ്കിൽ\nഈ കഥയ്ക്കൊരു രസവുമില്ല', 2.6, 13.4, 'f-kid', { y: 0.29, s: 8.6, in: 't-wpop-in' }); m.stick('thumb-up', 4, 12, { x: 0.33, y: -0.36, s: 0.6, loop: 'l-shake' }); m.hit('pop', 0.4, 0.7); m.hit('boing', 4, 0.5);
});
film(C, 'greet-congrats', 'Congratulations', 'അഭിനന്ദനങ്ങൾ', { tune: 'claps' }, (m) => {
  m.back('sunburst?0f8a5f,06d6a0,ffe14d', 16, {}); m.text('അഭിനന്ദനങ്ങൾ!', 0.2, 15.8, 'd-orange', { y: -0.35, s: 11.4, in: 't-heavy-in', loop: 'tl-shine' }); m.win('viewpoint', 0.8, 15.2, [0, -0.07, 0.7, 0.394], { mask: 'circle', edge: { c: '#ffe14d', w: 2, shadow: 45 }, in: 'zoom-in' }); m.text('ആതിര', 2, 14, 'd-line', { y: 0.2, s: 15, in: 't-elastic-in' }); m.text('പ്ലസ് ടു പരീക്ഷയിൽ\nഎല്ലാ വിഷയത്തിനും A+', 3, 13, 'c-white', { y: 0.32, s: 7.4, ln: 1.35, in: 't-up-in' }); m.fx('confetti', 0, 16, 0.8); m.hit('tada', 0, 0.7); m.hit('applause', 1, 0.5);
});
film(C, 'greet-tribute', 'Tribute', 'ആദരാഞ്ജലികൾ', { tune: 'sad', grade: ['noir', 0.9] }, (m) => {
  m.back('night-sky?0a0a0c,1c1c22,6b6b75', 16); m.win('viewpoint', 0.5, 15.5, [0, -0.14, 0.62, 0.42], { edge: { c: '#e8e4da', w: 1.6 }, in: ['fade-in', 1.5] }); m.text('ആദരാഞ്ജലികൾ', 1.5, 14.5, 'b-serif', { y: 0.16, s: 9, in: ['t-fade-in', 1.2] }); m.text('പേര് എഴുതുക', 2.6, 13.4, 'b-serif', { y: 0.25, s: 7.4, in: ['t-fade-in', 1.2] }); m.text('1948 – 2026', 3.4, 12.6, 'b-serif', { y: 0.32, s: 5.6, op: 0.8, in: ['t-fade-in', 1.2] }); m.fx('jasmine-fall', 0, 16, 0.25);
});
film(C, 'greet-weekend', 'Holiday mood', 'ഞായറാഴ്ച', { tune: 'funny', grade: ['vivid', 0.4] }, (m) => {
  m.back('sunburst?48dbfb,1dd1a1,ffffff', 4, { trans: ['circle-open', 0.7] }); m.text('ഇന്ന്\nഞായറാണ്!', 0.1, 3.9, 'f-comic', { s: 17, in: 't-elastic-in', loop: 'tl-wiggle' }); ['starry-night', 'chaya', 'biriyani', 'starry-night'].forEach((x, i) => { m.clip(x, 4, { trans: ['circle-open', 0.7], z: i % 2 ? [1.12, 1] : [1, 1.12] }); m.text(['10 മണി വരെ ഉറക്കം', 'ചായ, പത്രം, മടി', 'ഉച്ചയ്ക്ക് ബിരിയാണി', 'വീണ്ടും ഉറക്കം'][i], 4.4 + i * 4, 3.2, 'l-speech', { y: i % 2 ? -0.3 : 0.32, s: 8, in: 't-pop-in' }); m.hit(['snore', 'sip', 'crunch', 'snore'][i], 4 + i * 4, 0.6); }); m.hit('rooster', 0, 0.5);
});
film(C, 'greet-rain', 'Rainy day', 'മഴയാശംസ', { tune: 'rain', grade: ['monsoon', 0.6] }, (m) => {
  m.clip('rain-window', 12, { z: [1, 1.12] }); m.text('മഴയും\nചായയും\nഒരു പാട്ടും', 0.8, 11.2, 'h-callig', { y: -0.16, s: 14, ln: 1.25, in: 't-lrise-in' }); m.text('ഇതിലും വലിയ\nസന്തോഷം വേറെയുണ്ടോ?', 4, 8, 'c-serif', { y: 0.3, s: 7 }); m.fx('rain', 0, 12, 0.5); m.hit('rain', 0, 0.5); m.hit('pour', 3, 0.5);
});
