import { CARD, film, GOLD, WHITE } from './kit';
import { YEAR } from './festival';

const W = 'wed';
film(W, 'wed-gold', 'Wedding highlights', 'കല്യാണമേളം', { tune: 'kettu', grade: ['bridal', 0.6] }, (m) => {
  m.back('silk?5b0f1a,9c1f2e,e8b923', 7, { trans: ['curtain-open', 1] });
  m.stick('flourish', 0.5, 6.5, { y: -0.19, s: 0.9, c: '#f0c75e' });
  m.text('അഞ്ജലി\n&\nവിഷ്ണു', 0.8, 6.2, 'k-wed', { s: 16, ln: 1.15, in: 't-soft-in', loop: 'tl-shine' }); m.stick('flourish', 0.5, 6.5, { y: 0.21, s: 0.9, rot: 180, c: '#f0c75e' });
  ['bride', 'nilavilakku', 'couple', 'friends', 'sadya'].forEach((x, i) => m.clip(x, 4, { trans: [['glitter-wipe', 'light-leak', 'book', 'light-leak', 'curtain-close'][i], 1.2], z: i % 2 ? [1.12, 1] : [1, 1.12] }));
  m.text('താലികെട്ട്', 11.6, 2.8, 'k-wed', { y: 0.35, s: 12 }); m.text('ഇനി ഒരുമിച്ച്', 15.6, 2.8, 'k-wed', { y: 0.35, s: 11 });
  m.back('silk?5b0f1a,9c1f2e,e8b923', 7); m.win('couple', 27.4, 6.6, [0, -0.1, 0.72, 0.405], { mask: 'circle', edge: { c: '#e8b923', w: 1.4, shadow: 50 }, in: 'soft-in' });
  m.text('എല്ലാവർക്കും നന്ദി', 28.5, 5.5, 'k-wed', { y: 0.2, s: 10 }); m.fx('petals', 0, 34, 0.55); m.hit('kettimelam', 0, 0.5); m.hit('shimmer', 7, 0.5); m.hit('nadaswaram', 27, 0.4);
});
film(W, 'wed-save', 'Save the date', 'സേവ് ദ ഡേറ്റ്', { tune: 'romance', grade: ['peach', 0.5] }, (m) => {
  m.clip('couple', 6, { z: [1, 1.1], trans: ['dissolve', 1.5] }); m.text('ഒരു ദിവസം\nമാറ്റിവയ്ക്കാമോ?', 1, 4.5, 'm-love', { y: 0.28, s: 10.5, in: 't-lrise-in' });
  m.clip('viewpoint', 5, { z: [1.1, 1], trans: ['heart-open', 1.5] });
  m.back('soft-clouds?ffe3e3,ffb7b2,ffffff', 10); m.win('couple', 11.3, 9.7, [0, -0.16, 0.74, 0.42], { edge: CARD, rot: -3, in: 'drop-in' });
  m.text('സേവ് ദ ഡേറ്റ്', 12, 9, 'h-callig', { y: 0.145, s: 12, c: '#b23a48', st: { shadow: undefined }, in: 't-soft-in' });
  m.text('ജനുവരി 15 · ' + YEAR, 13, 8, 'l-pill', { y: 0.24, s: 7.5, st: { bg: { shape: 'box', c: '#b23a48', a: 1, r: 1, px: 0.7, py: 0.28 } } });
  m.text('മീര & അരുൺ', 14, 7, 'b-serif', { y: 0.345, s: 9.5, c: '#5a1a24', st: { shadow: undefined } }); m.fx('hearts', 11, 10, 0.5); m.hit('heartbeat', 5, 0.6); m.hit('twinkle-up', 11, 0.6);
});
film(W, 'wed-invite', 'Wedding invitation', 'കല്യാണക്കുറി', { tune: 'veena', grade: ['kasavu', 0.3] }, (m) => {
  m.back('kasavu', 20);
  m.text('സ്നേഹപൂർവ്വം ക്ഷണിക്കുന്നു', 0.8, 19.2, 'b-serif', { y: -0.282, s: 6.6, c: '#6b2a0a', st: { shadow: undefined }, in: 't-soft-in' });
  m.win('couple', 1.5, 18.5, [0, -0.15, 0.56, 0.2], { edge: GOLD, round: 0.18, in: 'soft-in' });
  const ink = { c: '#8a1c0c', st: { shadow: undefined } }; m.text('അനുപമ', 3, 17, 'h-callig', { y: -0.005, s: 11.5, in: 't-soft-in', ...ink }); m.text('&', 3.6, 16.4, 'h-callig', { y: 0.043, s: 7, ...ink }); m.text('രാഹുൽ', 4.2, 15.8, 'h-callig', { y: 0.092, s: 11.5, in: 't-soft-in', ...ink });
  m.text('മുഹൂർത്തം: ഏപ്രിൽ 24, രാവിലെ 10.30\nസ്ഥലം: ഗ്രാൻഡ് ഓഡിറ്റോറിയം, തൃശ്ശൂർ', 5.5, 14.5, 'b-serif', { y: 0.175, s: 5, ln: 1.6, c: '#3d2a06', st: { shadow: undefined }, in: 't-lrise-in' });
  m.text('കുടുംബസമേതം വരണം', 7.5, 12.5, 'h-callig', { y: 0.27, s: 8, ...ink }); m.fx('jasmine-fall', 0, 20, 0.45); m.hit('kaimani', 0.5, 0.5); m.hit('shimmer', 3, 0.4);
});
film(W, 'wed-reel', 'Wedding dance reel', 'കല്യാണ റീൽ', { tune: 'house', grade: ['bridal', 0.5] }, (m) => {
  m.clip('bride', 4, { z: [1, 1.2], trans: ['punch-in', 0.6] }); m.text('കല്യാണ\nവൈബ്!', 0.5, 3.5, 'g-block', { s: 17, in: 't-slam-in', loop: 'tl-beat' });
  ['couple', 'friends', 'concert', 'mohiniyattam', 'sadya', 'friends', 'couple', 'diyas'].forEach((x, i) => m.clip(x, 2, { trans: [['whip', 'spin-zoom', 'flash', 'zoom-in'][i % 4], 0.6], fx: i % 2 ? ['beat-zoom', 0.7] : undefined, z: i % 2 ? [1.12, 1] : [1, 1.12] }));
  m.clip('couple', 6, { curve: [[0, 2.5], [0.4, 0.5], [1, 0.5]], z: [1, 1.15] }); m.text('എന്നെന്നും\nഒരുമിച്ച്', 20.6, 5.4, 'g-gold', { y: 0.26, s: 15, in: 't-focus-in' });
  m.fx('disco', 4, 16, 0.45); m.fx('confetti', 20, 6, 0.7); [4, 8, 12, 16, 20].forEach((b) => m.hit('whoosh-short', b - 0.3, 0.6)); m.hit('riser-quick', 17, 0.5); m.hit('cheer', 20, 0.6);
});
film(W, 'wed-album', 'Wedding album', 'കല്യാണ ആൽബം', { tune: 'waltz', grade: ['porcelain', 0.5] }, (m) => {
  m.back('paper?f6eee2,d8c3a5,8e6e53', 33); m.text('ഞങ്ങളുടെ കഥ', 0.5, 32.5, 'h-callig', { y: -0.41, s: 10, c: '#7a4b2a', st: { shadow: undefined } });
  ['bride', 'couple', 'nilavilakku', 'friends', 'viewpoint', 'couple'].forEach((x, i) => m.win(x, 1.5 + i * 5, i === 5 ? 6.5 : 5.6, [i % 2 ? 0.02 : -0.02, 0.0, 0.8, 0.55], { edge: CARD, rot: [-4, 3, -2, 5, -3, 1][i], in: [i % 2 ? 'right-in' : 'left-in', 0.8], out: i === 5 ? undefined : ['fade-out', 0.4] }));
  ['ഒരുക്കം', 'ആദ്യ നോട്ടം', 'വിളക്കിനു മുന്നിൽ', 'പ്രിയപ്പെട്ടവർ', 'പുതിയ യാത്ര', 'എന്നെന്നും'].forEach((w, i) => m.text(w, 2.3 + i * 5, i === 5 ? 5.7 : 4.4, 'h-pen', { y: 0.37, s: 9.5, c: '#7a4b2a', st: { shadow: undefined }, in: 't-swipe-in' }));
  m.fx('light-leak', 0, 33, 0.35, { all: true }); [1.5, 6.5, 11.5, 16.5, 21.5, 26.5].forEach((b) => m.hit('page', b, 0.6));
});
film(W, 'wed-nikah', 'Nikah invitation', 'നിക്കാഹ് ക്ഷണം', { tune: 'mappila' }, (m) => {
  m.back('night-sky?03261f,0c5b46,e8c55a', 20); m.text('നിക്കാഹ്', 0.6, 19.4, 'k-eid', { y: -0.36, s: 15, in: 't-soft-in' });
  m.win('couple', 1.5, 18.5, [0, -0.12, 0.62, 0.36], { edge: GOLD, round: 0.95, in: 'soft-in' });
  m.text('ഫാത്തിമ & റിയാസ്', 3, 17, 'g-gold', { y: 0.12, s: 9.6, in: 't-mid-in' }); m.stick('divider', 3.5, 16.5, { y: 0.18, s: 0.6, c: '#e8c55a' });
  m.text('ഡിസംബർ 27, ഞായർ\nവൈകിട്ട് 4 മണി\nപാലസ് കൺവെൻഷൻ സെന്റർ', 5, 15, 'g-foil', { y: 0.27, s: 5.8, ln: 1.5, in: 't-lrise-in' }); m.text('പ്രാർത്ഥനയോടെ കൂടെയുണ്ടാകണം', 7.5, 12.5, 'g-foil', { y: 0.4, s: 6.6 });
  m.fx('glitter', 0, 20, 0.5, { color: '#ffe08a' }); m.hit('duff', 0, 0.6); m.hit('kolkali', 10, 0.3);
});
film(W, 'wed-church', 'White wedding', 'വെള്ള കല്യാണം', { tune: 'waltz', grade: ['clean', 0.4] }, (m) => {
  m.clip('couple', 6, { z: [1, 1.08], trans: ['fade-white', 1.5] }); m.clip('bride', 6, { z: [1.08, 1], trans: ['fade-white', 1.5] });
  m.back('soft-clouds?ffffff,dfe8d8,f9f8f3', 15); m.win('couple', 12.8, 14.2, [0, -0.18, 0.66, 0.4], { edge: WHITE, round: 0.06, in: 'soft-in' });
  m.text('ദൈവം കൂട്ടിച്ചേർത്തത്', 14, 13, 'b-serif', { y: 0.08, s: 6.4, c: '#3f4d33', st: { shadow: undefined } });
  m.text('അന്ന & ജോയൽ', 15, 12, 'h-callig', { y: 0.17, s: 12, c: '#3f4d33', st: { shadow: undefined }, in: 't-soft-in' }); m.stick('flourish', 15.5, 11.5, { y: 0.25, s: 0.6, c: '#8fa07e' });
  m.text('മേയ് 8 · സെന്റ് തോമസ് പള്ളി', 16.5, 10.5, 'b-serif', { y: 0.32, s: 5.8, c: '#3f4d33', st: { shadow: undefined } }); m.fx('bokeh', 0, 12, 0.4); m.hit('temple-bell', 0, 0.25); m.hit('wind-chimes', 12, 0.5);
});
film(W, 'wed-film', 'Wedding film teaser', 'കല്യാണ സിനിമ', { tune: 'rise', r: '2.35:1', grade: ['tealorange', 0.6] }, (m) => {
  m.clip('tharavadu', 4, { z: [1, 1.08], trans: ['fade-black', 1] }); m.text('രണ്ട് വീടുകൾ', 0.8, 2.8, 'm-title', { s: 11 });
  m.clip('bride', 4, { z: [1.08, 1], trans: ['fade-black', 1] }); m.clip('viewpoint', 4, { z: [1, 1.08], trans: ['fade-black', 1] }); m.text('ഒരു വാക്ക്', 8.8, 2.8, 'm-title', { s: 11 });
  ['nilavilakku', 'friends', 'pooram', 'couple'].forEach((x, i) => m.clip(x, 2, { trans: ['light-leak', 0.8], z: i % 2 ? [1.1, 1] : [1, 1.1] }));
  m.back('particles?c9a227,ffe7a8,0d0a05', 7); m.text('മീരയും അരുണും', 20.5, 6.5, 'm-epic', { s: 17, in: 't-focus-in' }); m.text('ഒരു കല്യാണകഥ', 21.5, 5.5, 'm-credit', { y: 0.2, s: 7 });
  m.fx('film-grain', 0, 27, 0.4, { all: true }); m.hit('cine-hit', 0, 0.6); m.hit('riser', 16.5, 0.5); m.hit('boom', 20, 0.7);
});
film(W, 'engage-ring', 'Engagement', 'വിവാഹനിശ്ചയം', { tune: 'romance', grade: ['blush', 0.5] }, (m) => {
  m.clip('viewpoint', 5, { z: [1, 1.1], trans: ['circle-open', 1.2] }); m.text('അവൾ സമ്മതം മൂളി!', 0.8, 4, 'h-callig', { y: 0.3, s: 9.4, in: 't-soft-in' });
  m.clip('couple', 5, { z: [1.1, 1], trans: ['circle-open', 1.2] }); m.clip('friends', 4, { z: [1, 1.1], trans: ['circle-close', 1.2] });
  m.back('gold-bokeh?f7d9c4,b76e79,3a1520', 8); m.win('couple', 14.5, 7.5, [-0.13, -0.1, 0.58, 0.326], { mask: 'circle', edge: { c: '#f3d6c6', w: 1.2 }, in: 'left-in' }); m.win('bride', 14.9, 7.1, [0.15, -0.1, 0.58, 0.326], { mask: 'circle', edge: { c: '#e8b923', w: 1.2 }, in: 'right-in', blend: 'normal' });
  m.text('മോതിരം മാറി', 15.8, 6.2, 'g-foil', { y: 0.14, s: 12.5, in: 't-mid-in' }); m.text('വിവാഹനിശ്ചയം · ഓഗസ്റ്റ് 20', 16.8, 5.2, 'c-serif', { y: 0.24, s: 6.4 }); m.fx('glitter', 14, 8, 0.6); m.hit('sparkle', 5, 0.6); m.hit('twinkle-up', 14.5, 0.6);
});
film(W, 'anniv-years', 'Wedding anniversary', 'വിവാഹവാർഷികം', { tune: 'waltz', grade: ['cozy', 0.5] }, (m) => {
  m.clip('couple', 6, { filter: ['oldphoto', 0.9], z: [1, 1.08], trans: ['page-curl', 1.2] }); m.text('അന്ന്…', 0.8, 4.8, 'h-pen', { y: 0.34, s: 15 });
  m.clip('viewpoint', 6, { z: [1.08, 1], trans: ['page-curl', 1.2] }); m.text('ഇന്നും…', 6.8, 4.8, 'h-pen', { y: 0.34, s: 15 });
  m.back('gold-bokeh?f2c14e,7a1f2b,2a0a10', 12); m.text('25', 12.5, 11.5, 'g-gold', { y: -0.22, s: 44, in: 't-elastic-in', loop: 'tl-shine', st: { font: 'nupuram', weight: 900 } }); m.text('സ്നേഹവർഷങ്ങൾ', 13.5, 10.5, 'k-wed', { y: -0.03, s: 11.5 });
  m.win('couple', 14.5, 9.5, [0, 0.2, 0.7, 0.27], { edge: GOLD, round: 0.15, in: 'soft-in' }); m.text('വിവാഹവാർഷിക ആശംസകൾ', 15.5, 8.5, 'c-serif', { y: 0.39, s: 6.4 }); m.fx('hearts', 12, 12, 0.5); m.hit('page', 5, 0.7); m.hit('page', 11, 0.7); m.hit('harp', 12, 0.6);
});
film(W, 'haldi-yellow', 'Haldi', 'ഹൽദി', { tune: 'nadan', grade: ['kasavu', 0.5] }, (m) => {
  m.back('sunburst?ffd23f,ff9f1c,ffffff', 5, { trans: ['wave-wipe', 1] }); m.text('ഹൽദി\nഡേ!', 0.4, 4.6, 't-berry', { s: 25, in: 't-elastic-in', loop: 'tl-jump' });
  ['bride', 'friends', 'couple', 'friends', 'mohiniyattam', 'bride'].forEach((x, i) => m.clip(x, i === 5 ? 6 : 3, { trans: [['wave-wipe', 'push', 'zigzag'][i % 3], 0.8], z: i % 2 ? [1.12, 1] : [1, 1.12] }));
  m.text('മഞ്ഞയണിഞ്ഞ്', 5.5, 2.4, 'f-candy', { y: 0.33, s: 11, in: 't-wpop-in' }); m.text('ചിരി നിറഞ്ഞ്', 11.5, 2.4, 'f-candy', { y: 0.33, s: 11, in: 't-wpop-in' }); m.text('ഇനി കല്യാണം!', 20.5, 5.4, 't-berry', { y: 0.3, s: 13, in: 't-heavy-in' });
  m.fx('marigold', 0, 26, 0.7); [5, 8, 11, 14, 17, 20].forEach((b) => m.hit('swish', b - 0.3, 0.6)); m.hit('hey', 5, 0.5); m.hit('cheer', 20, 0.6);
});
film(W, 'wed-reception', 'Reception night', 'റിസപ്ഷൻ രാവ്', { tune: 'synth', grade: ['tungsten', 0.4] }, (m) => {
  m.back('city-night', 6, { z: [1, 1.1], trans: ['bokeh-lights', 1.2] }); m.text('റിസപ്ഷൻ', 0.6, 5.4, 'n-amber', { y: -0.05, s: 15, in: 't-flick-in', loop: 'tl-neon' }); m.text('വൈകിട്ട് 6 മുതൽ', 1.6, 4.4, 'c-serif', { y: 0.07, s: 7 });
  ['couple', 'concert', 'friends', 'biriyani'].forEach((x, i) => m.clip(x, 4, { trans: ['bokeh-lights', 1.2], z: i % 2 ? [1.12, 1] : [1, 1.12] })); m.clip('couple', 7, { z: [1, 1.12] });
  m.text('പാട്ടും ആട്ടവും', 10.6, 2.8, 'n-amber', { y: 0.34, s: 10 }); m.text('നന്മകൾ നേർന്നതിന്\nനന്ദി', 22.8, 6, 'h-callig', { y: 0.3, s: 10.5 }); m.fx('bokeh', 0, 29, 0.45); m.hit('sparkle', 0, 0.5); m.hit('applause', 22, 0.5);
});
