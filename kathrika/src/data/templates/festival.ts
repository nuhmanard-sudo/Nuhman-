import { film, GOLD, CARD, WHITE } from './kit';

/** From autumn on, greetings are for the coming year. */
export const YEAR = String(new Date(Date.now() + 110 * 864e5).getFullYear());
const F = 'fest';

film(F, 'onam-pookkalam', 'Onam celebration', 'പൊന്നോണം', { tune: 'onam', grade: ['kasavu', 0.5] }, (m) => {
  m.back('pookalam', 6, { z: [1.5, 1.15], trans: ['circle-open', 1] });
  m.text('പൊന്നോണം\nവന്നേ!', 0.5, 5, 'k-onam', { s: 18, in: 't-wpop-in', loop: 'tl-pulse' });
  m.clip('sadya', 3, { trans: ['wheel', 1], z: [1, 1.12] }); m.clip('friends', 3, { trans: ['wheel', 1], z: [1.12, 1] }); m.clip('snake-boat', 3, { trans: ['wheel', 1], z: [1, 1.12] }); m.clip('kathakali', 3, { trans: ['circle-close', 1], z: [1.1, 1] });
  ['സദ്യ', 'കൂട്ടുകൂടൽ', 'വള്ളംകളി', 'കലകൾ'].forEach((w, i) => m.text(w, 6.4 + i * 3, 2.4, 'k-kasavu', { y: 0.33, s: 10, in: ['t-up-in', 0.5] }));
  m.back('kasavu', 8, {});
  m.win('couple', 18.5, 7.5, [0, -0.13, 0.68, 0.3825], { mask: 'circle', edge: { c: '#c9a227', w: 1.6 }, in: 'orbit-in' });
  m.text('ഏവർക്കും ഹൃദയം നിറഞ്ഞ', 19, 7, 'b-serif', { y: 0.12, s: 6, c: '#6b4a05', st: { shadow: undefined } });
  m.text('ഓണാശംസകൾ', 19.5, 6.5, 'k-onam', { y: 0.2, s: 13, in: 't-mid-in', loop: 'tl-shine' });
  m.fx('marigold', 18, 8, 0.8); m.fx('petals', 0, 6, 0.6);
  m.hit('ilathalam', 0); m.hit('chenda-roll', 4.5, 0.6); [6, 9, 12, 15].forEach((b) => m.hit('chenda', b, 0.7)); m.hit('conch', 17.5, 0.5);
});
film(F, 'onam-card', 'Onam greeting card', 'ഓണം ആശംസാ കാർഡ്', { tune: 'thiruvathira', grade: ['kasavu', 0.4] }, (m) => {
  m.back('kasavu', 16);
  m.win('friends', 0.5, 15.5, [0, -0.14, 0.76, 0.36], { edge: GOLD, round: 0.5, in: 'soft-in', loop: 'l-breathe' });
  m.text('മാവേലി നാടു വാണീടും കാലം\nമാനുഷരെല്ലാരുമൊന്നുപോലെ', 1.5, 14.5, 'b-serif', { y: 0.1, s: 5.6, c: '#5b3d06', ln: 1.5, in: 't-lrise-in', st: { shadow: undefined } });
  m.text('ഓണാശംസകൾ', 3.5, 12.5, 'k-onam', { y: 0.2, s: 13, in: 't-elastic-in', loop: 'tl-shine' });
  m.text('സ്നേഹത്തോടെ, നിങ്ങളുടെ പേര്', 6, 10, 'h-ink', { y: 0.278, s: 5.8, c: '#8a2b1f', st: { bg: undefined } });
  m.fx('petals', 0, 16, 0.6); m.hit('kaimani', 0.5, 0.6); m.hit('shimmer', 3.5, 0.5);
});
film(F, 'onam-reel', 'Onam vibes', 'ഓണം വൈബ്', { tune: 'nadan', grade: ['sadya', 0.6] }, (m) => {
  const s = ['tharavadu', 'pookalam', 'friends', 'sadya', 'mohiniyattam', 'coconut-grove', 'snake-boat', 'kite'];
  m.clip('pooram', 4, { trans: ['punch-in', 0.7], in: 'pop-in' });
  m.text('ഓണം\nവൈബ്!', 0, 4, 't-block', { s: 24, in: 't-slam-in', loop: 'tl-beat' });
  s.forEach((x, i) => m.clip(x, i % 4 === 3 ? 4 : 2, { trans: [['punch-in', 'whip', 'spin-zoom', 'flash'][i % 4], 0.7], z: i % 2 ? [1.15, 1] : [1, 1.15] }));
  m.text('ഇലയിട്ടു… ഇനി ഊണ്!', 10, 4, 'c-pop', { y: 0.3, s: 9, in: 't-heavy-in' }); m.text('ആർപ്പോ… ഇർറോ!', 20, 4, 'c-pop', { y: 0.3, s: 11, in: 't-wslam-in', loop: 'tl-shake' });
  m.hit('chenda-melam', 0, 0.5); [4, 6, 8, 10, 14, 16, 18, 20].forEach((b) => m.hit('whoosh-short', b - 0.3, 0.5)); m.hit('koov', 20, 0.7);
});
film(F, 'vishu-kani', 'Vishu greeting', 'വിഷുക്കണി', { tune: 'veena', grade: ['kasavu', 0.4] }, (m) => {
  m.back('vishu-konna', 5, { z: [1.15, 1], trans: ['light-blend', 1.5] });
  m.text('കണി\nകണ്ടുണരാം', 0.5, 4, 't-ink', { y: 0.03, s: 13, c: '#7a3d00', in: 't-soft-in' });
  m.clip('nilavilakku', 4, { trans: ['light-blend', 1.5], z: [1, 1.12] }); m.text('വെളിച്ചം നിറയട്ടെ', 5.5, 3, 'b-serif', { y: 0.34, s: 7.5 });
  m.back('vishu-konna', 8, { z: [1.2, 1.35] });
  m.win('kite', 9.3, 7.7, [0, -0.12, 0.7, 0.394], { mask: 'circle', edge: { c: '#ffd34d', w: 1.8, shadow: 50 }, in: 'zoom-in' });
  m.text('ഐശ്വര്യവും സമൃദ്ധിയും നിറഞ്ഞ', 10, 7, 'b-serif', { y: 0.13, s: 5.4, c: '#5a3a00', st: { shadow: undefined } });
  m.text('വിഷു\nആശംസകൾ', 10.5, 6.5, 'k-vishu', { y: 0.25, s: 15, in: 't-mid-in', loop: 'tl-shine' });
  m.fx('petals', 0, 17, 0.5, { color: '#ffd000' }); m.hit('vishu-bird', 0.5, 0.6); m.hit('kaimani', 9, 0.6); m.hit('shimmer', 10.5, 0.5);
});
film(F, 'vishu-album', 'Vishu album', 'വിഷു ആൽബം', { tune: 'hills', grade: ['fresh', 0.5] }, (m) => {
  const s = ['vishu-konna', 'friends', 'sadya', 'tharavadu', 'kite'];
  m.back('soft-clouds?fff4c2,ffd95e,ffffff', 24);
  m.text('വിഷു ഓർമ്മകൾ', 0.5, 23, 'k-vishu', { y: -0.4, s: 10, in: 't-rise-in' });
  s.forEach((x, i) => m.win(x, 1 + i * 4, i === 4 ? 7 : 4.4, [0, 0.02, 0.76, 0.5], { edge: CARD, rot: i % 2 ? 3 : -3, in: ['drop-in', 0.6], out: i === 4 ? undefined : ['fade-out', 0.3] }));
  m.text('എല്ലാ ദിവസവും\nകണി പോലെ സുന്ദരമാകട്ടെ', 17.5, 6.5, 'h-love', { y: 0.39, s: 6.6, c: '#8a4b00' });
  m.fx('petals', 0, 24, 0.5, { color: '#ffc800' }); s.forEach((_, i) => m.hit('shutter', 1 + i * 4, 0.6));
});
film(F, 'pooram-night', 'Pooram', 'പൂരം', { tune: 'melam', grade: ['pooram', 0.8] }, (m) => {
  m.clip('pooram', 4, { z: [1, 1.2], trans: ['flash', 0.6] });
  m.text('പൂരം', 0, 4, 'k-pooram', { s: 34, in: 't-slam-in', loop: 'tl-beat' });
  ['temple-fireworks', 'friends', 'pooram', 'nilavilakku', 'temple-fireworks', 'concert'].forEach((x, i) => m.clip(x, i < 2 ? 4 : 2, { trans: ['flash', 0.5], z: i % 2 ? [1.2, 1] : [1, 1.2], fx: i % 3 === 2 ? ['beat-zoom', 0.8] : undefined }));
  m.text('മേളം', 4.5, 3, 'm-mass', { y: 0.32, s: 20, in: 't-wslam-in' }); m.text('വെടിക്കെട്ട്', 8.5, 3, 'm-mass', { y: 0.32, s: 13, in: 't-wslam-in' });
  m.clip('temple-fireworks', 8, { z: [1.25, 1] });
  m.text('പൂരം എന്നു കേട്ടാൽ\nരോമാഞ്ചം!', 20.5, 7.5, 'm-mass', { y: 0.32, s: 11, in: 't-heavy-in' });
  m.fx('melam', 0, 20, 0.6); m.fx('pooram-sky', 20, 8, 0.7); m.fx('embers', 20, 8, 0.6);
  m.hit('chenda-rise', 0, 0.7); m.hit('kombu', 3, 0.6); m.hit('gundu', 8, 0.8); m.hit('koottapporichil', 20, 0.7);
});
film(F, 'boat-race', 'Snake boat race', 'വള്ളംകളി', { tune: 'vallam', grade: ['backwater', 0.7] }, (m) => {
  m.clip('snake-boat', 5, { z: [1, 1.25], trans: ['whip', 0.7] });
  m.text('ആർപ്പോ…', 0.5, 2, 'k-boat', { y: -0.28, s: 16, in: 't-left-in' }); m.text('ഇർറോ ഇർറോ!', 2.5, 2.5, 'k-boat', { y: -0.28, s: 14, in: 't-wslam-in', loop: 'tl-shake' });
  ['backwater', 'friends', 'snake-boat', 'coconut-grove'].forEach((x, i) => m.clip(x, 4, { trans: ['whip', 0.7], z: i % 2 ? [1.15, 1] : [1, 1.15], fx: ['handheld', 0.7] }));
  m.text('തുഴയെറിഞ്ഞ്…', 5.5, 3, 'l-slant', { y: 0.33, s: 9, in: 't-karate-in' }); m.text('താളത്തിൽ…', 13.5, 3, 'l-slant', { y: 0.33, s: 10, in: 't-karate-in' });
  m.back('snake-boat', 7, { fx: ['motion-blur', 0.25], z: [1.3, 1.1] }); m.win('friends', 21.5, 6.5, [0, -0.08, 0.8, 0.4], { edge: WHITE, in: 'pop-in' });
  m.text('ഞങ്ങളുടെ\nവള്ളം ജയിച്ചേ!', 22.5, 5.5, 'k-boat', { y: 0.27, s: 13, in: 't-elastic-in' });
  m.hit('vanchi', 0, 0.6); m.hit('koov', 2.5, 0.7); [5, 9, 13, 17, 21].forEach((b) => m.hit('whoosh', b - 0.4, 0.5)); m.hit('cheer', 21.5, 0.7);
});
film(F, 'theyyam-fire', 'Theyyam', 'തെയ്യം', { tune: 'melam', grade: ['theyyam', 0.85] }, (m) => {
  m.back('embers', 5, { trans: ['film-burn', 1] });
  m.text('തെയ്യം', 0.5, 4.5, 'k-theyyam', { s: 27, in: 't-flick-in' });
  ['kathakali', 'diyas', 'temple-fireworks', 'pooram'].forEach((x, i) => m.clip(x, 5, { trans: ['film-burn', 1], z: i % 2 ? [1.25, 1.05] : [1.05, 1.25], fx: i % 2 ? ['theyyam', 0.6] : ['shake', 0.4] }));
  m.text('തീയും താളവും', 5.8, 3.6, 't-fire', { y: 0.34, s: 11 }); m.text('ഉറഞ്ഞാടുന്ന വിശ്വാസം', 15.8, 3.6, 't-fire', { y: 0.34, s: 8.4 });
  m.back('embers', 5); m.text('കാവുണർന്നു…', 25.5, 4.5, 'g-foil', { s: 14, in: 't-blur-in' });
  m.fx('embers', 0, 30, 0.7); m.hit('theyyam', 0, 0.8); m.hit('chilanka', 5, 0.6); m.hit('fire-whoosh', 9.5, 0.7); m.hit('chenda-rise', 20, 0.6);
});
film(F, 'temple-notice', 'Festival notice', 'ഉത്സവ നോട്ടീസ്', { tune: 'temple', grade: ['chandrika', 0.3] }, (m) => {
  m.clip('temple-fireworks', 4, { z: [1, 1.1], trans: ['dissolve', 1] });
  m.text('തിരുവുത്സവം', 0.5, 3.5, 'k-pooram', { s: 12.5, in: 't-soft-in' });
  m.back('silk?4a0d14,8a1c22,d9a441', 14);
  m.win('nilavilakku', 4.5, 13.5, [0, -0.27, 0.62, 0.3], { edge: GOLD, round: 0.12, in: 'zoom-in' });
  m.text('തിരുവുത്സവം ' + YEAR, 5, 13, 'g-gold', { y: -0.06, s: 9.4 });
  m.stick('divider', 5.5, 12.5, { y: 0.0, s: 0.7, c: '#e8b923' });
  ['തീയതി: മാർച്ച് 12 മുതൽ 18 വരെ', 'സ്ഥലം: ക്ഷേത്ര മൈതാനം', 'കൊടിയേറ്റ്: വൈകിട്ട് 7 മണി', 'ഏവരെയും ക്ഷണിക്കുന്നു'].forEach((x, i) => m.text(x, 6 + i * 1.2, 12 - i * 1.2, 'g-foil', { y: 0.07 + i * 0.085, s: i === 3 ? 8.6 : 7, in: 't-lrise-in' }));
  m.hit('conch', 0, 0.6); m.hit('temple-bell', 4, 0.6);
});
film(F, 'eid-crescent', 'Eid Mubarak', 'ഈദ് മുബാറക്', { tune: 'eid' }, (m) => {
  m.back('eid-moon', 7, { z: [1.12, 1], trans: ['dissolve', 2] });
  m.text('ഈദ്\nമുബാറക്', 1, 6, 'k-eid', { y: 0.05, s: 18, in: 't-soft-in', loop: 'tl-shine' });
  m.clip('friends', 5, { trans: ['light-blend', 1.5], z: [1, 1.1] }); m.clip('biriyani', 5, { trans: ['light-blend', 1.5], z: [1.1, 1] });
  m.text('സന്തോഷം പങ്കിടാം', 7.8, 3.6, 'g-foil', { y: 0.34, s: 9.4 }); m.text('രുചികൾ പങ്കിടാം', 12.8, 3.6, 'g-foil', { y: 0.34, s: 9.4 });
  m.back('night-sky?04241f,0b5a45,e0b93b', 8); m.win('couple', 17.5, 7.5, [0, -0.12, 0.66, 0.42], { edge: GOLD, round: 0.9, in: 'soft-in' });
  m.text('സ്നേഹവും സമാധാനവും\nനിറഞ്ഞ', 18, 7, 'g-foil', { y: 0.16, s: 6.4 }); m.text('പെരുന്നാൾ ആശംസകൾ', 18.8, 6.2, 'g-gold', { y: 0.275, s: 9.2, in: 't-mid-in' });
  m.fx('twinkle', 0, 7, 0.6); m.fx('glitter', 17, 8, 0.5, { color: '#ffe08a' }); m.hit('duff', 0, 0.6); m.hit('shimmer', 1, 0.5); m.hit('wind-chimes', 17, 0.5);
});
film(F, 'ramadan-night', 'Ramadan wishes', 'റമദാൻ ആശംസ', { tune: 'calm' }, (m) => {
  m.back('eid-moon', 14, { z: [1, 1.15] });
  m.text('റമദാൻ\nകരീം', 1, 13, 'k-eid', { y: -0.06, s: 17, in: 't-focus-in' });
  m.stick('divider', 2.5, 11.5, { y: 0.09, s: 0.6, c: '#ffe27a' });
  m.text('ക്ഷമയുടെയും കരുണയുടെയും\nപുണ്യമാസം', 3, 11, 'g-foil', { y: 0.17, s: 6.2, in: 't-lrise-in' });
  m.text('നിങ്ങളുടെ പേര്', 5, 9, 'l-frame', { y: 0.42, s: 5.2 });
  m.fx('fireflies', 0, 14, 0.6, { color: '#ffd98a' }); m.hit('wind-chimes', 1, 0.5);
});
film(F, 'xmas-star', 'Christmas', 'ക്രിസ്മസ് നക്ഷത്രം', { tune: 'bells' }, (m) => {
  m.back('christmas', 7, { z: [1.15, 1], trans: ['star-open', 1] });
  m.text('ക്രിസ്മസ്\nആശംസകൾ', 1, 6, 'k-xmas', { y: 0.12, s: 14, in: 't-drop-in' });
  m.back('snowfall?8b0f1e,c22334,ffffff', 13, { trans: ['star-open', 1] });
  ['friends', 'couple', 'kite'].forEach((x, i) => m.win(x, 7.3 + i * 4, 12.7 - i * 4, [[-0.14, 0.15, -0.05][i], [-0.24, -0.02, 0.23][i], 0.62, 0.3], { edge: CARD, rot: [-5, 4, -3][i], in: 'drop-in' }));
  m.back('christmas', 7, { z: [1, 1.12] }); m.text('സ്നേഹവും സമാധാനവും\nനിറഞ്ഞ രാവുകൾ', 20.8, 6, 'h-callig', { y: 0.1, s: 9, in: 't-lrise-in' });
  m.fx('snow', 0, 27, 0.7); m.hit('kaimani', 0, 0.4); m.hit('sparkle', 1, 0.6); [7.3, 11.3, 15.3].forEach((b) => m.hit('pop', b, 0.6)); m.hit('twinkle-up', 20, 0.6);
});
film(F, 'newyear-count', 'New Year countdown', 'പുതുവർഷ കൗണ്ട്ഡൗൺ', { tune: 'edm' }, (m) => {
  m.back('countdown?0b1024,f2c14e,ffffff', 10, { trans: ['flash', 0.5] });
  ['5', '4', '3', '2', '1'].forEach((x, i) => { m.text(x, i * 2, 2, 'g-block', { s: 62, in: ['t-slam-in', 0.35], out: ['t-zoom-out', 0.2] }); m.hit('tick', i * 2, 1); });
  m.back('temple-fireworks', 8, { z: [1, 1.2], trans: ['flash', 0.5] }); m.text(YEAR, 10, 8, 'g-gold', { y: -0.05, s: 32, in: 't-explode-in', loop: 'tl-shine', st: { font: 'anek', weight: 800 } });
  m.text('പുതുവത്സരാശംസകൾ', 11.5, 6.5, 'g-foil', { y: 0.12, s: 9.4, in: 't-mid-in' });
  ['friends', 'couple', 'concert', 'kite'].forEach((x, i) => m.clip(x, 2, { trans: ['flash', 0.4], z: i % 2 ? [1.2, 1] : [1, 1.2] }));
  m.back('confetti?10142e,f2c14e,e5482d', 6); m.text('ഹാപ്പി ന്യൂ ഇയർ!', 26.3, 5.7, 'f-candy', { s: 12, in: 't-elastic-in', loop: 'tl-wave' });
  m.fx('fireworks', 10, 8, 0.8); m.fx('confetti', 10, 22, 0.7); m.hit('riser', 6.5, 0.6); m.hit('koottapporichil', 10, 0.7); m.hit('cheer', 10.5, 0.7); m.hit('party-horn', 26, 0.5);
});
film(F, 'deepavali', 'Deepavali', 'ദീപാവലി', { tune: 'veena' }, (m) => {
  m.back('diyas', 6, { z: [1, 1.12], trans: ['dissolve', 1.5] }); m.text('ദീപാവലി\nആശംസകൾ', 0.8, 5.2, 'k-vishu', { y: -0.2, s: 13.5, in: 't-soft-in' });
  m.clip('friends', 4, { trans: ['bokeh-lights', 1.5], z: [1, 1.1] }); m.clip('nilavilakku', 4, { trans: ['bokeh-lights', 1.5], z: [1.1, 1] });
  m.back('diyas', 6, { z: [1.15, 1] }); m.text('ഓരോ ദീപവും\nഒരു പുതിയ തുടക്കം', 14.8, 5.2, 'g-foil', { y: -0.2, s: 9, in: 't-lrise-in' });
  m.fx('clay-lamps', 6, 8, 0.6); m.fx('twinkle', 0, 20, 0.5); m.hit('shimmer', 0.8, 0.5); m.hit('malappadakkam', 14, 0.35);
});
film(F, 'kerala-day', 'Kerala day', 'കേരളപ്പിറവി', { tune: 'nadan', grade: ['kasavu', 0.4] }, (m) => {
  m.back('kasavu', 5, { trans: ['curtain-open', 1] }); m.text('എന്റെ\nകേരളം', 0.5, 4.5, 'k-boat', { s: 22, in: 't-wrise-in' });
  const s: [string, string][] = [['backwater', 'കായലും'], ['tea-hills', 'മലയും'], ['coconut-grove', 'കേരവൃക്ഷവും'], ['kathakali', 'കലയും'], ['sadya', 'രുചിയും']];
  s.forEach(([x, w], i) => { m.clip(x, 3, { trans: [['slats', 'cube', 'fold-up', 'book', 'curtain-close'][i], 1], z: [1, 1.12] }); m.text(w, 5.4 + i * 3, 2.4, 'k-leaf', { y: 0.33, s: 11, in: 't-karate-in' }); });
  m.back('kasavu', 7); m.win('tharavadu', 20.4, 6.6, [0, -0.14, 0.8, 0.36], { edge: GOLD, in: 'zoom-in' });
  m.text('കേരളപ്പിറവി\nആശംസകൾ', 21, 6, 'k-boat', { y: 0.18, s: 13, in: 't-heavy-in' }); m.hit('edakka', 0, 0.6); m.hit('chenda-roll', 3.6, 0.5); m.hit('ilathalam', 20, 0.6);
});
film(F, 'independence', 'Independence Day', 'സ്വാതന്ത്ര്യദിനം', { tune: 'epic' }, (m) => {
  m.back('paper-waves?138808,ffffff,ff9933', 6, { trans: ['wave-wipe', 1] }); m.text('സ്വാതന്ത്ര്യ\nദിനാശംസകൾ', 0.5, 5.5, 't-ink', { s: 13, c: '#0b2a6b', st: { strokes: [{ c: '#ffffff', w: 0.12 }] }, in: 't-heavy-in' });
  ['viewpoint', 'friends', 'kite'].forEach((x, i) => m.clip(x, 4, { trans: ['wave-wipe', 1], z: i % 2 ? [1.12, 1] : [1, 1.12] }));
  m.text('ത്യാഗങ്ങളെ ഓർക്കാം', 6.5, 3, 'c-serif', { y: 0.34, s: 8 }); m.text('ഒന്നിച്ചു മുന്നേറാം', 10.5, 3, 'c-serif', { y: 0.34, s: 8 }); m.text('സ്വപ്നങ്ങൾ ഉയരട്ടെ', 14.5, 3, 'c-serif', { y: 0.34, s: 8 });
  m.back('paper-waves?138808,ffffff,ff9933', 6); m.text('ജയ് ഹിന്ദ്', 18.6, 5.4, 't-ink', { s: 18, c: '#0b2a6b', st: { strokes: [{ c: '#ffffff', w: 0.12 }] }, in: 't-slam-in' });
  m.hit('war-drum', 0, 0.7); m.hit('cine-hit', 18.6, 0.7);
});
film(F, 'easter', 'Easter', 'ഈസ്റ്റർ', { tune: 'calm', grade: ['morning', 0.4] }, (m) => {
  m.back('light-rays?bfe3ff,fff3c9,8fb8e8', 14, {}); m.win('viewpoint', 0.5, 13.5, [0, -0.15, 0.72, 0.42], { edge: WHITE, round: 0.95, in: 'soft-in' });
  m.text('ഉയിർപ്പിന്റെ പ്രത്യാശ', 1.5, 12.5, 'b-serif', { y: 0.13, s: 7.4, c: '#274060', st: { shadow: undefined } }); m.text('ഈസ്റ്റർ\nആശംസകൾ', 2.5, 11.5, 'h-callig', { y: 0.26, s: 14, c: '#ffffff', st: { strokes: [{ c: '#5b7fb5', w: 0.05 }] }, in: 't-soft-in' });
  m.fx('dust-motes', 0, 14, 0.7); m.hit('wind-chimes', 1, 0.5);
});
film(F, 'thiruvathira-dance', 'Thiruvathira', 'തിരുവാതിര', { tune: 'thiruvathira', grade: ['chandrika', 0.5] }, (m) => {
  m.back('kolam', 6, { trans: ['clock', 1.5] }); m.text('തിരുവാതിര', 0.8, 5.2, 'g-foil', { s: 13.5, in: 't-wave-in' });
  ['mohiniyattam', 'bride', 'nilavilakku', 'friends'].forEach((x, i) => m.clip(x, 6, { trans: ['fan', 1.5], z: i % 2 ? [1.12, 1] : [1, 1.12] }));
  m.text('ധനുമാസക്കുളിരിൽ', 7, 4, 'h-callig', { y: 0.34, s: 9.5 }); m.text('കൈകൊട്ടിക്കളി', 13, 4, 'h-callig', { y: 0.34, s: 10.5 }); m.text('വിളക്കു സാക്ഷി', 19, 4, 'h-callig', { y: 0.34, s: 10.5 });
  m.fx('jasmine-fall', 6, 24, 0.5); m.hit('kaimani', 0, 0.5); m.hit('chilanka', 6, 0.5); m.hit('clap-beat', 12, 0.35);
});
