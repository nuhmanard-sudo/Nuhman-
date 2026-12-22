import { CARD, film, WHITE } from './kit';

const C = 'grid';
film(C, 'grid-two', 'Two photos', 'രണ്ട് ചിത്രങ്ങൾ', { tune: 'romance', grade: ['peach', 0.3] }, (m) => {
  m.back('color:#f6efe6', 14); m.win('couple', 0.3, 13.7, [0, -0.247, 0.94, 0.474], { round: 0.05, in: 'down-in', z: [1, 1.1] }); m.win('viewpoint', 0.8, 13.2, [0, 0.247, 0.94, 0.474], { round: 0.05, in: 'up-in', z: [1.1, 1] }); m.text('നീയും ഞാനും', 2, 12, 'l-pill', { s: 9, in: 't-pop-in' }); m.hit('swish', 0.3, 0.6); m.hit('swish', 0.8, 0.6);
});
film(C, 'grid-three', 'Three photos', 'മൂന്ന് ചിത്രങ്ങൾ', { tune: 'lofi', grade: ['cozy', 0.4], r: '4:5' }, (m) => {
  m.back('color:#fbf7ef', 14); m.win('viewpoint', 0.2, 13.8, [-0.16, 0, 0.62, 0.95], { round: 0.03, in: 'left-in', z: [1, 1.1] }); m.win('chaya', 1, 13, [0.323, -0.243, 0.31, 0.465], { round: 0.05, in: 'right-in' }); m.win('kite', 1.8, 12.2, [0.323, 0.243, 0.31, 0.465], { round: 0.05, in: 'right-in' }); m.text('ഒരു അവധിദിനം', 3, 11, 'h-callig', { x: -0.16, y: 0.38, s: 8.6, w: 0.54, in: 't-swipe-in' }); [0.2, 1, 1.8].forEach((b) => m.hit('shutter', b, 0.6));
});
film(C, 'grid-four', 'Four photos', 'നാല് ചിത്രങ്ങൾ', { tune: 'happy', grade: ['clear', 0.4] }, (m) => {
  m.back('color:#12110f', 16); [['friends', -1, -1], ['beach-top', 1, -1], ['biriyani', -1, 1], ['couple', 1, 1]].forEach(([x, a, b], i) => { m.win(x as string, 0.2 + i, 15.8 - i, [(a as number) * 0.246, (b as number) * 0.247, 0.476, 0.482], { round: 0.03, in: [['down-in', 'right-in', 'left-in', 'up-in'][i], 0.5], z: i % 2 ? [1.12, 1] : [1, 1.12] }); m.hit('pop', 0.2 + i, 0.6); }); m.text('4 നിമിഷങ്ങൾ', 4.4, 11.6, 'l-ticket', { s: 9, in: 't-elastic-in' }); m.hit('ding', 4.4, 0.5);
});
film(C, 'grid-six', 'Six photos', 'ആറ് ചിത്രങ്ങൾ', { tune: 'afro', grade: ['juicy', 0.4] }, (m) => {
  m.back('blobs?ffd166,ef476f,ffffff', 18); ['tea-hills', 'friends', 'chaya', 'kite', 'beach-top', 'couple'].forEach((x, i) => { m.win(x, 0.2 + i, 17.8 - i, [i % 2 ? 0.237 : -0.237, -0.25 + Math.floor(i / 2) * 0.255, 0.45, 0.24], { edge: WHITE, round: 0.08, in: ['zoom-in', 0.4] }); m.hit('pop', 0.2 + i, 0.6); }); m.text('ഓർമ്മകൾ', 6.6, 11.4, 'b-black', { y: -0.435, s: 10.5, in: 't-heavy-in' }); m.text('ഒരു വർഷം, ആറ് ചിരികൾ', 7.4, 10.6, 'b-black', { y: 0.435, s: 6.6 });
});
film(C, 'grid-nine', 'Nine grid', 'ഒൻപത് കള്ളികൾ', { tune: 'house', r: '1:1', grade: ['vivid', 0.3] }, (m) => {
  m.back('color:#ffffff', 18); const s = ['couple', 'chaya', 'beach-top', 'kite', 'friends', 'tea-hills', 'biriyani', 'viewpoint', 'concert'], order = [4, 0, 8, 2, 6, 1, 7, 3, 5]; order.forEach((k, i) => { m.win(s[k], 0.2 + i, 17.8 - i, [(k % 3 - 1) * 0.327, (Math.floor(k / 3) - 1) * 0.327, 0.313, 0.313], { in: ['zoom-in', 0.35] }); m.hit('tick', 0.2 + i, 0.8); }); m.text('9', 10, 8, 'd-orange', { s: 40, in: 't-elastic-in', loop: 'tl-pulse' }); m.hit('tada', 10, 0.5);
});
film(C, 'grid-heart', 'Heart collage', 'ഹൃദയ കൊളാഷ്', { tune: 'waltz', grade: ['blush', 0.4] }, (m) => {
  m.back('soft-clouds?ffd6e0,ff8fab,ffffff', 18); m.win('couple', 0.3, 17.7, [0, -0.04, 0.66, 0.371], { mask: 'heart', in: 'pop-in', loop: 'l-beat' }); [['friends', -0.32, -0.33, -8], ['viewpoint', 0.3, -0.34, 7], ['kite', -0.29, 0.345, 6], ['chaya', 0.29, 0.335, -7]].forEach(([x, a, b, r], i) => { m.win(x as string, 1.5 + i, 16.5 - i, [a as number, b as number, 0.32, 0.18], { edge: { ...CARD, w: 1.4, foot: 4 }, rot: r as number, in: ['drop-in', 0.5] }); m.hit('shutter', 1.5 + i, 0.5); }); m.text('സ്നേഹം', 6, 12, 'h-callig', { y: 0.175, s: 14, c: '#b3123f', st: { shadow: undefined }, in: 't-soft-in' }); m.fx('hearts', 0, 18, 0.4);
});
film(C, 'grid-circle', 'Circle collage', 'വട്ടത്തിൽ', { tune: 'hills', grade: ['fresh', 0.4] }, (m) => {
  m.back('flow-gradient?06d6a0,118ab2,073b4c', 18); [['friends', -0.17, -0.21, 0.56], ['kite', 0.24, -0.03, 0.46], ['tea-hills', -0.21, 0.12, 0.42], ['couple', 0.13, 0.31, 0.54]].forEach(([x, a, b, s], i) => { m.win(x as string, 0.3 + i, 17.7 - i, [a as number, b as number, s as number, (s as number) * 0.5625], { mask: 'circle', edge: { c: '#ffffff', w: 1.4, shadow: 45 }, in: ['pop-in', 0.5], loop: 'l-float' }); m.hit('bubble-pop', 0.3 + i, 0.7); }); m.text('ഞങ്ങളുടെ ലോകം', 5, 13, 'b-soft', { y: -0.44, s: 9.4 });
});
film(C, 'grid-strips', 'Moving strips', 'ഓടുന്ന വരികൾ', { tune: 'synth', grade: ['vivid', 0.4] }, (m) => {
  m.back('color:#0d0c0a', 16); [-0.334, 0, 0.334].forEach((x, i) => { m.win(['city-night', 'couple', 'concert'][i], 0.2 + i * 0.5, 15.8 - i * 0.5, [x, 0, 0.322, 1], { in: [i % 2 ? 'up-in' : 'down-in', 0.7], loop: i % 2 ? 'l-pan' : 'l-panl', z: [1.1, 1.25] }); m.hit('whoosh-short', 0.2 + i * 0.5, 0.5); }); m.text('ഒരേ രാത്രി\nമൂന്ന് കഥകൾ', 2.4, 13.6, 'b-heavy', { s: 15, in: 't-wslam-in' });
});
film(C, 'grid-film', 'Film strip', 'ഫിലിം ചുരുൾ', { tune: 'ambient', grade: ['noir', 0.7] }, (m) => {
  m.back('color:#0b0a09', 18); ['tharavadu', 'village-path', 'friends', 'viewpoint'].forEach((x, i) => { m.win(x, 0.2 + i * 1.2, 17.8 - i * 1.2, [0, -0.355 + i * 0.237, 0.74, 0.222], { edge: { c: '#0b0a09', w: 0.5 }, in: ['fade-in', 0.6] }); m.hit('shutter', 0.2 + i * 1.2, 0.6); }); m.text('തിരിഞ്ഞുനോട്ടം', 6, 12, 'r-type', { y: 0.0, s: 9, in: 't-focus-in' }); m.fx('film-strip', 0, 18, 0.9, { all: true }); m.fx('film-dust', 0, 18, 0.5, { all: true }); m.hit('projector', 0, 0.4);
});
film(C, 'grid-frame', 'Gold frame', 'സ്വർണച്ചട്ടം', { tune: 'veena', grade: ['porcelain', 0.4] }, (m) => {
  m.back('silk?20303c,2f4858,e8b923', 14); m.win('couple', 0.3, 13.7, [0, -0.05, 0.78, 0.62], { edge: { c: '#c9a227', w: 1.6, shadow: 60 }, in: 'soft-in', z: [1, 1.1] }); m.text('പ്രിയപ്പെട്ട നിമിഷം', 1.6, 12.4, 'g-gold', { y: 0.36, s: 8.6, in: 't-mid-in' }); m.fx('twinkle', 0, 14, 0.4); m.hit('shimmer', 0.3, 0.5);
});
